import * as XLSX from 'xlsx';
import type { ProcessStep, ResourceRow } from '../analysis/ie';

export interface DataTable {
  name: string;
  source: 'upload' | 'sample';
  sheetNames: string[];
  activeSheet: string;
  columns: string[];
  numericColumns: string[];
  rows: Record<string, string | number | null>[];
  loadedAt: string;
}

export function extractNumericSeries(table: DataTable, column: string): number[] {
  const out: number[] = [];
  for (const row of table.rows) {
    const raw = row[column];
    if (raw === null || raw === undefined || raw === '') continue;
    const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

function detectNumericColumns(
  columns: string[],
  rows: Record<string, string | number | null>[],
): string[] {
  return columns.filter((col) => {
    let valid = 0;
    let total = 0;
    for (const row of rows.slice(0, 200)) {
      const v = row[col];
      if (v === null || v === undefined || v === '') continue;
      total++;
      const n = typeof v === 'number' ? v : Number(String(v).trim());
      if (Number.isFinite(n)) valid++;
    }
    return total > 0 && valid / total >= 0.7;
  });
}

export async function parseSpreadsheetFile(file: File): Promise<{
  workbook: XLSX.WorkBook;
  table: DataTable;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const activeSheet = workbook.SheetNames[0];
  const table = sheetToDataTable(workbook, activeSheet, file.name);
  return { workbook, table };
}

export function sheetToDataTable(
  workbook: XLSX.WorkBook,
  sheetName: string,
  fileName: string,
): DataTable {
  const sheet = workbook.Sheets[sheetName];
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: null });
  const colSet = new Set<string>();
  for (const r of jsonRows) {
    for (const k of Object.keys(r)) colSet.add(k);
  }
  const columns = Array.from(colSet);
  const rows = jsonRows.map((r) => {
    const obj: Record<string, string | number | null> = {};
    for (const c of columns) {
      const v = r[c];
      obj[c] = v === undefined ? null : typeof v === 'number' || typeof v === 'string' ? v : String(v);
    }
    return obj;
  });
  return {
    name: fileName,
    source: 'upload',
    sheetNames: workbook.SheetNames,
    activeSheet: sheetName,
    columns,
    numericColumns: detectNumericColumns(columns, rows),
    rows,
    loadedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  };
}

/** Deterministic PRNG so sample datasets are reproducible across sessions */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxMuller(rand: () => number): number {
  const u1 = Math.max(1e-9, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Built-in precision machining dataset (mirrors AKIA sdk_sample.csv + realistic drift/outlier) */
export function createSampleQualityDataset(): DataTable {
  const rand = mulberry32(4701);
  const rows: Record<string, string | number | null>[] = [];
  for (let i = 1; i <= 60; i++) {
    // Inject a realistic special-cause shift at points 46..55 and a spike at 28
    const shift = i >= 46 && i <= 55 ? 0.14 : 0;
    const spike = i === 28 ? 0.34 : 0;
    const diameter = Number((10.0 + boxMuller(rand) * 0.065 + shift + spike).toFixed(4));
    const roughness = Number((0.82 + boxMuller(rand) * 0.045 + (i > 40 ? 0.03 : 0)).toFixed(4));
    const hardness = Number((58.5 + boxMuller(rand) * 0.65).toFixed(2));
    rows.push({
      序号: i,
      批次: `LOT-${String(Math.ceil(i / 5)).padStart(2, '0')}`,
      直径_mm: diameter,
      粗糙度_Ra: roughness,
      硬度_HRC: hardness,
      USL: 10.4,
      LSL: 9.6,
    });
  }
  const columns = ['序号', '批次', '直径_mm', '粗糙度_Ra', '硬度_HRC', 'USL', 'LSL'];
  return {
    name: '精密轴套加工质量数据 (示例).xlsx',
    source: 'sample',
    sheetNames: ['精密轴套测量'],
    activeSheet: '精密轴套测量',
    columns,
    numericColumns: ['直径_mm', '粗糙度_Ra', '硬度_HRC', 'USL', 'LSL'],
    rows,
    loadedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  };
}

export function createSampleOEEResources(): ResourceRow[] {
  return [
    { id: 'r1', name: 'CNC-01 精车床', group: '机加一课', shift: '白班', availableTime: 8.0, downtime: 0.65, idealCycleTime: 18, totalQty: 1320, goodQty: 1298 },
    { id: 'r2', name: 'CNC-02 精车床', group: '机加一课', shift: '夜班', availableTime: 8.0, downtime: 1.1, idealCycleTime: 18, totalQty: 1180, goodQty: 1142 },
    { id: 'r3', name: 'SMT-01 贴片线', group: '电子装配', shift: '白班', availableTime: 8.0, downtime: 0.4, idealCycleTime: 12, totalQty: 2150, goodQty: 2135 },
    { id: 'r4', name: 'SMT-02 贴片线', group: '电子装配', shift: '夜班', availableTime: 8.0, downtime: 0.85, idealCycleTime: 12, totalQty: 1960, goodQty: 1918 },
    { id: 'r5', name: 'ASM-03 总装线', group: '总装车间', shift: '白班', availableTime: 8.0, downtime: 0.5, idealCycleTime: 24, totalQty: 1020, goodQty: 1004 },
  ];
}

export function createSampleLineProcesses(): ProcessStep[] {
  return [
    { processId: 'P1', processName: '壳体上料与扫码', cycleTime: 14, predecessors: [] },
    { processId: 'P2', processName: '主轴压装', cycleTime: 28, predecessors: ['P1'] },
    { processId: 'P3', processName: '定子线圈装配', cycleTime: 22, predecessors: ['P1'] },
    { processId: 'P4', processName: '端盖锁附', cycleTime: 16, predecessors: ['P2', 'P3'] },
    { processId: 'P5', processName: '气密性检测', cycleTime: 19, predecessors: ['P4'] },
    { processId: 'P6', processName: '电性能老化初测', cycleTime: 26, predecessors: ['P5'] },
    { processId: 'P7', processName: '激光打标与包装', cycleTime: 12, predecessors: ['P6'] },
  ];
}
