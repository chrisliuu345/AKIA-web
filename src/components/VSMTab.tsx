import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Download,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  analyzeVSM,
  createElectronicsSMTVSMTemplate,
  createMachiningVSMTemplate,
  type MaterialFlowMode,
  type VSMConfig,
  type VSMProcessNode,
} from '../analysis/vsmEngine';
import type { ResolvedTheme } from '../hooks/useTheme';
import { NumberInput } from './NumberInput';
import { VSMCanvas, type VSMCanvasHandle } from './VSMCanvas';

interface VSMTabProps {
  config: VSMConfig;
  onChangeConfig: React.Dispatch<React.SetStateAction<VSMConfig>>;
  theme: ResolvedTheme;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const VSMTab: React.FC<VSMTabProps> = ({
  config,
  onChangeConfig,
  theme,
  lang,
  onHistoryRecord,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(config.processes[0]?.id ?? null);
  const canvasRef = useRef<VSMCanvasHandle | null>(null);

  const analysis = useMemo(() => analyzeVSM(config), [config]);

  const activeSelectedId = config.processes.some((p) => p.id === selectedId)
    ? selectedId
    : (config.processes[0]?.id ?? null);

  const selectedIdx = config.processes.findIndex((p) => p.id === activeSelectedId);
  const selectedProc = selectedIdx >= 0 ? config.processes[selectedIdx] : null;
  const selectedMetric = selectedIdx >= 0 ? analysis.processMetrics[selectedIdx] : null;

  const updateSelectedProcess = (patch: Partial<VSMProcessNode>) => {
    if (!activeSelectedId) return;
    onChangeConfig((prev) => ({
      ...prev,
      processes: prev.processes.map((p) => (p.id === activeSelectedId ? { ...p, ...patch } : p)),
    }));
  };

  const addProcess = () => {
    const newId = `vsm-${Date.now()}`;
    const nextNode: VSMProcessNode = {
      id: newId,
      name: lang === 'zh' ? `新工序 #${config.processes.length + 1}` : `Step #${config.processes.length + 1}`,
      cycleTimeSec: 30,
      changeoverMin: 15,
      uptimePct: 95,
      fpyPct: 99,
      operators: 1,
      wipBefore: 200,
      flowMode: 'push',
    };
    onChangeConfig((prev) => ({ ...prev, processes: [...prev.processes, nextNode] }));
    setSelectedId(newId);
  };

  const removeSelectedProcess = () => {
    if (!activeSelectedId || config.processes.length <= 1) return;
    onChangeConfig((prev) => ({
      ...prev,
      processes: prev.processes.filter((p) => p.id !== activeSelectedId),
    }));
  };

  const moveSelectedProcess = (dir: -1 | 1) => {
    if (selectedIdx < 0) return;
    const targetIdx = selectedIdx + dir;
    if (targetIdx < 0 || targetIdx >= config.processes.length) return;
    onChangeConfig((prev) => {
      const next = [...prev.processes];
      const [item] = next.splice(selectedIdx, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, processes: next };
    });
  };

  const handleExportJson = () => {
    const payload = {
      app: 'AKIA-web VSM Value Stream Map',
      exportedAt: new Date().toISOString(),
      config,
      analysis,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `akia_vsm_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onHistoryRecord?.('VSM', `PCE ${analysis.pcePct.toFixed(2)}%`);
  };

  const handleExportPng = () => {
    canvasRef.current?.exportPng(`akia_vsm_${Date.now()}.png`);
    onHistoryRecord?.('VSM PNG', `LT ${analysis.totalLeadTimeDays.toFixed(2)}d`);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#141414]">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-5 py-3">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'VSM 价值流图交互画布与精益测算' : 'Interactive VSM Value Stream Mapping Canvas'}
          </h2>
          <p className="mt-0.5 text-[11px] text-[#737373]">
            {lang === 'zh'
              ? '可视化编辑工序节拍、换模、稼动率与 WIP 库存三角 · 自动生成交付周期阶梯与 PCE % 瓶颈诊断'
              : 'Visually edit process C/T, C/O, uptime & WIP triangles · Live Lead Time ladder, PCE %, and bottleneck alerts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#333333] bg-[#141414] p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                const tpl = createMachiningVSMTemplate(lang);
                onChangeConfig(tpl);
                setSelectedId(tpl.processes[0]?.id ?? null);
              }}
              className="rounded-md px-2.5 py-1 text-[#A3A3A3] hover:bg-[#242424] hover:text-[#EDEDED]"
            >
              {lang === 'zh' ? '机加工示例' : 'Machining'}
            </button>
            <button
              type="button"
              onClick={() => {
                const tpl = createElectronicsSMTVSMTemplate(lang);
                onChangeConfig(tpl);
                setSelectedId(tpl.processes[0]?.id ?? null);
              }}
              className="rounded-md px-2.5 py-1 text-[#A3A3A3] hover:bg-[#242424] hover:text-[#EDEDED]"
            >
              {lang === 'zh' ? 'SMT 精益线' : 'SMT Lean'}
            </button>
          </div>

          <button
            type="button"
            onClick={addProcess}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
          >
            <Plus className="h-3.5 w-3.5 text-[#8EABEA]" />
            <span>{lang === 'zh' ? '新增工序' : 'Add Step'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#A3A3A3]" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="akia-btn-primary flex items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '导出 JSON' : 'Export JSON'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-[#2A2A2A] bg-[#141414] px-5 py-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '客户节拍 (Takt)' : 'Takt Time'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#8EABEA] tabular-nums">
            {analysis.taktTimeSec.toFixed(1)} s
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '总交付周期 (Lead)' : 'Total Lead Time'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#E5B85C] tabular-nums">
            {analysis.totalLeadTimeDays.toFixed(2)} {lang === 'zh' ? '天' : 'd'}
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '总增值时间 (VA)' : 'Value-Added Time'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#3E9B68] tabular-nums">
            {analysis.totalVaSec.toFixed(0)} s
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '过程周期效率 (PCE)' : 'Process Cycle Eff.'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#EDEDED] tabular-nums">
            {analysis.pcePct.toFixed(2)}%
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '直通率 (RTY) / 人数' : 'RTY / Operators'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#EDEDED] tabular-nums">
            {analysis.rolledThroughputYieldPct.toFixed(1)}%
            <span className="ml-1.5 text-xs font-normal text-[#737373]">({analysis.totalOperators})</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '节拍瓶颈工序' : 'Bottlenecks'}</div>
          <div
            className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
              analysis.bottleneckIds.length > 0 ? 'text-[#FF7B7B]' : 'text-[#3E9B68]'
            }`}
          >
            {analysis.bottleneckIds.length > 0
              ? `${analysis.bottleneckIds.length} ${lang === 'zh' ? '处超节拍' : 'over takt'}`
              : lang === 'zh'
                ? '全部满足节拍'
                : 'Balanced'}
          </div>
        </div>
      </div>

      {/* Canvas + Right Inspector Split */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left/Center Canvas & Process Summary Table */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto p-5">
          <VSMCanvas
            ref={canvasRef}
            config={config}
            analysis={analysis}
            selectedProcessId={activeSelectedId}
            onSelectProcess={setSelectedId}
            theme={theme}
            lang={lang}
          />

          {/* Compact Lean Metrics Table */}
          <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#1C1C1C]">
            <table className="w-full text-xs">
              <thead className="border-b border-[#333333] bg-[#181818] text-[#A3A3A3]">
                <tr>
                  <th className="px-3.5 py-2 text-left font-medium">{lang === 'zh' ? '工序节点' : 'Process'}</th>
                  <th className="px-3 py-2 text-right font-medium">C/T (s)</th>
                  <th className="px-3 py-2 text-right font-medium">{lang === 'zh' ? '有效 C/T' : 'Eff. C/T'}</th>
                  <th className="px-3 py-2 text-right font-medium">WIP</th>
                  <th className="px-3 py-2 text-right font-medium">{lang === 'zh' ? '等待天数' : 'Wait (d)'}</th>
                  <th className="px-3 py-2 text-center font-medium">{lang === 'zh' ? '物流' : 'Flow'}</th>
                  <th className="px-3 py-2 text-right font-medium">{lang === 'zh' ? '状态' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242424] font-mono tabular-nums">
                {config.processes.map((proc, idx) => {
                  const m = analysis.processMetrics[idx];
                  const active = proc.id === activeSelectedId;
                  return (
                    <tr
                      key={proc.id}
                      onClick={() => setSelectedId(proc.id)}
                      className={`h-9 cursor-pointer ${active ? 'bg-[#282828]' : 'hover:bg-[#222222]/60'}`}
                    >
                      <td className="px-3.5 py-1.5 font-sans font-medium text-[#EDEDED]">{proc.name}</td>
                      <td className="px-3 py-1.5 text-right text-[#EDEDED]">{proc.cycleTimeSec}s</td>
                      <td className="px-3 py-1.5 text-right text-[#8EABEA]">
                        {m.effectiveCycleTimeSec.toFixed(1)}s
                      </td>
                      <td className="px-3 py-1.5 text-right text-[#E5B85C]">{proc.wipBefore}</td>
                      <td className="px-3 py-1.5 text-right text-[#A3A3A3]">{m.wipWaitDays.toFixed(2)}d</td>
                      <td className="px-3 py-1.5 text-center uppercase text-[#A3A3A3]">{proc.flowMode}</td>
                      <td className="px-3 py-1.5 text-right font-sans">
                        {m.isBottleneck ? (
                          <span className="inline-flex items-center gap-1 text-[#FF7B7B]">
                            <AlertTriangle className="h-3 w-3" />
                            {lang === 'zh' ? '瓶颈' : 'Bottleneck'}
                          </span>
                        ) : (
                          <span className="text-[#3E9B68]">{lang === 'zh' ? '受控' : 'OK'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Inspector Drawer */}
        <div className="w-full shrink-0 space-y-4 overflow-y-auto border-t border-[#2A2A2A] bg-[#181818] p-4 lg:w-[300px] lg:border-t-0 lg:border-l">
          {/* Stream Global Params */}
          <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-medium text-[#EDEDED]">
              <Layers className="h-3.5 w-3.5 text-[#8EABEA]" />
              <span>{lang === 'zh' ? '价值流全局参数' : 'Value Stream Settings'}</span>
            </div>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                  {lang === 'zh' ? '日需求量 (件/天)' : 'Daily Demand (pcs/d)'}
                </label>
                <NumberInput
                  min={1}
                  step={50}
                  mono
                  compact
                  value={config.dailyDemand}
                  onValueChange={(v) =>
                    onChangeConfig((prev) => ({ ...prev, dailyDemand: Math.max(1, Number(v) || 1) }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                    {lang === 'zh' ? '日有效工时(秒)' : 'Avail. Sec/Day'}
                  </label>
                  <NumberInput
                    min={600}
                    step={600}
                    mono
                    compact
                    value={config.availableSecPerDay}
                    onValueChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        availableSecPerDay: Math.max(600, Number(v) || 27000),
                      }))
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                    {lang === 'zh' ? '成品仓 WIP' : 'FG Inventory'}
                  </label>
                  <NumberInput
                    min={0}
                    step={50}
                    mono
                    compact
                    value={config.finishedWip}
                    onValueChange={(v) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        finishedWip: Math.max(0, Number(v) || 0),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Selected Process Editor */}
          {selectedProc && selectedMetric && (
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '选中工序编辑' : 'Selected Process'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={selectedIdx <= 0}
                    onClick={() => moveSelectedProcess(-1)}
                    className="rounded border border-[#333333] p-1 text-[#A3A3A3] hover:text-[#EDEDED] disabled:opacity-30"
                    title={lang === 'zh' ? '左移工序' : 'Move Left'}
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedIdx >= config.processes.length - 1}
                    onClick={() => moveSelectedProcess(1)}
                    className="rounded border border-[#333333] p-1 text-[#A3A3A3] hover:text-[#EDEDED] disabled:opacity-30"
                    title={lang === 'zh' ? '右移工序' : 'Move Right'}
                  >
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={config.processes.length <= 1}
                    onClick={removeSelectedProcess}
                    className="rounded border border-[#333333] p-1 text-[#737373] hover:text-[#FF7B7B] disabled:opacity-30"
                    title={lang === 'zh' ? '删除工序' : 'Delete Process'}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                    {lang === 'zh' ? '工序名称' : 'Process Name'}
                  </label>
                  <input
                    type="text"
                    value={selectedProc.name}
                    onChange={(e) => updateSelectedProcess({ name: e.target.value })}
                    className="w-full rounded-lg border border-[#333333] bg-[#141414] px-2.5 py-1.5 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">C/T ({lang === 'zh' ? '秒' : 'sec'})</label>
                    <NumberInput
                      min={1}
                      step={1}
                      mono
                      compact
                      value={selectedProc.cycleTimeSec}
                      onValueChange={(v) =>
                        updateSelectedProcess({ cycleTimeSec: Math.max(0, Number(v) || 0) })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">C/O ({lang === 'zh' ? '分' : 'min'})</label>
                    <NumberInput
                      min={0}
                      step={5}
                      mono
                      compact
                      value={selectedProc.changeoverMin}
                      onValueChange={(v) =>
                        updateSelectedProcess({ changeoverMin: Math.max(0, Number(v) || 0) })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">Uptime (%)</label>
                    <NumberInput
                      min={1}
                      max={100}
                      step={1}
                      mono
                      compact
                      value={selectedProc.uptimePct}
                      onValueChange={(v) =>
                        updateSelectedProcess({ uptimePct: Math.max(1, Math.min(100, Number(v) || 95)) })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">FPY (%)</label>
                    <NumberInput
                      min={1}
                      max={100}
                      step={0.5}
                      mono
                      compact
                      value={selectedProc.fpyPct}
                      onValueChange={(v) =>
                        updateSelectedProcess({ fpyPct: Math.max(1, Math.min(100, Number(v) || 99)) })
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                      {lang === 'zh' ? '前置 WIP (件)' : 'WIP Before'}
                    </label>
                    <NumberInput
                      min={0}
                      step={50}
                      mono
                      compact
                      value={selectedProc.wipBefore}
                      onValueChange={(v) =>
                        updateSelectedProcess({ wipBefore: Math.max(0, Number(v) || 0) })
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                      {lang === 'zh' ? '作业人数' : 'Operators'}
                    </label>
                    <NumberInput
                      min={0}
                      max={20}
                      step={1}
                      mono
                      compact
                      value={selectedProc.operators}
                      onValueChange={(v) =>
                        updateSelectedProcess({ operators: Math.max(0, Number(v) || 0) })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                    {lang === 'zh' ? '物料流方式' : 'Material Flow'}
                  </label>
                  <select
                    value={selectedProc.flowMode}
                    onChange={(e) =>
                      updateSelectedProcess({ flowMode: e.target.value as MaterialFlowMode })
                    }
                    className="w-full rounded-lg border border-[#333333] bg-[#141414] px-2.5 py-1.5 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  >
                    <option value="push">{lang === 'zh' ? '推式生产 (Push)' : 'Push Flow'}</option>
                    <option value="pull">{lang === 'zh' ? '拉式超市 / 看板 (Pull)' : 'Pull / Kanban'}</option>
                  </select>
                </div>

                <div className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-2.5 text-[11px] text-[#A3A3A3] tabular-nums">
                  <div className="flex justify-between">
                    <span>{lang === 'zh' ? '有效节拍 (C/T ÷ Uptime)' : 'Effective C/T'}</span>
                    <span className="font-mono text-[#EDEDED]">
                      {selectedMetric.effectiveCycleTimeSec.toFixed(1)} s
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>{lang === 'zh' ? '前置库存等待' : 'WIP Wait Time'}</span>
                    <span className="font-mono text-[#E5B85C]">
                      {selectedMetric.wipWaitDays.toFixed(2)} {lang === 'zh' ? '天' : 'days'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
