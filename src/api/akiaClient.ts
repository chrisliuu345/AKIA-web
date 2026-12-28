import { analyzeNormalCapability, type CapabilityResult } from '../analysis/capability';
import { generateControlPlanRows, type ControlPlanRow, type FMEAItem } from '../analysis/fmea';
import {
  analyzeLineBalance,
  analyzeOEE,
  type LineBalanceResult,
  type OEEResult,
  type ProcessStep,
  type ResourceRow,
} from '../analysis/ie';
import { analyzeSPC, type SPCChartType, type SPCResult } from '../analysis/spc';
import {
  analyzeAttributeAgreement,
  analyzeFullFactorialDOE,
  analyzeGageRR,
  analyzeRegression,
  analyzeWeibull,
  runOneSampleTTest,
  runOneWayAnova,
  runTwoSampleTTest,
  type AttributeAgreementResult,
  type AttributeRow,
  type DOEFactor,
  type DOEResult,
  type DOERun,
  type GageRRObservation,
  type GageRRResult,
  type HypothesisResult,
  type RegressionDegree,
  type RegressionResult,
  type WeibullResult,
} from '../analysis/advancedStats';
import {
  analyzeAQLPlan,
  analyzePareto,
  analyzeSMED,
  analyzeTimeStudy,
  type AQLInspectionLevel,
  type AQLPlanResult,
  type AQLSeverity,
  type AQLValue,
  type ParetoItemInput,
  type ParetoResult,
  type SMEDResult,
  type SMEDStep,
  type TimeStudyElement,
  type TimeStudyResult,
} from '../analysis/qualityEngineering';
import {
  executeSandboxContract,
  SANDBOX_ENDPOINTS,
  type ContractExecutionResult,
  type SandboxEndpointId,
} from '../lib/webAdapterData';

export type BridgeMode = 'standalone' | 'bridge';

export interface BridgeConfig {
  mode: BridgeMode;
  baseUrl: string;
  wsPath?: string;
  timeoutMs: number;
  autoFallback: boolean;
  /** Optional LAN read-only/bridge access token kept in sessionStorage only (never exported in snapshots). */
  accessToken?: string;
}

export interface ExecutionMeta {
  source: 'standalone' | 'bridge' | 'bridge-fallback';
  endpoint: string;
  schemaVersion: '1.0';
  durationMs: number;
  fallbackReason?: string;
}

export interface ContractResponse<T> {
  data: T;
  meta: ExecutionMeta;
}

export interface BridgeHealthResult {
  reachable: boolean;
  latencyMs: number;
  version?: string;
  schemaVersion?: string;
  detail: string;
  checkedAt: string;
}

const BRIDGE_STORAGE_KEY = 'akia_web_bridge_config_v1';
const BRIDGE_TOKEN_SESSION_KEY = 'akia_web_lan_token_session_v1';

export const DEFAULT_BRIDGE_CONFIG: BridgeConfig = {
  mode: 'standalone',
  baseUrl: 'http://127.0.0.1:8000',
  wsPath: '/ws/live',
  timeoutMs: 4000,
  autoFallback: true,
  accessToken: '',
};

/**
 * Validates and normalizes a local/LAN FastAPI bridge URL.
 * Only http: and https: protocols are allowed.
 */
export function validateBridgeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('桥接地址不能为空');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('无效的 URL 格式，请输入 http:// 或 https:// 地址');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http:// 或 https:// 协议');
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

export function loadBridgeConfig(): BridgeConfig {
  let sessionToken = '';
  try {
    sessionToken = sessionStorage.getItem(BRIDGE_TOKEN_SESSION_KEY) ?? '';
  } catch {
    sessionToken = '';
  }

  try {
    const saved = localStorage.getItem(BRIDGE_STORAGE_KEY);
    if (!saved) return { ...DEFAULT_BRIDGE_CONFIG, accessToken: sessionToken };
    const parsed = JSON.parse(saved);
    const mode: BridgeMode = parsed?.mode === 'bridge' ? 'bridge' : 'standalone';
    const baseUrl =
      typeof parsed?.baseUrl === 'string'
        ? validateBridgeUrl(parsed.baseUrl)
        : DEFAULT_BRIDGE_CONFIG.baseUrl;
    const wsPath =
      typeof parsed?.wsPath === 'string' && parsed.wsPath.trim()
        ? parsed.wsPath.trim()
        : DEFAULT_BRIDGE_CONFIG.wsPath;
    const timeoutMs =
      typeof parsed?.timeoutMs === 'number' && Number.isFinite(parsed.timeoutMs)
        ? Math.max(500, Math.min(30000, Math.round(parsed.timeoutMs)))
        : DEFAULT_BRIDGE_CONFIG.timeoutMs;
    const autoFallback =
      typeof parsed?.autoFallback === 'boolean'
        ? parsed.autoFallback
        : DEFAULT_BRIDGE_CONFIG.autoFallback;
    return { mode, baseUrl, wsPath, timeoutMs, autoFallback, accessToken: sessionToken };
  } catch {
    return { ...DEFAULT_BRIDGE_CONFIG, accessToken: sessionToken };
  }
}

export function saveBridgeConfig(config: BridgeConfig): void {
  try {
    // Store non-secret bridge settings in localStorage, and keep optional LAN token in sessionStorage only
    const { accessToken, ...persistable } = config;
    localStorage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(persistable));
    if (accessToken && accessToken.trim()) {
      sessionStorage.setItem(BRIDGE_TOKEN_SESSION_KEY, accessToken.trim());
    } else {
      sessionStorage.removeItem(BRIDGE_TOKEN_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function buildBridgeHeaders(config: BridgeConfig, withJsonContent = false): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (withJsonContent) {
    headers['Content-Type'] = 'application/json';
  }
  if (config.accessToken?.trim()) {
    const token = config.accessToken.trim();
    headers['Authorization'] = `Bearer ${token}`;
    headers['X-AKIA-Token'] = token;
  }
  return headers;
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ status: number; ok: boolean; body: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const text = await response.text();
    let body: any = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    return { status: response.status, ok: response.ok, body };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeBridgeHealth(config: BridgeConfig): Promise<BridgeHealthResult> {
  const start = performance.now();
  const checkedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  let baseUrl: string;
  try {
    baseUrl = validateBridgeUrl(config.baseUrl);
  } catch (err: any) {
    return {
      reachable: false,
      latencyMs: 0,
      detail: err?.message ?? 'Invalid URL',
      checkedAt,
    };
  }

  const paths = ['/api/v1/health', '/health', '/api/devices'];
  let lastError = '无法连接到本地 FastAPI 桥接服务';

  for (const path of paths) {
    try {
      const res = await fetchJsonWithTimeout(
        `${baseUrl}${path}`,
        { method: 'GET', headers: buildBridgeHeaders(config) },
        config.timeoutMs,
      );
      const latencyMs = Number((performance.now() - start).toFixed(1));
      if (res.ok) {
        if (path === '/api/devices') {
          const topicsCount = Array.isArray(res.body?.topics) ? res.body.topics.length : 0;
          return {
            reachable: true,
            latencyMs,
            version: 'AKIA-local Live',
            schemaVersion: '1.0',
            detail: `HTTP ${res.status} (/api/devices · ${topicsCount} topics)`,
            checkedAt,
          };
        }
        return {
          reachable: true,
          latencyMs,
          version: res.body?.app_version ?? res.body?.version,
          schemaVersion: res.body?.schema_version ?? '1.0',
          detail: `HTTP ${res.status} (${path})`,
          checkedAt,
        };
      }
      if (res.status === 401) {
        lastError = 'HTTP 401 — 访问令牌无效或缺失 (Authorization: Bearer)';
        break;
      }
      if (res.status !== 404) {
        lastError = `HTTP ${res.status} (${path})`;
        break;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        lastError = `连接超时 (${config.timeoutMs}ms)`;
      } else {
        lastError = err?.message || '网络不可达或 CORS 未放行';
      }
      break;
    }
  }

  return {
    reachable: false,
    latencyMs: Number((performance.now() - start).toFixed(1)),
    detail: lastError,
    checkedAt,
  };
}

async function runWithBridgeFallback<T>(
  endpointPath: string,
  payload: Record<string, unknown>,
  config: BridgeConfig,
  runLocal: () => T,
  extractBridgeData?: (envelope: any) => T | null,
): Promise<ContractResponse<T>> {
  const start = performance.now();

  if (config.mode === 'bridge') {
    try {
      const baseUrl = validateBridgeUrl(config.baseUrl);
      const res = await fetchJsonWithTimeout(
        `${baseUrl}${endpointPath}`,
        {
          method: 'POST',
          headers: buildBridgeHeaders(config, true),
          body: JSON.stringify(payload),
        },
        config.timeoutMs,
      );

      if (!res.ok) {
        const msg = res.body?.error?.message || res.body?.detail || `HTTP ${res.status}`;
        throw new Error(msg);
      }

      const envelope = res.body;
      const mapped = extractBridgeData ? extractBridgeData(envelope) : (envelope?.data as T | null);
      if (mapped !== null && mapped !== undefined) {
        return {
          data: mapped,
          meta: {
            source: 'bridge',
            endpoint: `POST ${endpointPath}`,
            schemaVersion: '1.0',
            durationMs: Number((performance.now() - start).toFixed(2)),
          },
        };
      }
      throw new Error('桥接响应缺少完整结果字段');
    } catch (err: any) {
      const reason =
        err?.name === 'AbortError'
          ? `桥接请求超时 (${config.timeoutMs}ms)`
          : err?.message || '桥接服务不可达';
      if (!config.autoFallback) {
        throw new Error(`FastAPI 桥接失败: ${reason}`);
      }
      const localData = runLocal();
      return {
        data: localData,
        meta: {
          source: 'bridge-fallback',
          endpoint: `POST ${endpointPath}`,
          schemaVersion: '1.0',
          durationMs: Number((performance.now() - start).toFixed(2)),
          fallbackReason: reason,
        },
      };
    }
  }

  const localData = runLocal();
  return {
    data: localData,
    meta: {
      source: 'standalone',
      endpoint: `POST ${endpointPath}`,
      schemaVersion: '1.0',
      durationMs: Number((performance.now() - start).toFixed(2)),
    },
  };
}

export interface SpcContractInput {
  values: number[];
  chartType: SPCChartType;
  subgroupSize: number;
}

export async function runSpcContract(
  input: SpcContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<SPCResult>> {
  return runWithBridgeFallback(
    '/api/v1/spc/analyze',
    {
      chart_type: input.chartType,
      subgroup_size: input.subgroupSize,
      values: input.values,
    },
    config,
    () => analyzeSPC(input.values, input.chartType, input.subgroupSize),
    (env) => {
      const d = env?.data;
      if (d && d.primaryChart && d.secondaryChart && d.summary) {
        return d as SPCResult;
      }
      return null;
    },
  );
}

export interface CapabilityContractInput {
  values: number[];
  usl: number | null;
  lsl: number | null;
  target: number | null;
  subgroupSize: number;
}

export async function runCapabilityContract(
  input: CapabilityContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<CapabilityResult>> {
  return runWithBridgeFallback(
    '/api/v1/capability/normal',
    {
      usl: input.usl,
      lsl: input.lsl,
      target: input.target,
      subgroup_size: input.subgroupSize,
      values: input.values,
    },
    config,
    () =>
      analyzeNormalCapability(
        input.values,
        input.usl,
        input.lsl,
        input.target,
        input.subgroupSize,
      ),
    (env) => {
      const d = env?.data;
      if (d && Array.isArray(d.histogram) && d.normality) {
        return d as CapabilityResult;
      }
      return null;
    },
  );
}

export interface OeeContractInput {
  resources: ResourceRow[];
  groupBy: 'all' | 'group' | 'shift';
}

export async function runOeeContract(
  input: OeeContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<OEEResult>> {
  return runWithBridgeFallback(
    '/api/v1/ie/oee',
    {
      group_by: input.groupBy,
      resources: input.resources.map((r) => ({
        id: r.id,
        name: r.name,
        group: r.group,
        shift: r.shift,
        available_time: r.availableTime,
        downtime: r.downtime,
        ideal_cycle_time: r.idealCycleTime,
        total_qty: r.totalQty,
        good_qty: r.goodQty,
      })),
    },
    config,
    () => analyzeOEE(input.resources, input.groupBy),
    (env) => {
      const d = env?.data;
      if (d && (d.overall || d.error)) {
        return d as OEEResult;
      }
      return null;
    },
  );
}

export interface LineBalanceContractInput {
  processes: ProcessStep[];
  takt: number | null;
}

export async function runLineBalanceContract(
  input: LineBalanceContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<LineBalanceResult>> {
  return runWithBridgeFallback(
    '/api/v1/ie/line-balance',
    {
      takt: input.takt,
      processes: input.processes.map((p) => ({
        process_id: p.processId,
        process_name: p.processName,
        cycle_time: p.cycleTime,
        predecessors: p.predecessors,
      })),
    },
    config,
    () => analyzeLineBalance(input.processes, input.takt),
    (env) => {
      const d = env?.data;
      if (d && d.current && d.balanced && Array.isArray(d.stations)) {
        return d as LineBalanceResult;
      }
      return null;
    },
  );
}

export interface FmeaCpContractInput {
  items: FMEAItem[];
  rpnThreshold: number;
}

export async function runFmeaControlPlanContract(
  input: FmeaCpContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<ControlPlanRow[]>> {
  return runWithBridgeFallback(
    '/api/v1/fmea/control-plan',
    {
      rpn_threshold: input.rpnThreshold,
      items: input.items.map((it) => ({
        function: it.function,
        failure_mode: it.failureMode,
        effect: it.effect,
        severity: it.severity,
        cause: it.cause,
        occurrence: it.occurrence,
        control: it.control,
        detection: it.detection,
        recommended_action: it.recommendedAction,
        responsible: it.responsible,
        action_status: it.actionStatus,
      })),
    },
    config,
    () => generateControlPlanRows(input.items, input.rpnThreshold),
    (env) => {
      const rows = env?.data?.control_plan_rows;
      if (Array.isArray(rows) && rows.every((r: any) => typeof r?.opNo === 'string')) {
        return rows as ControlPlanRow[];
      }
      return null;
    },
  );
}

/**
 * Executes an API Contract Sandbox call against either the real FastAPI bridge
 * (when mode === 'bridge') or the browser-local standalone engine.
 */
export async function executeContractEndpoint(
  endpointId: SandboxEndpointId,
  rawJson: string,
  config: BridgeConfig,
): Promise<ContractExecutionResult & { source: ExecutionMeta['source'] }> {
  const endpointMeta = SANDBOX_ENDPOINTS.find((e) => e.id === endpointId)!;
  const start = performance.now();

  if (config.mode === 'bridge') {
    try {
      const parsed = JSON.parse(rawJson);
      const baseUrl = validateBridgeUrl(config.baseUrl);
      const res = await fetchJsonWithTimeout(
        `${baseUrl}${endpointMeta.path}`,
        {
          method: endpointMeta.method,
          headers: buildBridgeHeaders(config, true),
          body: JSON.stringify(parsed),
        },
        config.timeoutMs,
      );
      const durationMs = Number((performance.now() - start).toFixed(2));
      return {
        httpStatus: res.status,
        durationMs,
        source: 'bridge',
        envelope: {
          schema_version: '1.0',
          execution_source: 'bridge',
          endpoint: `${endpointMeta.method} ${endpointMeta.path}`,
          ...(typeof res.body === 'object' && res.body !== null ? res.body : { data: res.body }),
        },
      };
    } catch (err: any) {
      const reason =
        err?.name === 'AbortError'
          ? `桥接超时 (${config.timeoutMs}ms)`
          : err?.message || '无法连接 FastAPI 桥接';
      if (!config.autoFallback) {
        const durationMs = Number((performance.now() - start).toFixed(2));
        return {
          httpStatus: 503,
          durationMs,
          source: 'bridge',
          envelope: {
            schema_version: '1.0',
            execution_source: 'bridge',
            endpoint: `${endpointMeta.method} ${endpointMeta.path}`,
            status: 'error',
            duration_ms: durationMs,
            error: {
              code: 'BRIDGE_UNREACHABLE',
              message: reason,
            },
          },
        };
      }
      const localRes = executeSandboxContract(endpointId, rawJson);
      return {
        ...localRes,
        source: 'bridge-fallback',
        envelope: {
          ...localRes.envelope,
          execution_source: 'bridge-fallback',
          fallback_reason: reason,
        },
      };
    }
  }

  const localRes = executeSandboxContract(endpointId, rawJson);
  return {
    ...localRes,
    source: 'standalone',
    envelope: {
      ...localRes.envelope,
      execution_source: 'standalone',
    },
  };
}

/* ==================== Phase 3 Bridge-First Advanced Contracts ==================== */

export async function runGageRRContract(
  input: { observations: GageRRObservation[]; tolerance: number | null },
  config: BridgeConfig,
): Promise<ContractResponse<GageRRResult>> {
  return runWithBridgeFallback(
    '/api/v1/msa/gage-rr',
    {
      tolerance: input.tolerance,
      observations: input.observations,
    },
    config,
    () => analyzeGageRR(input.observations, input.tolerance),
    (env) => {
      const d = env?.data;
      if (d && d.pctStudyVar && d.varComp && Array.isArray(d.anova)) {
        return d as GageRRResult;
      }
      return null;
    },
  );
}

export async function runAttributeMsaContract(
  input: { rows: AttributeRow[] },
  config: BridgeConfig,
): Promise<ContractResponse<AttributeAgreementResult>> {
  return runWithBridgeFallback(
    '/api/v1/msa/attribute',
    { rows: input.rows },
    config,
    () => analyzeAttributeAgreement(input.rows),
    (env) => {
      const d = env?.data;
      if (d && typeof d.kappaVsStd === 'number') {
        return d as AttributeAgreementResult;
      }
      return null;
    },
  );
}

export type HypothesisContractInput =
  | { testType: 'one_sample_t'; values: number[]; mu0: number; alpha: number; name?: string }
  | { testType: 'two_sample_t'; groupA: number[]; groupB: number[]; alpha: number; nameA?: string; nameB?: string }
  | { testType: 'one_way_anova'; groups: { name: string; values: number[] }[]; alpha: number };

export async function runHypothesisContract(
  input: HypothesisContractInput,
  config: BridgeConfig,
): Promise<ContractResponse<HypothesisResult>> {
  return runWithBridgeFallback(
    '/api/v1/stats/hypothesis',
    input as unknown as Record<string, unknown>,
    config,
    () => {
      if (input.testType === 'one_sample_t') {
        return runOneSampleTTest(input.values, input.mu0, input.alpha, input.name);
      }
      if (input.testType === 'two_sample_t') {
        return runTwoSampleTTest(input.groupA, input.groupB, input.alpha, input.nameA, input.nameB);
      }
      return runOneWayAnova(input.groups, input.alpha);
    },
    (env) => {
      const d = env?.data;
      if (d && typeof d.pValue === 'number' && Array.isArray(d.groups)) {
        return d as HypothesisResult;
      }
      return null;
    },
  );
}

export async function runRegressionContract(
  input: { xs: number[]; ys: number[]; degree: RegressionDegree; xLabel: string; yLabel: string },
  config: BridgeConfig,
): Promise<ContractResponse<RegressionResult>> {
  return runWithBridgeFallback(
    '/api/v1/stats/regression',
    {
      degree: input.degree,
      x_label: input.xLabel,
      y_label: input.yLabel,
      xs: input.xs,
      ys: input.ys,
    },
    config,
    () => analyzeRegression(input.xs, input.ys, input.degree, input.xLabel, input.yLabel),
    (env) => {
      const d = env?.data;
      if (d && typeof d.rSquared === 'number' && Array.isArray(d.points)) {
        return d as RegressionResult;
      }
      return null;
    },
  );
}

export async function runWeibullContract(
  input: { failureTimes: number[] },
  config: BridgeConfig,
): Promise<ContractResponse<WeibullResult>> {
  return runWithBridgeFallback(
    '/api/v1/reliability/weibull',
    { failure_times: input.failureTimes },
    config,
    () => analyzeWeibull(input.failureTimes),
    (env) => {
      const d = env?.data;
      if (d && typeof d.beta === 'number' && typeof d.eta === 'number' && Array.isArray(d.survivalCurve)) {
        return d as WeibullResult;
      }
      return null;
    },
  );
}

export async function runDoeContract(
  input: { factors: DOEFactor[]; runs: DOERun[]; goal: 'maximize' | 'minimize' },
  config: BridgeConfig,
): Promise<ContractResponse<DOEResult>> {
  return runWithBridgeFallback(
    '/api/v1/doe/factorial',
    {
      goal: input.goal,
      factors: input.factors,
      runs: input.runs,
    },
    config,
    () => analyzeFullFactorialDOE(input.factors, input.runs, input.goal),
    (env) => {
      const d = env?.data;
      if (d && Array.isArray(d.effects) && d.optimalSetting) {
        return d as DOEResult;
      }
      return null;
    },
  );
}

/* ==================== Phase 4 Bridge-First Quality Loop & IE Contracts ==================== */

export async function runAqlContract(
  input: {
    lotSize: number;
    inspectionLevel: AQLInspectionLevel;
    aql: AQLValue;
    severity: AQLSeverity;
  },
  config: BridgeConfig,
): Promise<ContractResponse<AQLPlanResult>> {
  return runWithBridgeFallback(
    '/api/v1/quality/aql',
    {
      lot_size: input.lotSize,
      inspection_level: input.inspectionLevel,
      aql: input.aql,
      severity: input.severity,
    },
    config,
    () => analyzeAQLPlan(input.lotSize, input.inspectionLevel, input.aql, input.severity),
    (env) => {
      const d = env?.data;
      if (d && typeof d.sampleSize === 'number' && typeof d.ac === 'number' && Array.isArray(d.ocCurve)) {
        return d as AQLPlanResult;
      }
      return null;
    },
  );
}

export async function runParetoContract(
  input: { items: ParetoItemInput[] },
  config: BridgeConfig,
): Promise<ContractResponse<ParetoResult>> {
  return runWithBridgeFallback(
    '/api/v1/quality/pareto',
    { items: input.items },
    config,
    () => analyzePareto(input.items),
    (env) => {
      const d = env?.data;
      if (d && typeof d.totalCount === 'number' && Array.isArray(d.rows)) {
        return d as ParetoResult;
      }
      return null;
    },
  );
}

export async function runTimeStudyContract(
  input: {
    elements: TimeStudyElement[];
    allowancePct: number;
    shiftHours: number;
    targetDailyOutput: number;
  },
  config: BridgeConfig,
): Promise<ContractResponse<TimeStudyResult>> {
  return runWithBridgeFallback(
    '/api/v1/ie/time-study',
    {
      allowance_pct: input.allowancePct,
      shift_hours: input.shiftHours,
      target_daily_output: input.targetDailyOutput,
      elements: input.elements,
    },
    config,
    () =>
      analyzeTimeStudy(
        input.elements,
        input.allowancePct,
        input.shiftHours,
        input.targetDailyOutput,
      ),
    (env) => {
      const d = env?.data;
      if (d && typeof d.totalStandardTimeSec === 'number' && Array.isArray(d.elements)) {
        return d as TimeStudyResult;
      }
      return null;
    },
  );
}

export async function runSmedContract(
  input: { steps: SMEDStep[]; changeoversPerMonth: number },
  config: BridgeConfig,
): Promise<ContractResponse<SMEDResult>> {
  return runWithBridgeFallback(
    '/api/v1/ie/smed',
    {
      changeovers_per_month: input.changeoversPerMonth,
      steps: input.steps,
    },
    config,
    () => analyzeSMED(input.steps, input.changeoversPerMonth),
    (env) => {
      const d = env?.data;
      if (d && typeof d.beforeInternalMin === 'number' && typeof d.afterInternalMin === 'number') {
        return d as SMEDResult;
      }
      return null;
    },
  );
}

// ---------------------------------------------------------------------------
// AKIA-local v4.9.x Live Dashboard REST Compatibility Helpers
// ---------------------------------------------------------------------------

export interface LivePlantStation {
  name: string;
  device: string;
  channels: string[];
  status?: 'green' | 'yellow' | 'red';
  online?: boolean;
  alert?: boolean;
  specs?: Record<string, { usl?: number | null; lsl?: number | null }>;
  ideal_cycle_time_s?: number;
}

export interface LivePlantLine {
  name: string;
  stations: LivePlantStation[];
  unit_cost?: number;
  scrap_cost?: number;
  downtime_cost_per_min?: number;
  shift?: string;
}

export interface LivePlantResponse {
  lines: LivePlantLine[];
  downtime_reason_codes?: string[];
}

export interface LiveHistoryPoint {
  t: number;
  ch?: string;
  v: number;
}

export async function fetchLivePlantTopology(
  config: BridgeConfig,
): Promise<LivePlantResponse | null> {
  try {
    const baseUrl = validateBridgeUrl(config.baseUrl);
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/api/plant`,
      { method: 'GET', headers: buildBridgeHeaders(config) },
      config.timeoutMs,
    );
    if (!res.ok || !res.body || !Array.isArray(res.body.lines)) {
      return null;
    }
    return {
      lines: res.body.lines as LivePlantLine[],
      downtime_reason_codes: Array.isArray(res.body.downtime_reason_codes)
        ? res.body.downtime_reason_codes.map((r: unknown) => String(r)).filter(Boolean)
        : undefined,
    };
  } catch {
    return null;
  }
}

export async function fetchLiveChannelHistory(
  config: BridgeConfig,
  device: string,
  channel?: string,
  limit = 60,
): Promise<LiveHistoryPoint[]> {
  try {
    const baseUrl = validateBridgeUrl(config.baseUrl);
    const params = new URLSearchParams({
      device,
      limit: String(Math.max(1, Math.min(500, Math.round(limit)))),
    });
    if (channel) params.set('channel', channel);
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/api/history?${params.toString()}`,
      { method: 'GET', headers: buildBridgeHeaders(config) },
      config.timeoutMs,
    );
    if (!res.ok || !res.body || !Array.isArray(res.body.samples)) {
      return [];
    }
    const out: LiveHistoryPoint[] = [];
    for (const row of res.body.samples) {
      const t = Number(row?.t ?? row?.timestamp);
      const v = Number(row?.v ?? row?.value);
      if (Number.isFinite(t) && Number.isFinite(v)) {
        out.push({
          t,
          ch: typeof row?.ch === 'string' ? row.ch : undefined,
          v,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function postLiveDowntimeAction(
  config: BridgeConfig,
  payload: {
    line: string;
    action: 'start' | 'end';
    reason?: string;
    device?: string;
  },
): Promise<{ ok: boolean; error?: string; detail?: any }> {
  try {
    const baseUrl = validateBridgeUrl(config.baseUrl);
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/api/downtime`,
      {
        method: 'POST',
        headers: buildBridgeHeaders(config, true),
        body: JSON.stringify(payload),
      },
      config.timeoutMs,
    );
    if (res.ok && res.body?.ok !== false) {
      return { ok: true, detail: res.body };
    }
    return {
      ok: false,
      error: String(res.body?.error ?? `HTTP ${res.status}`),
      detail: res.body,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message ?? 'Failed to reach /api/downtime',
    };
  }
}

