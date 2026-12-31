import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Command, Search } from 'lucide-react';
import type { ThemePreference } from '../hooks/useTheme';
import type { TabKey } from './Sidebar';

export interface CommandItem {
  id: string;
  labelZh: string;
  labelEn: string;
  groupZh: string;
  groupEn: string;
  keywords: string;
  action: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  lang: 'zh' | 'en';
  onClose: () => void;
  onNavigate: (tab: TabKey) => void;
  onOpenDiagnosis: () => void;
  onLoadSample: () => void;
  onToggleLang: () => void;
  onChangeTheme: (next: ThemePreference) => void;
  onOpenBridgeSettings: () => void;
  onExportSnapshot: () => void;
  onOpenGuide: () => void;
  onOpenTvKiosk: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  lang,
  onClose,
  onNavigate,
  onOpenDiagnosis,
  onLoadSample,
  onToggleLang,
  onChangeTheme,
  onOpenBridgeSettings,
  onExportSnapshot,
  onOpenGuide,
  onOpenTvKiosk,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const nav = (
      id: TabKey,
      labelZh: string,
      labelEn: string,
      groupZh: string,
      groupEn: string,
      keywords: string,
    ): CommandItem => ({
      id: `nav-${id}`,
      labelZh,
      labelEn,
      groupZh,
      groupEn,
      keywords,
      action: () => {
        onNavigate(id);
        onClose();
      },
    });

    return [
      nav('home', '首页 / 欢迎工作区', 'Home / Welcome', '导航', 'Navigation', 'home welcome start'),
      nav('data_explorer', 'Data Explorer 数据清洗与探索台', 'Data Explorer & EDA', '数据与探索', 'Data & EDA', 'data explorer clean outlier iqr boxplot correlation heatmap csv'),
      nav('spc', 'SPC 控制图 (I-MR / XBar-R / XBar-S)', 'SPC Control Charts', '质量分析', 'Quality', 'spc nelson imr xbar'),
      nav('capability', '过程能力分析 (Cp / Cpk / Pp / Ppk)', 'Process Capability', '质量分析', 'Quality', 'cp cpk ppk capability ppm'),
      nav('aql', 'AQL 计数抽样检验 (ISO 2859-1)', 'AQL Sampling (ISO 2859-1)', '质量分析', 'Quality', 'aql iso 2859 gb2828 oc curve sampling'),
      nav('lot_closure', '批次 / 班次综合判定闭环', 'Batch / Shift Lot Closure', '质量分析', 'Quality', 'lot batch shift closure aql msa gate release hold reject'),
      nav('oee', 'OEE 设备综合效率分析', 'OEE Analysis', 'IE 工具', 'IE Toolkit', 'oee availability performance quality'),
      nav('line_balance', '产线平衡 (LPT 山积图)', 'Line Balancing', 'IE 工具', 'IE Toolkit', 'line balance takt yamazumi lpt'),
      nav('ie_extended', '工时研究 & SMED 快速换模', 'Time Study & SMED', 'IE 工具', 'IE Toolkit', 'time study standard time upph smed changeover'),
      nav('vsm', 'VSM 价值流图画布与精益测算', 'VSM Value Stream Canvas', 'IE 工具', 'IE Toolkit', 'vsm value stream lean lead time pce wip takt'),
      nav('fmea', 'PFMEA / DFMEA 失效模式分析', 'FMEA Risk Analysis', '工程工具', 'Engineering', 'fmea pfmea dfmea rpn'),
      nav('control_plan', '控制计划 (Control Plan)', 'Control Plan', '工程工具', 'Engineering', 'control plan cp'),
      nav('quality_loop', '帕累托 · 6M 鱼骨图 · 8D 闭环', 'Pareto · 6M Fishbone · 8D', '工程工具', 'Engineering', 'pareto 80/20 fishbone ishikawa 8d rca'),
      nav('msa', 'MSA 测量系统 (Gage R&R / Kappa)', 'MSA (Gage R&R / Kappa)', '高级统计', 'Advanced', 'msa gage rr anova kappa'),
      nav('hypothesis', '假设检验 (t 检验 / 单因素 ANOVA)', 'Hypothesis Testing / ANOVA', '高级统计', 'Advanced', 't-test welch anova p-value'),
      nav('regression', '回归分析 (线性 / 二次 OLS)', 'Regression (Linear / Quadratic)', '高级统计', 'Advanced', 'regression ols r2 residual'),
      nav('reliability', '可靠性分析 (Weibull / MTBF)', 'Reliability (Weibull / MTBF)', '高级统计', 'Advanced', 'weibull mtbf b10 survival'),
      nav('doe', 'DOE 实验设计 (2² / 2³ 全因子)', 'DOE Full Factorial', '高级统计', 'Advanced', 'doe factorial pareto effects'),
      nav('live_monitor', '实时 SPC 监控看板', 'Live SPC Cloud Dashboard', '监控与报告', 'Monitoring', 'live monitor websocket'),
      nav('dashboard', 'Dashboard 汇总与报告导出', 'Dashboard & Report Export', '监控与报告', 'Monitoring', 'dashboard pdf html excel report'),
      nav('web_adapter', 'Web 孪生架构与 API 契约沙盒', 'Web Twin & API Sandbox', '架构', 'Architecture', 'api sandbox openapi bridge'),
      {
        id: 'act-diag',
        labelZh: '运行一键智能诊断',
        labelEn: 'Run Smart Diagnosis',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'smart diagnosis check',
        action: () => {
          onOpenDiagnosis();
          onClose();
        },
      },
      {
        id: 'act-sample',
        labelZh: '加载精密轴套示例工作区',
        labelEn: 'Load Sample Machining Workspace',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'sample demo dataset',
        action: () => {
          onLoadSample();
          onClose();
        },
      },
      {
        id: 'act-bridge',
        labelZh: '打开本地 FastAPI 桥接设置',
        labelEn: 'Open FastAPI Bridge Settings',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'bridge fastapi token localhost',
        action: () => {
          onOpenBridgeSettings();
          onClose();
        },
      },
      {
        id: 'act-snapshot',
        labelZh: '导出跨端工作区快照 (.akia-web.json)',
        labelEn: 'Export Workspace Snapshot (.akia-web.json)',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'export snapshot json backup',
        action: () => {
          onExportSnapshot();
          onClose();
        },
      },
      {
        id: 'act-tv',
        labelZh: '进入车间大屏全屏看板 (TV Kiosk)',
        labelEn: 'Enter Shop-Floor TV Kiosk Mode',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'tv kiosk fullscreen board',
        action: () => {
          onOpenTvKiosk();
          onClose();
        },
      },
      {
        id: 'act-guide',
        labelZh: '查阅 AKIA 使用指南',
        labelEn: 'Open AKIA User Guide',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'help guide manual docs',
        action: () => {
          onOpenGuide();
          onClose();
        },
      },
      {
        id: 'act-lang',
        labelZh: '切换中英文界面 (中 / EN)',
        labelEn: 'Toggle Language (ZH / EN)',
        groupZh: '快捷操作',
        groupEn: 'Quick Actions',
        keywords: 'language chinese english i18n',
        action: () => {
          onToggleLang();
          onClose();
        },
      },
      {
        id: 'act-theme-dark',
        labelZh: '面板主题：切换为深色风格 (Dark)',
        labelEn: 'Theme: Switch to Dark Mode',
        groupZh: '界面外观',
        groupEn: 'Appearance',
        keywords: 'theme dark night mode',
        action: () => {
          onChangeTheme('dark');
          onClose();
        },
      },
      {
        id: 'act-theme-light',
        labelZh: '面板主题：切换为浅色风格 (Light)',
        labelEn: 'Theme: Switch to Light Mode',
        groupZh: '界面外观',
        groupEn: 'Appearance',
        keywords: 'theme light day mode',
        action: () => {
          onChangeTheme('light');
          onClose();
        },
      },
      {
        id: 'act-theme-system',
        labelZh: '面板主题：跟随系统自动切换 (System)',
        labelEn: 'Theme: Follow System Preference',
        groupZh: '界面外观',
        groupEn: 'Appearance',
        keywords: 'theme system auto os preference',
        action: () => {
          onChangeTheme('system');
          onClose();
        },
      },
    ];
  }, [
    onNavigate,
    onClose,
    onOpenDiagnosis,
    onLoadSample,
    onOpenBridgeSettings,
    onExportSnapshot,
    onOpenTvKiosk,
    onOpenGuide,
    onToggleLang,
    onChangeTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.labelZh.toLowerCase().includes(q) ||
        i.labelEn.toLowerCase().includes(q) ||
        i.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[#333333] bg-[#181818] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[#2A2A2A] bg-[#141414] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#737373]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'zh'
                ? '搜索模块或快捷指令（如 AQL、鱼骨图、SMED、DOE、桥接…）'
                : 'Jump to module or command (e.g. AQL, Fishbone, SMED, DOE, Bridge…)'
            }
            className="min-w-0 flex-1 bg-transparent text-xs text-[#EDEDED] outline-none placeholder:text-[#666666]"
          />
          <kbd className="rounded border border-[#333333] bg-[#1C1C1C] px-1.5 py-0.5 font-mono text-[10px] text-[#737373]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#737373]">
              {lang === 'zh' ? '未找到匹配的模块或指令' : 'No matching modules or commands'}
            </div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((item, idx) => {
                const active = idx === selectedIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={item.action}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#282828] text-[#EDEDED]'
                        : 'text-[#C8C8C8] hover:bg-[#222222]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 rounded bg-[#141414] px-1.5 py-0.5 text-[10px] text-[#737373]">
                        {lang === 'zh' ? item.groupZh : item.groupEn}
                      </span>
                      <span className="truncate font-medium">
                        {lang === 'zh' ? item.labelZh : item.labelEn}
                      </span>
                    </div>
                    <ArrowRight
                      className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#8EABEA]' : 'text-transparent'}`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#2A2A2A] bg-[#141414] px-4 py-2 text-[10px] text-[#666666]">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" />
            <span>{lang === 'zh' ? '↑↓ 选择 · Enter 执行 · Esc 关闭' : '↑↓ Navigate · Enter Run · Esc Close'}</span>
          </span>
          <span>Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
};
