import { useEffect, useState } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'akia_web_theme_v1';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    } catch {
      // ignore storage restrictions
    }
    return 'dark';
  });

  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    setSystemTheme(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    document.documentElement.style.colorScheme = resolvedTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'light' ? '#F5F6F8' : '#141414');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // ignore storage restrictions
    }
  }, [preference, resolvedTheme]);

  const cycleTheme = () => {
    setPreference((prev) => (prev === 'dark' ? 'light' : prev === 'light' ? 'system' : 'dark'));
  };

  return {
    preference,
    resolvedTheme,
    setPreference,
    cycleTheme,
  };
}

function readDocumentTheme(): ResolvedTheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/**
 * Reactive reader for the active resolved theme (`dark` | `light`),
 * allowing Canvas chart components to re-render immediately on theme switch.
 */
export function useResolvedTheme(): ResolvedTheme {
  const [theme, setTheme] = useState<ResolvedTheme>(() => readDocumentTheme());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setTheme(readDocumentTheme());
    sync();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return theme;
}

export interface ChartPalette {
  isLight: boolean;
  bg: string;
  surface: string;
  grid: string;
  axis: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentMuted: string;
  ok: string;
  warn: string;
  warnBright: string;
  bad: string;
  spec: string;
  crosshair: string;
  dotOutline: string;
  mutedBar: string;
  rib: string;
  subRib: string;
  tagBg: string;
  tagBorder: string;
  headBg: string;
  oosShade: string;
}

export function getChartPalette(theme: ResolvedTheme): ChartPalette {
  if (theme === 'light') {
    return {
      isLight: true,
      bg: '#FAFBFD',
      surface: '#FFFFFF',
      grid: '#E5E9F0',
      axis: '#CBD5E1',
      textPrimary: '#171A21',
      textSecondary: '#4B5563',
      textMuted: '#64748B',
      accent: '#3B60CC',
      accentSoft: '#2E52BA',
      accentMuted: '#6C8CE5',
      ok: '#15803D',
      warn: '#B45309',
      warnBright: '#C27803',
      bad: '#DC2626',
      spec: '#9A3A62',
      crosshair: 'rgba(23, 26, 33, 0.28)',
      dotOutline: '#FFFFFF',
      mutedBar: '#CBD5E1',
      rib: '#94A3B8',
      subRib: '#CBD5E1',
      tagBg: '#FFFFFF',
      tagBorder: '#CBD5E1',
      headBg: '#F1F5F9',
      oosShade: 'rgba(220, 38, 38, 0.06)',
    };
  }
  return {
    isLight: false,
    bg: '#141414',
    surface: '#181818',
    grid: '#242424',
    axis: '#333333',
    textPrimary: '#EDEDED',
    textSecondary: '#A3A3A3',
    textMuted: '#737373',
    accent: '#4F73DC',
    accentSoft: '#8EABEA',
    accentMuted: '#3B518B',
    ok: '#3E9B68',
    warn: '#C4922A',
    warnBright: '#E5B85C',
    bad: '#E00000',
    spec: '#9A3A62',
    crosshair: 'rgba(237, 237, 237, 0.35)',
    dotOutline: 'rgba(255, 255, 255, 0.85)',
    mutedBar: '#333333',
    rib: '#4A4A4A',
    subRib: '#333333',
    tagBg: '#202020',
    tagBorder: '#383838',
    headBg: '#242424',
    oosShade: 'rgba(224, 0, 0, 0.06)',
  };
}

