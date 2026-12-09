import React, { useEffect, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import {
  createSampleWeibullFailures,
  type WeibullResult,
} from '../analysis/advancedStats';
import {
  DEFAULT_BRIDGE_CONFIG,
  runWeibullContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { WeibullSurvivalCanvas } from './AdvancedCharts';
import { NumberInput } from './NumberInput';

interface ReliabilityTabProps {
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const ReliabilityTab: React.FC<ReliabilityTabProps> = ({
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onHistoryRecord,
}) => {
  const [timesText, setTimesText] = useState(() => createSampleWeibullFailures().join(', '));
  const [missionTime, setMissionTime] = useState(500);
  const [result, setResult] = useState<WeibullResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async (raw = timesText) => {
    try {
      const failureTimes = raw
        .split(/[\s,，;；\n]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      const { data, meta } = await runWeibullContract({ failureTimes }, bridgeConfig);
      setResult(data);
      setExecMeta(meta);
      setError(null);
      onHistoryRecord?.('Weibull', `β=${data.beta.toFixed(2)} · MTBF ${data.mtbf.toFixed(0)}`);
    } catch (err: any) {
      setError(err?.message ?? (lang === 'zh' ? 'Weibull 可靠性分析失败' : 'Weibull analysis failed'));
    }
  };

  useEffect(() => {
    void runAnalysis();
  }, [bridgeConfig.mode, bridgeConfig.baseUrl]);

  const missionReliability =
    result && missionTime >= 0
      ? Math.exp(-Math.pow(missionTime / result.eta, result.beta))
      : null;

  const modeBadgeCls = (m: WeibullResult['failureMode']) =>
    m === 'infant'
      ? 'border-[#E00000]/45 bg-[#E00000]/12 text-[#FF7B7B]'
      : m === 'random'
        ? 'border-[#4F73DC]/45 bg-[#4F73DC]/12 text-[#8EABEA]'
        : 'border-[#C4922A]/45 bg-[#C4922A]/12 text-[#E5B85C]';

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left Input */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[290px] lg:border-r lg:border-b-0">
        <div className="mb-3 text-xs font-medium tracking-wider text-[#A3A3A3] uppercase">
          {lang === 'zh' ? 'Weibull 寿命测试参数' : 'Weibull Life Test Setup'}
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '失效时间序列 (小时/循环次数)' : 'Failure Times (hours / cycles)'}
            </label>
            <textarea
              rows={5}
              value={timesText}
              onChange={(e) => setTimesText(e.target.value)}
              className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2.5 font-mono text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '目标任务时间 t (评估可靠度 R(t))' : 'Mission Time t (for R(t))'}
            </label>
            <NumberInput
              min={1}
              step={50}
              value={missionTime}
              onValueChange={(v) => setMissionTime(Math.max(1, Number(v) || 100))}
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => void runAnalysis()}
              className="akia-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{lang === 'zh' ? '拟合 Weibull' : 'Fit Weibull'}</span>
            </button>
            <button
              onClick={() => {
                const s = createSampleWeibullFailures().join(', ');
                setTimesText(s);
                setMissionTime(500);
                void runAnalysis(s);
              }}
              className="akia-btn-secondary rounded-[9px] border border-[#333333] bg-[#242424] px-2.5 py-2 text-xs text-[#A3A3A3] hover:text-[#EDEDED]"
              title={lang === 'zh' ? '重置轴承疲劳寿命示例' : 'Reset bearing fatigue sample'}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {result && missionReliability !== null && (
            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3 text-xs">
              <div className="text-[#737373]">
                {lang === 'zh' ? `任务时间 t = ${missionTime} 可靠度` : `Reliability at t = ${missionTime}`}
              </div>
              <div className="mt-1 text-2xl font-semibold text-[#3E9B68] tabular-nums">
                {(missionReliability * 100).toFixed(2)}%
              </div>
              <div className="mt-1 text-[11px] text-[#737373] tabular-nums">
                {lang === 'zh'
                  ? `累积失效率 F(t) = ${((1 - missionReliability) * 100).toFixed(2)}%`
                  : `Unreliability F(t) = ${((1 - missionReliability) * 100).toFixed(2)}%`}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Report */}
      <div className="flex-1 overflow-y-auto p-5">
        {error && (
          <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-3 text-xs text-[#FF8080]">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '两参数 Weibull 可靠性与寿命分析' : '2-Parameter Weibull Reliability & MTBF'}
                </h3>
                <div className="text-xs text-[#737373]">
                  Benard Median Ranks · R² = {(result.rSquared * 100).toFixed(2)}% · N = {result.n}
                  {execMeta && execMeta.source !== 'standalone' && (
                    <span className="ml-2 font-mono text-[#8EABEA]">
                      · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
                    </span>
                  )}
                </div>
              </div>
              <span className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${modeBadgeCls(result.failureMode)}`}>
                {lang === 'zh' ? result.failureModeZh : result.failureModeEn}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                [lang === 'zh' ? '形状参数 β' : 'Shape (β)', result.beta.toFixed(3), 'text-[#8EABEA]'],
                [lang === 'zh' ? '特征寿命 η' : 'Scale (η / B63.2)', result.eta.toFixed(1), 'text-[#EDEDED]'],
                ['MTBF', result.mtbf.toFixed(1), 'text-[#3E9B68]'],
                ['B10 Life', result.b10.toFixed(1), 'text-[#C4922A]'],
                ['B50 (Median)', result.b50.toFixed(1), 'text-[#EDEDED]'],
                ['B90 Life', result.b90.toFixed(1), 'text-[#A3A3A3]'],
              ].map(([k, v, cls]) => (
                <div key={k} className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">{k}</div>
                  <div className={`mt-1 text-lg font-semibold tabular-nums ${cls}`}>{v}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '可靠度衰减曲线 R(t) 与关键寿命分位点' : 'Survival Curve R(t) & Key Life Quantiles'}
                </span>
                <span className="text-[11px] text-[#737373]">
                  R(t) = exp(-(t / {result.eta.toFixed(1)})^{result.beta.toFixed(2)})
                </span>
              </div>
              <WeibullSurvivalCanvas result={result} lang={lang} height={275} />
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '中位秩拟合明细 (Benard Median Ranks)' : 'Median Rank Fit Table'}
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '失效时间 t' : 'Time t'}</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '中位秩 F(t)' : 'Median Rank F(t)'}</th>
                      <th className="px-3 py-2 text-right">ln(t)</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '拟合可靠度 R̂(t)' : 'Fitted R̂(t)'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]">
                    {result.points.map((pt, idx) => (
                      <tr key={idx} className="hover:bg-[#1C1C1C]">
                        <td className="px-3 py-1.5 text-[#737373]">{idx + 1}</td>
                        <td className="px-3 py-1.5 text-right text-[#EDEDED]">{pt.time}</td>
                        <td className="px-3 py-1.5 text-right text-[#A3A3A3]">
                          {(pt.medianRank * 100).toFixed(2)}%
                        </td>
                        <td className="px-3 py-1.5 text-right text-[#737373]">{pt.lnTime.toFixed(3)}</td>
                        <td className="px-3 py-1.5 text-right text-[#3E9B68]">
                          {(pt.fittedReliability * 100).toFixed(2)}%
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
