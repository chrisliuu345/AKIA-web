import React, { useEffect, useState } from 'react';
import { Award, RotateCcw } from 'lucide-react';
import {
  createSampleDOEDesign,
  type DOEFactor,
  type DOEResult,
  type DOERun,
} from '../analysis/advancedStats';
import {
  DEFAULT_BRIDGE_CONFIG,
  runDoeContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { DOEParetoCanvas } from './AdvancedCharts';
import { NumberInput } from './NumberInput';

interface DOETabProps {
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const DOETab: React.FC<DOETabProps> = ({
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onHistoryRecord,
}) => {
  const [factorCount, setFactorCount] = useState<2 | 3>(3);
  const [goal, setGoal] = useState<'maximize' | 'minimize'>('maximize');
  const initial = createSampleDOEDesign(3);
  const [factors, setFactors] = useState<DOEFactor[]>(initial.factors);
  const [runs, setRuns] = useState<DOERun[]>(initial.runs);
  const [result, setResult] = useState<DOEResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const switchDesign = (k: 2 | 3) => {
    setFactorCount(k);
    const next = createSampleDOEDesign(k);
    setFactors(next.factors);
    setRuns(next.runs);
  };

  useEffect(() => {
    let active = true;
    const execute = async () => {
      try {
        const { data, meta } = await runDoeContract({ factors, runs, goal }, bridgeConfig);
        if (!active) return;
        setResult(data);
        setExecMeta(meta);
        setError(null);
        const top = data.effects[0];
        if (top) {
          onHistoryRecord?.(`DOE 2^${factorCount}`, `Top ${top.term} (${top.pctContribution.toFixed(0)}%)`);
        }
      } catch (err: any) {
        if (!active) return;
        setError(err?.message ?? (lang === 'zh' ? 'DOE 实验分析失败' : 'DOE analysis failed'));
      }
    };
    void execute();
    return () => {
      active = false;
    };
  }, [factors, runs, goal, bridgeConfig]);

  const updateRunResponse = (idx: number, val: string) => {
    const n = Number(val);
    setRuns((prev) => prev.map((r, i) => (i === idx ? { ...r, response: Number.isFinite(n) ? n : 0 } : r)));
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'DOE 2ᵏ 全因子实验设计与效应分析' : 'DOE — 2ᵏ Full Factorial Design & Effects'}
          </h2>
          <p className="text-xs text-[#737373]">
            {lang === 'zh'
              ? '自动生成 Yates 正交设计矩阵 · 计算主效应、交互效应、贡献率与最优工艺参数组合'
              : 'Yates-ordered orthogonal matrix · Main effects, interactions, % contribution & optimal settings'}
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
              onClick={() => switchDesign(2)}
              className={`rounded-md px-2.5 py-1 ${
                factorCount === 2 ? 'bg-[#2A2A2A] font-medium text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              2² (4 {lang === 'zh' ? '组' : 'runs'})
            </button>
            <button
              onClick={() => switchDesign(3)}
              className={`rounded-md px-2.5 py-1 ${
                factorCount === 3 ? 'bg-[#2A2A2A] font-medium text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              2³ (8 {lang === 'zh' ? '组' : 'runs'})
            </button>
          </div>

          <div className="flex rounded-lg border border-[#333333] bg-[#1C1C1C] p-0.5 text-xs">
            <button
              onClick={() => setGoal('maximize')}
              className={`rounded-md px-2.5 py-1 ${
                goal === 'maximize' ? 'bg-[#2A2A2A] font-medium text-[#3E9B68]' : 'text-[#A3A3A3]'
              }`}
            >
              {lang === 'zh' ? '望大 (Maximize)' : 'Maximize'}
            </button>
            <button
              onClick={() => setGoal('minimize')}
              className={`rounded-md px-2.5 py-1 ${
                goal === 'minimize' ? 'bg-[#2A2A2A] font-medium text-[#8EABEA]' : 'text-[#A3A3A3]'
              }`}
            >
              {lang === 'zh' ? '望小 (Minimize)' : 'Minimize'}
            </button>
          </div>

          <button
            onClick={() => switchDesign(factorCount)}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '重置示例' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-2.5 text-xs text-[#FF8080]">
          {error}
        </div>
      )}

      {/* Optimal Recommendation Banner */}
      {result && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#3E9B68]/40 bg-[#1B2922] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-[#3E9B68]" />
            <div>
              <div className="text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '推荐最优工艺因子组合' : 'Recommended Optimal Factor Setting'}
              </div>
              <div className="mt-0.5 flex flex-wrap gap-2 text-xs text-[#D4D4D4]">
                {result.optimalSetting.settings.map((s) => (
                  <span
                    key={s.code}
                    className="rounded border border-[#3E9B68]/40 bg-[#141414] px-2 py-0.5 font-mono text-[11px]"
                  >
                    {s.code} ({s.level === 1 ? '+1' : '-1'}): <strong className="text-[#3E9B68]">{s.label}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#A3A3A3]">
              {lang === 'zh' ? '最优实测响应值 Y' : 'Optimal Response Y'}
            </div>
            <div className="text-2xl font-semibold text-[#3E9B68] tabular-nums">
              {result.optimalSetting.predictedResponse.toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Main Split: Design Matrix + Pareto Effects */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Editable Orthogonal Matrix */}
        <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
          <div className="mb-2.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[#EDEDED]">
              {lang === 'zh' ? '正交试验矩阵与响应值 Y（可直接修改响应值实时重算）' : 'Orthogonal Run Matrix & Editable Response Y'}
            </span>
            {result && (
              <span className="font-mono text-[#737373] tabular-nums">
                Mean Y = {result.grandMean.toFixed(2)}
              </span>
            )}
          </div>
          <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
            <table className="w-full text-center text-xs tabular-nums">
              <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                <tr>
                  <th className="px-2.5 py-2">Run</th>
                  {factors.map((f) => (
                    <th key={f.code} className="px-2.5 py-2">
                      <div>{f.code}</div>
                      <div className="text-[10px] font-normal text-[#737373]">{f.low} / {f.high}</div>
                    </th>
                  ))}
                  <th className="px-2.5 py-2">{lang === 'zh' ? '响应值 Y' : 'Response Y'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]">
                {runs.map((run, idx) => (
                  <tr key={run.runOrder} className="hover:bg-[#1C1C1C]">
                    <td className="px-2.5 py-1.5 font-mono text-[#737373]">#{run.runOrder}</td>
                    {factors.map((f) => {
                      const lv = run.levels[f.code];
                      return (
                        <td key={f.code} className="px-2.5 py-1.5">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] ${
                              lv === 1
                                ? 'bg-[#4F73DC]/18 text-[#8EABEA]'
                                : 'bg-[#2A2A2A] text-[#A3A3A3]'
                            }`}
                          >
                            {lv === 1 ? `+1 (${f.high})` : `-1 (${f.low})`}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-2.5 py-1.5">
                      <NumberInput
                        step={0.5}
                        compact
                        align="center"
                        value={run.response}
                        onValueChange={(v) => updateRunResponse(idx, v)}
                        className="w-24"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pareto Chart + Effects Table */}
        {result && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '因子主效应与交互效应 Pareto 排序图' : 'Pareto Chart of Main & Interaction Effects'}
              </div>
              <DOEParetoCanvas result={result} lang={lang} height={220} />
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '效应量与方差贡献率明细' : 'Effects & % Contribution Summary'}
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                    <tr>
                      <th className="px-3 py-2">{lang === 'zh' ? '效应项' : 'Term'}</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '效应值' : 'Effect'}</th>
                      <th className="px-3 py-2 text-right">SS</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '贡献率' : '% Contrib'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]">
                    {result.effects.map((ef) => (
                      <tr key={ef.term} className="hover:bg-[#1C1C1C]">
                        <td className="px-3 py-1.5 font-mono text-[#EDEDED]">{ef.term}</td>
                        <td
                          className={`px-3 py-1.5 text-right font-medium ${
                            ef.effect >= 0 ? 'text-[#8EABEA]' : 'text-[#E5B85C]'
                          }`}
                        >
                          {ef.effect >= 0 ? '+' : ''}
                          {ef.effect.toFixed(3)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-[#A3A3A3]">{ef.ss.toFixed(2)}</td>
                        <td className="px-3 py-1.5 text-right text-[#3E9B68]">
                          {ef.pctContribution.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
