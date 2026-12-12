import { describe, expect, it } from 'vitest';
import {
  cloneDataTable,
  computeColumnProfile,
  computeCorrelationMatrix,
  computeDatasetProfile,
  dropMissingRows,
  exportTableToCsv,
  imputeMissingColumn,
  quantileSorted,
  removeOutlierRows,
  updateCellValue,
} from '../dataExplorer';
import { analyzeVSM, createMachiningVSMTemplate, type VSMConfig } from '../vsmEngine';
import type { DataTable } from '../../lib/dataLoader';
import { executeSandboxContract, SANDBOX_ENDPOINTS } from '../../lib/webAdapterData';

function makeFixtureTable(): DataTable {
  return {
    name: 'phase5_fixture.csv',
    source: 'sample',
    sheetNames: ['Sheet1'],
    activeSheet: 'Sheet1',
    columns: ['ID', 'X', 'Y', 'Z'],
    numericColumns: ['X', 'Y', 'Z'],
    loadedAt: '12:00:00',
    rows: [
      { ID: 'S1', X: 10, Y: 20, Z: 100 },
      { ID: 'S2', X: 11, Y: 22, Z: 99 },
      { ID: 'S3', X: 12, Y: 24, Z: 98 },
      { ID: 'S4', X: 13, Y: 26, Z: 97 },
      { ID: 'S5', X: 14, Y: 28, Z: 96 },
      { ID: 'S6', X: null, Y: 30, Z: 95 },
      { ID: 'S7', X: 100, Y: 200, Z: 10 }, // Clear IQR outlier
    ],
  };
}

describe('Phase 5 — Data Explorer Statistical & Cleaning Engine', () => {
  it('computes exact R-7 quantiles and IQR/Z-score outlier detection', () => {
    expect(quantileSorted([10, 20, 30, 40, 50], 0.25)).toBeCloseTo(20, 6);
    expect(quantileSorted([10, 20, 30, 40, 50], 0.5)).toBeCloseTo(30, 6);
    expect(quantileSorted([10, 20, 30, 40, 50], 0.75)).toBeCloseTo(40, 6);

    const table = makeFixtureTable();
    const profX = computeColumnProfile(table.rows, 'X');
    expect(profX.count).toBe(6);
    expect(profX.missingCount).toBe(1);
    expect(profX.iqrOutlierIndices).toEqual([6]); // row index 6 has X=100
    expect(profX.iqrOutlierValues).toEqual([100]);

    const dsProf = computeDatasetProfile(table);
    expect(dsProf.totalRows).toBe(7);
    expect(dsProf.totalMissingCells).toBe(1);
    expect(dsProf.totalIqrOutliers).toBeGreaterThanOrEqual(3);
  });

  it('imputes missing cells, drops outliers, edits cells, and preserves immutable original clone', () => {
    const original = makeFixtureTable();
    const snapshot = cloneDataTable(original);

    // Median of [10, 11, 12, 13, 14, 100] = (12 + 13) / 2 = 12.5
    const imp = imputeMissingColumn(original, 'X', 'median');
    expect(imp.affectedCount).toBe(1);
    expect(imp.table.rows[5].X).toBeCloseTo(12.5, 4);
    expect(original.rows[5].X).toBeNull(); // Original untouched

    const noOut = removeOutlierRows(imp.table, 'X', 'iqr');
    expect(noOut.affectedCount).toBe(1);
    expect(noOut.table.rows.length).toBe(6);

    const dropped = dropMissingRows(original);
    expect(dropped.affectedCount).toBe(1);
    expect(dropped.table.rows.length).toBe(6);

    const edited = updateCellValue(original, 0, 'X', '10.5');
    expect(edited.affectedCount).toBe(1);
    expect(edited.table.rows[0].X).toBe(10.5);

    // Snapshot remains identical to original
    expect(snapshot.rows[0].X).toBe(10);
    expect(snapshot.rows[5].X).toBeNull();

    const csv = exportTableToCsv(edited.table);
    expect(csv.split('\n')[0]).toBe('ID,X,Y,Z');
    expect(csv.split('\n')[1]).toBe('S1,10.5,20,100');
  });

  it('computes exact Pearson correlation matrix (+1 and -1 linear relationships)', () => {
    const table: DataTable = {
      name: 'corr.csv',
      source: 'sample',
      sheetNames: ['Sheet1'],
      activeSheet: 'Sheet1',
      columns: ['A', 'B', 'C'],
      numericColumns: ['A', 'B', 'C'],
      loadedAt: '12:00:00',
      rows: [
        { A: 1, B: 2, C: 10 },
        { A: 2, B: 4, C: 8 },
        { A: 3, B: 6, C: 6 },
        { A: 4, B: 8, C: 4 },
        { A: 5, B: 10, C: 2 },
      ],
    };

    const res = computeCorrelationMatrix(table);
    expect(res.matrix[0][0]).toBeCloseTo(1.0, 6);
    expect(res.matrix[0][1]).toBeCloseTo(1.0, 6);
    expect(res.matrix[0][2]).toBeCloseTo(-1.0, 6);
    expect(res.matrix[1][2]).toBeCloseTo(-1.0, 6);
    expect(res.strongPairs.length).toBe(3);
  });
});

describe('Phase 5 — Interactive VSM Lean Calculation Engine', () => {
  it('calculates exact Takt Time, WIP Wait Days, Lead Time, VA Time, PCE %, RTY %, and Bottlenecks', () => {
    const cfg: VSMConfig = {
      name: 'Known-Value VSM',
      supplierName: 'Supplier',
      customerName: 'Customer',
      dailyDemand: 500,
      availableSecPerDay: 25000, // Takt = 25000 / 500 = 50s
      finishedWip: 250, // 0.5 days = 12500s
      processes: [
        {
          id: 'p1',
          name: 'Op 1',
          cycleTimeSec: 40,
          changeoverMin: 10,
          uptimePct: 80, // eff CT = 50s
          fpyPct: 90,
          operators: 1,
          wipBefore: 500, // 1.0 day = 25000s
          flowMode: 'push',
        },
        {
          id: 'p2',
          name: 'Op 2',
          cycleTimeSec: 60, // > Takt 50s -> Bottleneck!
          changeoverMin: 15,
          uptimePct: 100,
          fpyPct: 90,
          operators: 2,
          wipBefore: 250, // 0.5 day = 12500s
          flowMode: 'pull',
        },
      ],
    };

    const res = analyzeVSM(cfg);
    expect(res.taktTimeSec).toBeCloseTo(50, 6);
    expect(res.totalVaSec).toBeCloseTo(100, 6);
    // Total NVA = 25000 + 12500 + 12500 = 50000s (2.0 days)
    expect(res.totalNvaSec).toBeCloseTo(50000, 6);
    expect(res.totalNvaDays).toBeCloseTo(2.0, 6);
    // Total Lead Time = 50100s
    expect(res.totalLeadTimeSec).toBeCloseTo(50100, 6);
    expect(res.pcePct).toBeCloseTo((100 / 50100) * 100, 6);
    expect(res.totalOperators).toBe(3);
    expect(res.rolledThroughputYieldPct).toBeCloseTo(81.0, 6);
    expect(res.bottleneckIds).toEqual(['p2']);
    expect(res.processMetrics[0].effectiveCycleTimeSec).toBeCloseTo(50, 6);
  });

  it('executes expanded Phase 1–5 API Contract Sandbox endpoints cleanly', () => {
    expect(SANDBOX_ENDPOINTS.length).toBe(12);

    const vsmPayload = JSON.stringify(createMachiningVSMTemplate('en'));
    const vsmRes = executeSandboxContract('vsm', vsmPayload);
    expect(vsmRes.httpStatus).toBe(200);
    expect(vsmRes.envelope.schema_version).toBe('1.0');
    expect(vsmRes.envelope.status).toBe('ok');

    const aqlRes = executeSandboxContract(
      'aql',
      JSON.stringify({ lot_size: 1200, inspection_level: 'II', aql: 1.0, severity: 'normal' }),
    );
    expect(aqlRes.httpStatus).toBe(200);
    expect((aqlRes.envelope.data as any).code_letter).toBe('J');
  });
});
