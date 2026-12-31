import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { APP_VERSION } from '../analysis/constants';
import { NumberInput } from './NumberInput';
import {
  buildDefaultPayload,
  computeEffortEstimate,
  DEFAULT_ESTIMATOR_OPTIONS,
  generateMarkdownPlan,
  generateOpenApiDraft,
  INITIAL_MIGRATION_MODULES,
  SANDBOX_ENDPOINTS,
  type ContractExecutionResult,
  type DifficultyLevel,
  type EstimatorOptions,
  type MigrationStage,
  type ModuleMigrationItem,
  type SandboxEndpointId,
  type WorkspaceLiveData,
} from '../lib/webAdapterData';
import {
  DEFAULT_BRIDGE_CONFIG,
  executeContractEndpoint,
  type BridgeConfig,
} from '../api/akiaClient';

type SubView = 'roadmap' | 'sandbox' | 'matrix';

interface WebAdapterTabProps {
  liveData: WorkspaceLiveData;
  modules: ModuleMigrationItem[] | null;
  onChangeModules: (next: ModuleMigrationItem[]) => void;
  estimatorOpts: EstimatorOptions | null;
  onChangeEstimatorOpts: (next: EstimatorOptions) => void;
  sandboxDrafts: Partial<Record<SandboxEndpointId, string>>;
  onChangeSandboxDraft: (id: SandboxEndpointId, text: string) => void;
  bridgeConfig?: BridgeConfig;
  lang: 'zh' | 'en';
  onNotify: (msg: string) => void;
}

function difficultyText(level: DifficultyLevel, lang: 'zh' | 'en') {
  if (level === 'low') return { label: lang === 'zh' ? '低' : 'Low', cls: 'text-[#3E9B68]' };
  if (level === 'medium') return { label: lang === 'zh' ? '中等' : 'Medium', cls: 'text-[#C4922A]' };
  return { label: lang === 'zh' ? '高' : 'High', cls: 'text-[#E00000]' };
}

function stageLabel(stage: MigrationStage, lang: 'zh' | 'en') {
  if (stage === 'v4.8_core') return lang === 'zh' ? 'Web 已交付' : 'Delivered in Web';
  if (stage === 'v4.9_next') return lang === 'zh' ? '后续可选拓展' : 'Future Extension';
  return lang === 'zh' ? '保留桌面/宿主侧' : 'Host / Desktop Only';
}

export const WebAdapterTab: React.FC<WebAdapterTabProps> = ({
  liveData,
  modules: modulesProp,
  onChangeModules,
  estimatorOpts: estimatorOptsProp,
  onChangeEstimatorOpts,
  sandboxDrafts,
  onChangeSandboxDraft,
  bridgeConfig = DEFAULT_BRIDGE_CONFIG,
  lang,
  onNotify,
}) => {
  const modules = modulesProp ?? INITIAL_MIGRATION_MODULES;
  const estimatorOpts = estimatorOptsProp ?? DEFAULT_ESTIMATOR_OPTIONS;
  const [subView, setSubView] = useState<SubView>('roadmap');

  // Sandbox state
  const [selectedEndpoint, setSelectedEndpoint] = useState<SandboxEndpointId>('spc');
  const [showPythonRef, setShowPythonRef] = useState<boolean>(false);
  const [execResult, setExecResult] = useState<ContractExecutionResult | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'req' | 'res' | 'py' | null>(null);

  // Matrix filter state
  const [stageFilter, setStageFilter] = useState<'all' | MigrationStage>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const estimate = useMemo(
    () => computeEffortEstimate(modules, estimatorOpts),
    [modules, estimatorOpts],
  );

  const currentEndpointDef = SANDBOX_ENDPOINTS.find((e) => e.id === selectedEndpoint)!;

  const currentRequestText = useMemo(() => {
    const draft = sandboxDrafts[selectedEndpoint];
    if (draft !== undefined) return draft;
    return JSON.stringify(buildDefaultPayload(selectedEndpoint, liveData), null, 2);
  }, [sandboxDrafts, selectedEndpoint, liveData]);

  useEffect(() => {
    if (subView !== 'sandbox') return;
    let cancelled = false;
    void executeContractEndpoint(selectedEndpoint, currentRequestText, bridgeConfig).then((res) => {
      if (!cancelled) setExecResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [subView, selectedEndpoint, bridgeConfig]);

  const runContract = async () => {
    const res = await executeContractEndpoint(selectedEndpoint, currentRequestText, bridgeConfig);
    setExecResult(res);
  };

  const regeneratePayload = async () => {
    const fresh = JSON.stringify(buildDefaultPayload(selectedEndpoint, liveData), null, 2);
    onChangeSandboxDraft(selectedEndpoint, fresh);
    const res = await executeContractEndpoint(selectedEndpoint, fresh, bridgeConfig);
    setExecResult(res);
    onNotify(lang === 'zh' ? '已从当前工作表重新生成标准载荷' : 'Regenerated payload from active workspace data');
  };

  const copyText = async (text: string, which: 'req' | 'res' | 'py') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(which);
      setTimeout(() => setCopiedTarget((prev) => (prev === which ? null : prev)), 1500);
    } catch {
      onNotify(lang === 'zh' ? '当前浏览器环境不支持一键复制' : 'Clipboard access unavailable');
    }
  };

  const toggleModuleInclusion = (id: string) => {
    onChangeModules(
      modules.map((m) => (m.id === id && m.migratable ? { ...m, includedInV48: !m.includedInV48 } : m)),
    );
  };

  const resetBaseline = () => {
    onChangeModules(INITIAL_MIGRATION_MODULES);
    onChangeEstimatorOpts(DEFAULT_ESTIMATOR_OPTIONS);
    onNotify(lang === 'zh' ? '已恢复 Phase 1–5 默认测算基线' : 'Restored default Phase 1–5 baseline');
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportMarkdown = () => {
    const md = generateMarkdownPlan(modules, estimatorOpts, estimate);
    downloadFile('AKIA-web_Architecture_Evolution_Plan.md', md, 'text/markdown;charset=utf-8');
    onNotify(lang === 'zh' ? '已导出 Web 孪生架构与演进规划书 (.md)' : 'Exported Web Twin architecture plan (.md)');
  };

  const exportOpenApi = () => {
    const spec = JSON.stringify(generateOpenApiDraft(), null, 2);
    downloadFile('akia-web_openapi_3.1_draft.json', spec, 'application/json');
    onNotify(lang === 'zh' ? '已导出 OpenAPI 3.1 契约草案 (.json)' : 'Exported OpenAPI 3.1 draft (.json)');
  };

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modules.filter((m) => {
      if (stageFilter !== 'all' && m.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        m.nameZh.toLowerCase().includes(q) ||
        m.nameEn.toLowerCase().includes(q) ||
        m.categoryZh.toLowerCase().includes(q) ||
        m.pythonSource.toLowerCase().includes(q)
      );
    });
  }, [modules, stageFilter, searchQuery]);

  const diffMeta = difficultyText(estimate.overallDifficulty, lang);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#141414]">
      {/* Sub-navigation & export toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2A2A2A] bg-[#181818] px-5 py-3">
        <div>
          <h2 className="text-sm font-medium text-[#EDEDED]">
            {lang === 'zh' ? 'AKIA-web 架构与演进 · API 契约沙盒' : 'AKIA-web Architecture & Evolution · API Sandbox'}
          </h2>
          <p className="mt-0.5 text-xs text-[#737373]">
            {lang === 'zh'
              ? '纯浏览器离线 PWA 引擎 + 可选本地 FastAPI 桥接 · 20 工作台视图 · 12 组 /api/v1/* 契约 (schema_version 1.0)'
              : 'Offline Browser PWA Engine + Optional Local FastAPI Bridge · 20 Views · 12 /api/v1/* Contracts (schema_version 1.0)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#333333] bg-[#141414] p-1">
            {(
              [
                ['roadmap', lang === 'zh' ? '演进与工时估算' : 'Roadmap & Effort'],
                ['sandbox', lang === 'zh' ? 'API 契约沙盒' : 'API Sandbox'],
                ['matrix', lang === 'zh' ? '模块迁移矩阵' : 'Parity Matrix'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSubView(key)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs transition-colors ${
                  subView === key
                    ? 'bg-[#2A2A2A] text-[#EDEDED]'
                    : 'text-[#A3A3A3] hover:text-[#EDEDED]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={exportOpenApi}
            className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <FileCode2 className="h-3.5 w-3.5 text-[#A3A3A3]" />
            <span>{lang === 'zh' ? '导出 OpenAPI' : 'OpenAPI JSON'}</span>
          </button>

          <button
            onClick={exportMarkdown}
            className="akia-btn-primary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3.5 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '导出规划书 (.md)' : 'Export Plan (.md)'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-6">
        {/* ==================== SUBVIEW 1: ROADMAP & EFFORT ESTIMATOR ==================== */}
        {subView === 'roadmap' && (
          <div className="mx-auto max-w-[1200px] space-y-6">
            {/* Key Metric Strip — single-elevation flat surface */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="text-xs text-[#737373]">
                  {lang === 'zh' ? '已交付 / 测算模块规模' : 'Delivered / Scoped Effort'}
                </div>
                <div className="mt-1.5 font-mono text-2xl font-semibold text-[#EDEDED] tabular-nums">
                  {estimate.selectedCount}{' '}
                  <span className="text-xs font-normal text-[#737373]">
                    {lang === 'zh' ? `项 · ${estimate.totalDays} 人日` : `modules · ${estimate.totalDays}d`}
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#3E9B68] tabular-nums">
                  {lang === 'zh' ? 'Phase 1–5 核心与 Web 原生模块已全量落地' : 'Phases 1–5 core & Web-native modules shipped'}
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="text-xs text-[#737373]">
                  {lang === 'zh' ? '工作台与契约覆盖' : 'Workbench & Contract Scope'}
                </div>
                <div className="mt-1.5 font-mono text-2xl font-semibold text-[#8EABEA] tabular-nums">
                  20 <span className="text-xs font-normal text-[#737373]">{lang === 'zh' ? '视图' : 'views'}</span> · 12{' '}
                  <span className="text-xs font-normal text-[#737373]">API</span>
                </div>
                <div className="mt-1 text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '深/浅/系统主题含浅色图表 · PWA 离线可装' : 'Dark/Light/System charts · Offline PWA'}
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="text-xs text-[#737373]">
                  {lang === 'zh' ? '等效桥接周期 · 难度' : 'Bridge Calendar · Difficulty'}
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold text-[#EDEDED] tabular-nums">
                    {estimate.calendarWeeks}
                    <span className="ml-1 text-xs font-normal text-[#737373]">{lang === 'zh' ? '周' : 'wk'}</span>
                  </span>
                  <span className={`text-sm font-semibold ${diffMeta.cls}`}>· {diffMeta.label}</span>
                </div>
                <div className="mt-1 text-xs text-[#A3A3A3] tabular-nums">
                  {estimatorOpts.engineers} {lang === 'zh' ? '人' : 'dev'} · {estimatorOpts.daysPerWeek}d/{lang === 'zh' ? '周' : 'wk'} ·{' '}
                  {lang === 'zh' ? '零 Qt 耦合' : 'Qt-free core'}
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                <div className="text-xs text-[#737373]">
                  {lang === 'zh' ? '双端数值一致性与复用' : 'Parity & Reuse Savings'}
                </div>
                <div className="mt-1.5 font-mono text-2xl font-semibold text-[#3E9B68] tabular-nums">
                  ~{estimate.savingsVsPureJsPct}%
                </div>
                <div className="mt-1 text-xs text-[#A3A3A3]">
                  {lang === 'zh' ? '38 项已知值回归单测 + 统一 schema 1.0' : '38 known-value parity tests · schema 1.0'}
                </div>
              </div>
            </div>

            {/* Dual-Entry Architecture Blueprint + Interactive Estimator Controls */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: Dual-Entry Architecture & Milestones */}
              <div className="space-y-5 lg:col-span-7">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-5">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-medium text-[#EDEDED]">
                      {lang === 'zh' ? 'AKIA 桌面宿主 + AKIA-web 双模式孪生架构' : 'AKIA Desktop Host + AKIA-web Dual-Mode Architecture'}
                    </h3>
                    <span className="text-xs text-[#737373]">
                      {lang === 'zh' ? '离线 PWA 默认可用 · 桥接可选' : 'Offline PWA first · Optional bridge'}
                    </span>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#101010] p-4 font-mono text-[11px] leading-relaxed text-[#D4D4D4]">
{lang === 'zh'
  ? `┌───────────────────────────────────┐   ┌──────────────────────────────────────────┐
│  AKIA 桌面宿主 (本地完整工作站)     │   │  AKIA-web (独立 Web 孪生与拓展端 · PWA)   │
│  串口/OPC-UA/Modbus/CMM · 钥匙串   │   │  20 视图 · Data Explorer · VSM · 8D 联动  │
│  原生 MCP stdio 进程通信宿主       │   │  深/浅/系统主题与全站浅色图表 · 断网可安装 │
└────────────────┬──────────────────┘   └────────────────────┬─────────────────────┘
                 │ 进程内直接导入                             │ 统一客户端 (src/api/akiaClient.ts)
                 │                                 ┌─────────┴──────────┐
                 │                                 ▼ (默认 · 零上传)     ▼ (可选 · 局域网)
                 │                  ┌─────────────────────────┐  ┌──────────────────────────┐
                 │                  │ 浏览器离线计算引擎        │  │ 本地 FastAPI / WS 桥接层  │
                 │                  │ src/analysis/* (TS)     │  │ 12 组 /api/v1/* + WS 实时 │
                 │                  │ 38 项已知值单测 · SW缓存 │  │ schema_version = "1.0"   │
                 │                  └─────────────────────────┘  └─────────────┬────────────┘
                 ▼                                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│           共享 Python 算法与领域层 (analysis/ + core/ — 零 Qt 依赖)                        │
│           SciPy · Statsmodels · 既有已知值回归基准保障浏览器端与桌面端数值一致               │
└──────────────────────────────────────────────────────────────────────────────────────────┘`
  : `┌───────────────────────────────────┐   ┌──────────────────────────────────────────┐
│  AKIA Desktop Host (Workstation)  │   │  AKIA-web (Companion Web Twin · PWA)     │
│  Serial/OPC-UA/Modbus/CMM · Vault │   │  20 Views · Data Explorer · VSM · 8D     │
│  Native MCP stdio Process Host    │   │  Dark/Light/System Charts · Offline PWA  │
└────────────────┬──────────────────┘   └────────────────────┬─────────────────────┘
                 │ Direct Python import                      │ Unified Client (src/api/akiaClient.ts)
                 │                                 ┌─────────┴──────────┐
                 │                                 ▼ (Default · Local)   ▼ (Optional · LAN)
                 │                  ┌─────────────────────────┐  ┌──────────────────────────┐
                 │                  │ Browser Offline Engine  │  │ Local FastAPI / WS Bridge│
                 │                  │ src/analysis/* (TS)     │  │ 12 /api/v1/* + Live WS   │
                 │                  │ 38 Parity Tests · SW    │  │ schema_version = "1.0"   │
                 │                  └─────────────────────────┘  └─────────────┬────────────┘
                 ▼                                                             ▼
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│           Shared Python Analysis & Domain Core (analysis/ + core/, Qt-free)              │
│           SciPy · Statsmodels · Known-Value Parity Benchmarks across Desktop & Web       │
└──────────────────────────────────────────────────────────────────────────────────────────┘`}
                  </pre>

                  {/* Phase 1–5 Completed Evolution Timeline + Future Extension */}
                  <div className="mt-4 border-t border-[#2A2A2A] pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-[#EDEDED]">
                        {lang === 'zh' ? 'AKIA-web 演进历程（Phase 1–7 已交付）' : 'AKIA-web Evolution Timeline (Phases 1–7 Shipped)'}
                      </span>
                      <span className="font-mono text-[11px] text-[#3E9B68]">
                        {lang === 'zh' ? `基线 v${APP_VERSION} · 全部回归通过` : `Baseline v${APP_VERSION} · All Tests Green`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {(
                        [
                          {
                            tag: 'Phase 1',
                            done: true,
                            titleZh: '双引擎与契约冻结',
                            titleEn: 'Dual-Engine & Contract',
                            descZh: '离线/桥接一键切换、schema_version 1.0 统一客户端与 .akia-web.json 快照。',
                            descEn: 'Offline/Bridge switch, schema_version 1.0 client & .akia-web.json snapshots.',
                          },
                          {
                            tag: 'Phase 2',
                            done: true,
                            titleZh: '实时看板与合规报告',
                            titleEn: 'Live Board & Reports',
                            descZh: 'WebSocket 实时流、TV Kiosk/只读分享及 A4 PDF / HTML / 多表 Excel 导出。',
                            descEn: 'WebSocket telemetry, TV Kiosk/read-only share & A4 PDF/HTML/Excel export.',
                          },
                          {
                            tag: 'Phase 3',
                            done: true,
                            titleZh: '五大高级统计套件',
                            titleEn: 'Advanced Stats Suite',
                            descZh: 'MSA Gage R&R/Kappa、t/ANOVA、OLS 回归诊断、Weibull 可靠性与 2ᵏ DOE。',
                            descEn: 'MSA Gage R&R/Kappa, t/ANOVA, OLS Regression, Weibull & 2ᵏ Full Factorial DOE.',
                          },
                          {
                            tag: 'Phase 4',
                            done: true,
                            titleZh: '质量闭环与 IE 深度',
                            titleEn: 'Quality Loop & Deep IE',
                            descZh: 'ISO 2859-1 AQL 抽样、帕累托/6M 鱼骨图/8D、工时研究/SMED 与 Ctrl+K 命令面板。',
                            descEn: 'ISO 2859-1 AQL, Pareto/6M Fishbone/8D, Time Study/SMED & Ctrl+K palette.',
                          },
                          {
                            tag: 'Phase 5',
                            done: true,
                            titleZh: 'Web 原生交互与 PWA',
                            titleEn: 'Web Native & PWA',
                            descZh: 'Data Explorer 清洗/热力图、VSM 价值流画布、异常入 8D、深浅主题与离线 PWA。',
                            descEn: 'Data Explorer cleaning/heatmap, VSM canvas, Anomaly→8D, Dark/Light charts & PWA.',
                          },
                          {
                            tag: 'Phase 6',
                            done: true,
                            titleZh: '快照闭环与宿主对齐',
                            titleEn: 'Snapshot & Host Parity',
                            descZh: '全量快照与报告、动态规格限、AKIA-local v4.9 实时流（/ws/stream）与 CI 加固。',
                            descEn: 'Full snapshots/reports, dynamic specs, AKIA-local v4.9 /ws/stream & CI.',
                          },
                          {
                            tag: 'Phase 7',
                            done: true,
                            titleZh: '特性门禁与批次闭环',
                            titleEn: 'MSA Gate & Lot Closure',
                            descZh: '控制计划特性绑定、可配置 MSA 量具门禁、批次/班次综合判定、工时→线平衡链路与懒加载分包。',
                            descEn: 'CP characteristic binding, MSA release gate, lot closure view, TimeStudy→LB & lazy splitting.',
                          },
                          {
                            tag: 'Phase 8+',
                            done: false,
                            titleZh: '按需高阶统计预留',
                            titleEn: 'Future Extensions',
                            descZh: '非正态 Box-Cox / Johnson 能力变换、P/NP/C/U·EWMA/CUSUM 与响应面 CCD。',
                            descEn: 'Non-normal Box-Cox/Johnson transforms, P/NP/C/U·EWMA/CUSUM & RSM CCD.',
                          },
                        ] as const
                      ).map((item) => (
                        <div
                          key={item.tag}
                          className="rounded-lg border border-[#262626] bg-[#141414] p-3"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span className={item.done ? 'text-[#8EABEA]' : 'text-[#737373]'}>
                              {item.tag}
                            </span>
                            <span className={item.done ? 'text-[#3E9B68]' : 'text-[#C4922A]'}>
                              {item.done
                                ? lang === 'zh'
                                  ? '已完成'
                                  : 'Done'
                                : lang === 'zh'
                                  ? '规划中'
                                  : 'Planned'}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-medium text-[#EDEDED]">
                            {lang === 'zh' ? item.titleZh : item.titleEn}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#A3A3A3]">
                            {lang === 'zh' ? item.descZh : item.descEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Interactive Estimator Configurator */}
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-sm font-medium text-[#EDEDED]">
                      {lang === 'zh' ? '动态工程量测算参数' : 'Effort Estimator Controls'}
                    </h3>
                    <button
                      onClick={resetBaseline}
                      className="flex whitespace-nowrap shrink-0 items-center gap-1 rounded-md border border-[#333333] px-2.5 py-1 text-xs text-[#A3A3A3] hover:border-[#5C5C5C] hover:text-[#EDEDED]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {lang === 'zh' ? '重置基线' : 'Reset'}
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-xs text-[#A3A3A3]">
                          {lang === 'zh' ? '投入工程师人数' : 'Engineers'}
                        </label>
                        <NumberInput
                          min={1}
                          max={6}
                          mono
                          value={estimatorOpts.engineers}
                          onValueChange={(v) =>
                            onChangeEstimatorOpts({
                              ...estimatorOpts,
                              engineers: Math.max(1, Math.min(6, Number(v) || 1)),
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs text-[#A3A3A3]">
                          {lang === 'zh' ? '每周有效工作日' : 'Effective Days / Wk'}
                        </label>
                        <NumberInput
                          min={1}
                          max={7}
                          mono
                          value={estimatorOpts.daysPerWeek}
                          onValueChange={(v) =>
                            onChangeEstimatorOpts({
                              ...estimatorOpts,
                              daysPerWeek: Math.max(1, Math.min(7, Number(v) || 5)),
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-[#2A2A2A] pt-4 text-xs">
                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={estimatorOpts.includeLiveDashboard}
                          onChange={(e) =>
                            onChangeEstimatorOpts({
                              ...estimatorOpts,
                              includeLiveDashboard: e.target.checked,
                            })
                          }
                          className="mt-0.5 accent-[#4F73DC]"
                        />
                        <span>
                          <span className="text-[#EDEDED]">
                            {lang === 'zh' ? '合并现有实时 SPC 云看板 WebSocket 路由' : 'Unify existing Live SPC WebSocket dashboard'}
                          </span>
                          <span className="block text-[11px] text-[#737373]">+3.0 {lang === 'zh' ? '人日' : 'days'}</span>
                        </span>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={estimatorOpts.includeSingleLauncher}
                          onChange={(e) =>
                            onChangeEstimatorOpts({
                              ...estimatorOpts,
                              includeSingleLauncher: e.target.checked,
                            })
                          }
                          className="mt-0.5 accent-[#4F73DC]"
                        />
                        <span>
                          <span className="text-[#EDEDED]">
                            {lang === 'zh' ? '提供单机/局域网一键启动与前端静态内置打包' : 'Single-command LAN launcher & bundled static UI'}
                          </span>
                          <span className="block text-[11px] text-[#737373]">+1.5 {lang === 'zh' ? '人日' : 'days'}</span>
                        </span>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={estimatorOpts.includeLanReadonlyShare}
                          onChange={(e) =>
                            onChangeEstimatorOpts({
                              ...estimatorOpts,
                              includeLanReadonlyShare: e.target.checked,
                            })
                          }
                          className="mt-0.5 accent-[#4F73DC]"
                        />
                        <span>
                          <span className="text-[#EDEDED]">
                            {lang === 'zh' ? '增加车间只读访问口令与结果快照分享链接' : 'Add optional LAN passcode & read-only snapshot URL'}
                          </span>
                          <span className="block text-[11px] text-[#737373]">+1.5 {lang === 'zh' ? '人日' : 'days'}</span>
                        </span>
                      </label>
                    </div>

                    <div className="border-t border-[#2A2A2A] pt-3">
                      <button
                        onClick={() => setSubView('matrix')}
                        className="w-full rounded-lg border border-[#333333] bg-[#242424] px-3 py-2 text-xs text-[#EDEDED] hover:bg-[#2E2E2E]"
                      >
                        {lang === 'zh'
                          ? `查看并自定义模块迁移矩阵（当前已选 ${estimate.selectedCount} 项）`
                          : `Customize Module Parity Matrix (${estimate.selectedCount} selected)`}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Phase-by-phase breakdown table */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-5">
              <div className="mb-3 flex items-baseline justify-between">
                <h3 className="text-sm font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '四阶段工程量与交付物拆解' : '4-Phase Engineering Breakdown'}
                </h3>
                <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">
                  {lang === 'zh' ? '合计' : 'Total'} {estimate.totalDays} {lang === 'zh' ? '人日' : 'days'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#333333] text-[#A3A3A3]">
                    <tr>
                      <th className="py-2.5 pr-4 font-medium">{lang === 'zh' ? '阶段' : 'Phase'}</th>
                      <th className="py-2.5 pr-4 font-medium">{lang === 'zh' ? '工作包' : 'Workstream'}</th>
                      <th className="py-2.5 pr-4 font-medium">{lang === 'zh' ? '关键交付与边界' : 'Deliverables'}</th>
                      <th className="py-2.5 pr-4 font-medium">{lang === 'zh' ? '难度' : 'Difficulty'}</th>
                      <th className="py-2.5 text-right font-medium">{lang === 'zh' ? '人日' : 'Days'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242424]">
                    {estimate.phases.map((p) => {
                      const d = difficultyText(p.difficulty, lang);
                      return (
                        <tr key={p.id} className="hover:bg-[#222222]/60">
                          <td className="py-3 pr-4 font-mono text-[#8EABEA] whitespace-nowrap">{p.phase}</td>
                          <td className="py-3 pr-4 font-medium text-[#EDEDED] whitespace-nowrap">
                            {lang === 'zh' ? p.titleZh : p.titleEn}
                          </td>
                          <td className="py-3 pr-4 text-[#A3A3A3]">
                            {lang === 'zh' ? p.detailZh : p.detailEn}
                          </td>
                          <td className={`py-3 pr-4 font-medium whitespace-nowrap ${d.cls}`}>{d.label}</td>
                          <td className="py-3 text-right font-mono font-medium text-[#EDEDED] tabular-nums whitespace-nowrap">
                            {p.days.toFixed(1)}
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

        {/* ==================== SUBVIEW 2: FASTAPI CONTRACT SANDBOX ==================== */}
        {subView === 'sandbox' && (
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Endpoint Selector List */}
            <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1 lg:col-span-3">
              <div className="mb-2 text-xs font-medium text-[#A3A3A3]">
                {lang === 'zh'
                  ? `契约联调端点 (${SANDBOX_ENDPOINTS.length})`
                  : `Contract Endpoints (${SANDBOX_ENDPOINTS.length})`}
              </div>
              {SANDBOX_ENDPOINTS.map((ep) => {
                const active = ep.id === selectedEndpoint;
                return (
                  <button
                    key={ep.id}
                    onClick={() => setSelectedEndpoint(ep.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#4F73DC] bg-[#1C1C1C]'
                        : 'border-[#2A2A2A] bg-[#181818] hover:border-[#3A3A3A] hover:bg-[#1C1C1C]'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-[#3E9B68]">{ep.method}</span>
                      <span className="truncate text-[#EDEDED]">{ep.path}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#A3A3A3]">
                      {lang === 'zh' ? ep.labelZh : ep.labelEn}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-[#737373]">
                      {ep.pythonTarget}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Request / Response Split */}
            <div className="space-y-4 lg:col-span-9">
              {/* Endpoint Action Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <span className="font-semibold text-[#3E9B68]">{currentEndpointDef.method}</span>
                    <span className="truncate text-[#EDEDED]">{currentEndpointDef.path}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#737373]">
                    {lang === 'zh' ? '桥接 Python 目标: ' : 'Python Target: '}
                    <span className="font-mono text-[#A3A3A3]">{currentEndpointDef.pythonTarget}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={regeneratePayload}
                    className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#141414] px-3 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#A3A3A3]" />
                    <span>{lang === 'zh' ? '同步当前数据' : 'Sync Live Data'}</span>
                  </button>
                  <button
                    onClick={() => setShowPythonRef((v) => !v)}
                    className={`akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${
                      showPythonRef
                        ? 'border-[#4F73DC] bg-[#242424] text-[#8EABEA]'
                        : 'border-[#333333] bg-[#141414] text-[#EDEDED] hover:border-[#5C5C5C]'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? 'FastAPI 路由参考' : 'FastAPI Route'}</span>
                  </button>
                  <button
                    onClick={runContract}
                    className="akia-btn-primary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3.5 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{lang === 'zh' ? '执行契约测试' : 'Execute Contract'}</span>
                  </button>
                </div>
              </div>

              {showPythonRef && (
                <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#EDEDED]">
                      {lang === 'zh' ? 'Python FastAPI 桥接层路由参考实现' : 'Python FastAPI Bridge Reference'}
                    </span>
                    <button
                      onClick={() => copyText(currentEndpointDef.fastApiSnippet, 'py')}
                      className="flex items-center gap-1 text-[#A3A3A3] hover:text-[#EDEDED]"
                    >
                      {copiedTarget === 'py' ? <Check className="h-3.5 w-3.5 text-[#3E9B68]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedTarget === 'py' ? (lang === 'zh' ? '已复制' : 'Copied') : lang === 'zh' ? '复制代码' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg border border-[#2A2A2A] bg-[#101010] p-3 font-mono text-xs leading-relaxed text-[#D4D4D4]">
                    {currentEndpointDef.fastApiSnippet}
                  </pre>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {/* Editable Request JSON */}
                <div className="flex flex-col rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#EDEDED]">
                      {lang === 'zh' ? '请求载荷 Request JSON（可编辑）' : 'Request JSON (Editable)'}
                    </span>
                    <button
                      onClick={() => copyText(currentRequestText, 'req')}
                      className="flex items-center gap-1 text-[#A3A3A3] hover:text-[#EDEDED]"
                    >
                      {copiedTarget === 'req' ? <Check className="h-3.5 w-3.5 text-[#3E9B68]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedTarget === 'req' ? (lang === 'zh' ? '已复制' : 'Copied') : lang === 'zh' ? '复制' : 'Copy'}</span>
                    </button>
                  </div>
                  <textarea
                    value={currentRequestText}
                    onChange={(e) => onChangeSandboxDraft(selectedEndpoint, e.target.value)}
                    spellCheck={false}
                    className="h-[420px] w-full resize-none rounded-lg border border-[#2A2A2A] bg-[#101010] p-3 font-mono text-xs leading-relaxed text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  />
                </div>

                {/* Live Computed Response JSON */}
                <div className="flex flex-col rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#EDEDED]">
                        {lang === 'zh' ? '标准响应 Response JSON' : 'Response JSON'}
                      </span>
                      {execResult && (
                        <span className="font-mono text-[11px] tabular-nums text-[#A3A3A3]">
                          <span className={execResult.httpStatus === 200 ? 'text-[#3E9B68]' : 'text-[#E00000]'}>
                            HTTP {execResult.httpStatus}
                          </span>
                          {' · '}
                          {execResult.durationMs} ms
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() =>
                        execResult && copyText(JSON.stringify(execResult.envelope, null, 2), 'res')
                      }
                      className="flex items-center gap-1 text-[#A3A3A3] hover:text-[#EDEDED]"
                    >
                      {copiedTarget === 'res' ? <Check className="h-3.5 w-3.5 text-[#3E9B68]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedTarget === 'res' ? (lang === 'zh' ? '已复制' : 'Copied') : lang === 'zh' ? '复制' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="h-[420px] overflow-auto rounded-lg border border-[#2A2A2A] bg-[#101010] p-3 font-mono text-xs leading-relaxed text-[#D4D4D4] tabular-nums">
                    {execResult
                      ? JSON.stringify(execResult.envelope, null, 2)
                      : lang === 'zh'
                        ? '点击「执行契约测试」运行实时计算…'
                        : 'Click Execute Contract to run live calculation…'}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SUBVIEW 3: DESKTOP-TO-WEB PARITY MATRIX ==================== */}
        {subView === 'matrix' && (
          <div className="mx-auto max-w-[1240px] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#333333] bg-[#181818] p-1">
                {(
                  [
                    ['all', lang === 'zh' ? '全部模块' : 'All'],
                    ['v4.8_core', lang === 'zh' ? 'Web 已交付' : 'Delivered in Web'],
                    ['v4.9_next', lang === 'zh' ? '后续可选拓展' : 'Future Extension'],
                    ['desktop_only', lang === 'zh' ? '保留桌面专属' : 'Desktop Only'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setStageFilter(val)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs ${
                      stageFilter === val
                        ? 'bg-[#2A2A2A] text-[#EDEDED]'
                        : 'text-[#A3A3A3] hover:text-[#EDEDED]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">
                  {lang === 'zh'
                    ? `已选模块: ${estimate.selectedCount} 项 · 测算 ${estimate.totalDays} 人日`
                    : `Selected: ${estimate.selectedCount} items · ${estimate.totalDays} days`}
                </span>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === 'zh' ? '搜索模块或 Python 源…' : 'Filter module or source…'}
                    className="w-56 rounded-lg border border-[#333333] bg-[#101010] py-1.5 pr-3 pl-8 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#1C1C1C]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#333333] bg-[#181818] text-[#A3A3A3]">
                  <tr>
                    <th className="w-20 px-3 py-2.5 text-center font-medium">
                      {lang === 'zh' ? '纳入测算' : 'In Scope'}
                    </th>
                    <th className="px-3 py-2.5 font-medium">{lang === 'zh' ? '模块名称' : 'Module'}</th>
                    <th className="px-3 py-2.5 font-medium">{lang === 'zh' ? '分类 · 阶段' : 'Category · Stage'}</th>
                    <th className="px-3 py-2.5 font-medium">{lang === 'zh' ? '难度' : 'Difficulty'}</th>
                    <th className="px-3 py-2.5 text-right font-medium">{lang === 'zh' ? '后端 / 前端 / 验收(d)' : 'BE / FE / QA (d)'}</th>
                    <th className="px-3 py-2.5 font-medium">{lang === 'zh' ? '复用路径与说明' : 'Python Source & Notes'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#242424]">
                  {filteredModules.map((m) => {
                    const d = difficultyText(m.difficulty, lang);
                    const total = m.backendDays + m.frontendDays + m.qaDays;
                    return (
                      <tr key={m.id} className="hover:bg-[#222222]/60">
                        <td className="px-3 py-3 text-center">
                          {m.migratable ? (
                            <input
                              type="checkbox"
                              checked={m.includedInV48}
                              onChange={() => toggleModuleInclusion(m.id)}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#4F73DC]"
                              aria-label={`Include ${m.nameEn} in v4.8`}
                            />
                          ) : (
                            <span className="text-[#5C5C5C]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-medium text-[#EDEDED]">
                          {lang === 'zh' ? m.nameZh : m.nameEn}
                        </td>
                        <td className="px-3 py-3 text-[#A3A3A3] whitespace-nowrap">
                          {lang === 'zh' ? m.categoryZh : m.categoryEn} · {stageLabel(m.stage, lang)}
                        </td>
                        <td className={`px-3 py-3 font-medium whitespace-nowrap ${d.cls}`}>{d.label}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[#EDEDED]">
                          {m.migratable
                            ? `${m.backendDays} / ${m.frontendDays} / ${m.qaDays} (${total.toFixed(1)}d)`
                            : '—'}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-mono text-[11px] text-[#8EABEA]">{m.pythonSource}</div>
                          <div className="mt-0.5 text-[11px] text-[#A3A3A3]">
                            {lang === 'zh' ? m.notesZh : m.notesEn}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
