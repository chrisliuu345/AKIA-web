import React, { useMemo } from 'react';
import { ArrowUpRight, Download, FileSpreadsheet, FileText, Printer, Sparkles } from 'lucide-react';
import type { CapabilityResult } from '../analysis/capability';
import { APP_VERSION } from '../analysis/constants';
import type { CleaningLogEntry } from '../analysis/dataExplorer';
import type { ControlPlanRow, FMEAItem } from '../analysis/fmea';
import { getFmeaStats } from '../analysis/fmea';
import type { LineBalanceResult, OEEResult, ProcessStep, ResourceRow } from '../analysis/ie';
import type {
  LotClosureSummary,
  MsaGateConfig,
  QualityCharacteristic,
} from '../analysis/qualityClosure';
import type { EightDStep, FishboneData } from '../analysis/qualityEngineering';
import type { SPCResult } from '../analysis/spc';
import { analyzeVSM, type VSMConfig } from '../analysis/vsmEngine';
import type { DataTable } from '../lib/dataLoader';
import {
  downloadHtmlReport,
  exportStandardWorkbook,
  printQualityReportAsPdf,
} from '../lib/reportExporter';
import type { TabKey } from './Sidebar';

interface DashboardTabProps {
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
  eightD?: EightDStep[];
  fishbone?: FishboneData;
  cleaningLog?: CleaningLogEntry[];
  characteristics?: QualityCharacteristic[];
  msaGateConfig?: MsaGateConfig;
  lotClosureSummary?: LotClosureSummary | null;
  onNavigate: (tab: TabKey) => void;
  onNotify?: (msg: string) => void;
  lang: 'zh' | 'en';
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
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
  eightD,
  fishbone,
  cleaningLog,
  characteristics,
  msaGateConfig,
  lotClosureSummary,
  onNavigate,
  onNotify,
  lang,
}) => {
  const fmeaStats = getFmeaStats(fmeaItems);
  const vsmResult = useMemo(() => (vsmConfig ? analyzeVSM(vsmConfig) : null), [vsmConfig]);
  const eightDStats = useMemo(() => {
    const steps = eightD ?? [];
    const done = steps.filter((s) => s.status === 'done').length;
    const inProgress = steps.filter((s) => s.status === 'in_progress').length;
    const pending = steps.filter((s) => s.status === 'pending').length;
    return { total: steps.length, done, inProgress, pending };
  }, [eightD]);

  const reportPayload = {
    lang,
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
    fishbone,
    cleaningLogCount: cleaningLog?.length ?? 0,
    characteristics,
    msaGateConfig,
    lotClosureSummary,
  };

  const handlePrintPdf = () => {
    printQualityReportAsPdf(reportPayload);
    onNotify?.(
      lang === 'zh' ? '已调起打印预览，可选择「另存为 PDF」' : 'Opened print dialog — select Save as PDF',
    );
  };

  const handleExportHtml = () => {
    const filename = downloadHtmlReport(reportPayload);
    onNotify?.(lang === 'zh' ? `已导出 HTML 质量汇总报告 ${filename}` : `Exported HTML report ${filename}`);
  };

  const handleExportExcel = () => {
    const filename = exportStandardWorkbook(reportPayload);
    onNotify?.(lang === 'zh' ? `已导出标准化多表工作簿 ${filename}` : `Exported Excel workbook ${filename}`);
  };

  const exportFullReport = () => {
    const payload = {
      app: `AKIA-web v${APP_VERSION}`,
      generatedAt: new Date().toISOString(),
      dataset: table.name,
      cleaningLogCount: cleaningLog?.length ?? 0,
      spc: spcResult,
      capability: capResult,
      oee: oeeResult,
      lineBalance: lbResult,
      fmeaSummary: fmeaStats,
      vsm: vsmResult ? { config: vsmConfig, analysis: vsmResult } : null,
      qualityLoop:
        eightD || fishbone
          ? {
              eightDStats,
              eightD: eightD ?? [],
              fishbone: fishbone ?? null,
            }
          : null,
      lotClosure: lotClosureSummary ?? null,
      characteristics: characteristics ?? [],
      msaGateConfig: msaGateConfig ?? null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `akia_summary_report_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(lang === 'zh' ? '已导出 JSON 汇总报告' : 'Exported JSON summary report');
  };

  // Automatic smart diagnostic findings
  const findings: { level: 'ok' | 'warn' | 'bad'; title: string; detail: string; target: TabKey }[] = [];
  if (spcResult) {
    findings.push({
      level: spcResult.summary.inControl ? 'ok' : 'bad',
      title: spcResult.summary.inControl
        ? lang === 'zh' ? 'SPC 统计受控' : 'SPC In Control'
        : lang === 'zh'
          ? `SPC 检测到 ${spcResult.summary.totalViolations} 处 Nelson 判异`
          : `SPC detected ${spcResult.summary.totalViolations} Nelson violations`,
      detail:
        lang === 'zh'
          ? `图表: ${spcResult.chartType} · CL = ${spcResult.summary.centerLine.toFixed(4)} · σ̂ = ${spcResult.summary.sigmaHat.toFixed(4)}`
          : `Chart: ${spcResult.chartType} · CL = ${spcResult.summary.centerLine.toFixed(4)} · σ̂ = ${spcResult.summary.sigmaHat.toFixed(4)}`,
      target: 'spc',
    });
  }
  if (capResult && capResult.cpk !== null) {
    const msaBlocked = lotClosureSummary?.msaGate && !lotClosureSummary.msaGate.releaseAllowed;
    findings.push({
      level: msaBlocked ? 'bad' : capResult.cpk >= 1.33 ? 'ok' : capResult.cpk >= 1.0 ? 'warn' : 'bad',
      title:
        lang === 'zh'
          ? `过程能力 Cpk = ${capResult.cpk.toFixed(3)} (${capResult.grade} · ${capResult.gradeLabelZh})${msaBlocked ? ' · 量具门禁拦截不可放行' : ''}`
          : `Process Capability Cpk = ${capResult.cpk.toFixed(3)} (Grade ${capResult.grade} · ${capResult.gradeLabelEn})${msaBlocked ? ' · MSA Gate Hold' : ''}`,
      detail: msaBlocked
        ? lang === 'zh'
          ? `${lotClosureSummary.msaGate.evidenceNoteZh} | Cp = ${capResult.cp?.toFixed(3) ?? '—'}`
          : `${lotClosureSummary.msaGate.evidenceNoteEn} | Cp = ${capResult.cp?.toFixed(3) ?? '—'}`
        : lang === 'zh'
          ? `Cp = ${capResult.cp?.toFixed(3) ?? '—'} · PPM = ${capResult.ppmTotal.toFixed(1)} · 预期良率 = ${capResult.expectedYieldOverall.toFixed(2)}%`
          : `Cp = ${capResult.cp?.toFixed(3) ?? '—'} · PPM = ${capResult.ppmTotal.toFixed(1)} · Yield = ${capResult.expectedYieldOverall.toFixed(2)}%`,
      target: 'capability',
    });
  }
  if (lotClosureSummary) {
    findings.push({
      level:
        lotClosureSummary.rejectCount > 0 || !lotClosureSummary.msaGate.releaseAllowed
          ? 'bad'
          : lotClosureSummary.holdCount > 0
            ? 'warn'
            : 'ok',
      title:
        lang === 'zh'
          ? `批次判定闭环：放行 ${lotClosureSummary.releaseCount} / 挂起 ${lotClosureSummary.holdCount} / 拒收 ${lotClosureSummary.rejectCount} (共 ${lotClosureSummary.totalLots} 批)`
          : `Lot Closure: ${lotClosureSummary.releaseCount} Release / ${lotClosureSummary.holdCount} Hold / ${lotClosureSummary.rejectCount} Reject (${lotClosureSummary.totalLots} lots)`,
      detail:
        lang === 'zh'
          ? `特性：${lotClosureSummary.characteristicName} · ${lotClosureSummary.msaGate.reasonZh}`
          : `Characteristic: ${lotClosureSummary.characteristicName} · ${lotClosureSummary.msaGate.reasonEn}`,
      target: 'lot_closure',
    });
  }
  if (oeeResult?.overall) {
    const oee = oeeResult.overall.oee;
    findings.push({
      level: oee >= 0.85 ? 'ok' : oee >= 0.65 ? 'warn' : 'bad',
      title:
        lang === 'zh'
          ? `设备综合效率 OEE = ${(oee * 100).toFixed(1)}% (${oeeResult.overall.gradeZh})`
          : `Equipment OEE = ${(oee * 100).toFixed(1)}% (${oeeResult.overall.gradeEn})`,
      detail: `A = ${(oeeResult.overall.availability * 100).toFixed(1)}% · P = ${((oeeResult.overall.performance ?? 1) * 100).toFixed(1)}% · Q = ${((oeeResult.overall.quality ?? 1) * 100).toFixed(1)}%`,
      target: 'oee',
    });
  }
  if (lbResult && !lbResult.error) {
    findings.push({
      level: lbResult.balanced.balanceRate >= 0.8 ? 'ok' : 'warn',
      title:
        lang === 'zh'
          ? `线平衡率可提升至 ${(lbResult.balanced.balanceRate * 100).toFixed(1)}% (减少 ${lbResult.balanced.stationsReduced} 个工位)`
          : `Line balance improves to ${(lbResult.balanced.balanceRate * 100).toFixed(1)}% (-${lbResult.balanced.stationsReduced} stations)`,
      detail:
        lang === 'zh'
          ? `节拍 = ${lbResult.takt}s · 瓶颈 = ${lbResult.current.bottleneckId} (${lbResult.current.maxCt}s)`
          : `Takt = ${lbResult.takt}s · Bottleneck = ${lbResult.current.bottleneckId} (${lbResult.current.maxCt}s)`,
      target: 'line_balance',
    });
  }
  if (fmeaStats.high > 0) {
    findings.push({
      level: 'bad',
      title:
        lang === 'zh'
          ? `FMEA 存在 ${fmeaStats.high} 项高风险失效模式 (最高 RPN ${fmeaStats.maxRpn})`
          : `FMEA has ${fmeaStats.high} high-risk failure modes (Max RPN ${fmeaStats.maxRpn})`,
      detail: `Top: ${fmeaStats.top3.join(' / ')}`,
      target: 'fmea',
    });
  }
  if (vsmResult) {
    const bnCount = vsmResult.bottleneckIds.length;
    findings.push({
      level: bnCount > 0 ? 'bad' : vsmResult.pcePct < 5 ? 'warn' : 'ok',
      title:
        lang === 'zh'
          ? `VSM 过程周期效率 PCE = ${vsmResult.pcePct.toFixed(1)}%${bnCount > 0 ? ` · ${bnCount} 个节拍瓶颈工序` : ' · 无超节拍瓶颈'}`
          : `VSM PCE = ${vsmResult.pcePct.toFixed(1)}%${bnCount > 0 ? ` · ${bnCount} Takt bottleneck(s)` : ' · No Takt bottleneck'}`,
      detail:
        lang === 'zh'
          ? `节拍 = ${vsmResult.taktTimeSec.toFixed(1)}s · 交付周期 = ${vsmResult.totalLeadTimeDays.toFixed(2)} 天 · VA = ${vsmResult.totalVaSec.toFixed(0)}s · RTY = ${vsmResult.rolledThroughputYieldPct.toFixed(1)}%`
          : `Takt = ${vsmResult.taktTimeSec.toFixed(1)}s · Lead Time = ${vsmResult.totalLeadTimeDays.toFixed(2)} d · VA = ${vsmResult.totalVaSec.toFixed(0)}s · RTY = ${vsmResult.rolledThroughputYieldPct.toFixed(1)}%`,
      target: 'vsm',
    });
  }
  if (eightDStats.total > 0) {
    const allDone = eightDStats.done === eightDStats.total;
    findings.push({
      level: allDone ? 'ok' : 'warn',
      title:
        lang === 'zh'
          ? `8D 质量闭环进度 ${eightDStats.done}/${eightDStats.total} 步已完成`
          : `8D Quality Loop progress: ${eightDStats.done}/${eightDStats.total} steps closed`,
      detail:
        lang === 'zh'
          ? `进行中 ${eightDStats.inProgress} · 待处理 ${eightDStats.pending}${fishbone?.problem ? ` · 当前焦点：${fishbone.problem}` : ''}`
          : `${eightDStats.inProgress} in progress · ${eightDStats.pending} pending${fishbone?.problem ? ` · Focus: ${fishbone.problem}` : ''}`,
      target: 'quality_loop',
    });
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'Dashboard 分析汇总与智能诊断' : 'Dashboard Summary & Smart Diagnosis'}
          </h2>
          <p className="text-xs text-[#737373]">
            {lang === 'zh' ? '当前工作表' : 'Active Dataset'}: {table.name} ({table.rows.length}{' '}
            {lang === 'zh' ? '行' : 'rows'})
            {cleaningLog && cleaningLog.length > 0 && (
              <span className="ml-2 text-[#8EABEA]">
                · {lang === 'zh' ? `已执行 ${cleaningLog.length} 次清洗` : `${cleaningLog.length} cleaning steps`}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handlePrintPdf}
            className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3.5 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '打印 / PDF 报告' : 'Print / PDF'}</span>
          </button>
          <button
            onClick={handleExportHtml}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-2 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <FileText className="h-3.5 w-3.5 text-[#8EABEA]" />
            <span>{lang === 'zh' ? '导出 HTML' : 'HTML Report'}</span>
          </button>
          <button
            onClick={handleExportExcel}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-2 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E9B68]" />
            <span>{lang === 'zh' ? '导出 Excel (.xlsx)' : 'Excel (.xlsx)'}</span>
          </button>
          <button
            onClick={exportFullReport}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#333333] bg-[#1C1C1C] px-3 py-2 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:bg-[#242424] hover:text-[#EDEDED]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <button
          onClick={() => onNavigate('spc')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? 'SPC 判异数' : 'SPC Violations'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              spcResult ? (spcResult.summary.inControl ? 'text-[#3E9B68]' : 'text-[#E00000]') : 'text-[#737373]'
            }`}
          >
            {spcResult ? spcResult.summary.totalViolations : '—'}
          </div>
        </button>

        <button
          onClick={() => onNavigate('capability')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? '过程能力 Cpk' : 'Capability Cpk'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-[#8EABEA] tabular-nums">
            {capResult?.cpk != null ? capResult.cpk.toFixed(3) : '—'}
          </div>
        </button>

        <button
          onClick={() => onNavigate('oee')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? '综合 OEE' : 'Overall OEE'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-[#3E9B68] tabular-nums">
            {oeeResult?.overall ? `${(oeeResult.overall.oee * 100).toFixed(1)}%` : '—'}
          </div>
        </button>

        <button
          onClick={() => onNavigate('line_balance')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? '平衡后平衡率' : 'Line Balance'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-[#EDEDED] tabular-nums">
            {lbResult && !lbResult.error ? `${(lbResult.balanced.balanceRate * 100).toFixed(1)}%` : '—'}
          </div>
        </button>

        <button
          onClick={() => onNavigate('fmea')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? 'FMEA 高风险' : 'High-Risk FMEA'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-[#C4922A] tabular-nums">
            {fmeaStats.high}
          </div>
        </button>

        <button
          onClick={() => onNavigate('vsm')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? 'VSM 效率 PCE' : 'VSM PCE %'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-[#8EABEA] tabular-nums">
            {vsmResult ? `${vsmResult.pcePct.toFixed(1)}%` : '—'}
          </div>
          {vsmResult && (
            <div className="mt-0.5 text-[10px] text-[#737373] tabular-nums">
              {lang === 'zh'
                ? `交付 ${vsmResult.totalLeadTimeDays.toFixed(2)} 天`
                : `LT ${vsmResult.totalLeadTimeDays.toFixed(2)} d`}
            </div>
          )}
        </button>

        <button
          onClick={() => onNavigate('quality_loop')}
          className="akia-card-btn group rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-left hover:border-[#5C5C5C]"
        >
          <div className="flex items-center justify-between text-xs text-[#737373]">
            <span>{lang === 'zh' ? '8D 闭环进度' : '8D Closure'}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
          </div>
          <div
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              eightDStats.total > 0 && eightDStats.done === eightDStats.total
                ? 'text-[#3E9B68]'
                : 'text-[#EDEDED]'
            }`}
          >
            {eightDStats.total > 0 ? `${eightDStats.done}/${eightDStats.total}` : '—'}
          </div>
          {eightDStats.total > 0 && (
            <div className="mt-0.5 text-[10px] text-[#737373] tabular-nums">
              {lang === 'zh'
                ? `进行中 ${eightDStats.inProgress}`
                : `${eightDStats.inProgress} active`}
            </div>
          )}
        </button>
      </div>

      {/* Diagnostic Findings */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#8EABEA]" />
          <h3 className="text-sm font-medium text-[#EDEDED]">
            {lang === 'zh' ? '跨模块质量与 IE 诊断结论' : 'Cross-Module Quality & IE Diagnosis'}
          </h3>
        </div>
        {findings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#333333] py-8 text-center text-xs text-[#737373]">
            {lang === 'zh'
              ? '运行 SPC、过程能力、OEE 或线平衡模块后，将自动汇总诊断结论。'
              : 'Run SPC, Capability, OEE, or Line Balance to populate diagnostic findings.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {findings.map((f, idx) => {
              const bar =
                f.level === 'ok'
                  ? 'border-l-[#3E9B68]'
                  : f.level === 'warn'
                    ? 'border-l-[#C4922A]'
                    : 'border-l-[#E00000]';
              return (
                <button
                  key={idx}
                  onClick={() => onNavigate(f.target)}
                  className={`akia-card-btn group flex w-full items-center justify-between gap-4 rounded-lg border border-[#2A2A2A] border-l-4 bg-[#141414] px-4 py-3 text-left hover:border-[#444444] hover:bg-[#1E1E1E] ${bar}`}
                >
                  <div>
                    <div className="text-xs font-medium text-[#EDEDED]">{f.title}</div>
                    <div className="mt-0.5 text-[11px] text-[#737373] tabular-nums">{f.detail}</div>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#737373] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#EDEDED]" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
