import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Gauge,
  GitBranch,
  Home,
  Layers,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Ruler,
  Scale,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Timer,
  Trash2,
  TrendingUp,
  Workflow,
} from 'lucide-react';
import { APP_NAME, APP_VERSION } from '../analysis/constants';

export type TabKey =
  | 'home'
  | 'data_explorer'
  | 'spc'
  | 'capability'
  | 'aql'
  | 'lot_closure'
  | 'oee'
  | 'line_balance'
  | 'ie_extended'
  | 'vsm'
  | 'fmea'
  | 'control_plan'
  | 'quality_loop'
  | 'msa'
  | 'hypothesis'
  | 'regression'
  | 'reliability'
  | 'doe'
  | 'live_monitor'
  | 'dashboard'
  | 'web_adapter';

export interface HistoryEntry {
  id: string;
  tab: TabKey;
  type: string;
  result: string;
  time: string;
}

interface SidebarProps {
  activeTab: TabKey;
  onNavigate: (tab: TabKey) => void;
  onOpenDiagnosis: () => void;
  onOpenCommandPalette: () => void;
  history: HistoryEntry[];
  onClearHistory: () => void;
  lang: 'zh' | 'en';
  onToggleLang: () => void;
}

interface NavCategory {
  id: string;
  labelZh: string;
  labelEn: string;
  items: {
    key: TabKey;
    labelZh: string;
    labelEn: string;
    icon: React.ReactNode;
  }[];
}

const CATEGORIES: NavCategory[] = [
  {
    id: 'data',
    labelZh: '数据清洗与探索',
    labelEn: 'Data & EDA',
    items: [
      { key: 'data_explorer', labelZh: 'Data Explorer', labelEn: 'Data Explorer', icon: <Table2 className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'quality',
    labelZh: '质量分析工具',
    labelEn: 'Quality Tools',
    items: [
      { key: 'spc', labelZh: 'SPC 控制图', labelEn: 'SPC Charts', icon: <Activity className="h-3.5 w-3.5" /> },
      { key: 'capability', labelZh: '过程能力', labelEn: 'Capability', icon: <BarChart3 className="h-3.5 w-3.5" /> },
      { key: 'aql', labelZh: 'AQL 抽样检验', labelEn: 'AQL Sampling', icon: <CheckSquare className="h-3.5 w-3.5" /> },
      { key: 'lot_closure', labelZh: '批次闭环', labelEn: 'Lot Closure', icon: <Layers className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'ie',
    labelZh: 'IE 工具',
    labelEn: 'IE Toolkit',
    items: [
      { key: 'oee', labelZh: 'OEE 分析', labelEn: 'OEE Analysis', icon: <Gauge className="h-3.5 w-3.5" /> },
      { key: 'line_balance', labelZh: '线平衡', labelEn: 'Line Balance', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
      { key: 'ie_extended', labelZh: '工时 / SMED', labelEn: 'Time Study / SMED', icon: <Timer className="h-3.5 w-3.5" /> },
      { key: 'vsm', labelZh: 'VSM 价值流图', labelEn: 'VSM Value Stream', icon: <Share2 className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'engineering',
    labelZh: '工程工具',
    labelEn: 'Engineering',
    items: [
      { key: 'fmea', labelZh: 'FMEA', labelEn: 'FMEA', icon: <ShieldAlert className="h-3.5 w-3.5" /> },
      { key: 'control_plan', labelZh: '控制计划', labelEn: 'Control Plan', icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
      { key: 'quality_loop', labelZh: '帕累托 / 8D', labelEn: 'Pareto / 8D Loop', icon: <Workflow className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'advanced',
    labelZh: '高级统计与工程',
    labelEn: 'Advanced Suite',
    items: [
      { key: 'msa', labelZh: 'MSA 测量系统', labelEn: 'MSA (Gage R&R)', icon: <Ruler className="h-3.5 w-3.5" /> },
      { key: 'hypothesis', labelZh: '假设检验 / ANOVA', labelEn: 'Hypothesis / ANOVA', icon: <Scale className="h-3.5 w-3.5" /> },
      { key: 'regression', labelZh: '回归分析', labelEn: 'Regression', icon: <TrendingUp className="h-3.5 w-3.5" /> },
      { key: 'reliability', labelZh: '可靠性 Weibull', labelEn: 'Reliability / MTBF', icon: <Clock className="h-3.5 w-3.5" /> },
      { key: 'doe', labelZh: 'DOE 实验设计', labelEn: 'DOE Factorial', icon: <FlaskConical className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'monitoring',
    labelZh: '实时监控',
    labelEn: 'Monitoring',
    items: [
      { key: 'live_monitor', labelZh: '实时SPC监控', labelEn: 'Live SPC Cloud', icon: <Radio className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'report',
    labelZh: '分析报告',
    labelEn: 'Reports',
    items: [
      { key: 'dashboard', labelZh: 'Dashboard汇总', labelEn: 'Dashboard', icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: 'adapter',
    labelZh: '架构与演进',
    labelEn: 'Architecture',
    items: [
      {
        key: 'web_adapter',
        labelZh: 'Web 孪生与适配',
        labelEn: 'Web Twin & Bridge',
        icon: <GitBranch className="h-3.5 w-3.5" />,
      },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onNavigate,
  onOpenDiagnosis,
  onOpenCommandPalette,
  history,
  onClearHistory,
  lang,
  onToggleLang,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    data: true,
    quality: true,
    ie: true,
    engineering: true,
    advanced: true,
    monitoring: true,
    report: true,
    adapter: true,
  });

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-r border-[#2A2A2A] bg-[#181818] transition-all duration-200 ${
        collapsed ? 'w-[48px]' : 'w-[220px]'
      }`}
    >
      {!collapsed ? (
        <div className="flex flex-1 flex-col overflow-y-auto px-3 pt-4 pb-3">
          {/* Brand header matching ui/sidebar.py */}
          <div className="mb-3 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <img src="/assets/logo.png" alt="AKIA" className="h-6 w-6 object-contain" />
              <div>
                <div className="text-sm font-medium tracking-wide text-[#EDEDED]">{APP_NAME}</div>
                <div className="text-[11px] text-[#737373]">v{APP_VERSION}</div>
              </div>
            </div>
            <button
              onClick={onToggleLang}
              className="akia-btn-secondary relative grid grid-cols-2 items-center rounded-md border border-[#333333] bg-[#141414] p-0.5 text-[10px] font-medium hover:border-[#5C5C5C]"
              title={lang === 'zh' ? '切换中英文界面 (中 / EN)' : 'Switch UI Language (中 / EN)'}
              aria-label={lang === 'zh' ? '切换中英文界面' : 'Switch UI Language'}
            >
              <span
                className={`pointer-events-none absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-[4px] bg-[#2E2E2E] transition-transform duration-200 ease-out ${
                  lang === 'zh' ? 'translate-x-0.5' : 'translate-x-[calc(100%+2px)]'
                }`}
              />
              <span
                className={`relative z-10 px-1.5 py-0.5 text-center transition-colors ${
                  lang === 'zh' ? 'text-[#EDEDED]' : 'text-[#737373]'
                }`}
              >
                中
              </span>
              <span
                className={`relative z-10 px-1.5 py-0.5 text-center transition-colors ${
                  lang === 'en' ? 'text-[#EDEDED]' : 'text-[#737373]'
                }`}
              >
                EN
              </span>
            </button>
          </div>

          {/* Home item */}
          <button
            onClick={() => onNavigate('home')}
            className={`mb-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
              activeTab === 'home'
                ? 'bg-[#2A2A2A] text-[#EDEDED]'
                : 'text-[#EDEDED] hover:bg-[#242424]'
            }`}
          >
            <Home className="h-4 w-4 text-[#A3A3A3]" />
            <span>{lang === 'zh' ? '首页' : 'Home'}</span>
          </button>

          {/* Command Palette quick jump */}
          <button
            onClick={onOpenCommandPalette}
            className="akia-btn-secondary mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#2C2C2C] bg-[#141414] px-2.5 py-1.5 text-xs text-[#8C8C8C] hover:border-[#4A4A4A] hover:text-[#EDEDED]"
            title={lang === 'zh' ? '打开命令面板 (Ctrl+K)' : 'Open Command Palette (Ctrl+K)'}
          >
            <span className="flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5" />
              <span>{lang === 'zh' ? '命令面板…' : 'Quick jump…'}</span>
            </span>
            <kbd className="rounded bg-[#222222] px-1 py-0.5 font-mono text-[10px] text-[#737373]">
              ⌘K
            </kbd>
          </button>

          {/* Categories */}
          <div className="space-y-1">
            {CATEGORIES.map((cat) => {
              const isOpen = !!openGroups[cat.id];
              return (
                <div key={cat.id}>
                  <button
                    onClick={() => toggleGroup(cat.id)}
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-2 text-left text-xs font-medium text-[#A3A3A3] hover:bg-[#242424] hover:text-[#EDEDED]"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{lang === 'zh' ? cat.labelZh : cat.labelEn}</span>
                  </button>
                  {isOpen && (
                    <div className="mt-0.5 space-y-0.5 pl-3">
                      {cat.items.map((item) => {
                        const active = activeTab === item.key;
                        return (
                          <button
                            key={item.key}
                            onClick={() => onNavigate(item.key)}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                              active
                                ? 'bg-[#2A2A2A] text-[#EDEDED]'
                                : 'text-[#D4D4D4] hover:bg-[#242424] hover:text-[#EDEDED]'
                            }`}
                          >
                            <span className={active ? 'text-[#8EABEA]' : 'text-[#737373]'}>
                              {item.icon}
                            </span>
                            <span className="truncate">{lang === 'zh' ? item.labelZh : item.labelEn}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Smart diagnosis action button */}
          <div className="mt-4">
            <button
              onClick={onOpenDiagnosis}
              className="akia-btn-secondary flex w-full items-center gap-2 rounded-lg border border-[#333333] bg-[#1C1C1C] px-3 py-2 text-left text-[13px] text-[#EDEDED] hover:border-[#5C5C5C] hover:bg-[#242424]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#8EABEA]" />
              <span>{lang === 'zh' ? '智能诊断' : 'Smart Diagnosis'}</span>
            </button>
          </div>

          {/* Analysis history */}
          <div className="mt-5 flex-1">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <span className="text-xs text-[#A3A3A3]">
                {lang === 'zh' ? '分析历史' : 'History'}
              </span>
              {history.length > 0 && (
                <button
                  onClick={onClearHistory}
                  className="flex items-center gap-1 rounded border border-[#2A2A2A] px-1.5 py-0.5 text-[10px] text-[#737373] hover:border-[#333333] hover:text-[#EDEDED]"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                  {lang === 'zh' ? '清空' : 'Clear'}
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div className="px-1 text-[11px] text-[#5C5C5C]">
                {lang === 'zh' ? '尚无分析记录' : 'No analysis runs yet'}
              </div>
            ) : (
              <div className="space-y-1">
                {history.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => onNavigate(entry.tab)}
                    className="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] hover:bg-[#242424]"
                    title={`${entry.type} — ${entry.result}`}
                  >
                    <span className="shrink-0 font-mono text-[10px] text-[#737373]">{entry.time}</span>
                    <span className="flex-1 truncate text-[#EDEDED]">{entry.type}</span>
                    {entry.result && (
                      <span className="shrink-0 rounded bg-[#2A2A2A] px-1.5 py-0.5 text-[10px] text-[#8EABEA] tabular-nums">
                        {entry.result}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center gap-2 pt-3">
          <button
            onClick={() => onNavigate('home')}
            className={`rounded-lg p-2 ${activeTab === 'home' ? 'bg-[#2A2A2A] text-[#EDEDED]' : 'text-[#A3A3A3] hover:bg-[#242424]'}`}
            title={lang === 'zh' ? '首页' : 'Home'}
          >
            <Home className="h-4 w-4" />
          </button>
          {CATEGORIES.flatMap((c) => c.items).map((item) => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`rounded-lg p-2 ${activeTab === item.key ? 'bg-[#2A2A2A] text-[#8EABEA]' : 'text-[#A3A3A3] hover:bg-[#242424]'}`}
              title={lang === 'zh' ? item.labelZh : item.labelEn}
            >
              {item.icon}
            </button>
          ))}
        </div>
      )}

      {/* Pinned bottom collapse toggle matching ui/sidebar.py */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="flex h-9 w-full items-center justify-center gap-2 border-t border-[#2A2A2A] text-xs text-[#737373] hover:bg-[#242424] hover:text-[#EDEDED]"
        title={
          collapsed
            ? lang === 'zh'
              ? '展开侧栏'
              : 'Expand sidebar'
            : lang === 'zh'
              ? '收起侧栏'
              : 'Collapse sidebar'
        }
      >
        {collapsed ? (
          <PanelLeftOpen className="h-4 w-4" />
        ) : (
          <>
            <PanelLeftClose className="h-3.5 w-3.5" />
            <span>{lang === 'zh' ? '收起侧栏' : 'Collapse'}</span>
          </>
        )}
      </button>
    </aside>
  );
};
