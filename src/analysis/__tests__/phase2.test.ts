import { describe, expect, it } from 'vitest';
import { deriveWebSocketUrl, parseLiveTelemetryEvent } from '../../api/liveStreamClient';
import { analyzeNormalCapability } from '../capability';
import { createDefaultFmea, generateControlPlanRows } from '../fmea';
import { analyzeLineBalance, analyzeOEE } from '../ie';
import { analyzeSPC } from '../spc';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
  extractNumericSeries,
} from '../../lib/dataLoader';
import { buildPrintableReportHtml, escapeHtml } from '../../lib/reportExporter';
import { buildWorkspaceSnapshot } from '../../lib/workspaceSnapshot';
import { DEFAULT_BRIDGE_CONFIG } from '../../api/akiaClient';

describe('Phase 2: WebSocket live telemetry & protocol safety', () => {
  it('converts HTTP/HTTPS FastAPI bridge URLs into ws:// and wss:// endpoints', () => {
    expect(deriveWebSocketUrl('http://127.0.0.1:8000', '/ws/live')).toBe('ws://127.0.0.1:8000/ws/live');
    expect(deriveWebSocketUrl('https://shopfloor.local/akia/', 'ws/events')).toBe(
      'wss://shopfloor.local/akia/ws/events',
    );
  });

  it('rejects unsafe protocols when deriving WebSocket URLs', () => {
    expect(() => deriveWebSocketUrl('javascript:alert(1)', '/ws/live')).toThrow();
    expect(() => deriveWebSocketUrl('ftp://192.168.1.10', '/ws/live')).toThrow();
  });

  it('parses valid sample and downtime telemetry frames and ignores malformed ones', () => {
    const sampleEv = parseLiveTelemetryEvent(
      JSON.stringify({
        type: 'sample',
        device: 'CNC-01',
        channel: 'diameter',
        value: 10.042,
        timestamp: 1700000100,
        usl: 10.2,
        lsl: 9.8,
      }),
    );
    expect(sampleEv).toEqual({
      type: 'sample',
      channelId: 'CNC-01:diameter',
      device: 'CNC-01',
      channel: 'diameter',
      lineId: undefined,
      value: 10.042,
      timestamp: 1700000100,
      usl: 10.2,
      lsl: 9.8,
    });

    const dtEv = parseLiveTelemetryEvent({
      type: 'downtime',
      line_id: 'line-a',
      down: true,
      reason_id: 'breakdown',
      downtime_min: 12.5,
    });
    expect(dtEv).toEqual({
      type: 'downtime',
      lineId: 'line-a',
      down: true,
      reasonId: 'breakdown',
      downtimeMin: 12.5,
    });

    expect(parseLiveTelemetryEvent('not-json')).toBeNull();
    expect(parseLiveTelemetryEvent({ type: 'ping' })).toBeNull();
    expect(parseLiveTelemetryEvent({ type: 'sample', channel_id: 'A:B', value: 'NaN' })).toBeNull();
  });
});

describe('Phase 2: Printable HTML report XSS escaping & snapshot secret hygiene', () => {
  it('escapes HTML metacharacters in user-supplied dataset and FMEA fields', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );

    const table = createSampleQualityDataset();
    table.name = '<img src=x onerror=alert(1)>';
    const values = extractNumericSeries(table, table.numericColumns[0]);
    const oeeResources = createSampleOEEResources();
    const lineProcesses = createSampleLineProcesses();
    const fmeaItems = createDefaultFmea('pfmea');
    fmeaItems[0] = { ...fmeaItems[0], failureMode: '<b>Injected</b>' };
    const controlPlan = generateControlPlanRows(fmeaItems, 100);

    const htmlZh = buildPrintableReportHtml({
      lang: 'zh',
      table,
      spcResult: analyzeSPC(values, 'I-MR', 5),
      capResult: analyzeNormalCapability(values, 10.4, 9.6, 10.0, 5),
      oeeResult: analyzeOEE(oeeResources, 'group'),
      oeeResources,
      lbResult: analyzeLineBalance(lineProcesses, 32),
      lineProcesses,
      fmeaItems,
      controlPlan,
    });

    expect(htmlZh).toContain('lang="zh-CN"');
    expect(htmlZh).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(htmlZh).not.toContain('<img src=x onerror=alert(1)>');
    expect(htmlZh).toContain('&lt;b&gt;Injected&lt;/b&gt;');
    expect(htmlZh).toContain('@media print');
  });

  it('never leaks session LAN access tokens into exported workspace snapshots', () => {
    const snap = buildWorkspaceSnapshot({
      table: createSampleQualityDataset(),
      oeeResources: createSampleOEEResources(),
      lineProcesses: createSampleLineProcesses(),
      fmeaItems: createDefaultFmea('pfmea'),
      controlPlan: [],
      bridgeConfig: {
        ...DEFAULT_BRIDGE_CONFIG,
        accessToken: 'super-secret-lan-token',
      },
    });
    expect(JSON.stringify(snap)).not.toContain('super-secret-lan-token');
    expect(snap.bridge_config?.wsPath).toBe('/ws/live');
  });
});
