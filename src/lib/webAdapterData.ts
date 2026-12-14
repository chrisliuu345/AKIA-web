import {
  analyzeRegression,
  analyzeWeibull,
  type RegressionDegree,
} from '../analysis/advancedStats';
import { analyzeNormalCapability } from '../analysis/capability';
import { calcRpn, generateControlPlanRows, type FMEAItem } from '../analysis/fmea';
import { analyzeLineBalance, analyzeOEE, type ProcessStep, type ResourceRow } from '../analysis/ie';
import {
  analyzeAQLPlan,
  analyzePareto,
  analyzeSMED,
  analyzeTimeStudy,
  createSampleParetoItems,
  createSampleSMEDSteps,
  createSampleTimeStudyElements,
  type AQLInspectionLevel,
  type AQLSeverity,
  type AQLValue,
} from '../analysis/qualityEngineering';
import { analyzeSPC, type SPCChartType } from '../analysis/spc';
import { analyzeVSM, createMachiningVSMTemplate, type VSMConfig } from '../analysis/vsmEngine';
import { extractNumericSeries, type DataTable } from './dataLoader';

export type MigrationStage = 'v4.8_core' | 'v4.9_next' | 'desktop_only';
export type DifficultyLevel = 'low' | 'medium' | 'high';

export interface ModuleMigrationItem {
  id: string;
  nameZh: string;
  nameEn: string;
  categoryZh: string;
  categoryEn: string;
  stage: MigrationStage;
  includedInV48: boolean;
  migratable: boolean;
  difficulty: DifficultyLevel;
  backendDays: number;
  frontendDays: number;
  qaDays: number;
  pythonSource: string;
  notesZh: string;
  notesEn: string;
}

export interface EstimatorOptions {
  engineers: number;
  daysPerWeek: number;
  includeLiveDashboard: boolean;
  includeLanReadonlyShare: boolean;
  includeSingleLauncher: boolean;
}

export const DEFAULT_ESTIMATOR_OPTIONS: EstimatorOptions = {
  engineers: 1,
  daysPerWeek: 5,
  includeLiveDashboard: true,
  includeLanReadonlyShare: false,
  includeSingleLauncher: true,
};

export const INITIAL_MIGRATION_MODULES: ModuleMigrationItem[] = [
  {
    id: 'data_explorer',
    nameZh: 'Data Explorer 数据清洗与探索交互台（Web 原生）',
    nameEn: 'Data Explorer Interactive Cleaning & EDA (Web Native)',
    categoryZh: '数据与探索',
    categoryEn: 'Data & EDA',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 0.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'AKIA-web Phase 5 · dataExplorer.ts',
    notesZh: '已完成：在线编辑清洗、IQR/Z-score 离群剔除、箱线图、Pearson 热力图、全站实时同步与一键还原',
    notesEn: 'Delivered: Inline cleaning, IQR/Z-score outliers, boxplots, Pearson heatmap, live global sync & restore',
  },
  {
    id: 'spc',
    nameZh: 'SPC 控制图 (I-MR / XBar-R / XBar-S)',
    nameEn: 'SPC Control Charts (I-MR / XBar-R / XBar-S)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/spc/imr.py · xbar_r.py · _rules.py',
    notesZh: '已完成：Nelson 八大判异规则 + 异常一键带入 8D 闭环',
    notesEn: 'Delivered: All 8 Nelson rules + one-click anomaly handoff into 8D loop',
  },
  {
    id: 'capability',
    nameZh: '过程能力分析 (Cp / Cpk / Pp / Ppk / Cpm)',
    nameEn: 'Process Capability (Cp / Cpk / Pp / Ppk / Cpm)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/capability/normal_cap.py · auto_cap.py',
    notesZh: '已完成：防重叠标注直方图、Jarque-Bera 正态性检验与 Cpk 失格一键带入 8D',
    notesEn: 'Delivered: Collision-free histogram, Jarque-Bera test & one-click Cpk escalation to 8D',
  },
  {
    id: 'aql',
    nameZh: 'AQL 计数抽样检验 (ISO 2859-1 / GB/T 2828.1)',
    nameEn: 'AQL Acceptance Sampling (ISO 2859-1)',
    categoryZh: '质量分析',
    categoryEn: 'Quality',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 1.5,
    qaDays: 0.5,
    pythonSource: 'analysis/sampling/aql.py · Phase 4',
    notesZh: '已完成：字码查表、正常/加严/放宽箭头重定向与精确二项 OC 曲线',
    notesEn: 'Delivered: Code-letter lookup, arrow redirection & exact Binomial OC curve',
  },
  {
    id: 'oee',
    nameZh: 'OEE 设备综合效率与时间损失分解',
    nameEn: 'OEE & Time Loss Breakdown',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/ie/oee.py',
    notesZh: '已完成：加权聚合 A×P×Q，支持按车间/班次分组与在线台账编辑',
    notesEn: 'Delivered: Weighted A×P×Q with group/shift bucketing & editable ledger',
  },
  {
    id: 'line_balance',
    nameZh: '生产线平衡 (LPT + 前置约束)',
    nameEn: 'Line Balancing (LPT + Precedence)',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/ie/line_balance.py',
    notesZh: '已完成：改善前后山积图对比与节拍线自动排工位',
    notesEn: 'Delivered: Before/after Yamazumi charts & automated LPT station assignment',
  },
  {
    id: 'vsm',
    nameZh: 'VSM 价值流图交互画布与精益指标（Web 原生）',
    nameEn: 'Interactive VSM Value Stream Canvas (Web Native)',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 0.5,
    frontendDays: 3.0,
    qaDays: 0.5,
    pythonSource: 'AKIA-web Phase 5 · vsmEngine.ts',
    notesZh: '已完成：可点击工序卡片、WIP 库存三角、Lead Time/VA 阶梯、PCE %、瓶颈高亮与 PNG 导出',
    notesEn: 'Delivered: Clickable process cards, WIP triangles, Lead Time ladder, PCE %, bottleneck alerts & PNG export',
  },
  {
    id: 'ie_extended',
    nameZh: '工时研究 (Time Study) & SMED 快速换模',
    nameEn: 'Time Study & SMED Changeover Optimizer',
    categoryZh: 'IE 工具',
    categoryEn: 'IE Toolkit',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/ie/time_study.py · smed.py · Phase 4',
    notesZh: '已完成：标准工时 / UPPH / 定员核算与 SMED 内外作业转换仿真',
    notesEn: 'Delivered: Standard Time / UPPH / headcount & SMED internal-to-external simulation',
  },
  {
    id: 'fmea_cp',
    nameZh: 'FMEA 与控制计划联动链 (FMEA → CP)',
    nameEn: 'FMEA & Control Plan Linkage',
    categoryZh: '工程工具',
    categoryEn: 'Engineering',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'core/fmea_engine.py',
    notesZh: '已完成：行内编辑 S/O/D 自动重算 RPN，并一键生成控制计划行',
    notesEn: 'Delivered: Inline S/O/D RPN editing with one-click Control Plan generation',
  },
  {
    id: 'pareto_fishbone',
    nameZh: '帕累托图 · 6M 鱼骨图 · 8D 异常闭环',
    nameEn: 'Pareto, 6M Fishbone & 8D Quality Loop',
    categoryZh: '工程工具',
    categoryEn: 'Engineering',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.0,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/quality/eight_d_engine.py · Phase 4–5',
    notesZh: '已完成：80/20 排列图、6M 鱼骨图 Canvas、D1–D8 闭环，支持接收 SPC/能力/Data Explorer 异常带入',
    notesEn: 'Delivered: 80/20 Pareto, 6M Fishbone canvas, D1–D8 loop receiving live anomaly escalations',
  },
  {
    id: 'msa',
    nameZh: 'MSA 测量系统分析 (Gage R&R / 属性 Kappa)',
    nameEn: 'MSA (Gage R&R ANOVA / Attribute Kappa)',
    categoryZh: '高级统计',
    categoryEn: 'Advanced Suite',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/msa/gage_rr.py · attribute_agree.py · Phase 3',
    notesZh: '已完成：交叉双因素 ANOVA Gage R&R (%StudyVar / ndc) 与属性一致 Cohen κ',
    notesEn: 'Delivered: Crossed 2-Way ANOVA Gage R&R (%SV / ndc) & Attribute Cohen Kappa',
  },
  {
    id: 'hypothesis',
    nameZh: '假设检验 (单/双样本 t 检验 / 单因素 ANOVA)',
    nameEn: 'Hypothesis Testing (t-tests / One-Way ANOVA)',
    categoryZh: '高级统计',
    categoryEn: 'Advanced Suite',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 1.5,
    qaDays: 0.5,
    pythonSource: 'analysis/hypothesis/t_tests.py · anova.py · Phase 3',
    notesZh: '已完成：精确 t/F 分布 p 值计算，支持工作表直接选列检验',
    notesEn: 'Delivered: Exact Student-t / F p-values with direct active-table column selection',
  },
  {
    id: 'regression',
    nameZh: '回归分析与残差诊断 (线性 / 二次 OLS)',
    nameEn: 'Regression & Residual Diagnostics (Linear / Quadratic)',
    categoryZh: '高级统计',
    categoryEn: 'Advanced Suite',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 1.0,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/regression/linear_regression.py · Phase 3',
    notesZh: '已完成：OLS 拟合曲线、R² / 调整 R²、p 值及散点残差诊断图',
    notesEn: 'Delivered: OLS fit curve, R² / Adj-R², p-values & residual diagnostic charts',
  },
  {
    id: 'reliability',
    nameZh: '可靠性分析 (Weibull / MTBF / B10 生存曲线)',
    nameEn: 'Reliability (Weibull / MTBF / B10 Survival)',
    categoryZh: '高级统计',
    categoryEn: 'Advanced Suite',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.5,
    qaDays: 0.5,
    pythonSource: 'analysis/reliability/weibull.py · mtbf.py · Phase 3',
    notesZh: '已完成：2 参数 Weibull 中位秩拟合、MTBF、B10/B50/B90 及生存概率曲线',
    notesEn: 'Delivered: 2-parameter Weibull median-rank fit, MTBF, B10/B50/B90 & survival curve',
  },
  {
    id: 'doe',
    nameZh: 'DOE 实验设计 (2² / 2³ 全因子正交)',
    nameEn: 'DOE Full Factorial (2² / 2³)',
    categoryZh: '高级统计',
    categoryEn: 'Advanced Suite',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'high',
    backendDays: 2.0,
    frontendDays: 3.0,
    qaDays: 0.5,
    pythonSource: 'analysis/doe/factorial.py · Phase 3',
    notesZh: '已完成：正交编码表、效应帕累托排序与最优工艺水平组合推荐',
    notesEn: 'Delivered: Orthogonal design matrix, Pareto effects & optimal factor recommendations',
  },
  {
    id: 'reports',
    nameZh: '合规报告导出 · 深浅主题全站图表 · PWA 静态发布',
    nameEn: 'Reports · Theme-Adaptive Charts · PWA Static Release',
    categoryZh: '报告与体验',
    categoryEn: 'Reports & UX',
    stage: 'v4.8_core',
    includedInV48: true,
    migratable: true,
    difficulty: 'low',
    backendDays: 0.5,
    frontendDays: 1.5,
    qaDays: 0.5,
    pythonSource: 'output/ · Phase 2 & Phase 5 Theme/PWA/Static Release',
    notesZh: '已完成：A4 PDF/HTML/多表 Excel/CSV、深/浅/跟随系统热切换（含全站浅色底统计图表）、PWA 离线安装与分包静态包',
    notesEn: 'Delivered: A4 PDF/HTML/Excel/CSV, Dark/Light/System themes (with light-mode charts), offline PWA & chunked static archives',
  },
  {
    id: 'advanced_non_normal',
    nameZh: '非正态 Box-Cox / Johnson 能力变换与响应面 CCD',
    nameEn: 'Non-Normal Box-Cox / Johnson & RSM CCD',
    categoryZh: '后续拓展',
    categoryEn: 'Future Extension',
    stage: 'v4.9_next',
    includedInV48: false,
    migratable: true,
    difficulty: 'medium',
    backendDays: 1.5,
    frontendDays: 2.0,
    qaDays: 0.5,
    pythonSource: 'analysis/capability/non_normal.py · doe/response_surface.py',
    notesZh: '按需渐进拓展：高阶非线性变换与 3D 响应面等值线分析',
    notesEn: 'Optional future extension: non-normal transforms & 3D response surface contours',
  },
  {
    id: 'connectors',
    nameZh: '本地串口量具与工业协议连接器 (RS232 / OPC UA / Modbus)',
    nameEn: 'Serial Gages & Industrial Connectors (OPC UA / Modbus)',
    categoryZh: '桌面专属',
    categoryEn: 'Desktop Only',
    stage: 'desktop_only',
    includedInV48: false,
    migratable: false,
    difficulty: 'high',
    backendDays: 0,
    frontendDays: 0,
    qaDays: 0,
    pythonSource: 'connectors/plugins/ · core/devices/',
    notesZh: '保留在桌面/本机采集守护进程中，网页端仅通过 WebSocket 订阅数据流',
    notesEn: 'Stays in local daemon/desktop host; browser subscribes over WebSocket',
  },
  {
    id: 'mcp_native',
    nameZh: '本地 MCP stdio 服务与加密系统钥匙串',
    nameEn: 'Local MCP stdio Service & OS Keyring',
    categoryZh: '桌面专属',
    categoryEn: 'Desktop Only',
    stage: 'desktop_only',
    includedInV48: false,
    migratable: false,
    difficulty: 'medium',
    backendDays: 0,
    frontendDays: 0,
    qaDays: 0,
    pythonSource: 'akia_sdk/mcp.py · core/secret_store.py',
    notesZh: '仅面向本机进程通信与操作系统凭据库，无需迁移至浏览器端',
    notesEn: 'OS-local stdio transport & native keyring; remains host-side only',
  },
];

export interface PhaseBreakdown {
  id: string;
  phase: string;
  titleZh: string;
  titleEn: string;
  difficulty: DifficultyLevel;
  days: number;
  detailZh: string;
  detailEn: string;
}

export interface EffortEstimate {
  selectedCount: number;
  phases: PhaseBreakdown[];
  totalDays: number;
  calendarWeeks: number;
  overallDifficulty: DifficultyLevel;
  savingsVsPureJsPct: number;
}

export function computeEffortEstimate(
  modules: ModuleMigrationItem[],
  opts: EstimatorOptions,
): EffortEstimate {
  const selected = modules.filter((m) => m.migratable && m.includedInV48);
  const backendSum = selected.reduce((s, m) => s + m.backendDays, 0);
  const frontendSum = selected.reduce((s, m) => s + m.frontendDays, 0);
  const qaSum = selected.reduce((s, m) => s + m.qaDays, 0);

  const phaseADays = 4.5 + (opts.includeLanReadonlyShare ? 1.5 : 0);
  const phaseBDays = Math.max(1, backendSum) + (opts.includeLiveDashboard ? 1.5 : 0);
  const phaseCDays = Math.max(2, frontendSum) + (opts.includeLiveDashboard ? 1.5 : 0);
  const phaseDDays = 2.0 + qaSum + (opts.includeSingleLauncher ? 1.5 : 0);

  const totalDays = Number((phaseADays + phaseBDays + phaseCDays + phaseDDays).toFixed(1));
  const effCapacity = Math.max(1, opts.engineers) * Math.max(1, opts.daysPerWeek);
  const parallelFactor = opts.engineers > 1 ? 0.85 : 1.0;
  const calendarWeeks = Number((totalDays / (effCapacity * parallelFactor)).toFixed(1));

  const hasHigh = selected.some((m) => m.difficulty === 'high');
  const overallDifficulty: DifficultyLevel =
    hasHigh || selected.length >= 12 ? 'high' : selected.length >= 7 ? 'medium' : 'low';

  const phases: PhaseBreakdown[] = [
    {
      id: 'phase-a',
      phase: 'Phase A',
      titleZh: '契约底座与 FastAPI 桥接骨架',
      titleEn: 'Contract Foundation & FastAPI Bridge',
      difficulty: 'low',
      days: Number(phaseADays.toFixed(1)),
      detailZh: '统一 schema_version 响应封装、文件上传内存会话、局域网 CORS 与静态产物托管',
      detailEn: 'schema_version envelope, upload session store, LAN CORS & static bundle hosting',
    },
    {
      id: 'phase-b',
      phase: 'Phase B',
      titleZh: 'Python 核心引擎 API 适配层',
      titleEn: 'Python Engine REST/WS Endpoints',
      difficulty: hasHigh ? 'medium' : 'low',
      days: Number(phaseBDays.toFixed(1)),
      detailZh: `封装已勾选 ${selected.length} 个模块的 analysis/ & core/ 调用并补齐已知值一致性回归`,
      detailEn: `Wrap ${selected.length} selected modules over analysis/ & core/ with known-value parity tests`,
    },
    {
      id: 'phase-c',
      phase: 'Phase C',
      titleZh: 'React + Vite 网页工作台与画布',
      titleEn: 'React + Vite Workbench & Interactive Canvases',
      difficulty: 'medium',
      days: Number(phaseCDays.toFixed(1)),
      detailZh: '深/浅/跟随系统热切换与全站浅色统计图表、Data Explorer、VSM 价值流画布与 8D 跨模块联动',
      detailEn: 'Dark/Light/System themes & light-mode charts, Data Explorer, VSM canvas & 8D anomaly handoff',
    },
    {
      id: 'phase-d',
      phase: 'Phase D',
      titleZh: 'PWA 离线安装与通用静态分发验收',
      titleEn: 'PWA Offline Packaging & Static Release QA',
      difficulty: 'low',
      days: Number(phaseDDays.toFixed(1)),
      detailZh: 'PWA Service Worker 预缓存、分包体积优化、SHA-256 校验静态 Release 包与已知值回归',
      detailEn: 'PWA Service Worker cache, chunk splitting, SHA-256 static archives & parity test suite',
    },
  ];

  return {
    selectedCount: selected.length,
    phases,
    totalDays,
    calendarWeeks,
    overallDifficulty,
    savingsVsPureJsPct: 62,
  };
}

/* ==================== API Contract Sandbox ==================== */

export type SandboxEndpointId =
  | 'spc'
  | 'capability'
  | 'aql'
  | 'pareto'
  | 'oee'
  | 'line_balance'
  | 'time_study'
  | 'smed'
  | 'vsm'
  | 'fmea_cp'
  | 'regression'
  | 'weibull';

export interface SandboxEndpointDef {
  id: SandboxEndpointId;
  method: 'POST';
  path: string;
  labelZh: string;
  labelEn: string;
  pythonTarget: string;
  fastApiSnippet: string;
}

export const SANDBOX_ENDPOINTS: SandboxEndpointDef[] = [
  {
    id: 'spc',
    method: 'POST',
    path: '/api/v1/spc/analyze',
    labelZh: 'SPC 控制图分析',
    labelEn: 'SPC Control Chart',
    pythonTarget: 'analysis.spc.imr / xbar_r / xbar_s',
    fastApiSnippet: `@router.post("/api/v1/spc/analyze")
def api_spc_analyze(req: SPCAnalyzeRequest):
    series = pd.Series(req.values, dtype=float)
    raw = imr.analyze(series) if req.chart_type == "I-MR" else xbar_r.analyze(series, subgroup_size=req.subgroup_size)
    return {"schema_version": "1.0", "status": "ok", "data": sanitize_nan(raw)}`,
  },
  {
    id: 'capability',
    method: 'POST',
    path: '/api/v1/capability/normal',
    labelZh: '正态过程能力分析',
    labelEn: 'Normal Process Capability',
    pythonTarget: 'analysis.capability.normal_cap.analyze',
    fastApiSnippet: `@router.post("/api/v1/capability/normal")
def api_normal_capability(req: CapabilityRequest):
    raw = normal_cap.analyze(pd.Series(req.values, dtype=float), usl=req.usl, lsl=req.lsl, target=req.target)
    return {"schema_version": "1.0", "status": "ok", "data": sanitize_nan(raw)}`,
  },
  {
    id: 'aql',
    method: 'POST',
    path: '/api/v1/quality/aql',
    labelZh: 'AQL 抽样方案 (ISO 2859-1)',
    labelEn: 'AQL Sampling Plan (ISO 2859-1)',
    pythonTarget: 'analysis.sampling.aql.analyze_plan',
    fastApiSnippet: `@router.post("/api/v1/quality/aql")
def api_aql_plan(req: AQLPlanRequest):
    raw = aql.analyze_plan(req.lot_size, req.inspection_level, req.aql, req.severity)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'pareto',
    method: 'POST',
    path: '/api/v1/quality/pareto',
    labelZh: '帕累托 80/20 关键少数分析',
    labelEn: 'Pareto 80/20 Defect Analysis',
    pythonTarget: 'analysis.quality.pareto.analyze',
    fastApiSnippet: `@router.post("/api/v1/quality/pareto")
def api_pareto(req: ParetoRequest):
    raw = pareto.analyze(req.items)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'oee',
    method: 'POST',
    path: '/api/v1/ie/oee',
    labelZh: 'OEE 设备综合效率',
    labelEn: 'OEE Effectiveness',
    pythonTarget: 'analysis.ie.oee.OEEEngine.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/oee")
def api_oee_analyze(req: OEEAnalyzeRequest):
    raw = OEEEngine().analyze([Resource(**r.model_dump()) for r in req.resources], group_by=req.group_by)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'line_balance',
    method: 'POST',
    path: '/api/v1/ie/line-balance',
    labelZh: 'LPT 生产线平衡',
    labelEn: 'LPT Line Balancing',
    pythonTarget: 'analysis.ie.line_balance.LineBalanceEngine.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/line-balance")
def api_line_balance(req: LineBalanceRequest):
    raw = LineBalanceEngine().analyze([Process(**p.model_dump()) for p in req.processes], takt=req.takt)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'time_study',
    method: 'POST',
    path: '/api/v1/ie/time-study',
    labelZh: '工时研究与标准产能',
    labelEn: 'Time Study & Standard UPPH',
    pythonTarget: 'analysis.ie.time_study.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/time-study")
def api_time_study(req: TimeStudyRequest):
    raw = time_study.analyze(req.elements, req.allowance_pct, req.shift_hours, req.target_daily_output)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'smed',
    method: 'POST',
    path: '/api/v1/ie/smed',
    labelZh: 'SMED 快速换模仿真',
    labelEn: 'SMED Changeover Simulation',
    pythonTarget: 'analysis.ie.smed.analyze',
    fastApiSnippet: `@router.post("/api/v1/ie/smed")
def api_smed(req: SMEDRequest):
    raw = smed.analyze(req.steps, req.changeovers_per_month)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'vsm',
    method: 'POST',
    path: '/api/v1/ie/vsm',
    labelZh: 'VSM 价值流与 PCE 测算',
    labelEn: 'VSM Lead Time & PCE Analysis',
    pythonTarget: 'AKIA-web vsmEngine.analyzeVSM',
    fastApiSnippet: `@router.post("/api/v1/ie/vsm")
def api_vsm(req: VSMRequest):
    raw = vsm.analyze(req.model_dump())
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'fmea_cp',
    method: 'POST',
    path: '/api/v1/fmea/control-plan',
    labelZh: 'FMEA → 控制计划映射',
    labelEn: 'FMEA to Control Plan',
    pythonTarget: 'core.fmea_engine.FMEAEngine.generate_cp_rows',
    fastApiSnippet: `@router.post("/api/v1/fmea/control-plan")
def api_fmea_to_cp(req: FMEAToCPRequest):
    items = [FMEAItem.from_dict(d) for d in req.items]
    return {"schema_version": "1.0", "status": "ok", "data": {"control_plan_rows": FMEAEngine.generate_cp_rows(items, req.rpn_threshold)}}`,
  },
  {
    id: 'regression',
    method: 'POST',
    path: '/api/v1/stats/regression',
    labelZh: '线性 / 二次回归分析',
    labelEn: 'Linear / Quadratic Regression',
    pythonTarget: 'analysis.regression.linear_regression.analyze',
    fastApiSnippet: `@router.post("/api/v1/stats/regression")
def api_regression(req: RegressionRequest):
    raw = linear_regression.analyze(req.xs, req.ys, degree=req.degree)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
  {
    id: 'weibull',
    method: 'POST',
    path: '/api/v1/reliability/weibull',
    labelZh: 'Weibull 可靠性与 MTBF',
    labelEn: 'Weibull Reliability & MTBF',
    pythonTarget: 'analysis.reliability.weibull.analyze',
    fastApiSnippet: `@router.post("/api/v1/reliability/weibull")
def api_weibull(req: WeibullRequest):
    raw = weibull.analyze(req.failure_times)
    return {"schema_version": "1.0", "status": "ok", "data": raw}`,
  },
];

export interface WorkspaceLiveData {
  table: DataTable;
  oeeResources: ResourceRow[];
  lineProcesses: ProcessStep[];
  fmeaItems: FMEAItem[];
}

export function buildDefaultPayload(
  endpointId: SandboxEndpointId,
  live: WorkspaceLiveData,
): Record<string, unknown> {
  const firstCol = live.table.numericColumns[0] ?? live.table.columns[0] ?? '直径_mm';
  const secondCol = live.table.numericColumns[1] ?? firstCol;
  const series = extractNumericSeries(live.table, firstCol).slice(0, 30);
  const series2 = extractNumericSeries(live.table, secondCol).slice(0, 30);

  switch (endpointId) {
    case 'spc':
      return {
        dataset: live.table.name,
        column: firstCol,
        chart_type: 'I-MR',
        subgroup_size: 5,
        values: series,
      };
    case 'capability':
      return {
        dataset: live.table.name,
        column: firstCol,
        usl: 10.4,
        lsl: 9.6,
        target: 10.0,
        subgroup_size: 5,
        values: series,
      };
    case 'aql':
      return {
        lot_size: 1200,
        inspection_level: 'II',
        aql: 1.0,
        severity: 'normal',
      };
    case 'pareto':
      return {
        items: createSampleParetoItems(),
      };
    case 'oee':
      return {
        group_by: 'group',
        resources: live.oeeResources.map((r) => ({
          name: r.name,
          group: r.group,
          shift: r.shift,
          available_time: r.availableTime,
          downtime: r.downtime,
          ideal_cycle_time: r.idealCycleTime,
          total_qty: r.totalQty,
          good_qty: r.goodQty,
        })),
      };
    case 'line_balance':
      return {
        takt: 32,
        processes: live.lineProcesses.map((p) => ({
          process_id: p.processId,
          process_name: p.processName,
          cycle_time: p.cycleTime,
          predecessors: p.predecessors,
        })),
      };
    case 'time_study':
      return {
        allowance_pct: 15,
        shift_hours: 8,
        target_daily_output: 500,
        elements: createSampleTimeStudyElements(),
      };
    case 'smed':
      return {
        changeovers_per_month: 24,
        steps: createSampleSMEDSteps(),
      };
    case 'vsm':
      return createMachiningVSMTemplate('zh') as unknown as Record<string, unknown>;
    case 'fmea_cp':
      return {
        rpn_threshold: 100,
        items: live.fmeaItems.map((it) => ({
          function: it.function,
          failure_mode: it.failureMode,
          effect: it.effect,
          severity: it.severity,
          cause: it.cause,
          occurrence: it.occurrence,
          control: it.control,
          detection: it.detection,
          recommended_action: it.recommendedAction,
          responsible: it.responsible,
          action_status: it.actionStatus,
        })),
      };
    case 'regression':
      return {
        degree: 1,
        x_label: firstCol,
        y_label: secondCol,
        xs: series.slice(0, 15),
        ys:
          secondCol !== firstCol && series2.length >= 15
            ? series2.slice(0, 15)
            : series.slice(0, 15).map((v, idx) => Number((v * 1.8 + 0.05 * idx).toFixed(4))),
      };
    case 'weibull':
      return {
        failure_times: [420, 610, 740, 880, 990, 1120, 1340, 1520, 1790, 2100],
      };
  }
}

export interface ContractExecutionResult {
  httpStatus: number;
  durationMs: number;
  envelope: Record<string, unknown>;
}

export function executeSandboxContract(
  endpointId: SandboxEndpointId,
  rawJson: string,
): ContractExecutionResult {
  const start = performance.now();
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err: any) {
    return {
      httpStatus: 400,
      durationMs: Number((performance.now() - start).toFixed(2)),
      envelope: {
        schema_version: '1.0',
        status: 'error',
        error: {
          code: 'INVALID_JSON',
          message: err?.message ?? 'Request body is not valid JSON',
        },
      },
    };
  }

  try {
    let data: unknown;
    const warnings: string[] = [];

    if (endpointId === 'spc') {
      const vals = Array.isArray(parsed.values) ? parsed.values.map(Number) : [];
      const chartType = (['I-MR', 'XBar-R', 'XBar-S'].includes(parsed.chart_type)
        ? parsed.chart_type
        : 'I-MR') as SPCChartType;
      const subgroupSize = Number(parsed.subgroup_size) || 5;
      const res = analyzeSPC(vals, chartType, subgroupSize);
      data = {
        chart_type: res.chartType,
        num_points: res.numPoints,
        subgroup_size: res.subgroupSize,
        summary: res.summary,
        primary_limits: {
          ucl: res.primaryChart.ucl,
          cl: res.primaryChart.cl,
          lcl: res.primaryChart.lcl,
        },
        violations: res.primaryChart.violations.slice(0, 12),
      };
    } else if (endpointId === 'capability') {
      const vals = Array.isArray(parsed.values) ? parsed.values.map(Number) : [];
      const usl = parsed.usl === null || parsed.usl === undefined ? null : Number(parsed.usl);
      const lsl = parsed.lsl === null || parsed.lsl === undefined ? null : Number(parsed.lsl);
      const target = parsed.target === null || parsed.target === undefined ? null : Number(parsed.target);
      const subgroupSize = Number(parsed.subgroup_size) || 5;
      const res = analyzeNormalCapability(vals, usl, lsl, target, subgroupSize);
      data = {
        sample_size: res.sampleSize,
        mean: res.mean,
        std_overall: res.stdOverall,
        std_within: res.stdWithin,
        capability: {
          cp: res.cp,
          cpk: res.cpk,
          pp: res.pp,
          ppk: res.ppk,
          cpm: res.cpm,
          ppm_total: res.ppmTotal,
          sigma_level: res.sigmaLevel,
          grade: res.grade,
        },
        normality: res.normality,
      };
    } else if (endpointId === 'aql') {
      const res = analyzeAQLPlan(
        Number(parsed.lot_size ?? 1200),
        (parsed.inspection_level ?? 'II') as AQLInspectionLevel,
        Number(parsed.aql ?? 1.0) as AQLValue,
        (parsed.severity ?? 'normal') as AQLSeverity,
      );
      data = {
        code_letter: res.initialCodeLetter,
        effective_code_letter: res.effectiveCodeLetter,
        sample_size: res.sampleSize,
        ac: res.ac,
        re: res.re,
        ltpd_pct: res.ltpdPct,
        aoql_pct: res.aoqlPct,
        pa_at_aql_pct: res.paAtAqlPct,
      };
    } else if (endpointId === 'pareto') {
      data = analyzePareto(Array.isArray(parsed.items) ? parsed.items : []);
    } else if (endpointId === 'oee') {
      const rawRows = Array.isArray(parsed.resources) ? parsed.resources : [];
      const rows: ResourceRow[] = rawRows.map((r: any, idx: number) => ({
        id: `api-${idx}`,
        name: String(r.name ?? `EQ-${idx + 1}`),
        group: String(r.group ?? ''),
        shift: String(r.shift ?? ''),
        availableTime: Number(r.available_time ?? r.availableTime ?? 0),
        downtime: Number(r.downtime ?? 0),
        idealCycleTime: Number(r.ideal_cycle_time ?? r.idealCycleTime ?? 0),
        totalQty: Number(r.total_qty ?? r.totalQty ?? 0),
        goodQty: Number(r.good_qty ?? r.goodQty ?? 0),
      }));
      const groupBy = parsed.group_by === 'shift' || parsed.group_by === 'all' ? parsed.group_by : 'group';
      const res = analyzeOEE(rows, groupBy);
      if (res.error) throw new Error(res.error);
      warnings.push(...res.warnings);
      data = { overall: res.overall, buckets: res.buckets };
    } else if (endpointId === 'line_balance') {
      const rawProcs = Array.isArray(parsed.processes) ? parsed.processes : [];
      const procs: ProcessStep[] = rawProcs.map((p: any, idx: number) => ({
        processId: String(p.process_id ?? p.processId ?? `P${idx + 1}`),
        processName: String(p.process_name ?? p.processName ?? `Step ${idx + 1}`),
        cycleTime: Number(p.cycle_time ?? p.cycleTime ?? 0),
        predecessors: Array.isArray(p.predecessors) ? p.predecessors.map(String) : [],
      }));
      const takt = parsed.takt ? Number(parsed.takt) : null;
      const res = analyzeLineBalance(procs, takt);
      if (res.error) throw new Error(res.error);
      warnings.push(...res.warnings);
      data = { takt: res.takt, current: res.current, balanced: res.balanced, stations: res.stations };
    } else if (endpointId === 'time_study') {
      data = analyzeTimeStudy(
        Array.isArray(parsed.elements) ? parsed.elements : [],
        Number(parsed.allowance_pct ?? 15),
        Number(parsed.shift_hours ?? 8),
        Number(parsed.target_daily_output ?? 500),
      );
    } else if (endpointId === 'smed') {
      data = analyzeSMED(
        Array.isArray(parsed.steps) ? parsed.steps : [],
        Number(parsed.changeovers_per_month ?? 24),
      );
    } else if (endpointId === 'vsm') {
      data = analyzeVSM(parsed as VSMConfig);
    } else if (endpointId === 'regression') {
      const xs = Array.isArray(parsed.xs) ? parsed.xs.map(Number) : [];
      const ys = Array.isArray(parsed.ys) ? parsed.ys.map(Number) : [];
      const degree = (parsed.degree === 2 ? 2 : 1) as RegressionDegree;
      const res = analyzeRegression(xs, ys, degree, String(parsed.x_label ?? 'X'), String(parsed.y_label ?? 'Y'));
      data = {
        equation: res.equation,
        r_squared: res.rSquared,
        adj_r_squared: res.adjRSquared,
        rmse: res.rmse,
        f_stat: res.fStat,
        f_p_value: res.fPValue,
      };
    } else if (endpointId === 'weibull') {
      const times = Array.isArray(parsed.failure_times) ? parsed.failure_times.map(Number) : [];
      const res = analyzeWeibull(times);
      data = {
        beta: res.beta,
        eta: res.eta,
        mtbf: res.mtbf,
        b10: res.b10,
        b50: res.b50,
        b90: res.b90,
        r_squared: res.rSquared,
        failure_mode: res.failureModeEn,
      };
    } else {
      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const items: FMEAItem[] = rawItems.map((it: any, idx: number) => ({
        id: `api-fmea-${idx}`,
        function: String(it.function ?? ''),
        failureMode: String(it.failure_mode ?? it.failureMode ?? ''),
        effect: String(it.effect ?? ''),
        severity: Number(it.severity ?? 1),
        cause: String(it.cause ?? ''),
        occurrence: Number(it.occurrence ?? 1),
        control: String(it.control ?? ''),
        detection: Number(it.detection ?? 1),
        recommendedAction: String(it.recommended_action ?? it.recommendedAction ?? ''),
        responsible: String(it.responsible ?? ''),
        actionStatus: String(it.action_status ?? it.actionStatus ?? ''),
      }));
      const threshold = Number(parsed.rpn_threshold ?? 100);
      const cpRows = generateControlPlanRows(items, threshold);
      data = {
        rpn_threshold: threshold,
        input_count: items.length,
        max_rpn: items.length ? Math.max(...items.map(calcRpn)) : 0,
        generated_cp_count: cpRows.length,
        control_plan_rows: cpRows,
      };
    }

    const durationMs = Number((performance.now() - start).toFixed(2));
    const endpointMeta = SANDBOX_ENDPOINTS.find((e) => e.id === endpointId)!;
    return {
      httpStatus: 200,
      durationMs,
      envelope: {
        schema_version: '1.0',
        endpoint: `${endpointMeta.method} ${endpointMeta.path}`,
        status: 'ok',
        duration_ms: durationMs,
        warnings,
        data,
      },
    };
  } catch (err: any) {
    const durationMs = Number((performance.now() - start).toFixed(2));
    return {
      httpStatus: 422,
      durationMs,
      envelope: {
        schema_version: '1.0',
        status: 'error',
        duration_ms: durationMs,
        error: {
          code: 'VALIDATION_OR_COMPUTE_ERROR',
          message: err?.message ?? 'Contract validation failed',
        },
      },
    };
  }
}

export function generateMarkdownPlan(
  modules: ModuleMigrationItem[],
  opts: EstimatorOptions,
  estimate: EffortEstimate,
): string {
  const included = modules.filter((m) => m.migratable && m.includedInV48);
  const deferred = modules.filter((m) => m.migratable && !m.includedInV48);
  const desktopOnly = modules.filter((m) => !m.migratable);

  const lines: string[] = [
    '# AKIA-web 本地软件孪生与拓展工程计划（Phase 1–5 同步版）',
    '',
    `- **项目定位**: AKIA 本地桌面端软件的独立 Web 孪生与拓展伴侣（非桌面仓库分支）`,
    `- **开源协议**: Apache License 2.0`,
    `- **技术路线**: 纯浏览器离线计算（38 项已知值回归校验）+ 可选 FastAPI 桥接契约（schema_version 1.0）+ PWA 静态分发`,
    `- **交互与外观**: 20 个工作台视图 · 深/浅/跟随系统热切换（含全站浅色底统计图表）· 中英双语`,
    `- **人力配置**: ${opts.engineers} 名全栈工程师 · 每周 ${opts.daysPerWeek} 有效工作日`,
    `- **总预估工作量**: **${estimate.totalDays} 人日**（约 **${estimate.calendarWeeks} 周**）`,
    `- **已交付/纳入模块数**: ${included.length} 项`,
    '',
    '## 一、四阶段工程量拆解',
    '',
    '| 阶段 | 内容 | 难度 | 预估人日 |',
    '| :--- | :--- | :--- | ---: |',
    ...estimate.phases.map((p) => `| ${p.phase} | ${p.titleZh} | ${p.difficulty} | ${p.days} |`),
    '',
    '## 二、已交付 Web 孪生与原生拓展模块',
    '',
    '| 模块 | 分类 | 复用源/实现 | 后端(d) | 前端(d) | 测试(d) |',
    '| :--- | :--- | :--- | ---: | ---: | ---: |',
    ...included.map(
      (m) =>
        `| ${m.nameZh} | ${m.categoryZh} | \`${m.pythonSource}\` | ${m.backendDays} | ${m.frontendDays} | ${m.qaDays} |`,
    ),
    '',
    '## 三、后续可选渐进拓展模块',
    '',
    ...deferred.map((m) => `- ${m.nameZh}（${m.backendDays + m.frontendDays + m.qaDays} 人日）— ${m.notesZh}`),
    '',
    '## 四、保留在桌面/本机宿主侧的能力',
    '',
    ...desktopOnly.map((m) => `- ${m.nameZh} — ${m.notesZh}`),
    '',
  ];
  return lines.join('\n');
}

export function generateOpenApiDraft(): Record<string, unknown> {
  const paths: Record<string, unknown> = {};
  for (const ep of SANDBOX_ENDPOINTS) {
    paths[ep.path] = {
      post: {
        summary: ep.labelEn,
        description: `Bridges directly to engine: ${ep.pythonTarget}`,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Standardized AKIA schema_version 1.0 response envelope',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    schema_version: { type: 'string', example: '1.0' },
                    status: { type: 'string', example: 'ok' },
                    duration_ms: { type: 'number' },
                    warnings: { type: 'array', items: { type: 'string' } },
                    data: { type: 'object' },
                  },
                },
              },
            },
          },
        },
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'AKIA-web Companion Bridge API (Phase 1–5)',
      version: '4.8.0-draft',
      license: {
        name: 'Apache-2.0',
        url: 'https://www.apache.org/licenses/LICENSE-2.0',
      },
      description: 'Local-first REST contract connecting AKIA-web to AKIA Qt-free analysis engines.',
    },
    paths,
  };
}
