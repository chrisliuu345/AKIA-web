import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ControlPlanRow } from '../analysis/fmea';
import {
  analyzeLotClosure,
  detectBatchColumn,
  type LotAqlRecord,
  type MsaGateConfig,
  type QualityCharacteristic,
} from '../analysis/qualityClosure';
import type { EightDStep } from '../analysis/qualityEngineering';
import type { SPCResult } from '../analysis/spc';
import type { AnomalyHandoffPayload } from '../lib/anomalyHandoff';
import type { DataTable } from '../lib/dataLoader';
import { exportRecordsToCsv, exportRecordsToExcel } from '../lib/reportExporter';
import { NumberInput } from './NumberInput';
import type { TabKey } from './Sidebar';

interface LotClosureTabProps {
  table: DataTable;
  controlPlan: ControlPlanRow[];
  characteristics: QualityCharacteristic[];
  onChangeCharacteristics: (next: QualityCharacteristic[]) => void;
  msaGateConfig: MsaGateConfig;
  onChangeMsaGateConfig: (next: MsaGateConfig) => void;
  spcResult: SPCResult | null;
  lotAqlRecords: LotAqlRecord[];
  eightD: EightDStep[];
  onDispatchAnomalyTo8D?: (payload: AnomalyHandoffPayload) => void;
  onNavigate: (tab: TabKey) => void;
  lang: 'zh' | 'en';
}

export const LotClosureTab: React.FC<LotClosureTabProps> = ({
  table,
  controlPlan,
  characteristics,
  onChangeCharacteristics,
  msaGateConfig,
  onChangeMsaGateConfig,
  spcResult,
  lotAqlRecords,
  eightD,
  onDispatchAnomalyTo8D,
  onNavigate,
  lang,
}) => {
  const zh = lang === 'zh';
  const [selectedCharId, setSelectedCharId] = useState<string>(characteristics[0]?.id ?? '');
  const [groupColumn, setGroupColumn] = useState<string>(() => detectBatchColumn(table));
  const [measurementColumn, setMeasurementColumn] = useState<string>(
    () =>
      characteristics[0]?.measurementColumn ??
      table.numericColumns[0] ??
      table.columns[0] ??
      '',
  );

  useEffect(() => {
    if (!table.columns.includes(groupColumn)) {
      setGroupColumn(detectBatchColumn(table));
    }
    if (measurementColumn && !table.numericColumns.includes(measurementColumn)) {
      setMeasurementColumn(table.numericColumns[0] ?? table.columns[0] ?? '');
    }
  }, [table]);

  useEffect(() => {
    if (characteristics.length > 0 && !characteristics.some((c) => c.id === selectedCharId)) {
      setSelectedCharId(characteristics[0].id);
    }
  }, [characteristics, selectedCharId]);

  const activeChar = useMemo(
    () =>
      characteristics.find((c) => c.id === selectedCharId) ??
      characteristics.find((c) => c.measurementColumn === measurementColumn) ??
      characteristics[0] ??
      null,
    [characteristics, selectedCharId, measurementColumn],
  );

  const summary = useMemo(
    () =>
      analyzeLotClosure({
        table,
        groupColumn,
        measurementColumn: activeChar?.measurementColumn || measurementColumn,
        characteristic: activeChar,
        msaGateConfig,
        spcResult,
        aqlRecords: lotAqlRecords,
        eightD,
      }),
    [table, groupColumn, measurementColumn, activeChar, msaGateConfig, spcResult, lotAqlRecords, eightD],
  );

  const updateChar = (id: string, patch: Partial<QualityCharacteristic>) => {
    onChangeCharacteristics(characteristics.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addCharacteristic = () => {
    const col = table.numericColumns[0] ?? table.columns[0] ?? '';
    const nextId = `char-${Date.now()}`;
    const created: QualityCharacteristic = {
      id: nextId,
      name: zh ? `新质量特性 ${characteristics.length + 1}` : `Characteristic ${characteristics.length + 1}`,
      controlPlanOpNo: controlPlan[0]?.opNo,
      measurementColumn: col || undefined,
      gageId: 'CMM-01',
      usl: 10.4,
      lsl: 9.6,
      target: 10.0,
      ucl: null,
      cl: null,
      lcl: null,
      latestMsa: null,
    };
    onChangeCharacteristics([...characteristics, created]);
    setSelectedCharId(nextId);
  };

  const gate = summary.msaGate;
  const gateBadgeCls =
    gate.status === 'blocked'
      ? 'border-[#E00000]/50 bg-[#E00000]/12 text-[#FF7B7B]'
      : gate.status === 'marginal'
        ? 'border-[#C4922A]/50 bg-[#C4922A]/12 text-[#E5B85C]'
        : gate.status === 'pass'
          ? 'border-[#3E9B68]/50 bg-[#3E9B68]/12 text-[#3E9B68]'
          : 'border-[#333333] bg-[#242424] text-[#A3A3A3]';

  const exportRows = () =>
    summary.rows.map((r) => ({
      Lot_ID: r.lotId,
      N: r.sampleCount,
      Mean: r.mean ?? '',
      Std: r.std ?? '',
      OOS_Count: r.oosCount,
      SPC_Violations: r.spcViolationCount,
      Cpk: r.cpk ?? '',
      AQL_Verdict: r.aqlRecord ? (r.aqlRecord.accepted ? 'ACCEPT' : 'REJECT') : 'N/A',
      Open_8D: r.openEightDCount,
      Verdict: r.verdict.toUpperCase(),
      Reasons: (zh ? r.reasonsZh : r.reasonsEn).join(' | '),
    }));

  const parseNullableNumber = (raw: string): number | null => {
    const t = raw.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {zh ? '质量特性与批次 / 班次判定闭环' : 'Quality Characteristics & Lot Closure'}
          </h2>
          <p className="text-xs text-[#737373]">
            {zh
              ? '串联控制计划、规格/控制限、可配置 MSA 量具门禁、AQL 抽样结论与 8D 未关闭案例'
              : 'Links Control Plan, specs/limits, configurable MSA release gate, AQL verdicts & open 8D loops'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportRecordsToExcel(exportRows(), 'Lot_Closure', 'akia_lot_closure')}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E9B68]" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => exportRecordsToCsv(exportRows(), 'akia_lot_closure')}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#333333] bg-[#1C1C1C] px-3 py-1.5 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:text-[#EDEDED]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={addCharacteristic}
            className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{zh ? '新增特性' : 'Add Characteristic'}</span>
          </button>
        </div>
      </div>

      {/* Top Characteristic Binding & MSA Gate Configuration */}
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#EDEDED]">
              {zh ? '当前绑定质量特性' : 'Active Quality Characteristic'}
            </span>
            <select
              value={activeChar?.id ?? ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCharId(nextId);
                const found = characteristics.find((c) => c.id === nextId);
                if (found?.measurementColumn) setMeasurementColumn(found.measurementColumn);
              }}
              className="rounded-lg border border-[#333333] bg-[#141414] px-2.5 py-1 text-xs text-[#EDEDED]"
            >
              {characteristics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {activeChar && (
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {zh ? '特性名称' : 'Name'}
                </label>
                <input
                  value={activeChar.name}
                  onChange={(e) => updateChar(activeChar.id, { name: e.target.value })}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {zh ? '测量列' : 'Column'}
                </label>
                <select
                  value={activeChar.measurementColumn ?? ''}
                  onChange={(e) => {
                    const col = e.target.value;
                    updateChar(activeChar.id, { measurementColumn: col || undefined });
                    if (col) setMeasurementColumn(col);
                  }}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                >
                  {table.numericColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {zh ? '量具编号' : 'Gage ID'}
                </label>
                <input
                  value={activeChar.gageId ?? ''}
                  onChange={(e) => updateChar(activeChar.id, { gageId: e.target.value })}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {zh ? '关联控制计划工序' : 'Control Plan OP'}
                </label>
                <select
                  value={activeChar.controlPlanOpNo ?? ''}
                  onChange={(e) =>
                    updateChar(activeChar.id, { controlPlanOpNo: e.target.value || undefined })
                  }
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                >
                  <option value="">{zh ? '未绑定' : 'Unbound'}</option>
                  {controlPlan.map((cp) => (
                    <option key={cp.opNo} value={cp.opNo}>
                      {cp.opNo} · {cp.processName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">LSL / Target / USL</label>
                <div className="grid grid-cols-3 gap-1">
                  <input
                    value={activeChar.lsl ?? ''}
                    onChange={(e) => updateChar(activeChar.id, { lsl: parseNullableNumber(e.target.value) })}
                    placeholder="LSL"
                    className="w-full rounded border border-[#333333] bg-[#101010] px-1.5 py-1.5 text-center font-mono text-[11px] text-[#EDEDED]"
                  />
                  <input
                    value={activeChar.target ?? ''}
                    onChange={(e) => updateChar(activeChar.id, { target: parseNullableNumber(e.target.value) })}
                    placeholder="T"
                    className="w-full rounded border border-[#333333] bg-[#101010] px-1.5 py-1.5 text-center font-mono text-[11px] text-[#EDEDED]"
                  />
                  <input
                    value={activeChar.usl ?? ''}
                    onChange={(e) => updateChar(activeChar.id, { usl: parseNullableNumber(e.target.value) })}
                    placeholder="USL"
                    className="w-full rounded border border-[#333333] bg-[#101010] px-1.5 py-1.5 text-center font-mono text-[11px] text-[#EDEDED]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[#737373]">
                  {zh ? '分组列 (批次/班次)' : 'Group Column'}
                </label>
                <select
                  value={groupColumn}
                  onChange={(e) => setGroupColumn(e.target.value)}
                  className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 text-xs text-[#EDEDED]"
                >
                  {table.columns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Configurable MSA Gate Card */}
        <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#EDEDED]">
              {zh ? '可配置 MSA 量具门禁阈值' : 'Configurable MSA Release Gate'}
            </span>
            <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${gateBadgeCls}`}>
              {gate.releaseAllowed ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              <span>
                {gate.status === 'blocked'
                  ? zh ? '门禁拦截 · 不可放行' : 'Blocked · Hold'
                  : gate.status === 'marginal'
                    ? zh ? '边缘通过' : 'Marginal'
                    : gate.status === 'pass'
                      ? zh ? '验证通过' : 'Passed'
                      : zh ? '未验证' : 'Unverified'}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="mb-1 block text-[11px] text-[#737373]">
                {zh ? '%StudyVar 上限 (%)' : 'Max %StudyVar (%)'}
              </label>
              <NumberInput
                min={1}
                max={100}
                step={1}
                compact
                value={msaGateConfig.maxPctStudyVar}
                onValueChange={(v) =>
                  onChangeMsaGateConfig({
                    ...msaGateConfig,
                    maxPctStudyVar: Math.max(1, Math.min(100, Number(v) || 30)),
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#737373]">
                {zh ? '最小区分度 ndc' : 'Min ndc'}
              </label>
              <NumberInput
                min={1}
                max={20}
                step={1}
                compact
                value={msaGateConfig.minNdc}
                onValueChange={(v) =>
                  onChangeMsaGateConfig({
                    ...msaGateConfig,
                    minNdc: Math.max(1, Math.min(20, Math.round(Number(v) || 5))),
                  })
                }
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#A3A3A3]">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={msaGateConfig.enabled}
                onChange={(e) =>
                  onChangeMsaGateConfig({ ...msaGateConfig, enabled: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded accent-[#4F73DC]"
              />
              <span>{zh ? '启用量具门禁' : 'Enable gate'}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={msaGateConfig.blockWhenUnmeasured}
                onChange={(e) =>
                  onChangeMsaGateConfig({
                    ...msaGateConfig,
                    blockWhenUnmeasured: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded accent-[#4F73DC]"
              />
              <span>{zh ? '未绑定 MSA 时拦截放行' : 'Block when unverified'}</span>
            </label>
          </div>
          <p className="mt-2 text-[11px] text-[#737373]">
            {zh ? gate.evidenceNoteZh : gate.evidenceNoteEn}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? '批次总数' : 'Total Lots'}</div>
          <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">{summary.totalLots}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? '可放行' : 'Release'}</div>
          <div className="mt-1 text-xl font-semibold text-[#3E9B68] tabular-nums">{summary.releaseCount}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? '挂起复核' : 'Hold'}</div>
          <div className="mt-1 text-xl font-semibold text-[#C4922A] tabular-nums">{summary.holdCount}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? '拒收隔离' : 'Reject'}</div>
          <div className="mt-1 text-xl font-semibold text-[#E00000] tabular-nums">{summary.rejectCount}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? '未关闭 8D 步骤' : 'Open 8D Steps'}</div>
          <div className="mt-1 text-xl font-semibold text-[#8EABEA] tabular-nums">{summary.openEightDCount}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{zh ? 'AQL 记录数' : 'AQL Records'}</div>
          <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">{lotAqlRecords.length}</div>
        </div>
      </div>

      {/* 5-Node Evidence Chain Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        {(
          [
            {
              tab: 'control_plan' as TabKey,
              title: zh ? '1. 控制计划行' : '1. Control Plan',
              val: activeChar?.controlPlanOpNo ?? (zh ? '未绑定' : 'Unbound'),
              sub: activeChar ? `LSL ${activeChar.lsl ?? '—'} / USL ${activeChar.usl ?? '—'}` : '—',
            },
            {
              tab: 'msa' as TabKey,
              title: zh ? '2. MSA 量具门禁' : '2. MSA Gate',
              val: gate.pctStudyVar !== null ? `%SV ${gate.pctStudyVar.toFixed(1)}% · ndc ${gate.ndc}` : zh ? '未测量' : 'None',
              sub: gate.releaseAllowed ? (zh ? '允许放行判定' : 'Release eligible') : zh ? '拦截 · 仅限复核' : 'Blocked · Review only',
            },
            {
              tab: 'spc' as TabKey,
              title: zh ? '3. SPC 控制限' : '3. SPC Limits',
              val: activeChar?.cl != null ? `CL ${activeChar.cl.toFixed(3)}` : spcResult ? `CL ${spcResult.summary.centerLine.toFixed(3)}` : '—',
              sub:
                activeChar?.ucl != null && activeChar?.lcl != null
                  ? `[${activeChar.lcl.toFixed(3)}, ${activeChar.ucl.toFixed(3)}]`
                  : spcResult
                    ? `${spcResult.summary.totalViolations} ${zh ? '判异' : 'viol.'}`
                    : '—',
            },
            {
              tab: 'aql' as TabKey,
              title: zh ? '4. AQL 抽样判定' : '4. AQL Verdicts',
              val: `${lotAqlRecords.length} ${zh ? '条记录' : 'lots'}`,
              sub: zh ? '在 AQL 页写入批次' : 'Record from AQL tab',
            },
            {
              tab: 'quality_loop' as TabKey,
              title: zh ? '5. 8D 闭环案例' : '5. 8D Closure',
              val: `${eightD.length - summary.openEightDCount}/${eightD.length}`,
              sub: zh ? `${summary.openEightDCount} 步未关闭` : `${summary.openEightDCount} open`,
            },
          ]
        ).map((node) => (
          <button
            key={node.tab}
            type="button"
            onClick={() => onNavigate(node.tab)}
            className="akia-card-btn group rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3 text-left hover:border-[#5C5C5C]"
          >
            <div className="flex items-center justify-between text-[11px] text-[#737373]">
              <span>{node.title}</span>
              <ArrowUpRight className="h-3.5 w-3.5 group-hover:text-[#EDEDED]" />
            </div>
            <div className="mt-1 truncate text-xs font-semibold text-[#EDEDED] tabular-nums">{node.val}</div>
            <div className="mt-0.5 truncate text-[10px] text-[#737373] tabular-nums">{node.sub}</div>
          </button>
        ))}
      </div>

      {/* Batch / Shift Closure Table */}
      <div className="overflow-x-auto rounded-xl border border-[#333333] bg-[#101010]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#333333] bg-[#222222] text-[#A3A3A3]">
            <tr>
              <th className="px-3 py-2.5">{zh ? '批次 / 班次' : 'Lot / Shift'}</th>
              <th className="px-3 py-2.5 text-right">N</th>
              <th className="px-3 py-2.5 text-right">{zh ? '均值 ± σ' : 'Mean ± Std'}</th>
              <th className="px-3 py-2.5 text-right">OOS</th>
              <th className="px-3 py-2.5 text-right">{zh ? 'SPC 判异' : 'SPC Viol.'}</th>
              <th className="px-3 py-2.5 text-right">Cpk</th>
              <th className="px-3 py-2.5">{zh ? 'AQL 判定' : 'AQL'}</th>
              <th className="px-3 py-2.5">{zh ? '综合结论' : 'Verdict'}</th>
              <th className="px-3 py-2.5">{zh ? '判定依据 / 降级原因' : 'Reasons'}</th>
              <th className="px-3 py-2.5 text-right">{zh ? '闭环操作' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222222] tabular-nums">
            {summary.rows.map((row) => {
              const badge =
                row.verdict === 'reject'
                  ? {
                      cls: 'border-[#E00000]/45 bg-[#E00000]/15 text-[#FF7B7B]',
                      icon: <XCircle className="h-3.5 w-3.5" />,
                      label: zh ? '拒收隔离' : 'Reject',
                    }
                  : row.verdict === 'hold'
                    ? {
                        cls: 'border-[#C4922A]/45 bg-[#C4922A]/15 text-[#E5B85C]',
                        icon: <AlertTriangle className="h-3.5 w-3.5" />,
                        label: zh ? '挂起复核' : 'Hold',
                      }
                    : {
                        cls: 'border-[#3E9B68]/45 bg-[#3E9B68]/15 text-[#3E9B68]',
                        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
                        label: zh ? '可放行' : 'Release',
                      };
              return (
                <tr key={row.lotId} className="hover:bg-[#1C1C1C]">
                  <td className="px-3 py-2 font-mono font-medium text-[#8EABEA]">{row.lotId}</td>
                  <td className="px-3 py-2 text-right text-[#EDEDED]">{row.sampleCount}</td>
                  <td className="px-3 py-2 text-right text-[#D4D4D4]">
                    {row.mean !== null
                      ? `${row.mean.toFixed(3)} ± ${(row.std ?? 0).toFixed(3)}`
                      : '—'}
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${row.oosCount > 0 ? 'text-[#E00000]' : 'text-[#737373]'}`}>
                    {row.oosCount}
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${row.spcViolationCount > 0 ? 'text-[#C4922A]' : 'text-[#737373]'}`}>
                    {row.spcViolationCount}
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${row.cpk !== null && row.cpk < 1.0 ? 'text-[#E00000]' : 'text-[#EDEDED]'}`}>
                    {row.cpk !== null ? row.cpk.toFixed(2) : '—'}
                  </td>
                  <td className="px-3 py-2">
                    {row.aqlRecord ? (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          row.aqlRecord.accepted
                            ? 'border-[#3E9B68]/40 bg-[#3E9B68]/12 text-[#3E9B68]'
                            : 'border-[#E00000]/40 bg-[#E00000]/12 text-[#FF7B7B]'
                        }`}
                      >
                        {row.aqlRecord.accepted ? (zh ? '接收' : 'ACC') : zh ? '拒收' : 'REJ'} ({row.aqlRecord.observedDefects}/{row.aqlRecord.ac})
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#737373]">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                      {badge.icon}
                      <span>{badge.label}</span>
                    </span>
                  </td>
                  <td className="max-w-[260px] px-3 py-2 text-[11px] text-[#A3A3A3]">
                    {(zh ? row.reasonsZh : row.reasonsEn).length > 0
                      ? (zh ? row.reasonsZh : row.reasonsEn).join(' · ')
                      : zh ? '全部条件满足' : 'All checks passed'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {row.verdict !== 'release' && onDispatchAnomalyTo8D && (
                      <button
                        type="button"
                        onClick={() =>
                          onDispatchAnomalyTo8D({
                            source: 'capability',
                            titleZh: `[批次异常] ${row.lotId} (${summary.characteristicName})`,
                            titleEn: `[Lot Issue] ${row.lotId} (${summary.characteristicName})`,
                            summaryZh: `批次 ${row.lotId} 综合判定为「${row.verdict === 'reject' ? '拒收隔离' : '挂起复核'}」：${row.reasonsZh.join('；')}。`,
                            summaryEn: `Lot ${row.lotId} verdict is ${row.verdict.toUpperCase()}: ${row.reasonsEn.join('; ')}.`,
                            containmentZh: `立即冻结批次 ${row.lotId} 放行权限，执行加严抽检/隔离并复核量具状态。`,
                            containmentEn: `Hold lot ${row.lotId}, perform tightened screening/containment, and verify gage status.`,
                            evidenceZh: `N=${row.sampleCount}, 均值=${row.mean ?? '—'}, OOS=${row.oosCount}, SPC判异=${row.spcViolationCount}, Cpk=${row.cpk ?? '—'}。${gate.evidenceNoteZh}`,
                            evidenceEn: `N=${row.sampleCount}, mean=${row.mean ?? '—'}, OOS=${row.oosCount}, SPC=${row.spcViolationCount}, Cpk=${row.cpk ?? '—'}. ${gate.evidenceNoteEn}`,
                            branchHint: gate.releaseAllowed ? 'method' : 'measurement',
                            timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
                          })
                        }
                        className="akia-btn-secondary inline-flex items-center gap-1 rounded-md border border-[#333333] bg-[#1C1C1C] px-2 py-1 text-[11px] text-[#EDEDED] hover:border-[#E00000]/60"
                      >
                        <Send className="h-3 w-3" />
                        <span>{zh ? '带入 8D' : 'To 8D'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
