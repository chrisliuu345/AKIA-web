import React, { useEffect, useState } from 'react';
import { CheckCircle2, Info, ShieldCheck, XCircle } from 'lucide-react';
import type { LotAqlRecord } from '../analysis/qualityClosure';
import {
  AQL_STANDARD_VALUES,
  type AQLInspectionLevel,
  type AQLPlanResult,
  type AQLSeverity,
  type AQLValue,
} from '../analysis/qualityEngineering';
import { runAqlContract, type BridgeConfig } from '../api/akiaClient';
import { NumberInput } from './NumberInput';
import { OCCurveCanvas } from './QualityIECharts';

interface AQLTabProps {
  bridgeConfig: BridgeConfig;
  availableLots?: string[];
  onRecordLotAql?: (record: LotAqlRecord) => void;
  lang: 'zh' | 'en';
  onHistoryRecord?: (label: string, summary: string) => void;
}

const LEVELS: AQLInspectionLevel[] = ['S-1', 'S-2', 'S-3', 'S-4', 'I', 'II', 'III'];

export const AQLTab: React.FC<AQLTabProps> = ({
  bridgeConfig,
  availableLots = [],
  onRecordLotAql,
  lang,
  onHistoryRecord,
}) => {
  const [lotSize, setLotSize] = useState<number>(1000);
  const [level, setLevel] = useState<AQLInspectionLevel>('II');
  const [aql, setAql] = useState<AQLValue>(1.0);
  const [severity, setSeverity] = useState<AQLSeverity>('normal');
  const [observedDefects, setObservedDefects] = useState<number>(1);
  const [lotId, setLotId] = useState<string>(availableLots[0] ?? 'LOT-01');
  const [result, setResult] = useState<AQLPlanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (availableLots.length > 0 && !lotId.trim()) {
      setLotId(availableLots[0]);
    }
  }, [availableLots, lotId]);

  useEffect(() => {
    let active = true;
    const execute = async () => {
      try {
        const resp = await runAqlContract(
          { lotSize, inspectionLevel: level, aql, severity },
          bridgeConfig,
        );
        if (!active) return;
        setResult(resp.data);
        setError(null);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message ?? (lang === 'zh' ? 'AQL 抽样方案计算失败' : 'AQL plan lookup failed'));
      }
    };
    void execute();
    return () => {
      active = false;
    };
  }, [lotSize, level, aql, severity, bridgeConfig, lang]);

  const recordToHistory = () => {
    if (!result) return;
    onHistoryRecord?.(
      `AQL ${result.aql}%`,
      `n=${result.sampleSize} Ac=${result.ac}/Re=${result.re}`,
    );
  };

  const lotAccepted = result ? observedDefects <= result.ac : true;

  const recordToLotClosure = () => {
    if (!result || !onRecordLotAql) return;
    const targetLot = lotId.trim() || 'LOT-01';
    onRecordLotAql({
      lotId: targetLot,
      lotSize,
      sampleSize: result.sampleSize,
      aql: result.aql,
      severity,
      ac: result.ac,
      re: result.re,
      observedDefects,
      accepted: lotAccepted,
      recordedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    });
    onHistoryRecord?.(
      `AQL → ${targetLot}`,
      lotAccepted ? 'ACCEPT' : 'REJECT',
    );
  };

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Left Config Panel */}
      <div className="w-full shrink-0 overflow-y-auto border-b border-[#2A2A2A] bg-[#181818] p-4 lg:w-[290px] lg:border-r lg:border-b-0">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium tracking-wider text-[#A3A3A3] uppercase">
            {lang === 'zh' ? 'ISO 2859-1 抽样参数' : 'ISO 2859-1 Setup'}
          </span>
          <span className="rounded bg-[#242424] px-1.5 py-0.5 text-[10px] text-[#8EABEA]">
            GB/T 2828.1
          </span>
        </div>

        <div className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block text-[#A3A3A3]">
              {lang === 'zh' ? '检验批量 (Lot Size N)' : 'Lot Size (N)'}
            </label>
            <NumberInput
              value={lotSize}
              min={2}
              max={10000000}
              step={100}
              onValueChange={(v) => setLotSize(Math.max(2, Number(v) || 2))}
            />
          </div>

          <div>
            <label className="mb-1 block text-[#A3A3A3]">
              {lang === 'zh' ? '检验水平 (Inspection Level)' : 'Inspection Level'}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {LEVELS.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLevel(lv)}
                  className={`akia-btn-secondary rounded-md border py-1.5 text-[11px] font-medium ${
                    level === lv
                      ? 'border-[#4F73DC] bg-[#4F73DC]/20 text-[#EDEDED]'
                      : 'border-[#333333] bg-[#1C1C1C] text-[#A3A3A3] hover:border-[#555]'
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[#A3A3A3]">
              {lang === 'zh' ? '接收质量限 (AQL %)' : 'Acceptance Quality Limit (AQL %)'}
            </label>
            <select
              value={aql}
              onChange={(e) => setAql(Number(e.target.value) as AQLValue)}
              className="w-full rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED]"
            >
              {AQL_STANDARD_VALUES.map((v) => (
                <option key={v} value={v}>
                  AQL {v}%
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[#A3A3A3]">
              {lang === 'zh' ? '严格度 (Severity)' : 'Inspection Severity'}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'normal', zh: '正常', en: 'Normal' },
                  { id: 'tightened', zh: '加严', en: 'Tightened' },
                  { id: 'reduced', zh: '放宽', en: 'Reduced' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSeverity(s.id)}
                  className={`akia-btn-secondary rounded-md border py-1.5 text-[11px] font-medium ${
                    severity === s.id
                      ? 'border-[#4F73DC] bg-[#4F73DC]/20 text-[#EDEDED]'
                      : 'border-[#333333] bg-[#1C1C1C] text-[#A3A3A3] hover:border-[#555]'
                  }`}
                >
                  {lang === 'zh' ? s.zh : s.en}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#2A2A2A] pt-3">
            <label className="mb-1 block text-[#A3A3A3]">
              {lang === 'zh' ? '现场实测不合格数 (判定试算)' : 'Observed Defects (Lot Verdict)'}
            </label>
            <NumberInput
              value={observedDefects}
              min={0}
              max={lotSize}
              step={1}
              onValueChange={(v) => setObservedDefects(Math.max(0, Math.floor(Number(v) || 0)))}
            />
          </div>

          {onRecordLotAql && (
            <div className="space-y-2 border-t border-[#2A2A2A] pt-3">
              <label className="block text-[#A3A3A3]">
                {lang === 'zh' ? '关联批次号 (写入批次闭环)' : 'Link Lot ID (Lot Closure)'}
              </label>
              <input
                type="text"
                list="akia-aql-lot-list"
                value={lotId}
                onChange={(e) => setLotId(e.target.value)}
                placeholder="LOT-01"
                className="w-full rounded-lg border border-[#333333] bg-[#101010] px-2.5 py-1.5 font-mono text-xs text-[#EDEDED]"
              />
              <datalist id="akia-aql-lot-list">
                {availableLots.map((id) => (
                  <option key={id} value={id} />
                ))}
              </datalist>
              <button
                type="button"
                onClick={recordToLotClosure}
                disabled={!result}
                className="akia-btn-secondary flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#3E9B68]/50 bg-[#1B2922] px-3 py-2 text-xs font-medium text-[#3E9B68] hover:border-[#3E9B68] disabled:opacity-40"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{lang === 'zh' ? '写入批次判定台账' : 'Record Lot Verdict'}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={recordToHistory}
            className="akia-btn-primary flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '记录当前抽样方案' : 'Log Sampling Plan'}</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="min-w-0 flex-1 overflow-y-auto p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-[#EDEDED]">
              {lang === 'zh'
                ? 'AQL 计数抽样检验方案 (ISO 2859-1 / GB/T 2828.1)'
                : 'AQL Acceptance Sampling Plan (ISO 2859-1)'}
            </h2>
            <p className="text-xs text-[#737373]">
              {lang === 'zh'
                ? '标准样本量字码查表、箭头重定向规则、精确二项分布 OC 特性曲线与 AOQL 风险评估'
                : 'Standard code-letter lookup, arrow redirection, exact binomial OC curve & AOQL risk metrics'}
            </p>
          </div>
          {result && (
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                lotAccepted
                  ? 'border-[#3E9B68]/45 bg-[#3E9B68]/15 text-[#3E9B68]'
                  : 'border-[#E00000]/45 bg-[#E00000]/15 text-[#FF7B7B]'
              }`}
            >
              {lotAccepted ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              <span>
                {lotAccepted
                  ? lang === 'zh'
                    ? `判定：接收该批 (实测 ${observedDefects} ≤ Ac ${result.ac})`
                    : `Verdict: ACCEPT Lot (${observedDefects} ≤ Ac ${result.ac})`
                  : lang === 'zh'
                    ? `判定：拒收该批 (实测 ${observedDefects} ≥ Re ${result.re})`
                    : `Verdict: REJECT Lot (${observedDefects} ≥ Re ${result.re})`}
              </span>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#E00000]/40 bg-[#E00000]/10 px-4 py-2.5 text-xs text-[#FF7B7B]">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* Primary Plan KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '样本量字码' : 'Code Letter'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#8EABEA] tabular-nums">
                  {result.effectiveCodeLetter}
                  {result.redirected && (
                    <span className="ml-1.5 text-[11px] font-normal text-[#C4922A]">
                      ({result.initialCodeLetter}→{result.effectiveCodeLetter})
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '应抽样本量 (n)' : 'Sample Size (n)'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">
                  {result.sampleSize}
                  {result.fullInspection && (
                    <span className="ml-1 text-[10px] font-normal text-[#E5B85C]">100%</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '接收数 / 拒收数' : 'Ac / Re'}
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums">
                  <span className="text-[#3E9B68]">{result.ac}</span>
                  <span className="mx-1 text-[#555]">/</span>
                  <span className="text-[#FF7B7B]">{result.re}</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? 'AQL 处接收概率 Pa' : 'Pa at AQL'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#3E9B68] tabular-nums">
                  {result.paAtAqlPct.toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '使用方风险 LTPD (10%)' : 'LTPD (Pa=10%)'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#E5B85C] tabular-nums">
                  {result.ltpdPct.toFixed(2)}%
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="text-[11px] text-[#737373]">
                  {lang === 'zh' ? '平均检出质量限 AOQL' : 'AOQL'}
                </div>
                <div className="mt-1 text-xl font-semibold text-[#EDEDED] tabular-nums">
                  {result.aoqlPct.toFixed(2)}%
                </div>
              </div>
            </div>

            {/* OC Curve Canvas */}
            <OCCurveCanvas result={result} lang={lang} />

            {/* ISO 2859-1 Switching Rules Hint */}
            <div className="flex items-start gap-2.5 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 text-xs text-[#D4D4D4]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8EABEA]" />
              <div className="space-y-1">
                <div className="font-medium text-[#EDEDED]">
                  {lang === 'zh' ? 'ISO 2859-1 转移规则指引' : 'ISO 2859-1 Switching Rules'}
                </div>
                <p className="text-[#A3A3A3]">
                  {lang === 'zh' ? result.switchingHintZh : result.switchingHintEn}
                </p>
                <p className="text-[11px] text-[#737373]">
                  {lang === 'zh'
                    ? `生产方风险 α = ${result.producerRiskAlphaPct.toFixed(2)}%（在批不良率等于 AQL ${result.aql}% 时被误拒的概率）`
                    : `Producer risk α = ${result.producerRiskAlphaPct.toFixed(2)}% (probability of rejecting a lot at AQL ${result.aql}%)`}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
