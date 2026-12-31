import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cpu, Download, FileSpreadsheet, Lock, Monitor, Server, Upload } from 'lucide-react';
import type * as XLSX from 'xlsx';
import {
  analyzeNormalCapability,
  inferDefaultSpecLimits,
  type CapabilityResult,
} from './analysis/capability';
import { cloneDataTable, type CleaningLogEntry } from './analysis/dataExplorer';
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
import {
  analyzeLotClosure,
  createDefaultCharacteristics,
  DEFAULT_MSA_GATE_CONFIG,
  evaluateMsaGate,
  extractUniqueLots,
  findCharacteristicForColumn,
  type LineBalanceBaseline,
  type LotAqlRecord,
  type MsaConclusionSnapshot,
  type MsaGateConfig,
  type QualityCharacteristic,
} from './analysis/qualityClosure';
import {
  createSampleEightD,
  createSampleFishbone,
  type EightDStep,
  type FishboneData,
  type TimeStudyResult,
} from './analysis/qualityEngineering';
import { analyzeSPC, type SPCResult } from './analysis/spc';
import { createMachiningVSMTemplate, type VSMConfig } from './analysis/vsmEngine';
import {
  loadBridgeConfig,
  saveBridgeConfig,
  type BridgeConfig,
  type BridgeHealthResult,
} from './api/akiaClient';
import type { LoopMode } from './components/QualityLoopTab';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Sidebar, type HistoryEntry, type TabKey } from './components/Sidebar';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import type { RecentDatasetItem } from './components/WelcomePage';
import { useTheme } from './hooks/useTheme';
import type { AnomalyHandoffPayload } from './lib/anomalyHandoff';
import {
  createSampleLineProcesses,
  createSampleOEEResources,
  createSampleQualityDataset,
  extractNumericSeries,
  parseSpreadsheetFile,
  sheetToDataTable,
  type DataTable,
} from './lib/dataLoader';
import type {
  EstimatorOptions,
  ModuleMigrationItem,
  SandboxEndpointId,
} from './lib/webAdapterData';
import {
  downloadWorkspaceSnapshot,
  parseWorkspaceSnapshot,
} from './lib/workspaceSnapshot';

function lazyNamed<T extends Record<string, React.ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  key: K,
) {
  return React.lazy(() => loader().then((m) => ({ default: m[key] })));
}

const WelcomePage = lazyNamed(() => import('./components/WelcomePage'), 'WelcomePage');
const DataExplorerTab = lazyNamed(() => import('./components/DataExplorerTab'), 'DataExplorerTab');
const SPCTab = lazyNamed(() => import('./components/SPCTab'), 'SPCTab');
const CapabilityTab = lazyNamed(() => import('./components/CapabilityTab'), 'CapabilityTab');
const AQLTab = lazyNamed(() => import('./components/AQLTab'), 'AQLTab');
const LotClosureTab = lazyNamed(() => import('./components/LotClosureTab'), 'LotClosureTab');
const OEETab = lazyNamed(() => import('./components/OEETab'), 'OEETab');
const LineBalanceTab = lazyNamed(() => import('./components/LineBalanceTab'), 'LineBalanceTab');
const IEExtendedTab = lazyNamed(() => import('./components/IEExtendedTab'), 'IEExtendedTab');
const VSMTab = lazyNamed(() => import('./components/VSMTab'), 'VSMTab');
const FMEATab = lazyNamed(() => import('./components/FMEATab'), 'FMEATab');
const QualityLoopTab = lazyNamed(() => import('./components/QualityLoopTab'), 'QualityLoopTab');
const MSATab = lazyNamed(() => import('./components/MSATab'), 'MSATab');
const HypothesisTab = lazyNamed(() => import('./components/HypothesisTab'), 'HypothesisTab');
const RegressionTab = lazyNamed(() => import('./components/RegressionTab'), 'RegressionTab');
const ReliabilityTab = lazyNamed(() => import('./components/ReliabilityTab'), 'ReliabilityTab');
const DOETab = lazyNamed(() => import('./components/DOETab'), 'DOETab');
const LiveMonitorTab = lazyNamed(() => import('./components/LiveMonitorTab'), 'LiveMonitorTab');
const DashboardTab = lazyNamed(() => import('./components/DashboardTab'), 'DashboardTab');
const WebAdapterTab = lazyNamed(() => import('./components/WebAdapterTab'), 'WebAdapterTab');
const BridgeSettingsModal = lazyNamed(
  () => import('./components/BridgeSettingsModal'),
  'BridgeSettingsModal',
);
const CommandPaletteModal = lazyNamed(
  () => import('./components/CommandPaletteModal'),
  'CommandPaletteModal',
);
const UserGuideModal = lazyNamed(() => import('./components/UserGuideModal'), 'UserGuideModal');

const RECENT_STORAGE_KEY = 'akia_recent_datasets_v1';
const LANG_STORAGE_KEY = 'akia_web_lang_v1';
const VALID_TABS: TabKey[] = [
  'home',
  'data_explorer',
  'spc',
  'capability',
  'aql',
  'lot_closure',
  'oee',
  'line_balance',
  'ie_extended',
  'vsm',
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
  const { preference: themePref, resolvedTheme, setPreference: setThemePref } = useTheme();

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

  // Dual-snapshot dataset state: immutable originalTable + live active table
  const [initialDataset] = useState<DataTable>(() => createSampleQualityDataset());
  const [originalTable, setOriginalTable] = useState<DataTable>(() => cloneDataTable(initialDataset));
  const [table, setTable] = useState<DataTable>(() => cloneDataTable(initialDataset));
  const [cleaningLog, setCleaningLog] = useState<CleaningLogEntry[]>([]);

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [oeeResources, setOeeResources] = useState<ResourceRow[]>(() => createSampleOEEResources());
  const [lineProcesses, setLineProcesses] = useState<ProcessStep[]>(() => createSampleLineProcesses());
  const [lineBalanceTakt, setLineBalanceTakt] = useState<number | null>(null);
  const [lineBalanceBaseline, setLineBalanceBaseline] = useState<LineBalanceBaseline | null>(null);

  const [initialFmea] = useState<FMEAItem[]>(() => createDefaultFmea('pfmea'));
  const [initialControlPlan] = useState<ControlPlanRow[]>(() => generateControlPlanRows(initialFmea));
  const [fmeaItems, setFmeaItems] = useState<FMEAItem[]>(initialFmea);
  const [controlPlan, setControlPlan] = useState<ControlPlanRow[]>(initialControlPlan);

  // Phase 7: Quality Characteristic Closure, Configurable MSA Gate & Lot AQL Records
  const [characteristics, setCharacteristics] = useState<QualityCharacteristic[]>(() =>
    createDefaultCharacteristics(initialControlPlan, initialDataset),
  );
  const [msaGateConfig, setMsaGateConfig] = useState<MsaGateConfig>(DEFAULT_MSA_GATE_CONFIG);
  const [lotAqlRecords, setLotAqlRecords] = useState<LotAqlRecord[]>([]);

  // Lifted Quality Loop (8D + 6M Fishbone) state for cross-module anomaly handoff
  const [fishbone, setFishbone] = useState<FishboneData>(() => createSampleFishbone());
  const [eightD, setEightD] = useState<EightDStep[]>(() => createSampleEightD());
  const [qualityLoopMode, setQualityLoopMode] = useState<LoopMode>('pareto');
  const [lastAnomalyHandoff, setLastAnomalyHandoff] = useState<AnomalyHandoffPayload | null>(null);

  // Interactive VSM canvas state
  const [vsmConfig, setVsmConfig] = useState<VSMConfig>(() => createMachiningVSMTemplate('zh'));

  // Persisted session state for Web Adapter planner & API sandbox (lazy defaults inside WebAdapterTab)
  const [adapterModules, setAdapterModules] = useState<ModuleMigrationItem[] | null>(null);
  const [estimatorOpts, setEstimatorOpts] = useState<EstimatorOptions | null>(null);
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
    }, 3400);
  }, []);

  const pushHistory = useCallback((tab: TabKey, type: string, result: string) => {
    const now = new Date().toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 5);
    setHistory((prev) => [
      { id: `${Date.now()}-${Math.random()}`, tab, type, result, time: now },
      ...prev.slice(0, 11),
    ]);
  }, []);

  const replaceActiveDataset = useCallback((next: DataTable) => {
    setOriginalTable(cloneDataTable(next));
    setTable(cloneDataTable(next));
    setCleaningLog([]);
  }, []);

  const handleApplyCleanedTable = useCallback(
    (next: DataTable, descZh: string, descEn: string) => {
      const time = new Date().toLocaleTimeString('zh-CN', { hour12: false }).slice(0, 8);
      setTable(next);
      setCleaningLog((prev) => [
        { id: `${Date.now()}-${Math.random()}`, time, descZh, descEn },
        ...prev.slice(0, 29),
      ]);
      pushHistory('data_explorer', lang === 'zh' ? '数据清洗' : 'Clean', `${next.rows.length} rows`);
      showToast(lang === 'zh' ? `${descZh}（全站已同步）` : `${descEn} (Synced globally)`);
    },
    [lang, pushHistory, showToast],
  );

  const handleRestoreOriginalTable = useCallback(() => {
    const restored = cloneDataTable(originalTable);
    setTable(restored);
    setCleaningLog([]);
    pushHistory('data_explorer', lang === 'zh' ? '还原原始表' : 'Restore', `${restored.rows.length} rows`);
    showToast(
      lang === 'zh'
        ? `已一键还原原始数据 (${restored.rows.length} 行)`
        : `Restored original dataset (${restored.rows.length} rows)`,
    );
  }, [originalTable, lang, pushHistory, showToast]);

  const handleDispatchAnomalyTo8D = useCallback(
    (payload: AnomalyHandoffPayload) => {
      const title = lang === 'zh' ? payload.titleZh : payload.titleEn;
      const summary = lang === 'zh' ? payload.summaryZh : payload.summaryEn;
      const containment = lang === 'zh' ? payload.containmentZh : payload.containmentEn;
      const evidence = lang === 'zh' ? payload.evidenceZh : payload.evidenceEn;

      setFishbone((prev) => {
        const branch = payload.branchHint ?? 'method';
        const existingCauses = prev.branches[branch] ?? [];
        const tagCause = `${payload.source.toUpperCase()}: ${title}`;
        return {
          problem: title,
          branches: {
            ...prev.branches,
            [branch]: existingCauses.includes(tagCause)
              ? existingCauses
              : [tagCause, ...existingCauses],
          },
        };
      });

      setEightD((prev) =>
        prev.map((step) => {
          if (step.code === 'D2') {
            return {
              ...step,
              status: 'in_progress',
              content: `[${payload.timestamp}] ${summary}\n${step.content}`.trim(),
            };
          }
          if (step.code === 'D3') {
            return {
              ...step,
              status: 'in_progress',
              content: `[${payload.timestamp}] ${containment}\n${step.content}`.trim(),
            };
          }
          if (step.code === 'D4') {
            return {
              ...step,
              status: 'in_progress',
              content: `[${payload.timestamp}] ${evidence}\n${step.content}`.trim(),
            };
          }
          return step;
        }),
      );

      setLastAnomalyHandoff(payload);
      setQualityLoopMode('eight_d');
      setActiveTab('quality_loop');
      pushHistory('quality_loop', `${payload.source.toUpperCase()} → 8D`, 'D2–D4');
      showToast(
        lang === 'zh'
          ? '已将异常上下文带入 8D (D2/D3/D4) 与 6M 鱼骨图'
          : 'Escalated anomaly context into 8D (D2–D4) & 6M Fishbone',
      );
    },
    [lang, pushHistory, showToast],
  );

  const handleBindMsaToCharacteristic = useCallback(
    (charId: string, msa: MsaConclusionSnapshot) => {
      setCharacteristics((prev) =>
        prev.map((ch) => (ch.id === charId ? { ...ch, latestMsa: msa } : ch)),
      );
      const gate = evaluateMsaGate(msa, msaGateConfig);
      showToast(
        lang === 'zh'
          ? `已绑定 MSA 结论 (%SV ${msa.pctStudyVar.toFixed(1)}%, ndc ${msa.ndc}) · ${gate.releaseAllowed ? '允许放行' : '门禁拦截不可放行'}`
          : `Bound MSA (%SV ${msa.pctStudyVar.toFixed(1)}%, ndc ${msa.ndc}) · ${gate.releaseAllowed ? 'Release eligible' : 'Gate blocked'}`,
      );
    },
    [msaGateConfig, lang, showToast],
  );

  const handleRecordLotAql = useCallback(
    (record: LotAqlRecord) => {
      setLotAqlRecords((prev) => {
        const key = record.lotId.trim().toLowerCase();
        const rest = prev.filter((r) => r.lotId.trim().toLowerCase() !== key);
        return [record, ...rest];
      });
      showToast(
        lang === 'zh'
          ? `已记录批次 ${record.lotId} AQL 判定：${record.accepted ? '接收' : '拒收'}`
          : `Recorded AQL verdict for ${record.lotId}: ${record.accepted ? 'ACCEPT' : 'REJECT'}`,
      );
    },
    [lang, showToast],
  );

  const handlePushTimeStudyToLineBalance = useCallback(
    (processes: ProcessStep[], recommendedTaktSec: number, tsResult: TimeStudyResult) => {
      const currentAnalysis = analyzeLineBalance(processes, recommendedTaktSec);
      setLineBalanceBaseline({
        capturedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        source: 'time_study',
        labelZh: `工时研究 ST=${tsResult.totalStandardTimeSec.toFixed(1)}s`,
        labelEn: `Time Study ST=${tsResult.totalStandardTimeSec.toFixed(1)}s`,
        takt: currentAnalysis.takt,
        stationCount: currentAnalysis.current.stationCount,
        balancedStationCount: currentAnalysis.balanced.stationCount,
        balanceRate: currentAnalysis.balanced.balanceRate,
        bottleneckId: currentAnalysis.current.bottleneckId,
        bottleneckCt: currentAnalysis.current.maxCt,
        totalCt: currentAnalysis.current.totalCt,
        processCount: processes.length,
      });
      setLineProcesses(processes);
      setLineBalanceTakt(recommendedTaktSec);
      setActiveTab('line_balance');
      pushHistory(
        'line_balance',
        'ST → LB',
        `${processes.length} ops · Takt ${recommendedTaktSec}s`,
      );
      showToast(
        lang === 'zh'
          ? `已将 ${processes.length} 项标准工时带入线平衡并记录基线 (推荐节拍 ${recommendedTaktSec}s)`
          : `Pushed ${processes.length} Standard Time elements to Line Balance with baseline (Takt ${recommendedTaktSec}s)`,
      );
    },
    [lang, pushHistory, showToast],
  );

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

  // Pre-compute initial SPC & Capability on sample/cleaned data so Smart Diagnosis stays live
  useEffect(() => {
    const col = table.numericColumns[0];
    if (!col) return;
    const vals = extractNumericSeries(table, col);
    if (vals.length >= 2) {
      try {
        setSpcResult(analyzeSPC(vals, 'I-MR', 5));
        const spec = inferDefaultSpecLimits(vals, table.source === 'sample');
        setCapResult(analyzeNormalCapability(vals, spec.usl, spec.lsl, spec.target, 5));
      } catch {
        // Ignore if uploaded sheet doesn't match default limits
      }
    }
  }, [table]);

  const primaryCol = table.numericColumns[0] ?? table.columns[0] ?? '';
  const activeCharacteristic = useMemo(
    () => findCharacteristicForColumn(characteristics, primaryCol) ?? characteristics[0] ?? null,
    [characteristics, primaryCol],
  );
  const activeMsaGate = useMemo(
    () =>
      activeCharacteristic
        ? evaluateMsaGate(activeCharacteristic.latestMsa ?? null, msaGateConfig)
        : null,
    [activeCharacteristic, msaGateConfig],
  );
  const lotClosureSummary = useMemo(
    () =>
      analyzeLotClosure({
        table,
        measurementColumn: activeCharacteristic?.measurementColumn || primaryCol,
        characteristic: activeCharacteristic,
        msaGateConfig,
        spcResult,
        aqlRecords: lotAqlRecords,
        eightD,
      }),
    [table, activeCharacteristic, primaryCol, msaGateConfig, spcResult, lotAqlRecords, eightD],
  );
  const availableLots = useMemo(() => extractUniqueLots(table), [table]);

  const handleUploadFile = async (file: File) => {
    try {
      const parsed = await parseSpreadsheetFile(file);
      setWorkbook(parsed.workbook);
      replaceActiveDataset(parsed.table);
      recordRecent(parsed.table);
      setActiveTab('data_explorer');
      showToast(
        lang === 'zh'
          ? `已导入 ${parsed.table.name} (${parsed.table.rows.length} 行) · 已打开 Data Explorer`
          : `Imported ${parsed.table.name} (${parsed.table.rows.length} rows) in Data Explorer`,
      );
    } catch (err: any) {
      showToast(err?.message ?? (lang === 'zh' ? '无法解析表格文件' : 'Failed to parse spreadsheet file'));
    }
  };

  const handleSwitchSheet = (sheetName: string) => {
    if (!workbook) return;
    const next = sheetToDataTable(workbook, sheetName, table.name);
    replaceActiveDataset(next);
    showToast(`${lang === 'zh' ? '切换工作表' : 'Switched sheet'}: ${sheetName}`);
  };

  const handleLoadSample = () => {
    const sample = createSampleQualityDataset();
    setWorkbook(null);
    replaceActiveDataset(sample);
    recordRecent(sample);
    setActiveTab('data_explorer');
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
      originalTable,
      cleaningLog,
      oeeResources,
      lineProcesses,
      fmeaItems,
      controlPlan,
      vsmConfig,
      fishbone,
      eightD,
      characteristics,
      msaGateConfig,
      lotAqlRecords,
      lineBalanceBaseline,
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
      setOriginalTable(cloneDataTable(snap.original_dataset ?? snap.dataset));
      setTable(cloneDataTable(snap.dataset));
      setCleaningLog(snap.cleaning_log ?? []);
      if (snap.oee_resources.length > 0) setOeeResources(snap.oee_resources);
      if (snap.line_processes.length > 0) setLineProcesses(snap.line_processes);
      if (snap.fmea_items.length > 0) setFmeaItems(snap.fmea_items);
      if (snap.control_plan.length > 0) setControlPlan(snap.control_plan);
      if (snap.vsm_config) setVsmConfig(snap.vsm_config);
      if (snap.fishbone) setFishbone(snap.fishbone);
      if (snap.eight_d && snap.eight_d.length > 0) setEightD(snap.eight_d);
      if (snap.characteristics && snap.characteristics.length > 0) {
        setCharacteristics(snap.characteristics);
      }
      if (snap.msa_gate_config) setMsaGateConfig(snap.msa_gate_config);
      if (snap.lot_aql_records) setLotAqlRecords(snap.lot_aql_records);
      if (snap.line_balance_baseline) {
        setLineBalanceBaseline(snap.line_balance_baseline);
        setLineBalanceTakt(snap.line_balance_baseline.takt);
      }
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

  const fallbackLoader = (
    <div className="flex h-full items-center justify-center text-xs text-[#737373]">
      {lang === 'zh' ? '正在加载模块…' : 'Loading module…'}
    </div>
  );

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
        <OfflineIndicator lang={lang} />

        {/* Compact Workspace Topbar (shown outside Welcome Page, Live Monitor & TV Kiosk) */}
        {!kioskMode && activeTab !== 'home' && activeTab !== 'live_monitor' && (
          <header className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-4">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#8EABEA]" />
              <button
                type="button"
                onClick={() => setActiveTab('data_explorer')}
                className="truncate font-medium text-[#EDEDED] hover:text-[#8EABEA]"
                title={lang === 'zh' ? '点击进入 Data Explorer 清洗数据' : 'Open in Data Explorer'}
              >
                {table.name}
              </button>
              <span className="shrink-0 text-[#737373] tabular-nums">
                ({table.rows.length} × {table.columns.length})
              </span>
              {cleaningLog.length > 0 && (
                <span className="shrink-0 rounded border border-[#4F73DC]/40 bg-[#4F73DC]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#8EABEA]">
                  {lang === 'zh' ? `已清洗 ${cleaningLog.length}` : `${cleaningLog.length} cleaned`}
                </span>
              )}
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

              <ThemeSwitcher preference={themePref} onChange={setThemePref} lang={lang} />

              <PWAInstallButton lang={lang} />

              <button
                onClick={() => {
                  setActiveTab('live_monitor');
                  handleToggleKiosk();
                }}
                className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424]"
                title={lang === 'zh' ? '进入车间大屏实时看板' : 'Open Shop-Floor TV Kiosk'}
              >
                <Monitor className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span className="hidden xl:inline">{lang === 'zh' ? '大屏看板' : 'TV Board'}</span>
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
                <span className="hidden lg:inline">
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
                <span className="hidden xl:inline">{lang === 'zh' ? '导出快照' : 'Snapshot'}</span>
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
                    <span className="hidden 2xl:inline">{lang === 'zh' ? '导入快照' : 'Restore'}</span>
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

        {/* Active Module Body (Lazy-loaded per tab) */}
        <main className="min-h-0 flex-1 overflow-hidden">
          <Suspense fallback={fallbackLoader}>
            {activeTab === 'home' && (
              <WelcomePage
                lang={lang}
                themePref={themePref}
                resolvedTheme={resolvedTheme}
                onChangeTheme={setThemePref}
                onUploadFile={handleUploadFile}
                onLoadSample={handleLoadSample}
                onNavigate={setActiveTab}
                onOpenDiagnosis={handleOpenDiagnosis}
                recentItems={recentItems}
              />
            )}

            {activeTab === 'data_explorer' && (
              <DataExplorerTab
                table={table}
                originalTable={originalTable}
                cleaningLog={cleaningLog}
                onApplyCleanedTable={handleApplyCleanedTable}
                onRestoreOriginal={handleRestoreOriginalTable}
                onDispatchAnomalyTo8D={handleDispatchAnomalyTo8D}
                onLoadSample={handleLoadSample}
                theme={resolvedTheme}
                lang={lang}
                readOnly={readOnlyMode}
              />
            )}

            {activeTab === 'spc' && (
              <SPCTab
                table={table}
                bridgeConfig={bridgeConfig}
                characteristic={activeCharacteristic}
                msaGate={activeMsaGate}
                onNavigate={setActiveTab}
                lang={lang}
                onDispatchAnomalyTo8D={handleDispatchAnomalyTo8D}
                onResult={(res, col) => {
                  setSpcResult(res);
                  setCharacteristics((prev) =>
                    prev.map((ch) =>
                      ch.measurementColumn === col
                        ? {
                            ...ch,
                            ucl: res.primaryChart.ucl,
                            cl: res.primaryChart.cl,
                            lcl: res.primaryChart.lcl,
                          }
                        : ch,
                    ),
                  );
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
                characteristic={activeCharacteristic}
                msaGate={activeMsaGate}
                onNavigate={setActiveTab}
                lang={lang}
                onDispatchAnomalyTo8D={handleDispatchAnomalyTo8D}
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
                availableLots={availableLots}
                onRecordLotAql={handleRecordLotAql}
                lang={lang}
                onHistoryRecord={(label, summary) => pushHistory('aql', label, summary)}
              />
            )}

            {activeTab === 'lot_closure' && (
              <LotClosureTab
                table={table}
                controlPlan={controlPlan}
                characteristics={characteristics}
                onChangeCharacteristics={setCharacteristics}
                msaGateConfig={msaGateConfig}
                onChangeMsaGateConfig={setMsaGateConfig}
                spcResult={spcResult}
                lotAqlRecords={lotAqlRecords}
                eightD={eightD}
                onDispatchAnomalyTo8D={handleDispatchAnomalyTo8D}
                onNavigate={setActiveTab}
                lang={lang}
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
                taktOverride={lineBalanceTakt}
                baseline={lineBalanceBaseline}
                onSaveBaseline={(b) => {
                  setLineBalanceBaseline(b);
                  showToast(lang === 'zh' ? '已保存线平衡改善基线' : 'Saved line balance baseline');
                }}
                onClearBaseline={() => setLineBalanceBaseline(null)}
                bridgeConfig={bridgeConfig}
                lang={lang}
                onComputed={(res) => setLbResult(res)}
              />
            )}

            {activeTab === 'ie_extended' && (
              <IEExtendedTab
                bridgeConfig={bridgeConfig}
                onPushToLineBalance={handlePushTimeStudyToLineBalance}
                lang={lang}
                onHistoryRecord={(label, summary) => pushHistory('ie_extended', label, summary)}
              />
            )}

            {activeTab === 'vsm' && (
              <VSMTab
                config={vsmConfig}
                onChangeConfig={setVsmConfig}
                theme={resolvedTheme}
                lang={lang}
                onHistoryRecord={(label, summary) => pushHistory('vsm', label, summary)}
              />
            )}

            {(activeTab === 'fmea' || activeTab === 'control_plan') && (
              <FMEATab
                modeView={activeTab}
                items={fmeaItems}
                onChangeItems={setFmeaItems}
                controlPlan={controlPlan}
                characteristics={characteristics}
                msaGateConfig={msaGateConfig}
                numericColumns={table.numericColumns}
                onChangeCharacteristics={setCharacteristics}
                onNavigate={setActiveTab}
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
                fishbone={fishbone}
                onChangeFishbone={setFishbone}
                eightD={eightD}
                onChangeEightD={setEightD}
                preferredSubMode={qualityLoopMode}
                lastHandoff={lastAnomalyHandoff}
                onHistoryRecord={(label, summary) => pushHistory('quality_loop', label, summary)}
              />
            )}

            {activeTab === 'msa' && (
              <MSATab
                bridgeConfig={bridgeConfig}
                characteristics={characteristics}
                onBindMsaToCharacteristic={handleBindMsaToCharacteristic}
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
                vsmConfig={vsmConfig}
                eightD={eightD}
                fishbone={fishbone}
                cleaningLog={cleaningLog}
                characteristics={characteristics}
                msaGateConfig={msaGateConfig}
                lotClosureSummary={lotClosureSummary}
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
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        {bridgeModalOpen && (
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
        )}

        {paletteOpen && (
          <CommandPaletteModal
            open={paletteOpen}
            lang={lang}
            onClose={() => setPaletteOpen(false)}
            onNavigate={setActiveTab}
            onOpenDiagnosis={handleOpenDiagnosis}
            onLoadSample={handleLoadSample}
            onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
            onChangeTheme={(next) => {
              setThemePref(next);
              showToast(
                lang === 'zh'
                  ? `界面主题已切换为：${next === 'dark' ? '深色' : next === 'light' ? '浅色' : '跟随系统'}`
                  : `Theme switched to: ${next}`,
              );
            }}
            onOpenBridgeSettings={() => setBridgeModalOpen(true)}
            onExportSnapshot={handleExportSnapshot}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenTvKiosk={() => {
              setActiveTab('live_monitor');
              handleToggleKiosk();
            }}
          />
        )}

        {guideOpen && (
          <UserGuideModal open={guideOpen} lang={lang} onClose={() => setGuideOpen(false)} />
        )}
      </Suspense>

      {/* Subtle AKIA Toast */}
      {toast && (
        <div className="akia-toast-enter fixed right-5 bottom-5 z-50 rounded-lg border border-[#333333] bg-[#1C1C1C] px-4 py-2.5 text-xs text-[#EDEDED] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
