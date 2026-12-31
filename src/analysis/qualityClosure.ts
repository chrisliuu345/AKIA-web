import { analyzeGageRR, createSampleGageRRData, type GageRRResult } from './advancedStats';
import { inferDefaultSpecLimits } from './capability';
import type { ControlPlanRow } from './fmea';
import type { ProcessStep } from './ie';
import type { AQLSeverity, EightDStep, TimeStudyResult } from './qualityEngineering';
import type { SPCResult } from './spc';
import type { DataTable } from '../lib/dataLoader';

export interface MsaConclusionSnapshot {
  pctStudyVar: number;
  pctTolerance: number | null;
  ndc: number;
  verdict: 'acceptable' | 'marginal' | 'unacceptable';
  evaluatedAt: string;
  note?: string;
}

export interface QualityCharacteristic {
  id: string;
  name: string;
  controlPlanOpNo?: string;
  measurementColumn?: string;
  gageId?: string;
  usl: number | null;
  lsl: number | null;
  target: number | null;
  ucl?: number | null;
  cl?: number | null;
  lcl?: number | null;
  latestMsa?: MsaConclusionSnapshot | null;
}

export interface MsaGateConfig {
  enabled: boolean;
  maxPctStudyVar: number;
  minNdc: number;
  blockWhenUnmeasured: boolean;
}

export const DEFAULT_MSA_GATE_CONFIG: MsaGateConfig = {
  enabled: true,
  maxPctStudyVar: 30,
  minNdc: 5,
  blockWhenUnmeasured: false,
};

export type MsaGateStatus = 'pass' | 'marginal' | 'blocked' | 'unverified';

export interface MsaGateEvaluation {
  status: MsaGateStatus;
  releaseAllowed: boolean;
  pctStudyVar: number | null;
  ndc: number | null;
  maxPctStudyVar: number;
  minNdc: number;
  reasonZh: string;
  reasonEn: string;
  evidenceNoteZh: string;
  evidenceNoteEn: string;
}

export interface LotAqlRecord {
  lotId: string;
  lotSize: number;
  sampleSize: number;
  aql: number;
  severity: AQLSeverity;
  ac: number;
  re: number;
  observedDefects: number;
  accepted: boolean;
  recordedAt: string;
}

export type LotVerdict = 'release' | 'hold' | 'reject';

export interface LotClosureRow {
  lotId: string;
  sampleCount: number;
  mean: number | null;
  std: number | null;
  min: number | null;
  max: number | null;
  oosCount: number;
  spcViolationCount: number;
  cpk: number | null;
  aqlRecord: LotAqlRecord | null;
  openEightDCount: number;
  verdict: LotVerdict;
  reasonsZh: string[];
  reasonsEn: string[];
}

export interface LotClosureSummary {
  groupColumn: string;
  measurementColumn: string;
  characteristicId: string | null;
  characteristicName: string;
  msaGate: MsaGateEvaluation;
  totalLots: number;
  releaseCount: number;
  holdCount: number;
  rejectCount: number;
  openEightDCount: number;
  rows: LotClosureRow[];
}

export interface LineBalanceBaseline {
  capturedAt: string;
  source: 'time_study' | 'manual';
  labelZh: string;
  labelEn: string;
  takt: number;
  stationCount: number;
  balancedStationCount: number;
  balanceRate: number;
  bottleneckId: string;
  bottleneckCt: number;
  totalCt: number;
  processCount: number;
}

function round(v: number, digits = 4): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

export function buildMsaSnapshot(
  res: GageRRResult,
  evaluatedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false }),
): MsaConclusionSnapshot {
  return {
    pctStudyVar: round(res.pctStudyVar.gageRR, 2),
    pctTolerance: res.pctTolerance !== null ? round(res.pctTolerance, 2) : null,
    ndc: res.ndc,
    verdict: res.verdict,
    evaluatedAt,
  };
}

export function createDefaultCharacteristics(
  controlPlan: ControlPlanRow[],
  table: DataTable,
): QualityCharacteristic[] {
  const col = table.numericColumns[0] ?? table.columns[0] ?? '';
  const values: number[] = [];
  if (col) {
    for (const row of table.rows) {
      const raw = row[col];
      if (raw === null || raw === undefined || raw === '') continue;
      const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (Number.isFinite(n)) values.push(n);
    }
  }
  const spec = inferDefaultSpecLimits(values, table.source === 'sample');

  let defaultMsa: MsaConclusionSnapshot | null = null;
  try {
    const grr = analyzeGageRR(createSampleGageRRData(), 2.5);
    defaultMsa = buildMsaSnapshot(grr, 'Sample');
  } catch {
    defaultMsa = null;
  }

  return [
    {
      id: 'char-1',
      name: col ? `${col} (关键特性)` : '关键尺寸特性',
      controlPlanOpNo: controlPlan[0]?.opNo,
      measurementColumn: col || undefined,
      gageId: 'CMM-02 / 千分尺 M-01',
      usl: spec.usl,
      lsl: spec.lsl,
      target: spec.target,
      ucl: null,
      cl: null,
      lcl: null,
      latestMsa: defaultMsa,
    },
  ];
}

export function evaluateMsaGate(
  msa: MsaConclusionSnapshot | null | undefined,
  config: MsaGateConfig = DEFAULT_MSA_GATE_CONFIG,
): MsaGateEvaluation {
  const maxPctStudyVar = Number.isFinite(config.maxPctStudyVar)
    ? Math.max(1, config.maxPctStudyVar)
    : 30;
  const minNdc = Number.isFinite(config.minNdc) ? Math.max(1, Math.round(config.minNdc)) : 5;

  if (!config.enabled) {
    const rawStatus: MsaGateStatus = !msa
      ? 'unverified'
      : msa.pctStudyVar > 10 || msa.verdict === 'marginal'
        ? 'marginal'
        : 'pass';
    return {
      status: rawStatus,
      releaseAllowed: true,
      pctStudyVar: msa ? msa.pctStudyVar : null,
      ndc: msa ? msa.ndc : null,
      maxPctStudyVar,
      minNdc,
      reasonZh: '量具门禁已关闭（允许放行）',
      reasonEn: 'MSA gate bypassed (release allowed)',
      evidenceNoteZh: msa
        ? `门禁已关闭；当前 MSA %StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc}。`
        : '门禁已关闭；当前特性尚未绑定 MSA 结论。',
      evidenceNoteEn: msa
        ? `Gate bypassed; current MSA %StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc}.`
        : 'Gate bypassed; no MSA conclusion bound.',
    };
  }

  if (!msa) {
    if (config.blockWhenUnmeasured) {
      return {
        status: 'blocked',
        releaseAllowed: false,
        pctStudyVar: null,
        ndc: null,
        maxPctStudyVar,
        minNdc,
        reasonZh: '尚未绑定 MSA Gage R&R 结论（已启用未验证拦截）',
        reasonEn: 'No MSA Gage R&R bound (blocked by policy)',
        evidenceNoteZh:
          '量具门禁降级原因：缺少有效 MSA 结论，能力与控制图数值仅供工程复核，不得作为放行依据。',
        evidenceNoteEn:
          'MSA gate downgrade: missing valid MSA conclusion. Metrics are for engineering review only and NOT valid for release.',
      };
    }
    return {
      status: 'unverified',
      releaseAllowed: true,
      pctStudyVar: null,
      ndc: null,
      maxPctStudyVar,
      minNdc,
      reasonZh: '尚未绑定 MSA 结论（默认不强制拦截）',
      reasonEn: 'No MSA conclusion bound (unverified, not blocking)',
      evidenceNoteZh: '建议完成交叉 Gage R&R 并绑定至当前特性以完善放行证据链。',
      evidenceNoteEn: 'Bind a crossed Gage R&R study to complete release evidence.',
    };
  }

  const svFailed = msa.pctStudyVar > maxPctStudyVar;
  const ndcFailed = msa.ndc < minNdc;

  if (svFailed || ndcFailed || msa.verdict === 'unacceptable') {
    const partsZh: string[] = [];
    const partsEn: string[] = [];
    if (svFailed) {
      partsZh.push(`%StudyVar=${msa.pctStudyVar.toFixed(1)}% > 上限 ${maxPctStudyVar}%`);
      partsEn.push(`%StudyVar=${msa.pctStudyVar.toFixed(1)}% > max ${maxPctStudyVar}%`);
    }
    if (ndcFailed) {
      partsZh.push(`ndc=${msa.ndc} < 下限 ${minNdc}`);
      partsEn.push(`ndc=${msa.ndc} < min ${minNdc}`);
    }
    if (!svFailed && !ndcFailed) {
      partsZh.push(`AIAG 判定为不可接受 (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`);
      partsEn.push(`AIAG verdict unacceptable (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`);
    }
    const reasonZh = partsZh.join('；');
    const reasonEn = partsEn.join('; ');
    return {
      status: 'blocked',
      releaseAllowed: false,
      pctStudyVar: msa.pctStudyVar,
      ndc: msa.ndc,
      maxPctStudyVar,
      minNdc,
      reasonZh,
      reasonEn,
      evidenceNoteZh: `量具门禁降级原因：${reasonZh}。过程能力与 SPC 数值仍可复核，但不得作为放行依据。`,
      evidenceNoteEn: `MSA gate downgrade: ${reasonEn}. Capability and SPC values remain reviewable but are NOT valid for release.`,
    };
  }

  if (msa.pctStudyVar > 10 || msa.verdict === 'marginal') {
    return {
      status: 'marginal',
      releaseAllowed: true,
      pctStudyVar: msa.pctStudyVar,
      ndc: msa.ndc,
      maxPctStudyVar,
      minNdc,
      reasonZh: `量具边缘可接受 (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`,
      reasonEn: `Gage marginal (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`,
      evidenceNoteZh: `量具处于 10%–${maxPctStudyVar}% 边缘区间，建议持续跟踪重复性/再现性。`,
      evidenceNoteEn: `Gage falls in the marginal band (10%–${maxPctStudyVar}%); monitor repeatability/reproducibility.`,
    };
  }

  return {
    status: 'pass',
    releaseAllowed: true,
    pctStudyVar: msa.pctStudyVar,
    ndc: msa.ndc,
    maxPctStudyVar,
    minNdc,
    reasonZh: `量具验证通过 (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`,
    reasonEn: `Gage passed (%StudyVar=${msa.pctStudyVar.toFixed(1)}%, ndc=${msa.ndc})`,
    evidenceNoteZh: `符合 AIAG MSA 门禁阈值（%StudyVar ≤ ${maxPctStudyVar}%, ndc ≥ ${minNdc}）。`,
    evidenceNoteEn: `Meets AIAG MSA gate thresholds (%StudyVar ≤ ${maxPctStudyVar}%, ndc ≥ ${minNdc}).`,
  };
}

export function detectBatchColumn(table: DataTable): string {
  const byName = table.columns.find((col) => /批次|lot|batch|班次|shift/i.test(col));
  if (byName) return byName;
  const nonNum = table.columns.find((col) => !table.numericColumns.includes(col));
  return nonNum ?? table.columns[0] ?? '';
}

export function findCharacteristicForColumn(
  characteristics: QualityCharacteristic[],
  column: string,
): QualityCharacteristic | null {
  if (!column) return null;
  return characteristics.find((c) => c.measurementColumn === column) ?? null;
}

export function extractUniqueLots(table: DataTable, groupColumn?: string): string[] {
  const col = groupColumn || detectBatchColumn(table);
  if (!col) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of table.rows) {
    const raw = row[col];
    const id = raw === null || raw === undefined || raw === '' ? 'UNASSIGNED' : String(raw).trim();
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export interface AnalyzeLotClosureInput {
  table: DataTable;
  groupColumn?: string;
  measurementColumn: string;
  characteristic?: QualityCharacteristic | null;
  msaGateConfig?: MsaGateConfig;
  spcResult?: SPCResult | null;
  aqlRecords?: LotAqlRecord[];
  eightD?: EightDStep[];
}

export function analyzeLotClosure(input: AnalyzeLotClosureInput): LotClosureSummary {
  const {
    table,
    measurementColumn,
    characteristic = null,
    msaGateConfig = DEFAULT_MSA_GATE_CONFIG,
    spcResult = null,
    aqlRecords = [],
    eightD = [],
  } = input;
  const groupColumn = input.groupColumn || detectBatchColumn(table);
  const msaGate = evaluateMsaGate(characteristic?.latestMsa ?? null, msaGateConfig);
  const openEightDCount = eightD.filter((s) => s.status !== 'done').length;

  const usl =
    characteristic?.usl !== undefined &&
    characteristic?.usl !== null &&
    Number.isFinite(Number(characteristic.usl))
      ? Number(characteristic.usl)
      : null;
  const lsl =
    characteristic?.lsl !== undefined &&
    characteristic?.lsl !== null &&
    Number.isFinite(Number(characteristic.lsl))
      ? Number(characteristic.lsl)
      : null;

  // Map SPC violation points (1-based on valid numeric series order) back to table row indices
  const validNumericRowIndices: number[] = [];
  for (let i = 0; i < table.rows.length; i++) {
    const raw = table.rows[i][measurementColumn];
    if (raw === null || raw === undefined || raw === '') continue;
    const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
    if (Number.isFinite(n)) validNumericRowIndices.push(i);
  }

  const rowViolationCounts = new Map<number, number>();
  if (spcResult && spcResult.primaryChart.violations.length > 0) {
    const subgroupSize =
      spcResult.chartType === 'I-MR' ? 1 : Math.max(1, spcResult.subgroupSize || 1);
    for (const v of spcResult.primaryChart.violations) {
      const start = (v.point - 1) * subgroupSize;
      const end = start + subgroupSize;
      for (let idx = start; idx < end && idx < validNumericRowIndices.length; idx++) {
        const rowIdx = validNumericRowIndices[idx];
        rowViolationCounts.set(rowIdx, (rowViolationCounts.get(rowIdx) ?? 0) + 1);
      }
    }
  }

  const aqlByLot = new Map<string, LotAqlRecord>();
  for (const rec of aqlRecords) {
    aqlByLot.set(rec.lotId.trim().toLowerCase(), rec);
  }

  interface Bucket {
    lotId: string;
    values: number[];
    spcViolations: number;
  }
  const bucketMap = new Map<string, Bucket>();
  const order: string[] = [];

  for (let i = 0; i < table.rows.length; i++) {
    const row = table.rows[i];
    const rawLot = groupColumn ? row[groupColumn] : null;
    const lotId =
      rawLot === null || rawLot === undefined || rawLot === ''
        ? 'UNASSIGNED'
        : String(rawLot).trim();
    if (!bucketMap.has(lotId)) {
      bucketMap.set(lotId, { lotId, values: [], spcViolations: 0 });
      order.push(lotId);
    }
    const bucket = bucketMap.get(lotId)!;
    bucket.spcViolations += rowViolationCounts.get(i) ?? 0;

    const rawVal = row[measurementColumn];
    if (rawVal === null || rawVal === undefined || rawVal === '') continue;
    const num = typeof rawVal === 'number' ? rawVal : Number(String(rawVal).trim());
    if (Number.isFinite(num)) bucket.values.push(num);
  }

  const rows: LotClosureRow[] = order.map((lotId) => {
    const bucket = bucketMap.get(lotId)!;
    const n = bucket.values.length;
    const mean = n > 0 ? bucket.values.reduce((a, b) => a + b, 0) / n : null;
    const std =
      n >= 2 && mean !== null
        ? Math.sqrt(bucket.values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1))
        : null;
    const min = n > 0 ? Math.min(...bucket.values) : null;
    const max = n > 0 ? Math.max(...bucket.values) : null;

    let oosCount = 0;
    if (usl !== null || lsl !== null) {
      for (const v of bucket.values) {
        if ((usl !== null && v > usl) || (lsl !== null && v < lsl)) oosCount++;
      }
    }

    let cpk: number | null = null;
    if (mean !== null && std !== null && std > 0 && (usl !== null || lsl !== null)) {
      const cpu = usl !== null ? (usl - mean) / (3 * std) : Infinity;
      const cpl = lsl !== null ? (mean - lsl) / (3 * std) : Infinity;
      cpk = round(Math.min(cpu, cpl), 3);
    }

    const aqlRecord = aqlByLot.get(lotId.trim().toLowerCase()) ?? null;
    const reasonsZh: string[] = [];
    const reasonsEn: string[] = [];

    if (aqlRecord && !aqlRecord.accepted) {
      reasonsZh.push(`AQL 抽样拒收 (${aqlRecord.observedDefects} ≥ Re ${aqlRecord.re})`);
      reasonsEn.push(`AQL rejected (${aqlRecord.observedDefects} ≥ Re ${aqlRecord.re})`);
    }
    if (oosCount > 0) {
      reasonsZh.push(`超规格 ${oosCount} 点`);
      reasonsEn.push(`${oosCount} out-of-spec point(s)`);
    }
    if (!msaGate.releaseAllowed) {
      reasonsZh.push('量具门禁拦截（不得放行）');
      reasonsEn.push('MSA gate blocked (hold)');
    }
    if (bucket.spcViolations > 0) {
      reasonsZh.push(`SPC 判异 ${bucket.spcViolations} 次`);
      reasonsEn.push(`${bucket.spcViolations} SPC violation(s)`);
    }
    if (cpk !== null && cpk < 1.0) {
      reasonsZh.push(`批次 Cpk=${cpk.toFixed(2)} < 1.0`);
      reasonsEn.push(`Lot Cpk=${cpk.toFixed(2)} < 1.0`);
    }
    if (openEightDCount > 0) {
      reasonsZh.push(`存在 ${openEightDCount} 步未关闭 8D`);
      reasonsEn.push(`${openEightDCount} open 8D step(s)`);
    }

    let verdict: LotVerdict = 'release';
    if ((aqlRecord && !aqlRecord.accepted) || oosCount > 0) {
      verdict = 'reject';
    } else if (
      !msaGate.releaseAllowed ||
      bucket.spcViolations > 0 ||
      openEightDCount > 0 ||
      (cpk !== null && cpk < 1.0)
    ) {
      verdict = 'hold';
    }

    return {
      lotId,
      sampleCount: n,
      mean: mean !== null ? round(mean, 4) : null,
      std: std !== null ? round(std, 4) : null,
      min: min !== null ? round(min, 4) : null,
      max: max !== null ? round(max, 4) : null,
      oosCount,
      spcViolationCount: bucket.spcViolations,
      cpk,
      aqlRecord,
      openEightDCount,
      verdict,
      reasonsZh,
      reasonsEn,
    };
  });

  const releaseCount = rows.filter((r) => r.verdict === 'release').length;
  const holdCount = rows.filter((r) => r.verdict === 'hold').length;
  const rejectCount = rows.filter((r) => r.verdict === 'reject').length;

  return {
    groupColumn,
    measurementColumn,
    characteristicId: characteristic?.id ?? null,
    characteristicName: characteristic?.name ?? measurementColumn,
    msaGate,
    totalLots: rows.length,
    releaseCount,
    holdCount,
    rejectCount,
    openEightDCount,
    rows,
  };
}

export function timeStudyToLineProcesses(
  tsResult: TimeStudyResult,
  shiftHours: number,
  targetDailyOutput: number,
): { processes: ProcessStep[]; recommendedTaktSec: number } {
  const processes: ProcessStep[] = tsResult.elements.map((el, idx) => ({
    processId: `P${idx + 1}`,
    processName: el.name,
    cycleTime: Math.max(0.1, round(el.standardTimeSec, 2)),
    predecessors: idx === 0 ? [] : [`P${idx}`],
  }));
  const recommendedTaktSec = Math.max(
    1,
    Math.round((Math.max(1, shiftHours) * 3600) / Math.max(1, targetDailyOutput)),
  );
  return { processes, recommendedTaktSec };
}
