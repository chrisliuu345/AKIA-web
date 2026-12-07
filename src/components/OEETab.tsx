import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { analyzeOEE, type OEEResult, type ResourceRow } from '../analysis/ie';
import { OEE_GOOD, OEE_WORLD_CLASS } from '../analysis/constants';
import {
  DEFAULT_BRIDGE_CONFIG,
  runOeeContract,
  type BridgeConfig,
  type ExecutionMeta,
} from '../api/akiaClient';
import { createSampleOEEResources } from '../lib/dataLoader';
import { exportRecordsToCsv, exportRecordsToExcel } from '../lib/reportExporter';
import { NumberInput } from './NumberInput';

interface OEETabProps {
  resources: ResourceRow[];
  onChangeResources: (rows: ResourceRow[]) => void;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onComputed: (res: OEEResult) => void;
}

export const OEETab: React.FC<OEETabProps> = ({
  resources,
  onChangeResources,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onComputed,
}) => {
  const [groupBy, setGroupBy] = useState<'all' | 'group' | 'shift'>('group');
  const [result, setResult] = useState<OEEResult>(() => analyzeOEE(resources, 'group'));
  const [execMeta, setExecMeta] = useState<ExecutionMeta | null>(null);

  useEffect(() => {
    let cancelled = false;
    void runOeeContract({ resources, groupBy }, bridgeConfig)
      .then(({ data, meta }) => {
        if (cancelled) return;
        setResult(data);
        setExecMeta(meta);
        onComputed(data);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setResult({
          overall: null,
          buckets: [],
          warnings: [],
          error: err?.message ?? (lang === 'zh' ? 'OEE 计算失败' : 'OEE calculation failed'),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [resources, groupBy, bridgeConfig]);

  const updateRow = (id: string, field: keyof ResourceRow, value: string | number) => {
    onChangeResources(
      resources.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };

  const addRow = () => {
    onChangeResources([
      ...resources,
      {
        id: `r-${Date.now()}`,
        name: `EQ-${String(resources.length + 1).padStart(2, '0')}`,
        group: lang === 'zh' ? '机加一课' : 'Machining 1',
        shift: lang === 'zh' ? '白班' : 'Day',
        availableTime: 8,
        downtime: 0.5,
        idealCycleTime: 20,
        totalQty: 1200,
        goodQty: 1180,
      },
    ]);
  };

  const removeRow = (id: string) => {
    onChangeResources(resources.filter((r) => r.id !== id));
  };

  const oeeColor = (oee: number) => {
    if (oee >= OEE_WORLD_CLASS) return 'text-[#3E9B68]';
    if (oee >= OEE_GOOD) return 'text-[#C4922A]';
    return 'text-[#E00000]';
  };

  const buildExportRows = () =>
    resources.map((r) => ({
      Equipment: r.name,
      Group: r.group,
      Shift: r.shift,
      Available_h: r.availableTime,
      Downtime_h: r.downtime,
      Ideal_CT_s: r.idealCycleTime,
      Total_Qty: r.totalQty,
      Good_Qty: r.goodQty,
    }));

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'OEE 设备综合效率分析' : 'OEE Equipment Effectiveness'}
          </h2>
          <p className="text-xs text-[#737373]">
            {lang === 'zh'
              ? 'OEE = 可用率(A) × 性能(P) × 良品率(Q) · 时间损失分解'
              : 'OEE = Availability × Performance × Quality · Time Loss Breakdown'}
            {execMeta && execMeta.source !== 'standalone' && (
              <span className="ml-2 font-mono text-[#8EABEA] tabular-nums">
                · {execMeta.source === 'bridge' ? 'FastAPI Bridge' : 'Bridge Fallback'} ({execMeta.durationMs}ms)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-[#333333] bg-[#1C1C1C] p-0.5 text-xs">
            {(
              [
                ['all', lang === 'zh' ? '全部汇总' : 'All'],
                ['group', lang === 'zh' ? '按车间分组' : 'By Group'],
                ['shift', lang === 'zh' ? '按班次' : 'By Shift'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setGroupBy(val)}
                className={`rounded-md px-2.5 py-1 ${
                  groupBy === val ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3] hover:text-[#EDEDED]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={addRow}
            className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '新增设备记录' : 'Add Row'}
          </button>
          <button
            onClick={() => exportRecordsToExcel(buildExportRows(), 'OEE_Ledger', 'akia_oee_ledger')}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
            title={lang === 'zh' ? '导出标准化 Excel (.xlsx)' : 'Export Excel (.xlsx)'}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E9B68]" />
            <span>Excel</span>
          </button>
          <button
            onClick={() => exportRecordsToCsv(buildExportRows(), 'akia_oee_ledger')}
            className="akia-btn-secondary flex items-center gap-1 rounded-[9px] border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:text-[#EDEDED]"
            title={lang === 'zh' ? '导出 CSV 表格' : 'Export CSV'}
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            onClick={() => onChangeResources(createSampleOEEResources())}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {lang === 'zh' ? '恢复示例' : 'Reset Sample'}
          </button>
        </div>
      </div>

      {/* Overall & Bucket OEE Cards */}
      {result.error ? (
        <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 p-3 text-xs text-[#FF8080]">
          {result.error}
        </div>
      ) : (
        <>
          {result.overall && (
            <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Overall OEE Hero Card */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-[#A3A3A3]">
                    {lang === 'zh' ? '综合 OEE (加权)' : 'Overall Weighted OEE'}
                  </span>
                  <span className="rounded bg-[#2A2A2A] px-2 py-0.5 text-[11px] text-[#EDEDED]">
                    {lang === 'zh' ? result.overall.gradeZh : result.overall.gradeEn}
                  </span>
                </div>
                <div className={`mt-2 text-3xl font-semibold tabular-nums ${oeeColor(result.overall.oee)}`}>
                  {(result.overall.oee * 100).toFixed(1)}%
                </div>
                <div className="mt-3 space-y-2 text-xs tabular-nums">
                  {[
                    { k: 'A', v: result.overall.availability, color: '#4F73DC' },
                    { k: 'P', v: result.overall.performance ?? 1, color: '#8E7CFF' },
                    { k: 'Q', v: result.overall.quality ?? 1, color: '#3E9B68' },
                  ].map((item) => (
                    <div key={item.k} className="grid grid-cols-[20px_1fr_52px] items-center gap-2">
                      <span className="text-[#A3A3A3]">{item.k}</span>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[#222222]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, item.v * 100)).toFixed(1)}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                      <span className="text-right text-[#EDEDED]">{(item.v * 100).toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Time Loss Breakdown */}
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 lg:col-span-2">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#EDEDED]">
                    {lang === 'zh' ? '计划可用时间与三大损失分解 (小时)' : 'Available Time & Loss Breakdown (h)'}
                  </span>
                  <span className="text-xs text-[#737373] tabular-nums">
                    {lang === 'zh' ? '总可用' : 'Total Avail'}: {result.overall.availableH} h
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    {
                      label: lang === 'zh' ? '有效产出时间' : 'Valuable Operating',
                      val: result.overall.losses.valueTimeH,
                      color: '#3E9B68',
                    },
                    {
                      label: lang === 'zh' ? '停机损失' : 'Downtime Loss',
                      val: result.overall.losses.downtimeH,
                      color: '#E00000',
                    },
                    {
                      label: lang === 'zh' ? '速度/小停损失' : 'Speed Loss',
                      val: result.overall.losses.speedLossH,
                      color: '#C4922A',
                    },
                    {
                      label: lang === 'zh' ? '质量废品损失' : 'Quality Loss',
                      val: result.overall.losses.qualityLossH,
                      color: '#9A3A62',
                    },
                  ].map((loss) => {
                    const pct =
                      result.overall!.availableH > 0
                        ? (loss.val / result.overall!.availableH) * 100
                        : 0;
                    return (
                      <div key={loss.label} className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3">
                        <div className="text-[11px] text-[#737373]">{loss.label}</div>
                        <div className="mt-1 text-lg font-semibold tabular-nums" style={{ color: loss.color }}>
                          {loss.val.toFixed(2)}h
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-[#222222]">
                          <div
                            className="h-full rounded"
                            style={{ width: `${Math.min(100, pct)}%`, backgroundColor: loss.color }}
                          />
                        </div>
                        <div className="mt-1 text-[11px] text-[#A3A3A3] tabular-nums">{pct.toFixed(1)}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Group Buckets */}
          {groupBy !== 'all' && result.buckets.length > 0 && (
            <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
              {result.buckets.map((b) => (
                <div key={b.label} className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-medium text-[#EDEDED]">{b.label}</span>
                    <span className="text-[11px] text-[#737373]">
                      {b.rows} {lang === 'zh' ? '台/班' : 'records'} · {lang === 'zh' ? b.gradeZh : b.gradeEn}
                    </span>
                  </div>
                  <div className={`mt-1 text-2xl font-semibold tabular-nums ${oeeColor(b.oee)}`}>
                    {(b.oee * 100).toFixed(1)}%
                  </div>
                  <div className="mt-2 flex gap-3 text-[11px] text-[#A3A3A3] tabular-nums">
                    <span>A {(b.availability * 100).toFixed(1)}%</span>
                    <span>P {((b.performance ?? 1) * 100).toFixed(1)}%</span>
                    <span>Q {((b.quality ?? 1) * 100).toFixed(1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Editable Resource Table */}
      <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-medium text-[#EDEDED]">
            {lang === 'zh' ? '资源/设备台账数据 (实时编辑即算)' : 'Equipment Resource Ledger (Live Editable)'}
          </h3>
          <span className="text-[11px] text-[#737373]">
            {resources.length} {lang === 'zh' ? '条记录' : 'rows'}
          </span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-[#333333]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#222222] text-[#A3A3A3]">
              <tr>
                <th className="px-2.5 py-2">{lang === 'zh' ? '设备名称' : 'Equipment'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '车间/组' : 'Group'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '班次' : 'Shift'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '可用(h)' : 'Avail(h)'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '停机(h)' : 'Down(h)'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '理想节拍(s)' : 'Ideal CT(s)'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '总产量' : 'Total Qty'}</th>
                <th className="px-2.5 py-2">{lang === 'zh' ? '良品数' : 'Good Qty'}</th>
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222222] bg-[#101010] tabular-nums">
              {resources.map((row) => (
                <tr key={row.id} className="hover:bg-[#1A1A1A]">
                  <td className="px-2 py-1.5">
                    <input
                      value={row.name}
                      onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                      className="w-32 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={row.group}
                      onChange={(e) => updateRow(row.id, 'group', e.target.value)}
                      className="w-24 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={row.shift}
                      onChange={(e) => updateRow(row.id, 'shift', e.target.value)}
                      className="w-16 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  {(
                    [
                      ['availableTime', 0.1],
                      ['downtime', 0.1],
                      ['idealCycleTime', 1],
                      ['totalQty', 10],
                      ['goodQty', 10],
                    ] as const
                  ).map(([field, step]) => (
                    <td key={field} className="px-2 py-1.5">
                      <NumberInput
                        step={step}
                        min={0}
                        compact
                        value={row[field]}
                        onValueChange={(v) => updateRow(row.id, field, Math.max(0, Number(v) || 0))}
                        className="w-[88px]"
                      />
                    </td>
                  ))}
                  <td className="px-2 py-1.5 text-center">
                    <button
                      onClick={() => removeRow(row.id)}
                      className="rounded p-1 text-[#737373] hover:bg-[#2A2A2A] hover:text-[#E00000]"
                      title={lang === 'zh' ? '删除行' : 'Delete row'}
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
