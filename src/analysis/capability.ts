import { CONTROL_CHART_CONSTANTS, getCapabilityGrade } from './constants';

export interface CapabilityResult {
  sampleSize: number;
  mean: number;
  stdOverall: number;
  stdWithin: number;
  min: number;
  max: number;
  subgroupSize: number;
  usl: number | null;
  lsl: number | null;
  target: number | null;
  cp: number | null;
  cpk: number | null;
  cpu: number | null;
  cpl: number | null;
  pp: number | null;
  ppk: number | null;
  cpm: number | null;
  ppmUsl: number;
  ppmLsl: number;
  ppmTotal: number;
  expectedYieldWithin: number;
  expectedYieldOverall: number;
  sigmaLevel: number | null;
  grade: string;
  gradeLabelZh: string;
  gradeLabelEn: string;
  normality: {
    skewness: number;
    kurtosis: number;
    jbStat: number;
    pValue: number;
    isNormal: boolean;
  };
  histogram: {
    x0: number;
    x1: number;
    mid: number;
    count: number;
    density: number;
  }[];
  error?: string;
}

/** Standard normal CDF using Abramowitz & Stegun 7.1.26 approximation */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-x * x);
  return 0.5 * (1 + sign * erf);
}

export function normalPdf(x: number, mean: number, std: number): number {
  if (std <= 0) return 0;
  const z = (x - mean) / std;
  return Math.exp(-0.5 * z * z) / (std * Math.sqrt(2 * Math.PI));
}

function estimateWithinSigma(data: number[], subgroupSize: number): number {
  const n = data.length;
  if (subgroupSize <= 1) {
    // Moving range average / d2(2)
    let mrSum = 0;
    for (let i = 1; i < n; i++) mrSum += Math.abs(data[i] - data[i - 1]);
    return (mrSum / (n - 1)) / 1.128;
  }
  if (n < subgroupSize * 2) {
    const mean = data.reduce((a, b) => a + b, 0) / n;
    return Math.sqrt(data.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1));
  }
  const numSubgroups = Math.floor(n / subgroupSize);
  let rSum = 0;
  for (let g = 0; g < numSubgroups; g++) {
    const slice = data.slice(g * subgroupSize, (g + 1) * subgroupSize);
    rSum += Math.max(...slice) - Math.min(...slice);
  }
  const rBar = rSum / numSubgroups;
  const c = CONTROL_CHART_CONSTANTS[subgroupSize];
  if (c && subgroupSize <= 25) {
    return rBar / c.d2;
  }
  const mean = data.reduce((a, b) => a + b, 0) / n;
  return Math.sqrt(data.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1));
}

function round(v: number, digits: number): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

export interface InferredSpecLimits {
  usl: number;
  lsl: number;
  target: number;
}

/**
 * Infers sensible reference specification limits for capability analysis.
 * Preserves the built-in precision bushing defaults (9.6 / 10.0 / 10.4) when
 * analyzing the sample dataset, and falls back to mean ± 3.5σ otherwise.
 */
export function inferDefaultSpecLimits(
  rawValues: number[],
  preferSampleDefaults = false,
): InferredSpecLimits {
  const data = rawValues.filter((v) => Number.isFinite(v));
  if (data.length === 0) {
    return { usl: 10.4, lsl: 9.6, target: 10.0 };
  }
  const n = data.length;
  const mean = data.reduce((a, b) => a + b, 0) / n;
  const std =
    n >= 2
      ? Math.sqrt(data.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1))
      : 0;

  if (preferSampleDefaults && mean >= 9.6 && mean <= 10.4 && std < 0.5) {
    return { usl: 10.4, lsl: 9.6, target: 10.0 };
  }

  const halfSpread = std > 0 ? 3.5 * std : Math.max(1, Math.abs(mean) * 0.05);
  const digits =
    halfSpread < 0.01 ? 5 : halfSpread < 0.1 ? 4 : halfSpread < 1 ? 3 : halfSpread < 10 ? 2 : 1;
  const target = round(mean, digits);
  let usl = round(mean + halfSpread, digits);
  let lsl = round(mean - halfSpread, digits);
  if (usl <= lsl) {
    const eps = 10 ** -digits;
    usl = round(mean + eps, digits);
    lsl = round(mean - eps, digits);
  }
  return { usl, lsl, target };
}

export function analyzeNormalCapability(
  rawValues: number[],
  usl: number | null,
  lsl: number | null,
  target: number | null = null,
  subgroupSize: number = 5,
): CapabilityResult {
  const data = rawValues.filter((v) => Number.isFinite(v));
  const n = data.length;
  if (n < 2) {
    throw new Error(`数据量不足: 需要至少 2 个数值，当前 ${n}`);
  }
  if (usl !== null && lsl !== null && usl <= lsl) {
    throw new Error(`规格限无效: USL (${usl}) 必须大于 LSL (${lsl})`);
  }

  const mean = data.reduce((a, b) => a + b, 0) / n;
  const variance = data.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
  const stdOverall = Math.sqrt(variance);
  const stdWithin = estimateWithinSigma(data, subgroupSize);
  const minVal = Math.min(...data);
  const maxVal = Math.max(...data);

  // Jarque-Bera normality check (chi-square df=2 -> p = exp(-JB / 2))
  let skewness = 0;
  let excessKurtosis = 0;
  let jbStat = 0;
  let pValue = 1;
  if (stdOverall > 0) {
    const m2 = data.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
    const m3 = data.reduce((acc, v) => acc + (v - mean) ** 3, 0) / n;
    const m4 = data.reduce((acc, v) => acc + (v - mean) ** 4, 0) / n;
    skewness = m3 / Math.pow(m2, 1.5);
    excessKurtosis = m4 / (m2 * m2) - 3;
    jbStat = (n / 6) * (skewness ** 2 + (excessKurtosis ** 2) / 4);
    pValue = Math.exp(-jbStat / 2);
  }

  let cp: number | null = null;
  let cpk: number | null = null;
  let cpu: number | null = null;
  let cpl: number | null = null;
  let pp: number | null = null;
  let ppk: number | null = null;
  let cpm: number | null = null;
  let ppmUsl = 0;
  let ppmLsl = 0;
  let expectedYieldWithin = 100;

  if (usl !== null && stdWithin > 0) {
    cpu = (usl - mean) / (3 * stdWithin);
  }
  if (lsl !== null && stdWithin > 0) {
    cpl = (mean - lsl) / (3 * stdWithin);
  }

  if (usl !== null && lsl !== null) {
    if (stdWithin > 0) {
      cp = (usl - lsl) / (6 * stdWithin);
      cpk = Math.min(cpu!, cpl!);
      expectedYieldWithin =
        (normalCdf((usl - mean) / stdWithin) - normalCdf((lsl - mean) / stdWithin)) * 100;
    }
    if (stdOverall > 0) {
      pp = (usl - lsl) / (6 * stdOverall);
      ppk = Math.min((usl - mean) / (3 * stdOverall), (mean - lsl) / (3 * stdOverall));
      ppmUsl = (1 - normalCdf((usl - mean) / stdOverall)) * 1e6;
      ppmLsl = normalCdf((lsl - mean) / stdOverall) * 1e6;
    }
    if (target !== null) {
      const sigmaT = Math.sqrt(data.reduce((acc, v) => acc + (v - target) ** 2, 0) / (n - 1));
      if (sigmaT > 0) {
        cpm = (usl - lsl) / (6 * sigmaT);
      }
    }
  } else if (usl !== null) {
    cpk = cpu;
    if (stdOverall > 0) {
      ppk = (usl - mean) / (3 * stdOverall);
      ppmUsl = (1 - normalCdf((usl - mean) / stdOverall)) * 1e6;
    }
    if (stdWithin > 0) {
      expectedYieldWithin = normalCdf((usl - mean) / stdWithin) * 100;
    }
  } else if (lsl !== null) {
    cpk = cpl;
    if (stdOverall > 0) {
      ppk = (mean - lsl) / (3 * stdOverall);
      ppmLsl = normalCdf((lsl - mean) / stdOverall) * 1e6;
    }
    if (stdWithin > 0) {
      expectedYieldWithin = (1 - normalCdf((lsl - mean) / stdWithin)) * 100;
    }
  }

  const ppmTotal = ppmUsl + ppmLsl;
  const expectedYieldOverall = Math.max(0, (1 - ppmTotal / 1e6) * 100);
  const gradeInfo =
    cpk !== null
      ? getCapabilityGrade(cpk)
      : { grade: 'N/A', labelZh: '未设规格', labelEn: 'No Spec' };

  // Build histogram (Sturges / Freedman-Diaconis clamped 8..20 bins)
  const binCount = Math.max(8, Math.min(18, Math.ceil(Math.log2(n) + 1)));
  const span = maxVal - minVal || 1;
  const pad = span * 0.05;
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const binWidth = (hi - lo) / binCount;
  const counts = new Array<number>(binCount).fill(0);
  for (const v of data) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - lo) / binWidth)));
    counts[idx]++;
  }
  const histogram = counts.map((count, i) => {
    const x0 = lo + i * binWidth;
    const x1 = x0 + binWidth;
    return {
      x0,
      x1,
      mid: (x0 + x1) / 2,
      count,
      density: count / (n * binWidth),
    };
  });

  return {
    sampleSize: n,
    mean: round(mean, 6),
    stdOverall: round(stdOverall, 6),
    stdWithin: round(stdWithin, 6),
    min: round(minVal, 6),
    max: round(maxVal, 6),
    subgroupSize,
    usl,
    lsl,
    target,
    cp: cp !== null ? round(cp, 4) : null,
    cpk: cpk !== null ? round(cpk, 4) : null,
    cpu: cpu !== null ? round(cpu, 4) : null,
    cpl: cpl !== null ? round(cpl, 4) : null,
    pp: pp !== null ? round(pp, 4) : null,
    ppk: ppk !== null ? round(ppk, 4) : null,
    cpm: cpm !== null ? round(cpm, 4) : null,
    ppmUsl: round(ppmUsl, 2),
    ppmLsl: round(ppmLsl, 2),
    ppmTotal: round(ppmTotal, 2),
    expectedYieldWithin: round(expectedYieldWithin, 2),
    expectedYieldOverall: round(expectedYieldOverall, 2),
    sigmaLevel: cpk !== null ? round(Math.min(Math.max(cpk * 3, 0), 6), 2) : null,
    grade: gradeInfo.grade,
    gradeLabelZh: gradeInfo.labelZh,
    gradeLabelEn: gradeInfo.labelEn,
    normality: {
      skewness: round(skewness, 4),
      kurtosis: round(excessKurtosis, 4),
      jbStat: round(jbStat, 4),
      pValue: round(pValue, 4),
      isNormal: pValue > 0.05,
    },
    histogram,
  };
}
