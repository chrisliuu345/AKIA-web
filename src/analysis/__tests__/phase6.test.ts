import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BRIDGE_CONFIG,
  fetchLiveChannelHistory,
  fetchLivePlantTopology,
  postLiveDowntimeAction,
  probeBridgeHealth,
} from '../../api/akiaClient';
import { parseLiveTelemetryEvent, parseLiveTelemetryEvents } from '../../api/liveStreamClient';
import { analyzeNormalCapability, inferDefaultSpecLimits } from '../capability';
import { createDefaultFmea, generateControlPlanRows } from '../fmea';
import { analyzeLineBalance, analyzeOEE } from '../ie';
import {
  createSampleEightD,
  createSampleFishbone,
} from '../qualityEngineering';
import { analyzeSPC } from '../spc';
import { analyzeVSM, createMachiningVSMTemplate } from '../vsmEngine';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
  extractNumericSeries,
} from '../../lib/dataLoader';
import { buildPrintableReportHtml } from '../../lib/reportExporter';
import {
  buildWorkspaceSnapshot,
  parseWorkspaceSnapshot,
} from '../../lib/workspaceSnapshot';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Phase 6 — AKIA-local /ws/stream batch telemetry parsing', () => {
  it('parses AKIA-local batch frames with compact dev/ch/t/v keys and skips malformed rows', () => {
    const events = parseLiveTelemetryEvents(
      JSON.stringify({
        type: 'batch',
        samples: [
          { dev: 'CNC-01', ch: 'diameter', t: 1700000100, v: 10.04 },
          { dev: 'CMM-02', ch: 'flatness', t: 1700000101, v: 0.021 },
          { dev: 'BAD-03', ch: 'temp', t: 1700000102, v: 'NaN' },
          { dev: '', ch: 'missing_dev', t: 1700000103, v: 5.0 },
          null,
        ],
      }),
    );

    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({
      type: 'sample',
      channelId: 'CNC-01:diameter',
      device: 'CNC-01',
      channel: 'diameter',
      lineId: undefined,
      value: 10.04,
      timestamp: 1700000100,
      usl: undefined,
      lsl: undefined,
    });
    expect(events[1]).toEqual({
      type: 'sample',
      channelId: 'CMM-02:flatness',
      device: 'CMM-02',
      channel: 'flatness',
      lineId: undefined,
      value: 0.021,
      timestamp: 1700000101,
      usl: undefined,
      lsl: undefined,
    });
  });

  it('supports compact aliases for single events and rejects invalid payloads', () => {
    const single = parseLiveTelemetryEvent({
      type: 'sample',
      dev: 'SMT-03',
      ch: 'temp',
      t: 1700000200,
      v: 245.5,
    });
    expect(single).toMatchObject({
      type: 'sample',
      channelId: 'SMT-03:temp',
      device: 'SMT-03',
      channel: 'temp',
      value: 245.5,
      timestamp: 1700000200,
    });
    expect(parseLiveTelemetryEvents('invalid-json')).toEqual([]);
    expect(parseLiveTelemetryEvents({ type: 'ping' })).toEqual([]);
    expect(parseLiveTelemetryEvent({ type: 'batch', samples: [] })).toBeNull();
  });
});

describe('Phase 6 — Workspace snapshot v1.0 completeness & specLimit fix', () => {
  it('round-trips original_dataset, cleaning_log, vsm_config, fishbone, eight_d, and ControlPlanRow.specLimit', () => {
    const originalTable = createSampleQualityDataset();
    const cleanedTable = {
      ...originalTable,
      rows: originalTable.rows.slice(0, 58),
    };
    const fmeaItems = createDefaultFmea('pfmea');
    const controlPlan = generateControlPlanRows(fmeaItems, 100);
    controlPlan[0].specLimit = 'Φ10.00 ± 0.40 mm';
    const vsmConfig = createMachiningVSMTemplate('zh');
    const fishbone = createSampleFishbone();
    const eightD = createSampleEightD();
    const cleaningLog = [
      { id: 'c1', time: '10:00:00', descZh: '剔除 2 个离群行', descEn: 'Removed 2 outliers' },
    ];

    const snap = buildWorkspaceSnapshot({
      table: cleanedTable,
      originalTable,
      cleaningLog,
      oeeResources: createSampleOEEResources(),
      lineProcesses: createSampleLineProcesses(),
      fmeaItems,
      controlPlan,
      vsmConfig,
      fishbone,
      eightD,
      bridgeConfig: {
        ...DEFAULT_BRIDGE_CONFIG,
        accessToken: 'never-leak-token',
      },
    });

    const json = JSON.stringify(snap);
    expect(json).not.toContain('never-leak-token');

    const parsed = parseWorkspaceSnapshot(json);
    expect(parsed.control_plan[0].specLimit).toBe('Φ10.00 ± 0.40 mm');
    expect(parsed.original_dataset?.rows.length).toBe(60);
    expect(parsed.dataset.rows.length).toBe(58);
    expect(parsed.cleaning_log).toEqual(cleaningLog);
    expect(parsed.vsm_config?.processes.length).toBe(vsmConfig.processes.length);
    expect(parsed.fishbone?.problem).toBe(fishbone.problem);
    expect(parsed.eight_d?.length).toBe(eightD.length);
  });

  it('keeps backward compatibility with legacy snapshots using specification key and missing Phase 5 fields', () => {
    const legacy = {
      schema_version: '1.0',
      format: 'akia-web-snapshot',
      app_version: '4.7.0',
      exported_at: '2026-12-01T00:00:00.000Z',
      dataset: createSampleQualityDataset(),
      oee_resources: [],
      line_processes: [],
      fmea_items: [],
      control_plan: [
        {
          opNo: 'OP10',
          processName: 'CNC',
          characteristic: 'OD',
          specification: '20.0 ± 0.2 mm',
          evaluationMethod: 'Micrometer',
          sampleSize: '5',
          frequency: '1h',
          controlMethod: 'XBar-R',
          reactionPlan: 'Stop',
          sourceRpn: 180,
        },
      ],
    };

    const parsed = parseWorkspaceSnapshot(JSON.stringify(legacy));
    expect(parsed.control_plan[0].specLimit).toBe('20.0 ± 0.2 mm');
    expect(parsed.original_dataset).toBeUndefined();
    expect(parsed.vsm_config).toBeUndefined();
    expect(parsed.fishbone).toBeUndefined();
    expect(parsed.eight_d).toBeUndefined();
  });
});

describe('Phase 6 — Dynamic default specification limits', () => {
  it('preserves sample bushing defaults and infers scale-aware specs for custom datasets', () => {
    const sample = createSampleQualityDataset();
    const vals = extractNumericSeries(sample, sample.numericColumns[0]);
    expect(inferDefaultSpecLimits(vals, true)).toEqual({
      usl: 10.4,
      lsl: 9.6,
      target: 10.0,
    });

    const largeScale = [498, 500, 502, 499, 501, 500];
    const largeSpec = inferDefaultSpecLimits(largeScale, false);
    expect(largeSpec.target).toBeCloseTo(500, 1);
    expect(largeSpec.usl).toBeGreaterThan(502);
    expect(largeSpec.lsl).toBeLessThan(498);

    const microScale = [0.048, 0.05, 0.052, 0.049, 0.051];
    const microSpec = inferDefaultSpecLimits(microScale, false);
    expect(microSpec.target).toBeCloseTo(0.05, 3);
    expect(microSpec.usl).toBeGreaterThan(microSpec.target);
    expect(microSpec.lsl).toBeLessThan(microSpec.target);

    const constant = [42, 42, 42, 42];
    const constSpec = inferDefaultSpecLimits(constant, false);
    expect(constSpec.usl).toBeGreaterThan(constSpec.lsl);
  });
});

describe('Phase 6 — Report HTML VSM/8D sections & XSS safety', () => {
  it('renders VSM and 8D/Fishbone sections and escapes malicious strings', () => {
    const table = createSampleQualityDataset();
    const values = extractNumericSeries(table, table.numericColumns[0]);
    const oeeResources = createSampleOEEResources();
    const lineProcesses = createSampleLineProcesses();
    const fmeaItems = createDefaultFmea('pfmea');
    const vsmConfig = createMachiningVSMTemplate('en');
    vsmConfig.name = '<script>alert("vsm")</script>';
    vsmConfig.processes[0].name = '<img src=x onerror=alert(2)>';
    const vsmResult = analyzeVSM(vsmConfig);
    const fishbone = createSampleFishbone();
    fishbone.problem = '<svg onload=alert(3)>';
    fishbone.branches.man = ['<b>Injected Cause</b>'];
    const eightD = createSampleEightD();
    eightD[0].content = '<script>alert("8d")</script>';

    const html = buildPrintableReportHtml({
      lang: 'en',
      table,
      spcResult: analyzeSPC(values, 'I-MR', 5),
      capResult: analyzeNormalCapability(values, 10.4, 9.6, 10.0, 5),
      oeeResult: analyzeOEE(oeeResources, 'group'),
      oeeResources,
      lbResult: analyzeLineBalance(lineProcesses, 32),
      lineProcesses,
      fmeaItems,
      controlPlan: generateControlPlanRows(fmeaItems, 100),
      vsmConfig,
      vsmResult,
      fishbone,
      eightD,
      cleaningLogCount: 3,
    });

    expect(html).toContain('8. VSM Lean Metrics &amp; Process Steps');
    expect(html).toContain('9. 8D Quality Closure &amp; 6M Fishbone');
    expect(html).not.toContain('<script>alert("vsm")</script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;vsm&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<img src=x onerror=alert(2)>');
    expect(html).toContain('&lt;img src=x onerror=alert(2)&gt;');
    expect(html).not.toContain('<svg onload=alert(3)>');
    expect(html).toContain('&lt;b&gt;Injected Cause&lt;/b&gt;');
    expect(html).not.toContain('<script>alert("8d")</script>');
  });
});

describe('Phase 6 — AKIA-local Bearer auth & health/REST helpers', () => {
  it('sends both Authorization: Bearer and X-AKIA-Token and falls back to /api/devices', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers['Authorization']).toBe('Bearer secret-lan-123');
      expect(headers['X-AKIA-Token']).toBe('secret-lan-123');
      if (url.endsWith('/api/devices')) {
        return new Response(JSON.stringify({ topics: ['CNC-01', 'CMM-02'] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Not Found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await probeBridgeHealth({
      ...DEFAULT_BRIDGE_CONFIG,
      mode: 'bridge',
      accessToken: 'secret-lan-123',
    });

    expect(res.reachable).toBe(true);
    expect(res.version).toBe('AKIA-local Live');
    expect(res.detail).toContain('/api/devices');
    expect(res.detail).toContain('2 topics');
  });

  it('reports HTTP 401 auth errors cleanly without continuing fallback probes', async () => {
    const fetchMock = vi.fn(async () => new Response('Unauthorized', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await probeBridgeHealth({
      ...DEFAULT_BRIDGE_CONFIG,
      mode: 'bridge',
      accessToken: 'wrong-token',
    });

    expect(res.reachable).toBe(false);
    expect(res.detail).toContain('401');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('hydrates /api/plant, /api/history, and posts /api/downtime actions', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/plant')) {
        return new Response(
          JSON.stringify({
            lines: [
              {
                name: 'Line-A',
                unit_cost: 30,
                downtime_cost_per_min: 45,
                stations: [
                  {
                    name: 'OP10',
                    device: 'CNC-01',
                    channels: ['diameter'],
                    specs: { diameter: { usl: 10.2, lsl: 9.8 } },
                  },
                ],
              },
            ],
            downtime_reason_codes: ['breakdown', 'material'],
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/history')) {
        return new Response(
          JSON.stringify({ device: 'CNC-01', samples: [{ t: 1700000100, ch: 'diameter', v: 10.01 }] }),
          { status: 200 },
        );
      }
      if (url.endsWith('/api/downtime')) {
        return new Response(JSON.stringify({ ok: true, reason: 'breakdown' }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const cfg = { ...DEFAULT_BRIDGE_CONFIG, mode: 'bridge' as const };
    const plant = await fetchLivePlantTopology(cfg);
    expect(plant?.lines[0].name).toBe('Line-A');
    expect(plant?.downtime_reason_codes).toEqual(['breakdown', 'material']);

    const hist = await fetchLiveChannelHistory(cfg, 'CNC-01', 'diameter', 20);
    expect(hist).toEqual([{ t: 1700000100, ch: 'diameter', v: 10.01 }]);

    const dt = await postLiveDowntimeAction(cfg, {
      line: 'Line-A',
      action: 'start',
      reason: 'breakdown',
      device: 'CNC-01',
    });
    expect(dt.ok).toBe(true);
  });
});
