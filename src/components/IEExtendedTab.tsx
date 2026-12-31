import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowRightLeft, Plus, Trash2 } from 'lucide-react';
import type { ProcessStep } from '../analysis/ie';
import { timeStudyToLineProcesses } from '../analysis/qualityClosure';
import {
  createSampleSMEDSteps,
  createSampleTimeStudyElements,
  type SMEDResult,
  type SMEDStep,
  type TimeStudyElement,
  type TimeStudyResult,
} from '../analysis/qualityEngineering';
import { runSmedContract, runTimeStudyContract, type BridgeConfig } from '../api/akiaClient';
import { NumberInput } from './NumberInput';
import { SMEDComparisonCanvas } from './QualityIECharts';

interface IEExtendedTabProps {
  bridgeConfig: BridgeConfig;
  onPushToLineBalance?: (
    processes: ProcessStep[],
    recommendedTaktSec: number,
    tsResult: TimeStudyResult,
  ) => void;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

export const IEExtendedTab: React.FC<IEExtendedTabProps> = ({
  bridgeConfig,
  onPushToLineBalance,
  lang,
  onHistoryRecord,
}) => {
  const [subMode, setSubMode] = useState<'time_study' | 'smed'>('time_study');

  // Time Study state
  const [elements, setElements] = useState<TimeStudyElement[]>(() => createSampleTimeStudyElements());
  const [allowancePct, setAllowancePct] = useState<number>(15);
  const [shiftHours, setShiftHours] = useState<number>(8);
  const [targetDaily, setTargetDaily] = useState<number>(1600);
  const [tsResult, setTsResult] = useState<TimeStudyResult | null>(null);

  // SMED state
  const [smedSteps, setSmedSteps] = useState<SMEDStep[]>(() => createSampleSMEDSteps());
  const [changeoversPerMonth, setChangeoversPerMonth] = useState<number>(24);
  const [smedResult, setSmedResult] = useState<SMEDResult | null>(null);

  useEffect(() => {
    let active = true;
    const execute = async () => {
      try {
        const resp = await runTimeStudyContract(
          { elements, allowancePct, shiftHours, targetDailyOutput: targetDaily },
          bridgeConfig,
        );
        if (active) setTsResult(resp.data);
      } catch {
        if (active) setTsResult(null);
      }
    };
    void execute();
    return () => {
      active = false;
    };
  }, [elements, allowancePct, shiftHours, targetDaily, bridgeConfig]);

  useEffect(() => {
    let active = true;
    const execute = async () => {
      try {
        const resp = await runSmedContract(
          { steps: smedSteps, changeoversPerMonth },
          bridgeConfig,
        );
        if (active) setSmedResult(resp.data);
      } catch {
        if (active) setSmedResult(null);
      }
    };
    void execute();
    return () => {
      active = false;
    };
  }, [smedSteps, changeoversPerMonth, bridgeConfig]);

  const addElement = () => {
    setElements((prev) => [
      ...prev,
      {
        id: `e-${Date.now()}`,
        name: lang === 'zh' ? `作业要素 #${prev.length + 1}` : `Work Element #${prev.length + 1}`,
        observedSec: [5.0, 5.2, 4.9],
        ratingPct: 100,
        frequency: 1,
      },
    ]);
  };

  const addSmedStep = () => {
    setSmedSteps((prev) => [
      ...prev,
      {
        id: `s-${Date.now()}`,
        name: lang === 'zh' ? `换模步骤 #${prev.length + 1}` : `Changeover Step #${prev.length + 1}`,
        currentMin: 8,
        currentType: 'internal',
        targetMin: 4,
        targetType: 'external',
      },
    ]);
  };

  const logSummary = () => {
    if (subMode === 'time_study' && tsResult) {
      onHistoryRecord?.(
        lang === 'zh' ? '工时研究' : 'Time Study',
        `ST ${tsResult.totalStandardTimeSec}s · UPPH ${tsResult.upph}`,
      );
    } else if (subMode === 'smed' && smedResult) {
      onHistoryRecord?.(
        'SMED',
        `-${smedResult.downtimeReductionPct}% (${smedResult.downtimeSavedMin}m)`,
      );
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-mode header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-5 py-3">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDED]">
            {lang === 'zh'
              ? 'IE 深度工具：标准工时研究 · SMED 快速换模'
              : 'IE Deep Toolkit: Time Study & SMED Changeover'}
          </h2>
          <p className="text-[11px] text-[#737373]">
            {lang === 'zh'
              ? '秒表测时评比宽放 → 标准工时/UPPH/定员核算 · 机内转机外换模停机压缩仿真'
              : 'Stopwatch rating & allowances → Standard Time / UPPH / headcount · Internal-to-External SMED optimizer'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#2E2E2E] bg-[#141414] p-1">
            <button
              type="button"
              onClick={() => setSubMode('time_study')}
              className={`akia-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium ${
                subMode === 'time_study'
                  ? 'bg-[#2A2A2A] text-[#EDEDED]'
                  : 'text-[#8C8C8C] hover:text-[#EDEDED]'
              }`}
            >
              {lang === 'zh' ? '工时研究 (Time Study)' : 'Time Study'}
            </button>
            <button
              type="button"
              onClick={() => setSubMode('smed')}
              className={`akia-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium ${
                subMode === 'smed'
                  ? 'bg-[#2A2A2A] text-[#EDEDED]'
                  : 'text-[#8C8C8C] hover:text-[#EDEDED]'
              }`}
            >
              {lang === 'zh' ? 'SMED 快速换模' : 'SMED Changeover'}
            </button>
          </div>
          {subMode === 'time_study' && onPushToLineBalance && tsResult && (
            <button
              type="button"
              onClick={() => {
                const { processes, recommendedTaktSec } = timeStudyToLineProcesses(
                  tsResult,
                  shiftHours,
                  targetDaily,
                );
                onPushToLineBalance(processes, recommendedTaktSec, tsResult);
              }}
              className="akia-btn-primary flex items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <span>{lang === 'zh' ? '推送标准工时至线平衡' : 'Push ST to Line Balance'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={logSummary}
            className="akia-btn-secondary rounded-lg border border-[#333333] bg-[#202020] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#555]"
          >
            {lang === 'zh' ? '记入历史' : 'Log Run'}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {subMode === 'time_study' && (
          <div className="space-y-4">
            {/* Global Time Study Parameters */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                  {lang === 'zh' ? '总宽放率 Allowance (%)' : 'Allowance (%)'}
                </label>
                <NumberInput
                  value={allowancePct}
                  min={0}
                  max={60}
                  step={1}
                  onValueChange={(v) => setAllowancePct(Math.max(0, Number(v) || 0))}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                  {lang === 'zh' ? '单班有效工时 (h)' : 'Shift Hours (h)'}
                </label>
                <NumberInput
                  value={shiftHours}
                  min={1}
                  max={24}
                  step={0.5}
                  onValueChange={(v) => setShiftHours(Math.max(1, Number(v) || 8))}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#A3A3A3]">
                  {lang === 'zh' ? '日目标产量 (pcs)' : 'Daily Output Target (pcs)'}
                </label>
                <NumberInput
                  value={targetDaily}
                  min={1}
                  step={100}
                  onValueChange={(v) => setTargetDaily(Math.max(1, Number(v) || 100))}
                />
              </div>
            </div>

            {/* KPIs */}
            {tsResult && (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '正常时间 (NT)' : 'Normal Time'}
                  </div>
                  <div className="mt-1 text-xl font-semibold text-[#D4D4D4] tabular-nums">
                    {tsResult.totalNormalTimeSec.toFixed(2)}s
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '标准工时 (ST)' : 'Standard Time'}
                  </div>
                  <div className="mt-1 text-xl font-semibold text-[#8EABEA] tabular-nums">
                    {tsResult.totalStandardTimeSec.toFixed(2)}s
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">UPPH (pcs/人·h)</div>
                  <div className="mt-1 text-xl font-semibold text-[#3E9B68] tabular-nums">
                    {tsResult.upph.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '单人班产能' : 'Capacity / Op'}
                  </div>
                  <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">
                    {tsResult.dailyCapacityPerOperator}
                  </div>
                </div>
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="text-[11px] text-[#737373]">
                    {lang === 'zh' ? '需求定员 (人)' : 'Operators Needed'}
                  </div>
                  <div className="mt-1 text-xl font-semibold text-[#E5B85C] tabular-nums">
                    {tsResult.requiredOperatorsForTarget}
                  </div>
                </div>
              </div>
            )}

            {/* Editable Elements Table */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '作业要素秒表观测记录' : 'Stopwatch Work Elements'}
                </h3>
                <button
                  type="button"
                  onClick={addElement}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#555]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '新增要素' : 'Add Element'}</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2A2A2A] text-[11px] text-[#737373]">
                    <tr>
                      <th className="py-2 pr-3">{lang === 'zh' ? '作业要素名称' : 'Element Name'}</th>
                      <th className="py-2 pr-3">
                        {lang === 'zh' ? '观测值 (秒, 逗号分隔)' : 'Observed (sec, CSV)'}
                      </th>
                      <th className="w-24 py-2 pr-3">{lang === 'zh' ? '评比 %' : 'Rating %'}</th>
                      <th className="w-24 py-2 pr-3">{lang === 'zh' ? '频次' : 'Freq'}</th>
                      <th className="w-20 py-2 pr-3">ST (s)</th>
                      <th className="w-8 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252525]">
                    {elements.map((el) => {
                      const calc = tsResult?.elements.find((r) => r.id === el.id);
                      return (
                        <tr key={el.id}>
                          <td className="py-2 pr-3">
                            <input
                              type="text"
                              value={el.name}
                              onChange={(e) =>
                                setElements((prev) =>
                                  prev.map((p) => (p.id === el.id ? { ...p, name: e.target.value } : p)),
                                )
                              }
                              className="w-full rounded border border-[#333333] bg-[#141414] px-2 py-1 text-xs text-[#EDEDED]"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <input
                              type="text"
                              value={el.observedSec.join(', ')}
                              onChange={(e) => {
                                const nums = e.target.value
                                  .split(/[\s,，]+/)
                                  .map(Number)
                                  .filter((n) => Number.isFinite(n) && n > 0);
                                setElements((prev) =>
                                  prev.map((p) =>
                                    p.id === el.id ? { ...p, observedSec: nums.length ? nums : [1] } : p,
                                  ),
                                );
                              }}
                              className="w-full rounded border border-[#333333] bg-[#141414] px-2 py-1 font-mono text-xs text-[#D4D4D4]"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <NumberInput
                              value={el.ratingPct}
                              min={50}
                              max={160}
                              step={5}
                              compact
                              onValueChange={(v) =>
                                setElements((prev) =>
                                  prev.map((p) =>
                                    p.id === el.id
                                      ? { ...p, ratingPct: Math.max(50, Number(v) || 100) }
                                      : p,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <NumberInput
                              value={el.frequency}
                              min={0.05}
                              max={10}
                              step={0.1}
                              compact
                              onValueChange={(v) =>
                                setElements((prev) =>
                                  prev.map((p) =>
                                    p.id === el.id
                                      ? { ...p, frequency: Math.max(0.01, Number(v) || 1) }
                                      : p,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="py-2 pr-3 font-medium text-[#8EABEA] tabular-nums">
                            {calc ? `${calc.standardTimeSec.toFixed(2)}s` : '—'}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setElements((prev) =>
                                  prev.length > 1 ? prev.filter((p) => p.id !== el.id) : prev,
                                )
                              }
                              className="rounded p-1 text-[#737373] hover:text-[#FF7B7B]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {subMode === 'smed' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '改善前停机 (机内)' : 'Before Downtime'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#E5B85C] tabular-nums">
                  {smedResult ? `${smedResult.beforeInternalMin} min` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '改善后停机 (机内)' : 'After Downtime'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#3E9B68] tabular-nums">
                  {smedResult ? `${smedResult.afterInternalMin} min` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '停机降幅' : 'Downtime Cut'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#3E9B68] tabular-nums">
                  {smedResult ? `-${smedResult.downtimeReductionPct}%` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '年释放产能工时' : 'Annual Hours Freed'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#8EABEA] tabular-nums">
                  {smedResult ? `${smedResult.annualHoursRecovered} h` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <label className="block text-[11px] text-[#737373]">
                  {lang === 'zh' ? '月换模次数' : 'Changeovers / Mo'}
                </label>
                <div className="mt-1">
                  <NumberInput
                    value={changeoversPerMonth}
                    min={1}
                    max={500}
                    step={2}
                    onValueChange={(v) => setChangeoversPerMonth(Math.max(1, Number(v) || 1))}
                  />
                </div>
              </div>
            </div>

            {smedResult && <SMEDComparisonCanvas result={smedResult} lang={lang} />}

            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh'
                    ? '换模步骤拆解（将停机内作业转化为机外准备）'
                    : 'SMED Steps (Convert Internal to External Setup)'}
                </h3>
                <button
                  type="button"
                  onClick={addSmedStep}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#555]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '新增步骤' : 'Add Step'}</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2A2A2A] text-[11px] text-[#737373]">
                    <tr>
                      <th className="py-2 pr-3">{lang === 'zh' ? '换模作业步骤' : 'Activity'}</th>
                      <th className="w-24 py-2 pr-3">{lang === 'zh' ? '现状 (min)' : 'Before (m)'}</th>
                      <th className="w-28 py-2 pr-3">{lang === 'zh' ? '现状属性' : 'Before Type'}</th>
                      <th className="w-24 py-2 pr-3">{lang === 'zh' ? '目标 (min)' : 'After (m)'}</th>
                      <th className="w-28 py-2 pr-3">{lang === 'zh' ? '改善后属性' : 'After Type'}</th>
                      <th className="w-8 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252525]">
                    {smedSteps.map((step) => (
                      <tr key={step.id}>
                        <td className="py-2 pr-3">
                          <input
                            type="text"
                            value={step.name}
                            onChange={(e) =>
                              setSmedSteps((prev) =>
                                prev.map((s) => (s.id === step.id ? { ...s, name: e.target.value } : s)),
                              )
                            }
                            className="w-full rounded border border-[#333333] bg-[#141414] px-2 py-1 text-xs text-[#EDEDED]"
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <NumberInput
                            value={step.currentMin}
                            min={0}
                            step={1}
                            compact
                            onValueChange={(v) =>
                              setSmedSteps((prev) =>
                                prev.map((s) =>
                                  s.id === step.id
                                    ? { ...s, currentMin: Math.max(0, Number(v) || 0) }
                                    : s,
                                ),
                              )
                            }
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <select
                            value={step.currentType}
                            onChange={(e) =>
                              setSmedSteps((prev) =>
                                prev.map((s) =>
                                  s.id === step.id
                                    ? { ...s, currentType: e.target.value as 'internal' | 'external' }
                                    : s,
                                ),
                              )
                            }
                            className="w-full rounded border border-[#333333] bg-[#141414] px-2 py-1 text-xs text-[#D4D4D4]"
                          >
                            <option value="internal">{lang === 'zh' ? '机内停机' : 'Internal'}</option>
                            <option value="external">{lang === 'zh' ? '机外准备' : 'External'}</option>
                          </select>
                        </td>
                        <td className="py-2 pr-3">
                          <NumberInput
                            value={step.targetMin}
                            min={0}
                            step={1}
                            compact
                            onValueChange={(v) =>
                              setSmedSteps((prev) =>
                                prev.map((s) =>
                                  s.id === step.id
                                    ? { ...s, targetMin: Math.max(0, Number(v) || 0) }
                                    : s,
                                ),
                              )
                            }
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSmedSteps((prev) =>
                                prev.map((s) =>
                                  s.id === step.id
                                    ? {
                                        ...s,
                                        targetType:
                                          s.targetType === 'internal' ? 'external' : 'internal',
                                      }
                                    : s,
                                ),
                              )
                            }
                            className={`flex w-full items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                              step.targetType === 'external'
                                ? 'border-[#4F73DC]/50 bg-[#4F73DC]/20 text-[#8EABEA]'
                                : 'border-[#C4922A]/50 bg-[#C4922A]/15 text-[#E5B85C]'
                            }`}
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            <span>
                              {step.targetType === 'external'
                                ? lang === 'zh'
                                  ? '机外准备'
                                  : 'External'
                                : lang === 'zh'
                                  ? '机内停机'
                                  : 'Internal'}
                            </span>
                          </button>
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSmedSteps((prev) =>
                                prev.length > 1 ? prev.filter((s) => s.id !== step.id) : prev,
                              )
                            }
                            className="rounded p-1 text-[#737373] hover:text-[#FF7B7B]"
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
        )}
      </div>
    </div>
  );
};
