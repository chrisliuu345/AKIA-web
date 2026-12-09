import React, { useEffect, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import {
  createSampleRegressionData,
  type RegressionDegree,
  type RegressionResult,
} from '../analysis/advancedStats';
import {
  DEFAULT_BRIDGE_CONFIG,
  runRegressionContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { extractNumericSeries, type DataTable } from '../lib/dataLoader';
import { RegressionChartCanvas } from './AdvancedCharts';

interface RegressionTabProps {
  table: DataTable;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const RegressionTab: React.FC<RegressionTabProps> = ({
  table,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onHistoryRecord,
}) => {
  const sample = createSampleRegressionData();
  const [source, setSource] = useState<'sample' | 'sheet'>('sample');
  const [degree, setDegree] = useState<RegressionDegree>(1);
  const [xCol, setXCol] = useState<string>(table.numericColumns[0] ?? '');
  const [yCol, setYCol] = useState<string>(table.numericColumns[1] ?? table.numericColumns[0] ?? '');
  const [xText, setXText] = useState(sample.x.join(', '));
  const [yText, setYText] = useState(sample.y.join(', '));

  const [result, setResult] = useState<RegressionResult | null>(null);
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parseNums = (s: string) =>
    s
      .split(/[\s,，;；\n]+/)
      .map((v) => Number(v.trim()))
      .filter((v) => Number.isFinite(v));

  const runFit = async (deg = degree) => {
    try {
      const xs = source === 'sheet' && xCol ? extractNumericSeries(table, xCol) : parseNums(xText);
      const ys = source === 'sheet' && yCol ? extractNumericSeries(table, yCol) : parseNums(yText);
      const xLabel = source === 'sheet' && xCol ? xCol : 'X';
      const yLabel = source === 'sheet' && yCol ? yCol : 'Y';
      const { data, meta } = await runRegressionContract(
        { xs, ys, degree: deg, xLabel, yLabel },
        bridgeConfig,
      );
      setResult(data);
      setExecMeta(meta);
      setError(null);
      onHistoryRecord?.(
        deg === 1 ? 'Linear Reg' : 'Quad Reg',
        `R² ${(data.rSquared * 100).toFixed(1)}%`,
      );
    } catch (err: any) {
      setError(err?.message ?? (lang === 'zh' ? '回归拟合失败' : 'Regression fitting failed'));
    }
  };

  useEffect(() => {
    void runFit(degree);
  }, [degree, source, bridgeConfig.mode, bridgeConfig.baseUrl]);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left Parameters */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[290px] lg:border-r lg:border-b-0">
        <div className="mb-3 text-xs font-medium tracking-wider text-[#A3A3A3] uppercase">
          {lang === 'zh' ? '回归建模参数' : 'Regression Parameters'}
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '数据来源' : 'Data Source'}
            </label>
            <div className="grid grid-cols-2 rounded-lg border border-[#333333] bg-[#141414] p-0.5 text-xs">
              <button
                onClick={() => setSource('sample')}
                className={`rounded-md py-1 ${
                  source === 'sample' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#737373]'
                }`}
              >
                {lang === 'zh' ? '自定义/示例' : 'Custom'}
              </button>
              <button
                onClick={() => setSource('sheet')}
                disabled={table.numericColumns.length < 2}
                className={`rounded-md py-1 disabled:opacity-40 ${
                  source === 'sheet' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#737373]'
                }`}
              >
                {lang === 'zh' ? '当前工作表' : 'Active Sheet'}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#A3A3A3]">
              {lang === 'zh' ? '拟合阶次' : 'Model Order'}
            </label>
            <select
              value={degree}
              onChange={(e) => setDegree(Number(e.target.value) as RegressionDegree)}
              className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
            >
              <option value={1}>{lang === 'zh' ? '一元线性回归 (y = β₀ + β₁x)' : 'Simple Linear (Order 1)'}</option>
              <option value={2}>{lang === 'zh' ? '二次多项式回归 (y = β₀ + β₁x + β₂x²)' : 'Quadratic Polynomial (Order 2)'}</option>
            </select>
          </div>

          {source === 'sheet' ? (
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">{lang === 'zh' ? '自变量 X 列' : 'Predictor X'}</label>
                <select
                  value={xCol}
                  onChange={(e) => setXCol(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                >
                  {table.numericColumns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">{lang === 'zh' ? '响应变量 Y 列' : 'Response Y'}</label>
                <select
                  value={yCol}
                  onChange={(e) => setYCol(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                >
                  {table.numericColumns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '自变量 X (例: 切削速度 m/min)' : 'Predictor X (e.g. Cutting Speed)'}
                </label>
                <textarea
                  rows={3}
                  value={xText}
                  onChange={(e) => setXText(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2 font-mono text-[11px] text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '响应变量 Y (例: 刀具磨损 μm)' : 'Response Y (e.g. Tool Wear)'}
                </label>
                <textarea
                  rows={3}
                  value={yText}
                  onChange={(e) => setYText(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] p-2 font-mono text-[11px] text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => void runFit(degree)}
              className="akia-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{lang === 'zh' ? '执行回归拟合' : 'Fit Model'}</span>
            </button>
            <button
              onClick={() => {
                const s = createSampleRegressionData();
                setXText(s.x.join(', '));
                setYText(s.y.join(', '));
                setSource('sample');
              }}
              className="akia-btn-secondary rounded-[9px] border border-[#333333] bg-[#242424] px-2.5 py-2 text-xs text-[#A3A3A3] hover:text-[#EDEDED]"
              title={lang === 'zh' ? '重置示例数据' : 'Reset sample'}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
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
                  {lang === 'zh' ? '普通最小二乘回归分析 (OLS)' : 'Ordinary Least Squares Regression'}
                </h3>
                <div className="mt-0.5 font-mono text-xs text-[#8EABEA]">
                  {result.equation}
                  {execMeta && execMeta.source !== 'standalone' && (
                    <span className="ml-2 text-[#A3A3A3]">
                      · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
                    </span>
                  )}
                </div>
              </div>
              <span className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#A3A3A3] tabular-nums">
                N = {result.n}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ['R²', `${(result.rSquared * 100).toFixed(2)}%`, 'text-[#3E9B68]'],
                ['Adj R²', `${(result.adjRSquared * 100).toFixed(2)}%`, 'text-[#8EABEA]'],
                ['RMSE', result.rmse.toFixed(4), 'text-[#EDEDED]'],
                ['F-stat', result.fStat.toFixed(2), 'text-[#EDEDED]'],
                ['Durbin-Watson', result.durbinWatson.toFixed(3), 'text-[#A3A3A3]'],
              ].map(([k, v, cls]) => (
                <div key={k} className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3">
                  <div className="text-[11px] text-[#737373]">{k}</div>
                  <div className={`mt-1 text-xl font-semibold tabular-nums ${cls}`}>{v}</div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '散点分布与拟合回归曲线' : 'Scatter Plot & Fitted Regression Curve'}
                </span>
                <span className="text-[11px] text-[#737373]">
                  p(F) = {result.fPValue < 0.0001 ? '< 0.0001' : result.fPValue.toFixed(5)}
                </span>
              </div>
              <RegressionChartCanvas result={result} height={270} />
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 text-xs font-medium text-[#EDEDED]">
                {lang === 'zh' ? '回归系数显著性检验表' : 'Regression Coefficients Table'}
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#141414]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#2A2A2A] bg-[#1E1E1E] text-[#A3A3A3]">
                    <tr>
                      <th className="px-3 py-2">{lang === 'zh' ? '项 (Term)' : 'Term'}</th>
                      <th className="px-3 py-2 text-right">{lang === 'zh' ? '估计值 β' : 'Estimate'}</th>
                      <th className="px-3 py-2 text-right">SE</th>
                      <th className="px-3 py-2 text-right">t-stat</th>
                      <th className="px-3 py-2 text-right">p-value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]">
                    {result.coefficients.map((c) => (
                      <tr key={c.term} className="hover:bg-[#1C1C1C]">
                        <td className="px-3 py-2 font-mono text-[#EDEDED]">{c.term}</td>
                        <td className="px-3 py-2 text-right text-[#8EABEA]">{c.estimate.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right text-[#A3A3A3]">{c.stdError.toFixed(5)}</td>
                        <td className="px-3 py-2 text-right text-[#D4D4D4]">{c.tStat.toFixed(3)}</td>
                        <td
                          className={`px-3 py-2 text-right ${
                            c.pValue < 0.05 ? 'text-[#3E9B68]' : 'text-[#A3A3A3]'
                          }`}
                        >
                          {c.pValue < 0.0001 ? '< 0.0001' : c.pValue.toFixed(5)}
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
