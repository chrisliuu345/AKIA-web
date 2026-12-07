import { analyzeNormalCapability } from '../analysis/capability';
import { calcRpn, generateControlPlanRows, type FMEAItem } from '../analysis/fmea';
import { analyzeLineBalance, analyzeOEE, type ProcessStep, type ResourceRow } from '../analysis/ie';
import { analyzeSPC, type SPCChartType } from '../analysis/spc';
import { extractNumericSeries, type DataTable } from './dataLoader';

export type MigrationStage = 'v4.8_core' | 'v4.9_next' | 'desktop_only';
export type DifficultyLevel = 'low' | 'medium' | 'high';

export interface ModuleMigrationItem {
  id: string;
  nameZh: string;
  nameEn: string;
  categoryZh: string;
  categoryEn: string;
  stage: MigrationStage;
  includedInV48: boolean;
  migratable: boolean;
  difficulty: DifficultyLevel;
  backendDays: number;
  frontendDays: number;
  qaDays: number;
  pythonSource: string;
  notesZh: string;
  notesEn: string;
}

export interface EstimatorOptions {
  engineers: number;
  daysPerWeek: number;
  includeLiveDashboard: boolean;
  includeLanReadonlyShare: boolean;
  includeSingleLauncher: boolean;
}

export const DEFAULT_ESTIMATOR_OPTIONS: EstimatorOptions = {
  engineers: 1,
  daysPerWeek: 5,
  includeLiveDashboard: true,
  includeLanReadonlyShare: false,
  includeSingleLauncher: true,
};

export const INITIAL_MIGRATION_MODULES: ModuleMigrationItem[] = [
  {
    id: 'spc',
    nameZh: 'SPC 控制图 (I-MR / XBar-R / XBar-S)',
    nameEn: 'SPC Control Charts (I-MR / XBar-R / XBar-S)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/spc/imr.py · xbar_r.py · _rules.py',
    notesZh: '零 Qt 依赖，直接复用 Nelson 八大判异规则与已知值单测',
    notesEn: 'Qt-free engine; reuses all 8 Nelson rules & known-value tests',
  },
  {
    id: 'capability',
    nameZh: '过程能力分析 (Cp / Cpk / Pp / Ppk / Cpm)',
    nameEn: 'Process Capability (Cp / Cpk / Pp / Ppk / Cpm)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/capability/normal_cap.py · auto_cap.py',
    notesZh: '含正态性检验与直方图分布数据，API 可同步扩展 Box-Cox / Johnson',
    notesEn: 'Normal + histogram bins; FastAPI bridge easily adds Box-Cox/Johnson',
  },
  {
    id: 'oee',
    nameZh: 'OEE 设备综合效率与时间损失分解',
    nameEn: 'OEE & Time Loss Breakdown',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/ie/oee.py',
    notesZh: '加权聚合 A×P×Q，支持按车间/班次分组与在线台账编辑',
    notesEn: 'Weighted A×P×Q with group/shift bucketing & editable ledger',
  },
  {
    id: 'line_balance',
    nameZh: '生产线平衡 (LPT + 前置约束)',
    nameEn: 'Line Balancing (LPT + Precedence)',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/ie/line_balance.py',
    notesZh: '需前端绘制改善前后山积图与节拍线，后续可挂接技能约束排班',
    notesEn: 'Before/after Yamazumi charts + takt line; skill scheduling ready',
  },
  {
    id: 'fmea_cp',
    nameZh: 'FMEA 与控制计划联动链 (FMEA → CP)',
    nameEn: 'FMEA & Control Plan Linkage',
    categoryZh: '工程工具',
    categoryEn: 'Engineering',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'core/fmea_engine.py',
    notesZh: '行内编辑 S/O/D 自动重算 RPN，并一键生成控制计划行',
    notesEn: 'Inline S/O/D RPN editing with one-click Control Plan generation',
  },
  {
    id: 'msa',
    nameZh: 'MSA 测量系统分析 (Gage R&R / 属性一致)',
    nameEn: 'MSA (Gage R&R / Attribute Agreement)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/msa/gage_rr.py · attribute_agree.py',
    notesZh: '依赖三列映射（操作员/零件/测量值），Python ANOVA 直接复用',
    notesEn: '3-column mapping (operator/part/measurement); reuses Python ANOVA',
  },
  {
    id: 'hypothesis',
    nameZh: '假设检验 (t 检验 / ANOVA / 方差齐性)',
    nameEn: 'Hypothesis Testing (t-tests / ANOVA)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 1.5,
    qaDays: 0.5,
    pythonSource: 'analysis/hypothesis/t_tests.py · anova.py',
    notesZh: 'scipy 统计检验天然适合 FastAPI 桥接，前端仅需参数表单与结果表',
    notesEn: 'SciPy tests bridge cleanly via REST; lightweight result tables',
  },
  {
    id: 'doe',
    nameZh: 'DOE 实验设计 (全因子 / CCD / Box-Behnken)',
    nameEn: 'DOE (Factorial / CCD / Box-Behnken)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'high',
    backendDays: 2.0,
    frontendDays: 3.5,
    qaDays: 1.0,
    pythonSource: 'analysis/doe/factorial.py · response_surface.py',
    notesZh: '含因子设计生成、主效应/交互效应图与等值线可视化',
    notesEn: 'Design matrix generation plus main/interaction & contour plots',
  },
  {
    id: 'regression',
    nameZh: '回归分析与残差诊断',
    nameEn: 'Linear & Multiple Regression',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/regression/linear_regression.py',
    notesZh: '复用 statsmodels OLS 与残差四图数据输出',
    notesEn: 'Reuses statsmodels OLS & residual diagnostic series',
  },
  {
    id: 'reliability',
    nameZh: '可靠性分析 (Weibull / MTBF / 生存曲线)',
    nameEn: 'Reliability (Weibull / MTBF / Survival)',
    categoryZh: '工程工具',
    categoryEn: 'Engineering',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/reliability/weibull.py · mtbf.py',
    notesZh: '直接复用 lifelines / scipy MLE，避免浏览器端数值迭代收敛问题',
    notesEn: 'Reuses lifelines/scipy MLE without browser convergence issues',
  },
  {
    id: 'pareto_fishbone',
    nameZh: '帕累托图 / 鱼骨图 / 8D / PPAP 链路',
    nameEn: 'Pareto, Fishbone, 8D & PPAP Chain',
    categoryZh: '工程工具',
    categoryEn: 'Engineering',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 3.0,
    qaDays: 0.5,
    pythonSource: 'analysis/quality/eight_d_engine.py · ppap_engine.py',
    notesZh: '串联五链贯通闭环，支持项目上下文统一持久化',
    notesEn: 'Completes the 5-chain quality workflow with shared project context',
  },
  {
    id: 'ie_extended',
    nameZh: '工时研究 / 工作抽样 / SMED / TPM / VSM',
    nameEn: 'Time Study, Work Sampling, SMED, TPM, VSM',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'medium',
    backendDays: 2.5,
    frontendDays: 4.5,
    qaDays: 1.0,
    pythonSource: 'analysis/ie/time_study.py · smed.py · vsm.py',
    notesZh: '除 VSM 画布外均为标准表单 + 图表，边际适配成本低',
    notesEn: 'Form + chart workflows except VSM canvas; low marginal effort',
  },
  {
    id: 'reports',
    nameZh: '合规报告导出 (PDF / Word / Excel / PPTX)',
    nameEn: 'Compliance Reports (PDF / Word / Excel / PPTX)',
    categoryZh: '分析报告',
    categoryEn: 'Reports',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.5,
    frontendDays: 1.0,
    qaDays: 0.5,
    pythonSource: 'output/pdf_report.py · word_report.py · excel_report.py',
    notesZh: '由 FastAPI 直接流式下载服务端生成的 reportlab/docx 文件',
    notesEn: 'FastAPI streams reportlab/python-docx exports directly to browser',
  },
  {
    id: 'connectors',
    nameZh: '本地串口量具与工业协议连接器 (RS232 / OPC UA / Modbus)',
    nameEn: 'Serial Gages & Industrial Connectors (OPC UA / Modbus)',
    categoryZh: '桌面专属',
    categoryEn: 'Desktop Only',
    stage: 'desktop_only',
    includedInV48: false,
    migratable: false,
    difficulty: 'high',
    backendDays: 0,
    frontendDays: 0,
    qaDays: 0,
    pythonSource: 'connectors/plugins/ · core/devices/',
    notesZh: '保留在桌面/本机采集守护进程中，网页端仅通过 WebSocket 订阅数据流',
    notesEn: 'Stays in local daemon/desktop host; browser subscribes over WebSocket',
  },
  {
    id: 'mcp_native',
    nameZh: '本地 MCP stdio 服务与加密系统钥匙串',
    nameEn: 'Local MCP stdio Service & OS Keyring',
    categoryZh: '桌面专属',
    categoryEn: 'Desktop Only',
    stage: 'desktop_only',
    includedInV48: false,
    migratable: false,
    difficulty: 'medium',
    backendDays: 0,
    frontendDays: 0,
    qaDays: 0,
    pythonSource: 'akia_sdk/mcp.py · core/secret_store.py',
    notesZh: '仅面向本机进程通信与操作系统凭据库，无需迁移至浏览器端',
    notesEn: 'OS-local stdio transport & native keyring; remains host-side only',
  },
];

export interface PhaseBreakdown {
  id: string;
  phase: string;
  titleZh: string;
  titleEn: string;
  difficulty: DifficultyLevel;
  days: number;
  detailZh: string;
  detailEn: string;
}

export interface EffortEstimate {
  selectedCount: number;
  phases: PhaseBreakdown[];
  totalDays: number;
  calendarWeeks: number;
  overallDifficulty: DifficultyLevel;
  savingsVsPureJsPct: number;
}

export function computeEffortEstimate(
  modules: ModuleMigrationItem[],
  opts: EstimatorOptions,
): EffortEstimate {
  const selected = modules.filter((m) => m.migratable && m.includedInV48);
  const backendSum = selected.reduce((s, m) => s + m.backendDays, 0);
  const frontendSum = selected.reduce((s, m) => s + m.frontendDays, 0);
  const qaSum = selected.reduce((s, m) => s + m.qaDays, 0);

  const phaseADays = 4.5 + (opts.includeLanReadonlyShare ? 1.5 : 0);
  const phaseBDays = Math.max(1, backendSum) + (opts.includeLiveDashboard ? 1.5 : 0);
  const phaseCDays = Math.max(2, frontendSum) + (opts.includeLiveDashboard ? 1.5 : 0);
  const phaseDDays = 2.0 + qaSum + (opts.includeSingleLauncher ? 1.5 : 0);

  const totalDays = Number((phaseADays + phaseBDays + phaseCDays + phaseDDays).toFixed(1));
  const effCapacity = Math.max(1, opts.engineers) * Math.max(1, opts.daysPerWeek);
  // Parallel efficiency factor when > 1 engineer (coordination overhead)
  const parallelFactor = opts.engineers > 1 ? 0.85 : 1.0;
  const calendarWeeks = Number((totalDays / (effCapacity * parallelFactor)).toFixed(1));

  const hasHigh = selected.some((m) => m.difficulty === 'high');
  const overallDifficulty: DifficultyLevel =
    hasHigh || selected.length >= 9 ? 'high' : selected.length >= 6 ? 'medium' : 'low';

  const phases: PhaseBreakdown[] = [
    {
      id: 'phase-a',
      phase: 'Phase A',
      titleZh: '契约底座与 FastAPI 桥接骨架',
      titleEn: 'Contract Foundation & FastAPI Bridge',
      difficulty: 'low',
      days: Number(phaseADays.toFixed(1)),
      detailZh: '统一 schema_version 响应封装、文件上传内存会话、局域网 CORS 与静态产物托管',
      detailEn: 'schema_version envelope, upload session store, LAN CORS & static bundle hosting',
    },
    {
      id: 'phase-b',
      phase: 'Phase B',
      titleZh: 'Python 核心引擎 API 适配层',
      titleEn: 'Python Engine REST/WS Endpoints',
      difficulty: hasHigh ? 'medium' : 'low',
      days: Number(phaseBDays.toFixed(1)),
      detailZh: `封装已勾选 ${selected.length} 个模块的 analysis/ & core/ 调用并补齐已知值一致性回归`,
      detailEn: `Wrap ${selected.length} selected modules over analysis/ & core/ with known-value parity tests`,
    },
    {
      id: 'phase-c',
      phase: 'Phase C',
      titleZh: 'React + Vite 网页工作台与图表',
      titleEn: 'React + Vite Workbench & Canvas Charts',
      difficulty: 'medium',
      days: Number(phaseCDays.toFixed(1)),
      detailZh: '暗色主题布局、Excel/CSV 导入选列、Canvas 高分屏图表与本地状态持久化',
      detailEn: 'Dark workbench UI, Excel/CSV column picker, high-DPI Canvas charts & local persistence',
    },
    {
      id: 'phase-d',
      phase: 'Phase D',
      titleZh: '单机/局域网打包与联调验收',
      titleEn: 'Single-Host / LAN Packaging & Verification',
      difficulty: 'low',
      days: Number(phaseDDays.toFixed(1)),
      detailZh: '一键启动脚本/打包入口、跨平台端口检测、边界值容错与端到端冒烟',
      detailEn: 'Single-command launcher, port conflict guard, edge-case validation & E2E smoke',
    },
  ];

  return {
    selectedCount: selected.length,
    phases,
    totalDays,
    calendarWeeks,
    overallDifficulty,
    savingsVsPureJsPct: 62,
  };
}

/* ==================== API Contract Sandbox ==================== */

export type SandboxEndpointId = 'spc' | 'capability' | 'oee' | 'line_balance' | 'fmea_cp';

export interface SandboxEndpointDef {
  id: SandboxEndpointId;
  method: 'POST';
  path: string;
  labelZh: string;
  labelEn: string;
  pythonTarget: string;
  fastApiSnippet: string;
}

export const SANDBOX_ENDPOINTS: SandboxEndpointDef[] = [
  {
    id: 'spc',
    method: 'POST',
    path: '/api/v1/spc/analyze',
    labelZh: 'SPC 控制图分析',
    labelEn: 'SPC Control Chart',
    pythonTarget: 'analysis.spc.imr / xbar_r / xbar_s',
    fastApiSnippet: `@router.post("/api/v1/spc/analyze")
def api_spc_analyze(req: SPCAnalyzeRequest):
    series = pd.Series(req.values, dtype=float)
    if req.chart_type == "I-MR":
        raw = imr.analyze(series)
    elif req.chart_type == "XBar-S":
        raw = xbar_s.analyze(series, subgroup_size=req.subgroup_size)
    else:
        raw = xbar_r.analyze(series, subgroup_size=req.subgroup_size)
    return {
        "schema_version": "1.0",
        "status": "ok",
        "data": sanitize_nan(raw),
    }`,
  },
  {
    id: 'capability',
    method: 'POST',
    path: '/api/v1/capability/normal',
    labelZh: '正态过程能力分析',
    labelEn: 'Normal Process Capability',
    pythonTarget: 'analysis.capability.normal_cap.analyze',
    fastApiSnippet: `@router.post("/api/v1/capability/normal")
def api_normal_capability(req: CapabilityRequest):
    series = pd.Series(req.values, dtype=float)
    raw = normal_cap.analyze(
        series,
        usl=req.usl,
        lsl=req.lsl,
        target=req.target,
        subgroup_size=req.subgroup_size,
    )
    return {
        "schema_version": "1.0",
        "status": "ok",
        "data": sanitize_nan(raw),
    }`,
  },
  {
    id: 'oee',
    method: 'POST',
    path: '/api/v1/ie/oee',
    labelZh: 'OEE 设备综合效率',
    labelEn: 'OEE Effectiveness',
    pythonTarget: 'analysis.ie.oee.OEEEngine.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/oee")
def api_oee_analyze(req: OEEAnalyzeRequest):
    resources = [Resource(**r.model_dump()) for r in req.resources]
    raw = OEEEngine().analyze(resources, group_by=req.group_by)
    return {
        "schema_version": "1.0",
        "status": "ok" if not raw.get("error") else "error",
        "data": raw,
    }`,
  },
  {
    id: 'line_balance',
    method: 'POST',
    path: '/api/v1/ie/line-balance',
    labelZh: 'LPT 生产线平衡',
    labelEn: 'LPT Line Balancing',
    pythonTarget: 'analysis.ie.line_balance.LineBalanceEngine.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/line-balance")
def api_line_balance(req: LineBalanceRequest):
    procs = [Process(**p.model_dump()) for p in req.processes]
    raw = LineBalanceEngine().analyze(procs, takt=req.takt)
    return {
        "schema_version": "1.0",
        "status": "ok" if not raw.get("error") else "error",
        "data": raw,
    }`,
  },
  {
    id: 'fmea_cp',
    method: 'POST',
    path: '/api/v1/engineering/fmea/to-cp',
    labelZh: 'FMEA → 控制计划映射',
    labelEn: 'FMEA to Control Plan',
    pythonTarget: 'core.fmea_engine.FMEAEngine.generate_cp_rows',
    fastApiSnippet: `@router.post("/api/v1/engineering/fmea/to-cp")
def api_fmea_to_cp(req: FMEAToCPRequest):
    items = [FMEAItem.from_dict(d) for d in req.items]
    cp_rows = FMEAEngine.generate_cp_rows(items, rpn_threshold=req.rpn_threshold)
    return {
        "schema_version": "1.0",
        "status": "ok",
        "data": {
            "stats": FMEAEngine.get_stats(items),
            "control_plan_rows": cp_rows,
        },
    }`,
  },
];

export interface WorkspaceLiveData {
  table: DataTable;
  oeeResources: ResourceRow[];
  lineProcesses: ProcessStep[];
  fmeaItems: FMEAItem[];
}

export function buildDefaultPayload(
  endpointId: SandboxEndpointId,
  live: WorkspaceLiveData,
): Record<string, unknown> {
  const firstCol = live.table.numericColumns[0] ?? live.table.columns[0] ?? '直径_mm';
  const series = extractNumericSeries(live.table, firstCol).slice(0, 30);

  switch (endpointId) {
    case 'spc':
      return {
        dataset: live.table.name,
        column: firstCol,
        chart_type: 'I-MR',
        subgroup_size: 5,
        values: series,
      };
    case 'capability':
      return {
        dataset: live.table.name,
        column: firstCol,
        usl: 10.4,
        lsl: 9.6,
        target: 10.0,
        subgroup_size: 5,
        values: series,
      };
    case 'oee':
      return {
        group_by: 'group',
        resources: live.oeeResources.map((r) => ({
          name: r.name,
          group: r.group,
          shift: r.shift,
          available_time: r.availableTime,
          downtime: r.downtime,
          ideal_cycle_time: r.idealCycleTime,
          total_qty: r.totalQty,
          good_qty: r.goodQty,
        })),
      };
    case 'line_balance':
      return {
        takt: 32,
        processes: live.lineProcesses.map((p) => ({
          process_id: p.processId,
          process_name: p.processName,
          cycle_time: p.cycleTime,
          predecessors: p.predecessors,
        })),
      };
    case 'fmea_cp':
      return {
        rpn_threshold: 100,
        items: live.fmeaItems.map((it) => ({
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
      };
  }
}

export interface ContractExecutionResult {
  httpStatus: number;
  durationMs: number;
  envelope: Record<string, unknown>;
}

export function executeSandboxContract(
  endpointId: SandboxEndpointId,
  rawJson: string,
): ContractExecutionResult {
  const start = performance.now();
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: any) {
    return {
      httpStatus: 400,
      durationMs: Number((performance.now() - start).toFixed(2)),
      envelope: {
        schema_version: '1.0',
        status: 'error',
        error: {
          code: 'INVALID_JSON',
          message: err?.message ?? 'Request body is not valid JSON',
        },
      },
    };
  }

  try {
    let data: unknown;
    const warnings: string[] = [];

    if (endpointId === 'spc') {
      const vals = Array.isArray(parsed.values) ? parsed.values.map(Number) : [];
      const chartType = (['I-MR', 'XBar-R', 'XBar-S'].includes(parsed.chart_type)
        ? parsed.chart_type
        : 'I-MR') as SPCChartType;
      const subgroupSize = Number(parsed.subgroup_size) || 5;
      const res = analyzeSPC(vals, chartType, subgroupSize);
      data = {
        chart_type: res.chartType,
        num_points: res.numPoints,
        subgroup_size: res.subgroupSize,
        summary: {
          center_line: res.summary.centerLine,
          spread_mean: res.summary.spreadMean,
          sigma_hat: res.summary.sigmaHat,
          total_violations: res.summary.totalViolations,
          in_control: res.summary.inControl,
        },
        primary_limits: {
          ucl: res.primaryChart.ucl,
          cl: res.primaryChart.cl,
          lcl: res.primaryChart.lcl,
        },
        violations: res.primaryChart.violations.slice(0, 12).map((v) => ({
          point: v.point,
          rule: v.rule,
          value: v.value,
          desc: v.descZh,
        })),
      };
    } else if (endpointId === 'capability') {
      const vals = Array.isArray(parsed.values) ? parsed.values.map(Number) : [];
      const usl = parsed.usl === null || parsed.usl === undefined ? null : Number(parsed.usl);
      const lsl = parsed.lsl === null || parsed.lsl === undefined ? null : Number(parsed.lsl);
      const target = parsed.target === null || parsed.target === undefined ? null : Number(parsed.target);
      const subgroupSize = Number(parsed.subgroup_size) || 5;
      const res = analyzeNormalCapability(vals, usl, lsl, target, subgroupSize);
      data = {
        sample_size: res.sampleSize,
        mean: res.mean,
        std_overall: res.stdOverall,
        std_within: res.stdWithin,
        capability: {
          cp: res.cp,
          cpk: res.cpk,
          pp: res.pp,
          ppk: res.ppk,
          cpm: res.cpm,
          ppm_total: res.ppmTotal,
          expected_yield_overall: res.expectedYieldOverall,
          sigma_level: res.sigmaLevel,
          grade: res.grade,
        },
        normality: res.normality,
      };
    } else if (endpointId === 'oee') {
      const rawRows = Array.isArray(parsed.resources) ? parsed.resources : [];
      const rows: ResourceRow[] = rawRows.map((r: any, idx: number) => ({
        id: `api-${idx}`,
        name: String(r.name ?? `EQ-${idx + 1}`),
        group: String(r.group ?? ''),
        shift: String(r.shift ?? ''),
        availableTime: Number(r.available_time ?? r.availableTime ?? 0),
        downtime: Number(r.downtime ?? 0),
        idealCycleTime: Number(r.ideal_cycle_time ?? r.idealCycleTime ?? 0),
        totalQty: Number(r.total_qty ?? r.totalQty ?? 0),
        goodQty: Number(r.good_qty ?? r.goodQty ?? 0),
      }));
      const groupBy = parsed.group_by === 'shift' || parsed.group_by === 'all' ? parsed.group_by : 'group';
      const res = analyzeOEE(rows, groupBy);
      if (res.error) throw new Error(res.error);
      warnings.push(...res.warnings);
      data = {
        overall: res.overall,
        buckets: res.buckets,
      };
    } else if (endpointId === 'line_balance') {
      const rawProcs = Array.isArray(parsed.processes) ? parsed.processes : [];
      const procs: ProcessStep[] = rawProcs.map((p: any, idx: number) => ({
        processId: String(p.process_id ?? p.processId ?? `P${idx + 1}`),
        processName: String(p.process_name ?? p.processName ?? `Step ${idx + 1}`),
        cycleTime: Number(p.cycle_time ?? p.cycleTime ?? 0),
        predecessors: Array.isArray(p.predecessors) ? p.predecessors.map(String) : [],
      }));
      const takt = parsed.takt ? Number(parsed.takt) : null;
      const res = analyzeLineBalance(procs, takt);
      if (res.error) throw new Error(res.error);
      warnings.push(...res.warnings);
      data = {
        takt: res.takt,
        current: res.current,
        balanced: res.balanced,
        stations: res.stations,
      };
    } else {
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const items: FMEAItem[] = rawItems.map((it: any, idx: number) => ({
        id: `api-fmea-${idx}`,
        function: String(it.function ?? ''),
        failureMode: String(it.failure_mode ?? it.failureMode ?? ''),
        effect: String(it.effect ?? ''),
        severity: Number(it.severity ?? 1),
        cause: String(it.cause ?? ''),
        occurrence: Number(it.occurrence ?? 1),
        control: String(it.control ?? ''),
        detection: Number(it.detection ?? 1),
        recommendedAction: String(it.recommended_action ?? it.recommendedAction ?? ''),
        responsible: String(it.responsible ?? ''),
        actionStatus: String(it.action_status ?? it.actionStatus ?? ''),
      }));
      const threshold = Number(parsed.rpn_threshold ?? 100);
      const cpRows = generateControlPlanRows(items, threshold);
      data = {
        rpn_threshold: threshold,
        input_count: items.length,
        max_rpn: items.length ? Math.max(...items.map(calcRpn)) : 0,
        generated_cp_count: cpRows.length,
        control_plan_rows: cpRows,
      };
    }

    const durationMs = Number((performance.now() - start).toFixed(2));
    const endpointMeta = SANDBOX_ENDPOINTS.find((e) => e.id === endpointId)!;
    return {
      httpStatus: 200,
      durationMs,
      envelope: {
        schema_version: '1.0',
        endpoint: `${endpointMeta.method} ${endpointMeta.path}`,
        status: 'ok',
        duration_ms: durationMs,
        warnings,
        data,
      },
    };
  } catch (err: any) {
    const durationMs = Number((performance.now() - start).toFixed(2));
    return {
      httpStatus: 422,
      durationMs,
      envelope: {
        schema_version: '1.0',
        status: 'error',
        duration_ms: durationMs,
        error: {
          code: 'VALIDATION_OR_COMPUTE_ERROR',
          message: err?.message ?? 'Contract validation failed',
        },
      },
    };
  }
}

export function generateMarkdownPlan(
  modules: ModuleMigrationItem[],
  opts: EstimatorOptions,
  estimate: EffortEstimate,
): string {
  const included = modules.filter((m) => m.migratable && m.includedInV48);
  const deferred = modules.filter((m) => m.migratable && !m.includedInV48);
  const desktopOnly = modules.filter((m) => !m.migratable);

  const lines: string[] = [
    '# AKIA-web 本地软件孪生与拓展工程计划（对应 AKIA v4.8 桥接层）',
    '',
    `- **项目定位**: AKIA 本地桌面端软件的独立 Web 孪生与拓展伴侣（非桌面仓库分支）`,
    `- **开源协议**: Apache License 2.0`,
    `- **技术路线**: FastAPI 桥接层复用 Python \`analysis/\` & \`core/\` 引擎 + \`AKIA-web\` React/Vite 前端`,
    `- **部署形态**: 单机 / 车间局域网自托管（延续无账号、本地优先）`,
    `- **人力配置**: ${opts.engineers} 名全栈工程师 · 每周 ${opts.daysPerWeek} 有效工作日`,
    `- **总预估工作量**: **${estimate.totalDays} 人日**（约 **${estimate.calendarWeeks} 周**）`,
    `- **纳入 v4.8 模块数**: ${included.length} 项`,
    '',
    '## 一、四阶段工程量拆解',
    '',
    '| 阶段 | 内容 | 难度 | 预估人日 |',
    '| :--- | :--- | :--- | ---: |',
    ...estimate.phases.map((p) => `| ${p.phase} | ${p.titleZh} | ${p.difficulty} | ${p.days} |`),
    '',
    '## 二、v4.8 首批桥接模块范围',
    '',
    '| 模块 | 分类 | Python 复用源 | 后端(d) | 前端(d) | 测试(d) |',
    '| :--- | :--- | :--- | ---: | ---: | ---: |',
    ...included.map(
      (m) =>
        `| ${m.nameZh} | ${m.categoryZh} | \`${m.pythonSource}\` | ${m.backendDays} | ${m.frontendDays} | ${m.qaDays} |`,
    ),
    '',
    '## 三、v4.9+ 后续渐进迁移模块',
    '',
    ...deferred.map((m) => `- ${m.nameZh}（${m.backendDays + m.frontendDays + m.qaDays} 人日）— ${m.notesZh}`),
    '',
    '## 四、保留在桌面/本机宿主侧的能力',
    '',
    ...desktopOnly.map((m) => `- ${m.nameZh} — ${m.notesZh}`),
    '',
  ];
  return lines.join('\n');
}

export function generateOpenApiDraft(): Record<string, unknown> {
  const paths: Record<string, unknown> = {};
  for (const ep of SANDBOX_ENDPOINTS) {
    paths[ep.path] = {
      post: {
        summary: ep.labelEn,
        description: `Bridges directly to Python module: ${ep.pythonTarget}`,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Standardized AKIA schema_version 1.0 response envelope',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    schema_version: { type: 'string', example: '1.0' },
                    status: { type: 'string', example: 'ok' },
                    duration_ms: { type: 'number' },
                    warnings: { type: 'array', items: { type: 'string' } },
                    data: { type: 'object' },
                  },
                },
              },
            },
          },
        },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'AKIA-web Companion Bridge API (v4.8)',
      version: '4.8.0-draft',
      license: {
        name: 'Apache-2.0',
        url: 'https://www.apache.org/licenses/LICENSE-2.0',
      },
      description: 'Local-first FastAPI bridge connecting AKIA-web (companion Web Twin & Extension) to AKIA Qt-free Python analysis and core engines.',
    },
    paths,
  };
}
