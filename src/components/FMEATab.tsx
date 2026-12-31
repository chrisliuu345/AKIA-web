import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Download,
  FileSpreadsheet,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  calcRpn,
  createDefaultFmea,
  getFmeaStats,
  getRiskLevel,
  type ControlPlanRow,
  type FMEAItem,
} from '../analysis/fmea';
import { RPN_HIGH } from '../analysis/constants';
import {
  DEFAULT_MSA_GATE_CONFIG,
  evaluateMsaGate,
  type MsaGateConfig,
  type QualityCharacteristic,
} from '../analysis/qualityClosure';
import {
  DEFAULT_BRIDGE_CONFIG,
  runFmeaControlPlanContract,
  type BridgeConfig,
} from '../api/akiaClient';
import { exportRecordsToCsv, exportRecordsToExcel } from '../lib/reportExporter';
import { NumberInput } from './NumberInput';
import type { TabKey } from './Sidebar';

interface FMEATabProps {
  modeView: 'fmea' | 'control_plan';
  items: FMEAItem[];
  onChangeItems: (items: FMEAItem[]) => void;
  controlPlan: ControlPlanRow[];
  onGenerateControlPlan: (rows: ControlPlanRow[]) => void;
  characteristics?: QualityCharacteristic[];
  msaGateConfig?: MsaGateConfig;
  numericColumns?: string[];
  onChangeCharacteristics?: (next: QualityCharacteristic[]) => void;
  onNavigate?: (tab: TabKey) => void;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
}

export const FMEATab: React.FC<FMEATabProps> = ({
  modeView,
  items,
  onChangeItems,
  controlPlan,
  onGenerateControlPlan,
  characteristics = [],
  msaGateConfig = DEFAULT_MSA_GATE_CONFIG,
  numericColumns = [],
  onChangeCharacteristics,
  onNavigate,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
}) => {
  const [fmeaType, setFmeaType] = useState<'pfmea' | 'dfmea'>('pfmea');
  const [rpnThreshold, setRpnThreshold] = useState<number>(RPN_HIGH);

  const stats = getFmeaStats(items);

  const updateItem = (id: string, patch: Partial<FMEAItem>) => {
    onChangeItems(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const addItem = () => {
    onChangeItems([
      ...items,
      {
        id: `fmea-${Date.now()}`,
        function: lang === 'zh' ? '新工序/功能' : 'New Process / Function',
        failureMode: lang === 'zh' ? '失效模式' : 'Failure Mode',
        effect: lang === 'zh' ? '影响后果' : 'Effect',
        severity: 6,
        cause: lang === 'zh' ? '潜在原因' : 'Potential Cause',
        occurrence: 4,
        control: lang === 'zh' ? '现行控制' : 'Current Control',
        detection: 5,
        recommendedAction: lang === 'zh' ? '改进措施' : 'Recommended Action',
        responsible: lang === 'zh' ? '负责人' : 'Owner',
        actionStatus: lang === 'zh' ? '未开始' : 'Open',
      },
    ]);
  };

  const sortByRpn = () => {
    onChangeItems([...items].sort((a, b) => calcRpn(b) - calcRpn(a)));
  };

  const switchPreset = (type: 'pfmea' | 'dfmea') => {
    setFmeaType(type);
    onChangeItems(createDefaultFmea(type));
  };

  const handleGenerateCP = async () => {
    const { data: rows } = await runFmeaControlPlanContract({ items, rpnThreshold }, bridgeConfig);
    onGenerateControlPlan(rows);
  };

  const bindRowColumn = (row: ControlPlanRow, col: string) => {
    if (!onChangeCharacteristics) return;
    const existing = characteristics.find((c) => c.controlPlanOpNo === row.opNo);
    if (existing) {
      onChangeCharacteristics(
        characteristics.map((c) =>
          c.id === existing.id ? { ...c, measurementColumn: col || undefined } : c,
        ),
      );
      return;
    }
    if (!col) return;
    onChangeCharacteristics([
      ...characteristics,
      {
        id: `char-${row.opNo}-${Date.now()}`,
        name: `${row.opNo} ${row.characteristic}`,
        controlPlanOpNo: row.opNo,
        measurementColumn: col,
        gageId: row.evaluationMethod || 'CMM / 量具',
        usl: null,
        lsl: null,
        target: null,
        ucl: null,
        cl: null,
        lcl: null,
        latestMsa: null,
      },
    ]);
  };

  if (modeView === 'control_plan') {
    return (
      <div className="h-full overflow-y-auto p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-medium text-[#EDEDED]">
              {lang === 'zh' ? '控制计划 (Control Plan)' : 'Control Plan'}
            </h2>
            <p className="text-xs text-[#737373]">
              {lang === 'zh'
                ? 'FMEA → 控制计划 → 质量特性绑定（联动规格限、SPC 控制限与 MSA 量具门禁）'
                : 'Auto-linked FMEA → Control Plan → Characteristic binding (specs, SPC limits & MSA gate)'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {controlPlan.length > 0 && (
              <>
                <button
                  onClick={() =>
                    exportRecordsToExcel(
                      controlPlan.map((r) => ({
                        Op_No: r.opNo,
                        Process: r.processName,
                        Characteristic: r.characteristic,
                        Specification: r.specLimit,
                        Evaluation: r.evaluationMethod,
                        Sample: r.sampleSize,
                        Frequency: r.frequency,
                        Control_Method: r.controlMethod,
                        Reaction_Plan: r.reactionPlan,
                        Source_RPN: r.sourceRpn,
                      })),
                      'Control_Plan',
                      'akia_control_plan',
                    )
                  }
                  className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-2.5 py-2 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E9B68]" />
                  <span>Excel</span>
                </button>
                <button
                  onClick={() =>
                    exportRecordsToCsv(
                      controlPlan.map((r) => ({
                        Op_No: r.opNo,
                        Process: r.processName,
                        Characteristic: r.characteristic,
                        Specification: r.specLimit,
                        Evaluation: r.evaluationMethod,
                        Sample: r.sampleSize,
                        Frequency: r.frequency,
                        Control_Method: r.controlMethod,
                        Reaction_Plan: r.reactionPlan,
                        Source_RPN: r.sourceRpn,
                      })),
                      'akia_control_plan',
                    )
                  }
                  className="akia-btn-secondary flex items-center gap-1 rounded-[9px] border border-[#333333] bg-[#1C1C1C] px-2.5 py-2 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:text-[#EDEDED]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>CSV</span>
                </button>
              </>
            )}
            <button
              onClick={handleGenerateCP}
              className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3.5 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <span>{lang === 'zh' ? `从 FMEA 重新同步 (RPN ≥ ${rpnThreshold})` : `Sync from FMEA (RPN ≥ ${rpnThreshold})`}</span>
            </button>
          </div>
        </div>

        {controlPlan.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#333333] bg-[#1C1C1C] p-10 text-center text-xs text-[#737373]">
            {lang === 'zh'
              ? '尚无控制计划条目，请点击上方按钮从 FMEA 高风险条目自动生成。'
              : 'No Control Plan rows yet. Click Sync from FMEA to generate from high-RPN items.'}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#333333] bg-[#101010]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#333333] bg-[#222222] text-[#A3A3A3]">
                <tr>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '工序号' : 'OP'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '工序名称' : 'Process'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '控制特性' : 'Characteristic'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '绑定列 & 规格限' : 'Column & Specs'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? 'SPC 控制限' : 'SPC Limits'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '量具状态 (MSA)' : 'MSA Gate'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '样本 / 频率' : 'Sample / Freq'}</th>
                  <th className="px-3 py-2.5">{lang === 'zh' ? '反应计划' : 'Reaction Plan'}</th>
                  <th className="px-3 py-2.5">RPN</th>
                  <th className="px-3 py-2.5 text-right">{lang === 'zh' ? '联动' : 'Links'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222] tabular-nums">
                {controlPlan.map((row) => {
                  const char = characteristics.find((c) => c.controlPlanOpNo === row.opNo) ?? null;
                  const gate = char ? evaluateMsaGate(char.latestMsa ?? null, msaGateConfig) : null;
                  const gateCls = !gate
                    ? 'border-[#333333] bg-[#1C1C1C] text-[#737373]'
                    : gate.status === 'blocked'
                      ? 'border-[#E00000]/45 bg-[#E00000]/12 text-[#FF7B7B]'
                      : gate.status === 'marginal'
                        ? 'border-[#C4922A]/45 bg-[#C4922A]/12 text-[#E5B85C]'
                        : gate.status === 'pass'
                          ? 'border-[#3E9B68]/45 bg-[#3E9B68]/12 text-[#3E9B68]'
                          : 'border-[#333333] bg-[#242424] text-[#A3A3A3]';
                  return (
                    <tr key={row.opNo} className="hover:bg-[#1C1C1C]">
                      <td className="px-3 py-2 font-mono text-[#8EABEA]">{row.opNo}</td>
                      <td className="px-3 py-2 font-medium text-[#EDEDED]">{row.processName}</td>
                      <td className="px-3 py-2 text-[#EDEDED]">
                        <div>{row.characteristic}</div>
                        <div className="text-[10px] text-[#737373]">{row.controlMethod}</div>
                      </td>
                      <td className="px-3 py-2">
                        {onChangeCharacteristics && numericColumns.length > 0 ? (
                          <select
                            value={char?.measurementColumn ?? ''}
                            onChange={(e) => bindRowColumn(row, e.target.value)}
                            className="mb-1 rounded border border-[#333333] bg-[#141414] px-1.5 py-0.5 text-[11px] text-[#EDEDED]"
                          >
                            <option value="">{lang === 'zh' ? '未绑定列' : 'Unbound'}</option>
                            {numericColumns.map((col) => (
                              <option key={col} value={col}>
                                {col}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="text-[11px] text-[#D4D4D4]">{char?.measurementColumn ?? '—'}</div>
                        )}
                        <div className="text-[10px] text-[#737373]">
                          {char && (char.lsl !== null || char.usl !== null)
                            ? `[${char.lsl ?? '—'}, ${char.usl ?? '—'}]`
                            : row.specLimit}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono text-[10px] text-[#A3A3A3]">
                        {char && char.cl != null ? (
                          <>
                            <div>UCL {char.ucl?.toFixed(3) ?? '—'}</div>
                            <div className="text-[#3E9B68]">CL {char.cl.toFixed(3)}</div>
                            <div>LCL {char.lcl?.toFixed(3) ?? '—'}</div>
                          </>
                        ) : (
                          <span className="text-[#737373]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${gateCls}`}>
                          {gate && !gate.releaseAllowed ? (
                            <ShieldAlert className="h-3 w-3" />
                          ) : (
                            <ShieldCheck className="h-3 w-3" />
                          )}
                          <span>
                            {!gate
                              ? lang === 'zh' ? '未绑定' : 'None'
                              : gate.status === 'blocked'
                                ? lang === 'zh' ? '拦截' : 'Blocked'
                                : gate.status === 'marginal'
                                  ? `%SV ${gate.pctStudyVar?.toFixed(1)}%`
                                  : gate.status === 'pass'
                                    ? lang === 'zh' ? '合格' : 'Pass'
                                    : lang === 'zh' ? '未测' : 'Unverified'}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[#A3A3A3]">
                        {row.sampleSize} / {row.frequency}
                      </td>
                      <td className="px-3 py-2 text-[#C4922A]">{row.reactionPlan}</td>
                      <td className="px-3 py-2 font-semibold text-[#E00000]">{row.sourceRpn}</td>
                      <td className="px-3 py-2 text-right">
                        {onNavigate && (
                          <div className="flex justify-end gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => onNavigate('spc')}
                              className="rounded border border-[#333333] bg-[#1C1C1C] px-1.5 py-0.5 text-[#8EABEA] hover:border-[#4F73DC]"
                            >
                              SPC
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('capability')}
                              className="rounded border border-[#333333] bg-[#1C1C1C] px-1.5 py-0.5 text-[#EDEDED] hover:border-[#5C5C5C]"
                            >
                              Cpk
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('msa')}
                              className="rounded border border-[#333333] bg-[#1C1C1C] px-1.5 py-0.5 text-[#A3A3A3] hover:border-[#5C5C5C]"
                            >
                              MSA
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('lot_closure')}
                              className="rounded border border-[#333333] bg-[#1C1C1C] px-1.5 py-0.5 text-[#3E9B68] hover:border-[#3E9B68]"
                            >
                              {lang === 'zh' ? '批次' : 'Lot'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'FMEA 失效模式与影响分析' : 'FMEA Risk Analysis'}
          </h2>
          <p className="text-xs text-[#737373]">
            RPN = S × O × D · {lang === 'zh' ? '高风险 ≥ 100 · 中风险 ≥ 50 · 低风险 < 50' : 'High ≥ 100 · Medium ≥ 50 · Low < 50'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#333333] bg-[#1C1C1C] p-0.5 text-xs">
            <button
              onClick={() => switchPreset('pfmea')}
              className={`rounded-md px-2.5 py-1 ${
                fmeaType === 'pfmea' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              PFMEA
            </button>
            <button
              onClick={() => switchPreset('dfmea')}
              className={`rounded-md px-2.5 py-1 ${
                fmeaType === 'dfmea' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3]'
              }`}
            >
              DFMEA
            </button>
          </div>
          <button
            onClick={sortByRpn}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {lang === 'zh' ? '按 RPN 排序' : 'Sort RPN'}
          </button>
          <button
            onClick={addItem}
            className="akia-btn-secondary flex items-center gap-1.5 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
          >
            <Plus className="h-3.5 w-3.5" />
            {lang === 'zh' ? '添加条目' : 'Add Item'}
          </button>
          <button
            onClick={() =>
              exportRecordsToExcel(
                items.map((it) => ({
                  Function: it.function,
                  Failure_Mode: it.failureMode,
                  Effect: it.effect,
                  S: it.severity,
                  Cause: it.cause,
                  O: it.occurrence,
                  Control: it.control,
                  D: it.detection,
                  RPN: calcRpn(it),
                  Action: it.recommendedAction,
                  Owner: it.responsible,
                  Status: it.actionStatus,
                })),
                fmeaType.toUpperCase(),
                `akia_${fmeaType}`,
              )
            }
            className="akia-btn-secondary flex items-center gap-1 rounded-[9px] border border-[#3A3A3A] bg-[#242424] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#2E2E2E]"
            title={lang === 'zh' ? '导出 FMEA Excel (.xlsx)' : 'Export FMEA Excel (.xlsx)'}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#3E9B68]" />
            <span>Excel</span>
          </button>
          <button
            onClick={() =>
              exportRecordsToCsv(
                items.map((it) => ({
                  Function: it.function,
                  Failure_Mode: it.failureMode,
                  Effect: it.effect,
                  S: it.severity,
                  Cause: it.cause,
                  O: it.occurrence,
                  Control: it.control,
                  D: it.detection,
                  RPN: calcRpn(it),
                  Action: it.recommendedAction,
                  Owner: it.responsible,
                  Status: it.actionStatus,
                })),
                `akia_${fmeaType}`,
              )
            }
            className="akia-btn-secondary flex items-center gap-1 rounded-[9px] border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:text-[#EDEDED]"
            title={lang === 'zh' ? '导出 FMEA CSV' : 'Export FMEA CSV'}
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <div className="flex items-center gap-1.5">
            <NumberInput
              min={1}
              max={1000}
              step={10}
              value={rpnThreshold}
              onValueChange={(v) => setRpnThreshold(Math.max(1, Number(v) || 100))}
              className="w-20"
              title={lang === 'zh' ? 'RPN 阈值' : 'RPN threshold'}
            />
            <button
              onClick={handleGenerateCP}
              className="akia-btn-primary flex items-center gap-1.5 rounded-[9px] bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
            >
              <span>{lang === 'zh' ? '生成控制计划' : 'Generate CP'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '条目总数' : 'Total Items'}</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">{stats.total}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '高风险 (≥100)' : 'High Risk'}</div>
          <div className="mt-1 text-lg font-semibold text-[#E00000] tabular-nums">{stats.high}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '中风险 (50~99)' : 'Medium Risk'}</div>
          <div className="mt-1 text-lg font-semibold text-[#C4922A] tabular-nums">{stats.medium}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '低风险 (<50)' : 'Low Risk'}</div>
          <div className="mt-1 text-lg font-semibold text-[#3E9B68] tabular-nums">{stats.low}</div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] p-3">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '最高 RPN' : 'Max RPN'}</div>
          <div className="mt-1 text-lg font-semibold text-[#8EABEA] tabular-nums">{stats.maxRpn}</div>
        </div>
      </div>

      {/* Editable FMEA Table */}
      <div className="overflow-x-auto rounded-xl border border-[#333333] bg-[#101010]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#333333] bg-[#222222] text-[#A3A3A3]">
            <tr>
              <th className="px-2.5 py-2">{lang === 'zh' ? '功能/工序' : 'Function'}</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '失效模式' : 'Failure Mode'}</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '失效后果' : 'Effect'}</th>
              <th className="px-2 py-2 text-center">S</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '失效原因' : 'Cause'}</th>
              <th className="px-2 py-2 text-center">O</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '现行控制' : 'Control'}</th>
              <th className="px-2 py-2 text-center">D</th>
              <th className="px-2.5 py-2 text-center">RPN</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '建议措施' : 'Action'}</th>
              <th className="px-2.5 py-2">{lang === 'zh' ? '责任人' : 'Owner'}</th>
              <th className="w-9 px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222222] tabular-nums">
            {items.map((it) => {
              const rpn = calcRpn(it);
              const lvl = getRiskLevel(rpn);
              const badgeCls =
                lvl === 'high'
                  ? 'bg-[#E00000]/20 text-[#FF6B6B] border-[#E00000]/40'
                  : lvl === 'medium'
                    ? 'bg-[#C4922A]/20 text-[#F0C05A] border-[#C4922A]/40'
                    : 'bg-[#3E9B68]/20 text-[#68D391] border-[#3E9B68]/40';
              return (
                <tr key={it.id} className="hover:bg-[#1A1A1A]">
                  <td className="px-2 py-1.5">
                    <input
                      value={it.function}
                      onChange={(e) => updateItem(it.id, { function: e.target.value })}
                      className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.failureMode}
                      onChange={(e) => updateItem(it.id, { failureMode: e.target.value })}
                      className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.effect}
                      onChange={(e) => updateItem(it.id, { effect: e.target.value })}
                      className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5 text-center">
                    <NumberInput
                      min={1}
                      max={10}
                      compact
                      align="center"
                      value={it.severity}
                      onValueChange={(v) =>
                        updateItem(it.id, { severity: Math.max(1, Math.min(10, Number(v) || 1)) })
                      }
                      className="w-14"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.cause}
                      onChange={(e) => updateItem(it.id, { cause: e.target.value })}
                      className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5 text-center">
                    <NumberInput
                      min={1}
                      max={10}
                      compact
                      align="center"
                      value={it.occurrence}
                      onValueChange={(v) =>
                        updateItem(it.id, { occurrence: Math.max(1, Math.min(10, Number(v) || 1)) })
                      }
                      className="w-14"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.control}
                      onChange={(e) => updateItem(it.id, { control: e.target.value })}
                      className="w-20 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5 text-center">
                    <NumberInput
                      min={1}
                      max={10}
                      compact
                      align="center"
                      value={it.detection}
                      onValueChange={(v) =>
                        updateItem(it.id, { detection: Math.max(1, Math.min(10, Number(v) || 1)) })
                      }
                      className="w-14"
                    />
                  </td>
                  <td className="px-2 py-1.5 text-center">
                    <span className={`inline-block min-w-[42px] rounded border px-1.5 py-0.5 font-semibold ${badgeCls}`}>
                      {rpn}
                    </span>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.recommendedAction}
                      onChange={(e) => updateItem(it.id, { recommendedAction: e.target.value })}
                      className="w-32 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#EDEDED] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      value={it.responsible}
                      onChange={(e) => updateItem(it.id, { responsible: e.target.value })}
                      className="w-16 rounded border border-transparent bg-transparent px-1 py-0.5 text-[#A3A3A3] focus:border-[#4F73DC] focus:bg-[#141414] focus:outline-none"
                    />
                  </td>
                  <td className="px-1.5 py-1.5 text-center">
                    <button
                      onClick={() => onChangeItems(items.filter((x) => x.id !== it.id))}
                      className="rounded p-1 text-[#737373] hover:bg-[#2A2A2A] hover:text-[#E00000]"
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
  );
};
