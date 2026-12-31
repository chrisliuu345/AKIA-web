import { APP_VERSION } from '../analysis/constants';
import type { CleaningLogEntry } from '../analysis/dataExplorer';
import type { ControlPlanRow, FMEAItem } from '../analysis/fmea';
import type { ProcessStep, ResourceRow } from '../analysis/ie';
import type {
  LineBalanceBaseline,
  LotAqlRecord,
  MsaConclusionSnapshot,
  MsaGateConfig,
  QualityCharacteristic,
} from '../analysis/qualityClosure';
import type { EightDStep, FishboneBranchKey, FishboneData } from '../analysis/qualityEngineering';
import type { MaterialFlowMode, VSMConfig, VSMProcessNode } from '../analysis/vsmEngine';
import {
  DEFAULT_BRIDGE_CONFIG,
  validateBridgeUrl,
  type BridgeConfig,
} from '../api/akiaClient';
import type { DataTable } from './dataLoader';

export const WORKSPACE_SNAPSHOT_FORMAT = 'akia-web-snapshot';
export const WORKSPACE_SNAPSHOT_SCHEMA_VERSION = '1.0';

const FISHBONE_BRANCH_KEYS: FishboneBranchKey[] = [
  'man',
  'machine',
  'material',
  'method',
  'measurement',
  'environment',
];

export interface WorkspaceSnapshot {
  schema_version: '1.0';
  format: 'akia-web-snapshot';
  app_version: string;
  exported_at: string;
  dataset: DataTable;
  original_dataset?: DataTable;
  cleaning_log?: CleaningLogEntry[];
  oee_resources: ResourceRow[];
  line_processes: ProcessStep[];
  fmea_items: FMEAItem[];
  control_plan: ControlPlanRow[];
  vsm_config?: VSMConfig;
  fishbone?: FishboneData;
  eight_d?: EightDStep[];
  characteristics?: QualityCharacteristic[];
  msa_gate_config?: MsaGateConfig;
  lot_aql_records?: LotAqlRecord[];
  line_balance_baseline?: LineBalanceBaseline;
  bridge_config?: BridgeConfig;
}

export interface SnapshotSourceState {
  table: DataTable;
  originalTable?: DataTable;
  cleaningLog?: CleaningLogEntry[];
  oeeResources: ResourceRow[];
  lineProcesses: ProcessStep[];
  fmeaItems: FMEAItem[];
  controlPlan: ControlPlanRow[];
  vsmConfig?: VSMConfig;
  fishbone?: FishboneData;
  eightD?: EightDStep[];
  characteristics?: QualityCharacteristic[];
  msaGateConfig?: MsaGateConfig;
  lotAqlRecords?: LotAqlRecord[];
  lineBalanceBaseline?: LineBalanceBaseline | null;
  bridgeConfig: BridgeConfig;
}

function cloneTable(ds: DataTable): DataTable {
  return {
    name: ds.name,
    source: ds.source,
    sheetNames: [...ds.sheetNames],
    activeSheet: ds.activeSheet,
    columns: [...ds.columns],
    numericColumns: [...ds.numericColumns],
    rows: ds.rows.map((r) => ({ ...r })),
    loadedAt: ds.loadedAt,
  };
}

function cloneFishbone(fb: FishboneData): FishboneData {
  const branches = {} as Record<FishboneBranchKey, string[]>;
  for (const key of FISHBONE_BRANCH_KEYS) {
    branches[key] = Array.isArray(fb.branches[key]) ? [...fb.branches[key]] : [];
  }
  return { problem: fb.problem, branches };
}

function cloneVsmConfig(cfg: VSMConfig): VSMConfig {
  return {
    name: cfg.name,
    supplierName: cfg.supplierName,
    customerName: cfg.customerName,
    dailyDemand: cfg.dailyDemand,
    availableSecPerDay: cfg.availableSecPerDay,
    finishedWip: cfg.finishedWip,
    processes: cfg.processes.map((p) => ({ ...p })),
  };
}

export function buildWorkspaceSnapshot(state: SnapshotSourceState): WorkspaceSnapshot {
  const snapshot: WorkspaceSnapshot = {
    schema_version: WORKSPACE_SNAPSHOT_SCHEMA_VERSION,
    format: WORKSPACE_SNAPSHOT_FORMAT,
    app_version: APP_VERSION,
    exported_at: new Date().toISOString(),
    dataset: cloneTable(state.table),
    oee_resources: state.oeeResources.map((r) => ({ ...r })),
    line_processes: state.lineProcesses.map((p) => ({
      ...p,
      predecessors: [...p.predecessors],
    })),
    fmea_items: state.fmeaItems.map((it) => ({ ...it })),
    control_plan: state.controlPlan.map((cp) => ({ ...cp })),
    bridge_config: {
      mode: state.bridgeConfig.mode,
      baseUrl: state.bridgeConfig.baseUrl,
      wsPath: state.bridgeConfig.wsPath || DEFAULT_BRIDGE_CONFIG.wsPath,
      timeoutMs: state.bridgeConfig.timeoutMs,
      autoFallback: state.bridgeConfig.autoFallback,
    },
  };

  if (state.originalTable) {
    snapshot.original_dataset = cloneTable(state.originalTable);
  }
  if (state.cleaningLog && state.cleaningLog.length > 0) {
    snapshot.cleaning_log = state.cleaningLog.map((entry) => ({ ...entry }));
  }
  if (state.vsmConfig) {
    snapshot.vsm_config = cloneVsmConfig(state.vsmConfig);
  }
  if (state.fishbone) {
    snapshot.fishbone = cloneFishbone(state.fishbone);
  }
  if (state.eightD && state.eightD.length > 0) {
    snapshot.eight_d = state.eightD.map((step) => ({ ...step }));
  }
  if (state.characteristics && state.characteristics.length > 0) {
    snapshot.characteristics = state.characteristics.map((c) => ({
      ...c,
      latestMsa: c.latestMsa ? { ...c.latestMsa } : c.latestMsa,
    }));
  }
  if (state.msaGateConfig) {
    snapshot.msa_gate_config = { ...state.msaGateConfig };
  }
  if (state.lotAqlRecords && state.lotAqlRecords.length > 0) {
    snapshot.lot_aql_records = state.lotAqlRecords.map((r) => ({ ...r }));
  }
  if (state.lineBalanceBaseline) {
    snapshot.line_balance_baseline = { ...state.lineBalanceBaseline };
  }

  return snapshot;
}

export function downloadWorkspaceSnapshot(state: SnapshotSourceState): string {
  const snapshot = buildWorkspaceSnapshot(state);
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');
  const filename = `akia-workspace-${stamp}.akia-web.json`;
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return filename;
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toSafeString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function parseDataTable(raw: unknown, fallbackName: string): DataTable {
  const ds = raw as Record<string, unknown> | null;
  if (!ds || typeof ds !== 'object' || !Array.isArray(ds.columns) || !Array.isArray(ds.rows)) {
    throw new Error('快照缺少合法的 dataset 工作表结构');
  }
  const columns = ds.columns.map((c: unknown) => toSafeString(c).trim()).filter(Boolean);
  if (columns.length === 0) {
    throw new Error('快照 dataset 不包含有效列');
  }
  const rows: Record<string, string | number | null>[] = ds.rows.map((row: unknown) => {
    const rec = row && typeof row === 'object' ? (row as Record<string, unknown>) : null;
    const clean: Record<string, string | number | null> = {};
    for (const col of columns) {
      const v = rec ? rec[col] : null;
      if (v === null || v === undefined || v === '') {
        clean[col] = null;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        clean[col] = v;
      } else {
        const num = Number(v);
        clean[col] = typeof v === 'string' && v.trim() !== '' && Number.isFinite(num) ? num : String(v);
      }
    }
    return clean;
  });

  const numericColumns = columns.filter((col: string) => {
    let valid = 0;
    for (const r of rows) {
      if (typeof r[col] === 'number' && Number.isFinite(r[col] as number)) valid++;
    }
    return valid >= Math.min(2, rows.length);
  });

  return {
    name: toSafeString(ds.name, fallbackName),
    source: ds.source === 'sample' ? 'sample' : 'upload',
    sheetNames:
      Array.isArray(ds.sheetNames) && ds.sheetNames.length > 0
        ? ds.sheetNames.map((s: unknown) => toSafeString(s, 'Sheet1'))
        : ['Sheet1'],
    activeSheet: toSafeString(ds.activeSheet, 'Sheet1'),
    columns,
    numericColumns,
    rows,
    loadedAt: toSafeString(ds.loadedAt, new Date().toLocaleTimeString('zh-CN', { hour12: false })),
  };
}

function parseVsmConfig(raw: unknown): VSMConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const cfg = raw as Record<string, unknown>;
  if (!Array.isArray(cfg.processes) || cfg.processes.length === 0) return undefined;

  const processes: VSMProcessNode[] = cfg.processes.map((item: unknown, idx: number): VSMProcessNode => {
    const p = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const flowMode: MaterialFlowMode = p.flowMode === 'pull' ? 'pull' : 'push';
    return {
      id: toSafeString(p.id, `p-snap-${idx + 1}`),
      name: toSafeString(p.name, `Process ${idx + 1}`),
      cycleTimeSec: Math.max(0, toFiniteNumber(p.cycleTimeSec, 0)),
      changeoverMin: Math.max(0, toFiniteNumber(p.changeoverMin, 0)),
      uptimePct: Math.max(1, Math.min(100, toFiniteNumber(p.uptimePct, 100))),
      fpyPct: Math.max(0, Math.min(100, toFiniteNumber(p.fpyPct, 100))),
      operators: Math.max(0, toFiniteNumber(p.operators, 1)),
      wipBefore: Math.max(0, toFiniteNumber(p.wipBefore, 0)),
      flowMode,
    };
  });

  return {
    name: toSafeString(cfg.name, 'Imported VSM'),
    supplierName: toSafeString(cfg.supplierName, 'Supplier'),
    customerName: toSafeString(cfg.customerName, 'Customer'),
    dailyDemand: Math.max(1, toFiniteNumber(cfg.dailyDemand, 1)),
    availableSecPerDay: Math.max(60, toFiniteNumber(cfg.availableSecPerDay, 28800)),
    finishedWip: Math.max(0, toFiniteNumber(cfg.finishedWip, 0)),
    processes,
  };
}

function parseFishbone(raw: unknown): FishboneData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const fb = raw as Record<string, unknown>;
  const rawBranches =
    fb.branches && typeof fb.branches === 'object' ? (fb.branches as Record<string, unknown>) : {};
  const branches = {} as Record<FishboneBranchKey, string[]>;
  for (const key of FISHBONE_BRANCH_KEYS) {
    const arr = rawBranches[key];
    branches[key] = Array.isArray(arr)
      ? arr.map((item: unknown) => toSafeString(item).trim()).filter(Boolean)
      : [];
  }
  return {
    problem: toSafeString(fb.problem, ''),
    branches,
  };
}

function parseEightD(raw: unknown): EightDStep[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.map((item: unknown, idx: number): EightDStep => {
    const s = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const status =
      s.status === 'done' || s.status === 'in_progress' || s.status === 'pending'
        ? s.status
        : 'pending';
    return {
      code: toSafeString(s.code, `D${idx + 1}`),
      titleZh: toSafeString(s.titleZh, `D${idx + 1}`),
      titleEn: toSafeString(s.titleEn, `D${idx + 1}`),
      owner: toSafeString(s.owner, ''),
      status,
      content: toSafeString(s.content, ''),
    };
  });
}

function parseCleaningLog(raw: unknown): CleaningLogEntry[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.map((item: unknown, idx: number): CleaningLogEntry => {
    const entry = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    return {
      id: toSafeString(entry.id, `clean-snap-${idx + 1}`),
      time: toSafeString(entry.time, ''),
      descZh: toSafeString(entry.descZh, ''),
      descEn: toSafeString(entry.descEn, ''),
    };
  });
}

function toNullableFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseMsaSnapshot(raw: unknown): MsaConclusionSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const pctStudyVar = Number(m.pctStudyVar);
  const ndc = Number(m.ndc);
  if (!Number.isFinite(pctStudyVar) || !Number.isFinite(ndc)) return null;
  const verdict =
    m.verdict === 'acceptable' || m.verdict === 'marginal' || m.verdict === 'unacceptable'
      ? m.verdict
      : pctStudyVar <= 10
        ? 'acceptable'
        : pctStudyVar <= 30
          ? 'marginal'
          : 'unacceptable';
  return {
    pctStudyVar: Math.max(0, pctStudyVar),
    pctTolerance: toNullableFiniteNumber(m.pctTolerance),
    ndc: Math.max(0, Math.round(ndc)),
    verdict,
    evaluatedAt: toSafeString(m.evaluatedAt, ''),
    note: typeof m.note === 'string' ? m.note : undefined,
  };
}

function parseCharacteristics(raw: unknown): QualityCharacteristic[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  return raw.map((item: unknown, idx: number): QualityCharacteristic => {
    const c = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    return {
      id: toSafeString(c.id, `char-snap-${idx + 1}`),
      name: toSafeString(c.name, `Characteristic ${idx + 1}`),
      controlPlanOpNo:
        typeof c.controlPlanOpNo === 'string' && c.controlPlanOpNo.trim()
          ? c.controlPlanOpNo.trim()
          : undefined,
      measurementColumn:
        typeof c.measurementColumn === 'string' && c.measurementColumn.trim()
          ? c.measurementColumn.trim()
          : undefined,
      gageId: typeof c.gageId === 'string' ? c.gageId : undefined,
      usl: toNullableFiniteNumber(c.usl),
      lsl: toNullableFiniteNumber(c.lsl),
      target: toNullableFiniteNumber(c.target),
      ucl: toNullableFiniteNumber(c.ucl),
      cl: toNullableFiniteNumber(c.cl),
      lcl: toNullableFiniteNumber(c.lcl),
      latestMsa: parseMsaSnapshot(c.latestMsa),
    };
  });
}

function parseMsaGateConfig(raw: unknown): MsaGateConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const g = raw as Record<string, unknown>;
  return {
    enabled: typeof g.enabled === 'boolean' ? g.enabled : true,
    maxPctStudyVar: Math.max(1, Math.min(100, toFiniteNumber(g.maxPctStudyVar, 30))),
    minNdc: Math.max(1, Math.min(20, Math.round(toFiniteNumber(g.minNdc, 5)))),
    blockWhenUnmeasured: typeof g.blockWhenUnmeasured === 'boolean' ? g.blockWhenUnmeasured : false,
  };
}

function parseLotAqlRecords(raw: unknown): LotAqlRecord[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: LotAqlRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const lotId = toSafeString(r.lotId).trim();
    if (!lotId) continue;
    const severity =
      r.severity === 'tightened' || r.severity === 'reduced' || r.severity === 'normal'
        ? r.severity
        : 'normal';
    const ac = Math.max(0, Math.round(toFiniteNumber(r.ac, 0)));
    const re = Math.max(ac + 1, Math.round(toFiniteNumber(r.re, ac + 1)));
    const observedDefects = Math.max(0, Math.round(toFiniteNumber(r.observedDefects, 0)));
    out.push({
      lotId,
      lotSize: Math.max(1, Math.round(toFiniteNumber(r.lotSize, 1))),
      sampleSize: Math.max(1, Math.round(toFiniteNumber(r.sampleSize, 1))),
      aql: Math.max(0.01, toFiniteNumber(r.aql, 1.0)),
      severity,
      ac,
      re,
      observedDefects,
      accepted: typeof r.accepted === 'boolean' ? r.accepted : observedDefects <= ac,
      recordedAt: toSafeString(r.recordedAt, ''),
    });
  }
  return out.length > 0 ? out : undefined;
}

function parseLineBalanceBaseline(raw: unknown): LineBalanceBaseline | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const b = raw as Record<string, unknown>;
  const source = b.source === 'time_study' ? 'time_study' : 'manual';
  return {
    capturedAt: toSafeString(b.capturedAt, ''),
    source,
    labelZh: toSafeString(b.labelZh, ''),
    labelEn: toSafeString(b.labelEn, ''),
    takt: Math.max(1, toFiniteNumber(b.takt, 32)),
    stationCount: Math.max(0, Math.round(toFiniteNumber(b.stationCount, 0))),
    balancedStationCount: Math.max(0, Math.round(toFiniteNumber(b.balancedStationCount, 0))),
    balanceRate: Math.max(0, Math.min(1, toFiniteNumber(b.balanceRate, 0))),
    bottleneckId: toSafeString(b.bottleneckId, ''),
    bottleneckCt: Math.max(0, toFiniteNumber(b.bottleneckCt, 0)),
    totalCt: Math.max(0, toFiniteNumber(b.totalCt, 0)),
    processCount: Math.max(0, Math.round(toFiniteNumber(b.processCount, 0))),
  };
}

/**
 * Strictly validates and parses an `.akia-web.json` workspace snapshot.
 */
export function parseWorkspaceSnapshot(rawJson: string): WorkspaceSnapshot {
  let parsed: Record<string, unknown>;
  try {
    const value: unknown = JSON.parse(rawJson);
    if (!value || typeof value !== 'object') {
      throw new Error('快照根节点必须为 JSON 对象');
    }
    parsed = value as Record<string, unknown>;
  } catch (err) {
    if (err instanceof Error && err.message === '快照根节点必须为 JSON 对象') {
      throw err;
    }
    throw new Error('快照文件不是有效的 JSON 格式');
  }

  if (parsed.format !== WORKSPACE_SNAPSHOT_FORMAT) {
    throw new Error(`不支持的快照类型，期望 format="${WORKSPACE_SNAPSHOT_FORMAT}"`);
  }
  if (parsed.schema_version !== WORKSPACE_SNAPSHOT_SCHEMA_VERSION) {
    throw new Error(`不支持的 schema_version: ${String(parsed.schema_version ?? 'missing')}`);
  }

  const dataset = parseDataTable(parsed.dataset, 'Imported Snapshot');

  let original_dataset: DataTable | undefined;
  if (parsed.original_dataset !== undefined) {
    try {
      original_dataset = parseDataTable(parsed.original_dataset, dataset.name);
    } catch {
      original_dataset = undefined;
    }
  }

  const cleaning_log = parseCleaningLog(parsed.cleaning_log);

  // Validate OEE resources
  const oee_resources: ResourceRow[] = Array.isArray(parsed.oee_resources)
    ? parsed.oee_resources.map((item: unknown, idx: number): ResourceRow => {
        const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          id: toSafeString(r.id, `r-snap-${idx + 1}`),
          name: toSafeString(r.name, `EQ-${idx + 1}`),
          group: toSafeString(r.group, '默认车间'),
          shift: toSafeString(r.shift, '白班'),
          availableTime: Math.max(0, toFiniteNumber(r.availableTime, 8)),
          downtime: Math.max(0, toFiniteNumber(r.downtime, 0)),
          idealCycleTime: Math.max(0, toFiniteNumber(r.idealCycleTime, 20)),
          totalQty: Math.max(0, toFiniteNumber(r.totalQty, 0)),
          goodQty: Math.max(0, toFiniteNumber(r.goodQty, 0)),
        };
      })
    : [];

  // Validate line balance processes
  const line_processes: ProcessStep[] = Array.isArray(parsed.line_processes)
    ? parsed.line_processes.map((item: unknown, idx: number): ProcessStep => {
        const p = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          processId: toSafeString(p.processId, `P${idx + 1}`),
          processName: toSafeString(p.processName, `工序 ${idx + 1}`),
          cycleTime: Math.max(0, toFiniteNumber(p.cycleTime, 0)),
          predecessors: Array.isArray(p.predecessors)
            ? p.predecessors.map((pr: unknown) => toSafeString(pr).trim()).filter(Boolean)
            : [],
        };
      })
    : [];

  // Validate FMEA items
  const fmea_items: FMEAItem[] = Array.isArray(parsed.fmea_items)
    ? parsed.fmea_items.map((item: unknown, idx: number): FMEAItem => {
        const it = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          id: toSafeString(it.id, `fmea-snap-${idx + 1}`),
          function: toSafeString(it.function, ''),
          failureMode: toSafeString(it.failureMode, ''),
          effect: toSafeString(it.effect, ''),
          severity: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it.severity, 1)))),
          cause: toSafeString(it.cause, ''),
          occurrence: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it.occurrence, 1)))),
          control: toSafeString(it.control, ''),
          detection: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it.detection, 1)))),
          recommendedAction: toSafeString(it.recommendedAction, ''),
          responsible: toSafeString(it.responsible, ''),
          actionStatus: toSafeString(it.actionStatus, ''),
        };
      })
    : [];

  // Validate control plan rows (fix specLimit key & keep legacy specification fallback)
  const control_plan: ControlPlanRow[] = Array.isArray(parsed.control_plan)
    ? parsed.control_plan.map((item: unknown, idx: number): ControlPlanRow => {
        const cp = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          opNo: toSafeString(cp.opNo, String((idx + 1) * 10)),
          processName: toSafeString(cp.processName, ''),
          characteristic: toSafeString(cp.characteristic, ''),
          specLimit: toSafeString(cp.specLimit ?? cp.specification, ''),
          evaluationMethod: toSafeString(cp.evaluationMethod, ''),
          sampleSize: toSafeString(cp.sampleSize, ''),
          frequency: toSafeString(cp.frequency, ''),
          controlMethod: toSafeString(cp.controlMethod, ''),
          reactionPlan: toSafeString(cp.reactionPlan, ''),
          sourceRpn: Math.max(0, toFiniteNumber(cp.sourceRpn, 0)),
        };
      })
    : [];

  const vsm_config = parseVsmConfig(parsed.vsm_config);
  const fishbone = parseFishbone(parsed.fishbone);
  const eight_d = parseEightD(parsed.eight_d);
  const characteristics = parseCharacteristics(parsed.characteristics);
  const msa_gate_config = parseMsaGateConfig(parsed.msa_gate_config);
  const lot_aql_records = parseLotAqlRecords(parsed.lot_aql_records);
  const line_balance_baseline = parseLineBalanceBaseline(parsed.line_balance_baseline);

  let bridge_config: BridgeConfig | undefined;
  if (parsed.bridge_config && typeof parsed.bridge_config === 'object') {
    const bc = parsed.bridge_config as Record<string, unknown>;
    try {
      bridge_config = {
        mode: bc.mode === 'bridge' ? 'bridge' : 'standalone',
        baseUrl: validateBridgeUrl(toSafeString(bc.baseUrl, DEFAULT_BRIDGE_CONFIG.baseUrl)),
        wsPath: toSafeString(bc.wsPath, DEFAULT_BRIDGE_CONFIG.wsPath) || '/ws/live',
        timeoutMs: Math.max(500, Math.min(30000, Math.round(toFiniteNumber(bc.timeoutMs, 4000)))),
        autoFallback: typeof bc.autoFallback === 'boolean' ? bc.autoFallback : true,
      };
    } catch {
      bridge_config = undefined;
    }
  }

  return {
    schema_version: '1.0',
    format: WORKSPACE_SNAPSHOT_FORMAT,
    app_version: toSafeString(parsed.app_version, APP_VERSION),
    exported_at: toSafeString(parsed.exported_at, new Date().toISOString()),
    dataset,
    original_dataset,
    cleaning_log,
    oee_resources,
    line_processes,
    fmea_items,
    control_plan,
    vsm_config,
    fishbone,
    eight_d,
    characteristics,
    msa_gate_config,
    lot_aql_records,
    line_balance_baseline,
    bridge_config,
  };
}
