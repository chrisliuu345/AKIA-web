/* ============================================================================
 * AKIA-web Phase 4: Quality Engineering Loop, ISO 2859-1 AQL & IE Deep Toolkit
 * Pure TypeScript engines with exact binomial OC curves & ISO 2859-1 tables
 * ============================================================================ */

function round(v: number, digits = 4): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

/* ==================== 1. ISO 2859-1 / GB/T 2828.1 AQL Acceptance Sampling ==================== */

export type AQLInspectionLevel = 'S-1' | 'S-2' | 'S-3' | 'S-4' | 'I' | 'II' | 'III';
export type AQLSeverity = 'normal' | 'tightened' | 'reduced';
export type AQLValue = 0.1 | 0.15 | 0.25 | 0.4 | 0.65 | 1.0 | 1.5 | 2.5 | 4.0 | 6.5;

export const AQL_STANDARD_VALUES: AQLValue[] = [
  0.1, 0.15, 0.25, 0.4, 0.65, 1.0, 1.5, 2.5, 4.0, 6.5,
];

const CODE_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R',
] as const;
type CodeLetter = (typeof CODE_LETTERS)[number];

const NORMAL_SAMPLE_SIZE: Record<CodeLetter, number> = {
  A: 2,
  B: 3,
  C: 5,
  D: 8,
  E: 13,
  F: 20,
  G: 32,
  H: 50,
  J: 80,
  K: 125,
  L: 200,
  M: 315,
  N: 500,
  P: 800,
  Q: 1250,
  R: 2000,
};

const REDUCED_SAMPLE_SIZE: Record<CodeLetter, number> = {
  A: 2,
  B: 2,
  C: 2,
  D: 3,
  E: 5,
  F: 8,
  G: 13,
  H: 20,
  J: 32,
  K: 50,
  L: 80,
  M: 125,
  N: 200,
  P: 315,
  Q: 500,
  R: 800,
};

interface LotBand {
  min: number;
  max: number;
  levels: Record<AQLInspectionLevel, CodeLetter>;
}

// ISO 2859-1:1999 Table 1 — Sample size code letters
const LOT_SIZE_TABLE: LotBand[] = [
  { min: 2, max: 8, levels: { 'S-1': 'A', 'S-2': 'A', 'S-3': 'A', 'S-4': 'A', I: 'A', II: 'A', III: 'B' } },
  { min: 9, max: 15, levels: { 'S-1': 'A', 'S-2': 'A', 'S-3': 'A', 'S-4': 'A', I: 'A', II: 'B', III: 'C' } },
  { min: 16, max: 25, levels: { 'S-1': 'A', 'S-2': 'A', 'S-3': 'B', 'S-4': 'B', I: 'B', II: 'C', III: 'D' } },
  { min: 26, max: 50, levels: { 'S-1': 'A', 'S-2': 'B', 'S-3': 'B', 'S-4': 'C', I: 'C', II: 'D', III: 'E' } },
  { min: 51, max: 90, levels: { 'S-1': 'B', 'S-2': 'B', 'S-3': 'C', 'S-4': 'C', I: 'C', II: 'E', III: 'F' } },
  { min: 91, max: 150, levels: { 'S-1': 'B', 'S-2': 'B', 'S-3': 'C', 'S-4': 'D', I: 'D', II: 'F', III: 'G' } },
  { min: 151, max: 280, levels: { 'S-1': 'B', 'S-2': 'C', 'S-3': 'D', 'S-4': 'E', I: 'E', II: 'G', III: 'H' } },
  { min: 281, max: 500, levels: { 'S-1': 'B', 'S-2': 'C', 'S-3': 'D', 'S-4': 'E', I: 'F', II: 'H', III: 'J' } },
  { min: 501, max: 1200, levels: { 'S-1': 'C', 'S-2': 'C', 'S-3': 'E', 'S-4': 'F', I: 'G', II: 'J', III: 'K' } },
  { min: 1201, max: 3200, levels: { 'S-1': 'C', 'S-2': 'D', 'S-3': 'E', 'S-4': 'G', I: 'H', II: 'K', III: 'L' } },
  { min: 3201, max: 10000, levels: { 'S-1': 'C', 'S-2': 'D', 'S-3': 'F', 'S-4': 'G', I: 'J', II: 'L', III: 'M' } },
  { min: 10001, max: 35000, levels: { 'S-1': 'C', 'S-2': 'D', 'S-3': 'F', 'S-4': 'H', I: 'K', II: 'M', III: 'N' } },
  { min: 35001, max: 150000, levels: { 'S-1': 'D', 'S-2': 'E', 'S-3': 'G', 'S-4': 'J', I: 'L', II: 'N', III: 'P' } },
  { min: 150001, max: 500000, levels: { 'S-1': 'D', 'S-2': 'E', 'S-3': 'G', 'S-4': 'J', I: 'M', II: 'P', III: 'Q' } },
  { min: 500001, max: Number.POSITIVE_INFINITY, levels: { 'S-1': 'D', 'S-2': 'E', 'S-3': 'H', 'S-4': 'K', I: 'N', II: 'Q', III: 'R' } },
];

// Index in CODE_LETTERS where Ac=0 sits for Normal inspection (ISO 2859-1 Table 2-A)
const NORMAL_ZERO_ANCHOR: Record<AQLValue, number> = {
  6.5: 0, // A (n=2)
  4.0: 1, // B (n=3)
  2.5: 2, // C (n=5)
  1.5: 3, // D (n=8)
  1.0: 4, // E (n=13)
  0.65: 5, // F (n=20)
  0.4: 6, // G (n=32)
  0.25: 7, // H (n=50)
  0.15: 8, // J (n=80)
  0.1: 9, // K (n=125)
};

type PlanEntry = number | 'up' | 'down';

// ISO 2859-1:1999 diagonal acceptance sequences starting at Ac=0 anchor
const NORMAL_SEQ: PlanEntry[] = [0, 'up', 'down', 1, 2, 3, 5, 7, 10, 14, 21];
const TIGHTENED_SEQ: PlanEntry[] = [0, 'up', 'down', 1, 2, 3, 5, 8, 12, 18];

export interface AQLCurvePoint {
  defectPct: number;
  paPct: number;
  aoqPct: number;
}

export interface AQLPlanResult {
  lotSize: number;
  inspectionLevel: AQLInspectionLevel;
  severity: AQLSeverity;
  aql: AQLValue;
  initialCodeLetter: string;
  effectiveCodeLetter: string;
  redirected: boolean;
  sampleSize: number;
  fullInspection: boolean;
  ac: number;
  re: number;
  paAtAqlPct: number;
  producerRiskAlphaPct: number;
  ltpdPct: number;
  aoqlPct: number;
  ocCurve: AQLCurvePoint[];
  switchingHintZh: string;
  switchingHintEn: string;
}

/** Exact log-binomial cumulative probability P(X <= k) for X ~ Binomial(n, p). */
export function binomialCdf(n: number, p: number, k: number): number {
  if (k < 0) return 0;
  if (k >= n || p <= 0) return 1;
  if (p >= 1) return 0;
  let logTerm = n * Math.log(1 - p);
  let sum = Math.exp(logTerm);
  const logRatio = Math.log(p / (1 - p));
  for (let i = 1; i <= k; i++) {
    logTerm += Math.log(n - i + 1) - Math.log(i) + logRatio;
    sum += Math.exp(logTerm);
  }
  return Math.min(1, Math.max(0, sum));
}

function lookupPlanForSeverity(
  codeIdx: number,
  aql: AQLValue,
  severity: AQLSeverity,
): { effectiveIdx: number; ac: number } {
  const baseAnchor = NORMAL_ZERO_ANCHOR[aql];
  const anchor =
    severity === 'tightened'
      ? baseAnchor + 1
      : severity === 'reduced'
        ? baseAnchor + 2
        : baseAnchor;
  const seq = severity === 'tightened' ? TIGHTENED_SEQ : NORMAL_SEQ;

  let idx = codeIdx;
  for (let guard = 0; guard < 20; guard++) {
    const offset = idx - anchor;
    if (offset < 0) {
      idx = Math.min(CODE_LETTERS.length - 1, anchor);
      continue;
    }
    if (offset >= seq.length) {
      idx = anchor + seq.length - 1;
      continue;
    }
    const entry = seq[offset];
    if (typeof entry === 'number') {
      return { effectiveIdx: idx, ac: entry };
    }
    if (entry === 'up') {
      idx = Math.max(0, idx - 1);
    } else {
      idx = Math.min(CODE_LETTERS.length - 1, idx + 1);
    }
  }
  return { effectiveIdx: Math.min(CODE_LETTERS.length - 1, anchor), ac: 0 };
}

export function analyzeAQLPlan(
  lotSize: number,
  inspectionLevel: AQLInspectionLevel,
  aql: AQLValue,
  severity: AQLSeverity = 'normal',
): AQLPlanResult {
  const N = Math.max(2, Math.floor(lotSize));
  const band = LOT_SIZE_TABLE.find((b) => N >= b.min && N <= b.max) ?? LOT_SIZE_TABLE[LOT_SIZE_TABLE.length - 1];
  const initialCode = band.levels[inspectionLevel];
  const initialIdx = CODE_LETTERS.indexOf(initialCode);

  const { effectiveIdx, ac } = lookupPlanForSeverity(initialIdx, aql, severity);
  const effectiveCode = CODE_LETTERS[effectiveIdx];
  const tableSample =
    severity === 'reduced' ? REDUCED_SAMPLE_SIZE[effectiveCode] : NORMAL_SAMPLE_SIZE[effectiveCode];
  const fullInspection = tableSample >= N;
  const sampleSize = fullInspection ? N : tableSample;
  const re = ac + 1;

  const paAtAql = binomialCdf(sampleSize, aql / 100, ac);

  // Solve LTPD (defect % where Pa = 10%) via bisection
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (binomialCdf(sampleSize, mid, ac) > 0.1) lo = mid;
    else hi = mid;
  }
  const ltpdPct = ((lo + hi) / 2) * 100;

  // Build smooth OC & AOQ curve up to max(ltpdPct * 1.35, aql * 6)
  const maxPct = Math.min(40, Math.max(ltpdPct * 1.35, aql * 5.5, 4));
  const steps = 48;
  const ocCurve: AQLCurvePoint[] = [];
  let aoqlPct = 0;
  const finitePopFactor = N > sampleSize ? (N - sampleSize) / N : 0;

  for (let i = 0; i <= steps; i++) {
    const defectPct = (maxPct * i) / steps;
    const p = defectPct / 100;
    const pa = binomialCdf(sampleSize, p, ac);
    const aoq = p * pa * finitePopFactor * 100;
    if (aoq > aoqlPct) aoqlPct = aoq;
    ocCurve.push({
      defectPct: round(defectPct, 3),
      paPct: round(pa * 100, 2),
      aoqPct: round(aoq, 3),
    });
  }

  const switchingHintZh =
    severity === 'normal'
      ? '正常检验转移规则：连续 5 批中有 2 批拒收转加严；连续 10 批接收且生产稳定可转放宽。'
      : severity === 'tightened'
        ? '加严检验转移规则：连续 5 批接收可恢复正常检验；累计 5 批拒收应暂停检验并整改工艺。'
        : '放宽检验转移规则：一旦出现任意 1 批拒收或生产不稳定，立即恢复正常检验。';
  const switchingHintEn =
    severity === 'normal'
      ? 'Normal switching: Move to Tightened if 2 of 5 consecutive lots fail; Reduced eligible after 10 consecutive passes.'
      : severity === 'tightened'
        ? 'Tightened switching: Return to Normal after 5 consecutive accepted lots; halt inspection after 5 rejected lots.'
        : 'Reduced switching: Return immediately to Normal upon any rejected lot or unstable production.';

  return {
    lotSize: N,
    inspectionLevel,
    severity,
    aql,
    initialCodeLetter: initialCode,
    effectiveCodeLetter: effectiveCode,
    redirected: effectiveCode !== initialCode,
    sampleSize,
    fullInspection,
    ac,
    re,
    paAtAqlPct: round(paAtAql * 100, 2),
    producerRiskAlphaPct: round((1 - paAtAql) * 100, 2),
    ltpdPct: round(ltpdPct, 2),
    aoqlPct: round(aoqlPct, 3),
    ocCurve,
    switchingHintZh,
    switchingHintEn,
  };
}

/* ==================== 2. Pareto 80/20, 6M Fishbone & 8D Quality Loop ==================== */

export interface ParetoItemInput {
  id: string;
  category: string;
  count: number;
  unitCost?: number;
}

export interface ParetoRowResult {
  id: string;
  category: string;
  count: number;
  sharePct: number;
  cumulativePct: number;
  abcClass: 'A' | 'B' | 'C';
  costImpact: number;
}

export interface ParetoResult {
  totalCount: number;
  totalCost: number;
  vitalFewCount: number;
  vitalFewSharePct: number;
  rows: ParetoRowResult[];
}

export function createSampleParetoItems(): ParetoItemInput[] {
  return [
    { id: 'd1', category: '外径超差 (OD Oversize)', count: 46, unitCost: 18 },
    { id: 'd2', category: '端面毛刺 (End Burr)', count: 29, unitCost: 8 },
    { id: 'd3', category: '表面划伤 (Surface Scratch)', count: 14, unitCost: 12 },
    { id: 'd4', category: '倒角偏心 (Chamfer Offset)', count: 7, unitCost: 15 },
    { id: 'd5', category: '内孔粗糙度 (Bore Ra)', count: 5, unitCost: 22 },
    { id: 'd6', category: '激光打标偏移 (Mark Shift)', count: 3, unitCost: 4 },
  ];
}

export function analyzePareto(items: ParetoItemInput[]): ParetoResult {
  const valid = items
    .filter((i) => i.category.trim().length > 0 && Number.isFinite(i.count) && i.count > 0)
    .sort((a, b) => b.count - a.count);

  if (valid.length === 0) {
    throw new Error('帕累托分析至少需要 1 项数量大于 0 的缺陷分类');
  }

  const totalCount = valid.reduce((s, i) => s + i.count, 0);
  let running = 0;
  let totalCost = 0;

  const rows: ParetoRowResult[] = valid.map((item, idx) => {
    const prevCumPct = (running / totalCount) * 100;
    running += item.count;
    const sharePct = (item.count / totalCount) * 100;
    const cumulativePct = (running / totalCount) * 100;
    // Vital Few (Class A): items contributing up to and crossing the 80% line (at least top 1)
    const abcClass: 'A' | 'B' | 'C' =
      idx === 0 || prevCumPct < 80 ? 'A' : prevCumPct < 95 ? 'B' : 'C';
    const costImpact = item.count * (item.unitCost ?? 0);
    totalCost += costImpact;

    return {
      id: item.id,
      category: item.category,
      count: item.count,
      sharePct: round(sharePct, 2),
      cumulativePct: round(cumulativePct, 2),
      abcClass,
      costImpact: round(costImpact, 2),
    };
  });

  const vitalRows = rows.filter((r) => r.abcClass === 'A');
  const vitalFewSharePct = vitalRows.reduce((s, r) => s + r.sharePct, 0);

  return {
    totalCount,
    totalCost: round(totalCost, 2),
    vitalFewCount: vitalRows.length,
    vitalFewSharePct: round(Math.min(100, vitalFewSharePct), 2),
    rows,
  };
}

export type FishboneBranchKey = 'man' | 'machine' | 'material' | 'method' | 'measurement' | 'environment';

export interface FishboneData {
  problem: string;
  branches: Record<FishboneBranchKey, string[]>;
}

export function createSampleFishbone(): FishboneData {
  return {
    problem: '精密轴套外径超差 (Cpk < 1.0)',
    branches: {
      man: ['夜班换刀后未复测首件', '新员工微调刀补方向误操作'],
      machine: ['主轴热伸长漂移 (+0.014mm)', '液压卡盘夹紧力衰减'],
      material: ['棒料来料硬度批次波动 (HRC ±2)'],
      method: ['粗精车余量分配不均', '切削液喷嘴角度偏移'],
      measurement: ['千分尺零点未按班次校准'],
      environment: ['车间早晚温差达 6°C'],
    },
  };
}

export interface EightDStep {
  code: string;
  titleZh: string;
  titleEn: string;
  owner: string;
  status: 'done' | 'in_progress' | 'pending';
  content: string;
}

export function createSampleEightD(): EightDStep[] {
  return [
    {
      code: 'D1',
      titleZh: '成立跨职能团队',
      titleEn: 'Establish Cross-Functional Team',
      owner: '质量工程师 / 工艺 / 机加班长',
      status: 'done',
      content: '组建 CNC 加工工艺、计量与品质工程师专项小组，明确每日早会跟踪机制。',
    },
    {
      code: 'D2',
      titleZh: '问题描述 (5W2H)',
      titleEn: 'Describe Problem (5W2H)',
      owner: '品质部',
      status: 'done',
      content: '2026-12 批次精密轴套 Φ10.00±0.40mm 工序外径偏上限，帕累托显示占比 44.2%。',
    },
    {
      code: 'D3',
      titleZh: '临时围堵措施 (ICA)',
      titleEn: 'Interim Containment Action',
      owner: '产线品检',
      status: 'done',
      content: '对库存 1,200 件执行 AQL 1.0 加严全检筛选，隔离 19 件超差品并暂停自动连线。',
    },
    {
      code: 'D4',
      titleZh: '根本原因分析 (RCA)',
      titleEn: 'Root Cause Analysis',
      owner: '设备与工艺',
      status: 'done',
      content: '通过 6M 鱼骨图与 DOE 验证：主轴冷启动后 40 分钟热漂移与换刀首件漏检为主因。',
    },
    {
      code: 'D5',
      titleZh: '永久纠正措施 (PCA)',
      titleEn: 'Permanent Corrective Action',
      owner: '工艺工程',
      status: 'in_progress',
      content: '新增 CNC 冷机 15 分钟预热程序 + 换刀后自动强制触发 3 件首件 SPC 锁定。',
    },
    {
      code: 'D6',
      titleZh: '实施与效果验证',
      titleEn: 'Implement & Validate',
      owner: '质量部',
      status: 'in_progress',
      content: '连续 3 班次 180 件过程能力跟踪目标 Cpk ≥ 1.67，SPC 零 Nelson 判异。',
    },
    {
      code: 'D7',
      titleZh: '预防再发生与标准化',
      titleEn: 'Prevent Recurrence',
      owner: '体系工程',
      status: 'pending',
      content: '同步更新 PFMEA、控制计划（Control Plan）及 CNC 换刀标准作业指导书（SOP）。',
    },
    {
      code: 'D8',
      titleZh: '团队祝贺与知识归档',
      titleEn: 'Congratulate & Close',
      owner: '项目负责人',
      status: 'pending',
      content: '归档 8D 报告与工作区快照（.akia-web.json），横向推广至同类精密车削产线。',
    },
  ];
}

/* ==================== 3. IE Extended: Time Study & SMED Changeover ==================== */

export interface TimeStudyElement {
  id: string;
  name: string;
  observedSec: number[];
  ratingPct: number; // 100 = normal pace
  frequency: number; // occurrences per unit (e.g. 1, or 0.1 for every 10 pcs)
}

export interface TimeStudyElementResult {
  id: string;
  name: string;
  meanObservedSec: number;
  stdSec: number;
  ratingPct: number;
  frequency: number;
  normalTimeSec: number;
  standardTimeSec: number;
}

export interface TimeStudyResult {
  allowancePct: number;
  totalNormalTimeSec: number;
  totalStandardTimeSec: number;
  upph: number; // Units Per Person-Hour
  dailyCapacityPerOperator: number;
  requiredOperatorsForTarget: number;
  elements: TimeStudyElementResult[];
}

export function createSampleTimeStudyElements(): TimeStudyElement[] {
  return [
    { id: 'e1', name: '取料与定位夹紧 (Load & Clamp)', observedSec: [6.2, 5.9, 6.4, 6.1, 6.0], ratingPct: 105, frequency: 1 },
    { id: 'e2', name: 'CNC 精车循环 (Auto Turning)', observedSec: [18.0, 18.1, 18.0, 17.9, 18.0], ratingPct: 100, frequency: 1 },
    { id: 'e3', name: '卸料去毛刺吹屑 (Unload & Deburr)', observedSec: [5.4, 5.8, 5.5, 5.6, 5.7], ratingPct: 95, frequency: 1 },
    { id: 'e4', name: '抽检外径与装箱 (Check & Pack)', observedSec: [12.0, 11.5, 12.5, 11.8, 12.2], ratingPct: 100, frequency: 0.2 },
  ];
}

export function analyzeTimeStudy(
  elements: TimeStudyElement[],
  allowancePct = 15,
  shiftHours = 8,
  targetDailyOutput = 800,
): TimeStudyResult {
  const valid = elements.filter((e) => e.observedSec.some((v) => Number.isFinite(v) && v > 0));
  if (valid.length === 0) {
    throw new Error('工时研究至少需要 1 个有效作业要素');
  }

  const allowanceFactor = 1 + Math.max(0, allowancePct) / 100;
  let totalNormal = 0;
  let totalStd = 0;

  const results: TimeStudyElementResult[] = valid.map((el) => {
    const vals = el.observedSec.filter((v) => Number.isFinite(v) && v > 0);
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    const variance =
      vals.length > 1
        ? vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length - 1)
        : 0;
    const normal = mean * (el.ratingPct / 100) * el.frequency;
    const stdTime = normal * allowanceFactor;
    totalNormal += normal;
    totalStd += stdTime;
    return {
      id: el.id,
      name: el.name,
      meanObservedSec: round(mean, 2),
      stdSec: round(Math.sqrt(variance), 3),
      ratingPct: el.ratingPct,
      frequency: el.frequency,
      normalTimeSec: round(normal, 2),
      standardTimeSec: round(stdTime, 2),
    };
  });

  const upph = totalStd > 0 ? 3600 / totalStd : 0;
  const dailyCapacity = upph * Math.max(1, shiftHours);
  const requiredOps = dailyCapacity > 0 ? Math.ceil(targetDailyOutput / dailyCapacity) : 1;

  return {
    allowancePct,
    totalNormalTimeSec: round(totalNormal, 2),
    totalStandardTimeSec: round(totalStd, 2),
    upph: round(upph, 1),
    dailyCapacityPerOperator: round(dailyCapacity, 0),
    requiredOperatorsForTarget: requiredOps,
    elements: results,
  };
}

export interface SMEDStep {
  id: string;
  name: string;
  currentMin: number;
  currentType: 'internal' | 'external';
  targetMin: number;
  targetType: 'internal' | 'external';
}

export interface SMEDResult {
  beforeInternalMin: number;
  beforeExternalMin: number;
  beforeTotalMin: number;
  afterInternalMin: number;
  afterExternalMin: number;
  afterTotalMin: number;
  downtimeSavedMin: number;
  downtimeReductionPct: number;
  annualHoursRecovered: number;
  convertedCount: number;
}

export function createSampleSMEDSteps(): SMEDStep[] {
  return [
    { id: 's1', name: '查找并搬运新模具与工装', currentMin: 12, currentType: 'internal', targetMin: 10, targetType: 'external' },
    { id: 's2', name: '模具预热与参数调取', currentMin: 9, currentType: 'internal', targetMin: 8, targetType: 'external' },
    { id: 's3', name: '拆卸旧夹具（改为快换销）', currentMin: 11, currentType: 'internal', targetMin: 4, targetType: 'internal' },
    { id: 's4', name: '安装定位新夹具', currentMin: 14, currentType: 'internal', targetMin: 5, targetType: 'internal' },
    { id: 's5', name: '试切首件与尺寸对刀', currentMin: 10, currentType: 'internal', targetMin: 4, targetType: 'internal' },
    { id: 's6', name: '旧工装清理归位', currentMin: 6, currentType: 'external', targetMin: 6, targetType: 'external' },
  ];
}

export function analyzeSMED(steps: SMEDStep[], changeoversPerMonth = 24): SMEDResult {
  if (steps.length === 0) {
    throw new Error('SMED 分析至少需要 1 个换模作业步骤');
  }
  let beforeInt = 0;
  let beforeExt = 0;
  let afterInt = 0;
  let afterExt = 0;
  let convertedCount = 0;

  for (const s of steps) {
    const cur = Math.max(0, s.currentMin);
    const tgt = Math.max(0, s.targetMin);
    if (s.currentType === 'internal') beforeInt += cur;
    else beforeExt += cur;

    if (s.targetType === 'internal') afterInt += tgt;
    else afterExt += tgt;

    if (s.currentType === 'internal' && s.targetType === 'external') {
      convertedCount++;
    }
  }

  const downtimeSavedMin = beforeInt - afterInt;
  const downtimeReductionPct = beforeInt > 0 ? (downtimeSavedMin / beforeInt) * 100 : 0;
  const annualHoursRecovered = (downtimeSavedMin * Math.max(0, changeoversPerMonth) * 12) / 60;

  return {
    beforeInternalMin: round(beforeInt, 1),
    beforeExternalMin: round(beforeExt, 1),
    beforeTotalMin: round(beforeInt + beforeExt, 1),
    afterInternalMin: round(afterInt, 1),
    afterExternalMin: round(afterExt, 1),
    afterTotalMin: round(afterInt + afterExt, 1),
    downtimeSavedMin: round(downtimeSavedMin, 1),
    downtimeReductionPct: round(downtimeReductionPct, 1),
    annualHoursRecovered: round(annualHoursRecovered, 1),
    convertedCount,
  };
}
