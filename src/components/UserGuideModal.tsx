import React, { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, X } from 'lucide-react';
import { APP_VERSION } from '../analysis/constants';

interface UserGuideModalProps {
  open: boolean;
  lang: 'zh' | 'en';
  onClose: () => void;
}

type GuideSectionId = 'quickstart' | 'spc' | 'ie_fmea' | 'advanced' | 'live_tv' | 'bridge';

interface GuideSection {
  id: GuideSectionId;
  titleZh: string;
  titleEn: string;
}

const SECTIONS: GuideSection[] = [
  { id: 'quickstart', titleZh: '1. 快速入门与导入', titleEn: '1. Quick Start & Import' },
  { id: 'spc', titleZh: '2. SPC 与过程能力', titleEn: '2. SPC & Capability' },
  { id: 'ie_fmea', titleZh: '3. IE 工具与 FMEA', titleEn: '3. IE Toolkit & FMEA' },
  { id: 'advanced', titleZh: '4. 高级统计与工程', titleEn: '4. Advanced Suite' },
  { id: 'live_tv', titleZh: '5. 实时看板与大屏', titleEn: '5. Live & TV Kiosk' },
  { id: 'bridge', titleZh: '6. 本地桥接与快照', titleEn: '6. Bridge & Snapshots' },
];

export const UserGuideModal: React.FC<UserGuideModalProps> = ({ open, lang, onClose }) => {
  const [activeSection, setActiveSection] = useState<GuideSectionId>('quickstart');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex h-[82vh] w-full max-w-[860px] flex-col overflow-hidden rounded-xl border border-[#333333] bg-[#181818] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2A2A2A] bg-[#141414] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#8EABEA]" />
            <div>
              <h2 className="text-sm font-medium text-[#EDEDED]">
                {lang === 'zh' ? 'AKIA 使用指南' : 'AKIA User Guide'}
              </h2>
              <p className="text-[11px] text-[#737373]">
                {lang === 'zh'
                  ? `AKIA-web v${APP_VERSION} · 与桌面端内置使用指南（guide.html）保持一致`
                  : `AKIA-web v${APP_VERSION} · Aligned with the desktop built-in guide (guide.html)`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/help/guide.html"
              target="_blank"
              rel="noopener noreferrer"
              className="akia-btn-secondary flex items-center gap-1.5 rounded-lg border border-[#333333] bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-[#D4D4D4] hover:border-[#5C5C5C] hover:bg-[#242424] hover:text-[#EDEDED]"
            >
              <span>{lang === 'zh' ? '新标签页打开文档' : 'Open Standalone HTML'}</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#8EABEA]" />
            </a>
            <button
              onClick={onClose}
              aria-label={lang === 'zh' ? '关闭' : 'Close'}
              className="akia-icon-btn rounded-lg border border-transparent p-1.5 text-[#A3A3A3] hover:border-[#333333] hover:bg-[#242424] hover:text-[#EDEDED]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Chapter Nav */}
          <nav className="shrink-0 border-b border-[#2A2A2A] bg-[#161616] p-3 sm:w-[215px] sm:border-r sm:border-b-0">
            <div className="flex gap-1 overflow-x-auto sm:flex-col">
              {SECTIONS.map((sec) => {
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    onClick={() => setActiveSection(sec.id)}
                    className={`akia-nav-item shrink-0 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#262626] font-medium text-[#EDEDED]'
                        : 'text-[#A3A3A3] hover:bg-[#202020] hover:text-[#EDEDED]'
                    }`}
                  >
                    {lang === 'zh' ? sec.titleZh : sec.titleEn}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Content Pane */}
          <div className="min-h-0 flex-1 overflow-y-auto p-6 text-xs leading-6 text-[#D4D4D4]">
            {activeSection === 'quickstart' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '1. 快速入门与本地数据导入' : '1. Quick Start & Local Data Import'}
                </h3>
                <p>
                  {lang === 'zh'
                    ? 'AKIA-web 作为 AKIA 本地桌面软件的 Web 孪生与拓展端，延续“无账号、本地优先”的开源架构。所有导入的 Excel（.xlsx / .xls / .xlsm）与 CSV 表格均在浏览器内存本地解析，不会上传至任何外部服务器。'
                    : 'AKIA-web is the companion Web Twin & Extension of the AKIA desktop suite, retaining the account-free, local-first open-source design. Every Excel (.xlsx/.xls/.xlsm) and CSV file is parsed strictly in local browser memory with zero external uploads.'}
                </p>
                <div className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-4">
                  <ul className="list-disc space-y-2 pl-4">
                    <li>
                      <strong className="text-[#EDEDED]">
                        {lang === 'zh' ? '导入工作表 / 示例工作区：' : 'Import / Sample Workspace: '}
                      </strong>
                      {lang === 'zh'
                        ? '从欢迎页一键导入本地表格，或加载内置的 60 组精密轴套实测数据与 IE 产线示例立即开始分析。'
                        : 'Import a local spreadsheet from the welcome page, or load the built-in 60-point machining dataset and IE production line samples immediately.'}
                    </li>
                    <li>
                      <strong className="text-[#EDEDED]">
                        {lang === 'zh' ? '多工作表切换：' : 'Multi-Sheet Selection: '}
                      </strong>
                      {lang === 'zh'
                        ? '导入多 Sheet Excel 后，可在工作区顶部栏直接下拉切换目标工作表。'
                        : 'When a workbook has multiple sheets, switch the active sheet anytime from the top workspace bar.'}
                    </li>
                    <li>
                      <strong className="text-[#EDEDED]">
                        {lang === 'zh' ? '中英文热切换与报告导出：' : 'Bilingual Hot-Switch & Reports: '}
                      </strong>
                      {lang === 'zh'
                        ? '侧栏底部支持无刷新中英文切换；在 Dashboard 汇总页可一键打印 A4 PDF 或导出 HTML、多表 Excel（.xlsx）与 JSON 报告。'
                        : 'Toggle Chinese/English instantly at the bottom of the sidebar. Export printable A4 PDF, standalone HTML, multi-sheet Excel (.xlsx), or JSON from Dashboard.'}
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {activeSection === 'spc' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '2. SPC 控制图与过程能力分析' : '2. SPC Control Charts & Process Capability'}
                </h3>
                <div className="space-y-3">
                  <div className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-4">
                    <div className="mb-1.5 text-[13px] font-medium text-[#8EABEA]">
                      {lang === 'zh' ? 'SPC 统计过程控制' : 'Statistical Process Control (SPC)'}
                    </div>
                    <p>
                      {lang === 'zh'
                        ? '支持 I-MR（单值-移动极差）、XBar-R（均值-极差）与 XBar-S（均值-标准差）三种常规控制图，内置完整 ASTM / AIAG 控制图系数（A2、D3、D4、A3、B3、B4、d2、c4），并自动执行 Nelson 八大判异规则检测。'
                        : 'Supports I-MR, XBar-R, and XBar-S control charts with full ASTM/AIAG constants (A2, D3, D4, A3, B3, B4, d2, c4) and automated detection across all 8 Nelson rules.'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-4">
                    <div className="mb-1.5 text-[13px] font-medium text-[#8EABEA]">
                      {lang === 'zh' ? '过程能力（Cp / Cpk / Pp / Ppk / Cpm）' : 'Process Capability (Cp / Cpk / Pp / Ppk / Cpm)'}
                    </div>
                    <p>
                      {lang === 'zh'
                        ? '设定 USL、LSL、Target 与子组大小后，实时输出组内/整体过程能力指数、预期良率、PPM、Sigma 水平与 Jarque-Bera 正态性检验结果，并在高清直方图上直观对比规格限与正态拟合曲线。'
                        : 'Configure USL, LSL, Target, and subgroup size to compute within/overall capability indices, expected yield, PPM, Sigma level, and Jarque-Bera normality test alongside fitted histograms.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'ie_fmea' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '3. IE 工业工程工具包与 FMEA / 控制计划' : '3. IE Toolkit & FMEA / Control Plan'}
                </h3>
                <ul className="space-y-2.5">
                  <li className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3.5">
                    <strong className="text-[#EDEDED]">
                      {lang === 'zh' ? 'OEE 综合效率：' : 'OEE Analysis: '}
                    </strong>
                    {lang === 'zh'
                      ? '按机台/班次/产线加权汇总时间开动率（A）× 性能开动率（P）× 良品率（Q），拆解停机、换模、性能与良率损失，并支持一键导出 CSV / Excel。'
                      : 'Computes weighted Availability × Performance × Quality across lines/shifts with loss waterfalls and direct CSV/Excel export.'}
                  </li>
                  <li className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3.5">
                    <strong className="text-[#EDEDED]">
                      {lang === 'zh' ? '线平衡（Line Balance）：' : 'Line Balancing: '}
                    </strong>
                    {lang === 'zh'
                      ? '结合客户节拍（Takt Time）与工序前置关系，采用 LPT 算法自动重构工位并对比改善前后的山积图与平衡率提升。'
                      : 'Automatically reassigns stations via LPT precedence heuristics against Takt Time and compares before/after Yamazumi charts.'}
                  </li>
                  <li className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3.5">
                    <strong className="text-[#EDEDED]">
                      {lang === 'zh' ? 'PFMEA / DFMEA 与控制计划：' : 'PFMEA / DFMEA & Control Plan: '}
                    </strong>
                    {lang === 'zh'
                      ? '实时计算 RPN（S × O × D）并自动标记高风险项（≥ 100 / ≥ 200），支持一键向下游生成标准控制计划表。'
                      : 'Live RPN calculation (S × O × D) with automated risk tiers (≥100 / ≥200) and one-click Control Plan generation.'}
                  </li>
                </ul>
              </div>
            )}

            {activeSection === 'advanced' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '4. 高级统计与工程模块' : '4. Advanced Statistical & Engineering Suite'}
                </h3>
                <div className="overflow-x-auto rounded-lg border border-[#2A2A2A]">
                  <table className="w-full border-collapse text-left text-[11.5px]">
                    <thead className="bg-[#141414] text-[#A3A3A3]">
                      <tr>
                        <th className="border-b border-[#2A2A2A] px-3 py-2 font-medium">
                          {lang === 'zh' ? '模块' : 'Module'}
                        </th>
                        <th className="border-b border-[#2A2A2A] px-3 py-2 font-medium">
                          {lang === 'zh' ? '算法与核心指标' : 'Methods & Key Outputs'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#252525] bg-[#181818]">
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">MSA</td>
                        <td className="px-3 py-2">
                          {lang === 'zh'
                            ? '交叉双因素 ANOVA Gage R&R（%贡献、%研究变异、%公差、ndc）与属性一致性 Cohen’s κ'
                            : 'Crossed Two-Way ANOVA Gage R&R (%Contribution, %StudyVar, %Tolerance, ndc) & Attribute Cohen’s κ'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">
                          {lang === 'zh' ? '假设检验' : 'Hypothesis Testing'}
                        </td>
                        <td className="px-3 py-2">
                          {lang === 'zh'
                            ? '单样本 t 检验（可直连当前工作表列）、Welch 双样本 t 检验、单因素 ANOVA 与置信区间'
                            : 'One-Sample t-Test (sheet-bound), Welch Two-Sample t-Test, One-Way ANOVA & group confidence intervals'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">
                          {lang === 'zh' ? '回归分析' : 'Regression Analysis'}
                        </td>
                        <td className="px-3 py-2">
                          {lang === 'zh'
                            ? '线性 / 二次多项式 OLS 拟合、R² / 调整 R² / RMSE / F 检验 / Durbin-Watson 与残差散点拟合图'
                            : 'Linear & Quadratic OLS fit, R² / Adj-R² / RMSE / F-test / Durbin-Watson & residual scatter chart'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">
                          {lang === 'zh' ? '可靠性分析' : 'Reliability (Weibull)'}
                        </td>
                        <td className="px-3 py-2">
                          {lang === 'zh'
                            ? '2 参数 Weibull（Benard 中位秩）、形状参数 β、特征寿命 η、MTBF、B10/B50/B90 及任务可靠度 R(t)'
                            : '2-Parameter Weibull (Benard median ranks), β, η, MTBF, B10/B50/B90 quantiles & survival curve R(t)'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-medium text-[#EDEDED]">
                          {lang === 'zh' ? 'DOE 实验设计' : 'DOE Full Factorial'}
                        </td>
                        <td className="px-3 py-2">
                          {lang === 'zh'
                            ? '2² / 2³ 全因子正交矩阵、主效应与交互效应帕累托图及最大化/最小化最优参数推荐'
                            : '2² / 2³ Full Factorial orthogonal matrix, Pareto effect ranking & optimal parameter recommendation'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeSection === 'live_tv' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '5. 实时 SPC 看板与车间大屏模式' : '5. Live SPC Dashboard & Shop-Floor TV Kiosk'}
                </h3>
                <div className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-4 space-y-2.5">
                  <p>
                    {lang === 'zh'
                      ? '实时 SPC 看板支持在「内置模拟数据流」与「本地 AKIA 宿主 WebSocket 事件总线」之间一键切换，自动处理协议白名单校验、断线指数退避重连及异常回退。'
                      : 'Switch seamlessly between the built-in telemetry simulator and a local AKIA host WebSocket bus (ws:// / wss://) with protocol validation, exponential backoff reconnect, and automatic fallback.'}
                  </p>
                  <p>
                    {lang === 'zh'
                      ? '点击「大屏模式」可隐藏侧栏进入无边框 TV / 平板看板（按 Esc 键退出）；通过「复制大屏只读链接」生成的 URL（?tab=live_monitor&tv=1&readonly=1）可直接投屏至车间显示器。'
                      : 'Activate TV Kiosk mode for a borderless fullscreen shop-floor display (press Esc to exit), or copy the read-only share link (?tab=live_monitor&tv=1&readonly=1) for workshop monitors.'}
                  </p>
                </div>
              </div>
            )}

            {activeSection === 'bridge' && (
              <div className="space-y-4">
                <h3 className="text-base font-medium text-[#EDEDED]">
                  {lang === 'zh' ? '6. 本地 FastAPI 桥接与工作区快照' : '6. Local FastAPI Bridge & Workspace Snapshots'}
                </h3>
                <ul className="space-y-2.5">
                  <li className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3.5">
                    <strong className="text-[#EDEDED]">
                      {lang === 'zh' ? '双引擎一键切换：' : 'Dual Execution Engine: '}
                    </strong>
                    {lang === 'zh'
                      ? '默认使用「离线本地模式（Standalone）」，所有算法均在浏览器内直接计算；连接本地 AKIA FastAPI 宿主（如 http://127.0.0.1:8000）后，所有模块将通过统一的 /api/v1/*（schema_version: 1.0）契约路由至本地 Python 引擎，并在不可达时自动回退离线引擎。'
                      : 'Runs offline in browser-local Standalone mode by default. Configure a local AKIA FastAPI host (e.g. http://127.0.0.1:8000) to route all /api/v1/* contracts (schema_version: 1.0) to local Python engines with automatic fallback.'}
                  </li>
                  <li className="rounded-lg border border-[#2A2A2A] bg-[#141414] p-3.5">
                    <strong className="text-[#EDEDED]">
                      {lang === 'zh' ? '跨端快照（.akia-web.json）：' : 'Workspace Snapshots (.akia-web.json): '}
                    </strong>
                    {lang === 'zh'
                      ? '在顶栏可随时导出或恢复完整工作区快照（自动剥离会话级局域网访问令牌），方便在 AKIA 桌面端与 Web 端之间传递数据集与工程配置。'
                      : 'Export and restore complete workspace snapshots from the top bar (session-scoped LAN tokens are never exported) to move datasets and engineering setups cleanly across sessions.'}
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
