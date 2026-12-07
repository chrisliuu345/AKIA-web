import { describe, expect, it, vi } from 'vitest';
import { analyzeNormalCapability } from '../capability';
import { CONTROL_CHART_CONSTANTS } from '../constants';
import { calcRpn, generateControlPlanRows, getRiskLevel, type FMEAItem } from '../fmea';
import { analyzeLineBalance, analyzeOEE, type ProcessStep, type ResourceRow } from '../ie';
import { analyzeSPC } from '../spc';
import {
  DEFAULT_BRIDGE_CONFIG,
  executeContractEndpoint,
  runOeeContract,
  runSpcContract,
  validateBridgeUrl,
} from '../../api/akiaClient';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
} from '../../lib/dataLoader';
import {
  buildWorkspaceSnapshot,
  parseWorkspaceSnapshot,
} from '../../lib/workspaceSnapshot';

describe('AKIA Known-Value Parity — SPC', () => {
  it('computes exact I-MR control limits matching d2(2)=1.128 and D4(2)=3.267', () => {
    const values = [10, 12, 11, 13, 12, 10];
    const res = analyzeSPC(values, 'I-MR');
    // Mean = 68 / 6 = 11.333333...
    // Moving ranges = [2, 1, 2, 1, 2] -> MRbar = 8 / 5 = 1.6
    const expectedMean = 68 / 6;
    const expectedMrBar = 1.6;
    const expectedSigma = expectedMrBar / CONTROL_CHART_CONSTANTS[2].d2;

    expect(res.chartType).toBe('I-MR');
    expect(res.primaryChart.cl).toBeCloseTo(expectedMean, 6);
    expect(res.secondaryChart.cl).toBeCloseTo(expectedMrBar, 6);
    expect(res.summary.sigmaHat).toBeCloseTo(expectedSigma, 6);
    expect(res.primaryChart.ucl).toBeCloseTo(expectedMean + 3 * expectedSigma, 6);
    expect(res.primaryChart.lcl).toBeCloseTo(expectedMean - 3 * expectedSigma, 6);
    expect(res.secondaryChart.ucl).toBeCloseTo(CONTROL_CHART_CONSTANTS[2].D4 * expectedMrBar, 6);
    expect(res.secondaryChart.lcl).toBe(0);
  });

  it('computes exact XBar-R limits for subgroup size n=5', () => {
    // 4 subgroups of 5 points each
    const values = [
      10.0, 10.2, 9.8, 10.1, 9.9, // mean=10.0, R=0.4
      10.1, 10.3, 9.9, 10.0, 10.2, // mean=10.1, R=0.4
      9.9, 10.1, 9.7, 10.0, 9.8, // mean=9.9, R=0.4
      10.0, 10.2, 9.8, 10.1, 9.9, // mean=10.0, R=0.4
    ];
    const res = analyzeSPC(values, 'XBar-R', 5);
    const c5 = CONTROL_CHART_CONSTANTS[5];
    expect(res.numPoints).toBe(4);
    expect(res.primaryChart.cl).toBeCloseTo(10.0, 6);
    expect(res.secondaryChart.cl).toBeCloseTo(0.4, 6);
    expect(res.primaryChart.ucl).toBeCloseTo(10.0 + c5.A2 * 0.4, 6);
    expect(res.primaryChart.lcl).toBeCloseTo(10.0 - c5.A2 * 0.4, 6);
    expect(res.secondaryChart.ucl).toBeCloseTo(c5.D4 * 0.4, 6);
  });

  it('triggers Nelson Rule 1 for a clear >3 sigma outlier', () => {
    const stable = Array.from({ length: 20 }, (_, i) => 10.0 + (i % 2 === 0 ? 0.05 : -0.05));
    stable[15] = 12.5; // severe spike beyond 3 sigma
    const res = analyzeSPC(stable, 'I-MR');
    expect(res.summary.inControl).toBe(false);
    expect(res.primaryChart.violations.some((v) => v.rule === 1 && v.point === 16)).toBe(true);
  });
});

describe('AKIA Known-Value Parity — Normal Capability', () => {
  it('computes consistent Cp, Cpk, Pp, Ppk, Cpm and normality metrics', () => {
    // Alternating ±0.1 around 10.0 -> mean = 10.0, sample std ≈ 0.1025978
    const values = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 10.1 : 9.9));
    const res = analyzeNormalCapability(values, 10.4, 9.6, 10.0, 5);

    expect(res.sampleSize).toBe(20);
    expect(res.mean).toBeCloseTo(10.0, 6);
    expect(res.cp).not.toBeNull();
    expect(res.cpk).not.toBeNull();
    // Since process is centered at midpoint (10.0), Cp === Cpk and Pp === Ppk
    expect(res.cp!).toBeCloseTo(res.cpk!, 6);
    expect(res.pp!).toBeCloseTo(res.ppk!, 6);
    expect(res.cpm!).toBeCloseTo(res.pp!, 6);
    expect(res.ppmTotal).toBeGreaterThanOrEqual(0);
    expect(res.expectedYieldOverall).toBeLessThanOrEqual(100);
  });
});

describe('AKIA Known-Value Parity — IE (OEE & Line Balance)', () => {
  it('computes exact OEE = A * P * Q and loss decomposition', () => {
    const rows: ResourceRow[] = [
      {
        id: 'eq-1',
        name: 'CNC-01',
        group: 'Machining',
        shift: 'Day',
        availableTime: 8.0,
        downtime: 0.8,
        idealCycleTime: 36,
        totalQty: 600,
        goodQty: 570,
      },
    ];
    const res = analyzeOEE(rows, 'all');
    expect(res.error).toBeNull();
    expect(res.overall).not.toBeNull();
    // A = 7.2 / 8 = 0.9; P = (600 * 36) / (7.2 * 3600) = 21600 / 25920 = 5/6; Q = 570 / 600 = 0.95
    // OEE = 0.9 * (5/6) * 0.95 = 0.7125
    expect(res.overall!.availability).toBeCloseTo(0.9, 4);
    expect(res.overall!.performance!).toBeCloseTo(5 / 6, 4);
    expect(res.overall!.quality!).toBeCloseTo(0.95, 4);
    expect(res.overall!.oee).toBeCloseTo(0.7125, 4);
    expect(res.overall!.losses.downtimeH).toBeCloseTo(0.8, 2);
  });

  it('balances a 4-step precedence chain using LPT under takt=30s', () => {
    const steps: ProcessStep[] = [
      { processId: 'P1', processName: 'Load', cycleTime: 10, predecessors: [] },
      { processId: 'P2', processName: 'Drill', cycleTime: 15, predecessors: ['P1'] },
      { processId: 'P3', processName: 'Deburr', cycleTime: 15, predecessors: ['P2'] },
      { processId: 'P4', processName: 'Inspect', cycleTime: 20, predecessors: ['P3'] },
    ];
    const res = analyzeLineBalance(steps, 30);
    expect(res.error).toBeNull();
    // Before: 4 stations, bottleneck=20s -> 60 / (4 * 20) = 0.75
    expect(res.current.stationCount).toBe(4);
    expect(res.current.balanceRate).toBeCloseTo(0.75, 4);
    // After: [P1+P2=25s], [P3=15s], [P4=20s] -> 3 stations, max=25s -> 60 / (3 * 25) = 0.80
    expect(res.balanced.stationCount).toBe(3);
    expect(res.balanced.stationsReduced).toBe(1);
    expect(res.balanced.balanceRate).toBeCloseTo(0.8, 4);
  });
});

describe('AKIA Known-Value Parity — FMEA & Control Plan', () => {
  it('calculates exact RPN, risk grading, and Control Plan generation', () => {
    const items: FMEAItem[] = [
      {
        id: 'f1',
        function: '精车外圆',
        failureMode: '尺寸超差',
        effect: '装配卡滞',
        severity: 8,
        cause: '刀具磨损',
        occurrence: 5,
        control: '首检',
        detection: 4,
        recommendedAction: '加装SPC看板',
        responsible: '王工',
        actionStatus: '进行中',
      },
      {
        id: 'f2',
        function: '清洁',
        failureMode: '轻微油渍',
        effect: '外观瑕疵',
        severity: 3,
        cause: '吹气不足',
        occurrence: 3,
        control: '目视',
        detection: 3,
        recommendedAction: '延长吹气',
        responsible: '李工',
        actionStatus: '已完成',
      },
    ];
    expect(calcRpn(items[0])).toBe(160);
    expect(getRiskLevel(160)).toBe('high');
    expect(calcRpn(items[1])).toBe(27);
    expect(getRiskLevel(27)).toBe('low');

    const cp = generateControlPlanRows(items, 100);
    expect(cp).toHaveLength(1);
    expect(cp[0].opNo).toBe('OP10');
    expect(cp[0].sourceRpn).toBe(160);
    expect(cp[0].sampleSize).toBe('100%');
  });
});

describe('Unified akiaClient & Workspace Snapshot Contract (schema_version 1.0)', () => {
  it('validates bridge URLs safely', () => {
    expect(validateBridgeUrl('http://127.0.0.1:8000/')).toBe('http://127.0.0.1:8000');
    expect(validateBridgeUrl('https://lan-akia.local:8443/bridge/')).toBe('https://lan-akia.local:8443/bridge');
    expect(() => validateBridgeUrl('javascript:alert(1)')).toThrow();
    expect(() => validateBridgeUrl('ftp://127.0.0.1:8000')).toThrow();
  });

  it('executes standalone contracts and falls back gracefully when bridge is unreachable', async () => {
    const spcResp = await runSpcContract(
      { values: [10, 10.1, 9.9, 10.0, 10.2, 9.8], chartType: 'I-MR', subgroupSize: 5 },
      DEFAULT_BRIDGE_CONFIG,
    );
    expect(spcResp.meta.source).toBe('standalone');
    expect(spcResp.meta.schemaVersion).toBe('1.0');
    expect(spcResp.data.numPoints).toBe(6);

    const oeeResp = await runOeeContract(
      { resources: createSampleOEEResources(), groupBy: 'group' },
      DEFAULT_BRIDGE_CONFIG,
    );
    expect(oeeResp.meta.source).toBe('standalone');
    expect(oeeResp.data.overall).not.toBeNull();

    // Simulate unreachable FastAPI bridge with autoFallback=true
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));
    try {
      const payload = JSON.stringify({
        chart_type: 'I-MR',
        subgroup_size: 5,
        values: [10.0, 10.1, 9.9, 10.0, 10.1],
      });
      const fallbackRes = await executeContractEndpoint('spc', payload, {
        mode: 'bridge',
        baseUrl: 'http://127.0.0.1:8000',
        timeoutMs: 1500,
        autoFallback: true,
      });
      expect(fallbackRes.source).toBe('bridge-fallback');
      expect(fallbackRes.httpStatus).toBe(200);
      expect(fallbackRes.envelope.schema_version).toBe('1.0');
      expect(fallbackRes.envelope.execution_source).toBe('bridge-fallback');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('serializes, parses, and validates .akia-web.json workspace snapshots', () => {
    const snapshot = buildWorkspaceSnapshot({
      table: createSampleQualityDataset(),
      oeeResources: createSampleOEEResources(),
      lineProcesses: createSampleLineProcesses(),
      fmeaItems: [],
      controlPlan: [],
      bridgeConfig: DEFAULT_BRIDGE_CONFIG,
    });
    const parsed = parseWorkspaceSnapshot(JSON.stringify(snapshot));
    expect(parsed.schema_version).toBe('1.0');
    expect(parsed.format).toBe('akia-web-snapshot');
    expect(parsed.dataset.rows.length).toBe(snapshot.dataset.rows.length);
    expect(parsed.oee_resources.length).toBe(snapshot.oee_resources.length);
    expect(parsed.line_processes.length).toBe(snapshot.line_processes.length);

    expect(() => parseWorkspaceSnapshot('not json')).toThrow();
    expect(() =>
      parseWorkspaceSnapshot(JSON.stringify({ format: 'wrong', schema_version: '1.0' })),
    ).toThrow();
    expect(() =>
      parseWorkspaceSnapshot(
        JSON.stringify({ format: 'akia-web-snapshot', schema_version: '9.9', dataset: {} }),
      ),
    ).toThrow();
  });
});
