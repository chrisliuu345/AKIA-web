import * as XLSX from 'xlsx';
import { APP_VERSION } from '../analysis/constants';
import type { CapabilityResult } from '../analysis/capability';
import { calcRpn, getFmeaStats, type ControlPlanRow, type FMEAItem } from '../analysis/fmea';
import type { LineBalanceResult, OEEResult, ProcessStep, ResourceRow } from '../analysis/ie';
import type {
  LotClosureSummary,
  MsaGateConfig,
  QualityCharacteristic,
} from '../analysis/qualityClosure';
import type { EightDStep, FishboneBranchKey, FishboneData } from '../analysis/qualityEngineering';
import type { SPCResult } from '../analysis/spc';
import type { VSMAnalysisResult, VSMConfig } from '../analysis/vsmEngine';
import type { DataTable } from './dataLoader';

export interface QualityReportPayload {
  lang: 'zh' | 'en';
  table: DataTable;
  spcResult: SPCResult | null;
  capResult: CapabilityResult | null;
  oeeResult: OEEResult | null;
  oeeResources: ResourceRow[];
  lbResult: LineBalanceResult | null;
  lineProcesses: ProcessStep[];
  fmeaItems: FMEAItem[];
  controlPlan: ControlPlanRow[];
  vsmConfig?: VSMConfig;
  vsmResult?: VSMAnalysisResult | null;
  eightD?: EightDStep[];
  fishbone?: FishboneData;
  cleaningLogCount?: number;
  characteristics?: QualityCharacteristic[];
  msaGateConfig?: MsaGateConfig;
  lotClosureSummary?: LotClosureSummary | null;
}

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeTimestamp(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Generates a self-contained, XSS-safe, print-ready A4 HTML quality & IE summary report.
 */
export function buildPrintableReportHtml(data: QualityReportPayload): string {
  const { lang, table, spcResult, capResult, oeeResult, lbResult, fmeaItems, controlPlan } = data;
  const zh = lang === 'zh';
  const generatedAt = new Date().toLocaleString(zh ? 'zh-CN' : 'en-US', { hour12: false });
  const fmeaStats = getFmeaStats(fmeaItems);

  const spcBadge = spcResult
    ? spcResult.summary.inControl
      ? `<span class="badge ok">${zh ? '统计受控' : 'In Control'}</span>`
      : `<span class="badge bad">${zh ? `${spcResult.summary.totalViolations} 处判异` : `${spcResult.summary.totalViolations} Violations`}</span>`
    : `<span class="badge muted">—</span>`;

  const spcViolRows =
    spcResult && spcResult.primaryChart.violations.length > 0
      ? spcResult.primaryChart.violations
          .slice(0, 25)
          .map(
            (v) => `<tr>
              <td class="num">#${v.point}</td>
              <td class="num">${escapeHtml(Number.isFinite(v.value) ? v.value.toFixed(4) : '—')}</td>
              <td>Rule ${escapeHtml(v.rule)}</td>
              <td>${escapeHtml(zh ? v.descZh : v.descEn)}</td>
            </tr>`,
          )
          .join('')
      : `<tr><td colspan="4" class="empty">${zh ? '未检出 Nelson 判异点' : 'No Nelson rule violations detected'}</td></tr>`;

  const fmeaRows = fmeaItems
    .slice()
    .sort((a, b) => calcRpn(b) - calcRpn(a))
    .map((it) => {
      const rpn = calcRpn(it);
      const cls = rpn >= 100 ? 'bad' : rpn >= 50 ? 'warn' : 'ok';
      return `<tr>
        <td>${escapeHtml(it.function)}</td>
        <td>${escapeHtml(it.failureMode)}</td>
        <td>${escapeHtml(it.effect)}</td>
        <td class="num">${it.severity}</td>
        <td class="num">${it.occurrence}</td>
        <td class="num">${it.detection}</td>
        <td class="num"><span class="badge ${cls}">${rpn}</span></td>
        <td>${escapeHtml(it.recommendedAction)}</td>
      </tr>`;
    })
    .join('');

  const cpRows = controlPlan
    .map(
      (cp) => `<tr>
        <td class="num">${escapeHtml(cp.opNo)}</td>
        <td>${escapeHtml(cp.processName)}</td>
        <td>${escapeHtml(cp.characteristic)}</td>
        <td>${escapeHtml(cp.evaluationMethod)}</td>
        <td>${escapeHtml(cp.sampleSize)} / ${escapeHtml(cp.frequency)}</td>
        <td>${escapeHtml(cp.controlMethod)}</td>
        <td>${escapeHtml(cp.reactionPlan)}</td>
      </tr>`,
    )
    .join('');

  const oeeGroupRows = oeeResult?.buckets?.length
    ? oeeResult.buckets
        .map(
          (m) => `<tr>
            <td>${escapeHtml(m.label)}</td>
            <td class="num">${(m.availability * 100).toFixed(1)}%</td>
            <td class="num">${((m.performance ?? 1) * 100).toFixed(1)}%</td>
            <td class="num">${((m.quality ?? 1) * 100).toFixed(1)}%</td>
            <td class="num"><strong>${(m.oee * 100).toFixed(1)}%</strong></td>
            <td>${escapeHtml(zh ? m.gradeZh : m.gradeEn)}</td>
          </tr>`,
        )
        .join('')
    : '';

  return `<!DOCTYPE html>
<html lang="${zh ? 'zh-CN' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(zh ? 'AKIA 质量与工业工程分析汇总报告' : 'AKIA Quality & IE Analysis Summary Report')}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #ffffff;
      color: #171717;
      font-family: "Inter", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
      font-size: 12px;
      line-height: 1.5;
    }
    .page { max-width: 960px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 2px solid #171717;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .header h1 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
    .header .sub { color: #525252; font-size: 11px; margin-top: 4px; }
    .meta { text-align: right; font-size: 11px; color: #525252; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      margin-bottom: 20px;
    }
    .kpi {
      border: 1px solid #d4d4d4;
      border-radius: 8px;
      padding: 10px 12px;
      background: #fafafa;
    }
    .kpi .k { font-size: 10.5px; color: #525252; }
    .kpi .v { font-size: 18px; font-weight: 700; margin-top: 4px; font-variant-numeric: tabular-nums; }
    section { margin-bottom: 20px; page-break-inside: avoid; }
    h2 {
      font-size: 13.5px;
      font-weight: 700;
      margin: 0 0 8px 0;
      padding-left: 8px;
      border-left: 3px solid #4f73dc;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
    }
    th, td {
      border: 1px solid #e5e5e5;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #f5f5f5; font-weight: 600; color: #404040; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .empty { text-align: center; color: #737373; padding: 12px; }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 600;
    }
    .badge.ok { background: #e8f5ee; color: #1f6e43; border: 1px solid #b8e0c9; }
    .badge.warn { background: #fdf4e3; color: #8c6112; border: 1px solid #f0d7a3; }
    .badge.bad { background: #fdecec; color: #b91c1c; border: 1px solid #f5bcbc; }
    .badge.muted { background: #f5f5f5; color: #737373; border: 1px solid #e5e5e5; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #e5e5e5;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #737373;
    }
    @media print {
      body { padding: 0; }
      .page { max-width: none; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <h1>${escapeHtml(zh ? 'AKIA 质量与工业工程分析汇总报告' : 'AKIA Quality & IE Analysis Summary Report')}</h1>
        <div class="sub">${escapeHtml(zh ? '数据集' : 'Dataset')}: ${escapeHtml(table.name)} (${table.rows.length} × ${table.columns.length})</div>
      </div>
      <div class="meta">
        <div>AKIA-web v${escapeHtml(APP_VERSION)}</div>
        <div>${escapeHtml(zh ? '生成时间' : 'Generated')}: ${escapeHtml(generatedAt)}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="k">${escapeHtml(zh ? 'SPC 判异点' : 'SPC Violations')}</div>
        <div class="v">${spcResult ? spcResult.summary.totalViolations : '—'}</div>
      </div>
      <div class="kpi">
        <div class="k">${escapeHtml(zh ? '过程能力 Cpk' : 'Capability Cpk')}</div>
        <div class="v">${capResult?.cpk != null ? capResult.cpk.toFixed(3) : '—'}</div>
      </div>
      <div class="kpi">
        <div class="k">${escapeHtml(zh ? '综合 OEE' : 'Overall OEE')}</div>
        <div class="v">${oeeResult?.overall ? `${(oeeResult.overall.oee * 100).toFixed(1)}%` : '—'}</div>
      </div>
      <div class="kpi">
        <div class="k">${escapeHtml(zh ? '平衡后平衡率' : 'Line Balance')}</div>
        <div class="v">${lbResult && !lbResult.error ? `${(lbResult.balanced.balanceRate * 100).toFixed(1)}%` : '—'}</div>
      </div>
      <div class="kpi">
        <div class="k">${escapeHtml(zh ? 'FMEA 高风险' : 'High-Risk FMEA')}</div>
        <div class="v">${fmeaStats.high} / ${fmeaStats.total}</div>
      </div>
    </div>

    <div class="two-col">
      <section>
        <h2>${escapeHtml(zh ? '1. 统计过程控制 (SPC)' : '1. Statistical Process Control (SPC)')} ${spcBadge}</h2>
        ${
          spcResult
            ? `<table>
                <tr><th>${zh ? '控制图类型' : 'Chart Type'}</th><td class="num">${escapeHtml(spcResult.chartType)}</td><th>CL</th><td class="num">${spcResult.summary.centerLine.toFixed(4)}</td></tr>
                <tr><th>UCL</th><td class="num">${spcResult.primaryChart.ucl.toFixed(4)}</td><th>LCL</th><td class="num">${spcResult.primaryChart.lcl.toFixed(4)}</td></tr>
                <tr><th>σ̂</th><td class="num">${spcResult.summary.sigmaHat.toFixed(4)}</td><th>${zh ? '样本组数' : 'Points'}</th><td class="num">${spcResult.primaryChart.data.length}</td></tr>
              </table>`
            : `<div class="empty">${zh ? '未运行 SPC 分析' : 'SPC not executed'}</div>`
        }
      </section>

      <section>
        <h2>${escapeHtml(zh ? '2. 过程能力分析 (Capability)' : '2. Process Capability')}</h2>
        ${
          capResult
            ? `<table>
                <tr><th>Cp / Cpk</th><td class="num">${capResult.cp?.toFixed(3) ?? '—'} / <strong>${capResult.cpk?.toFixed(3) ?? '—'}</strong></td><th>Pp / Ppk</th><td class="num">${capResult.pp?.toFixed(3) ?? '—'} / ${capResult.ppk?.toFixed(3) ?? '—'}</td></tr>
                <tr><th>Cpm / σ</th><td class="num">${capResult.cpm?.toFixed(3) ?? '—'} / ${capResult.sigmaLevel != null ? `${capResult.sigmaLevel.toFixed(2)}σ` : '—'}</td><th>${zh ? '能力等级' : 'Grade'}</th><td class="num">${escapeHtml(capResult.grade)} (${escapeHtml(zh ? capResult.gradeLabelZh : capResult.gradeLabelEn)})</td></tr>
                <tr><th>${zh ? '总 PPM' : 'Total PPM'}</th><td class="num">${capResult.ppmTotal.toFixed(1)}</td><th>${zh ? '预期良率' : 'Expected Yield'}</th><td class="num">${capResult.expectedYieldOverall.toFixed(2)}%</td></tr>
              </table>`
            : `<div class="empty">${zh ? '未运行过程能力分析' : 'Capability not executed'}</div>`
        }
        ${
          data.lotClosureSummary?.msaGate && !data.lotClosureSummary.msaGate.releaseAllowed
            ? `<div style="margin-top:8px;padding:7px 10px;border:1px solid #f5bcbc;border-radius:6px;background:#fdecec;color:#991b1b;font-size:11px;">
                <strong>${escapeHtml(zh ? '量具门禁拦截（不得作为放行依据）：' : 'MSA Gate Blocked (Not Valid for Release): ')}</strong>
                ${escapeHtml(zh ? data.lotClosureSummary.msaGate.evidenceNoteZh : data.lotClosureSummary.msaGate.evidenceNoteEn)}
              </div>`
            : ''
        }
      </section>
    </div>

    <section>
      <h2>${escapeHtml(zh ? '3. SPC Nelson 判异明细' : '3. SPC Nelson Rule Violations')}</h2>
      <table>
        <thead>
          <tr>
            <th style="width:70px">${zh ? '点序' : 'Point'}</th>
            <th style="width:100px">${zh ? '观测值' : 'Value'}</th>
            <th style="width:90px">${zh ? '规则' : 'Rule'}</th>
            <th>${zh ? '判异描述' : 'Description'}</th>
          </tr>
        </thead>
        <tbody>${spcViolRows}</tbody>
      </table>
    </section>

    <div class="two-col">
      <section>
        <h2>${escapeHtml(zh ? '4. 设备综合效率 (OEE)' : '4. Equipment OEE')}</h2>
        ${
          oeeResult?.overall
            ? `<table>
                <thead>
                  <tr>
                    <th>${zh ? '分组' : 'Group'}</th>
                    <th class="num">A</th>
                    <th class="num">P</th>
                    <th class="num">Q</th>
                    <th class="num">OEE</th>
                    <th>${zh ? '等级' : 'Grade'}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>${zh ? '总计' : 'Overall'}</strong></td>
                    <td class="num">${(oeeResult.overall.availability * 100).toFixed(1)}%</td>
                    <td class="num">${((oeeResult.overall.performance ?? 1) * 100).toFixed(1)}%</td>
                    <td class="num">${((oeeResult.overall.quality ?? 1) * 100).toFixed(1)}%</td>
                    <td class="num"><strong>${(oeeResult.overall.oee * 100).toFixed(1)}%</strong></td>
                    <td>${escapeHtml(zh ? oeeResult.overall.gradeZh : oeeResult.overall.gradeEn)}</td>
                  </tr>
                  ${oeeGroupRows}
                </tbody>
              </table>`
            : `<div class="empty">${zh ? '暂无 OEE 数据' : 'No OEE data'}</div>`
        }
      </section>

      <section>
        <h2>${escapeHtml(zh ? '5. 生产线平衡优化' : '5. Line Balancing Optimization')}</h2>
        ${
          lbResult && !lbResult.error
            ? `<table>
                <tr><th>${zh ? '目标节拍 Takt' : 'Target Takt'}</th><td class="num">${lbResult.takt} s</td><th>${zh ? '瓶颈工序' : 'Bottleneck'}</th><td class="num">${escapeHtml(lbResult.current.bottleneckId)} (${lbResult.current.maxCt}s)</td></tr>
                <tr><th>${zh ? '优化前工位 / 平衡率' : 'Before Stations / Rate'}</th><td class="num">${lbResult.current.stationCount} / ${(lbResult.current.balanceRate * 100).toFixed(1)}%</td><th>${zh ? '优化后工位 / 平衡率' : 'After Stations / Rate'}</th><td class="num"><strong>${lbResult.balanced.stationCount} / ${(lbResult.balanced.balanceRate * 100).toFixed(1)}%</strong></td></tr>
                <tr><th>${zh ? '减少工位数' : 'Stations Saved'}</th><td class="num">${lbResult.balanced.stationsReduced}</td><th>${zh ? '总周期时间 ΣCT' : 'Total CT'}</th><td class="num">${lbResult.current.totalCt.toFixed(1)} s</td></tr>
              </table>`
            : `<div class="empty">${zh ? '暂无线平衡数据' : 'No line balance data'}</div>`
        }
      </section>
    </div>

    <section>
      <h2>${escapeHtml(zh ? '6. FMEA 风险排序明细' : '6. FMEA Risk Priority Register')}</h2>
      <table>
        <thead>
          <tr>
            <th>${zh ? '工序/功能' : 'Function'}</th>
            <th>${zh ? '失效模式' : 'Failure Mode'}</th>
            <th>${zh ? '后果' : 'Effect'}</th>
            <th class="num">S</th>
            <th class="num">O</th>
            <th class="num">D</th>
            <th class="num">RPN</th>
            <th>${zh ? '建议措施' : 'Recommended Action'}</th>
          </tr>
        </thead>
        <tbody>${fmeaRows || `<tr><td colspan="8" class="empty">—</td></tr>`}</tbody>
      </table>
    </section>

    ${
      controlPlan.length > 0
        ? `<section>
            <h2>${escapeHtml(zh ? '7. 过程控制计划 (Control Plan)' : '7. Process Control Plan')}</h2>
            <table>
              <thead>
                <tr>
                  <th style="width:60px">${zh ? '工序号' : 'Op'}</th>
                  <th>${zh ? '工序名称' : 'Process'}</th>
                  <th>${zh ? '特性/失效点' : 'Characteristic'}</th>
                  <th>${zh ? '检验方法' : 'Evaluation'}</th>
                  <th>${zh ? '样本/频次' : 'Sample / Freq'}</th>
                  <th>${zh ? '控制方法' : 'Control Method'}</th>
                  <th>${zh ? '反应计划' : 'Reaction Plan'}</th>
                </tr>
              </thead>
              <tbody>${cpRows}</tbody>
            </table>
          </section>`
        : ''
    }

    ${
      data.vsmConfig && data.vsmResult
        ? `<section>
            <h2>${escapeHtml(zh ? '8. VSM 价值流精益指标与工序明细' : '8. VSM Lean Metrics & Process Steps')}</h2>
            <table>
              <tr>
                <th>${zh ? '节拍 Takt' : 'Takt Time'}</th><td class="num">${data.vsmResult.taktTimeSec.toFixed(1)} s</td>
                <th>${zh ? '交付周期 Lead Time' : 'Lead Time'}</th><td class="num">${data.vsmResult.totalLeadTimeDays.toFixed(2)} ${zh ? '天' : 'd'}</td>
                <th>${zh ? '增值时间 VA' : 'VA Time'}</th><td class="num">${data.vsmResult.totalVaSec.toFixed(0)} s</td>
                <th>PCE %</th><td class="num"><strong>${data.vsmResult.pcePct.toFixed(2)}%</strong></td>
              </tr>
              <tr>
                <th>${zh ? '流通合格率 RTY' : 'RTY'}</th><td class="num">${data.vsmResult.rolledThroughputYieldPct.toFixed(1)}%</td>
                <th>${zh ? '作业人数' : 'Operators'}</th><td class="num">${data.vsmResult.totalOperators}</td>
                <th>${zh ? '瓶颈工序数' : 'Bottlenecks'}</th><td class="num">${data.vsmResult.bottleneckIds.length}</td>
                <th>${zh ? '价值流名称' : 'Stream'}</th><td>${escapeHtml(data.vsmConfig.name)}</td>
              </tr>
            </table>
            <table style="margin-top:8px">
              <thead>
                <tr>
                  <th>${zh ? '工序名称' : 'Process'}</th>
                  <th class="num">C/T (s)</th>
                  <th class="num">C/O (min)</th>
                  <th class="num">${zh ? '稼动率' : 'Uptime'}</th>
                  <th class="num">FPY</th>
                  <th class="num">${zh ? '前置 WIP' : 'WIP Before'}</th>
                  <th>${zh ? '物流模式' : 'Flow'}</th>
                  <th>${zh ? '瓶颈判定' : 'Status'}</th>
                </tr>
              </thead>
              <tbody>
                ${data.vsmConfig.processes
                  .map((p) => {
                    const metric = data.vsmResult?.processMetrics.find((m) => m.id === p.id);
                    const isBn = Boolean(metric?.isBottleneck);
                    return `<tr>
                      <td>${escapeHtml(p.name)}</td>
                      <td class="num">${p.cycleTimeSec.toFixed(1)}</td>
                      <td class="num">${p.changeoverMin.toFixed(1)}</td>
                      <td class="num">${p.uptimePct.toFixed(1)}%</td>
                      <td class="num">${p.fpyPct.toFixed(1)}%</td>
                      <td class="num">${p.wipBefore}</td>
                      <td>${escapeHtml(p.flowMode === 'pull' ? (zh ? '拉动' : 'Pull') : zh ? '推动' : 'Push')}</td>
                      <td><span class="badge ${isBn ? 'bad' : 'ok'}">${escapeHtml(isBn ? (zh ? '超节拍' : 'Bottleneck') : zh ? '正常' : 'OK')}</span></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </section>`
        : ''
    }

    ${
      (data.eightD && data.eightD.length > 0) || data.fishbone
        ? `<section>
            <h2>${escapeHtml(zh ? '9. 8D 闭环改善与 6M 鱼骨图根因' : '9. 8D Quality Closure & 6M Fishbone')}</h2>
            ${
              data.fishbone
                ? `<div style="margin-bottom:8px;padding:8px 10px;border:1px solid #e5e5e5;border-radius:6px;background:#fafafa">
                    <div style="font-weight:600;margin-bottom:4px">${escapeHtml(zh ? '问题焦点' : 'Problem Statement')}: ${escapeHtml(data.fishbone.problem)}</div>
                    <div style="font-size:11px;color:#404040">
                      ${(
                        [
                          ['man', zh ? '人' : 'Man'],
                          ['machine', zh ? '机' : 'Machine'],
                          ['material', zh ? '料' : 'Material'],
                          ['method', zh ? '法' : 'Method'],
                          ['measurement', zh ? '测' : 'Measurement'],
                          ['environment', zh ? '环' : 'Environment'],
                        ] as [FishboneBranchKey, string][]
                      )
                        .map(([key, label]) => {
                          const causes = data.fishbone?.branches[key] ?? [];
                          return causes.length > 0
                            ? `<div><strong>${escapeHtml(label)}:</strong> ${causes.map((c) => escapeHtml(c)).join(' · ')}</div>`
                            : '';
                        })
                        .join('')}
                    </div>
                  </div>`
                : ''
            }
            ${
              data.eightD && data.eightD.length > 0
                ? `<table>
                    <thead>
                      <tr>
                        <th style="width:52px">${zh ? '步骤' : 'Code'}</th>
                        <th style="width:150px">${zh ? '阶段名称' : 'Discipline'}</th>
                        <th style="width:110px">${zh ? '责任人' : 'Owner'}</th>
                        <th style="width:82px">${zh ? '状态' : 'Status'}</th>
                        <th>${zh ? '措施与验证记录' : 'Details & Verification'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${data.eightD
                        .map((step) => {
                          const cls =
                            step.status === 'done'
                              ? 'ok'
                              : step.status === 'in_progress'
                                ? 'warn'
                                : 'muted';
                          const statusLabel =
                            step.status === 'done'
                              ? zh
                                ? '已完成'
                                : 'Done'
                              : step.status === 'in_progress'
                                ? zh
                                  ? '进行中'
                                  : 'Active'
                                : zh
                                  ? '待处理'
                                  : 'Pending';
                          return `<tr>
                            <td><strong>${escapeHtml(step.code)}</strong></td>
                            <td>${escapeHtml(zh ? step.titleZh : step.titleEn)}</td>
                            <td>${escapeHtml(step.owner)}</td>
                            <td><span class="badge ${cls}">${escapeHtml(statusLabel)}</span></td>
                            <td>${escapeHtml(step.content)}</td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>`
                : ''
            }
          </section>`
        : ''
    }

    ${
      data.lotClosureSummary || (data.characteristics && data.characteristics.length > 0)
        ? `<section>
            <h2>${escapeHtml(zh ? '10. 质量特性、量具门禁与批次判定闭环' : '10. Quality Characteristics, MSA Gate & Lot Closure')}</h2>
            ${
              data.characteristics && data.characteristics.length > 0
                ? `<table>
                    <thead>
                      <tr>
                        <th>${zh ? '特性名称' : 'Characteristic'}</th>
                        <th>${zh ? '绑定列 / OP' : 'Column / OP'}</th>
                        <th>${zh ? '量具编号' : 'Gage'}</th>
                        <th class="num">LSL / USL</th>
                        <th class="num">%SV / ndc</th>
                        <th>${zh ? 'MSA 结论' : 'MSA'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${data.characteristics
                        .map((ch) => {
                          const msa = ch.latestMsa;
                          return `<tr>
                            <td>${escapeHtml(ch.name)}</td>
                            <td>${escapeHtml(ch.measurementColumn ?? '—')} / ${escapeHtml(ch.controlPlanOpNo ?? '—')}</td>
                            <td>${escapeHtml(ch.gageId ?? '—')}</td>
                            <td class="num">${escapeHtml(ch.lsl ?? '—')} / ${escapeHtml(ch.usl ?? '—')}</td>
                            <td class="num">${msa ? `${msa.pctStudyVar.toFixed(1)}% / ${msa.ndc}` : '—'}</td>
                            <td>${escapeHtml(msa ? msa.verdict : zh ? '未绑定' : 'Unverified')}</td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>`
                : ''
            }
            ${
              data.lotClosureSummary
                ? `<div style="margin-top:8px;font-size:11px;color:#404040;">
                    <strong>${escapeHtml(zh ? '门禁状态' : 'MSA Gate')}:</strong> ${escapeHtml(zh ? data.lotClosureSummary.msaGate.reasonZh : data.lotClosureSummary.msaGate.reasonEn)}
                    · ${escapeHtml(zh ? `放行 ${data.lotClosureSummary.releaseCount} / 挂起 ${data.lotClosureSummary.holdCount} / 拒收 ${data.lotClosureSummary.rejectCount}` : `${data.lotClosureSummary.releaseCount} Release / ${data.lotClosureSummary.holdCount} Hold / ${data.lotClosureSummary.rejectCount} Reject`)}
                  </div>
                  <table style="margin-top:6px">
                    <thead>
                      <tr>
                        <th>${zh ? '批次' : 'Lot'}</th>
                        <th class="num">N</th>
                        <th class="num">${zh ? '均值' : 'Mean'}</th>
                        <th class="num">OOS</th>
                        <th class="num">${zh ? 'SPC 判异' : 'SPC'}</th>
                        <th class="num">Cpk</th>
                        <th>${zh ? 'AQL' : 'AQL'}</th>
                        <th>${zh ? '结论' : 'Verdict'}</th>
                        <th>${zh ? '判定依据' : 'Reasons'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${data.lotClosureSummary.rows
                        .map((row) => {
                          const cls =
                            row.verdict === 'reject'
                              ? 'bad'
                              : row.verdict === 'hold'
                                ? 'warn'
                                : 'ok';
                          const label =
                            row.verdict === 'reject'
                              ? zh ? '拒收' : 'Reject'
                              : row.verdict === 'hold'
                                ? zh ? '挂起' : 'Hold'
                                : zh ? '放行' : 'Release';
                          return `<tr>
                            <td><strong>${escapeHtml(row.lotId)}</strong></td>
                            <td class="num">${row.sampleCount}</td>
                            <td class="num">${row.mean !== null ? row.mean.toFixed(3) : '—'}</td>
                            <td class="num">${row.oosCount}</td>
                            <td class="num">${row.spcViolationCount}</td>
                            <td class="num">${row.cpk !== null ? row.cpk.toFixed(2) : '—'}</td>
                            <td>${escapeHtml(row.aqlRecord ? (row.aqlRecord.accepted ? 'ACCEPT' : 'REJECT') : '—')}</td>
                            <td><span class="badge ${cls}">${escapeHtml(label)}</span></td>
                            <td>${escapeHtml((zh ? row.reasonsZh : row.reasonsEn).join(' · ') || (zh ? '正常' : 'OK'))}</td>
                          </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>`
                : ''
            }
          </section>`
        : ''
    }

    <div class="footer">
      <span>AKIA-web v${escapeHtml(APP_VERSION)} · Apache License 2.0 · Local-First Web Twin &amp; Extension</span>
      <span>${escapeHtml(zh ? '支持浏览器打印另存为 PDF (A4)' : 'Print-ready A4 layout (Save as PDF via browser print)')}</span>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Downloads the self-contained printable HTML quality report.
 */
export function downloadHtmlReport(data: QualityReportPayload): string {
  const html = buildPrintableReportHtml(data);
  const filename = `akia_quality_report_${makeTimestamp()}.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Triggers browser print dialog (Save as PDF) via a sandboxed hidden iframe
 * without invoking window.open.
 */
export function printQualityReportAsPdf(data: QualityReportPayload): void {
  const html = buildPrintableReportHtml(data);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  document.body.appendChild(iframe);
  iframe.srcdoc = html;
}

/**
 * Exports a standardized multi-sheet Excel (.xlsx) workbook bundling all active module tables.
 */
export function exportStandardWorkbook(data: QualityReportPayload): string {
  const {
    table,
    spcResult,
    capResult,
    oeeResult,
    oeeResources,
    lbResult,
    lineProcesses,
    fmeaItems,
    controlPlan,
    vsmConfig,
    vsmResult,
    eightD,
    cleaningLogCount,
    characteristics,
    lotClosureSummary,
  } = data;
  const wb = XLSX.utils.book_new();

  // 1. Summary sheet
  const summaryRows = [
    { Module: 'Metadata', Metric: 'App Version', Value: `AKIA-web v${APP_VERSION}` },
    { Module: 'Metadata', Metric: 'Dataset', Value: table.name },
    { Module: 'Metadata', Metric: 'Rows x Columns', Value: `${table.rows.length} x ${table.columns.length}` },
    { Module: 'Metadata', Metric: 'Cleaning Steps', Value: String(cleaningLogCount ?? 0) },
    {
      Module: 'SPC',
      Metric: 'Chart Type',
      Value: spcResult ? spcResult.chartType : 'N/A',
    },
    {
      Module: 'SPC',
      Metric: 'In Control / Violations',
      Value: spcResult ? `${spcResult.summary.inControl ? 'Yes' : 'No'} (${spcResult.summary.totalViolations})` : 'N/A',
    },
    {
      Module: 'Capability',
      Metric: 'Cp / Cpk',
      Value: capResult ? `${capResult.cp?.toFixed(4) ?? '—'} / ${capResult.cpk?.toFixed(4) ?? '—'}` : 'N/A',
    },
    {
      Module: 'Capability',
      Metric: 'Pp / Ppk',
      Value: capResult ? `${capResult.pp?.toFixed(4) ?? '—'} / ${capResult.ppk?.toFixed(4) ?? '—'}` : 'N/A',
    },
    {
      Module: 'Capability',
      Metric: 'Total PPM / Yield %',
      Value: capResult ? `${capResult.ppmTotal.toFixed(1)} / ${capResult.expectedYieldOverall.toFixed(2)}%` : 'N/A',
    },
    {
      Module: 'OEE',
      Metric: 'Overall OEE %',
      Value: oeeResult?.overall ? `${(oeeResult.overall.oee * 100).toFixed(2)}%` : 'N/A',
    },
    {
      Module: 'LineBalance',
      Metric: 'Before -> After Balance %',
      Value:
        lbResult && !lbResult.error
          ? `${(lbResult.current.balanceRate * 100).toFixed(1)}% -> ${(lbResult.balanced.balanceRate * 100).toFixed(1)}%`
          : 'N/A',
    },
    {
      Module: 'FMEA',
      Metric: 'High Risk / Total Items',
      Value: `${getFmeaStats(fmeaItems).high} / ${fmeaItems.length}`,
    },
  ];
  if (vsmResult) {
    summaryRows.push(
      { Module: 'VSM', Metric: 'PCE %', Value: `${vsmResult.pcePct.toFixed(2)}%` },
      { Module: 'VSM', Metric: 'Lead Time (days)', Value: vsmResult.totalLeadTimeDays.toFixed(3) },
      { Module: 'VSM', Metric: 'Bottlenecks', Value: String(vsmResult.bottleneckIds.length) },
    );
  }
  if (eightD && eightD.length > 0) {
    const done = eightD.filter((s) => s.status === 'done').length;
    summaryRows.push({
      Module: 'EightD',
      Metric: 'Closed Steps',
      Value: `${done} / ${eightD.length}`,
    });
  }
  if (lotClosureSummary) {
    summaryRows.push(
      { Module: 'MSA_Gate', Metric: 'Status / Release Allowed', Value: `${lotClosureSummary.msaGate.status} / ${lotClosureSummary.msaGate.releaseAllowed ? 'Yes' : 'No'}` },
      { Module: 'Lot_Closure', Metric: 'Release / Hold / Reject', Value: `${lotClosureSummary.releaseCount} / ${lotClosureSummary.holdCount} / ${lotClosureSummary.rejectCount}` },
    );
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Summary');

  // 2. Active Dataset
  if (table.rows.length > 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(table.rows), 'Dataset');
  }

  // 3. SPC Violations
  if (spcResult && spcResult.primaryChart.violations.length > 0) {
    const violRows = spcResult.primaryChart.violations.map((v) => ({
      Point: v.point,
      Value: v.value,
      Rule: `Rule ${v.rule}`,
      Description_ZH: v.descZh,
      Description_EN: v.descEn,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(violRows), 'SPC_Violations');
  }

  // 4. OEE Ledger
  if (oeeResources.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        oeeResources.map((r) => ({
          Equipment: r.name,
          Group: r.group,
          Shift: r.shift,
          Available_h: r.availableTime,
          Downtime_h: r.downtime,
          Ideal_CT_s: r.idealCycleTime,
          Total_Qty: r.totalQty,
          Good_Qty: r.goodQty,
        })),
      ),
      'OEE_Ledger',
    );
  }

  // 5. Line Balance
  if (lineProcesses.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        lineProcesses.map((p) => ({
          Process_ID: p.processId,
          Process_Name: p.processName,
          Cycle_Time_s: p.cycleTime,
          Predecessors: p.predecessors.join(', '),
        })),
      ),
      'Line_Balance',
    );
  }

  // 6. FMEA
  if (fmeaItems.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        fmeaItems.map((it) => ({
          Function: it.function,
          Failure_Mode: it.failureMode,
          Effect: it.effect,
          Severity: it.severity,
          Cause: it.cause,
          Occurrence: it.occurrence,
          Control: it.control,
          Detection: it.detection,
          RPN: calcRpn(it),
          Recommended_Action: it.recommendedAction,
          Responsible: it.responsible,
          Status: it.actionStatus,
        })),
      ),
      'FMEA',
    );
  }

  // 7. Control Plan
  if (controlPlan.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        controlPlan.map((cp) => ({
          Op_No: cp.opNo,
          Process: cp.processName,
          Characteristic: cp.characteristic,
          Specification: cp.specLimit,
          Evaluation_Method: cp.evaluationMethod,
          Sample_Size: cp.sampleSize,
          Frequency: cp.frequency,
          Control_Method: cp.controlMethod,
          Reaction_Plan: cp.reactionPlan,
          Source_RPN: cp.sourceRpn,
        })),
      ),
      'Control_Plan',
    );
  }

  // 8. VSM Process Steps
  if (vsmConfig && vsmConfig.processes.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        vsmConfig.processes.map((p) => {
          const metric = vsmResult?.processMetrics.find((m) => m.id === p.id);
          return {
            ID: p.id,
            Process: p.name,
            Cycle_Time_s: p.cycleTimeSec,
            Changeover_min: p.changeoverMin,
            Uptime_Pct: p.uptimePct,
            FPY_Pct: p.fpyPct,
            Operators: p.operators,
            WIP_Before: p.wipBefore,
            WIP_Wait_Days: metric ? Number(metric.wipWaitDays.toFixed(3)) : '',
            Flow_Mode: p.flowMode,
            Is_Bottleneck: metric ? (metric.isBottleneck ? 'Yes' : 'No') : '',
          };
        }),
      ),
      'VSM',
    );
  }

  // 9. 8D Quality Closure
  if (eightD && eightD.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        eightD.map((step) => ({
          Code: step.code,
          Title_ZH: step.titleZh,
          Title_EN: step.titleEn,
          Owner: step.owner,
          Status: step.status,
          Content: step.content,
        })),
      ),
      'EightD_Closure',
    );
  }

  // 10. Quality Characteristics
  if (characteristics && characteristics.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        characteristics.map((ch) => ({
          ID: ch.id,
          Name: ch.name,
          CP_Op: ch.controlPlanOpNo ?? '',
          Column: ch.measurementColumn ?? '',
          Gage: ch.gageId ?? '',
          LSL: ch.lsl ?? '',
          Target: ch.target ?? '',
          USL: ch.usl ?? '',
          UCL: ch.ucl ?? '',
          CL: ch.cl ?? '',
          LCL: ch.lcl ?? '',
          MSA_PctSV: ch.latestMsa?.pctStudyVar ?? '',
          MSA_ndc: ch.latestMsa?.ndc ?? '',
          MSA_Verdict: ch.latestMsa?.verdict ?? '',
        })),
      ),
      'Characteristics',
    );
  }

  // 11. Lot Closure
  if (lotClosureSummary && lotClosureSummary.rows.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        lotClosureSummary.rows.map((r) => ({
          Lot_ID: r.lotId,
          N: r.sampleCount,
          Mean: r.mean ?? '',
          Std: r.std ?? '',
          OOS_Count: r.oosCount,
          SPC_Violations: r.spcViolationCount,
          Cpk: r.cpk ?? '',
          AQL_Verdict: r.aqlRecord ? (r.aqlRecord.accepted ? 'ACCEPT' : 'REJECT') : '',
          Open_8D: r.openEightDCount,
          Verdict: r.verdict.toUpperCase(),
          Reasons_ZH: r.reasonsZh.join(' | '),
          Reasons_EN: r.reasonsEn.join(' | '),
        })),
      ),
      'Lot_Closure',
    );
  }

  const filename = `akia_quality_workbook_${makeTimestamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports an array of flat records to UTF-8 BOM CSV for clean Excel opening.
 */
export function exportRecordsToCsv(rows: Record<string, unknown>[], baseFilename: string): string {
  const filename = `${baseFilename}_${makeTimestamp()}.csv`;
  if (rows.length === 0) {
    triggerBlobDownload(new Blob(['\uFEFF'], { type: 'text/csv;charset=utf-8' }), filename);
    return filename;
  }
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h])).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Exports a single structured table to standardized .xlsx format.
 */
export function exportRecordsToExcel(
  rows: Record<string, unknown>[],
  sheetName: string,
  baseFilename: string,
): string {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const filename = `${baseFilename}_${makeTimestamp()}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}
