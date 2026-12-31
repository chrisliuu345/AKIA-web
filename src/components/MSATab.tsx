import React, { useEffect, useState } from 'react';
import { CheckCircle2, Link2, Play, RotateCcw } from 'lucide-react';
import {
  createSampleAttributeData,
  createSampleGageRRData,
  type AttributeAgreementResult,
  type AttributeRow,
  type GageRRObservation,
  type GageRRResult,
} from '../analysis/advancedStats';
import {
  buildMsaSnapshot,
  type MsaConclusionSnapshot,
  type QualityCharacteristic,
} from '../analysis/qualityClosure';
import {
  DEFAULT_BRIDGE_CONFIG,
  runAttributeMsaContract,
  runGageRRContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { GageRRBarCanvas } from './AdvancedCharts';
import { NumberInput } from './NumberInput';

interface MSATabProps {
  bridgeConfig?: BridgeConfig;
  characteristics?: QualityCharacteristic[];
  onBindMsaToCharacteristic?: (charId: string, msa: MsaConclusionSnapshot) => void;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const MSATab: React.FC<MSATabProps> = ({
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  characteristics = [],
  onBindMsaToCharacteristic,
  lang,
  onHistoryRecord,
}) => {
  const [subMode, setSubMode] = useState<'gage_rr' | 'attribute'>('gage_rr');
  const [targetCharId, setTargetCharId] = useState<string>(characteristics[0]?.id ?? '');
  const [observations, setObservations] = useState<GageRRObservation[]>(() => createSampleGageRRData());
  const [toleranceText, setToleranceText] = useState('2.5');
  const [grrResult, setGrrResult] = useState<GageRRResult | null>(null);

  const [attrRows, setAttrRows] = useState<AttributeRow[]>(() => createSampleAttributeData());
  const [attrResult, setAttrResult] = useState<AttributeAgreementResult | null>(null);

  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (characteristics.length > 0 && !characteristics.some((c) => c.id === targetCharId)) {
      setTargetCharId(characteristics[0].id);
    }
  }, [characteristics, targetCharId]);

  const runGage = async (obsList = observations, tolStr = toleranceText) => {
    try {
      const tol = tolStr.trim() === '' ? null : Number(tolStr);
      const { data, meta } = await runGageRRContract(
        { observations: obsList, tolerance: tol !== null && Number.isFinite(tol) ? tol : null },
        bridgeConfig,
      );
      setGrrResult(data);
      setExecMeta(meta);
      setError(null);
      onHistoryRecord?.(
        'MSA Gage R&R',
        `%SV ${data.pctStudyVar.gageRR.toFixed(1)}% · ndc ${data.ndc}`,
      );
    } catch (err: any) {
      setError(err?.message ?? (lang === 'zh' ? 'Gage R&R 分析失败' : 'Gage R&R analysis failed'));
    }
  };

  const runAttr = async (rows = attrRows) => {
    try {
      const { data, meta } = await runAttributeMsaContract({ rows }, bridgeConfig);
      setAttrResult(data);
      setExecMeta(meta);
      setError(null);
      onHistoryRecord?.('MSA Kappa', `κ ${data.kappaVsStd.toFixed(3)}`);
    } catch (err: any) {
      setError(err?.message ?? (lang === 'zh' ? '属性一致性分析失败' : 'Attribute MSA failed'));
    }
  };

  useEffect(() => {
    if (subMode === 'gage_rr') {
      void runGage();
    } else {
      void runAttr();
    }
  }, [subMode, bridgeConfig.mode, bridgeConfig.baseUrl]);

  const verdictStyle = (v: 'acceptable' | 'marginal' | 'unacceptable') =>
    v === 'acceptable'
      ? 'border-[#3E9B68]/45 bg-[#3E9B68]/12 text-[#3E9B68]'
      : v === 'marginal'
        ? 'border-[#C4922A]/45 bg-[#C4922A]/12 text-[#E5B85C]'
        : 'border-[#E00000]/45 bg-[#E00000]/12 text-[#FF7B7B]';

  const toggleAttrCell = (idx: number, key: 'standard' | 'a1' | 'a2' | 'b1' | 'b2') => {
    const next = attrRows.map((r, i) =>
      i === idx ? { ...r, [key]: r[key] === 'PASS' ? ('FAIL' as const) : ('PASS' as const) } : r,
    );
    setAttrRows(next);
    void runAttr(next);
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'MSA 测量系统分析' : 'MSA — Measurement System Analysis'}
          </h2>
          <p className="text-xs text-[#737373]">
            {lang === 'zh'
              ? 'AIAG MSA 第四版标准 · 交叉方差分析 (Crossed ANOVA Gage R&R) 与属性一致性 Kappa'
              : 'AIAG MSA 4th Ed · Crossed Two-Way ANOVA Gage R&R & Attribute Agreement Kappa'}
            {execMeta && execMeta.source !== 'standalone' && (
              <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#333333] bg-[#1C1C1C] p-0.5 text-xs">
            <button
              onClick={() => setSubMode('gage_rr')}
              className={`rounded-md px-3 py-1 ${
                subMode === 'gage_rr' ? 'bg-[#2A2A2A] font-medium text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              {lang === 'zh' ? '计量型 Gage R&R' : 'Variable Gage R&R'}
            </button>
            <button
              onClick={() => setSubMode('attribute')}
              className={`rounded-md px-3 py-1 ${
                subMode === 'attribute' ? 'bg-[#2A2A2A] font-medium text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              {lang === 'zh' ? '计数型属性一致 (Kappa)' : 'Attribute Kappa'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-2.5 text-xs text-[#FF8080]">
          {error}
        </div>
      )}

      {subMode === 'gage_rr' ? (
        <div className="space-y-4">
          {/* Control Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#A3A3A3]">
                  {lang === 'zh' ? '公差带宽 (USL-LSL):' : 'Spec Tolerance (USL-LSL):'}
                </span>
                <NumberInput
                  min={0.01}
                  step={0.1}
                  compact
                  value={toleranceText}
                  onValueChange={setToleranceText}
                  className="w-24"
                />
              </div>
              {grrResult && (
                <span className="text-[#737373] tabular-nums">
                  {lang === 'zh'
                    ? `${grrResult.parts} 零件 × ${grrResult.operators} 测量员 × ${grrResult.trials} 重复 (${grrResult.totalObs} 读数)`
                    : `${grrResult.parts} Parts × ${grrResult.operators} Ops × ${grrResult.trials} Trials (${grrResult.totalObs} obs)`}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {grrResult && onBindMsaToCharacteristic && characteristics.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={targetCharId}
                    onChange={(e) => setTargetCharId(e.target.value)}
                    className="rounded-lg border border-[#333333] bg-[#141414] px-2 py-1.5 text-xs text-[#EDEDED]"
                  >
                    {characteristics.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!targetCharId) return;
                      onBindMsaToCharacteristic(targetCharId, buildMsaSnapshot(grrResult));
                    }}
                    className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#4F73DC]/50 bg-[#1E2436] px-3 py-1.5 text-xs text-[#8EABEA] hover:border-[#4F73DC]"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '绑定结论至特性' : 'Bind to Characteristic'}</span>
                  </button>
                </div>
              )}
              <button
                onClick={() => {
                  const fresh = createSampleGageRRData();
                  setObservations(fresh);
                  setToleranceText('2.5');
                  void runGage(fresh, '2.5');
                }}
                className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '重置示例' : 'Reset Sample'}</span>
              </button>
              <button
                onClick={() => void runGage()}
                className="akia-btn-primary flex items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3.5 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '重新计算' : 'Run ANOVA'}</span>
              </button>
            </div>
          </div>

          {grrResult && (
            <>
              {/* Verdict + KPIs */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">%StudyVar (Gage R&amp;R)</div>
                  <div className="mt-1 text-2xl font-semibold text-[#8EABEA] tabular-nums">
                    {grrResult.pctStudyVar.gageRR.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">%Contribution (GRR)</div>
                  <div className="mt-1 text-2xl font-semibold text-[#EDEDED] tabular-nums">
                    {grrResult.pctContribution.gageRR.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '%公差占比 (%Tol)' : '%Tolerance'}
                  </div>
                  <div className="mt-1 text-2xl font-semibold text-[#EDEDED] tabular-nums">
                    {grrResult.pctTolerance !== null ? `${grrResult.pctTolerance.toFixed(2)}%` : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '可区分类别数 (ndc)' : 'Distinct Categories (ndc)'}
                  </div>
                  <div
                    className={`mt-1 text-2xl font-semibold tabular-nums ${
                      grrResult.ndc >= 5 ? 'text-[#3E9B68]' : 'text-[#C4922A]'
                    }`}
                  >
                    {grrResult.ndc}
                  </div>
                </div>
                <div className={`flex flex-col justify-center rounded-xl border p-3.5 ${verdictStyle(grrResult.verdict)}`}>
                  <div className="text-[11px] opacity-80">
                    {lang === 'zh' ? 'AIAG 综合判定' : 'AIAG Verdict'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{lang === 'zh' ? grrResult.verdictZh : grrResult.verdictEn}</span>
                  </div>
                </div>
              </div>

              {/* Variance Components Chart & ANOVA Table */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#EDEDED]">
                      {lang === 'zh' ? '变异分量占比对比 (%Contribution vs %StudyVar)' : 'Variance Components Breakdown'}
                    </span>
                    <span className="text-[11px] text-[#737373]">
                      {grrResult.interactionPooled
                        ? lang === 'zh'
                          ? 'P×O 不显著，已合并入重复性'
                          : 'P×O pooled into Repeatability'
                        : lang === 'zh'
                          ? '保留 P×O 交互项'
                          : 'P×O interaction retained'}
                    </span>
                  </div>
                  <GageRRBarCanvas result={grrResult} lang={lang} height={240} />
                </div>

                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                    {lang === 'zh' ? '双因素方差分析表 (Two-Way ANOVA)' : 'Two-Way ANOVA Table'}
                  </div>
                  <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                        <tr>
                          <th className="px-3 py-2">{lang === 'zh' ? '来源' : 'Source'}</th>
                          <th className="px-2 py-2 text-right">DF</th>
                          <th className="px-2 py-2 text-right">SS</th>
                          <th className="px-2 py-2 text-right">MS</th>
                          <th className="px-2 py-2 text-right">F</th>
                          <th className="px-2 py-2 text-right">P</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222222]">
                        {grrResult.anova.map((row) => (
                          <tr key={row.source} className="hover:bg-[#1C1C1C]">
                            <td className="px-3 py-2 font-medium text-[#EDEDED]">
                              {lang === 'zh' ? row.sourceZh : row.source}
                            </td>
                            <td className="px-2 py-2 text-right text-[#A3A3A3]">{row.df}</td>
                            <td className="px-2 py-2 text-right text-[#D4D4D4]">{row.ss.toFixed(5)}</td>
                            <td className="px-2 py-2 text-right text-[#D4D4D4]">
                              {row.ms > 0 ? row.ms.toFixed(5) : '—'}
                            </td>
                            <td className="px-2 py-2 text-right text-[#8EABEA]">
                              {row.f !== null ? row.f.toFixed(2) : '—'}
                            </td>
                            <td className="px-2 py-2 text-right text-[#A3A3A3]">
                              {row.p !== null ? row.p.toFixed(4) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {attrResult && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">Cohen&apos;s Kappa (κ)</div>
                <div className="mt-1 text-2xl font-semibold text-[#8EABEA] tabular-nums">
                  {attrResult.kappaVsStd.toFixed(3)}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '检验员 A 内部一致' : 'Within Appraiser A'}
                </div>
                <div className="mt-1 text-2xl font-semibold text-[#EDEDED] tabular-nums">
                  {attrResult.withinAppraiserA.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '检验员 B 内部一致' : 'Within Appraiser B'}
                </div>
                <div className="mt-1 text-2xl font-semibold text-[#EDEDED] tabular-nums">
                  {attrResult.withinAppraiserB.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '全员与标准一致' : 'All vs Standard'}
                </div>
                <div className="mt-1 text-2xl font-semibold text-[#3E9B68] tabular-nums">
                  {attrResult.allVsStandard.toFixed(1)}%
                </div>
              </div>
              <div className={`flex flex-col justify-center rounded-xl border p-3.5 ${verdictStyle(attrResult.verdict)}`}>
                <div className="text-[11px] opacity-80">{lang === 'zh' ? '一致性判定' : 'Kappa Verdict'}</div>
                <div className="mt-1 text-xs font-semibold">
                  {lang === 'zh' ? attrResult.verdictZh : attrResult.verdictEn}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-medium text-[#EDEDED]">
                {lang === 'zh'
                  ? '盲测属性检验记录（点击 PASS / FAIL 单元格实时重算 Kappa）'
                  : 'Blind Attribute Inspection Table (click any PASS/FAIL badge to recalculate)'}
              </span>
              <button
                onClick={() => {
                  const fresh = createSampleAttributeData();
                  setAttrRows(fresh);
                  void runAttr(fresh);
                }}
                className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{lang === 'zh' ? '重置' : 'Reset'}</span>
              </button>
            </div>
            <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
              <table className="w-full text-center text-xs">
                <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                  <tr>
                    <th className="px-3 py-2 text-left">{lang === 'zh' ? '样本编号' : 'Sample'}</th>
                    <th className="px-2 py-2">{lang === 'zh' ? '基准标准' : 'Standard'}</th>
                    <th className="px-2 py-2">Appraiser A #1</th>
                    <th className="px-2 py-2">Appraiser A #2</th>
                    <th className="px-2 py-2">Appraiser B #1</th>
                    <th className="px-2 py-2">Appraiser B #2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]">
                  {attrRows.map((row, idx) => (
                    <tr key={row.part} className="hover:bg-[#1C1C1C]">
                      <td className="px-3 py-1.5 text-left font-mono text-[#EDEDED]">{row.part}</td>
                      {(['standard', 'a1', 'a2', 'b1', 'b2'] as const).map((colKey) => {
                        const val = row[colKey];
                        const mismatch = colKey !== 'standard' && val !== row.standard;
                        return (
                          <td key={colKey} className="px-2 py-1.5">
                            <button
                              type="button"
                              onClick={() => toggleAttrCell(idx, colKey)}
                              className={`min-w-[54px] rounded border px-2 py-0.5 text-[11px] font-medium ${
                                val === 'PASS'
                                  ? 'border-[#3E9B68]/45 bg-[#3E9B68]/15 text-[#3E9B68]'
                                  : 'border-[#E00000]/45 bg-[#E00000]/15 text-[#FF7B7B]'
                              } ${mismatch ? 'ring-1 ring-[#C4922A]' : ''}`}
                            >
                              {val}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
