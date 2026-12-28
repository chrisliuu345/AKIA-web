import type { DataTable } from '../lib/dataLoader';

export interface ColumnStatsProfile {
  column: string;
  count: number;
  missingCount: number;
  missingPct: number;
  mean: number;
  std: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  iqr: number;
  max: number;
  lowerFence: number;
  upperFence: number;
  whiskerLow: number;
  whiskerHigh: number;
  iqrOutlierIndices: number[];
  zOutlierIndices: number[];
  iqrOutlierValues: number[];
}

export interface DatasetProfile {
  totalRows: number;
  totalCols: number;
  numericCols: number;
  totalMissingCells: number;
  totalIqrOutliers: number;
  totalZOutliers: number;
  columns: ColumnStatsProfile[];
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  n: number;
}

export interface CorrelationMatrixResult {
  columns: string[];
  matrix: (number | null)[][];
  counts: number[][];
  strongPairs: CorrelationPair[];
}

export interface CleaningActionResult {
  table: DataTable;
  affectedCount: number;
  descriptionZh: string;
  descriptionEn: string;
}

export interface CleaningLogEntry {
  id: string;
  time: string;
  descZh: string;
  descEn: string;
}

/**
 * Linear interpolation percentile (R-7 / NumPy / pandas default).
 */
export function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const clamped = Math.max(0, Math.min(1, p));
  const idx = clamped * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function cloneDataTable(table: DataTable): DataTable {
  return {
    name: table.name,
    source: table.source,
    sheetNames: [...table.sheetNames],
    activeSheet: table.activeSheet,
    columns: [...table.columns],
    numericColumns: [...table.numericColumns],
    rows: table.rows.map((r) => ({ ...r })),
    loadedAt: table.loadedAt,
  };
}

export function detectNumericColumns(
  columns: string[],
  rows: Record<string, string | number | null>[],
): string[] {
  return columns.filter((col) => {
    let numericCount = 0;
    let nonNullCount = 0;
    for (const row of rows) {
      const v = row[col];
      if (v === null || v === undefined || v === '') continue;
      nonNullCount++;
      if (typeof v === 'number' && Number.isFinite(v)) {
        numericCount++;
      } else if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
        numericCount++;
      }
    }
    return nonNullCount > 0 && numericCount >= Math.min(2, nonNullCount) && numericCount / nonNullCount >= 0.6;
  });
}

function toNumberOrNull(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const trimmed = String(v).trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function computeColumnProfile(
  rows: Record<string, string | number | null>[],
  column: string,
): ColumnStatsProfile {
  const entries: { rowIndex: number; val: number }[] = [];
  let missingCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const num = toNumberOrNull(rows[i][column]);
    if (num === null) {
      missingCount++;
    } else {
      entries.push({ rowIndex: i, val: num });
    }
  }

  const count = entries.length;
  const missingPct = rows.length > 0 ? (missingCount / rows.length) * 100 : 0;

  if (count === 0) {
    return {
      column,
      count: 0,
      missingCount,
      missingPct,
      mean: NaN,
      std: NaN,
      min: NaN,
      q1: NaN,
      median: NaN,
      q3: NaN,
      iqr: NaN,
      max: NaN,
      lowerFence: NaN,
      upperFence: NaN,
      whiskerLow: NaN,
      whiskerHigh: NaN,
      iqrOutlierIndices: [],
      zOutlierIndices: [],
      iqrOutlierValues: [],
    };
  }

  const sorted = entries.map((e) => e.val).sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const variance =
    count > 1 ? sorted.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / (count - 1) : 0;
  const std = Math.sqrt(variance);

  const min = sorted[0];
  const max = sorted[count - 1];
  const q1 = quantileSorted(sorted, 0.25);
  const median = quantileSorted(sorted, 0.5);
  const q3 = quantileSorted(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;

  const iqrOutlierIndices: number[] = [];
  const iqrOutlierValues: number[] = [];
  const zOutlierIndices: number[] = [];

  for (const e of entries) {
    if (e.val < lowerFence || e.val > upperFence) {
      iqrOutlierIndices.push(e.rowIndex);
      iqrOutlierValues.push(e.val);
    }
    if (std > 1e-12 && Math.abs((e.val - mean) / std) > 3.0) {
      zOutlierIndices.push(e.rowIndex);
    }
  }

  const inliers = sorted.filter((v) => v >= lowerFence && v <= upperFence);
  const whiskerLow = inliers.length > 0 ? inliers[0] : min;
  const whiskerHigh = inliers.length > 0 ? inliers[inliers.length - 1] : max;

  return {
    column,
    count,
    missingCount,
    missingPct,
    mean,
    std,
    min,
    q1,
    median,
    q3,
    iqr,
    max,
    lowerFence,
    upperFence,
    whiskerLow,
    whiskerHigh,
    iqrOutlierIndices,
    zOutlierIndices,
    iqrOutlierValues,
  };
}

export function computeDatasetProfile(table: DataTable): DatasetProfile {
  const columns = table.numericColumns.map((col) => computeColumnProfile(table.rows, col));
  let totalMissingCells = 0;
  for (const row of table.rows) {
    for (const col of table.columns) {
      const v = row[col];
      if (v === null || v === undefined || v === '') totalMissingCells++;
    }
  }
  const totalIqrOutliers = columns.reduce((acc, c) => acc + c.iqrOutlierIndices.length, 0);
  const totalZOutliers = columns.reduce((acc, c) => acc + c.zOutlierIndices.length, 0);

  return {
    totalRows: table.rows.length,
    totalCols: table.columns.length,
    numericCols: table.numericColumns.length,
    totalMissingCells,
    totalIqrOutliers,
    totalZOutliers,
    columns,
  };
}

/**
 * Computes pairwise-complete Pearson correlation matrix across numeric columns.
 */
export function computeCorrelationMatrix(
  table: DataTable,
  targetColumns?: string[],
): CorrelationMatrixResult {
  const columns = (targetColumns ?? table.numericColumns).filter((c) =>
    table.columns.includes(c),
  );
  const k = columns.length;
  const matrix: (number | null)[][] = Array.from({ length: k }, () => Array(k).fill(null));
  const counts: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const strongPairs: CorrelationPair[] = [];

  for (let i = 0; i < k; i++) {
    for (let j = i; j < k; j++) {
      const colA = columns[i];
      const colB = columns[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of table.rows) {
        const a = toNumberOrNull(row[colA]);
        const b = toNumberOrNull(row[colB]);
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }
      const n = xs.length;
      counts[i][j] = n;
      counts[j][i] = n;

      if (i === j) {
        matrix[i][j] = n >= 2 ? 1.0 : null;
        continue;
      }

      if (n < 3) {
        matrix[i][j] = null;
        matrix[j][i] = null;
        continue;
      }

      const meanX = xs.reduce((a, b) => a + b, 0) / n;
      const meanY = ys.reduce((a, b) => a + b, 0) / n;
      let sxy = 0;
      let sxx = 0;
      let syy = 0;
      for (let t = 0; t < n; t++) {
        const dx = xs[t] - meanX;
        const dy = ys[t] - meanY;
        sxy += dx * dy;
        sxx += dx * dx;
        syy += dy * dy;
      }
      const denom = Math.sqrt(sxx * syy);
      const r = denom > 1e-12 ? Math.max(-1, Math.min(1, sxy / denom)) : null;
      matrix[i][j] = r;
      matrix[j][i] = r;

      if (r !== null && Math.abs(r) >= 0.3) {
        strongPairs.push({ colA, colB, r, n });
      }
    }
  }

  strongPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  return { columns, matrix, counts, strongPairs };
}

export function updateCellValue(
  table: DataTable,
  rowIndex: number,
  column: string,
  rawValue: string,
): CleaningActionResult {
  const next = cloneDataTable(table);
  if (rowIndex < 0 || rowIndex >= next.rows.length || !next.columns.includes(column)) {
    return {
      table: next,
      affectedCount: 0,
      descriptionZh: '未修改任何单元格',
      descriptionEn: 'No cell modified',
    };
  }
  const trimmed = rawValue.trim();
  let parsed: string | number | null;
  if (trimmed === '') {
    parsed = null;
  } else {
    const num = Number(trimmed);
    parsed = Number.isFinite(num) ? num : rawValue;
  }
  next.rows[rowIndex][column] = parsed;
  next.numericColumns = detectNumericColumns(next.columns, next.rows);

  return {
    table: next,
    affectedCount: 1,
    descriptionZh: `编辑第 ${rowIndex + 1} 行 [${column}] → ${parsed === null ? '空值' : String(parsed)}`,
    descriptionEn: `Edited row #${rowIndex + 1} [${column}] → ${parsed === null ? 'null' : String(parsed)}`,
  };
}

export function deleteTableRow(table: DataTable, rowIndex: number): CleaningActionResult {
  const next = cloneDataTable(table);
  if (rowIndex < 0 || rowIndex >= next.rows.length || next.rows.length <= 2) {
    return {
      table: next,
      affectedCount: 0,
      descriptionZh: '保留至少 2 行观测值，未执行删除',
      descriptionEn: 'Kept at least 2 rows; deletion skipped',
    };
  }
  next.rows.splice(rowIndex, 1);
  next.numericColumns = detectNumericColumns(next.columns, next.rows);
  return {
    table: next,
    affectedCount: 1,
    descriptionZh: `删除第 ${rowIndex + 1} 行观测记录`,
    descriptionEn: `Deleted row #${rowIndex + 1}`,
  };
}

export function imputeMissingColumn(
  table: DataTable,
  column: string,
  strategy: 'mean' | 'median',
): CleaningActionResult {
  const next = cloneDataTable(table);
  const profile = computeColumnProfile(next.rows, column);
  const fillVal = strategy === 'mean' ? profile.mean : profile.median;

  if (!Number.isFinite(fillVal) || profile.missingCount === 0) {
    return {
      table: next,
      affectedCount: 0,
      descriptionZh: `[${column}] 无可填充的缺失值`,
      descriptionEn: `[${column}] has no missing values to impute`,
    };
  }

  const rounded = Number(fillVal.toFixed(4));
  let affectedCount = 0;
  for (const row of next.rows) {
    if (toNumberOrNull(row[column]) === null) {
      row[column] = rounded;
      affectedCount++;
    }
  }
  next.numericColumns = detectNumericColumns(next.columns, next.rows);

  return {
    table: next,
    affectedCount,
    descriptionZh: `[${column}] 使用${strategy === 'mean' ? '均值' : '中位数'} (${rounded}) 填充 ${affectedCount} 处缺失`,
    descriptionEn: `[${column}] imputed ${affectedCount} missing cells with ${strategy} (${rounded})`,
  };
}

export function dropMissingRows(table: DataTable, column?: string): CleaningActionResult {
  const next = cloneDataTable(table);
  const before = next.rows.length;
  const kept = next.rows.filter((row) => {
    if (column) {
      const v = row[column];
      return v !== null && v !== undefined && v !== '';
    }
    return next.columns.every((c) => {
      const v = row[c];
      return v !== null && v !== undefined && v !== '';
    });
  });

  if (kept.length < 2) {
    return {
      table: cloneDataTable(table),
      affectedCount: 0,
      descriptionZh: '删除后剩余行数不足 2 行，已取消操作',
      descriptionEn: 'Aborted: fewer than 2 rows would remain',
    };
  }

  const affectedCount = before - kept.length;
  next.rows = kept;
  next.numericColumns = detectNumericColumns(next.columns, next.rows);
  return {
    table: next,
    affectedCount,
    descriptionZh: column
      ? `剔除 [${column}] 含缺失值的 ${affectedCount} 行`
      : `剔除全表含缺失值的 ${affectedCount} 行`,
    descriptionEn: column
      ? `Dropped ${affectedCount} rows with missing [${column}]`
      : `Dropped ${affectedCount} rows with any missing cell`,
  };
}

export function removeOutlierRows(
  table: DataTable,
  column: string,
  method: 'iqr' | 'zscore',
): CleaningActionResult {
  const next = cloneDataTable(table);
  const profile = computeColumnProfile(next.rows, column);
  const outlierSet = new Set(
    method === 'iqr' ? profile.iqrOutlierIndices : profile.zOutlierIndices,
  );

  if (outlierSet.size === 0) {
    return {
      table: next,
      affectedCount: 0,
      descriptionZh: `[${column}] 未检测到 ${method === 'iqr' ? 'IQR' : 'Z-score (|z|>3)'} 离群行`,
      descriptionEn: `[${column}] has no ${method === 'iqr' ? 'IQR' : 'Z-score (|z|>3)'} outliers`,
    };
  }

  const kept = next.rows.filter((_, idx) => !outlierSet.has(idx));
  if (kept.length < 2) {
    return {
      table: cloneDataTable(table),
      affectedCount: 0,
      descriptionZh: '剔除离群行后剩余不足 2 行，已取消操作',
      descriptionEn: 'Aborted: fewer than 2 rows would remain after outlier removal',
    };
  }

  const affectedCount = next.rows.length - kept.length;
  next.rows = kept;
  next.numericColumns = detectNumericColumns(next.columns, next.rows);

  return {
    table: next,
    affectedCount,
    descriptionZh: `按 ${method === 'iqr' ? '1.5×IQR' : '|Z|>3'} 规则剔除 [${column}] 的 ${affectedCount} 个离群行`,
    descriptionEn: `Removed ${affectedCount} ${method === 'iqr' ? '1.5×IQR' : '|Z|>3'} outlier rows from [${column}]`,
  };
}

export function exportTableToCsv(table: DataTable): string {
  const escapeCsv = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = table.columns.map(escapeCsv).join(',');
  const body = table.rows.map((row) => table.columns.map((c) => escapeCsv(row[c])).join(','));
  return [header, ...body].join('\n');
}
