import React, { useRef, useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import { APP_FULL_NAME, APP_VERSION } from '../analysis/constants';
import type { ResolvedTheme, ThemePreference } from '../hooks/useTheme';
import { PWAInstallButton } from './PWAInstallButton';
import type { TabKey } from './Sidebar';
import { ThemeSwitcher } from './ThemeSwitcher';
import { UserGuideModal } from './UserGuideModal';

export interface RecentDatasetItem {
  id: string;
  name: string;
  meta: string;
  timestamp: string;
}

interface WelcomePageProps {
  lang: 'zh' | 'en';
  themePref: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onChangeTheme: (next: ThemePreference) => void;
  onUploadFile: (file: File) => void;
  onLoadSample: () => void;
  onNavigate: (tab: TabKey) => void;
  onOpenDiagnosis: () => void;
  recentItems: RecentDatasetItem[];
}

export const WelcomePage: React.FC<WelcomePageProps> = ({
  lang,
  themePref,
  resolvedTheme,
  onChangeTheme,
  onUploadFile,
  onLoadSample,
  onNavigate,
  onOpenDiagnosis,
  recentItems,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  const bgStyle =
    resolvedTheme === 'light'
      ? 'radial-gradient(640px circle at 50% 110px, rgba(59,96,204,0.08) 0%, rgba(59,96,204,0.02) 40%, rgba(245,246,248,0) 76%), #F5F6F8'
      : 'radial-gradient(640px circle at 50% 110px, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 38%, rgba(20,20,20,0) 76%), #141414';

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-y-auto px-8 pb-12"
      style={{ background: bgStyle }}
    >
      <div className="absolute top-4 right-5 z-10 flex items-center gap-2">
        <ThemeSwitcher preference={themePref} onChange={onChangeTheme} lang={lang} />
        <PWAInstallButton lang={lang} />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm,.csv"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="mx-auto w-full max-w-[860px]">
        {/* Header wordmark matching ui/welcome_page.py */}
        <div className="flex flex-col items-center pt-16 pb-7">
          <img
            src={resolvedTheme === 'light' ? '/assets/logo_wordmark.png' : '/assets/logo_wordmark_light.png'}
            alt="AKIA"
            className="h-20 w-auto object-contain select-none"
          />
          <p className="mt-4 text-center text-sm text-[#A3A3A3]">
            {lang === 'zh' ? '开源个人 IE 与质量分析工作区' : APP_FULL_NAME}
          </p>
        </div>

        <div className="h-px w-full bg-[#333333]" />

        {/* Start section */}
        <section className="mt-6">
          <h2 className="mb-2.5 text-xs font-medium text-[#A3A3A3]">
            {lang === 'zh' ? '开始' : 'Start'}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Solid primary action card */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="akia-btn-primary flex min-h-[88px] flex-col justify-center rounded-[10px] border border-[#E8E8E8] bg-[#E8E8E8] px-4 py-3.5 text-left hover:bg-[#F4F4F4] active:bg-[#D0D0D0]"
            >
              <div className="text-[15px] text-[#171717]">
                {lang === 'zh' ? '导入工作表' : 'Import Worksheet'}
              </div>
              <div className="mt-1 text-xs text-[#5C5C5C]">
                {lang === 'zh'
                  ? 'Excel/CSV → SPC/能力/OEE/线平衡/工程工具…'
                  : 'Excel/CSV → SPC, Capability, OEE, Line Balance, FMEA…'}
              </div>
            </button>

            {/* Outline secondary-primary card */}
            <button
              onClick={onLoadSample}
              className="akia-card-btn flex min-h-[88px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3.5 text-left hover:border-[#5C5C5C] hover:bg-[#242424] active:bg-[#2A2A2A]"
            >
              <div className="text-[15px] text-[#EDEDED]">
                {lang === 'zh' ? '加载示例工作区' : 'Load Sample Workspace'}
              </div>
              <div className="mt-1 text-xs text-[#A3A3A3]">
                {lang === 'zh'
                  ? '内置精密轴套 60 组实测数据与 IE 产线示例'
                  : 'Built-in 60-point machining dataset & IE line samples'}
              </div>
            </button>
          </div>
        </section>

        {/* Secondary 3x2 grid with Web-native Data Explorer & VSM highlights */}
        <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            onClick={() => onNavigate('data_explorer')}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? 'Data Explorer 清洗与探索' : 'Data Explorer & EDA'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? '在线编辑清洗 · 箱线图与相关性热力图 · 一键还原'
                : 'Inline cleaning, boxplots, Pearson heatmap & restore'}
            </div>
          </button>

          <button
            onClick={() => onNavigate('vsm')}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? 'VSM 价值流图交互画布' : 'Interactive VSM Canvas'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? '工序与 WIP 库存三角 · 自动测算 Lead Time 与 PCE %'
                : 'Process & WIP triangles · Live Lead Time & PCE %'}
            </div>
          </button>

          <button
            onClick={() => onNavigate('spc')}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? 'SPC 与 8D 异常闭环' : 'SPC & 8D Quality Loop'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? 'Nelson 判异与 Cpk 失格可一键带入 8D / 鱼骨图'
                : 'One-click anomaly handoff into 8D & 6M Fishbone'}
            </div>
          </button>

          <button
            onClick={() => onNavigate('oee')}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? 'IE 工具包 (OEE / 线平衡)' : 'IE Toolkit (OEE & Balance)'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? '设备综合效率分解 · LPT 自动排线平衡'
                : 'OEE loss breakdown & LPT precedence line balancing'}
            </div>
          </button>

          <button
            onClick={onOpenDiagnosis}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? '智能诊断与汇总报告' : 'Smart Diagnosis & Reports'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? '一键评估稳定性与能力等级 · 导出 PDF / Excel'
                : 'One-click quality check · Export PDF & Excel'}
            </div>
          </button>

          <button
            onClick={() => onNavigate('live_monitor')}
            className="akia-card-btn flex min-h-[72px] flex-col justify-center rounded-[10px] border border-[#333333] bg-[#1C1C1C] px-4 py-3 text-left hover:border-[#5C5C5C] hover:bg-[#242424]"
          >
            <div className="text-[13px] text-[#EDEDED]">
              {lang === 'zh' ? '实时 SPC 云看板' : 'Live SPC Cloud Dashboard'}
            </div>
            <div className="mt-1 text-[11px] text-[#A3A3A3]">
              {lang === 'zh'
                ? '产线工位拓扑 · 车间大屏 Kiosk 与只读模式'
                : 'Plant topology, TV Kiosk & read-only board'}
            </div>
          </button>
        </section>

        {/* Recent datasets */}
        <section className="mt-6">
          <h2 className="mb-2.5 text-[13px] font-medium text-[#EDEDED]">
            {lang === 'zh' ? '最近数据与工作区' : 'Recent Datasets'}
          </h2>
          {recentItems.length === 0 ? (
            <div className="flex min-h-[72px] items-center justify-center rounded-[10px] border border-dashed border-[#333333] bg-[#1C1C1C] px-5 py-4 text-center text-xs text-[#737373]">
              {lang === 'zh'
                ? '还没有最近记录。导入 Excel/CSV 工作表或加载示例工作区后，会显示在这里。'
                : 'No recent datasets yet. Import an Excel/CSV sheet or load the sample workspace to begin.'}
            </div>
          ) : (
            <div className="space-y-2">
              {recentItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onNavigate('spc')}
                  className="flex min-h-[48px] w-full items-center justify-between gap-4 rounded-lg border border-[#333333] bg-[#1C1C1C] px-4 py-2 text-left transition-colors hover:border-[#5C5C5C] hover:bg-[#242424]"
                >
                  <span className="truncate text-[13px] text-[#EDEDED]">{item.name}</span>
                  <span className="shrink-0 text-[11px] text-[#737373] tabular-nums">
                    {item.meta} · {item.timestamp}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
        {/* Footer documentation & guide link */}
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#262626] pt-4 text-xs text-[#737373]">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="group inline-flex items-center gap-1.5 text-[#A3A3A3] transition-colors hover:text-[#EDEDED]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#8EABEA]" />
              <span className="underline-offset-4 group-hover:underline">
                {lang === 'zh' ? '使用指南' : 'User Guide'}
              </span>
            </button>
            <a
              href="/help/guide.html"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1 text-[11px] text-[#737373] transition-colors hover:text-[#D4D4D4]"
              title={lang === 'zh' ? '在新标签页打开完整 HTML 使用指南' : 'Open full HTML guide in new tab'}
            >
              <span>{lang === 'zh' ? '独立文档 (guide.html)' : 'Standalone HTML (guide.html)'}</span>
              <ExternalLink className="h-3 w-3 opacity-75 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          </div>
          <span className="text-[11px] text-[#666666] tabular-nums">
            AKIA-web v{APP_VERSION} · Apache-2.0
          </span>
        </footer>
      </div>

      <UserGuideModal open={guideOpen} lang={lang} onClose={() => setGuideOpen(false)} />
    </div>
  );
};
