import { CONTROL_CHART_CONSTANTS, NELSON_RULES_EN, NELSON_RULES_ZH } from './constants';

export type SPCChartType = 'I-MR' | 'XBar-R' | 'XBar-S';

export interface SPCViolation {
  point: number; // 1-based index
  rule: number | string;
  descZh: string;
  descEn: string;
  value: number;
}

export interface ControlSeriesResult {
  title: string;
  data: (number | null)[];
  cl: number;
  ucl: number;
  lcl: number;
  violations: SPCViolation[];
}

export interface SPCResult {
  chartType: SPCChartType;
  numPoints: number;
  subgroupSize: number;
  primaryChart: ControlSeriesResult;
  secondaryChart: ControlSeriesResult;
  summary: {
    centerLine: number;
    spreadMean: number;
    sigmaHat: number;
    totalViolations: number;
    inControl: boolean;
  };
}

function round6(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

function windowCounts(flags: boolean[], window: number): number[] {
  const n = flags.length;
  if (n < window) return [];
  const prefix = new Array<number>(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = prefix[i] + (flags[i] ? 1 : 0);
  }
  const out = new Array<number>(n - window + 1);
  for (let i = 0; i <= n - window; i++) {
    out[i] = prefix[i + window] - prefix[i];
  }
  return out;
}

function mkViolation(point: number, rule: number, value: number): SPCViolation {
  return {
    point,
    rule,
    descZh: NELSON_RULES_ZH[rule] ?? `规则 ${rule}`,
    descEn: NELSON_RULES_EN[rule] ?? `Rule ${rule}`,
    value: round6(value),
  };
}

/**
 * All 8 Nelson rules ported directly from analysis/spc/_rules.py
 */
export function checkAllNelsonRules(values: number[], mean: number, sigma: number): SPCViolation[] {
  const violations: SPCViolation[] = [];
  if (values.length === 0 || !Number.isFinite(sigma) || sigma <= 0) {
    return violations;
  }

  // Rule 1: One point beyond 3 sigma
  for (let i = 0; i < values.length; i++) {
    if (Math.abs(values[i] - mean) > 3 * sigma) {
      violations.push(mkViolation(i + 1, 1, values[i]));
    }
  }

  // Rule 2: 9 consecutive points on same side of center line
  const above = windowCounts(values.map((v) => v > mean), 9);
  const below = windowCounts(values.map((v) => v < mean), 9);
  for (let i = 0; i < above.length; i++) {
    if (above[i] === 9 || below[i] === 9) {
      violations.push(mkViolation(i + 9, 2, values[i + 8]));
    }
  }

  // Rule 3: 6 consecutive points steadily increasing or decreasing
  if (values.length >= 6) {
    const diffs = values.slice(1).map((v, i) => v - values[i]);
    const rising = windowCounts(diffs.map((d) => d > 0), 5);
    const falling = windowCounts(diffs.map((d) => d < 0), 5);
    for (let i = 0; i < rising.length; i++) {
      if (rising[i] === 5 || falling[i] === 5) {
        violations.push(mkViolation(i + 6, 3, values[i + 5]));
      }
    }
  }

  // Rule 4: 14 consecutive points alternating up and down
  if (values.length >= 14) {
    const diffs = values.slice(1).map((v, i) => v - values[i]);
    const signProd = diffs.slice(1).map((d, i) => diffs[i] * d < 0);
    const alt = windowCounts(signProd, 12);
    for (let i = 0; i < alt.length; i++) {
      if (alt[i] === 12) {
        violations.push(mkViolation(i + 14, 4, values[i + 13]));
      }
    }
  }

  // Rule 5: 2 of 3 consecutive points beyond 2 sigma (same side)
  const above2 = windowCounts(values.map((v) => v - mean > 2 * sigma), 3);
  const below2 = windowCounts(values.map((v) => mean - v > 2 * sigma), 3);
  for (let i = 0; i < above2.length; i++) {
    if (above2[i] >= 2 || below2[i] >= 2) {
      violations.push(mkViolation(i + 3, 5, values[i + 2]));
    }
  }

  // Rule 6: 4 of 5 consecutive points beyond 1 sigma (same side)
  const beyond1 = windowCounts(values.map((v) => Math.abs(v - mean) > sigma), 5);
  const aboveMean = windowCounts(values.map((v) => v > mean), 5);
  for (let i = 0; i < beyond1.length; i++) {
    if (beyond1[i] >= 4 && (aboveMean[i] >= 4 || aboveMean[i] <= 1)) {
      violations.push(mkViolation(i + 5, 6, values[i + 4]));
    }
  }

  // Rule 7: 15 consecutive points within ±1 sigma
  const within1 = windowCounts(values.map((v) => Math.abs(v - mean) <= sigma), 15);
  for (let i = 0; i < within1.length; i++) {
    if (within1[i] === 15) {
      violations.push(mkViolation(i + 15, 7, values[i + 14]));
    }
  }

  // Rule 8: 8 consecutive points outside ±1 sigma (either side), non-overlapping
  const outside1 = windowCounts(values.map((v) => Math.abs(v - mean) > sigma), 8);
  let nextAllowed = 0;
  for (let i = 0; i < outside1.length; i++) {
    if (outside1[i] === 8 && i >= nextAllowed) {
      violations.push(mkViolation(i + 8, 8, values[i + 7]));
      nextAllowed = i + 8;
    }
  }

  return violations.sort((a, b) => a.point - b.point || Number(a.rule) - Number(b.rule));
}

export function analyzeSPC(
  rawValues: number[],
  chartType: SPCChartType,
  subgroupSize: number = 5,
): SPCResult {
  const values = rawValues.filter((v) => Number.isFinite(v));

  if (chartType === 'I-MR') {
    if (values.length < 2) {
      throw new Error(`数据量不足: 需要至少 2 点, 当前 ${values.length}`);
    }
    const mr: (number | null)[] = [null];
    const mrValid: number[] = [];
    for (let i = 1; i < values.length; i++) {
      const diff = Math.abs(values[i] - values[i - 1]);
      mr.push(round6(diff));
      mrValid.push(diff);
    }

    const xBar = values.reduce((a, b) => a + b, 0) / values.length;
    const mrBar = mrValid.reduce((a, b) => a + b, 0) / mrValid.length;
    const d2 = 1.128;
    const sigmaHat = mrBar / d2;

    const iUcl = xBar + 3 * sigmaHat;
    const iLcl = xBar - 3 * sigmaHat;
    const mrUcl = 3.267 * mrBar;

    const iViolations = checkAllNelsonRules(values, xBar, sigmaHat);
    const mrViolations: SPCViolation[] = [];
    mrValid.forEach((v, idx) => {
      if (v > mrUcl) {
        mrViolations.push({
          point: idx + 2,
          rule: 'MR > UCL',
          descZh: '移动极差超出上控制限',
          descEn: 'Moving range above UCL',
          value: round6(v),
        });
      }
    });

    return {
      chartType: 'I-MR',
      numPoints: values.length,
      subgroupSize: 1,
      primaryChart: {
        title: 'Individual (I)',
        data: values.map(round6),
        cl: round6(xBar),
        ucl: round6(iUcl),
        lcl: round6(iLcl),
        violations: iViolations,
      },
      secondaryChart: {
        title: 'Moving Range (MR)',
        data: mr,
        cl: round6(mrBar),
        ucl: round6(mrUcl),
        lcl: 0,
        violations: mrViolations,
      },
      summary: {
        centerLine: round6(xBar),
        spreadMean: round6(mrBar),
        sigmaHat: round6(sigmaHat),
        totalViolations: iViolations.length + mrViolations.length,
        inControl: iViolations.length + mrViolations.length === 0,
      },
    };
  }

  // XBar-R or XBar-S
  const size = Math.max(2, Math.min(25, Math.floor(subgroupSize)));
  const constants = CONTROL_CHART_CONSTANTS[size];
  if (values.length < size * 2) {
    throw new Error(`数据量不足: 子组大小 ${size} 需要至少 ${size * 2} 点, 当前 ${values.length}`);
  }

  const numSubgroups = Math.floor(values.length / size);
  const xbars: number[] = [];
  const spreads: number[] = [];

  for (let g = 0; g < numSubgroups; g++) {
    const slice = values.slice(g * size, (g + 1) * size);
    const mean = slice.reduce((a, b) => a + b, 0) / size;
    xbars.push(mean);
    if (chartType === 'XBar-R') {
      spreads.push(Math.max(...slice) - Math.min(...slice));
    } else {
      const variance = slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (size - 1);
      spreads.push(Math.sqrt(variance));
    }
  }

  const xbarBar = xbars.reduce((a, b) => a + b, 0) / numSubgroups;
  const spreadBar = spreads.reduce((a, b) => a + b, 0) / numSubgroups;

  const isRange = chartType === 'XBar-R';
  const xbarUcl = xbarBar + (isRange ? constants.A2 : constants.A3) * spreadBar;
  const xbarLcl = xbarBar - (isRange ? constants.A2 : constants.A3) * spreadBar;
  const spreadUcl = (isRange ? constants.D4 : constants.B4) * spreadBar;
  const spreadLcl = (isRange ? constants.D3 : constants.B3) * spreadBar;
  const sigmaHat = isRange ? spreadBar / constants.d2 : spreadBar / constants.c4;

  const xbarViolations = checkAllNelsonRules(xbars, xbarBar, sigmaHat / Math.sqrt(size));
  const spreadViolations: SPCViolation[] = [];
  spreads.forEach((v, idx) => {
    if (v > spreadUcl) {
      spreadViolations.push({
        point: idx + 1,
        rule: isRange ? 'R > UCL' : 'S > UCL',
        descZh: isRange ? '子组极差超出上控制限' : '子组标准差超出上控制限',
        descEn: isRange ? 'Subgroup range above UCL' : 'Subgroup std dev above UCL',
        value: round6(v),
      });
    }
    if (spreadLcl > 0 && v < spreadLcl) {
      spreadViolations.push({
        point: idx + 1,
        rule: isRange ? 'R < LCL' : 'S < LCL',
        descZh: isRange ? '子组极差低于下控制限' : '子组标准差低于下控制限',
        descEn: isRange ? 'Subgroup range below LCL' : 'Subgroup std dev below LCL',
        value: round6(v),
      });
    }
  });

  return {
    chartType,
    numPoints: numSubgroups,
    subgroupSize: size,
    primaryChart: {
      title: 'Subgroup Mean (X̄)',
      data: xbars.map(round6),
      cl: round6(xbarBar),
      ucl: round6(xbarUcl),
      lcl: round6(xbarLcl),
      violations: xbarViolations,
    },
    secondaryChart: {
      title: isRange ? 'Subgroup Range (R)' : 'Subgroup Std Dev (S)',
      data: spreads.map(round6),
      cl: round6(spreadBar),
      ucl: round6(spreadUcl),
      lcl: round6(spreadLcl),
      violations: spreadViolations,
    },
    summary: {
      centerLine: round6(xbarBar),
      spreadMean: round6(spreadBar),
      sigmaHat: round6(sigmaHat),
      totalViolations: xbarViolations.length + spreadViolations.length,
      inControl: xbarViolations.length + spreadViolations.length === 0,
    },
  };
}
