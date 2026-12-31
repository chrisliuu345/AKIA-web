import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Play,
  Send,
  ShieldAlert,
  ShieldCheck,
  Table2,
  TrendingUp,
} from 'lucide-react';
import type { MsaGateEvaluation, QualityCharacteristic } from '../analysis/qualityClosure';
import type { SPCChartType, SPCResult } from '../analysis/spc';
import {
  DEFAULT_BRIDGE_CONFIG,
  runSpcContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import type { AnomalyHandoffPayload } from '../lib/anomalyHandoff';
import { extractNumericSeries, type DataTable } from '../lib/dataLoader';
import { ControlChartCanvas } from './CanvasCharts';
import { NumberInput } from './NumberInput';
import type { TabKey } from './Sidebar';

interface SPCTabProps {
  table: DataTable;
  bridgeConfig?: BridgeConfig;
  characteristic?: QualityCharacteristic | null;
  msaGate?: MsaGateEvaluation | null;
  onNavigate?: (tab: TabKey) => void;
  lang: 'zh' | 'en';
  onResult: (res: SPCResult, column: string) => void;
  onDispatchAnomalyTo8D?: (payload: AnomalyHandoffPayload) => void;
}

export const SPCTab: React.FC<SPCTabProps> = ({
  table,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  characteristic = null,
  msaGate = null,
  onNavigate,
  lang,
  onResult,
  onDispatchAnomalyTo8D,
}) => {
  const defaultCol = table.numericColumns[0] ?? table.columns[0] ?? '';
  const [column, setColumn] = useState<string>(defaultCol);
  const [chartType, setChartType] = useState<SPCChartType>('I-MR');
  const [subgroupSize, setSubgroupSize] = useState<number>(5);
  const [uslText, setUslText] = useState<string>('10.4');
  const [lslText, setLslText] = useState<string>('9.6');
  const [viewMode, setViewMode] = useState<'chart' | 'data'>('chart');
  const [result, setResult] = useState<SPCResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const nextCol = table.numericColumns.includes(column)
      ? column
      : (table.numericColumns[0] ?? table.columns[0] ?? '');
    setColumn(nextCol);
  }, [table]);

  const runAnalysis = async (
    targetCol = column,
    targetType = chartType,
    targetSub = subgroupSize,
    isCancelled?: () => boolean,
  ) => {
    try {
      setError(null);
      const values = extractNumericSeries(table, targetCol);
      const { data: res, meta } = await runSpcContract(
        { values, chartType: targetType, subgroupSize: targetSub },
        bridgeConfig,
      );
      if (isCancelled?.()) return;
      setResult(res);
      setExecMeta(meta);
      onResult(res, targetCol);
    } catch (err: any) {
      if (isCancelled?.()) return;
      setResult(null);
      setExecMeta(null);
      setError(err?.message ?? (lang === 'zh' ? 'SPC 分析失败' : 'SPC analysis failed'));
    }
  };

  useEffect(() => {
    if (!column) return;
    let cancelled = false;
    void runAnalysis(column, chartType, subgroupSize, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [table, column, chartType, subgroupSize, bridgeConfig]);

  const usl = uslText.trim() !== '' && Number.isFinite(Number(uslText)) ? Number(uslText) : null;
  const lsl = lslText.trim() !== '' && Number.isFinite(Number(lslText)) ? Number(lslText) : null;

  const exportJson = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify({ dataset: table.name, column, ...result }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `akia_spc_${column}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const allViolations = result
    ? [
        ...result.primaryChart.violations.map((v) => ({ chart: result.primaryChart.title, ...v })),
        ...result.secondaryChart.violations.map((v) => ({ chart: result.secondaryChart.title, ...v })),
      ]
    : [];

  return (
    <div className="flex h-full flex-col overflow-hidden lg:flex-row">
      {/* Left Configuration Column */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[270px] lg:border-r lg:border-b-0">
        <h2 className="text-sm font-medium text-[#EDEDED]">
          {lang === 'zh' ? 'SPC 统计过程控制' : 'SPC Control Charts'}
        </h2>
        <p className="mt-0.5 text-xs text-[#737373]">
          {lang === 'zh' ? 'Nelson 八大判异规则 · 实时检测' : '8 Nelson Rules · Special Cause Detection'}
        </p>

        <div className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '测量列' : 'Measurement Column'}
            </label>
            <select
              value={column}
              onChange={(e) => setColumn(e.target.value)}
              className="w-full rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
            >
              {table.numericColumns.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '控制图类型' : 'Chart Type'}
            </label>
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value as SPCChartType)}
              className="w-full rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
            >
              <option value="I-MR">
                {lang === 'zh' ? 'I-MR (单值-移动极差)' : 'I-MR (Individuals & Moving Range)'}
              </option>
              <option value="XBar-R">
                {lang === 'zh' ? 'XBar-R (均值-极差)' : 'XBar-R (Mean & Range)'}
              </option>
              <option value="XBar-S">
                {lang === 'zh' ? 'XBar-S (均值-标准差)' : 'XBar-S (Mean & Std Dev)'}
              </option>
            </select>
          </div>

          {chartType !== 'I-MR' && (
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '子组大小 (2~25)' : 'Subgroup Size (2-25)'}
              </label>
              <NumberInput
                min={2}
                max={25}
                value={subgroupSize}
                onValueChange={(v) => setSubgroupSize(Math.max(2, Math.min(25, Number(v) || 5)))}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">USL ({lang === 'zh' ? '可选' : 'opt'})</label>
              <input
                type="text"
                value={uslText}
                onChange={(e) => setUslText(e.target.value)}
                placeholder="10.4"
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">LSL ({lang === 'zh' ? '可选' : 'opt'})</label>
              <input
                type="text"
                value={lslText}
                onChange={(e) => setLslText(e.target.value)}
                placeholder="9.6"
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
              />
            </div>
          </div>

          <button
            onClick={() => runAnalysis()}
            className="akia-btn-primary flex w-full items-center justify-center gap-2 rounded-[9px] bg-[#E8E8E8] px-4 py-2.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4] active:bg-[#D0D0D0]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '运行分析' : 'Run Analysis'}</span>
          </button>

          <button
            onClick={exportJson}
            disabled={!result}
            className="akia-btn-secondary flex w-full items-center justify-center gap-2 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-4 py-2 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '导出结果 JSON' : 'Export JSON'}</span>
          </button>
        </div>

        {/* Summary stats sidebar box */}
        {result && (
          <div className="mt-5 rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3 text-xs">
            <div className="mb-2 font-medium text-[#A3A3A3]">
              {lang === 'zh' ? '控制限参数' : 'Control Limits'}
            </div>
            <div className="space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#737373]">UCL</span>
                <span className="text-[#EDEDED]">{result.primaryChart.ucl.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">CL (X̄)</span>
                <span className="text-[#3E9B68]">{result.primaryChart.cl.toFixed(4)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">LCL</span>
                <span className="text-[#EDEDED]">{result.primaryChart.lcl.toFixed(4)}</span>
              </div>
              <div className="flex justify-between border-t border-[#2A2A2A] pt-1.5">
                <span className="text-[#737373]">σ̂ (Within)</span>
                <span className="text-[#8EABEA]">{result.summary.sigmaHat.toFixed(5)}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Results Workspace */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-medium text-[#EDEDED]">
              {result ? `${result.chartType} · ${column}` : lang === 'zh' ? '分析结果' : 'Results'}
            </h3>
            <div className="text-xs text-[#737373]">
              {table.name} · {table.rows.length} {lang === 'zh' ? '行' : 'rows'}
              {execMeta && execMeta.source !== 'standalone' && (
                <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                  · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] p-1">
            <button
              onClick={() => setViewMode('chart')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs ${
                viewMode === 'chart' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3] hover:text-[#EDEDED]'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              {lang === 'zh' ? '图表' : 'Charts'}
            </button>
            <button
              onClick={() => setViewMode('data')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs ${
                viewMode === 'data' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3] hover:text-[#EDEDED]'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              {lang === 'zh' ? '数据' : 'Data'}
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-3 text-xs text-[#FF8080]">
            {error}
          </div>
        )}

        {viewMode === 'data' ? (
          <div className="overflow-x-auto rounded-lg border border-[#333333] bg-[#101010]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#333333] bg-[#222222] text-[#A3A3A3]">
                <tr>
                  {table.columns.map((col) => (
                    <th
                      key={col}
                      onClick={() => table.numericColumns.includes(col) && setColumn(col)}
                      className={`px-3 py-2 font-medium ${
                        col === column
                          ? 'bg-[#2A2A2A] text-[#8EABEA]'
                          : table.numericColumns.includes(col)
                            ? 'cursor-pointer hover:text-[#EDEDED]'
                            : ''
                      }`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222] tabular-nums">
                {table.rows.slice(0, 100).map((row, idx) => (
                  <tr key={idx} className="hover:bg-[#1C1C1C]">
                    {table.columns.map((col) => (
                      <td
                        key={col}
                        className={`px-3 py-1.5 ${col === column ? 'text-[#EDEDED]' : 'text-[#A3A3A3]'}`}
                      >
                        {row[col] ?? ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          result && (
            <div className="space-y-4">
              {characteristic && msaGate && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    !msaGate.releaseAllowed
                      ? 'border-[#E00000]/50 bg-[#E00000]/10 text-[#FF8A8A]'
                      : msaGate.status === 'marginal'
                        ? 'border-[#C4922A]/45 bg-[#C4922A]/10 text-[#E5B85C]'
                        : msaGate.status === 'pass'
                          ? 'border-[#3E9B68]/40 bg-[#3E9B68]/10 text-[#3E9B68]'
                          : 'border-[#333333] bg-[#1C1C1C] text-[#A3A3A3]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {!msaGate.releaseAllowed ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      <div className="font-medium">
                        {!msaGate.releaseAllowed
                          ? lang === 'zh'
                            ? `量具门禁拦截 · 仅限工程复核，不得作为放行依据 (${characteristic.gageId ?? characteristic.name})`
                            : `MSA Gate Blocked · Review Only — Not Valid for Release (${characteristic.gageId ?? characteristic.name})`
                          : lang === 'zh'
                            ? `绑定特性：${characteristic.name} · ${characteristic.gageId ?? '量具'}`
                            : `Characteristic: ${characteristic.name} · ${characteristic.gageId ?? 'Gage'}`}
                      </div>
                      <div className="mt-0.5 text-[11px] opacity-85">
                        {lang === 'zh' ? msaGate.reasonZh : msaGate.reasonEn}
                      </div>
                    </div>
                  </div>
                  {onNavigate && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onNavigate('msa')}
                        className="rounded-md border border-current/30 px-2 py-1 text-[11px] hover:bg-white/5"
                      >
                        MSA
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('lot_closure')}
                        className="rounded-md border border-current/30 px-2 py-1 text-[11px] hover:bg-white/5"
                      >
                        {lang === 'zh' ? '批次闭环' : 'Lot Closure'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* KPI Summary Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '过程状态' : 'Process Status'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                    {result.summary.inControl ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-[#3E9B68]" />
                        <span className="text-[#3E9B68]">{lang === 'zh' ? '统计受控' : 'In Control'}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-[#E00000]" />
                        <span className="text-[#E00000]">
                          {lang === 'zh'
                            ? `${result.summary.totalViolations} 处判异`
                            : `${result.summary.totalViolations} Violations`}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '中心线 (CL)' : 'Center Line'}
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#EDEDED] tabular-nums">
                    {result.summary.centerLine.toFixed(4)}
                  </div>
                </div>

                <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '组内标准差 σ̂' : 'Within Sigma σ̂'}
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#8EABEA] tabular-nums">
                    {result.summary.sigmaHat.toFixed(4)}
                  </div>
                </div>

                <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">
                    {chartType === 'I-MR'
                      ? lang === 'zh' ? '样本点数' : 'Data Points'
                      : lang === 'zh' ? '子组数量' : 'Subgroups'}
                  </div>
                  <div className="mt-1 text-base font-semibold text-[#EDEDED] tabular-nums">
                    {result.numPoints}
                  </div>
                </div>
              </div>

              {/* Primary Control Chart */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#EDEDED]">{result.primaryChart.title}</span>
                  <span className="text-[11px] text-[#737373] tabular-nums">
                    UCL {result.primaryChart.ucl.toFixed(4)} · CL {result.primaryChart.cl.toFixed(4)} · LCL {result.primaryChart.lcl.toFixed(4)}
                  </span>
                </div>
                <ControlChartCanvas series={result.primaryChart} usl={usl} lsl={lsl} height={235} lang={lang} />
              </div>

              {/* Secondary Control Chart */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#EDEDED]">{result.secondaryChart.title}</span>
                  <span className="text-[11px] text-[#737373] tabular-nums">
                    UCL {result.secondaryChart.ucl.toFixed(4)} · CL {result.secondaryChart.cl.toFixed(4)} · LCL {result.secondaryChart.lcl.toFixed(4)}
                  </span>
                </div>
                <ControlChartCanvas series={result.secondaryChart} height={185} lang={lang} />
              </div>

              {/* Violations Table */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-medium text-[#EDEDED]">
                      {lang === 'zh' ? 'Nelson 判异点明细' : 'Nelson Rule Violations'}
                    </h4>
                    <span className="text-xs text-[#737373]">
                      {allViolations.length} {lang === 'zh' ? '条记录' : 'items'}
                    </span>
                  </div>
                  {allViolations.length > 0 && onDispatchAnomalyTo8D && (
                    <button
                      type="button"
                      onClick={() => {
                        const top = allViolations.slice(0, 4);
                        const detailZh = top
                          .map((v) => `${v.chart} #${v.point}(Rule ${v.rule}: ${v.value.toFixed(4)})`)
                          .join('；');
                        const detailEn = top
                          .map((v) => `${v.chart} #${v.point}(Rule ${v.rule}: ${v.value.toFixed(4)})`)
                          .join('; ');
                        onDispatchAnomalyTo8D({
                          source: 'spc',
                          titleZh: `[SPC 失控] ${column} (${result.chartType}) 检出 ${allViolations.length} 处 Nelson 判异`,
                          titleEn: `[SPC Out-of-Control] ${column} (${result.chartType}): ${allViolations.length} Nelson violations`,
                          summaryZh: `数据集「${table.name}」测量列 [${column}] 在 ${result.chartType} 控制图中触发 ${allViolations.length} 处 Nelson 判异（CL=${result.primaryChart.cl.toFixed(4)}, UCL=${result.primaryChart.ucl.toFixed(4)}, LCL=${result.primaryChart.lcl.toFixed(4)}）。`,
                          summaryEn: `Column [${column}] in "${table.name}" triggered ${allViolations.length} Nelson rule violations on ${result.chartType} (CL=${result.primaryChart.cl.toFixed(4)}, UCL=${result.primaryChart.ucl.toFixed(4)}, LCL=${result.primaryChart.lcl.toFixed(4)}).`,
                          containmentZh: `立即对失控批次及相邻样本加严 100% 全检并隔离可疑在制品，核查首件与换刀/参数偏移记录。`,
                          containmentEn: `Immediately enforce 100% containment screening on affected lot and quarantine suspect WIP; verify setup/tool wear.`,
                          evidenceZh: `SPC 判异点证据：${detailZh}。`,
                          evidenceEn: `SPC violation evidence: ${detailEn}.`,
                          branchHint: 'machine',
                          timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
                        });
                      }}
                      className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#E00000]/45 bg-[#E00000]/12 px-2.5 py-1 text-xs text-[#FF7B7B] hover:border-[#E00000]"
                    >
                      <Send className="h-3 w-3" />
                      <span>{lang === 'zh' ? '一键带入 8D 闭环' : 'Send to 8D Loop'}</span>
                    </button>
                  )}
                </div>
                {allViolations.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#2A2A2A] py-5 text-center text-xs text-[#3E9B68]">
                    {lang === 'zh' ? '所有点均在统计控制状态内，未检测到 Nelson 判异。' : 'Process is statistically in control — zero Nelson rule violations.'}
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-[#2A2A2A]">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[#222222] text-[#A3A3A3]">
                        <tr>
                          <th className="px-3 py-2">{lang === 'zh' ? '图表' : 'Chart'}</th>
                          <th className="px-3 py-2">{lang === 'zh' ? '点序号' : 'Point'}</th>
                          <th className="px-3 py-2">{lang === 'zh' ? '规则' : 'Rule'}</th>
                          <th className="px-3 py-2">{lang === 'zh' ? '数值' : 'Value'}</th>
                          <th className="px-3 py-2">{lang === 'zh' ? '判异说明' : 'Description'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222] bg-[#101010] tabular-nums">
                        {allViolations.map((v, idx) => (
                          <tr key={idx} className="hover:bg-[#1C1C1C]">
                            <td className="px-3 py-1.5 text-[#A3A3A3]">{v.chart}</td>
                            <td className="px-3 py-1.5 font-medium text-[#EDEDED]">#{v.point}</td>
                            <td className="px-3 py-1.5">
                              <span className="rounded bg-[#E00000]/15 px-1.5 py-0.5 text-[11px] text-[#FF6B6B]">
                                {typeof v.rule === 'number' ? `Rule ${v.rule}` : v.rule}
                              </span>
                            </td>
                            <td className="px-3 py-1.5 text-[#EDEDED]">{v.value.toFixed(4)}</td>
                            <td className="px-3 py-1.5 text-[#A3A3A3]">
                              {lang === 'zh' ? v.descZh : v.descEn}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
};
