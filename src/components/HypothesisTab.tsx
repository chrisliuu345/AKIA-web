import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, RotateCcw } from 'lucide-react';
import type { HypothesisResult, HypothesisTestType } from '../analysis/advancedStats';
import {
  DEFAULT_BRIDGE_CONFIG,
  runHypothesisContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { extractNumericSeries, type DataTable } from '../lib/dataLoader';
import { NumberInput } from './NumberInput';

interface HypothesisTabProps {
  table: DataTable;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

const SAMPLE_GROUP_A = '10.02, 9.98, 10.05, 10.01, 9.96, 10.04, 10.00, 9.99, 10.03, 10.01';
const SAMPLE_GROUP_B = '10.12, 10.09, 10.15, 10.08, 10.11, 10.14, 10.07, 10.13, 10.10, 10.12';
const SAMPLE_GROUP_C = '9.94, 9.91, 9.96, 9.93, 9.95, 9.90, 9.92, 9.97, 9.93, 9.94';

function parseSeriesText(raw: string): number[] {
  return raw
    .split(/[\s,，;；\n]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

export const HypothesisTab: React.FC<HypothesisTabProps> = ({
  table,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onHistoryRecord,
}) => {
  const [testType, setTestType] = useState<HypothesisTestType>('two_sample_t');
  const [alpha, setAlpha] = useState(0.05);
  const [mu0, setMu0] = useState('10.0');
  const [selectedCol, setSelectedCol] = useState<string>(table.numericColumns[0] ?? '');
  const [groupAText, setGroupAText] = useState(SAMPLE_GROUP_A);
  const [groupBText, setGroupBText] = useState(SAMPLE_GROUP_B);
  const [groupCText, setGroupCText] = useState(SAMPLE_GROUP_C);

  const [result, setResult] = useState<HypothesisResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!table.numericColumns.includes(selectedCol)) {
      setSelectedCol(table.numericColumns[0] ?? '');
    }
  }, [table, selectedCol]);

  const runTest = async () => {
    try {
      let resp;
      if (testType === 'one_sample_t') {
        const vals = selectedCol ? extractNumericSeries(table, selectedCol) : parseSeriesText(groupAText);
        resp = await runHypothesisContract(
          {
            testType: 'one_sample_t',
            values: vals,
            mu0: Number(mu0) || 0,
            alpha,
            name: selectedCol || 'Sample',
          },
          bridgeConfig,
        );
      } else if (testType === 'two_sample_t') {
        resp = await runHypothesisContract(
          {
            testType: 'two_sample_t',
            groupA: parseSeriesText(groupAText),
            groupB: parseSeriesText(groupBText),
            alpha,
            nameA: lang === 'zh' ? '方案 A (现状)' : 'Group A (Baseline)',
            nameB: lang === 'zh' ? '方案 B (改善后)' : 'Group B (Improved)',
          },
          bridgeConfig,
        );
      } else {
        resp = await runHypothesisContract(
          {
            testType: 'one_way_anova',
            groups: [
              { name: lang === 'zh' ? '机台 #1' : 'Machine #1', values: parseSeriesText(groupAText) },
              { name: lang === 'zh' ? '机台 #2' : 'Machine #2', values: parseSeriesText(groupBText) },
              { name: lang === 'zh' ? '机台 #3' : 'Machine #3', values: parseSeriesText(groupCText) },
            ],
            alpha,
          },
          bridgeConfig,
        );
      }
      setResult(resp.data);
      setExecMeta(resp.meta);
      setError(null);
      onHistoryRecord?.(
        testType === 'one_way_anova' ? 'ANOVA' : 't-Test',
        `p=${resp.data.pValue < 0.001 ? '<0.001' : resp.data.pValue.toFixed(4)}`,
      );
    } catch (err: any) {
      setError(err?.message ?? (lang === 'zh' ? '假设检验计算失败' : 'Hypothesis test failed'));
    }
  };

  useEffect(() => {
    void runTest();
  }, [testType, bridgeConfig.mode, bridgeConfig.baseUrl]);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left Config */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[300px] lg:border-r lg:border-b-0">
        <div className="mb-3 text-xs font-medium tracking-wider text-[#A3A3A3] uppercase">
          {lang === 'zh' ? '假设检验参数' : 'Hypothesis Test Setup'}
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '检验方法' : 'Test Method'}
            </label>
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value as HypothesisTestType)}
              className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
            >
              <option value="one_sample_t">
                {lang === 'zh' ? '单样本 t 检验 (One-Sample t)' : 'One-Sample t-Test'}
              </option>
              <option value="two_sample_t">
                {lang === 'zh' ? '双样本 Welch t 检验 (Two-Sample t)' : 'Two-Sample Welch t-Test'}
              </option>
              <option value="one_way_anova">
                {lang === 'zh' ? '单因素方差分析 (One-Way ANOVA)' : 'One-Way ANOVA'}
              </option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '显著性水平 α' : 'Alpha (α)'}
              </label>
              <NumberInput
                min={0.001}
                max={0.2}
                step={0.01}
                value={alpha}
                onValueChange={(v) => setAlpha(Math.max(0.001, Math.min(0.2, Number(v) || 0.05)))}
              />
            </div>
            {testType === 'one_sample_t' && (
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '目标均值 μ₀' : 'Hypothesized μ₀'}
                </label>
                <NumberInput step={0.1} value={mu0} onValueChange={setMu0} />
              </div>
            )}
          </div>

          {testType === 'one_sample_t' ? (
            <div>
              <label className="mb-1 block text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '选择当前工作表数值列' : 'Active Dataset Column'}
              </label>
              <select
                value={selectedCol}
                onChange={(e) => setSelectedCol(e.target.value)}
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
              >
                {table.numericColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {testType === 'one_way_anova'
                    ? lang === 'zh'
                      ? '第 1 组数据 (机台 #1)'
                      : 'Group 1 (Machine #1)'
                    : lang === 'zh'
                      ? '样本组 A (逗号或空格分隔)'
                      : 'Group A (comma/space separated)'}
                </label>
                <textarea
                  rows={3}
                  value={groupAText}
                  onChange={(e) => setGroupAText(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2 font-mono text-[11px] text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {testType === 'one_way_anova'
                    ? lang === 'zh'
                      ? '第 2 组数据 (机台 #2)'
                      : 'Group 2 (Machine #2)'
                    : lang === 'zh'
                      ? '样本组 B'
                      : 'Group B'}
                </label>
                <textarea
                  rows={3}
                  value={groupBText}
                  onChange={(e) => setGroupBText(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2 font-mono text-[11px] text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
              </div>
              {testType === 'one_way_anova' && (
                <div>
                  <label className="mb-1 block text-xs text-[#A3A3A3]">
                    {lang === 'zh' ? '第 3 组数据 (机台 #3)' : 'Group 3 (Machine #3)'}
                  </label>
                  <textarea
                    rows={3}
                    value={groupCText}
                    onChange={(e) => setGroupCText(e.target.value)}
                    className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2 font-mono text-[11px] text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => void runTest()}
              className="akia-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{lang === 'zh' ? '执行检验' : 'Run Test'}</span>
            </button>
            <button
              onClick={() => {
                setGroupAText(SAMPLE_GROUP_A);
                setGroupBText(SAMPLE_GROUP_B);
                setGroupCText(SAMPLE_GROUP_C);
                setAlpha(0.05);
                setMu0('10.0');
              }}
              className="akia-btn-secondary rounded-[9px] border border-[#333333] bg-[#242424] px-2.5 py-2 text-xs text-[#A3A3A3] hover:text-[#EDEDED]"
              title={lang === 'zh' ? '重置示例数据' : 'Reset samples'}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {testType === 'one_sample_t'
                    ? lang === 'zh'
                      ? '单样本 t 检验结果'
                      : 'One-Sample t-Test Report'
                    : testType === 'two_sample_t'
                      ? lang === 'zh'
                        ? '双样本 Welch t 检验结果'
                        : 'Two-Sample Welch t-Test Report'
                      : lang === 'zh'
                        ? '单因素方差分析 (One-Way ANOVA)'
                        : 'One-Way ANOVA Report'}
                </h3>
                <div className="text-xs text-[#737373]">
                  α = {result.alpha} · df = {result.df1}
                  {result.df2 !== undefined ? `, ${result.df2}` : ''}
                  {execMeta && execMeta.source !== 'standalone' && (
                    <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                      · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
                    </span>
                  )}
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  result.rejectH0
                    ? 'border-[#E00000]/45 bg-[#E00000]/12 text-[#FF7B7B]'
                    : 'border-[#3E9B68]/45 bg-[#3E9B68]/12 text-[#3E9B68]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {result.rejectH0
                  ? lang === 'zh'
                    ? '存在显著差异 (Reject H₀)'
                    : 'Significant (Reject H₀)'
                  : lang === 'zh'
                    ? '无显著差异 (Keep H₀)'
                    : 'Not Significant'}
              </span>
            </div>

            {/* Key Metrics */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? `检验统计量 (${result.statisticName})` : `Statistic (${result.statisticName})`}
                </div>
                <div className="mt-1 text-2xl font-semibold text-[#EDEDED] tabular-nums">
                  {result.statistic.toFixed(4)}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">p-value</div>
                <div
                  className={`mt-1 text-2xl font-semibold tabular-nums ${
                    result.rejectH0 ? 'text-[#FF7B7B]' : 'text-[#3E9B68]'
                  }`}
                >
                  {result.pValue < 0.0001 ? '< 0.0001' : result.pValue.toFixed(4)}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">{result.effectSizeLabel}</div>
                <div className="mt-1 text-2xl font-semibold text-[#8EABEA] tabular-nums">
                  {result.effectSize.toFixed(3)}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {result.ciDiff
                    ? lang === 'zh'
                      ? `${Math.round((1 - result.alpha) * 100)}% 差值置信区间`
                      : `${Math.round((1 - result.alpha) * 100)}% CI of Diff`
                    : lang === 'zh'
                      ? '自由度 (df)'
                      : 'Degrees of Freedom'}
                </div>
                <div className="mt-1 text-sm font-semibold text-[#EDEDED] tabular-nums">
                  {result.ciDiff
                    ? `[${result.ciDiff[0].toFixed(4)}, ${result.ciDiff[1].toFixed(4)}]`
                    : `${result.df1} / ${result.df2 ?? ''}`}
                </div>
              </div>
            </div>

            {/* Plain-language Conclusion */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] px-4 py-3 text-xs text-[#EDEDED]">
              {lang === 'zh' ? result.conclusionZh : result.conclusionEn}
            </div>

            {/* Group Summary Table */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '分组描述性统计与均值置信区间' : 'Group Descriptive Statistics & Mean CI'}
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                    <tr>
                      <th className="px-3 py-2">{lang === 'zh' ? '组别' : 'Group'}</th>
                      <th className="px-3 py-2 text-right">N</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '均值' : 'Mean'}</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '标准差' : 'Std Dev'}</th>
                      <th className="px-3 py-2 text-right">CI Low</th>
                      <th className="px-3 py-2 text-right">CI High</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]">
                    {result.groups.map((g) => (
                      <tr key={g.name} className="hover:bg-[#1C1C1C]">
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">{g.name}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{g.n}</td>
                        <td className="px-3 py-2 text-right text-[#8EABEA]">{g.mean.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right text-[#D4D4D4]">{g.std.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{g.ciLow.toFixed(4)}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{g.ciHigh.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {result.anovaTable && (
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '方差分析表 (ANOVA Table)' : 'ANOVA Table'}
                </div>
                <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                      <tr>
                        <th className="px-3 py-2">{lang === 'zh' ? '变异来源' : 'Source'}</th>
                        <th className="px-3 py-2 text-right">DF</th>
                        <th className="px-3 py-2 text-right">SS</th>
                        <th className="px-3 py-2 text-right">MS</th>
                        <th className="px-3 py-2 text-right">F</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]">
                      <tr>
                        <td className="px-3 py-2 text-[#EDEDED]">{lang === 'zh' ? '组间 (Between)' : 'Between'}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{result.anovaTable.dfBetween}</td>
                        <td className="px-3 py-2 text-right">{result.anovaTable.ssBetween.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right">{result.anovaTable.msBetween.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right text-[#8EABEA]">{result.statistic.toFixed(4)}</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-[#EDEDED]">{lang === 'zh' ? '组内误差 (Within)' : 'Within'}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{result.anovaTable.dfWithin}</td>
                        <td className="px-3 py-2 text-right">{result.anovaTable.ssWithin.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right">{result.anovaTable.msWithin.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right text-[#737373]">—</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">{lang === 'zh' ? '总计 (Total)' : 'Total'}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">
                          {result.anovaTable.dfBetween + result.anovaTable.dfWithin}
                        </td>
                        <td className="px-3 py-2 text-right">{result.anovaTable.ssTotal.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right text-[#737373]">—</td>
                        <td className="px-3 py-2 text-right text-[#737373]">—</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
