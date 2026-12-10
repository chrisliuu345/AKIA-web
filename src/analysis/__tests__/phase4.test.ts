import { describe, expect, it } from 'vitest';
import {
  analyzeAQLPlan,
  analyzePareto,
  analyzeSMED,
  analyzeTimeStudy,
  binomialCdf,
  createSampleParetoItems,
  createSampleSMEDSteps,
  createSampleTimeStudyElements,
} from '../qualityEngineering';
import {
  runAqlContract,
  runParetoContract,
  runSmedContract,
  runTimeStudyContract,
  type BridgeConfig,
} from '../../api/akiaClient';

const STANDALONE_CFG: BridgeConfig = {
  mode: 'standalone',
  baseUrl: 'http://127.0.0.1:8000',
  timeoutMs: 3000,
  autoFallback: true,
};

describe('Phase 4 ISO 2859-1 / GB/T 2828.1 AQL Acceptance Sampling', () => {
  it('matches ISO 2859-1 Table 1 & Table 2-A/2-B/2-C known standard plans', () => {
    // Lot 1000, Level II -> Code J, Normal AQL 1.0 => n=80, Ac=2, Re=3
    const normal = analyzeAQLPlan(1000, 'II', 1.0, 'normal');
    expect(normal.initialCodeLetter).toBe('J');
    expect(normal.effectiveCodeLetter).toBe('J');
    expect(normal.redirected).toBe(false);
    expect(normal.sampleSize).toBe(80);
    expect(normal.ac).toBe(2);
    expect(normal.re).toBe(3);
    expect(normal.paAtAqlPct).toBeGreaterThan(94);
    expect(normal.ltpdPct).toBeGreaterThan(normal.aql);

    // Arrow redirection test: Lot 200, Level II -> Code G, Normal AQL 1.0 => arrow down to Code H (n=50, Ac=1, Re=2)
    const redirectedDown = analyzeAQLPlan(200, 'II', 1.0, 'normal');
    expect(redirectedDown.initialCodeLetter).toBe('G');
    expect(redirectedDown.effectiveCodeLetter).toBe('H');
    expect(redirectedDown.redirected).toBe(true);
    expect(redirectedDown.sampleSize).toBe(50);
    expect(redirectedDown.ac).toBe(1);
    expect(redirectedDown.re).toBe(2);

    // Tightened inspection at Lot 1000, Level II, AQL 1.0 => Code J, n=80, Ac=1, Re=2
    const tightened = analyzeAQLPlan(1000, 'II', 1.0, 'tightened');
    expect(tightened.sampleSize).toBe(80);
    expect(tightened.ac).toBe(1);
    expect(tightened.re).toBe(2);

    // Reduced inspection at Lot 5000, Level II -> Code L, AQL 1.0 => n=80, Ac=2, Re=3
    const reduced = analyzeAQLPlan(5000, 'II', 1.0, 'reduced');
    expect(reduced.sampleSize).toBe(80);
    expect(reduced.ac).toBe(2);
    expect(reduced.re).toBe(3);

    // Small lot capped to 100% inspection when sample size exceeds lot size
    const smallLot = analyzeAQLPlan(10, 'II', 0.1, 'normal');
    expect(smallLot.fullInspection).toBe(true);
    expect(smallLot.sampleSize).toBe(10);
    expect(smallLot.ac).toBe(0);
  });

  it('evaluates exact Binomial CDF for OC curve acceptance probabilities', () => {
    // Binomial(n=10, p=0.1), P(X=0) = 0.9^10 = 0.3486784401
    expect(binomialCdf(10, 0.1, 0)).toBeCloseTo(Math.pow(0.9, 10), 8);
    // P(X <= 1) = 0.9^10 + 10 * 0.1 * 0.9^9 = 0.7360989291
    expect(binomialCdf(10, 0.1, 1)).toBeCloseTo(
      Math.pow(0.9, 10) + 10 * 0.1 * Math.pow(0.9, 9),
      8,
    );
  });
});

describe('Phase 4 Pareto 80/20 Defect Analysis', () => {
  it('sorts descending, sums to 100%, and isolates Vital Few Class A items', () => {
    const res = analyzePareto(createSampleParetoItems());
    expect(res.totalCount).toBe(104);
    expect(res.rows[0].count).toBeGreaterThanOrEqual(res.rows[1].count);
    expect(res.rows[res.rows.length - 1].cumulativePct).toBeCloseTo(100, 1);
    expect(res.vitalFewCount).toBeGreaterThanOrEqual(2);
    expect(res.vitalFewSharePct).toBeGreaterThanOrEqual(80);
    expect(res.totalCost).toBeGreaterThan(0);
  });
});

describe('Phase 4 IE Extended Toolkit (Time Study & SMED)', () => {
  it('computes exact Normal Time, Standard Time, UPPH, and headcount', () => {
    const res = analyzeTimeStudy(
      [
        { id: '1', name: 'Op1', observedSec: [10, 10, 10], ratingPct: 120, frequency: 1 }, // NT = 12s
        { id: '2', name: 'Op2', observedSec: [20, 20], ratingPct: 100, frequency: 0.5 }, // NT = 10s
      ],
      15, // allowance 15% => ST = 22 * 1.15 = 25.3s
      8,
      2000,
    );
    expect(res.totalNormalTimeSec).toBeCloseTo(22, 2);
    expect(res.totalStandardTimeSec).toBeCloseTo(25.3, 2);
    expect(res.upph).toBeCloseTo(3600 / 25.3, 1);
    expect(res.requiredOperatorsForTarget).toBe(2);

    const sampleRes = analyzeTimeStudy(createSampleTimeStudyElements(), 15, 8, 1600);
    expect(sampleRes.totalStandardTimeSec).toBeGreaterThan(sampleRes.totalNormalTimeSec);
    expect(sampleRes.upph).toBeGreaterThan(0);
  });

  it('computes exact SMED downtime savings, conversion count, and annual hours recovered', () => {
    const res = analyzeSMED(createSampleSMEDSteps(), 20);
    // Before internal: 12 + 9 + 11 + 14 + 10 = 56 min; After internal: 4 + 5 + 4 = 13 min
    expect(res.beforeInternalMin).toBe(56);
    expect(res.afterInternalMin).toBe(13);
    expect(res.downtimeSavedMin).toBe(43);
    expect(res.convertedCount).toBe(2);
    expect(res.downtimeReductionPct).toBeCloseTo((43 / 56) * 100, 1);
    expect(res.annualHoursRecovered).toBeCloseTo((43 * 20 * 12) / 60, 1);
  });
});

describe('Phase 4 Unified /api/v1/* Standalone Contract Envelopes', () => {
  it('wraps all 4 Phase 4 endpoints in canonical schema_version 1.0 responses', async () => {
    const [aql, pareto, ts, smed] = await Promise.all([
      runAqlContract({ lotSize: 1000, inspectionLevel: 'II', aql: 1.0, severity: 'normal' }, STANDALONE_CFG),
      runParetoContract({ items: createSampleParetoItems() }, STANDALONE_CFG),
      runTimeStudyContract(
        {
          elements: createSampleTimeStudyElements(),
          allowancePct: 15,
          shiftHours: 8,
          targetDailyOutput: 1200,
        },
        STANDALONE_CFG,
      ),
      runSmedContract({ steps: createSampleSMEDSteps(), changeoversPerMonth: 24 }, STANDALONE_CFG),
    ]);

    for (const resp of [aql, pareto, ts, smed]) {
      expect(resp.meta.schemaVersion).toBe('1.0');
      expect(resp.meta.source).toBe('standalone');
      expect(resp.meta.endpoint.startsWith('POST /api/v1/')).toBe(true);
    }
  });
});
