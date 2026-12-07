import { APP_VERSION } from '../analysis/constants';
import type { ControlPlanRow, FMEAItem } from '../analysis/fmea';
import type { ProcessStep, ResourceRow } from '../analysis/ie';
import {
  DEFAULT_BRIDGE_CONFIG,
  validateBridgeUrl,
  type BridgeConfig,
} from '../api/akiaClient';
import type { DataTable } from './dataLoader';

export const WORKSPACE_SNAPSHOT_FORMAT = 'akia-web-snapshot';
export const WORKSPACE_SNAPSHOT_SCHEMA_VERSION = '1.0';

export interface WorkspaceSnapshot {
  schema_version: '1.0';
  format: 'akia-web-snapshot';
  app_version: string;
  exported_at: string;
  dataset: DataTable;
  oee_resources: ResourceRow[];
  line_processes: ProcessStep[];
  fmea_items: FMEAItem[];
  control_plan: ControlPlanRow[];
  bridge_config?: BridgeConfig;
}

export interface SnapshotSourceState {
  table: DataTable;
  oeeResources: ResourceRow[];
  lineProcesses: ProcessStep[];
  fmeaItems: FMEAItem[];
  controlPlan: ControlPlanRow[];
  bridgeConfig: BridgeConfig;
}

export function buildWorkspaceSnapshot(state: SnapshotSourceState): WorkspaceSnapshot {
  return {
    schema_version: WORKSPACE_SNAPSHOT_SCHEMA_VERSION,
    format: WORKSPACE_SNAPSHOT_FORMAT,
    app_version: APP_VERSION,
    exported_at: new Date().toISOString(),
    dataset: {
      name: state.table.name,
      source: state.table.source,
      sheetNames: [...state.table.sheetNames],
      activeSheet: state.table.activeSheet,
      columns: [...state.table.columns],
      numericColumns: [...state.table.numericColumns],
      rows: state.table.rows.map((r) => ({ ...r })),
      loadedAt: state.table.loadedAt,
    },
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

/**
 * Strictly validates and parses an `.akia-web.json` workspace snapshot.
 */
export function parseWorkspaceSnapshot(rawJson: string): WorkspaceSnapshot {
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('快照文件不是有效的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('快照根节点必须为 JSON 对象');
  }
  if (parsed.format !== WORKSPACE_SNAPSHOT_FORMAT) {
    throw new Error(`不支持的快照类型，期望 format="${WORKSPACE_SNAPSHOT_FORMAT}"`);
  }
  if (parsed.schema_version !== WORKSPACE_SNAPSHOT_SCHEMA_VERSION) {
    throw new Error(`不支持的 schema_version: ${String(parsed.schema_version ?? 'missing')}`);
  }

  // Validate dataset
  const ds = parsed.dataset;
  if (!ds || typeof ds !== 'object' || !Array.isArray(ds.columns) || !Array.isArray(ds.rows)) {
    throw new Error('快照缺少合法的 dataset 工作表结构');
  }
  const columns = ds.columns.map((c: unknown) => toSafeString(c).trim()).filter(Boolean);
  if (columns.length === 0) {
    throw new Error('快照 dataset 不包含有效列');
  }
  const rows: Record<string, string | number | null>[] = ds.rows.map((row: any) => {
    const clean: Record<string, string | number | null> = {};
    for (const col of columns) {
      const v = row && typeof row === 'object' ? row[col] : null;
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

  const dataset: DataTable = {
    name: toSafeString(ds.name, 'Imported Snapshot'),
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

  // Validate OEE resources
  const oee_resources: ResourceRow[] = Array.isArray(parsed.oee_resources)
    ? parsed.oee_resources.map((r: any, idx: number) => ({
        id: toSafeString(r?.id, `r-snap-${idx + 1}`),
        name: toSafeString(r?.name, `EQ-${idx + 1}`),
        group: toSafeString(r?.group, '默认车间'),
        shift: toSafeString(r?.shift, '白班'),
        availableTime: Math.max(0, toFiniteNumber(r?.availableTime, 8)),
        downtime: Math.max(0, toFiniteNumber(r?.downtime, 0)),
        idealCycleTime: Math.max(0, toFiniteNumber(r?.idealCycleTime, 20)),
        totalQty: Math.max(0, toFiniteNumber(r?.totalQty, 0)),
        goodQty: Math.max(0, toFiniteNumber(r?.goodQty, 0)),
      }))
    : [];

  // Validate line balance processes
  const line_processes: ProcessStep[] = Array.isArray(parsed.line_processes)
    ? parsed.line_processes.map((p: any, idx: number) => ({
        processId: toSafeString(p?.processId, `P${idx + 1}`),
        processName: toSafeString(p?.processName, `工序 ${idx + 1}`),
        cycleTime: Math.max(0, toFiniteNumber(p?.cycleTime, 0)),
        predecessors: Array.isArray(p?.predecessors)
          ? p.predecessors.map((pr: unknown) => toSafeString(pr).trim()).filter(Boolean)
          : [],
      }))
    : [];

  // Validate FMEA items
  const fmea_items: FMEAItem[] = Array.isArray(parsed.fmea_items)
    ? parsed.fmea_items.map((it: any, idx: number) => ({
        id: toSafeString(it?.id, `fmea-snap-${idx + 1}`),
        function: toSafeString(it?.function, ''),
        failureMode: toSafeString(it?.failureMode, ''),
        effect: toSafeString(it?.effect, ''),
        severity: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it?.severity, 1)))),
        cause: toSafeString(it?.cause, ''),
        occurrence: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it?.occurrence, 1)))),
        control: toSafeString(it?.control, ''),
        detection: Math.max(1, Math.min(10, Math.round(toFiniteNumber(it?.detection, 1)))),
        recommendedAction: toSafeString(it?.recommendedAction, ''),
        responsible: toSafeString(it?.responsible, ''),
        actionStatus: toSafeString(it?.actionStatus, ''),
      }))
    : [];

  // Validate control plan rows
  const control_plan: ControlPlanRow[] = Array.isArray(parsed.control_plan)
    ? parsed.control_plan.map((cp: any, idx: number) => ({
        opNo: toSafeString(cp?.opNo, String((idx + 1) * 10)),
        processName: toSafeString(cp?.processName, ''),
        characteristic: toSafeString(cp?.characteristic, ''),
        specification: toSafeString(cp?.specification, ''),
        evaluationMethod: toSafeString(cp?.evaluationMethod, ''),
        sampleSize: toSafeString(cp?.sampleSize, ''),
        frequency: toSafeString(cp?.frequency, ''),
        controlMethod: toSafeString(cp?.controlMethod, ''),
        reactionPlan: toSafeString(cp?.reactionPlan, ''),
        sourceRpn: Math.max(0, toFiniteNumber(cp?.sourceRpn, 0)),
      }))
    : [];

  let bridge_config: BridgeConfig | undefined;
  if (parsed.bridge_config && typeof parsed.bridge_config === 'object') {
    try {
      bridge_config = {
        mode: parsed.bridge_config.mode === 'bridge' ? 'bridge' : 'standalone',
        baseUrl: validateBridgeUrl(
          toSafeString(parsed.bridge_config.baseUrl, DEFAULT_BRIDGE_CONFIG.baseUrl),
        ),
        wsPath: toSafeString(parsed.bridge_config.wsPath, DEFAULT_BRIDGE_CONFIG.wsPath) || '/ws/live',
        timeoutMs: Math.max(
          500,
          Math.min(30000, Math.round(toFiniteNumber(parsed.bridge_config.timeoutMs, 4000))),
        ),
        autoFallback:
          typeof parsed.bridge_config.autoFallback === 'boolean'
            ? parsed.bridge_config.autoFallback
            : true,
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
    oee_resources,
    line_processes,
    fmea_items,
    control_plan,
    bridge_config,
  };
}
