/* ============================================================================
 * AKIA-web Phase 3: Advanced Statistical & Engineering Analysis Engines
 * Pure TypeScript implementations calibrated to SciPy / NIST / AIAG MSA 4th Ed
 * ============================================================================ */

/* -------------------- Exact Special Functions (Gamma, Beta, t, F) -------------------- */

/** Lanczos approximation of ln(Gamma(z)) accurate to ~1e-12 for z > 0. */
export function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

export function gammaFn(z: number): number {
  return Math.exp(logGamma(z));
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/** Regularized incomplete beta function I_x(a, b). */
export function regularizedBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Two-tailed p-value for Student's t-distribution. */
export function studentTTwoTailedP(t: number, df: number): number {
  if (!Number.isFinite(t) || df <= 0) return 1;
  const x = df / (df + t * t);
  return Math.min(1, Math.max(0, regularizedBeta(x, df / 2, 0.5)));
}

/** Upper-tail p-value P(F >= fStat) for F(df1, df2). */
export function fDistUpperP(fStat: number, df1: number, df2: number): number {
  if (!Number.isFinite(fStat) || fStat <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fStat);
  return Math.min(1, Math.max(0, regularizedBeta(x, df2 / 2, df1 / 2)));
}

/** Approximate critical t-value t_{1 - alpha/2, df} via bisection on exact p-value. */
export function studentTCritical(alpha: number, df: number): number {
  let lo = 0;
  let hi = 40;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (studentTTwoTailedP(mid, df) > alpha) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function round(v: number, digits = 4): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

function meanOf(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

function sampleVar(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = meanOf(xs);
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
}

/* ==================== 1. MSA: Crossed Gage R&R (ANOVA) & Attribute Kappa ==================== */

export interface GageRRObservation {
  part: string;
  operator: string;
  trial: number;
  value: number;
}

export interface GageRRResult {
  parts: number;
  operators: number;
  trials: number;
  totalObs: number;
  grandMean: number;
  anova: {
    source: string;
    sourceZh: string;
    df: number;
    ss: number;
    ms: number;
    f: number | null;
    p: number | null;
  }[];
  interactionPooled: boolean;
  varComp: {
    repeatability: number;
    operator: number;
    interaction: number;
    reproducibility: number;
    gageRR: number;
    partToPart: number;
    totalVariation: number;
  };
  pctContribution: {
    repeatability: number;
    reproducibility: number;
    gageRR: number;
    partToPart: number;
  };
  studyVar6Sigma: {
    repeatability: number;
    reproducibility: number;
    gageRR: number;
    partToPart: number;
    totalVariation: number;
  };
  pctStudyVar: {
    repeatability: number;
    reproducibility: number;
    gageRR: number;
    partToPart: number;
  };
  pctTolerance: number | null;
  ndc: number;
  verdict: 'acceptable' | 'marginal' | 'unacceptable';
  verdictZh: string;
  verdictEn: string;
}

export function createSampleGageRRData(): GageRRObservation[] {
  // Balanced 10 parts x 3 operators x 2 trials (classic AIAG MSA machining pin diameter)
  const partOffsets = [-0.42, 0.35, -0.18, 0.52, -0.61, 0.14, 0.28, -0.31, 0.08, -0.05];
  const opOffsets = [-0.018, 0.015, 0.003];
  const ops = ['OP-A', 'OP-B', 'OP-C'];
  const rows: GageRRObservation[] = [];
  for (let p = 0; p < partOffsets.length; p++) {
    for (let o = 0; o < ops.length; o++) {
      for (let r = 1; r <= 2; r++) {
        // Deterministic realistic repeatability noise (~0.025)
        const noise = Math.sin((p + 1) * 3.1 + (o + 1) * 7.3 + r * 5.7) * 0.028;
        rows.push({
          part: `P${String(p + 1).padStart(2, '0')}`,
          operator: ops[o],
          trial: r,
          value: round(10.0 + partOffsets[p] + opOffsets[o] + noise, 4),
        });
      }
    }
  }
  return rows;
}

export function analyzeGageRR(
  observations: GageRRObservation[],
  tolerance: number | null = null,
  alphaInteraction = 0.25,
): GageRRResult {
  if (observations.length < 6) {
    throw new Error('Gage R&R 至少需要 6 条有效测量记录');
  }
  const partIds = Array.from(new Set(observations.map((o) => o.part)));
  const opIds = Array.from(new Set(observations.map((o) => o.operator)));
  const a = partIds.length;
  const b = opIds.length;
  if (a < 2 || b < 2) {
    throw new Error('Gage R&R 至少需要 2 个零件与 2 名测量员');
  }

  // Group cells (part, operator)
  const cellMap = new Map<string, number[]>();
  const partMap = new Map<string, number[]>();
  const opMap = new Map<string, number[]>();
  const allVals: number[] = [];

  for (const obs of observations) {
    if (!Number.isFinite(obs.value)) continue;
    allVals.push(obs.value);
    const ck = `${obs.part}__${obs.operator}`;
    if (!cellMap.has(ck)) cellMap.set(ck, []);
    cellMap.get(ck)!.push(obs.value);
    if (!partMap.has(obs.part)) partMap.set(obs.part, []);
    partMap.get(obs.part)!.push(obs.value);
    if (!opMap.has(obs.operator)) opMap.set(obs.operator, []);
    opMap.get(obs.operator)!.push(obs.value);
  }

  const N = allVals.length;
  const n = N / (a * b);
  if (!Number.isInteger(n) || n < 2) {
    throw new Error('请提供平衡设计数据（每个零件×测量员组合重复次数相同且 ≥ 2）');
  }

  const grandMean = meanOf(allVals);

  let ssPart = 0;
  for (const p of partIds) {
    const pm = meanOf(partMap.get(p) ?? []);
    ssPart += b * n * (pm - grandMean) ** 2;
  }

  let ssOp = 0;
  for (const o of opIds) {
    const om = meanOf(opMap.get(o) ?? []);
    ssOp += a * n * (om - grandMean) ** 2;
  }

  let ssCell = 0;
  let ssEquip = 0;
  for (const p of partIds) {
    const pm = meanOf(partMap.get(p) ?? []);
    for (const o of opIds) {
      const om = meanOf(opMap.get(o) ?? []);
      const vals = cellMap.get(`${p}__${o}`) ?? [];
      const cm = meanOf(vals);
      ssCell += n * (cm - pm - om + grandMean) ** 2;
      for (const v of vals) {
        ssEquip += (v - cm) ** 2;
      }
    }
  }

  const dfPart = a - 1;
  const dfOp = b - 1;
  const dfInt = (a - 1) * (b - 1);
  const dfEquip = a * b * (n - 1);
  const dfTotal = N - 1;

  const msPart = ssPart / dfPart;
  const msOp = ssOp / dfOp;
  const msInt = dfInt > 0 ? ssCell / dfInt : 0;
  const msEquip = ssEquip / dfEquip;

  const fInt = msEquip > 0 ? msInt / msEquip : 0;
  const pInt = dfInt > 0 ? fDistUpperP(fInt, dfInt, dfEquip) : 1;

  // Pool insignificant interaction into repeatability per AIAG MSA 4th Ed (alpha = 0.25)
  const interactionPooled = pInt > alphaInteraction;

  let varRepeat: number;
  let varInt: number;
  let varOp: number;
  let varPart: number;
  let fPart: number;
  let pPart: number;
  let fOp: number;
  let pOp: number;

  if (interactionPooled) {
    const msPooled = (ssCell + ssEquip) / (dfInt + dfEquip);
    varRepeat = Math.max(0, msPooled);
    varInt = 0;
    varOp = Math.max(0, (msOp - msPooled) / (a * n));
    varPart = Math.max(0, (msPart - msPooled) / (b * n));
    fPart = msPooled > 0 ? msPart / msPooled : 0;
    pPart = fDistUpperP(fPart, dfPart, dfInt + dfEquip);
    fOp = msPooled > 0 ? msOp / msPooled : 0;
    pOp = fDistUpperP(fOp, dfOp, dfInt + dfEquip);
  } else {
    varRepeat = Math.max(0, msEquip);
    varInt = Math.max(0, (msInt - msEquip) / n);
    varOp = Math.max(0, (msOp - msInt) / (a * n));
    varPart = Math.max(0, (msPart - msInt) / (b * n));
    fPart = msInt > 0 ? msPart / msInt : 0;
    pPart = fDistUpperP(fPart, dfPart, dfInt);
    fOp = msInt > 0 ? msOp / msInt : 0;
    pOp = fDistUpperP(fOp, dfOp, dfInt);
  }

  const varReprod = varOp + varInt;
  const varGrr = varRepeat + varReprod;
  const varTotal = varGrr + varPart;

  const sdRepeat = Math.sqrt(varRepeat);
  const sdReprod = Math.sqrt(varReprod);
  const sdGrr = Math.sqrt(varGrr);
  const sdPart = Math.sqrt(varPart);
  const sdTotal = Math.sqrt(varTotal);

  const pctContrib = (v: number) => (varTotal > 0 ? round((v / varTotal) * 100, 2) : 0);
  const pctSV = (sd: number) => (sdTotal > 0 ? round((sd / sdTotal) * 100, 2) : 0);

  const pctGrrSV = pctSV(sdGrr);
  const pctTolerance =
    tolerance !== null && tolerance > 0 ? round(((6 * sdGrr) / tolerance) * 100, 2) : null;
  const ndc = sdGrr > 0 ? Math.max(1, Math.floor(1.41 * (sdPart / sdGrr))) : 99;

  const verdict: GageRRResult['verdict'] =
    pctGrrSV < 10 ? 'acceptable' : pctGrrSV <= 30 ? 'marginal' : 'unacceptable';
  const verdictZh =
    verdict === 'acceptable'
      ? '测量系统合格 (< 10%)'
      : verdict === 'marginal'
        ? '条件接受，建议改进 (10%~30%)'
        : '测量系统不合格 (> 30%)';
  const verdictEn =
    verdict === 'acceptable'
      ? 'Acceptable (< 10%)'
      : verdict === 'marginal'
        ? 'Marginal (10%–30%)'
        : 'Unacceptable (> 30%)';

  return {
    parts: a,
    operators: b,
    trials: n,
    totalObs: N,
    grandMean: round(grandMean, 5),
    anova: [
      { source: 'Part', sourceZh: '零件 (Part)', df: dfPart, ss: round(ssPart, 6), ms: round(msPart, 6), f: round(fPart, 3), p: round(pPart, 4) },
      { source: 'Operator', sourceZh: '测量员 (Operator)', df: dfOp, ss: round(ssOp, 6), ms: round(msOp, 6), f: round(fOp, 3), p: round(pOp, 4) },
      { source: 'Part × Operator', sourceZh: '交互作用 (P×O)', df: dfInt, ss: round(ssCell, 6), ms: round(msInt, 6), f: round(fInt, 3), p: round(pInt, 4) },
      { source: 'Repeatability', sourceZh: '重复性 (Equipment)', df: dfEquip, ss: round(ssEquip, 6), ms: round(msEquip, 6), f: null, p: null },
      { source: 'Total', sourceZh: '总计 (Total)', df: dfTotal, ss: round(ssPart + ssOp + ssCell + ssEquip, 6), ms: 0, f: null, p: null },
    ],
    interactionPooled,
    varComp: {
      repeatability: round(varRepeat, 6),
      operator: round(varOp, 6),
      interaction: round(varInt, 6),
      reproducibility: round(varReprod, 6),
      gageRR: round(varGrr, 6),
      partToPart: round(varPart, 6),
      totalVariation: round(varTotal, 6),
    },
    pctContribution: {
      repeatability: pctContrib(varRepeat),
      reproducibility: pctContrib(varReprod),
      gageRR: pctContrib(varGrr),
      partToPart: pctContrib(varPart),
    },
    studyVar6Sigma: {
      repeatability: round(6 * sdRepeat, 5),
      reproducibility: round(6 * sdReprod, 5),
      gageRR: round(6 * sdGrr, 5),
      partToPart: round(6 * sdPart, 5),
      totalVariation: round(6 * sdTotal, 5),
    },
    pctStudyVar: {
      repeatability: pctSV(sdRepeat),
      reproducibility: pctSV(sdReprod),
      gageRR: pctGrrSV,
      partToPart: pctSV(sdPart),
    },
    pctTolerance,
    ndc,
    verdict,
    verdictZh,
    verdictEn,
  };
}

export interface AttributeRow {
  part: string;
  standard: 'PASS' | 'FAIL';
  a1: 'PASS' | 'FAIL';
  a2: 'PASS' | 'FAIL';
  b1: 'PASS' | 'FAIL';
  b2: 'PASS' | 'FAIL';
}

export interface AttributeAgreementResult {
  sampleCount: number;
  withinAppraiserA: number;
  withinAppraiserB: number;
  appraiserAVsStd: number;
  appraiserBVsStd: number;
  betweenAppraisers: number;
  allVsStandard: number;
  kappaVsStd: number;
  verdict: 'acceptable' | 'marginal' | 'unacceptable';
  verdictZh: string;
  verdictEn: string;
}

export function createSampleAttributeData(): AttributeRow[] {
  const stds: ('PASS' | 'FAIL')[] = [
    'PASS', 'PASS', 'FAIL', 'PASS', 'FAIL',
    'PASS', 'PASS', 'PASS', 'FAIL', 'PASS',
    'FAIL', 'PASS', 'PASS', 'FAIL', 'PASS',
  ];
  return stds.map((standard, idx) => ({
    part: `S${String(idx + 1).padStart(2, '0')}`,
    standard,
    a1: standard,
    a2: idx === 8 ? 'PASS' : standard,
    b1: idx === 10 ? 'PASS' : standard,
    b2: idx === 10 ? 'PASS' : standard,
  }));
}

export function analyzeAttributeAgreement(rows: AttributeRow[]): AttributeAgreementResult {
  const n = rows.length;
  if (n < 2) throw new Error('属性一致性分析至少需要 2 个样本');

  let withinA = 0;
  let withinB = 0;
  let aVsStd = 0;
  let bVsStd = 0;
  let between = 0;
  let allStd = 0;

  // Build confusion matrix across all 4 evaluations vs standard for Cohen's Kappa
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  for (const r of rows) {
    if (r.a1 === r.a2) withinA++;
    if (r.b1 === r.b2) withinB++;
    if (r.a1 === r.standard && r.a2 === r.standard) aVsStd++;
    if (r.b1 === r.standard && r.b2 === r.standard) bVsStd++;
    if (r.a1 === r.a2 && r.b1 === r.b2 && r.a1 === r.b1) between++;
    if (r.a1 === r.standard && r.a2 === r.standard && r.b1 === r.standard && r.b2 === r.standard) {
      allStd++;
    }
    for (const pred of [r.a1, r.a2, r.b1, r.b2]) {
      if (r.standard === 'PASS' && pred === 'PASS') tp++;
      else if (r.standard === 'FAIL' && pred === 'PASS') fp++;
      else if (r.standard === 'PASS' && pred === 'FAIL') fn++;
      else tn++;
    }
  }

  const totalEvals = tp + fp + fn + tn;
  const po = (tp + tn) / totalEvals;
  const pYesStd = (tp + fn) / totalEvals;
  const pYesPred = (tp + fp) / totalEvals;
  const pe = pYesStd * pYesPred + (1 - pYesStd) * (1 - pYesPred);
  const kappa = pe < 1 ? (po - pe) / (1 - pe) : 1;

  const verdict: AttributeAgreementResult['verdict'] =
    kappa >= 0.75 ? 'acceptable' : kappa >= 0.4 ? 'marginal' : 'unacceptable';

  return {
    sampleCount: n,
    withinAppraiserA: round((withinA / n) * 100, 1),
    withinAppraiserB: round((withinB / n) * 100, 1),
    appraiserAVsStd: round((aVsStd / n) * 100, 1),
    appraiserBVsStd: round((bVsStd / n) * 100, 1),
    betweenAppraisers: round((between / n) * 100, 1),
    allVsStandard: round((allStd / n) * 100, 1),
    kappaVsStd: round(kappa, 4),
    verdict,
    verdictZh:
      verdict === 'acceptable'
        ? '检验员一致性优秀 (κ ≥ 0.75)'
        : verdict === 'marginal'
          ? '一致性中等，需加强目检标准培训 (0.40 ≤ κ < 0.75)'
          : '一致性不足，不可接受 (κ < 0.40)',
    verdictEn:
      verdict === 'acceptable'
        ? 'Strong Agreement (κ ≥ 0.75)'
        : verdict === 'marginal'
          ? 'Moderate Agreement (0.40 ≤ κ < 0.75)'
          : 'Poor Agreement (κ < 0.40)',
  };
}

/* ==================== 2. Hypothesis Testing (t-Test & One-Way ANOVA) ==================== */

export type HypothesisTestType = 'one_sample_t' | 'two_sample_t' | 'one_way_anova';

export interface GroupSummary {
  name: string;
  n: number;
  mean: number;
  std: number;
  ciLow: number;
  ciHigh: number;
}

export interface HypothesisResult {
  testType: HypothesisTestType;
  alpha: number;
  statisticName: 't' | 'F';
  statistic: number;
  df1: number;
  df2?: number;
  pValue: number;
  rejectH0: boolean;
  effectSizeLabel: string;
  effectSize: number;
  ciDiff?: [number, number];
  groups: GroupSummary[];
  anovaTable?: {
    ssBetween: number;
    ssWithin: number;
    ssTotal: number;
    dfBetween: number;
    dfWithin: number;
    msBetween: number;
    msWithin: number;
  };
  conclusionZh: string;
  conclusionEn: string;
}

function summarizeGroup(name: string, vals: number[], alpha: number): GroupSummary {
  const n = vals.length;
  const mean = meanOf(vals);
  const std = Math.sqrt(sampleVar(vals));
  const se = n > 0 ? std / Math.sqrt(n) : 0;
  const tCrit = n > 1 ? studentTCritical(alpha, n - 1) : 1.96;
  return {
    name,
    n,
    mean: round(mean, 4),
    std: round(std, 4),
    ciLow: round(mean - tCrit * se, 4),
    ciHigh: round(mean + tCrit * se, 4),
  };
}

export function runOneSampleTTest(
  values: number[],
  mu0: number,
  alpha = 0.05,
  groupName = 'Sample',
): HypothesisResult {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) throw new Error('单样本 t 检验至少需要 2 个有效数值');
  const n = clean.length;
  const m = meanOf(clean);
  const sd = Math.sqrt(sampleVar(clean));
  const se = sd / Math.sqrt(n);
  const df = n - 1;
  const tStat = se > 0 ? (m - mu0) / se : 0;
  const pVal = se > 0 ? studentTTwoTailedP(tStat, df) : m === mu0 ? 1 : 0;
  const tCrit = studentTCritical(alpha, df);
  const rejectH0 = pVal < alpha;
  const cohenD = sd > 0 ? (m - mu0) / sd : 0;

  return {
    testType: 'one_sample_t',
    alpha,
    statisticName: 't',
    statistic: round(tStat, 4),
    df1: df,
    pValue: round(pVal, 6),
    rejectH0,
    effectSizeLabel: "Cohen's d",
    effectSize: round(cohenD, 4),
    ciDiff: [round(m - mu0 - tCrit * se, 4), round(m - mu0 + tCrit * se, 4)],
    groups: [summarizeGroup(groupName, clean, alpha)],
    conclusionZh: rejectH0
      ? `拒绝原假设 H₀ (p = ${pVal.toFixed(4)} < ${alpha})：样本均值与目标值 ${mu0} 存在显著差异。`
      : `无法拒绝原假设 H₀ (p = ${pVal.toFixed(4)} ≥ ${alpha})：样本均值与目标值 ${mu0} 无统计学显著差异。`,
    conclusionEn: rejectH0
      ? `Reject H₀ (p = ${pVal.toFixed(4)} < ${alpha}): Sample mean differs significantly from ${mu0}.`
      : `Fail to reject H₀ (p = ${pVal.toFixed(4)} ≥ ${alpha}): No statistically significant difference from ${mu0}.`,
  };
}

export function runTwoSampleTTest(
  groupA: number[],
  groupB: number[],
  alpha = 0.05,
  nameA = 'Group A',
  nameB = 'Group B',
): HypothesisResult {
  const a = groupA.filter((v) => Number.isFinite(v));
  const b = groupB.filter((v) => Number.isFinite(v));
  if (a.length < 2 || b.length < 2) throw new Error('双样本 t 检验每组至少需要 2 个数值');

  const m1 = meanOf(a);
  const m2 = meanOf(b);
  const v1 = sampleVar(a);
  const v2 = sampleVar(b);
  const se = Math.sqrt(v1 / a.length + v2 / b.length);
  const tStat = se > 0 ? (m1 - m2) / se : 0;

  // Welch-Satterthwaite degrees of freedom
  const num = (v1 / a.length + v2 / b.length) ** 2;
  const den = (v1 / a.length) ** 2 / (a.length - 1) + (v2 / b.length) ** 2 / (b.length - 1);
  const df = den > 0 ? num / den : a.length + b.length - 2;

  const pVal = se > 0 ? studentTTwoTailedP(tStat, df) : m1 === m2 ? 1 : 0;
  const tCrit = studentTCritical(alpha, df);
  const pooledSd = Math.sqrt(((a.length - 1) * v1 + (b.length - 1) * v2) / (a.length + b.length - 2));
  const cohenD = pooledSd > 0 ? (m1 - m2) / pooledSd : 0;
  const rejectH0 = pVal < alpha;

  return {
    testType: 'two_sample_t',
    alpha,
    statisticName: 't',
    statistic: round(tStat, 4),
    df1: round(df, 2),
    pValue: round(pVal, 6),
    rejectH0,
    effectSizeLabel: "Cohen's d",
    effectSize: round(cohenD, 4),
    ciDiff: [round(m1 - m2 - tCrit * se, 4), round(m1 - m2 + tCrit * se, 4)],
    groups: [summarizeGroup(nameA, a, alpha), summarizeGroup(nameB, b, alpha)],
    conclusionZh: rejectH0
      ? `拒绝原假设 H₀ (Welch t = ${tStat.toFixed(3)}, p = ${pVal.toFixed(4)} < ${alpha})：两组均值存在显著差异。`
      : `无法拒绝原假设 H₀ (Welch t = ${tStat.toFixed(3)}, p = ${pVal.toFixed(4)} ≥ ${alpha})：两组均值无显著差异。`,
    conclusionEn: rejectH0
      ? `Reject H₀ (Welch t = ${tStat.toFixed(3)}, p = ${pVal.toFixed(4)} < ${alpha}): Significant difference between group means.`
      : `Fail to reject H₀ (Welch t = ${tStat.toFixed(3)}, p = ${pVal.toFixed(4)} ≥ ${alpha}): No significant difference between means.`,
  };
}

export function runOneWayAnova(
  groupsInput: { name: string; values: number[] }[],
  alpha = 0.05,
): HypothesisResult {
  const validGroups = groupsInput
    .map((g) => ({ name: g.name, values: g.values.filter((v) => Number.isFinite(v)) }))
    .filter((g) => g.values.length >= 2);
  if (validGroups.length < 2) throw new Error('单因素 ANOVA 至少需要 2 组且每组 ≥ 2 个有效数值');

  const k = validGroups.length;
  const all = validGroups.flatMap((g) => g.values);
  const N = all.length;
  const grandMean = meanOf(all);

  let ssBetween = 0;
  let ssWithin = 0;
  for (const g of validGroups) {
    const gm = meanOf(g.values);
    ssBetween += g.values.length * (gm - grandMean) ** 2;
    for (const v of g.values) {
      ssWithin += (v - gm) ** 2;
    }
  }
  const ssTotal = ssBetween + ssWithin;
  const dfBetween = k - 1;
  const dfWithin = N - k;
  const msBetween = ssBetween / dfBetween;
  const msWithin = dfWithin > 0 ? ssWithin / dfWithin : 0;
  const fStat = msWithin > 0 ? msBetween / msWithin : 0;
  const pVal = msWithin > 0 ? fDistUpperP(fStat, dfBetween, dfWithin) : 1;
  const etaSq = ssTotal > 0 ? ssBetween / ssTotal : 0;
  const rejectH0 = pVal < alpha;

  return {
    testType: 'one_way_anova',
    alpha,
    statisticName: 'F',
    statistic: round(fStat, 4),
    df1: dfBetween,
    df2: dfWithin,
    pValue: round(pVal, 6),
    rejectH0,
    effectSizeLabel: 'η² (Eta-squared)',
    effectSize: round(etaSq, 4),
    groups: validGroups.map((g) => summarizeGroup(g.name, g.values, alpha)),
    anovaTable: {
      ssBetween: round(ssBetween, 5),
      ssWithin: round(ssWithin, 5),
      ssTotal: round(ssTotal, 5),
      dfBetween,
      dfWithin,
      msBetween: round(msBetween, 5),
      msWithin: round(msWithin, 5),
    },
    conclusionZh: rejectH0
      ? `拒绝原假设 H₀ (F = ${fStat.toFixed(3)}, p = ${pVal.toFixed(4)} < ${alpha})：至少有一组均值与其他组存在显著差异。`
      : `无法拒绝原假设 H₀ (F = ${fStat.toFixed(3)}, p = ${pVal.toFixed(4)} ≥ ${alpha})：各组均值间未检出统计学显著差异。`,
    conclusionEn: rejectH0
      ? `Reject H₀ (F = ${fStat.toFixed(3)}, p = ${pVal.toFixed(4)} < ${alpha}): At least one group mean differs significantly.`
      : `Fail to reject H₀ (F = ${fStat.toFixed(3)}, p = ${pVal.toFixed(4)} ≥ ${alpha}): No statistically significant difference among groups.`,
  };
}

/* ==================== 3. Regression Analysis (Linear & Quadratic OLS) ==================== */

export type RegressionDegree = 1 | 2;

export interface RegressionCoefficient {
  term: string;
  estimate: number;
  stdError: number;
  tStat: number;
  pValue: number;
}

export interface RegressionResult {
  degree: RegressionDegree;
  n: number;
  xLabel: string;
  yLabel: string;
  equation: string;
  coefficients: RegressionCoefficient[];
  rSquared: number;
  adjRSquared: number;
  rmse: number;
  fStat: number;
  fPValue: number;
  durbinWatson: number;
  points: { x: number; y: number; fitted: number; residual: number }[];
}

function invertMatrix(matrix: number[][]): number[][] {
  const n = matrix.length;
  const aug = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let pivotRow = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > Math.abs(aug[pivotRow][i])) pivotRow = r;
    }
    if (Math.abs(aug[pivotRow][i]) < 1e-12) {
      throw new Error('设计矩阵接近奇异，无法拟合回归模型（请检查 X 是否为常量）');
    }
    [aug[i], aug[pivotRow]] = [aug[pivotRow], aug[i]];
    const piv = aug[i][i];
    for (let c = 0; c < 2 * n; c++) aug[i][c] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = aug[r][i];
      for (let c = 0; c < 2 * n; c++) {
        aug[r][c] -= factor * aug[i][c];
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

export function analyzeRegression(
  xs: number[],
  ys: number[],
  degree: RegressionDegree = 1,
  xLabel = 'X',
  yLabel = 'Y',
): RegressionResult {
  const pairs: { x: number; y: number }[] = [];
  const len = Math.min(xs.length, ys.length);
  for (let i = 0; i < len; i++) {
    if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) {
      pairs.push({ x: xs[i], y: ys[i] });
    }
  }
  const p = degree + 1;
  const n = pairs.length;
  if (n <= p) {
    throw new Error(`回归分析至少需要 ${p + 1} 组有效 (X, Y) 数据`);
  }

  // Design matrix X
  const X = pairs.map((pt) => (degree === 1 ? [1, pt.x] : [1, pt.x, pt.x * pt.x]));
  const Y = pairs.map((pt) => pt.y);

  // Compute X^T X and X^T Y
  const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const XtY: number[] = new Array(p).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      XtY[j] += X[i][j] * Y[i];
      for (let k = 0; k < p; k++) {
        XtX[j][k] += X[i][j] * X[i][k];
      }
    }
  }

  const XtXInv = invertMatrix(XtX);
  const beta = XtXInv.map((row) => row.reduce((sum, val, j) => sum + val * XtY[j], 0));

  const yMean = meanOf(Y);
  let ssRes = 0;
  let ssTot = 0;
  const points = pairs.map((pt, i) => {
    const fitted = X[i].reduce((s, xij, j) => s + xij * beta[j], 0);
    const residual = pt.y - fitted;
    ssRes += residual * residual;
    ssTot += (pt.y - yMean) ** 2;
    return { x: pt.x, y: pt.y, fitted, residual };
  });

  const dfReg = degree;
  const dfRes = n - p;
  const mse = ssRes / dfRes;
  const rmse = Math.sqrt(mse);
  const rSquared = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  const adjRSquared = ssTot > 0 ? 1 - (1 - rSquared) * ((n - 1) / dfRes) : 1;
  const ssReg = Math.max(0, ssTot - ssRes);
  const fStat = mse > 0 ? ssReg / dfReg / mse : 0;
  const fPValue = mse > 0 ? fDistUpperP(fStat, dfReg, dfRes) : 0;

  // Durbin-Watson autocorrelation statistic
  let dwNum = 0;
  for (let i = 1; i < points.length; i++) {
    dwNum += (points[i].residual - points[i - 1].residual) ** 2;
  }
  const durbinWatson = ssRes > 0 ? dwNum / ssRes : 2;

  const termNames = degree === 1 ? ['Intercept', xLabel] : ['Intercept', xLabel, `${xLabel}²`];
  const coefficients: RegressionCoefficient[] = beta.map((est, j) => {
    const se = Math.sqrt(Math.max(0, mse * XtXInv[j][j]));
    const tStat = se > 0 ? est / se : 0;
    const pVal = se > 0 ? studentTTwoTailedP(tStat, dfRes) : 0;
    return {
      term: termNames[j],
      estimate: round(est, 5),
      stdError: round(se, 5),
      tStat: round(tStat, 3),
      pValue: round(pVal, 5),
    };
  });

  const signFmt = (v: number) => `${v >= 0 ? '+ ' : '- '}${Math.abs(v).toFixed(4)}`;
  const equation =
    degree === 1
      ? `${yLabel} = ${beta[0].toFixed(4)} ${signFmt(beta[1])}·${xLabel}`
      : `${yLabel} = ${beta[0].toFixed(4)} ${signFmt(beta[1])}·${xLabel} ${signFmt(beta[2])}·${xLabel}²`;

  return {
    degree,
    n,
    xLabel,
    yLabel,
    equation,
    coefficients,
    rSquared: round(rSquared, 5),
    adjRSquared: round(adjRSquared, 5),
    rmse: round(rmse, 5),
    fStat: round(fStat, 3),
    fPValue: round(fPValue, 6),
    durbinWatson: round(durbinWatson, 3),
    points,
  };
}

export function createSampleRegressionData(): { x: number[]; y: number[] } {
  // Cutting speed (m/min) vs Tool wear (μm) with subtle curvature
  const x = [80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220];
  const y = [24.2, 26.8, 30.1, 33.4, 37.9, 41.2, 46.5, 51.0, 56.8, 61.9, 68.4, 74.1, 82.0, 89.2, 97.5];
  return { x, y };
}

/* ==================== 4. Reliability Analysis (2-Parameter Weibull & MTBF) ==================== */

export interface WeibullPoint {
  time: number;
  medianRank: number;
  lnTime: number;
  lnLnInvR: number;
  fittedReliability: number;
}

export interface WeibullResult {
  n: number;
  beta: number; // Shape parameter
  eta: number; // Scale parameter (characteristic life, B63.2)
  mtbf: number;
  b10: number;
  b50: number;
  b90: number;
  rSquared: number;
  failureMode: 'infant' | 'random' | 'wearout';
  failureModeZh: string;
  failureModeEn: string;
  points: WeibullPoint[];
  survivalCurve: { t: number; r: number }[];
}

export function createSampleWeibullFailures(): number[] {
  // Accelerated bearing fatigue hours (beta ~ 2.4 wear-out)
  return [420, 560, 690, 740, 830, 910, 1020, 1140, 1260, 1380, 1520, 1710];
}

export function analyzeWeibull(failureTimes: number[]): WeibullResult {
  const sorted = failureTimes.filter((t) => Number.isFinite(t) && t > 0).sort((a, b) => a - b);
  const n = sorted.length;
  if (n < 3) {
    throw new Error('Weibull 可靠性分析至少需要 3 个正失效时间');
  }

  // Benard median ranks: F(i) = (i - 0.3) / (n + 0.4)
  // Linearized Weibull: ln(-ln(1 - F)) = beta * ln(t) - beta * ln(eta)
  const xs: number[] = [];
  const ys: number[] = [];
  const rawPts = sorted.map((t, idx) => {
    const f = (idx + 1 - 0.3) / (n + 0.4);
    const lnTime = Math.log(t);
    const y = Math.log(-Math.log(1 - f));
    xs.push(lnTime);
    ys.push(y);
    return { time: t, medianRank: f, lnTime, lnLnInvR: y };
  });

  const xMean = meanOf(xs);
  const yMean = meanOf(ys);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - xMean;
    const dy = ys[i] - yMean;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (sxx <= 0) {
    throw new Error('失效时间全部相同，无法拟合 Weibull 分布');
  }

  const beta = sxy / sxx;
  const intercept = yMean - beta * xMean;
  const eta = Math.exp(-intercept / beta);
  const rSquared = syy > 0 ? Math.min(1, Math.max(0, (sxy * sxy) / (sxx * syy))) : 1;

  const quantile = (p: number) => eta * Math.pow(-Math.log(1 - p), 1 / beta);
  const mtbf = eta * gammaFn(1 + 1 / beta);
  const b10 = quantile(0.1);
  const b50 = quantile(0.5);
  const b90 = quantile(0.9);

  const failureMode: WeibullResult['failureMode'] =
    beta < 0.9 ? 'infant' : beta <= 1.15 ? 'random' : 'wearout';
  const failureModeZh =
    failureMode === 'infant'
      ? '早期失效期 (β < 1 · 失效率递减，建议加强老化筛选)'
      : failureMode === 'random'
        ? '偶然失效期 (β ≈ 1 · 恒定失效率，指数分布特征)'
        : '耗损/磨损失效期 (β > 1 · 失效率递增，建议设定预防性更换周期)';
  const failureModeEn =
    failureMode === 'infant'
      ? 'Infant Mortality (β < 1 · Decreasing hazard; burn-in recommended)'
      : failureMode === 'random'
        ? 'Random Failures (β ≈ 1 · Constant failure rate)'
        : 'Wear-Out Regime (β > 1 · Increasing hazard; preventive PM advised)';

  const points: WeibullPoint[] = rawPts.map((pt) => ({
    ...pt,
    medianRank: round(pt.medianRank, 4),
    lnTime: round(pt.lnTime, 4),
    lnLnInvR: round(pt.lnLnInvR, 4),
    fittedReliability: round(Math.exp(-Math.pow(pt.time / eta, beta)), 4),
  }));

  const maxT = Math.max(sorted[n - 1] * 1.25, b90 * 1.15);
  const survivalCurve: { t: number; r: number }[] = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = (maxT * i) / steps;
    const r = Math.exp(-Math.pow(t / eta, beta));
    survivalCurve.push({ t: round(t, 2), r: round(r, 4) });
  }

  return {
    n,
    beta: round(beta, 4),
    eta: round(eta, 2),
    mtbf: round(mtbf, 2),
    b10: round(b10, 2),
    b50: round(b50, 2),
    b90: round(b90, 2),
    rSquared: round(rSquared, 4),
    failureMode,
    failureModeZh,
    failureModeEn,
    points,
    survivalCurve,
  };
}

/* ==================== 5. DOE: 2^k Full Factorial Design & Effects Analysis ==================== */

export interface DOEFactor {
  code: 'A' | 'B' | 'C';
  name: string;
  low: string;
  high: string;
}

export interface DOERun {
  runOrder: number;
  levels: Record<string, -1 | 1>;
  response: number;
}

export interface DOEEffectRow {
  term: string;
  effect: number;
  absEffect: number;
  ss: number;
  pctContribution: number;
}

export interface DOEResult {
  factorCount: 2 | 3;
  runCount: number;
  grandMean: number;
  totalSS: number;
  effects: DOEEffectRow[];
  mainEffectMeans: {
    code: string;
    name: string;
    lowLabel: string;
    highLabel: string;
    lowMean: number;
    highMean: number;
    effect: number;
  }[];
  optimalSetting: {
    goal: 'maximize' | 'minimize';
    predictedResponse: number;
    settings: { code: string; name: string; level: -1 | 1; label: string }[];
  };
}

export function createSampleDOEDesign(factorCount: 2 | 3 = 3): {
  factors: DOEFactor[];
  runs: DOERun[];
} {
  const allFactors: DOEFactor[] = [
    { code: 'A', name: '温度 (Temp)', low: '180°C', high: '210°C' },
    { code: 'B', name: '压力 (Pressure)', low: '40 bar', high: '60 bar' },
    { code: 'C', name: '保压时间 (Hold)', low: '10 s', high: '20 s' },
  ];
  const factors = allFactors.slice(0, factorCount);

  if (factorCount === 2) {
    return {
      factors,
      runs: [
        { runOrder: 1, levels: { A: -1, B: -1 }, response: 72.4 },
        { runOrder: 2, levels: { A: 1, B: -1 }, response: 84.1 },
        { runOrder: 3, levels: { A: -1, B: 1 }, response: 78.9 },
        { runOrder: 4, levels: { A: 1, B: 1 }, response: 95.6 },
      ],
    };
  }

  return {
    factors,
    runs: [
      { runOrder: 1, levels: { A: -1, B: -1, C: -1 }, response: 68.2 },
      { runOrder: 2, levels: { A: 1, B: -1, C: -1 }, response: 79.5 },
      { runOrder: 3, levels: { A: -1, B: 1, C: -1 }, response: 73.1 },
      { runOrder: 4, levels: { A: 1, B: 1, C: -1 }, response: 89.4 },
      { runOrder: 5, levels: { A: -1, B: -1, C: 1 }, response: 71.0 },
      { runOrder: 6, levels: { A: 1, B: -1, C: 1 }, response: 83.2 },
      { runOrder: 7, levels: { A: -1, B: 1, C: 1 }, response: 76.8 },
      { runOrder: 8, levels: { A: 1, B: 1, C: 1 }, response: 94.6 },
    ],
  };
}

export function analyzeFullFactorialDOE(
  factors: DOEFactor[],
  runs: DOERun[],
  goal: 'maximize' | 'minimize' = 'maximize',
): DOEResult {
  const k = factors.length === 2 ? 2 : 3;
  const expectedRuns = 2 ** k;
  if (runs.length !== expectedRuns) {
    throw new Error(`2^${k} 全因子实验需要 ${expectedRuns} 组试验响应值`);
  }

  const ys = runs.map((r) => r.response);
  if (ys.some((y) => !Number.isFinite(y))) {
    throw new Error('所有 DOE 试验响应值必须为有效数字');
  }

  const grandMean = meanOf(ys);
  const totalSS = ys.reduce((s, y) => s + (y - grandMean) ** 2, 0);

  const termDefs: { term: string; codes: ('A' | 'B' | 'C')[] }[] =
    k === 2
      ? [
          { term: 'A', codes: ['A'] },
          { term: 'B', codes: ['B'] },
          { term: 'A×B', codes: ['A', 'B'] },
        ]
      : [
          { term: 'A', codes: ['A'] },
          { term: 'B', codes: ['B'] },
          { term: 'C', codes: ['C'] },
          { term: 'A×B', codes: ['A', 'B'] },
          { term: 'A×C', codes: ['A', 'C'] },
          { term: 'B×C', codes: ['B', 'C'] },
          { term: 'A×B×C', codes: ['A', 'B', 'C'] },
        ];

  const effects: DOEEffectRow[] = termDefs
    .map((td) => {
      let contrast = 0;
      for (const run of runs) {
        const sign = td.codes.reduce((prod, c) => prod * (run.levels[c] ?? 1), 1);
        contrast += sign * run.response;
      }
      const effect = contrast / (expectedRuns / 2);
      const ss = (contrast * contrast) / expectedRuns;
      return {
        term: td.term,
        effect: round(effect, 4),
        absEffect: round(Math.abs(effect), 4),
        ss: round(ss, 4),
        pctContribution: totalSS > 0 ? round((ss / totalSS) * 100, 2) : 0,
      };
    })
    .sort((a, b) => b.absEffect - a.absEffect);

  const mainEffectMeans = factors.map((f) => {
    const lowVals = runs.filter((r) => r.levels[f.code] === -1).map((r) => r.response);
    const highVals = runs.filter((r) => r.levels[f.code] === 1).map((r) => r.response);
    const lowMean = meanOf(lowVals);
    const highMean = meanOf(highVals);
    return {
      code: f.code,
      name: f.name,
      lowLabel: f.low,
      highLabel: f.high,
      lowMean: round(lowMean, 3),
      highMean: round(highMean, 3),
      effect: round(highMean - lowMean, 4),
    };
  });

  // Find best corner directly from the full factorial response table
  const bestRun = runs.reduce((best, cur) =>
    goal === 'maximize'
      ? cur.response > best.response
        ? cur
        : best
      : cur.response < best.response
        ? cur
        : best,
  );

  return {
    factorCount: k,
    runCount: expectedRuns,
    grandMean: round(grandMean, 4),
    totalSS: round(totalSS, 4),
    effects,
    mainEffectMeans,
    optimalSetting: {
      goal,
      predictedResponse: round(bestRun.response, 4),
      settings: factors.map((f) => {
        const lvl = bestRun.levels[f.code] ?? 1;
        return {
          code: f.code,
          name: f.name,
          level: lvl,
          label: lvl === 1 ? f.high : f.low,
        };
      }),
    },
  };
}
