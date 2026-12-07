import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { analyzeLineBalance, type LineBalanceResult, type ProcessStep } from '../analysis/ie';
import {
  DEFAULT_BRIDGE_CONFIG,
  runLineBalanceContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { createSampleLineProcesses } from '../lib/dataLoader';
import { YamazumiChartCanvas } from './CanvasCharts';

interface LineBalanceTabProps {
  processes: ProcessStep[];
  onChangeProcesses: (steps: ProcessStep[]) => void;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onComputed: (res: LineBalanceResult) => void;
}

export const LineBalanceTab: React.FC<LineBalanceTabProps> = ({
  processes,
  onChangeProcesses,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onComputed,
}) => {
  const [taktText, setTaktText] = useState<string>('32');
  const taktVal = taktText.trim() !== '' && Number(taktText) > 0 ? Number(taktText) : null;
  const [result, setResult] = useState<LineBalanceResult>(() => analyzeLineBalance(processes, 32));
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);

  useEffect(() => {
    let cancelled = false;
    void runLineBalanceContract({ processes, takt: taktVal }, bridgeConfig)
      .then(({ data, meta }) => {
        if (cancelled) return;
        setResult(data);
        setExecMeta(meta);
        onComputed(data);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setResult((prev) => ({
          ...prev,
          error: err?.message ?? (lang === 'zh' ? '线平衡计算失败' : 'Line balance calculation failed'),
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [processes, taktVal, bridgeConfig]);

  const updateStep = (idx: number, patch: Partial<ProcessStep>) => {
    onChangeProcesses(processes.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const addStep = () => {
    const nextNum = processes.length + 1;
    const prevId = processes.length > 0 ? processes[processes.length - 1].processId : '';
    onChangeProcesses([
      ...processes,
      {
        processId: `P${nextNum}`,
        processName: lang === 'zh' ? `新工序 ${nextNum}` : `Process ${nextNum}`,
        cycleTime: 15,
        predecessors: prevId ? [prevId] : [],
      },
    ]);
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? '生产线平衡分析 (LPT + 前置约束)' : 'Line Balancing (LPT + Precedence)'}
          </h2>
          <p className="text-xs text-[#737373]">
            {lang === 'zh'
              ? '平衡率 = ΣCT / (工位数 × 瓶颈CT) · 自动合并工位减少人员配置'
              : 'Balance Rate = ΣCT / (Stations × Bottleneck CT) · Automatic LPT station grouping'}
            {execMeta && execMeta.source !== 'standalone' && (
              <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs">
            <span className="text-[#A3A3A3]">{lang === 'zh' ? '目标节拍 Takt(s):' : 'Target Takt (s):'}</span>
            <input
              type="number"
              min={1}
              value={taktText}
              onChange={(e) => setTaktText(e.target.value)}
              className="w-16 rounded border border-[#333333] bg-[#101010] px-1.5 py-0.5 text-[#EDEDED] tabular-nums focus:border-[#4F73DC] focus:outline-none"
            />
          </div>
          <button
            onClick={addStep}
            className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '添加工序' : 'Add Process'}
          </button>
          <button
            onClick={() => {
              onChangeProcesses(createSampleLineProcesses());
              setTaktText('32');
            }}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {lang === 'zh' ? '恢复示例' : 'Reset'}
          </button>
        </div>
      </div>

      {result.error ? (
        <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 p-3 text-xs text-[#FF8080]">
          {result.error}
        </div>
      ) : (
        <>
          {/* KPI Comparison */}
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
              <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '改善前平衡率' : 'Before Balance'}</div>
              <div className="mt-1 text-lg font-semibold text-[#EDEDED] tabular-nums">
                {(result.current.balanceRate * 100).toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#737373]">
                {result.current.stationCount} {lang === 'zh' ? '工位' : 'stations'}
              </div>
            </div>

            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
              <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '平衡后平衡率' : 'Balanced Rate'}</div>
              <div className="mt-1 text-lg font-semibold text-[#3E9B68] tabular-nums">
                {(result.balanced.balanceRate * 100).toFixed(1)}%
              </div>
              <div className="text-[11px] text-[#3E9B68] tabular-nums">
                {result.balanced.rateImprovement >= 0 ? '+' : ''}
                {(result.balanced.rateImprovement * 100).toFixed(1)}%
              </div>
            </div>

            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
              <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '节省工位数' : 'Stations Reduced'}</div>
              <div className="mt-1 text-lg font-semibold text-[#8EABEA] tabular-nums">
                {result.balanced.stationsReduced}
              </div>
              <div className="text-[11px] text-[#737373]">
                {result.current.stationCount} → {result.balanced.stationCount}
              </div>
            </div>

            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
              <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '原瓶颈工序' : 'Bottleneck'}</div>
              <div className="mt-1 truncate text-sm font-semibold text-[#C4922A]">
                {result.current.bottleneckId} · {result.current.maxCt}s
              </div>
              <div className="truncate text-[11px] text-[#737373]">{result.current.bottleneckName}</div>
            </div>

            <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
              <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '总作业时间 ΣCT' : 'Total Work ΣCT'}</div>
              <div className="mt-1 text-lg font-semibold text-[#EDEDED] tabular-nums">
                {result.current.totalCt}s
              </div>
              <div className="text-[11px] text-[#737373] tabular-nums">Takt {result.takt}s</div>
            </div>
          </div>

          {/* Before / After Yamazumi Charts */}
          <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '平衡前山积图 (各工序 CT)' : 'Before: Process Cycle Times'}
                </span>
                <span className="text-[#737373] tabular-nums">
                  {result.current.stationCount} {lang === 'zh' ? '工位' : 'stations'}
                </span>
              </div>
              <YamazumiChartCanvas mode="before" processes={processes} takt={result.takt} height={225} />
            </div>

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-[#EDEDED]">
                  {lang === 'zh' ? 'LPT 自动平衡后工位负荷' : 'After: Balanced LPT Stations'}
                </span>
                <span className="text-[#3E9B68] tabular-nums">
                  {result.balanced.stationCount} {lang === 'zh' ? '工位' : 'stations'}
                </span>
              </div>
              <YamazumiChartCanvas mode="after" stations={result.stations} takt={result.takt} height={225} />
            </div>
          </div>

          {/* Balanced Station Assignments */}
          <div className="mb-4 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
            <h3 className="mb-3 text-xs font-medium text-[#EDEDED]">
              {lang === 'zh' ? 'LPT 平衡工位分配方案' : 'LPT Balanced Station Allocation'}
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {result.stations.map((st) => (
                <div
                  key={st.stationId}
                  className={`rounded-lg border bg-[#141414] p-3 text-xs ${
                    st.overTakt ? 'border-[#E00000]/60' : 'border-[#2A2A2A]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#EDEDED]">
                      {lang === 'zh' ? `工位 ${st.stationId}` : `Station ${st.stationId}`}
                    </span>
                    <span
                      className={`tabular-nums font-medium ${
                        st.overTakt ? 'text-[#E00000]' : 'text-[#3E9B68]'
                      }`}
                    >
                      {(st.utilization * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {st.processIds.map((pid, idx) => (
                      <span
                        key={pid}
                        className="rounded border border-[#333333] bg-[#222222] px-1.5 py-0.5 text-[11px] text-[#EDEDED]"
                        title={st.processNames[idx]}
                      >
                        {pid} ({st.cts[idx]}s)
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-[#737373] tabular-nums">
                    <span>CT: {st.totalTime}s</span>
                    <span>
                      {lang === 'zh' ? '空闲' : 'Idle'}: {st.idle}s
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Editable Process Table */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
        <h3 className="mb-3 text-xs font-medium text-[#EDEDED]">
          {lang === 'zh' ? '工序与前置约束表' : 'Process Steps & Precedence Table'}
        </h3>
        <div className="overflow-x-auto rounded-lg border border-[#333333]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#222222] text-[#A3A3A3]">
              <tr>
                <th className="px-3 py-2">{lang === 'zh' ? '工序编号' : 'ID'}</th>
                <th className="px-3 py-2">{lang === 'zh' ? '工序名称' : 'Process Name'}</th>
                <th className="px-3 py-2">{lang === 'zh' ? '作业时间 CT(s)' : 'Cycle Time (s)'}</th>
                <th className="px-3 py-2">{lang === 'zh' ? '前置工序 (逗号分隔)' : 'Predecessors'}</th>
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222222] bg-[#101010] tabular-nums">
              {processes.map((proc, idx) => (
                <tr key={`${proc.processId}-${idx}`} className="hover:bg-[#1A1A1A]">
                  <td className="px-2 py-1.5">
                    <input
                      value={proc.processId}
                      onChange={(e) => updateStep(idx, { processId: e.target.value })}
                      className="w-16 rounded border border-[#2A2A2A] bg-[#141414] px-2 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={proc.processName}
                      onChange={(e) => updateStep(idx, { processName: e.target.value })}
                      className="w-48 rounded border border-transparent bg-transparent px-2 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={proc.cycleTime}
                      onChange={(e) => updateStep(idx, { cycleTime: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-24 rounded border border-[#2A2A2A] bg-[#141414] px-2 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={proc.predecessors.join(', ')}
                      onChange={(e) =>
                        updateStep(idx, {
                          predecessors: e.target.value
                            .split(/[,，\s]+/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="P1, P2"
                      className="w-36 rounded border border-[#2A2A2A] bg-[#141414] px-2 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <button
                      onClick={() => onChangeProcesses(processes.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-[#737373] hover:bg-[#2A2A2A] hover:text-[#E00000]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
