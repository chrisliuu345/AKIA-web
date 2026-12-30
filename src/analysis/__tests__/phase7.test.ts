import { describe, expect, it } from 'vitest';
import { DEFAULT_BRIDGE_CONFIG } from '../../api/akiaClient';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
  extractNumericSeries,
  type DataTable,
} from '../../lib/dataLoader';
import { buildPrintableReportHtml } from '../../lib/reportExporter';
import {
  buildWorkspaceSnapshot,
  parseWorkspaceSnapshot,
} from '../../lib/workspaceSnapshot';
import { analyzeNormalCapability } from '../capability';
import { createDefaultFmea, generateControlPlanRows } from '../fmea';
import { analyzeLineBalance, analyzeOEE } from '../ie';
import {
  analyzeLotClosure,
  createDefaultCharacteristics,
  DEFAULT_MSA_GATE_CONFIG,
  detectBatchColumn,
  evaluateMsaGate,
  timeStudyToLineProcesses,
  type LineBalanceBaseline,
  type LotAqlRecord,
  type MsaConclusionSnapshot,
  type QualityCharacteristic,
} from '../qualityClosure';
import {
  analyzeTimeStudy,
  createSampleEightD,
  createSampleTimeStudyElements,
} from '../qualityEngineering';
import { analyzeSPC } from '../spc';

describe('Phase 7 — Configurable MSA Release Gate', () => {
  it('evaluates pass, marginal, blocked (%SV / ndc), unverified, and bypassed states accurately', () => {
    const passMsa: MsaConclusionSnapshot = {
      pctStudyVar: 8.5,
      pctTolerance: 10.2,
      ndc: 12,
      verdict: 'acceptable',
      evaluatedAt: '10:00:00',
    };
    const marginalMsa: MsaConclusionSnapshot = {
      pctStudyVar: 22.4,
      pctTolerance: 24.0,
      ndc: 6,
      verdict: 'marginal',
      evaluatedAt: '10:00:00',
    };
    const badSvMsa: MsaConclusionSnapshot = {
      pctStudyVar: 34.5,
      pctTolerance: 40.0,
      ndc: 6,
      verdict: 'unacceptable',
      evaluatedAt: '10:00:00',
    };
    const badNdcMsa: MsaConclusionSnapshot = {
      pctStudyVar: 18.0,
      pctTolerance: 20.0,
      ndc: 3,
      verdict: 'marginal',
      evaluatedAt: '10:00:00',
    };

    expect(evaluateMsaGate(passMsa, DEFAULT_MSA_GATE_CONFIG)).toMatchObject({
      status: 'pass',
      releaseAllowed: true,
    });
    expect(evaluateMsaGate(marginalMsa, DEFAULT_MSA_GATE_CONFIG)).toMatchObject({
      status: 'marginal',
      releaseAllowed: true,
    });
    const blockedSv = evaluateMsaGate(badSvMsa, DEFAULT_MSA_GATE_CONFIG);
    expect(blockedSv.status).toBe('blocked');
    expect(blockedSv.releaseAllowed).toBe(false);
    expect(blockedSv.reasonEn).toContain('34.5%');

    const blockedNdc = evaluateMsaGate(badNdcMsa, DEFAULT_MSA_GATE_CONFIG);
    expect(blockedNdc.status).toBe('blocked');
    expect(blockedNdc.releaseAllowed).toBe(false);
    expect(blockedNdc.reasonEn).toContain('ndc=3');

    expect(evaluateMsaGate(null, DEFAULT_MSA_GATE_CONFIG)).toMatchObject({
      status: 'unverified',
      releaseAllowed: true,
    });
    expect(
      evaluateMsaGate(null, { ...DEFAULT_MSA_GATE_CONFIG, blockWhenUnmeasured: true }),
    ).toMatchObject({
      status: 'blocked',
      releaseAllowed: false,
    });
    expect(
      evaluateMsaGate(badSvMsa, { ...DEFAULT_MSA_GATE_CONFIG, enabled: false }),
    ).toMatchObject({
      releaseAllowed: true,
    });
  });
});

describe('Phase 7 — Batch / Shift Lot Closure Aggregation', () => {
  it('groups built-in 12-lot precision bushing dataset correctly', () => {
    const table = createSampleQualityDataset();
    expect(detectBatchColumn(table)).toBe('批次');

    const cp = generateControlPlanRows(createDefaultFmea('pfmea'), 100);
    const chars = createDefaultCharacteristics(cp, table);
    const summary = analyzeLotClosure({
      table,
      measurementColumn: '直径_mm',
      characteristic: chars[0],
      msaGateConfig: DEFAULT_MSA_GATE_CONFIG,
      spcResult: analyzeSPC(extractNumericSeries(table, '直径_mm'), 'I-MR', 5),
      eightD: createSampleEightD(),
    });

    expect(summary.totalLots).toBe(12);
    expect(summary.rows[0].lotId).toBe('LOT-01');
    expect(summary.rows[11].lotId).toBe('LOT-12');
    expect(summary.rows[0].sampleCount).toBe(5);
    expect(summary.releaseCount + summary.holdCount + summary.rejectCount).toBe(12);
  });

  it('applies reject/hold/release precedence and still computes Cpk when MSA gate blocks release', () => {
    const fixture: DataTable = {
      name: 'lot_matrix.csv',
      source: 'upload',
      sheetNames: ['Sheet1'],
      activeSheet: 'Sheet1',
      columns: ['Lot', 'Val'],
      numericColumns: ['Val'],
      loadedAt: '12:00:00',
      rows: [
        { Lot: 'L-CLEAN', Val: 10.0 },
        { Lot: 'L-CLEAN', Val: 10.01 },
        { Lot: 'L-CLEAN', Val: 9.99 },
        { Lot: 'L-OOS', Val: 10.0 },
        { Lot: 'L-OOS', Val: 10.8 }, // > USL 10.4
        { Lot: 'L-AQL', Val: 10.0 },
        { Lot: 'L-AQL', Val: 10.02 },
      ],
    };

    const charClean: QualityCharacteristic = {
      id: 'c1',
      name: 'OD',
      measurementColumn: 'Val',
      usl: 10.4,
      lsl: 9.6,
      target: 10.0,
      latestMsa: {
        pctStudyVar: 8.0,
        pctTolerance: 9.0,
        ndc: 12,
        verdict: 'acceptable',
        evaluatedAt: '12:00:00',
      },
    };
    const aqlRecords: LotAqlRecord[] = [
      {
        lotId: 'L-AQL',
        lotSize: 500,
        sampleSize: 50,
        aql: 1.0,
        severity: 'normal',
        ac: 1,
        re: 2,
        observedDefects: 3,
        accepted: false,
        recordedAt: '12:05:00',
      },
    ];

    const resNormal = analyzeLotClosure({
      table: fixture,
      measurementColumn: 'Val',
      characteristic: charClean,
      aqlRecords,
      eightD: [],
    });
    expect(resNormal.rows.find((r) => r.lotId === 'L-CLEAN')?.verdict).toBe('release');
    expect(resNormal.rows.find((r) => r.lotId === 'L-OOS')?.verdict).toBe('reject');
    expect(resNormal.rows.find((r) => r.lotId === 'L-AQL')?.verdict).toBe('reject');

    // Lower MSA threshold below 8% -> blocked gate holds L-CLEAN while keeping Cpk computed
    const resBlocked = analyzeLotClosure({
      table: fixture,
      measurementColumn: 'Val',
      characteristic: charClean,
      msaGateConfig: { ...DEFAULT_MSA_GATE_CONFIG, maxPctStudyVar: 5 },
      aqlRecords,
      eightD: [],
    });
    const cleanRow = resBlocked.rows.find((r) => r.lotId === 'L-CLEAN')!;
    expect(resBlocked.msaGate.releaseAllowed).toBe(false);
    expect(cleanRow.verdict).toBe('hold');
    expect(cleanRow.cpk).not.toBeNull();
    expect(cleanRow.cpk!).toBeGreaterThan(1.33);

    // Open 8D step holds clean lot even when MSA passes
    const resOpen8d = analyzeLotClosure({
      table: fixture,
      measurementColumn: 'Val',
      characteristic: charClean,
      eightD: createSampleEightD(),
    });
    expect(resOpen8d.rows.find((r) => r.lotId === 'L-CLEAN')?.verdict).toBe('hold');
  });
});

describe('Phase 7 — Time Study → Line Balance handoff chain', () => {
  it('converts standard times into precedence-chained ProcessSteps and recommended Takt', () => {
    const ts = analyzeTimeStudy(createSampleTimeStudyElements(), 15, 8, 960);
    const { processes, recommendedTaktSec } = timeStudyToLineProcesses(ts, 8, 960);

    expect(processes.length).toBe(ts.elements.length);
    expect(processes[0].processId).toBe('P1');
    expect(processes[0].predecessors).toEqual([]);
    expect(processes[1].predecessors).toEqual(['P1']);
    expect(processes[0].cycleTime).toBeCloseTo(ts.elements[0].standardTimeSec, 2);
    // 8h * 3600 / 960 = 30s
    expect(recommendedTaktSec).toBe(30);
  });
});

describe('Phase 7 — Snapshot v1.0 persistence & HTML report XSS safety', () => {
  it('round-trips characteristics, msa_gate_config, lot_aql_records, and line_balance_baseline', () => {
    const table = createSampleQualityDataset();
    const fmeaItems = createDefaultFmea('pfmea');
    const controlPlan = generateControlPlanRows(fmeaItems, 100);
    const characteristics = createDefaultCharacteristics(controlPlan, table);
    const msaGateConfig = {
      enabled: true,
      maxPctStudyVar: 25,
      minNdc: 6,
      blockWhenUnmeasured: true,
    };
    const lotAqlRecords: LotAqlRecord[] = [
      {
        lotId: 'LOT-01',
        lotSize: 1000,
        sampleSize: 80,
        aql: 1.0,
        severity: 'normal',
        ac: 2,
        re: 3,
        observedDefects: 1,
        accepted: true,
        recordedAt: '14:00:00',
      },
    ];
    const lineBalanceBaseline: LineBalanceBaseline = {
      capturedAt: '14:05:00',
      source: 'time_study',
      labelZh: '工时基线',
      labelEn: 'Time Study Baseline',
      takt: 30,
      stationCount: 4,
      balancedStationCount: 3,
      balanceRate: 0.78,
      bottleneckId: 'P2',
      bottleneckCt: 20.7,
      totalCt: 41.2,
      processCount: 4,
    };

    const snap = buildWorkspaceSnapshot({
      table,
      oeeResources: createSampleOEEResources(),
      lineProcesses: createSampleLineProcesses(),
      fmeaItems,
      controlPlan,
      characteristics,
      msaGateConfig,
      lotAqlRecords,
      lineBalanceBaseline,
      bridgeConfig: DEFAULT_BRIDGE_CONFIG,
    });

    const parsed = parseWorkspaceSnapshot(JSON.stringify(snap));
    expect(parsed.characteristics?.[0].gageId).toBe(characteristics[0].gageId);
    expect(parsed.msa_gate_config).toEqual(msaGateConfig);
    expect(parsed.lot_aql_records).toEqual(lotAqlRecords);
    expect(parsed.line_balance_baseline).toEqual(lineBalanceBaseline);
  });

  it('remains backward compatible with Phase 6 snapshots missing Phase 7 fields', () => {
    const legacy = {
      schema_version: '1.0',
      format: 'akia-web-snapshot',
      app_version: '4.8.0',
      exported_at: '2026-12-28T00:00:00.000Z',
      dataset: createSampleQualityDataset(),
      oee_resources: [],
      line_processes: [],
      fmea_items: [],
      control_plan: [],
    };
    const parsed = parseWorkspaceSnapshot(JSON.stringify(legacy));
    expect(parsed.characteristics).toBeUndefined();
    expect(parsed.msa_gate_config).toBeUndefined();
    expect(parsed.lot_aql_records).toBeUndefined();
    expect(parsed.line_balance_baseline).toBeUndefined();
  });

  it('renders MSA gate downgrade notice and escaped Section 10 Lot Closure table in HTML report', () => {
    const table = createSampleQualityDataset();
    table.rows[0]['批次'] = '<img src=x onerror=alert(9)>';
    const values = extractNumericSeries(table, '直径_mm');
    const fmeaItems = createDefaultFmea('pfmea');
    const controlPlan = generateControlPlanRows(fmeaItems, 100);
    const characteristics = createDefaultCharacteristics(controlPlan, table);
    characteristics[0].name = '<script>alert("ch")</script>';
    characteristics[0].gageId = '<b>G-01</b>';
    characteristics[0].latestMsa = {
      pctStudyVar: 42.0,
      pctTolerance: 50.0,
      ndc: 2,
      verdict: 'unacceptable',
      evaluatedAt: '15:00:00',
    };
    const lotClosureSummary = analyzeLotClosure({
      table,
      measurementColumn: '直径_mm',
      characteristic: characteristics[0],
      msaGateConfig: DEFAULT_MSA_GATE_CONFIG,
      eightD: [],
    });

    const html = buildPrintableReportHtml({
      lang: 'en',
      table,
      spcResult: analyzeSPC(values, 'I-MR', 5),
      capResult: analyzeNormalCapability(values, 10.4, 9.6, 10.0, 5),
      oeeResult: analyzeOEE(createSampleOEEResources(), 'group'),
      oeeResources: createSampleOEEResources(),
      lbResult: analyzeLineBalance(createSampleLineProcesses(), 32),
      lineProcesses: createSampleLineProcesses(),
      fmeaItems,
      controlPlan,
      characteristics,
      msaGateConfig: DEFAULT_MSA_GATE_CONFIG,
      lotClosureSummary,
    });

    expect(html).toContain('MSA Gate Blocked (Not Valid for Release):');
    expect(html).toContain('10. Quality Characteristics, MSA Gate &amp; Lot Closure');
    expect(html).not.toContain('<script>alert("ch")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;ch&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<b>G-01</b>');
    expect(html).toContain('&lt;b&gt;G-01&lt;/b&gt;');
    expect(html).not.toContain('<img src=x onerror=alert(9)>');
    expect(html).toContain('&lt;img src=x onerror=alert(9)&gt;');
  });
});
