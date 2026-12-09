import { describe, expect, it } from 'vitest';
import {
  analyzeAttributeAgreement,
  analyzeFullFactorialDOE,
  analyzeGageRR,
  analyzeRegression,
  analyzeWeibull,
  createSampleAttributeData,
  createSampleDOEDesign,
  createSampleGageRRData,
  createSampleRegressionData,
  createSampleWeibullFailures,
  fDistUpperP,
  gammaFn,
  runOneSampleTTest,
  runOneWayAnova,
  runTwoSampleTTest,
  studentTCritical,
  studentTTwoTailedP,
} from '../advancedStats';
import {
  runAttributeMsaContract,
  runDoeContract,
  runGageRRContract,
  runHypothesisContract,
  runRegressionContract,
  runWeibullContract,
  type BridgeConfig,
} from '../../api/akiaClient';

const STANDALONE_CFG: BridgeConfig = {
  mode: 'standalone',
  baseUrl: 'http://127.0.0.1:8000',
  timeoutMs: 3000,
  autoFallback: true,
};

describe('Phase 3 Special Distributions (NIST / SciPy Reference Parity)', () => {
  it('evaluates Gamma, Student-t, and F distribution functions accurately', () => {
    expect(gammaFn(5)).toBeCloseTo(24, 9);
    expect(gammaFn(0.5)).toBeCloseTo(Math.sqrt(Math.PI), 9);
    // Exact two-tailed critical t_{0.975, df=10} = 2.22813885
    expect(studentTTwoTailedP(2.22813885, 10)).toBeCloseTo(0.05, 4);
    expect(studentTCritical(0.05, 10)).toBeCloseTo(2.2281, 3);
    // Exact upper-tail F_{0.95}(2, 12) = 3.8852938
    expect(fDistUpperP(3.8852938, 2, 12)).toBeCloseTo(0.05, 4);
  });
});

describe('Phase 3 MSA (Gage R&R ANOVA & Attribute Cohen Kappa)', () => {
  it('computes balanced two-way ANOVA Gage R&R matching AIAG 4th Ed structure', () => {
    const res = analyzeGageRR(createSampleGageRRData(), 2.5);
    expect(res.parts).toBe(10);
    expect(res.operators).toBe(3);
    expect(res.trials).toBe(2);
    expect(res.totalObs).toBe(60);

    // Degrees of freedom: Part=9, Op=2, P*O=18, Repeat=30, Total=59
    expect(res.anova.map((r) => r.df)).toEqual([9, 2, 18, 30, 59]);
    expect(res.pctContribution.gageRR + res.pctContribution.partToPart).toBeCloseTo(100, 0);
    expect(res.pctContribution.repeatability + res.pctContribution.reproducibility).toBeCloseTo(
      res.pctContribution.gageRR,
      1,
    );
    expect(res.pctStudyVar.gageRR).toBeLessThan(10);
    expect(res.ndc).toBeGreaterThanOrEqual(5);
    expect(res.pctTolerance).not.toBeNull();
    expect(res.pctTolerance!).toBeGreaterThan(0);
    expect(res.verdict).toBe('acceptable');
  });

  it('computes Attribute Agreement repeatability, accuracy, and Cohen Kappa', () => {
    const sample = createSampleAttributeData();
    const res = analyzeAttributeAgreement(sample);
    expect(res.sampleCount).toBe(15);
    expect(res.withinAppraiserA).toBeCloseTo(93.3, 1);
    expect(res.withinAppraiserB).toBe(100);
    expect(res.kappaVsStd).toBeGreaterThan(0.75);
    expect(res.verdict).toBe('acceptable');

    // Perfect agreement yields kappa = 1.0 and 100% across all metrics
    const perfect = sample.map((r) => ({
      ...r,
      a1: r.standard,
      a2: r.standard,
      b1: r.standard,
      b2: r.standard,
    }));
    const perfectRes = analyzeAttributeAgreement(perfect);
    expect(perfectRes.kappaVsStd).toBe(1);
    expect(perfectRes.allVsStandard).toBe(100);
  });
});

describe('Phase 3 Hypothesis Testing (One-Sample t, Welch Two-Sample t, One-Way ANOVA)', () => {
  it('matches known values for One-Sample t-Test', () => {
    // [10, 12, 14, 16, 18] => mean=14, s=sqrt(10), se=sqrt(2), t=4/sqrt(2)=2.8284, df=4
    const res = runOneSampleTTest([10, 12, 14, 16, 18], 10, 0.05);
    expect(res.statisticName).toBe('t');
    expect(res.df1).toBe(4);
    expect(res.statistic).toBeCloseTo(2.8284, 3);
    expect(res.pValue).toBeCloseTo(0.04742, 4);
    expect(res.rejectH0).toBe(true);
  });

  it('matches known values for Welch Two-Sample t-Test', () => {
    const res = runTwoSampleTTest([10, 11, 12, 13], [20, 21, 22, 23], 0.05);
    expect(res.statisticName).toBe('t');
    expect(res.df1).toBeCloseTo(6, 2);
    expect(res.statistic).toBeCloseTo(-10.9545, 3);
    expect(res.pValue).toBeLessThan(0.001);
    expect(res.rejectH0).toBe(true);
  });

  it('matches exact hand-calculated sums of squares and F-stat for One-Way ANOVA', () => {
    const res = runOneWayAnova([
      { name: 'A', values: [1, 2, 3] },
      { name: 'B', values: [10, 11, 12] },
      { name: 'C', values: [20, 21, 22] },
    ]);
    expect(res.statisticName).toBe('F');
    expect(res.df1).toBe(2);
    expect(res.df2).toBe(6);
    // Group means: 2, 11, 21 => grandMean = 34/3; ssBetween = 542, ssWithin = 6, F = 271
    expect(res.anovaTable?.ssBetween).toBeCloseTo(542, 4);
    expect(res.anovaTable?.ssWithin).toBeCloseTo(6, 4);
    expect(res.anovaTable?.msBetween).toBeCloseTo(271, 4);
    expect(res.anovaTable?.msWithin).toBeCloseTo(1, 4);
    expect(res.statistic).toBeCloseTo(271, 3);
    expect(res.pValue).toBeLessThan(0.0001);
    expect(res.effectSize).toBeCloseTo(542 / 548, 4);
    expect(res.rejectH0).toBe(true);
  });
});

describe('Phase 3 Regression Analysis (Linear & Quadratic OLS)', () => {
  it('recovers exact linear and quadratic coefficients with zero residual error', () => {
    const lin = analyzeRegression([1, 2, 3, 4, 5], [3, 5, 7, 9, 11], 1);
    expect(lin.coefficients[0].estimate).toBeCloseTo(1, 4);
    expect(lin.coefficients[1].estimate).toBeCloseTo(2, 4);
    expect(lin.rSquared).toBeCloseTo(1, 5);
    expect(lin.rmse).toBeCloseTo(0, 5);

    // y = 1 + 2x + 3x^2
    const quad = analyzeRegression([0, 1, 2, 3, 4], [1, 6, 17, 34, 57], 2);
    expect(quad.coefficients[0].estimate).toBeCloseTo(1, 4);
    expect(quad.coefficients[1].estimate).toBeCloseTo(2, 4);
    expect(quad.coefficients[2].estimate).toBeCloseTo(3, 4);
    expect(quad.rSquared).toBeCloseTo(1, 5);
    expect(quad.rmse).toBeCloseTo(0, 5);

    // Quadratic fits curved tool-wear sample better than linear
    const sample = createSampleRegressionData();
    const sLin = analyzeRegression(sample.x, sample.y, 1);
    const sQuad = analyzeRegression(sample.x, sample.y, 2);
    expect(sQuad.adjRSquared).toBeGreaterThan(sLin.adjRSquared);
  });
});

describe('Phase 3 Reliability Analysis (2-Parameter Weibull)', () => {
  it('recovers exact Weibull parameters on a Benard-rank synthetic failure set', () => {
    const trueBeta = 2.0;
    const trueEta = 1000.0;
    const n = 10;
    const syntheticTimes = Array.from({ length: n }, (_, idx) => {
      const f = (idx + 1 - 0.3) / (n + 0.4);
      return trueEta * Math.pow(-Math.log(1 - f), 1 / trueBeta);
    });

    const res = analyzeWeibull(syntheticTimes);
    expect(res.beta).toBeCloseTo(trueBeta, 3);
    expect(res.eta).toBeCloseTo(trueEta, 1);
    expect(res.rSquared).toBeCloseTo(1, 4);
    expect(res.failureMode).toBe('wearout');
    expect(res.mtbf).toBeCloseTo(trueEta * gammaFn(1 + 1 / trueBeta), 1);
  });

  it('orders B10 < B50 < eta < B90 on the bearing fatigue sample dataset', () => {
    const res = analyzeWeibull(createSampleWeibullFailures());
    expect(res.beta).toBeGreaterThan(1);
    expect(res.b10).toBeLessThan(res.b50);
    expect(res.b50).toBeLessThan(res.eta);
    expect(res.eta).toBeLessThan(res.b90);
    expect(res.rSquared).toBeGreaterThan(0.95);
  });
});

describe('Phase 3 DOE (2^k Full Factorial Orthogonal Design)', () => {
  it('computes exact main/interaction effects, SS, and optimal corner for 2^2 design', () => {
    // y = 10 + 4*A - 2*B + 1*A*B  => Effects: A=+8, B=-4, AB=+2
    const factors = [
      { code: 'A' as const, name: 'Temp', low: '180', high: '210' },
      { code: 'B' as const, name: 'Press', low: '40', high: '60' },
    ];
    const runs = [
      { runOrder: 1, levels: { A: -1 as const, B: -1 as const }, response: 9 },
      { runOrder: 2, levels: { A: 1 as const, B: -1 as const }, response: 15 },
      { runOrder: 3, levels: { A: -1 as const, B: 1 as const }, response: 3 },
      { runOrder: 4, levels: { A: 1 as const, B: 1 as const }, response: 13 },
    ];
    const maxRes = analyzeFullFactorialDOE(factors, runs, 'maximize');
    expect(maxRes.grandMean).toBe(10);
    expect(maxRes.totalSS).toBe(84);
    expect(maxRes.effects.find((e) => e.term === 'A')?.effect).toBe(8);
    expect(maxRes.effects.find((e) => e.term === 'B')?.effect).toBe(-4);
    expect(maxRes.effects.find((e) => e.term === 'A×B')?.effect).toBe(2);
    expect(maxRes.optimalSetting.predictedResponse).toBe(15);
    expect(maxRes.optimalSetting.settings.map((s) => s.level)).toEqual([1, -1]);

    const minRes = analyzeFullFactorialDOE(factors, runs, 'minimize');
    expect(minRes.optimalSetting.predictedResponse).toBe(3);
    expect(minRes.optimalSetting.settings.map((s) => s.level)).toEqual([-1, 1]);
  });

  it('partitions 100% of total SS across 7 orthogonal contrasts in 2^3 design', () => {
    const sample = createSampleDOEDesign(3);
    const res = analyzeFullFactorialDOE(sample.factors, sample.runs, 'maximize');
    expect(res.runCount).toBe(8);
    expect(res.effects).toHaveLength(7);
    const sumPct = res.effects.reduce((s, e) => s + e.pctContribution, 0);
    expect(sumPct).toBeCloseTo(100, 0);
  });
});

describe('Phase 3 Unified /api/v1/* Standalone Contract Envelopes', () => {
  it('wraps all 6 Phase 3 endpoints in canonical schema_version 1.0 responses', async () => {
    const regSample = createSampleRegressionData();
    const [grr, attr, hyp, reg, weib, doe] = await Promise.all([
      runGageRRContract({ observations: createSampleGageRRData(), tolerance: 2.5 }, STANDALONE_CFG),
      runAttributeMsaContract({ rows: createSampleAttributeData() }, STANDALONE_CFG),
      runHypothesisContract(
        {
          testType: 'one_sample_t',
          values: [10, 12, 14, 16, 18],
          mu0: 10,
          alpha: 0.05,
        },
        STANDALONE_CFG,
      ),
      runRegressionContract(
        {
          xs: regSample.x,
          ys: regSample.y,
          degree: 2,
          xLabel: 'Speed',
          yLabel: 'Wear',
        },
        STANDALONE_CFG,
      ),
      runWeibullContract({ failureTimes: createSampleWeibullFailures() }, STANDALONE_CFG),
      runDoeContract({ ...createSampleDOEDesign(2), goal: 'maximize' }, STANDALONE_CFG),
    ]);

    for (const resp of [grr, attr, hyp, reg, weib, doe]) {
      expect(resp.meta.schemaVersion).toBe('1.0');
      expect(resp.meta.source).toBe('standalone');
      expect(resp.meta.endpoint.startsWith('POST /api/v1/')).toBe(true);
    }
  });
});
