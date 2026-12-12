import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '../hooks/useTheme';

interface ThemeSwitcherProps {
  preference: ThemePreference;
  onChange: (next: ThemePreference) => void;
  lang: 'zh' | 'en';
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ preference, onChange, lang }) => {
  const options: { id: ThemePreference; icon: React.ReactNode; labelZh: string; labelEn: string }[] = [
    { id: 'dark', icon: <Moon className="h-3 w-3" />, labelZh: '深色', labelEn: 'Dark' },
    { id: 'light', icon: <Sun className="h-3 w-3" />, labelZh: '浅色', labelEn: 'Light' },
    { id: 'system', icon: <Monitor className="h-3 w-3" />, labelZh: '跟随系统', labelEn: 'System' },
  ];

  return (
    <div
      className="flex shrink-0 items-center gap-0.5 rounded-lg border border-[#333333] bg-[#141414] p-0.5"
      role="radiogroup"
      aria-label={lang === 'zh' ? '界面主题风格' : 'Interface Theme'}
    >
      {options.map((opt) => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            title={lang === 'zh' ? `切换为${opt.labelZh}面板` : `Switch to ${opt.labelEn} theme`}
            className={`flex items-center gap-1 rounded-[5px] px-1.5 py-1 text-[11px] font-medium transition-colors ${
              active
                ? 'bg-[#2A2A2A] text-[#EDEDED]'
                : 'text-[#737373] hover:text-[#EDEDED]'
            }`}
          >
            {opt.icon}
            <span className="hidden 2xl:inline">{lang === 'zh' ? opt.labelZh : opt.labelEn}</span>
          </button>
        );
      })}
    </div>
  );
};
