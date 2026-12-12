import React, { useEffect, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import {
  createSampleEightD,
  createSampleFishbone,
  createSampleParetoItems,
  type EightDStep,
  type FishboneBranchKey,
  type FishboneData,
  type ParetoItemInput,
  type ParetoResult,
} from '../analysis/qualityEngineering';
import { runParetoContract, type BridgeConfig } from '../api/akiaClient';
import { NumberInput } from './NumberInput';
import { FishboneDiagramCanvas, ParetoChartCanvas } from './QualityIECharts';

import type { AnomalyHandoffPayload } from '../lib/anomalyHandoff';

interface QualityLoopTabProps {
  bridgeConfig: BridgeConfig;
  lang: 'zh' | 'en';
  fishbone?: FishboneData;
  onChangeFishbone?: React.Dispatch<React.SetStateAction<FishboneData>>;
  eightD?: EightDStep[];
  onChangeEightD?: React.Dispatch<React.SetStateAction<EightDStep[]>>;
  preferredSubMode?: LoopMode;
  lastHandoff?: AnomalyHandoffPayload | null;
  onHistoryRecord?: (label: string, summary: string) => void;
}

export type LoopMode = 'pareto' | 'fishbone' | 'eight_d';

const FISHBONE_KEYS: { key: FishboneBranchKey; zh: string; en: string }[] = [
  { key: 'man', zh: '人 (Man)', en: 'Man' },
  { key: 'machine', zh: '机 (Machine)', en: 'Machine' },
  { key: 'material', zh: '料 (Material)', en: 'Material' },
  { key: 'method', zh: '法 (Method)', en: 'Method' },
  { key: 'measurement', zh: '测 (Measurement)', en: 'Measurement' },
  { key: 'environment', zh: '环 (Environment)', en: 'Environment' },
];

export const QualityLoopTab: React.FC<QualityLoopTabProps> = ({
  bridgeConfig,
  lang,
  fishbone: controlledFishbone,
  onChangeFishbone,
  eightD: controlledEightD,
  onChangeEightD,
  preferredSubMode,
  lastHandoff,
  onHistoryRecord,
}) => {
  const [subMode, setSubMode] = useState<LoopMode>(preferredSubMode ?? 'pareto');
  const [paretoItems, setParetoItems] = useState<ParetoItemInput[]>(() => createSampleParetoItems());
  const [paretoResult, setParetoResult] = useState<ParetoResult | null>(null);
  const [paretoError, setParetoError] = useState<string | null>(null);

  const [localFishbone, setLocalFishbone] = useState<FishboneData>(() => createSampleFishbone());
  const [localEightD, setLocalEightD] = useState<EightDStep[]>(() => createSampleEightD());

  const fishbone = controlledFishbone ?? localFishbone;
  const setFishbone = onChangeFishbone ?? setLocalFishbone;
  const eightD = controlledEightD ?? localEightD;
  const setEightD = onChangeEightD ?? setLocalEightD;

  useEffect(() => {
    if (preferredSubMode) {
      setSubMode(preferredSubMode);
    }
  }, [preferredSubMode, lastHandoff]);

  useEffect(() => {
    let active = true;
    const execute = async () => {
      try {
        const resp = await runParetoContract({ items: paretoItems }, bridgeConfig);
        if (!active) return;
        setParetoResult(resp.data);
        setParetoError(null);
      } catch (err: any) {
        if (!active) return;
        setParetoError(err?.message ?? (lang === 'zh' ? '帕累托分析失败' : 'Pareto analysis failed'));
      }
    };
    void execute();
    return () => {
      active = false;
    };
  }, [paretoItems, bridgeConfig, lang]);

  const addParetoRow = () => {
    setParetoItems((prev) => [
      ...prev,
      {
        id: `d-${Date.now()}`,
        category: lang === 'zh' ? `新增缺陷 #${prev.length + 1}` : `New Defect #${prev.length + 1}`,
        count: 5,
        unitCost: 10,
      },
    ]);
  };

  const exportEightDJson = () => {
    const payload = {
      app: 'AKIA-web 8D Quality Loop',
      exportedAt: new Date().toISOString(),
      problem: fishbone.problem,
      paretoTop: paretoResult?.rows.slice(0, 3) ?? [],
      fishbone,
      eightD,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `akia_8d_report_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onHistoryRecord?.('8D Loop', `${eightD.filter((s) => s.status === 'done').length}/8 done`);
  };

  const doneCount = eightD.filter((s) => s.status === 'done').length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-mode Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-5 py-3">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDED]">
            {lang === 'zh'
              ? '质量改善闭环：帕累托 · 6M 鱼骨图 · 8D 报告'
              : 'Quality Improvement Loop: Pareto · 6M Fishbone · 8D'}
          </h2>
          <p className="text-[11px] text-[#737373]">
            {lang === 'zh'
              ? '从 80/20 关键少数识别 → 6M 因果鱼骨根因拆解 → 8D 围堵与永久纠正措施闭环'
              : 'Vital-few 80/20 defect triage → 6M Ishikawa root-cause diagram → D1–D8 closed-loop tracking'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-[#2E2E2E] bg-[#141414] p-1">
          {(
            [
              { id: 'pareto', zh: '帕累托 80/20', en: 'Pareto 80/20' },
              { id: 'fishbone', zh: '6M 鱼骨图', en: '6M Fishbone' },
              { id: 'eight_d', zh: `8D 闭环 (${doneCount}/8)`, en: `8D Loop (${doneCount}/8)` },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSubMode(m.id)}
              className={`akia-btn-secondary rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subMode === m.id
                  ? 'bg-[#2A2A2A] text-[#EDEDED]'
                  : 'text-[#8C8C8C] hover:text-[#EDEDED]'
              }`}
            >
              {lang === 'zh' ? m.zh : m.en}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {lastHandoff && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#4F73DC]/45 bg-[#4F73DC]/10 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <span className="mr-2 font-mono text-[10px] font-semibold uppercase text-[#8EABEA]">
                {lastHandoff.source} → 8D · {lastHandoff.timestamp}
              </span>
              <span className="font-medium text-[#EDEDED]">
                {lang === 'zh' ? lastHandoff.titleZh : lastHandoff.titleEn}
              </span>
            </div>
            <span className="shrink-0 text-[11px] text-[#A3A3A3]">
              {lang === 'zh' ? '已自动同步至鱼骨图问题头与 D2 / D3 / D4' : 'Synced to Fishbone head & D2 / D3 / D4'}
            </span>
          </div>
        )}
        {subMode === 'pareto' && (
          <div className="space-y-4">
            {paretoError && (
              <div className="rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-2 text-xs text-[#FF7B7B]">
                {paretoError}
              </div>
            )}

            {paretoResult && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                    <div className="text-[11px] text-[#737373]">
                      {lang === 'zh' ? '总不良数' : 'Total Defects'}
                    </div>
                    <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">
                      {paretoResult.totalCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                    <div className="text-[11px] text-[#737373]">
                      {lang === 'zh' ? '关键少数 (A 类)' : 'Vital Few (Class A)'}
                    </div>
                    <div className="mt-1 text-xl font-semibold text-[#8EABEA] tabular-nums">
                      {paretoResult.vitalFewCount} {lang === 'zh' ? '项' : 'items'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                    <div className="text-[11px] text-[#737373]">
                      {lang === 'zh' ? 'A 类累计占比' : 'Class A Share'}
                    </div>
                    <div className="mt-1 text-xl font-semibold text-[#E5B85C] tabular-nums">
                      {paretoResult.vitalFewSharePct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                    <div className="text-[11px] text-[#737373]">
                      {lang === 'zh' ? '质量损失估算' : 'Est. Quality Cost'}
                    </div>
                    <div className="mt-1 text-xl font-semibold text-[#FF7B7B] tabular-nums">
                      ¥{paretoResult.totalCost.toLocaleString()}
                    </div>
                  </div>
                </div>

                <ParetoChartCanvas result={paretoResult} lang={lang} />
              </>
            )}

            {/* Editable defect categories table */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '缺陷分类明细（实时重排 80/20）' : 'Defect Categories (Live 80/20 Ranking)'}
                </h3>
                <button
                  type="button"
                  onClick={addParetoRow}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#555]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{lang === 'zh' ? '新增缺陷项' : 'Add Category'}</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#2A2A2A] text-[11px] text-[#737373]">
                    <tr>
                      <th className="py-2 pr-3">{lang === 'zh' ? '缺陷类别' : 'Defect Category'}</th>
                      <th className="w-28 py-2 pr-3">{lang === 'zh' ? '频次' : 'Count'}</th>
                      <th className="w-28 py-2 pr-3">{lang === 'zh' ? '单件损失 (¥)' : 'Unit Cost'}</th>
                      <th className="w-24 py-2 pr-3">{lang === 'zh' ? '累计占比' : 'Cum %'}</th>
                      <th className="w-20 py-2 pr-3">ABC</th>
                      <th className="w-10 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252525]">
                    {paretoItems.map((item) => {
                      const stats = paretoResult?.rows.find((r) => r.id === item.id);
                      return (
                        <tr key={item.id}>
                          <td className="py-2 pr-3">
                            <input
                              type="text"
                              value={item.category}
                              onChange={(e) =>
                                setParetoItems((prev) =>
                                  prev.map((p) => (p.id === item.id ? { ...p, category: e.target.value } : p)),
                                )
                              }
                              className="w-full rounded-md border border-[#333333] bg-[#141414] px-2.5 py-1 text-xs text-[#EDEDED]"
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <NumberInput
                              value={item.count}
                              min={0}
                              step={1}
                              compact
                              onValueChange={(v) =>
                                setParetoItems((prev) =>
                                  prev.map((p) =>
                                    p.id === item.id
                                      ? { ...p, count: Math.max(0, Number(v) || 0) }
                                      : p,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <NumberInput
                              value={item.unitCost ?? 0}
                              min={0}
                              step={1}
                              compact
                              onValueChange={(v) =>
                                setParetoItems((prev) =>
                                  prev.map((p) =>
                                    p.id === item.id
                                      ? { ...p, unitCost: Math.max(0, Number(v) || 0) }
                                      : p,
                                  ),
                                )
                              }
                            />
                          </td>
                          <td className="py-2 pr-3 text-[#D4D4D4] tabular-nums">
                            {stats ? `${stats.cumulativePct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2 pr-3">
                            {stats && (
                              <span
                                className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  stats.abcClass === 'A'
                                    ? 'bg-[#4F73DC]/25 text-[#8EABEA]'
                                    : stats.abcClass === 'B'
                                      ? 'bg-[#C4922A]/20 text-[#E5B85C]'
                                      : 'bg-[#2A2A2A] text-[#A3A3A3]'
                                }`}
                              >
                                {stats.abcClass}
                              </span>
                            )}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setParetoItems((prev) =>
                                  prev.length > 1 ? prev.filter((p) => p.id !== item.id) : prev,
                                )
                              }
                              className="rounded p-1 text-[#737373] hover:bg-[#2A2A2A] hover:text-[#FF7B7B]"
                              title={lang === 'zh' ? '删除' : 'Remove'}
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

        {subMode === 'fishbone' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
              <label className="text-xs font-medium text-[#A3A3A3]">
                {lang === 'zh' ? '质量问题（鱼头）：' : 'Problem Statement (Head):'}
              </label>
              <input
                type="text"
                value={fishbone.problem}
                onChange={(e) => setFishbone((prev) => ({ ...prev, problem: e.target.value }))}
                className="min-w-[260px] flex-1 rounded-lg border border-[#333333] bg-[#141414] px-3 py-1.5 text-xs text-[#EDEDED]"
              />
            </div>

            <FishboneDiagramCanvas data={fishbone} lang={lang} />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {FISHBONE_KEYS.map((b) => (
                <div key={b.key} className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#8EABEA]">
                      {lang === 'zh' ? b.zh : b.en}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFishbone((prev) => ({
                          ...prev,
                          branches: {
                            ...prev.branches,
                            [b.key]: [...prev.branches[b.key], lang === 'zh' ? '新增原因' : 'New cause'],
                          },
                        }))
                      }
                      className="rounded border border-[#333333] bg-[#242424] px-1.5 py-0.5 text-[10px] text-[#D4D4D4] hover:border-[#555]"
                    >
                      + {lang === 'zh' ? '添加' : 'Add'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {fishbone.branches[b.key].map((cause, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={cause}
                          onChange={(e) =>
                            setFishbone((prev) => ({
                              ...prev,
                              branches: {
                                ...prev.branches,
                                [b.key]: prev.branches[b.key].map((c, i) =>
                                  i === idx ? e.target.value : c,
                                ),
                              },
                            }))
                          }
                          className="min-w-0 flex-1 rounded border border-[#333333] bg-[#141414] px-2 py-1 text-xs text-[#EDEDED]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFishbone((prev) => ({
                              ...prev,
                              branches: {
                                ...prev.branches,
                                [b.key]: prev.branches[b.key].filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          className="rounded p-1 text-[#737373] hover:text-[#FF7B7B]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subMode === 'eight_d' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div>
                <div className="text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? `8D 问题解决进度：${doneCount} / 8 已关闭` : `8D Closure Progress: ${doneCount} / 8 Done`}
                </div>
                <div className="mt-2 h-2 w-64 overflow-hidden rounded-full bg-[#2A2A2A]">
                  <div
                    className="h-full bg-[#3E9B68] transition-all duration-300"
                    style={{ width: `${(doneCount / 8) * 100}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={exportEightDJson}
                className="akia-btn-primary flex items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3.5 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '导出 8D 闭环报告 (JSON)' : 'Export 8D Report (JSON)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {eightD.map((step, idx) => (
                <div
                  key={step.code}
                  className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#262626] px-2 py-0.5 font-mono text-xs font-semibold text-[#8EABEA]">
                        {step.code}
                      </span>
                      <span className="text-xs font-medium text-[#EDEDED]">
                        {lang === 'zh' ? step.titleZh : step.titleEn}
                      </span>
                    </div>
                    <select
                      value={step.status}
                      onChange={(e) =>
                        setEightD((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, status: e.target.value as EightDStep['status'] }
                              : s,
                          ),
                        )
                      }
                      className={`rounded-md border px-2 py-0.5 text-[11px] ${
                        step.status === 'done'
                          ? 'border-[#3E9B68]/40 bg-[#3E9B68]/15 text-[#3E9B68]'
                          : step.status === 'in_progress'
                            ? 'border-[#C4922A]/40 bg-[#C4922A]/15 text-[#E5B85C]'
                            : 'border-[#333333] bg-[#141414] text-[#A3A3A3]'
                      }`}
                    >
                      <option value="done">{lang === 'zh' ? '已完成' : 'Done'}</option>
                      <option value="in_progress">{lang === 'zh' ? '进行中' : 'In Progress'}</option>
                      <option value="pending">{lang === 'zh' ? '待启动' : 'Pending'}</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={step.owner}
                    onChange={(e) =>
                      setEightD((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, owner: e.target.value } : s)),
                      )
                    }
                    placeholder={lang === 'zh' ? '责任人 / 部门' : 'Owner'}
                    className="mb-2 w-full rounded border border-[#2E2E2E] bg-[#141414] px-2.5 py-1 text-[11px] text-[#A3A3A3]"
                  />
                  <textarea
                    rows={2}
                    value={step.content}
                    onChange={(e) =>
                      setEightD((prev) =>
                        prev.map((s, i) => (i === idx ? { ...s, content: e.target.value } : s)),
                      )
                    }
                    className="w-full rounded border border-[#2E2E2E] bg-[#141414] p-2 text-xs text-[#D4D4D4]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
