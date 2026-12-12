import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart2,
  Download,
  Eraser,
  Filter,
  Grid3X3,
  History,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  computeCorrelationMatrix,
  computeDatasetProfile,
  deleteTableRow,
  dropMissingRows,
  exportTableToCsv,
  imputeMissingColumn,
  removeOutlierRows,
  updateCellValue,
} from '../analysis/dataExplorer';
import type { ResolvedTheme } from '../hooks/useTheme';
import type { AnomalyHandoffPayload } from '../lib/anomalyHandoff';
import type { DataTable } from '../lib/dataLoader';
import { BoxplotCanvas, CorrelationHeatmapCanvas } from './DataExplorerCharts';

export interface CleaningLogEntry {
  id: string;
  time: string;
  descZh: string;
  descEn: string;
}

interface DataExplorerTabProps {
  table: DataTable;
  originalTable: DataTable;
  cleaningLog: CleaningLogEntry[];
  onApplyCleanedTable: (next: DataTable, descZh: string, descEn: string) => void;
  onRestoreOriginal: () => void;
  onDispatchAnomalyTo8D: (payload: AnomalyHandoffPayload) => void;
  onLoadSample: () => void;
  theme: ResolvedTheme;
  lang: 'zh' | 'en';
  readOnly?: boolean;
}

type ExplorerSubView = 'grid' | 'visuals' | 'profile';

export const DataExplorerTab: React.FC<DataExplorerTabProps> = ({
  table,
  originalTable,
  cleaningLog,
  onApplyCleanedTable,
  onRestoreOriginal,
  onDispatchAnomalyTo8D,
  onLoadSample,
  theme,
  lang,
  readOnly = false,
}) => {
  const [subView, setSubView] = useState<ExplorerSubView>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyOutliers, setOnlyOutliers] = useState(false);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedCol, setSelectedCol] = useState<string>(table.numericColumns[0] ?? table.columns[0] ?? '');
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; col: string; draft: string } | null>(null);
  const [normalizedBox, setNormalizedBox] = useState<boolean>(true);
  const [visibleLimit, setVisibleLimit] = useState<number>(120);

  const activeCol = table.numericColumns.includes(selectedCol)
    ? selectedCol
    : (table.numericColumns[0] ?? table.columns[0] ?? '');

  const profile = useMemo(() => computeDatasetProfile(table), [table]);
  const corrMatrix = useMemo(() => computeCorrelationMatrix(table), [table]);

  // Quick lookup of IQR outlier cells: "rowIdx::col"
  const outlierCellSet = useMemo(() => {
    const s = new Set<string>();
    for (const cp of profile.columns) {
      for (const rIdx of cp.iqrOutlierIndices) {
        s.add(`${rIdx}::${cp.column}`);
      }
    }
    return s;
  }, [profile]);

  const outlierRowSet = useMemo(() => {
    const s = new Set<number>();
    for (const cp of profile.columns) {
      for (const rIdx of cp.iqrOutlierIndices) s.add(rIdx);
    }
    return s;
  }, [profile]);

  const activeColProfile = useMemo(
    () => profile.columns.find((c) => c.column === activeCol) ?? null,
    [profile, activeCol],
  );

  const filteredIndexedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = table.rows.map((row, rowIndex) => ({ row, rowIndex }));

    if (onlyOutliers) {
      list = list.filter((item) => outlierRowSet.has(item.rowIndex));
    }

    if (q) {
      list = list.filter(({ row }) =>
        table.columns.some((col) => {
          const v = row[col];
          return v !== null && v !== undefined && String(v).toLowerCase().includes(q);
        }),
      );
    }

    if (sortCol && table.columns.includes(sortCol)) {
      list = [...list].sort((a, b) => {
        const va = a.row[sortCol];
        const vb = b.row[sortCol];
        if (va === null || va === undefined || va === '') return 1;
        if (vb === null || vb === undefined || vb === '') return -1;
        const na = Number(va);
        const nb = Number(vb);
        if (Number.isFinite(na) && Number.isFinite(nb)) {
          return sortDir === 'asc' ? na - nb : nb - na;
        }
        return sortDir === 'asc'
          ? String(va).localeCompare(String(vb))
          : String(vb).localeCompare(String(va));
      });
    }

    return list;
  }, [table, searchQuery, onlyOutliers, outlierRowSet, sortCol, sortDir]);

  const isDirty = cleaningLog.length > 0;

  const toggleSort = (col: string) => {
    if (sortCol === col) {
      if (sortDir === 'asc') setSortDir('desc');
      else setSortCol(null);
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  };

  const commitCellEdit = () => {
    if (!editingCell || readOnly) return;
    const res = updateCellValue(table, editingCell.rowIndex, editingCell.col, editingCell.draft);
    setEditingCell(null);
    if (res.affectedCount > 0) {
      onApplyCleanedTable(res.table, res.descriptionZh, res.descriptionEn);
    }
  };

  const runCleanAction = (
    action: () => {
      table: DataTable;
      affectedCount: number;
      descriptionZh: string;
      descriptionEn: string;
    },
  ) => {
    if (readOnly) return;
    const res = action();
    if (res.affectedCount > 0) {
      onApplyCleanedTable(res.table, res.descriptionZh, res.descriptionEn);
    }
  };

  const handleExportCsv = () => {
    const csv = exportTableToCsv(table);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const base = table.name.replace(/\.[^.]+$/, '');
    a.download = `${base}_cleaned.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendOutliersTo8D = () => {
    const targetProf =
      activeColProfile && activeColProfile.iqrOutlierIndices.length > 0
        ? activeColProfile
        : profile.columns.find((c) => c.iqrOutlierIndices.length > 0) ?? activeColProfile;

    const colName = targetProf?.column ?? activeCol;
    const iqrCount = targetProf?.iqrOutlierIndices.length ?? profile.totalIqrOutliers;
    const sampleRows = (targetProf?.iqrOutlierIndices ?? [])
      .slice(0, 5)
      .map((idx) => `#${idx + 1}(${table.rows[idx]?.[colName]})`)
      .join(', ');

    onDispatchAnomalyTo8D({
      source: 'data_explorer',
      titleZh: `[Data Explorer] ${table.name} · ${colName} 检出 ${iqrCount} 处离群异常`,
      titleEn: `[Data Explorer] ${table.name} · ${iqrCount} IQR outliers in ${colName}`,
      summaryZh: `数据集「${table.name}」数值列 [${colName}] 检出 ${iqrCount} 处 1.5×IQR 离群值（围栏 [${targetProf?.lowerFence.toFixed(3)}, ${targetProf?.upperFence.toFixed(3)}]），缺失单元格共 ${profile.totalMissingCells} 处。`,
      summaryEn: `Column [${colName}] in "${table.name}" flagged ${iqrCount} 1.5×IQR outliers (fences [${targetProf?.lowerFence.toFixed(3)}, ${targetProf?.upperFence.toFixed(3)}]); total missing cells: ${profile.totalMissingCells}.`,
      containmentZh: `立即复核并隔离异常样本行 ${sampleRows || '（详见 Data Explorer）'}，核查量具读数与录入记录。`,
      containmentEn: `Quarantine and verify outlier observations ${sampleRows || '(see Data Explorer)'}; audit gage reading & logging.`,
      evidenceZh: `Data Explorer 离群样本：${sampleRows || '无'}；均值=${targetProf?.mean.toFixed(4) ?? '—'}，中位数=${targetProf?.median.toFixed(4) ?? '—'}，σ=${targetProf?.std.toFixed(4) ?? '—'}。`,
      evidenceEn: `Outlier rows: ${sampleRows || 'none'}; Mean=${targetProf?.mean.toFixed(4) ?? '—'}, Median=${targetProf?.median.toFixed(4) ?? '—'}, SD=${targetProf?.std.toFixed(4) ?? '—'}.`,
      branchHint: 'measurement',
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    });
  };

  if (table.rows.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <Table2 className="h-9 w-9 text-[#737373]" />
        <div className="text-sm font-medium text-[#EDEDED]">
          {lang === 'zh' ? '当前工作表为空' : 'Current Dataset Is Empty'}
        </div>
        <p className="max-w-md text-xs text-[#737373]">
          {lang === 'zh'
            ? '导入 Excel / CSV 工作表或加载内置精密轴套 60 组示例数据，即可在线清洗、查看箱线图与 Pearson 相关性热力图。'
            : 'Import an Excel/CSV sheet or load the 60-point machining sample to clean data and inspect boxplots & correlations.'}
        </p>
        <button
          type="button"
          onClick={onLoadSample}
          className="akia-btn-primary rounded-lg bg-[#E8E8E8] px-4 py-2 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
        >
          {lang === 'zh' ? '加载内置示例数据' : 'Load Sample Dataset'}
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#141414]">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#181818] px-5 py-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium text-[#EDEDED]">
              {lang === 'zh' ? 'Data Explorer · 数据清洗与探索交互台' : 'Data Explorer · Interactive Cleaning & EDA'}
            </h2>
            {isDirty && (
              <span className="rounded border border-[#4F73DC]/45 bg-[#4F73DC]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#8EABEA]">
                {lang === 'zh' ? `已清洗 ${cleaningLog.length} 步 · 全站同步生效` : `${cleaningLog.length} edits · Live synced`}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#737373]">
            {lang === 'zh'
              ? '双击单元格在线修改 · 列级缺失值填充与离群值剔除实时同步至 SPC / 过程能力 / 回归等下游模块'
              : 'Double-click cells to edit inline · Imputation & outlier removal sync live to SPC, Capability, and Regression'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-[#333333] bg-[#141414] p-1">
            {(
              [
                { id: 'grid', icon: <Table2 className="h-3.5 w-3.5" />, zh: '数据网格与清洗', en: 'Grid & Cleaning' },
                { id: 'visuals', icon: <BarChart2 className="h-3.5 w-3.5" />, zh: '箱线图与热力图', en: 'Boxplots & Heatmap' },
                { id: 'profile', icon: <Grid3X3 className="h-3.5 w-3.5" />, zh: '列统计画像', en: 'Column Profile' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
                  subView === tab.id
                    ? 'bg-[#2A2A2A] text-[#EDEDED]'
                    : 'text-[#A3A3A3] hover:text-[#EDEDED]'
                }`}
              >
                {tab.icon}
                <span>{lang === 'zh' ? tab.zh : tab.en}</span>
              </button>
            ))}
          </div>

          {profile.totalIqrOutliers > 0 && (
            <button
              type="button"
              onClick={handleSendOutliersTo8D}
              className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#E00000]/45 bg-[#E00000]/12 px-2.5 py-1.5 text-xs text-[#FF7B7B] hover:border-[#E00000]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{lang === 'zh' ? '离群异常带入 8D' : 'Send Outliers to 8D'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRestoreOriginal}
            disabled={!isDirty || readOnly}
            className="akia-btn-secondary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C] disabled:opacity-40"
            title={
              lang === 'zh'
                ? `一键还原为原始数据 (${originalTable.rows.length} 行)`
                : `Restore immutable original data (${originalTable.rows.length} rows)`
            }
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#A3A3A3]" />
            <span>{lang === 'zh' ? '一键还原原始数据' : 'Restore Original'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="akia-btn-primary flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-[#E8E8E8] px-3 py-1.5 text-xs font-medium text-[#171717] hover:bg-[#F4F4F4]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '导出 CSV' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-[#2A2A2A] bg-[#141414] px-5 py-3 sm:grid-cols-5">
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '当前行数 / 原始' : 'Active / Original Rows'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#EDEDED] tabular-nums">
            {profile.totalRows}
            <span className="ml-1 text-xs font-normal text-[#737373]">/ {originalTable.rows.length}</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '字段 / 数值列' : 'Columns / Numeric'}</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#EDEDED] tabular-nums">
            {profile.totalCols}
            <span className="ml-1 text-xs font-normal text-[#8EABEA]">({profile.numericCols})</span>
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '缺失单元格' : 'Missing Cells'}</div>
          <div
            className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
              profile.totalMissingCells > 0 ? 'text-[#E5B85C]' : 'text-[#3E9B68]'
            }`}
          >
            {profile.totalMissingCells}
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '1.5×IQR 离群值' : '1.5×IQR Outliers'}</div>
          <div
            className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
              profile.totalIqrOutliers > 0 ? 'text-[#FF7B7B]' : 'text-[#3E9B68]'
            }`}
          >
            {profile.totalIqrOutliers}
          </div>
        </div>
        <div className="rounded-lg border border-[#2A2A2A] bg-[#1C1C1C] px-3.5 py-2.5">
          <div className="text-[11px] text-[#737373]">{lang === 'zh' ? '|Z| > 3 极端点' : '|Z| > 3 Extremes'}</div>
          <div
            className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
              profile.totalZOutliers > 0 ? 'text-[#E5B85C]' : 'text-[#3E9B68]'
            }`}
          >
            {profile.totalZOutliers}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {subView === 'grid' && (
          <div className="space-y-4">
            {/* Cleaning Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#A3A3A3]">
                  {lang === 'zh' ? '清洗目标列:' : 'Target Col:'}
                </span>
                <select
                  value={activeCol}
                  onChange={(e) => setSelectedCol(e.target.value)}
                  className="rounded-lg border border-[#333333] bg-[#141414] px-2.5 py-1 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                >
                  {table.numericColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={readOnly || !activeCol}
                  onClick={() => runCleanAction(() => imputeMissingColumn(table, activeCol, 'mean'))}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#5C5C5C] disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3 text-[#8EABEA]" />
                  <span>{lang === 'zh' ? '均值填充缺失' : 'Impute Mean'}</span>
                </button>

                <button
                  type="button"
                  disabled={readOnly || !activeCol}
                  onClick={() => runCleanAction(() => imputeMissingColumn(table, activeCol, 'median'))}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#5C5C5C] disabled:opacity-40"
                >
                  <Sparkles className="h-3 w-3 text-[#3E9B68]" />
                  <span>{lang === 'zh' ? '中位数填充' : 'Impute Median'}</span>
                </button>

                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => runCleanAction(() => dropMissingRows(table))}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#EDEDED] hover:border-[#5C5C5C] disabled:opacity-40"
                >
                  <Eraser className="h-3 w-3 text-[#E5B85C]" />
                  <span>{lang === 'zh' ? '删除含缺失行' : 'Drop Missing Rows'}</span>
                </button>

                <button
                  type="button"
                  disabled={readOnly || !activeCol}
                  onClick={() => runCleanAction(() => removeOutlierRows(table, activeCol, 'iqr'))}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#E00000]/35 bg-[#E00000]/10 px-2.5 py-1 text-xs text-[#FF7B7B] hover:border-[#E00000] disabled:opacity-40"
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>
                    {lang === 'zh'
                      ? `剔除 IQR 离群 (${activeColProfile?.iqrOutlierIndices.length ?? 0})`
                      : `Drop IQR Outliers (${activeColProfile?.iqrOutlierIndices.length ?? 0})`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={readOnly || !activeCol}
                  onClick={() => runCleanAction(() => removeOutlierRows(table, activeCol, 'zscore'))}
                  className="akia-btn-secondary flex items-center gap-1 rounded-lg border border-[#333333] bg-[#242424] px-2.5 py-1 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] disabled:opacity-40"
                >
                  <span>
                    {lang === 'zh'
                      ? `剔除 |Z|>3 (${activeColProfile?.zOutlierIndices.length ?? 0})`
                      : `Drop |Z|>3 (${activeColProfile?.zOutlierIndices.length ?? 0})`}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyOutliers((v) => !v)}
                  className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs ${
                    onlyOutliers
                      ? 'border-[#E00000]/50 bg-[#E00000]/15 text-[#FF7B7B]'
                      : 'border-[#333333] bg-[#141414] text-[#A3A3A3] hover:text-[#EDEDED]'
                  }`}
                >
                  <Filter className="h-3 w-3" />
                  <span>{lang === 'zh' ? '仅看离群行' : 'Outliers Only'}</span>
                </button>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === 'zh' ? '筛选行内容…' : 'Filter rows…'}
                    className="w-44 rounded-lg border border-[#333333] bg-[#141414] py-1 pr-2.5 pl-8 text-xs text-[#EDEDED] focus:border-[#4F73DC] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* High-Density Interactive Data Grid */}
            <div className="overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1C1C1C]">
              <div className="max-h-[460px] overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 border-b border-[#333333] bg-[#181818] text-[#A3A3A3]">
                    <tr>
                      <th className="w-12 px-3 py-2.5 text-right font-mono font-medium">#</th>
                      {table.columns.map((col) => {
                        const isNum = table.numericColumns.includes(col);
                        const isSorted = sortCol === col;
                        return (
                          <th
                            key={col}
                            onClick={() => toggleSort(col)}
                            className={`cursor-pointer select-none px-3 py-2.5 font-medium hover:text-[#EDEDED] ${
                              isNum ? 'text-right' : 'text-left'
                            } ${col === activeCol ? 'text-[#8EABEA]' : ''}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span>{col}</span>
                              {isSorted &&
                                (sortDir === 'asc' ? (
                                  <ArrowUp className="h-3 w-3 text-[#8EABEA]" />
                                ) : (
                                  <ArrowDown className="h-3 w-3 text-[#8EABEA]" />
                                ))}
                            </span>
                          </th>
                        );
                      })}
                      {!readOnly && <th className="w-10 px-2 py-2.5" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252525] bg-[#101010]">
                    {filteredIndexedRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={table.columns.length + (readOnly ? 1 : 2)}
                          className="py-8 text-center text-xs text-[#737373]"
                        >
                          {lang === 'zh'
                            ? '当前筛选条件无匹配行，可清空搜索框或关闭「仅看离群行」。'
                            : 'No rows match the current filter. Clear search or disable Outliers Only.'}
                        </td>
                      </tr>
                    ) : (
                      filteredIndexedRows.slice(0, visibleLimit).map(({ row, rowIndex }) => (
                        <tr key={rowIndex} className="h-9 hover:bg-[#1C1C1C]">
                          <td className="px-3 py-1.5 text-right font-mono text-[11px] text-[#737373] tabular-nums">
                            {rowIndex + 1}
                          </td>
                          {table.columns.map((col) => {
                            const val = row[col];
                            const isNum = table.numericColumns.includes(col);
                            const isMissing = val === null || val === undefined || val === '';
                            const isOutlier = outlierCellSet.has(`${rowIndex}::${col}`);
                            const isEditing =
                              editingCell?.rowIndex === rowIndex && editingCell?.col === col;

                            return (
                              <td
                                key={col}
                                onDoubleClick={() => {
                                  if (readOnly) return;
                                  setEditingCell({
                                    rowIndex,
                                    col,
                                    draft: isMissing ? '' : String(val),
                                  });
                                }}
                                title={
                                  isOutlier
                                    ? lang === 'zh'
                                      ? '1.5×IQR 离群值 — 双击可在线修改'
                                      : '1.5×IQR outlier — double-click to edit'
                                    : lang === 'zh'
                                      ? '双击单元格在线编辑'
                                      : 'Double-click to edit'
                                }
                                className={`px-3 py-1.5 ${
                                  isNum ? 'text-right font-mono tabular-nums' : 'text-left'
                                } ${
                                  isMissing
                                    ? 'bg-[#C4922A]/12 text-[#E5B85C]'
                                    : isOutlier
                                      ? 'bg-[#E00000]/12 font-semibold text-[#FF7B7B]'
                                      : 'text-[#EDEDED]'
                                }`}
                              >
                                {isEditing ? (
                                  <input
                                    autoFocus
                                    type="text"
                                    value={editingCell.draft}
                                    onChange={(e) =>
                                      setEditingCell({ ...editingCell, draft: e.target.value })
                                    }
                                    onBlur={commitCellEdit}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitCellEdit();
                                      if (e.key === 'Escape') setEditingCell(null);
                                    }}
                                    className="w-full min-w-[72px] rounded border border-[#4F73DC] bg-[#141414] px-1.5 py-0.5 text-xs text-[#EDEDED] outline-none"
                                  />
                                ) : isMissing ? (
                                  <span className="italic opacity-80">NULL</span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                          {!readOnly && (
                            <td className="px-2 py-1 text-right">
                              <button
                                type="button"
                                onClick={() => runCleanAction(() => deleteTableRow(table, rowIndex))}
                                className="rounded p-1 text-[#737373] hover:bg-[#2A2A2A] hover:text-[#FF7B7B]"
                                title={lang === 'zh' ? '删除此行' : 'Delete row'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredIndexedRows.length > visibleLimit && (
                <div className="flex items-center justify-between border-t border-[#2A2A2A] bg-[#181818] px-4 py-2 text-xs text-[#A3A3A3]">
                  <span className="tabular-nums">
                    {lang === 'zh'
                      ? `显示前 ${visibleLimit} / ${filteredIndexedRows.length} 行`
                      : `Showing ${visibleLimit} of ${filteredIndexedRows.length} rows`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + 200)}
                    className="rounded border border-[#333333] px-2.5 py-0.5 text-xs text-[#EDEDED] hover:border-[#5C5C5C]"
                  >
                    {lang === 'zh' ? '加载更多' : 'Load More'}
                  </button>
                </div>
              )}
            </div>

            {/* Cleaning Audit Trail */}
            {cleaningLog.length > 0 && (
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-[#EDEDED]">
                    <History className="h-3.5 w-3.5 text-[#8EABEA]" />
                    <span>{lang === 'zh' ? '清洗操作审计日志（已同步至全站）' : 'Cleaning Audit Log (Synced Globally)'}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#737373] tabular-nums">
                    {cleaningLog.length} {lang === 'zh' ? '次变更' : 'changes'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cleaningLog.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-md border border-[#2A2A2A] bg-[#141414] px-2.5 py-1 text-[11px] text-[#A3A3A3]"
                    >
                      <span className="mr-1.5 font-mono text-[10px] text-[#737373]">{entry.time}</span>
                      <span>{lang === 'zh' ? entry.descZh : entry.descEn}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {subView === 'visuals' && (
          <div className="space-y-5">
            {/* Multi-Column Boxplot Card */}
            <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-medium text-[#EDEDED]">
                    {lang === 'zh'
                      ? '多数值列箱线图 (IQR 分布与离群点检测)'
                      : 'Multi-Column Boxplot (IQR Distribution & Outliers)'}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#737373]">
                    {lang === 'zh'
                      ? '绿线=中位数 · 琥珀菱形=均值 · 红点=1.5×IQR 离群值'
                      : 'Green line = Median · Amber diamond = Mean · Crimson dot = 1.5×IQR Outlier'}
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-[#333333] bg-[#141414] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setNormalizedBox(true)}
                    className={`rounded px-2.5 py-1 ${
                      normalizedBox ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#737373] hover:text-[#EDEDED]'
                    }`}
                  >
                    {lang === 'zh' ? '归一化 (0–100%)' : 'Normalized (0–100%)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNormalizedBox(false)}
                    className={`rounded px-2.5 py-1 ${
                      !normalizedBox ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#737373] hover:text-[#EDEDED]'
                    }`}
                  >
                    {lang === 'zh' ? '原始量纲' : 'Raw Scale'}
                  </button>
                </div>
              </div>

              <BoxplotCanvas
                profiles={profile.columns}
                normalized={normalizedBox}
                theme={theme}
                lang={lang}
              />
            </div>

            {/* Correlation Matrix Heatmap + Top Pairs */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 xl:col-span-8">
                <h3 className="mb-2 text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? 'Pearson 相关性矩阵热力图' : 'Pearson Correlation Matrix Heatmap'}
                </h3>
                <CorrelationHeatmapCanvas result={corrMatrix} theme={theme} lang={lang} />
              </div>

              <div className="rounded-xl border border-[#2A2A2A] bg-[#1C1C1C] p-4 xl:col-span-4">
                <h3 className="mb-3 text-xs font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '显著相关变量对 (|r| ≥ 0.30)' : 'Notable Correlated Pairs (|r| ≥ 0.30)'}
                </h3>
                {corrMatrix.strongPairs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#2A2A2A] py-8 text-center text-xs text-[#737373]">
                    {lang === 'zh'
                      ? '各数值列之间未发现显著线性相关性 (|r| < 0.30)。'
                      : 'No notable linear correlations detected (|r| < 0.30).'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {corrMatrix.strongPairs.slice(0, 8).map((pair) => {
                      const pos = pair.r >= 0;
                      return (
                        <div
                          key={`${pair.colA}-${pair.colB}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2A2A] bg-[#141414] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 truncate text-[#EDEDED]">
                            {pair.colA} <span className="text-[#737373]">×</span> {pair.colB}
                          </div>
                          <span
                            className={`shrink-0 font-mono font-semibold tabular-nums ${
                              pos ? 'text-[#8EABEA]' : 'text-[#FF7B7B]'
                            }`}
                          >
                            r = {pair.r >= 0 ? '+' : ''}
                            {pair.r.toFixed(3)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {subView === 'profile' && (
          <div className="overflow-x-auto rounded-xl border border-[#2A2A2A] bg-[#1C1C1C]">
            <table className="w-full text-xs">
              <thead className="border-b border-[#333333] bg-[#181818] text-[#A3A3A3]">
                <tr>
                  <th className="px-3.5 py-2.5 text-left font-medium">{lang === 'zh' ? '数值列' : 'Column'}</th>
                  <th className="px-3 py-2.5 text-right font-medium">N</th>
                  <th className="px-3 py-2.5 text-right font-medium">{lang === 'zh' ? '缺失' : 'Missing'}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{lang === 'zh' ? '均值' : 'Mean'}</th>
                  <th className="px-3 py-2.5 text-right font-medium">{lang === 'zh' ? '标准差' : 'Std'}</th>
                  <th className="px-3 py-2.5 text-right font-medium">Min</th>
                  <th className="px-3 py-2.5 text-right font-medium">Q1</th>
                  <th className="px-3 py-2.5 text-right font-medium">Median</th>
                  <th className="px-3 py-2.5 text-right font-medium">Q3</th>
                  <th className="px-3 py-2.5 text-right font-medium">Max</th>
                  <th className="px-3 py-2.5 text-right font-medium">IQR !</th>
                  <th className="px-3 py-2.5 text-right font-medium">|Z|&gt;3</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#242424] font-mono tabular-nums">
                {profile.columns.map((c) => (
                  <tr key={c.column} className="h-10 hover:bg-[#222222]/60">
                    <td className="px-3.5 py-2 font-sans font-medium text-[#EDEDED]">{c.column}</td>
                    <td className="px-3 py-2 text-right text-[#D4D4D4]">{c.count}</td>
                    <td
                      className={`px-3 py-2 text-right ${
                        c.missingCount > 0 ? 'text-[#E5B85C]' : 'text-[#737373]'
                      }`}
                    >
                      {c.missingCount} ({c.missingPct.toFixed(1)}%)
                    </td>
                    <td className="px-3 py-2 text-right text-[#EDEDED]">
                      {Number.isFinite(c.mean) ? c.mean.toFixed(4) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#8EABEA]">
                      {Number.isFinite(c.std) ? c.std.toFixed(4) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#A3A3A3]">
                      {Number.isFinite(c.min) ? c.min.toFixed(3) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#A3A3A3]">
                      {Number.isFinite(c.q1) ? c.q1.toFixed(3) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#3E9B68]">
                      {Number.isFinite(c.median) ? c.median.toFixed(3) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#A3A3A3]">
                      {Number.isFinite(c.q3) ? c.q3.toFixed(3) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#A3A3A3]">
                      {Number.isFinite(c.max) ? c.max.toFixed(3) : '—'}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        c.iqrOutlierIndices.length > 0 ? 'text-[#FF7B7B]' : 'text-[#3E9B68]'
                      }`}
                    >
                      {c.iqrOutlierIndices.length}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        c.zOutlierIndices.length > 0 ? 'text-[#E5B85C]' : 'text-[#3E9B68]'
                      }`}
                    >
                      {c.zOutlierIndices.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
