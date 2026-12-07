import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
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
import { CapabilityTab } from './components/CapabilityTab';
import { DashboardTab } from './components/DashboardTab';
import { FMEATab } from './components/FMEATab';
import { LineBalanceTab } from './components/LineBalanceTab';
import { LiveMonitorTab } from './components/LiveMonitorTab';
import { OEETab } from './components/OEETab';
import { Sidebar, type HistoryEntry, type TabKey } from './components/Sidebar';
import { SPCTab } from './components/SPCTab';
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

const RECENT_STORAGE_KEY = 'akia_recent_datasets_v1';

export default function App() {
  const [lang, setLang] = useState<'zh' | 'en'>('zh');
  const [activeTab, setActiveTab] = useState<TabKey>('web_adapter');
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

  const topUploadRef = useRef<HTMLInputElement | null>(null);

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
      showToast(err?.message ?? '无法解析表格文件');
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

  const handleOpenDiagnosis = () => {
    const col = table.numericColumns[0];
    if (col) {
      const vals = extractNumericSeries(table, col);
      if (vals.length >= 2) {
        try {
          const spc = analyzeSPC(vals, 'I-MR', 5);
          setSpcResult(spc);
          pushHistory('dashboard', lang === 'zh' ? '智能诊断' : 'Diagnosis', `${spc.summary.totalViolations} 判异`);
        } catch {
          // ignore
        }
      }
    }
    setActiveTab('dashboard');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#141414] text-[#EDEDED]">
      <Sidebar
        activeTab={activeTab}
        onNavigate={setActiveTab}
        onOpenDiagnosis={handleOpenDiagnosis}
        history={history}
        onClearHistory={() => setHistory([])}
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Workspace Topbar (shown outside Welcome Page) */}
        {activeTab !== 'home' && activeTab !== 'live_monitor' && (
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
                className="flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
              >
                <Upload className="h-3.5 w-3.5 text-[#A3A3A3]" />
                <span>{lang === 'zh' ? '导入 Excel/CSV' : 'Import Sheet'}</span>
              </button>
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
              lang={lang}
              onResult={(res, col) => {
                setSpcResult(res);
                pushHistory(
                  'spc',
                  `SPC ${res.chartType} (${col})`,
                  res.summary.inControl ? '受控' : `${res.summary.totalViolations} 判异`,
                );
              }}
            />
          )}

          {activeTab === 'capability' && (
            <CapabilityTab
              table={table}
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

          {activeTab === 'oee' && (
            <OEETab
              resources={oeeResources}
              onChangeResources={setOeeResources}
              lang={lang}
              onComputed={(res) => setOeeResult(res)}
            />
          )}

          {activeTab === 'line_balance' && (
            <LineBalanceTab
              processes={lineProcesses}
              onChangeProcesses={setLineProcesses}
              lang={lang}
              onComputed={(res) => setLbResult(res)}
            />
          )}

          {(activeTab === 'fmea' || activeTab === 'control_plan') && (
            <FMEATab
              modeView={activeTab}
              items={fmeaItems}
              onChangeItems={setFmeaItems}
              controlPlan={controlPlan}
              onGenerateControlPlan={(rows) => {
                setControlPlan(rows);
                setActiveTab('control_plan');
                pushHistory('control_plan', 'FMEA → CP', `${rows.length} 行`);
                showToast(
                  lang === 'zh'
                    ? `已从 FMEA 自动生成 ${rows.length} 条控制计划`
                    : `Generated ${rows.length} Control Plan rows from FMEA`,
                );
              }}
              lang={lang}
            />
          )}

          {activeTab === 'live_monitor' && <LiveMonitorTab lang={lang} />}

          {activeTab === 'dashboard' && (
            <DashboardTab
              table={table}
              spcResult={spcResult}
              capResult={capResult}
              oeeResult={oeeResult}
              lbResult={lbResult}
              fmeaItems={fmeaItems}
              onNavigate={setActiveTab}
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
              lang={lang}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Subtle AKIA Toast */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-lg border border-[#333333] bg-[#1C1C1C] px-4 py-2.5 text-xs text-[#EDEDED] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
