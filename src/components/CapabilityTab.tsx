import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Play, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  inferDefaultSpecLimits,
  type CapabilityResult,
  type InferredSpecLimits,
} from '../analysis/capability';
import type { MsaGateEvaluation, QualityCharacteristic } from '../analysis/qualityClosure';
import {
  DEFAULT_BRIDGE_CONFIG,
  runCapabilityContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import type { AnomalyHandoffPayload } from '../lib/anomalyHandoff';
import { extractNumericSeries, type DataTable } from '../lib/dataLoader';
import { CapabilityHistogramCanvas } from './CanvasCharts';
import { NumberInput } from './NumberInput';
import type { TabKey } from './Sidebar';

interface CapabilityTabProps {
  table: DataTable;
  bridgeConfig?: BridgeConfig;
  characteristic?: QualityCharacteristic | null;
  msaGate?: MsaGateEvaluation | null;
  onNavigate?: (tab: TabKey) => void;
  lang: 'zh' | 'en';
  onResult: (res: CapabilityResult, column: string) => void;
  onDispatchAnomalyTo8D?: (payload: AnomalyHandoffPayload) => void;
}

export const CapabilityTab: React.FC<CapabilityTabProps> = ({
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
  const initialSpec = inferDefaultSpecLimits(
    defaultCol ? extractNumericSeries(table, defaultCol) : [],
    table.source === 'sample',
  );
  const [column, setColumn] = useState<string>(defaultCol);
  const [uslText, setUslText] = useState<string>(String(initialSpec.usl));
  const [lslText, setLslText] = useState<string>(String(initialSpec.lsl));
  const [targetText, setTargetText] = useState<string>(String(initialSpec.target));
  const [subgroupSize, setSubgroupSize] = useState<number>(5);
  const [result, setResult] = useState<CapabilityResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastSpecKeyRef = useRef<string>(`${table.name}|${table.activeSheet}|${table.source}|${defaultCol}`);

  useEffect(() => {
    const nextCol = table.numericColumns.includes(column)
      ? column
      : (table.numericColumns[0] ?? table.columns[0] ?? '');
    if (nextCol !== column) {
      setColumn(nextCol);
    }
  }, [table]);

  const runAnalysis = async (
    targetCol = column,
    isCancelled?: () => boolean,
    specOverride?: InferredSpecLimits,
  ) => {
    try {
      setError(null);
      const values = extractNumericSeries(table, targetCol);
      const usl = specOverride
        ? specOverride.usl
        : uslText.trim() !== '' && Number.isFinite(Number(uslText))
          ? Number(uslText)
          : null;
      const lsl = specOverride
        ? specOverride.lsl
        : lslText.trim() !== '' && Number.isFinite(Number(lslText))
          ? Number(lslText)
          : null;
      const target = specOverride
        ? specOverride.target
        : targetText.trim() !== '' && Number.isFinite(Number(targetText))
          ? Number(targetText)
          : null;
      const { data: res, meta } = await runCapabilityContract(
        { values, usl, lsl, target, subgroupSize },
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
      setError(err?.message ?? (lang === 'zh' ? '过程能力分析失败' : 'Capability analysis failed'));
    }
  };

  useEffect(() => {
    if (!column) return;
    let cancelled = false;
    const specKey = `${table.name}|${table.activeSheet}|${table.source}|${column}`;
    let specOverride: InferredSpecLimits | undefined;
    if (specKey !== lastSpecKeyRef.current) {
      lastSpecKeyRef.current = specKey;
      const inferred = inferDefaultSpecLimits(
        extractNumericSeries(table, column),
        table.source === 'sample',
      );
      setUslText(String(inferred.usl));
      setLslText(String(inferred.lsl));
      setTargetText(String(inferred.target));
      specOverride = inferred;
    }
    void runAnalysis(column, () => cancelled, specOverride);
    return () => {
      cancelled = true;
    };
  }, [table, column, bridgeConfig]);

  const gradeColor = (grade: string) => {
    if (grade === 'A+' || grade === 'A') return 'text-[#3E9B68] border-[#3E9B68]/40 bg-[#3E9B68]/10';
    if (grade === 'B') return 'text-[#8EABEA] border-[#4F73DC]/40 bg-[#4F73DC]/10';
    if (grade === 'C') return 'text-[#C4922A] border-[#C4922A]/40 bg-[#C4922A]/10';
    return 'text-[#E00000] border-[#E00000]/40 bg-[#E00000]/10';
  };

  return (
    <div className="flex h-full flex-col overflow-hidden lg:flex-row">
      {/* Left Config */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[270px] lg:border-r lg:border-b-0">
        <h2 className="text-sm font-medium text-[#EDEDED]">
          {lang === 'zh' ? '过程能力分析' : 'Process Capability'}
        </h2>
        <p className="mt-0.5 text-xs text-[#737373]">Cp / Cpk / Pp / Ppk / Cpm · PPM</p>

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

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">USL</label>
              <input
                type="text"
                value={uslText}
                onChange={(e) => setUslText(e.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">LSL</label>
              <input
                type="text"
                value={lslText}
                onChange={(e) => setLslText(e.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '目标值 T' : 'Target T'}
              </label>
              <input
                type="text"
                value={targetText}
                onChange={(e) => setTargetText(e.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '子组大小' : 'Subgroup'}
              </label>
              <NumberInput
                min={1}
                max={25}
                value={subgroupSize}
                onValueChange={(v) => setSubgroupSize(Math.max(1, Math.min(25, Number(v) || 5)))}
              />
            </div>
          </div>

          <button
            onClick={() => runAnalysis()}
            className="akia-btn-primary flex w-full items-center justify-center gap-2 rounded-[9px] bg-[#E8E8E8] px-4 py-2.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '运行分析' : 'Run Analysis'}</span>
          </button>
        </div>

        {result && (
          <div className="mt-5 rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3 text-xs">
            <div className="mb-2 font-medium text-[#A3A3A3]">
              {lang === 'zh' ? '基础统计量' : 'Descriptive Stats'}
            </div>
            <div className="space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#737373]">N</span>
                <span>{result.sampleSize}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">{lang === 'zh' ? '均值 μ' : 'Mean μ'}</span>
                <span>{result.mean.toFixed(5)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">σ (Overall)</span>
                <span className="text-[#8EABEA]">{result.stdOverall.toFixed(5)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">σ (Within)</span>
                <span className="text-[#3E9B68]">{result.stdWithin.toFixed(5)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#737373]">Min / Max</span>
                <span>
                  {result.min.toFixed(3)} / {result.max.toFixed(3)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Results */}
      <div className="flex-1 overflow-y-auto p-5">
        {error && (
          <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-3 text-xs text-[#FF8080]">
            {error}
          </div>
        )}

        {result && (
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
                          ? `量具门禁拦截 · 能力数值仅限复核，不得作为放行依据 (${characteristic.gageId ?? characteristic.name})`
                          : `MSA Gate Blocked · Capability Values for Review Only — Not Valid for Release (${characteristic.gageId ?? characteristic.name})`
                        : lang === 'zh'
                          ? `绑定特性：${characteristic.name} · ${characteristic.gageId ?? '量具'}`
                          : `Characteristic: ${characteristic.name} · ${characteristic.gageId ?? 'Gage'}`}
                    </div>
                    <div className="mt-0.5 text-[11px] opacity-85">
                      {lang === 'zh' ? msaGate.evidenceNoteZh : msaGate.evidenceNoteEn}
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

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '正态过程能力报告' : 'Normal Capability Report'} · {column}
                </h3>
                <div className="text-xs text-[#737373]">
                  USL {result.usl ?? '—'} · LSL {result.lsl ?? '—'} · Target {result.target ?? '—'}
                  {execMeta && execMeta.source !== 'standalone' && (
                    <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                      · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {msaGate && !msaGate.releaseAllowed && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#E00000]/55 bg-[#E00000]/15 px-2.5 py-1.5 text-xs font-semibold text-[#FF7B7B]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '不可放行 / Hold' : 'Hold · Not for Release'}</span>
                  </div>
                )}
                <div className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${gradeColor(result.grade)}`}>
                  {lang === 'zh'
                    ? `能力等级 ${result.grade} (${result.gradeLabelZh})`
                    : `Grade ${result.grade} (${result.gradeLabelEn})`}
                </div>
                {onDispatchAnomalyTo8D &&
                  ((result.cpk !== null && result.cpk < 1.33) ||
                    result.grade === 'C' ||
                    result.grade === 'D') && (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatchAnomalyTo8D({
                          source: 'capability',
                          titleZh: `[过程能力不足] ${column} Cpk=${result.cpk?.toFixed(3) ?? '—'} (等级 ${result.grade})`,
                          titleEn: `[Capability Failure] ${column} Cpk=${result.cpk?.toFixed(3) ?? '—'} (Grade ${result.grade})`,
                          summaryZh: `数据集「${table.name}」测量列 [${column}] 过程能力未达标：Cpk=${result.cpk?.toFixed(3) ?? '—'}、Ppk=${result.ppk?.toFixed(3) ?? '—'}、预期不良率 ${result.ppmTotal.toFixed(1)} PPM（规格 [${result.lsl ?? '—'}, ${result.usl ?? '—'}]）。`,
                          summaryEn: `Column [${column}] in "${table.name}" failed capability threshold: Cpk=${result.cpk?.toFixed(3) ?? '—'}, Ppk=${result.ppk?.toFixed(3) ?? '—'}, expected ${result.ppmTotal.toFixed(1)} PPM (spec [${result.lsl ?? '—'}, ${result.usl ?? '—'}]).`,
                          containmentZh: `将检验频次提升至加严抽样/全检，调整加工中心值向目标值 T=${result.target ?? '—'} 居中并复核过程波动源。`,
                          containmentEn: `Escalate to tightened/100% screening, recenter process mean toward Target=${result.target ?? '—'}, and isolate dispersion sources.`,
                          evidenceZh: `过程能力证据：N=${result.sampleSize}, μ=${result.mean.toFixed(4)}, σ_within=${result.stdWithin.toFixed(4)}, σ_overall=${result.stdOverall.toFixed(4)}, PPM=${result.ppmTotal.toFixed(1)}。`,
                          evidenceEn: `Capability evidence: N=${result.sampleSize}, mean=${result.mean.toFixed(4)}, σ_within=${result.stdWithin.toFixed(4)}, σ_overall=${result.stdOverall.toFixed(4)}, PPM=${result.ppmTotal.toFixed(1)}.`,
                          branchHint: 'method',
                          timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
                        })
                      }
                      className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#E00000]/45 bg-[#E00000]/12 px-2.5 py-1.5 text-xs text-[#FF7B7B] hover:border-[#E00000]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{lang === 'zh' ? '能力失格带入 8D' : 'Escalate to 8D'}</span>
                    </button>
                  )}
              </div>
            </div>

            {/* Capability Index Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Cp', val: result.cp?.toFixed(3) ?? '—', accent: false },
                { label: 'Cpk', val: result.cpk?.toFixed(3) ?? '—', accent: true },
                { label: 'Pp', val: result.pp?.toFixed(3) ?? '—', accent: false },
                { label: 'Ppk', val: result.ppk?.toFixed(3) ?? '—', accent: false },
                { label: 'Cpm', val: result.cpm?.toFixed(3) ?? '—', accent: false },
                {
                  label: lang === 'zh' ? 'σ 水平' : 'Sigma Level',
                  val: result.sigmaLevel !== null ? `${result.sigmaLevel.toFixed(2)}σ` : '—',
                  accent: false,
                },
              ].map((card) => (
                <div key={card.label} className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">{card.label}</div>
                  <div
                    className={`mt-1 text-lg font-semibold tabular-nums ${
                      card.accent ? 'text-[#8EABEA]' : 'text-[#EDEDED]'
                    }`}
                  >
                    {card.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Histogram + Normal Fit */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '数据分布直方图与正态拟合曲线' : 'Distribution Histogram & Normal Fit'}
                </span>
                <div className="flex items-center gap-3 text-[11px] text-[#A3A3A3]">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-3 bg-[#8EABEA]" /> Overall
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-3 border-t border-dashed border-[#3E9B68]" /> Within
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-0.5 w-3 border-t border-dashed border-[#E00000]" /> USL/LSL
                  </span>
                </div>
              </div>
              <CapabilityHistogramCanvas result={result} height={316} />
            </div>

            {/* PPM & Normality bottom row */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-xs">
                <h4 className="mb-3 font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '预期不良率 (PPM) 与良率' : 'Expected Defect Rate (PPM) & Yield'}
                </h4>
                <div className="grid grid-cols-2 gap-y-2 tabular-nums">
                  <span className="text-[#737373]">PPM &gt; USL</span>
                  <span className="text-right text-[#EDEDED]">{result.ppmUsl.toFixed(1)}</span>
                  <span className="text-[#737373]">PPM &lt; LSL</span>
                  <span className="text-right text-[#EDEDED]">{result.ppmLsl.toFixed(1)}</span>
                  <span className="text-[#737373]">{lang === 'zh' ? '总计 PPM (整体)' : 'Total PPM (Overall)'}</span>
                  <span className="text-right font-semibold text-[#C4922A]">{result.ppmTotal.toFixed(1)}</span>
                  <span className="text-[#737373]">{lang === 'zh' ? '预期良率 (组内)' : 'Expected Yield (Within)'}</span>
                  <span className="text-right text-[#3E9B68]">{result.expectedYieldWithin.toFixed(2)}%</span>
                  <span className="text-[#737373]">{lang === 'zh' ? '预期良率 (整体)' : 'Expected Yield (Overall)'}</span>
                  <span className="text-right text-[#3E9B68]">{result.expectedYieldOverall.toFixed(2)}%</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-xs">
                <h4 className="mb-3 font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '正态性检验 (Jarque-Bera)' : 'Normality Check (Jarque-Bera)'}
                </h4>
                <div className="grid grid-cols-2 gap-y-2 tabular-nums">
                  <span className="text-[#737373]">{lang === 'zh' ? '偏度 (Skewness)' : 'Skewness'}</span>
                  <span className="text-right text-[#EDEDED]">{result.normality.skewness.toFixed(4)}</span>
                  <span className="text-[#737373]">{lang === 'zh' ? '超额峰度 (Kurtosis)' : 'Excess Kurtosis'}</span>
                  <span className="text-right text-[#EDEDED]">{result.normality.kurtosis.toFixed(4)}</span>
                  <span className="text-[#737373]">JB Statistic</span>
                  <span className="text-right text-[#EDEDED]">{result.normality.jbStat.toFixed(4)}</span>
                  <span className="text-[#737373]">p-value</span>
                  <span className="text-right text-[#EDEDED]">{result.normality.pValue.toFixed(4)}</span>
                  <span className="text-[#737373]">{lang === 'zh' ? '正态判定 (α=0.05)' : 'Conclusion (α=0.05)'}</span>
                  <span
                    className={`flex items-center justify-end gap-1 font-medium ${
                      result.normality.isNormal ? 'text-[#3E9B68]' : 'text-[#C4922A]'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {result.normality.isNormal
                      ? lang === 'zh' ? '服从正态分布' : 'Normal'
                      : lang === 'zh' ? '偏离正态' : 'Non-normal'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
