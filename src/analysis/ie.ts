import { OEE_FAIR, OEE_GOOD, OEE_WORLD_CLASS } from './constants';

/* ==================== OEE Engine (from analysis/ie/oee.py) ==================== */

export interface ResourceRow {
  id: string;
  name: string;
  group: string;
  shift: string;
  availableTime: number; // hours
  downtime: number; // hours
  idealCycleTime: number; // seconds / piece
  totalQty: number;
  goodQty: number;
}

export interface OEEMetrics {
  label: string;
  rows: number;
  availableH: number;
  downtimeH: number;
  operatingH: number;
  availability: number;
  performance: number | null;
  quality: number | null;
  oee: number;
  gradeZh: string;
  gradeEn: string;
  losses: {
    downtimeH: number;
    speedLossH: number;
    qualityLossH: number;
    valueTimeH: number;
  };
  notes: string[];
}

export interface OEEResult {
  overall: OEEMetrics | null;
  buckets: OEEMetrics[];
  warnings: string[];
  error: string | null;
}

function round(v: number, digits: number): number {
  const p = 10 ** digits;
  return Math.round(v * p) / p;
}

function gradeOEE(oee: number): { zh: string; en: string } {
  if (oee >= OEE_WORLD_CLASS) return { zh: '世界级', en: 'World Class' };
  if (oee >= OEE_GOOD) return { zh: '良好', en: 'Good' };
  if (oee >= OEE_FAIR) return { zh: '一般', en: 'Fair' };
  return { zh: '落后', en: 'Needs Improvement' };
}

function computeOeeMetrics(label: string, rows: ResourceRow[]): OEEMetrics {
  const sumAvail = rows.reduce((s, r) => s + r.availableTime, 0);
  const sumDown = rows.reduce((s, r) => s + Math.max(r.downtime, 0), 0);
  const sumOp = Math.max(sumAvail - sumDown, 0);
  const notes: string[] = [];

  if (sumAvail <= 0) {
    return {
      label,
      rows: rows.length,
      availableH: 0,
      downtimeH: round(sumDown, 2),
      operatingH: 0,
      availability: 0,
      performance: null,
      quality: null,
      oee: 0,
      gradeZh: '无效',
      gradeEn: 'Invalid',
      losses: { downtimeH: 0, speedLossH: 0, qualityLossH: 0, valueTimeH: 0 },
      notes: [`'${label}' 分组可用时间为 0`],
    };
  }

  const a = sumOp / sumAvail;

  const perfRows = rows.filter((r) => r.idealCycleTime > 0 && r.totalQty > 0);
  let p: number | null = null;
  let perfTimeH = 0;
  if (perfRows.length > 0) {
    const perfSec = perfRows.reduce((s, r) => s + r.idealCycleTime * r.totalQty, 0);
    const opRows = perfRows.reduce((s, r) => s + Math.max(r.availableTime - Math.max(r.downtime, 0), 0), 0);
    perfTimeH = perfSec / 3600;
    p = opRows > 0 ? perfTimeH / opRows : null;
    if (p !== null && p > 1.0) {
      notes.push(`性能 ${(p * 100).toFixed(1)}% > 100%：理想节拍可能偏保守`);
    }
  } else {
    notes.push('缺少理想节拍/产量，性能按 100% 计');
  }

  const qRows = rows.filter((r) => r.totalQty > 0);
  let q: number | null = null;
  if (qRows.length > 0 && qRows.every((r) => r.goodQty >= 0)) {
    const total = qRows.reduce((s, r) => s + r.totalQty, 0);
    const good = qRows.reduce((s, r) => s + Math.min(r.goodQty, r.totalQty), 0);
    q = total > 0 ? good / total : null;
  } else {
    notes.push('缺少产量/良品数，良品率按 100% 计');
  }

  const pEff = p ?? 1.0;
  const qEff = q ?? 1.0;
  const oee = a * pEff * qEff;

  const speedLossH = perfRows.length > 0 ? Math.max(sumOp - perfTimeH, 0) : 0;
  let qualityLossH = 0;
  if (perfRows.length > 0 && q !== null) {
    const scrapSec = perfRows.reduce(
      (s, r) => s + r.idealCycleTime * Math.max(r.totalQty - r.goodQty, 0),
      0,
    );
    qualityLossH = scrapSec / 3600;
  }
  const valueTimeH = perfRows.length > 0 ? Math.max(perfTimeH - qualityLossH, 0) : 0;
  const g = gradeOEE(oee);

  return {
    label,
    rows: rows.length,
    availableH: round(sumAvail, 2),
    downtimeH: round(sumDown, 2),
    operatingH: round(sumOp, 2),
    availability: round(a, 4),
    performance: p !== null ? round(p, 4) : null,
    quality: q !== null ? round(q, 4) : null,
    oee: round(oee, 4),
    gradeZh: g.zh,
    gradeEn: g.en,
    losses: {
      downtimeH: round(sumDown, 2),
      speedLossH: round(speedLossH, 2),
      qualityLossH: round(qualityLossH, 2),
      valueTimeH: round(valueTimeH, 2),
    },
    notes,
  };
}

export function analyzeOEE(
  resources: ResourceRow[],
  groupBy: 'all' | 'group' | 'shift' = 'all',
): OEEResult {
  const warnings: string[] = [];
  const valid = resources.filter((r) => r.availableTime > 0);
  const skipped = resources.length - valid.length;
  if (skipped > 0) {
    warnings.push(`${skipped} 条记录可用时间缺失或为 0，已忽略`);
  }
  if (valid.length === 0) {
    return {
      overall: null,
      buckets: [],
      warnings,
      error: '无有效记录（需要可用时间 > 0 的资源数据）',
    };
  }

  const bucketMap = new Map<string, ResourceRow[]>();
  for (const r of valid) {
    const key =
      groupBy === 'group'
        ? r.group || '(未分组)'
        : groupBy === 'shift'
          ? r.shift || '(未分班)'
          : '全部';
    const arr = bucketMap.get(key) ?? [];
    arr.push(r);
    bucketMap.set(key, arr);
  }

  const buckets = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, rows]) => computeOeeMetrics(label, rows));

  return {
    overall: computeOeeMetrics('全部', valid),
    buckets,
    warnings,
    error: null,
  };
}

/* ==================== Line Balance Engine (from analysis/ie/line_balance.py) ==================== */

export interface ProcessStep {
  processId: string;
  processName: string;
  cycleTime: number; // seconds
  predecessors: string[];
}

export interface BalancedStation {
  stationId: number;
  processIds: string[];
  processNames: string[];
  cts: number[];
  totalTime: number;
  idle: number;
  utilization: number;
  overTakt: boolean;
}

export interface LineBalanceResult {
  takt: number;
  current: {
    stationCount: number;
    totalCt: number;
    maxCt: number;
    minCt: number;
    balanceRate: number;
    balanceLoss: number;
    bottleneckId: string;
    bottleneckName: string;
  };
  stations: BalancedStation[];
  balanced: {
    stationCount: number;
    maxStationTime: number;
    balanceRate: number;
    balanceLoss: number;
    rateImprovement: number;
    stationsReduced: number;
    overTaktStations: number;
  };
  warnings: string[];
  error: string | null;
}

function balanceLPT(processes: ProcessStep[], takt: number): BalancedStation[] {
  const byId = new Map(processes.map((p) => [p.processId, p]));
  const remaining = new Set(byId.keys());
  const assigned = new Set<string>();
  const stations: BalancedStation[] = [];

  const maxIterations = processes.length * 2;
  let iteration = 0;

  const ready = (candIds: Set<string>): ProcessStep[] => {
    const res: ProcessStep[] = [];
    for (const pid of candIds) {
      const proc = byId.get(pid)!;
      const preds = proc.predecessors.filter((x) => byId.has(x));
      if (preds.every((x) => assigned.has(x))) {
        res.push(proc);
      }
    }
    res.sort((a, b) => b.cycleTime - a.cycleTime);
    return res;
  };

  while (remaining.size > 0) {
    iteration++;
    if (iteration > maxIterations) {
      for (const pid of Array.from(remaining).sort()) {
        const p = byId.get(pid)!;
        stations.push({
          stationId: stations.length + 1,
          processIds: [p.processId],
          processNames: [p.processName],
          cts: [round(p.cycleTime, 3)],
          totalTime: round(p.cycleTime, 3),
          idle: round(Math.max(takt - p.cycleTime, 0), 3),
          utilization: takt > 0 ? round(Math.min(p.cycleTime / takt, 1), 4) : 0,
          overTakt: p.cycleTime > takt + 1e-9,
        });
      }
      break;
    }

    let stationTime = 0;
    const members: ProcessStep[] = [];

    while (true) {
      const cands = ready(remaining).filter((p) => stationTime + p.cycleTime <= takt + 1e-9);
      if (cands.length === 0) break;
      const pick = cands[0];
      members.push(pick);
      stationTime += pick.cycleTime;
      remaining.delete(pick.processId);
      assigned.add(pick.processId);
    }

    if (members.length === 0) {
      const rdy = ready(remaining);
      const fallbackId = Array.from(remaining).sort()[0];
      const pick = rdy[0] ?? byId.get(fallbackId)!;
      members.push(pick);
      stationTime = pick.cycleTime;
      remaining.delete(pick.processId);
      assigned.add(pick.processId);
    }

    stations.push({
      stationId: stations.length + 1,
      processIds: members.map((p) => p.processId),
      processNames: members.map((p) => p.processName),
      cts: members.map((p) => round(p.cycleTime, 3)),
      totalTime: round(stationTime, 3),
      idle: round(Math.max(takt - stationTime, 0), 3),
      utilization: takt > 0 ? round(Math.min(stationTime / takt, 1), 4) : 0,
      overTakt: stationTime > takt + 1e-9,
    });
  }

  return stations;
}

export function analyzeLineBalance(
  processes: ProcessStep[],
  taktInput: number | null = null,
): LineBalanceResult {
  const warnings: string[] = [];
  const valid = processes.filter((p) => p.cycleTime > 0);
  const skipped = processes.length - valid.length;
  if (skipped > 0) {
    warnings.push(`${skipped} 个工序 CT 缺失或为 0，已忽略`);
  }
  if (valid.length < 2) {
    return {
      takt: 0,
      current: {
        stationCount: 0,
        totalCt: 0,
        maxCt: 0,
        minCt: 0,
        balanceRate: 0,
        balanceLoss: 0,
        bottleneckId: '',
        bottleneckName: '',
      },
      stations: [],
      balanced: {
        stationCount: 0,
        maxStationTime: 0,
        balanceRate: 0,
        balanceLoss: 0,
        rateImprovement: 0,
        stationsReduced: 0,
        overTaktStations: 0,
      },
      warnings,
      error: '有效工序不足（至少需要 2 个 CT > 0 的工序）',
    };
  }

  const totalCt = valid.reduce((s, p) => s + p.cycleTime, 0);
  const bottleneck = valid.reduce((best, p) => (p.cycleTime > best.cycleTime ? p : best), valid[0]);
  const n = valid.length;
  const currentRate = totalCt / (n * bottleneck.cycleTime);

  const takt = taktInput && taktInput > 0 ? taktInput : bottleneck.cycleTime;
  const stations = balanceLPT(valid, takt);

  const stationCount = stations.length;
  const maxStationTime = Math.max(...stations.map((s) => s.totalTime));
  const newRate = totalCt / (stationCount * maxStationTime);

  return {
    takt: round(takt, 3),
    current: {
      stationCount: n,
      totalCt: round(totalCt, 3),
      maxCt: round(bottleneck.cycleTime, 3),
      minCt: round(Math.min(...valid.map((p) => p.cycleTime)), 3),
      balanceRate: round(currentRate, 4),
      balanceLoss: round(1 - currentRate, 4),
      bottleneckId: bottleneck.processId,
      bottleneckName: bottleneck.processName,
    },
    stations,
    balanced: {
      stationCount,
      maxStationTime: round(maxStationTime, 3),
      balanceRate: round(newRate, 4),
      balanceLoss: round(1 - newRate, 4),
      rateImprovement: round(newRate - currentRate, 4),
      stationsReduced: n - stationCount,
      overTaktStations: stations.filter((s) => s.overTakt).length,
    },
    warnings,
    error: null,
  };
}
