import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Cpu, Download, FileSpreadsheet, Lock, Monitor, Server, Upload } from 'lucide-react';
import type * as XLSX from 'xlsx';
import { analyzeNormalCapability, type CapabilityResult } from './analysis/capability';
import {
  createDefaultFmea,
  generateControlPlanRows,
  type ControlPlanRow,
  type FMEAItem,
} from './analysis/fmea';
import {
  analyzeLineBalance,
  analyzeOEE,
  type LineBalanceResult,
  type OEEResult,
  type ProcessStep,
  type ResourceRow,
} from './analysis/ie';
import { analyzeSPC, type SPCResult } from './analysis/spc';
import {
  loadBridgeConfig,
  saveBridgeConfig,
  type BridgeConfig,
  type BridgeHealthResult,
} from './api/akiaClient';
import { AQLTab } from './components/AQLTab';
import { BridgeSettingsModal } from './components/BridgeSettingsModal';
import { CapabilityTab } from './components/CapabilityTab';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { DashboardTab } from './components/DashboardTab';
import { DOETab } from './components/DOETab';
import { FMEATab } from './components/FMEATab';
import { HypothesisTab } from './components/HypothesisTab';
import { IEExtendedTab } from './components/IEExtendedTab';
import { LineBalanceTab } from './components/LineBalanceTab';
import { LiveMonitorTab } from './components/LiveMonitorTab';
import { MSATab } from './components/MSATab';
import { OEETab } from './components/OEETab';
import { QualityLoopTab } from './components/QualityLoopTab';
import { RegressionTab } from './components/RegressionTab';
import { ReliabilityTab } from './components/ReliabilityTab';
import { Sidebar, type HistoryEntry, type TabKey } from './components/Sidebar';
import { SPCTab } from './components/SPCTab';
import { UserGuideModal } from './components/UserGuideModal';
import { WebAdapterTab } from './components/WebAdapterTab';
import { WelcomePage, type RecentDatasetItem } from './components/WelcomePage';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
  extractNumericSeries,
  parseSpreadsheetFile,
  sheetToDataTable,
  type DataTable,
} from './lib/dataLoader';
import {
  DEFAULT_ESTIMATOR_OPTIONS,
  INITIAL_MIGRATION_MODULES,
  type EstimatorOptions,
  type ModuleMigrationItem,
  type SandboxEndpointId,
} from './lib/webAdapterData';
import {
  downloadWorkspaceSnapshot,
  parseWorkspaceSnapshot,
} from './lib/workspaceSnapshot';

const RECENT_STORAGE_KEY = 'akia_recent_datasets_v1';
const LANG_STORAGE_KEY = 'akia_web_lang_v1';
const VALID_TABS: TabKey[] = [
  'home',
  'spc',
  'capability',
  'aql',
  'oee',
  'line_balance',
  'ie_extended',
  'fmea',
  'control_plan',
  'quality_loop',
  'msa',
  'hypothesis',
  'regression',
  'reliability',
  'doe',
  'live_monitor',
  'dashboard',
  'web_adapter',
];

function parseInitialUrlOptions(): { tab: TabKey; kiosk: boolean; readOnly: boolean } {
  try {
    const params = new URLSearchParams(window.location.search);
    const tvFlag = params.get('tv') === '1' || params.get('mode') === 'tv';
    const roFlag = params.get('readonly') === '1' || params.get('ro') === '1';
    const rawTab = params.get('tab') as TabKey | null;
    const tab: TabKey =
      rawTab && VALID_TABS.includes(rawTab) ? rawTab : tvFlag ? 'live_monitor' : 'web_adapter';
    return { tab, kiosk: tvFlag, readOnly: roFlag };
  } catch {
    return { tab: 'web_adapter', kiosk: false, readOnly: false };
  }
}

export default function App() {
  const initialOpts = parseInitialUrlOptions();
  const [lang, setLang] = useState<'zh' | 'en'>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'zh';
    } catch {
      return 'zh';
    }
  });
  const [activeTab, setActiveTab] = useState<TabKey>(initialOpts.tab);
  const [kioskMode, setKioskMode] = useState<boolean>(initialOpts.kiosk);
  const [readOnlyMode, setReadOnlyMode] = useState<boolean>(initialOpts.readOnly);
  const [table, setTable] = useState<DataTable>(() => createSampleQualityDataset());
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [oeeResources, setOeeResources] = useState<ResourceRow[]>(() => createSampleOEEResources());
  const [lineProcesses, setLineProcesses] = useState<ProcessStep[]>(() => createSampleLineProcesses());
  const [fmeaItems, setFmeaItems] = useState<FMEAItem[]>(() => createDefaultFmea('pfmea'));
  const [controlPlan, setControlPlan] = useState<ControlPlanRow[]>(() =>
    generateControlPlanRows(createDefaultFmea('pfmea')),
  );

  // Persisted session state for v4.8 Web Adapter planner & API sandbox
  const [adapterModules, setAdapterModules] = useState<ModuleMigrationItem[]>(() => INITIAL_MIGRATION_MODULES);
  const [estimatorOpts, setEstimatorOpts] = useState<EstimatorOptions>(() => DEFAULT_ESTIMATOR_OPTIONS);
  const [sandboxDrafts, setSandboxDrafts] = useState<Partial<Record<SandboxEndpointId, string>>>({});

  // Cached latest analysis outputs for Dashboard & Smart Diagnosis
  const [spcResult, setSpcResult] = useState<SPCResult | null>(null);
  const [capResult, setCapResult] = useState<CapabilityResult | null>(null);
  const [oeeResult, setOeeResult] = useState<OEEResult | null>(() =>
    analyzeOEE(createSampleOEEResources(), 'group'),
  );
  const [lbResult, setLbResult] = useState<LineBalanceResult | null>(() =>
    analyzeLineBalance(createSampleLineProcesses(), 32),
  );

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [recentItems, setRecentItems] = useState<RecentDatasetItem[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Dual-mode execution config (Standalone browser vs Local FastAPI Bridge)
  const [bridgeConfig, setBridgeConfig] = useState<BridgeConfig>(() => loadBridgeConfig());
  const [bridgeHealth, setBridgeHealth] = useState<BridgeHealthResult | null>(null);
  const [bridgeModalOpen, setBridgeModalOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  const topUploadRef = useRef<HTMLInputElement | null>(null);
  const snapshotUploadRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const pushHistory = useCallback((tab: TabKey, type: string, result: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5);
    setHistory((prev) => [
      { id: `${Date.now()}-${Math.random()}`, tab, type, result, time: now },
      ...prev.slice(0, 11),
    ]);
  }, []);

  const recordRecent = useCallback((ds: DataTable) => {
    setRecentItems((prev) => {
      const next: RecentDatasetItem[] = [
        {
          id: `${Date.now()}`,
          name: ds.name,
          meta: `${ds.rows.length} rows · ${ds.numericColumns.length} numeric cols`,
          timestamp: ds.loadedAt,
        },
        ...prev.filter((i) => i.name !== ds.name),
      ].slice(0, 5);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title =
      lang === 'zh'
        ? 'AKIA-web — 开源个人 IE 与质量分析工作区'
        : 'AKIA-web — Open-source Personal IE & Quality Analysis';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage restrictions
    }
  }, [lang]);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Allow Esc key to cleanly exit TV Kiosk mode
  useEffect(() => {
    if (!kioskMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setKioskMode(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kioskMode]);

  const handleToggleKiosk = useCallback(() => {
    setKioskMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {
          // Gracefully keep borderless kiosk layout even when fullscreen API is blocked in iframes
        });
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  // Pre-compute initial SPC & Capability on sample data so Smart Diagnosis works immediately
  useEffect(() => {
    const col = table.numericColumns[0];
    if (!col) return;
    const vals = extractNumericSeries(table, col);
    if (vals.length >= 2) {
      try {
        setSpcResult(analyzeSPC(vals, 'I-MR', 5));
        setCapResult(analyzeNormalCapability(vals, 10.4, 9.6, 10.0, 5));
      } catch {
        // Ignore if uploaded sheet doesn't match default limits
      }
    }
  }, [table]);

  const handleUploadFile = async (file: File) => {
    try {
      const parsed = await parseSpreadsheetFile(file);
      setWorkbook(parsed.workbook);
      setTable(parsed.table);
      recordRecent(parsed.table);
      setActiveTab('spc');
      showToast(
        lang === 'zh'
          ? `已导入 ${parsed.table.name} (${parsed.table.rows.length} 行)`
          : `Imported ${parsed.table.name} (${parsed.table.rows.length} rows)`,
      );
    } catch (err: any) {
      showToast(err?.message ?? (lang === 'zh' ? '无法解析表格文件' : 'Failed to parse spreadsheet file'));
    }
  };

  const handleSwitchSheet = (sheetName: string) => {
    if (!workbook) return;
    const next = sheetToDataTable(workbook, sheetName, table.name);
    setTable(next);
    showToast(`${lang === 'zh' ? '切换工作表' : 'Switched sheet'}: ${sheetName}`);
  };

  const handleLoadSample = () => {
    const sample = createSampleQualityDataset();
    setWorkbook(null);
    setTable(sample);
    recordRecent(sample);
    setActiveTab('spc');
    showToast(lang === 'zh' ? '已加载精密轴套 60 组实测示例数据' : 'Loaded 60-point machining sample dataset');
  };

  const handleSaveBridgeConfig = (next: BridgeConfig) => {
    setBridgeConfig(next);
    saveBridgeConfig(next);
    showToast(
      next.mode === 'bridge'
        ? lang === 'zh'
          ? `已切换至本地 FastAPI 桥接模式 (${next.baseUrl})`
          : `Switched to FastAPI Bridge mode (${next.baseUrl})`
        : lang === 'zh'
          ? '已切换至浏览器离线本地计算模式'
          : 'Switched to Standalone browser mode',
    );
  };

  const handleExportSnapshot = () => {
    const filename = downloadWorkspaceSnapshot({
      table,
      oeeResources,
      lineProcesses,
      fmeaItems,
      controlPlan,
      bridgeConfig,
    });
    showToast(
      lang === 'zh' ? `已导出工作区快照 ${filename}` : `Exported snapshot ${filename}`,
    );
  };

  const handleImportSnapshotFile = async (file: File) => {
    try {
      const text = await file.text();
      const snap = parseWorkspaceSnapshot(text);
      setWorkbook(null);
      setTable(snap.dataset);
      if (snap.oee_resources.length > 0) setOeeResources(snap.oee_resources);
      if (snap.line_processes.length > 0) setLineProcesses(snap.line_processes);
      if (snap.fmea_items.length > 0) setFmeaItems(snap.fmea_items);
      if (snap.control_plan.length > 0) setControlPlan(snap.control_plan);
      if (snap.bridge_config) {
        setBridgeConfig(snap.bridge_config);
        saveBridgeConfig(snap.bridge_config);
      }
      recordRecent(snap.dataset);
      showToast(
        lang === 'zh'
          ? `已导入跨端工作区快照 (${snap.dataset.name})`
          : `Imported workspace snapshot (${snap.dataset.name})`,
      );
    } catch (err: any) {
      showToast(err?.message ?? (lang === 'zh' ? '快照文件解析失败' : 'Failed to import snapshot'));
    }
  };

  const handleOpenDiagnosis = () => {
    const col = table.numericColumns[0];
    if (col) {
      const vals = extractNumericSeries(table, col);
      if (vals.length >= 2) {
        try {
          const spc = analyzeSPC(vals, 'I-MR', 5);
          setSpcResult(spc);
          pushHistory(
            'dashboard',
            lang === 'zh' ? '智能诊断' : 'Diagnosis',
            lang === 'zh'
              ? `${spc.summary.totalViolations} 判异`
              : `${spc.summary.totalViolations} viol.`,
          );
        } catch {
          // ignore
        }
      }
    }
    setActiveTab('dashboard');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#141414] text-[#EDEDED]">
      {!kioskMode && (
        <Sidebar
          activeTab={activeTab}
          onNavigate={setActiveTab}
          onOpenDiagnosis={handleOpenDiagnosis}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          history={history}
          onClearHistory={() => setHistory([])}
          lang={lang}
          onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Workspace Topbar (shown outside Welcome Page, Live Monitor & TV Kiosk) */}
        {!kioskMode && activeTab !== 'home' && activeTab !== 'live_monitor' && (
          <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-4">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#8EABEA]" />
              <span className="truncate font-medium text-[#EDEDED]">{table.name}</span>
              <span className="shrink-0 text-[#737373] tabular-nums">
                ({table.rows.length} × {table.columns.length})
              </span>
              {table.sheetNames.length > 1 && (
                <select
                  value={table.activeSheet}
                  onChange={(e) => handleSwitchSheet(e.target.value)}
                  className="ml-2 rounded-md border border-[#333333] bg-[#1C1C1C] px-2 py-0.5 text-xs text-[#EDEDED]"
                >
                  {table.sheetNames.map((sn) => (
                    <option key={sn} value={sn}>
                      {sn}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {readOnlyMode && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#C4922A]/40 bg-[#C4922A]/12 px-2 py-1 text-[11px] text-[#E5B85C]">
                  <Lock className="h-3 w-3" />
                  <span>{lang === 'zh' ? '只读' : 'Read-Only'}</span>
                </span>
              )}

              <button
                onClick={() => {
                  setActiveTab('live_monitor');
                  handleToggleKiosk();
                }}
                className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424]"
                title={lang === 'zh' ? '进入车间大屏实时看板' : 'Open Shop-Floor TV Kiosk'}
              >
                <Monitor className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span className="hidden lg:inline">{lang === 'zh' ? '大屏看板' : 'TV Board'}</span>
              </button>

              <button
                onClick={() => setBridgeModalOpen(true)}
                className={`akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                  bridgeConfig.mode === 'bridge'
                    ? 'border-[#3E9B68]/50 bg-[#1B2922] text-[#EDEDED] hover:border-[#3E9B68]'
                    : 'border-[#333333] bg-[#1C1C1C] text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424]'
                }`}
                title={bridgeConfig.baseUrl}
              >
                {bridgeConfig.mode === 'bridge' ? (
                  <Server className="h-3.5 w-3.5 text-[#3E9B68]" />
                ) : (
                  <Cpu className="h-3.5 w-3.5 text-[#8EABEA]" />
                )}
                <span>
                  {bridgeConfig.mode === 'bridge'
                    ? lang === 'zh'
                      ? '本地桥接'
                      : 'FastAPI Bridge'
                    : lang === 'zh'
                      ? '离线本地'
                      : 'Standalone'}
                </span>
              </button>

              <button
                onClick={handleExportSnapshot}
                className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424]"
                title={lang === 'zh' ? '导出 .akia-web.json 工作区快照' : 'Export .akia-web.json snapshot'}
              >
                <Download className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span className="hidden sm:inline">{lang === 'zh' ? '导出快照' : 'Snapshot'}</span>
              </button>

              {!readOnlyMode && (
                <>
                  <input
                    ref={snapshotUploadRef}
                    type="file"
                    accept=".json,.akia-web.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void handleImportSnapshotFile(f);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    onClick={() => snapshotUploadRef.current?.click()}
                    className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424]"
                    title={lang === 'zh' ? '导入 .akia-web.json 工作区快照' : 'Import .akia-web.json snapshot'}
                  >
                    <Upload className="h-3.5 w-3.5 text-[#A3A3A3]" />
                    <span className="hidden md:inline">{lang === 'zh' ? '导入快照' : 'Restore'}</span>
                  </button>

                  <input
                    ref={topUploadRef}
                    type="file"
                    accept=".xlsx,.xls,.xlsm,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        handleUploadFile(f);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    onClick={() => topUploadRef.current?.click()}
                    className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#A3A3A3]" />
                    <span>{lang === 'zh' ? '导入 Excel/CSV' : 'Import Sheet'}</span>
                  </button>
                </>
              )}
            </div>
          </header>
        )}

        {/* Active Module Body */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeTab === 'home' && (
            <WelcomePage
              lang={lang}
              onUploadFile={handleUploadFile}
              onLoadSample={handleLoadSample}
              onNavigate={setActiveTab}
              onOpenDiagnosis={handleOpenDiagnosis}
              recentItems={recentItems}
            />
          )}

          {activeTab === 'spc' && (
            <SPCTab
              table={table}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onResult={(res, col) => {
                setSpcResult(res);
                pushHistory(
                  'spc',
                  `SPC ${res.chartType} (${col})`,
                  res.summary.inControl
                    ? lang === 'zh'
                      ? '受控'
                      : 'OK'
                    : lang === 'zh'
                      ? `${res.summary.totalViolations} 判异`
                      : `${res.summary.totalViolations} viol.`,
                );
              }}
            />
          )}

          {activeTab === 'capability' && (
            <CapabilityTab
              table={table}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onResult={(res, col) => {
                setCapResult(res);
                pushHistory(
                  'capability',
                  `${lang === 'zh' ? '过程能力' : 'Cap'} (${col})`,
                  res.cpk !== null ? `Cpk ${res.cpk.toFixed(2)}` : res.grade,
                );
              }}
            />
          )}

          {activeTab === 'aql' && (
            <AQLTab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('aql', label, summary)}
            />
          )}

          {activeTab === 'oee' && (
            <OEETab
              resources={oeeResources}
              onChangeResources={setOeeResources}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onComputed={(res) => setOeeResult(res)}
            />
          )}

          {activeTab === 'line_balance' && (
            <LineBalanceTab
              processes={lineProcesses}
              onChangeProcesses={setLineProcesses}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onComputed={(res) => setLbResult(res)}
            />
          )}

          {activeTab === 'ie_extended' && (
            <IEExtendedTab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('ie_extended', label, summary)}
            />
          )}

          {(activeTab === 'fmea' || activeTab === 'control_plan') && (
            <FMEATab
              modeView={activeTab}
              items={fmeaItems}
              onChangeItems={setFmeaItems}
              controlPlan={controlPlan}
              bridgeConfig={bridgeConfig}
              onGenerateControlPlan={(rows) => {
                setControlPlan(rows);
                setActiveTab('control_plan');
                pushHistory(
                  'control_plan',
                  'FMEA → CP',
                  lang === 'zh' ? `${rows.length} 行` : `${rows.length} rows`,
                );
                showToast(
                  lang === 'zh'
                    ? `已从 FMEA 自动生成 ${rows.length} 条控制计划`
                    : `Generated ${rows.length} Control Plan rows from FMEA`,
                );
              }}
              lang={lang}
            />
          )}

          {activeTab === 'quality_loop' && (
            <QualityLoopTab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('quality_loop', label, summary)}
            />
          )}

          {activeTab === 'msa' && (
            <MSATab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('msa', label, summary)}
            />
          )}

          {activeTab === 'hypothesis' && (
            <HypothesisTab
              table={table}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('hypothesis', label, summary)}
            />
          )}

          {activeTab === 'regression' && (
            <RegressionTab
              table={table}
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('regression', label, summary)}
            />
          )}

          {activeTab === 'reliability' && (
            <ReliabilityTab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('reliability', label, summary)}
            />
          )}

          {activeTab === 'doe' && (
            <DOETab
              bridgeConfig={bridgeConfig}
              lang={lang}
              onHistoryRecord={(label, summary) => pushHistory('doe', label, summary)}
            />
          )}

          {activeTab === 'live_monitor' && (
            <LiveMonitorTab
              lang={lang}
              bridgeConfig={bridgeConfig}
              kioskMode={kioskMode}
              onToggleKiosk={handleToggleKiosk}
              readOnlyMode={readOnlyMode}
              onToggleReadOnly={() => setReadOnlyMode((r) => !r)}
              onOpenBridgeSettings={() => setBridgeModalOpen(true)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardTab
              table={table}
              spcResult={spcResult}
              capResult={capResult}
              oeeResult={oeeResult}
              oeeResources={oeeResources}
              lbResult={lbResult}
              lineProcesses={lineProcesses}
              fmeaItems={fmeaItems}
              controlPlan={controlPlan}
              onNavigate={setActiveTab}
              onNotify={showToast}
              lang={lang}
            />
          )}

          {activeTab === 'web_adapter' && (
            <WebAdapterTab
              liveData={{
                table,
                oeeResources,
                lineProcesses,
                fmeaItems,
              }}
              modules={adapterModules}
              onChangeModules={setAdapterModules}
              estimatorOpts={estimatorOpts}
              onChangeEstimatorOpts={setEstimatorOpts}
              sandboxDrafts={sandboxDrafts}
              onChangeSandboxDraft={(id, text) =>
                setSandboxDrafts((prev) => ({ ...prev, [id]: text }))
              }
              bridgeConfig={bridgeConfig}
              lang={lang}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      <BridgeSettingsModal
        open={bridgeModalOpen}
        config={bridgeConfig}
        health={bridgeHealth}
        lang={lang}
        onClose={() => setBridgeModalOpen(false)}
        onSaveConfig={handleSaveBridgeConfig}
        onHealthUpdate={setBridgeHealth}
        onExportSnapshot={handleExportSnapshot}
        onImportSnapshotFile={handleImportSnapshotFile}
      />

      <CommandPaletteModal
        open={paletteOpen}
        lang={lang}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveTab}
        onOpenDiagnosis={handleOpenDiagnosis}
        onLoadSample={handleLoadSample}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        onOpenBridgeSettings={() => setBridgeModalOpen(true)}
        onExportSnapshot={handleExportSnapshot}
        onOpenGuide={() => setGuideOpen(true)}
        onOpenTvKiosk={() => {
          setActiveTab('live_monitor');
          handleToggleKiosk();
        }}
      />

      <UserGuideModal open={guideOpen} lang={lang} onClose={() => setGuideOpen(false)} />

      {/* Subtle AKIA Toast */}
      {toast && (
        <div className="akia-toast-enter fixed right-5 bottom-5 z-50 rounded-lg border border-[#333333] bg-[#1C1C1C] px-4 py-2.5 text-xs text-[#EDEDED] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
