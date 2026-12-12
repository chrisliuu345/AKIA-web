export type MaterialFlowMode = 'push' | 'pull';

export interface VSMProcessNode {
  id: string;
  name: string;
  cycleTimeSec: number;
  changeoverMin: number;
  uptimePct: number;
  fpyPct: number;
  operators: number;
  wipBefore: number;
  flowMode: MaterialFlowMode;
}

export interface VSMConfig {
  name: string;
  supplierName: string;
  customerName: string;
  dailyDemand: number;
  availableSecPerDay: number;
  finishedWip: number;
  processes: VSMProcessNode[];
}

export interface VSMProcessAnalysis {
  id: string;
  name: string;
  cycleTimeSec: number;
  effectiveCycleTimeSec: number;
  wipBefore: number;
  wipWaitDays: number;
  wipWaitSec: number;
  isBottleneck: boolean;
  isEffectiveBottleneck: boolean;
}

export interface VSMAnalysisResult {
  taktTimeSec: number;
  totalVaSec: number;
  totalNvaSec: number;
  totalNvaDays: number;
  totalLeadTimeSec: number;
  totalLeadTimeDays: number;
  pcePct: number;
  totalOperators: number;
  rolledThroughputYieldPct: number;
  finishedWaitDays: number;
  finishedWaitSec: number;
  bottleneckIds: string[];
  maxCycleTimeSec: number;
  processMetrics: VSMProcessAnalysis[];
}

export function analyzeVSM(config: VSMConfig): VSMAnalysisResult {
  const dailyDemand = Math.max(1, Number(config.dailyDemand) || 1);
  const availableSecPerDay = Math.max(60, Number(config.availableSecPerDay) || 28800);
  const taktTimeSec = availableSecPerDay / dailyDemand;

  let totalVaSec = 0;
  let totalNvaSec = 0;
  let totalOperators = 0;
  let rty = 1.0;
  let maxCycleTimeSec = 0;
  const bottleneckIds: string[] = [];

  const processMetrics: VSMProcessAnalysis[] = config.processes.map((p) => {
    const ct = Math.max(0, Number(p.cycleTimeSec) || 0);
    const uptime = Math.max(1, Math.min(100, Number(p.uptimePct) || 100));
    const fpy = Math.max(0, Math.min(100, Number(p.fpyPct) || 100));
    const wip = Math.max(0, Number(p.wipBefore) || 0);
    const ops = Math.max(0, Number(p.operators) || 0);

    const effectiveCycleTimeSec = ct / (uptime / 100);
    const wipWaitDays = wip / dailyDemand;
    const wipWaitSec = wipWaitDays * availableSecPerDay;

    const isBottleneck = ct > taktTimeSec;
    const isEffectiveBottleneck = effectiveCycleTimeSec > taktTimeSec;
    if (isBottleneck) bottleneckIds.push(p.id);
    if (ct > maxCycleTimeSec) maxCycleTimeSec = ct;

    totalVaSec += ct;
    totalNvaSec += wipWaitSec;
    totalOperators += ops;
    rty *= fpy / 100;

    return {
      id: p.id,
      name: p.name,
      cycleTimeSec: ct,
      effectiveCycleTimeSec,
      wipBefore: wip,
      wipWaitDays,
      wipWaitSec,
      isBottleneck,
      isEffectiveBottleneck,
    };
  });

  const finishedWip = Math.max(0, Number(config.finishedWip) || 0);
  const finishedWaitDays = finishedWip / dailyDemand;
  const finishedWaitSec = finishedWaitDays * availableSecPerDay;
  totalNvaSec += finishedWaitSec;

  const totalLeadTimeSec = totalVaSec + totalNvaSec;
  const totalLeadTimeDays = totalLeadTimeSec / availableSecPerDay;
  const totalNvaDays = totalNvaSec / availableSecPerDay;
  const pcePct = totalLeadTimeSec > 0 ? (totalVaSec / totalLeadTimeSec) * 100 : 0;

  return {
    taktTimeSec,
    totalVaSec,
    totalNvaSec,
    totalNvaDays,
    totalLeadTimeSec,
    totalLeadTimeDays,
    pcePct,
    totalOperators,
    rolledThroughputYieldPct: rty * 100,
    finishedWaitDays,
    finishedWaitSec,
    bottleneckIds,
    maxCycleTimeSec,
    processMetrics,
  };
}

export function createMachiningVSMTemplate(lang: 'zh' | 'en' = 'zh'): VSMConfig {
  return {
    name: lang === 'zh' ? '精密轴套机加工当前态价值流 (Current State)' : 'Precision Bushing Machining VSM (Current State)',
    supplierName: lang === 'zh' ? '合金棒材供应商' : 'Alloy Bar Supplier',
    customerName: lang === 'zh' ? '主机厂总装客户' : 'OEM Assembly Plant',
    dailyDemand: 600,
    availableSecPerDay: 27000, // 7.5h = 450min (Takt = 45s)
    finishedWip: 450,
    processes: [
      {
        id: 'vsm-1',
        name: lang === 'zh' ? 'CNC 粗车' : 'CNC Rough Turn',
        cycleTimeSec: 36,
        changeoverMin: 25,
        uptimePct: 92,
        fpyPct: 98.5,
        operators: 1,
        wipBefore: 1200,
        flowMode: 'push',
      },
      {
        id: 'vsm-2',
        name: lang === 'zh' ? '外圆精磨' : 'OD Precision Grind',
        cycleTimeSec: 52,
        changeoverMin: 40,
        uptimePct: 86,
        fpyPct: 96.8,
        operators: 2,
        wipBefore: 900,
        flowMode: 'push',
      },
      {
        id: 'vsm-3',
        name: lang === 'zh' ? '感应热处理' : 'Induction Heat Treat',
        cycleTimeSec: 28,
        changeoverMin: 15,
        uptimePct: 95,
        fpyPct: 99.2,
        operators: 1,
        wipBefore: 650,
        flowMode: 'push',
      },
      {
        id: 'vsm-4',
        name: lang === 'zh' ? '超声清洗' : 'Ultrasonic Wash',
        cycleTimeSec: 22,
        changeoverMin: 10,
        uptimePct: 97,
        fpyPct: 99.6,
        operators: 1,
        wipBefore: 420,
        flowMode: 'pull',
      },
      {
        id: 'vsm-5',
        name: lang === 'zh' ? '气动终检与包装' : 'Air-Gage & Pack',
        cycleTimeSec: 34,
        changeoverMin: 5,
        uptimePct: 98,
        fpyPct: 99.4,
        operators: 2,
        wipBefore: 300,
        flowMode: 'pull',
      },
    ],
  };
}

export function createElectronicsSMTVSMTemplate(lang: 'zh' | 'en' = 'zh'): VSMConfig {
  return {
    name: lang === 'zh' ? 'PCBA SMT 精益未来态价值流 (Future State)' : 'PCBA SMT Lean Future State VSM',
    supplierName: lang === 'zh' ? 'PCB/元器件仓' : 'PCB & Reels Store',
    customerName: lang === 'zh' ? '整机测试线' : 'Final System Test',
    dailyDemand: 1200,
    availableSecPerDay: 28800, // 8h (Takt = 24s)
    finishedWip: 180,
    processes: [
      {
        id: 'smt-1',
        name: lang === 'zh' ? '锡膏印刷 SPI' : 'Solder Print + SPI',
        cycleTimeSec: 18,
        changeoverMin: 8,
        uptimePct: 96,
        fpyPct: 99.3,
        operators: 1,
        wipBefore: 360,
        flowMode: 'pull',
      },
      {
        id: 'smt-2',
        name: lang === 'zh' ? '高速贴片机' : 'High-Speed Mounter',
        cycleTimeSec: 21,
        changeoverMin: 12,
        uptimePct: 94,
        fpyPct: 99.1,
        operators: 1,
        wipBefore: 120,
        flowMode: 'pull',
      },
      {
        id: 'smt-3',
        name: lang === 'zh' ? '回流焊 + AOI' : 'Reflow + AOI',
        cycleTimeSec: 19,
        changeoverMin: 10,
        uptimePct: 97,
        fpyPct: 98.8,
        operators: 1,
        wipBefore: 90,
        flowMode: 'pull',
      },
      {
        id: 'smt-4',
        name: lang === 'zh' ? 'FCT 功测包装' : 'FCT & Pack',
        cycleTimeSec: 26,
        changeoverMin: 6,
        uptimePct: 95,
        fpyPct: 99.5,
        operators: 2,
        wipBefore: 150,
        flowMode: 'push',
      },
    ],
  };
}
