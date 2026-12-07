import { RPN_CRITICAL, RPN_HIGH, RPN_MEDIUM } from './constants';

export type RiskLevel = 'high' | 'medium' | 'low';

export interface FMEAItem {
  id: string;
  function: string;
  failureMode: string;
  effect: string;
  severity: number;
  cause: string;
  occurrence: number;
  control: string;
  detection: number;
  recommendedAction: string;
  responsible: string;
  actionStatus: string;
}

export interface ControlPlanRow {
  opNo: string;
  processName: string;
  characteristic: string;
  specLimit: string;
  evaluationMethod: string;
  sampleSize: string;
  frequency: string;
  controlMethod: string;
  reactionPlan: string;
  sourceRpn: number;
}

export function calcRpn(item: Pick<FMEAItem, 'severity' | 'occurrence' | 'detection'>): number {
  return item.severity * item.occurrence * item.detection;
}

export function getRiskLevel(rpn: number): RiskLevel {
  if (rpn >= RPN_HIGH) return 'high';
  if (rpn >= RPN_MEDIUM) return 'medium';
  return 'low';
}

export function createDefaultFmea(mode: 'pfmea' | 'dfmea' = 'pfmea'): FMEAItem[] {
  if (mode === 'dfmea') {
    return [
      {
        id: 'df-1',
        function: '轴承',
        failureMode: '疲劳断裂',
        effect: '设备停机',
        severity: 8,
        cause: '材料缺陷',
        occurrence: 4,
        control: '抽检',
        detection: 5,
        recommendedAction: '增加超声探伤',
        responsible: '张三',
        actionStatus: '未开始',
      },
      {
        id: 'df-2',
        function: '密封圈',
        failureMode: '老化泄漏',
        effect: '污染产品',
        severity: 6,
        cause: '高温环境',
        occurrence: 5,
        control: '定期更换',
        detection: 3,
        recommendedAction: '改用氟橡胶材质',
        responsible: '李四',
        actionStatus: '进行中',
      },
    ];
  }
  return [
    {
      id: 'pf-1',
      function: '焊接工序',
      failureMode: '虚焊',
      effect: '电路断路',
      severity: 7,
      cause: '温度不足',
      occurrence: 5,
      control: '目视检查',
      detection: 6,
      recommendedAction: '增加温度监控',
      responsible: '王五',
      actionStatus: '未开始',
    },
    {
      id: 'pf-2',
      function: '装配工序',
      failureMode: '错位',
      effect: '产品尺寸超差',
      severity: 5,
      cause: '夹具松动',
      occurrence: 3,
      control: '首件检验',
      detection: 4,
      recommendedAction: '增加防错装置',
      responsible: '赵六',
      actionStatus: '已完成',
    },
    {
      id: 'pf-3',
      function: '测试工序',
      failureMode: '漏检',
      effect: '不良品流出',
      severity: 9,
      cause: '测试时间不足',
      occurrence: 6,
      control: '抽检',
      detection: 7,
      recommendedAction: '全检+自动化测试',
      responsible: '钱七',
      actionStatus: '未开始',
    },
  ];
}

export function getFmeaStats(items: FMEAItem[]) {
  if (items.length === 0) {
    return { total: 0, high: 0, medium: 0, low: 0, maxRpn: 0, top3: [] as string[] };
  }
  let high = 0;
  let medium = 0;
  let low = 0;
  let maxRpn = 0;
  for (const item of items) {
    const rpn = calcRpn(item);
    if (rpn > maxRpn) maxRpn = rpn;
    const lvl = getRiskLevel(rpn);
    if (lvl === 'high') high++;
    else if (lvl === 'medium') medium++;
    else low++;
  }
  const top3 = [...items]
    .sort((a, b) => calcRpn(b) - calcRpn(a))
    .slice(0, 3)
    .map((i) => i.failureMode);
  return { total: items.length, high, medium, low, maxRpn, top3 };
}

/**
 * Ported directly from core/fmea_engine.py::generate_cp_rows
 */
export function generateControlPlanRows(
  items: FMEAItem[],
  rpnThreshold: number = RPN_HIGH,
): ControlPlanRow[] {
  const rows: ControlPlanRow[] = [];
  for (const item of items) {
    const rpn = calcRpn(item);
    if (rpn < rpnThreshold) continue;

    let frequency = '每批';
    let sampleSize = '10';
    if (item.severity >= 8) {
      frequency = '每件';
      sampleSize = '100%';
    } else if (item.severity >= 5) {
      frequency = '每小时';
      sampleSize = '5';
    }

    const characteristic = item.cause ? `${item.failureMode} (${item.cause})` : item.failureMode;
    const controlMethod = item.recommendedAction
      ? `${item.control} → ${item.recommendedAction}`
      : item.control;

    const reactionPlan =
      rpn >= RPN_CRITICAL
        ? '停线+通知质量/工程'
        : rpn >= RPN_HIGH
          ? '隔离+通知责任人'
          : '记录+跟踪';

    const opNum = rows.length * 10 + 10;
    rows.push({
      opNo: `OP${String(opNum).padStart(2, '0')}`,
      processName: item.function,
      characteristic,
      specLimit: '按图纸/工艺卡',
      evaluationMethod: item.control || '量具/巡检',
      sampleSize,
      frequency,
      controlMethod,
      reactionPlan,
      sourceRpn: rpn,
    });
  }
  return rows;
}
