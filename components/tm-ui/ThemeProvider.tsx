'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AccentColor,
  AppearanceSettings,
  ContentWidthMode,
  FontScale,
  MobileHandMode,
  PanelRadius,
  ResolvedTheme,
  SidebarMode,
  ThemeMode,
  UiDensity,
} from './types';

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  theme: 'dark',
  accent: 'indigo',
  density: 'comfortable',
  fontScale: 'md',
  radius: 'default',
  glassEffects: true,
  reduceMotion: false,
  sidebarMode: 'expanded',
  contentWidth: 'wide',
  mobileHandMode: 'left',
};

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  appearance: AppearanceSettings;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  cycleSidebarMode: () => void;
  updateAppearance: (patch: Partial<AppearanceSettings>) => void;
  resetAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const APPEARANCE_STORAGE_KEY = 'tm-admin-appearance';
const LEGACY_THEME_KEY = 'tm-admin-theme';

const VALID_THEMES: ThemeMode[] = ['dark', 'light', 'system'];
const VALID_ACCENTS: AccentColor[] = ['indigo', 'blue', 'emerald', 'violet', 'amber', 'rose'];
const VALID_DENSITIES: UiDensity[] = ['compact', 'comfortable', 'spacious'];
const VALID_SCALES: FontScale[] = ['sm', 'md', 'lg'];
const VALID_RADII: PanelRadius[] = ['sharp', 'default', 'rounded'];
const VALID_SIDEBAR_MODES: SidebarMode[] = ['expanded', 'rail', 'hidden'];
const VALID_CONTENT_WIDTHS: ContentWidthMode[] = ['standard', 'wide', 'full'];
const VALID_MOBILE_HANDS: MobileHandMode[] = ['left', 'right'];

const CONTENT_WIDTH_VARS: Record<ContentWidthMode, { page: string; prose: string }> = {
  standard: { page: '1280px', prose: '1024px' },
  wide: { page: '1800px', prose: '1280px' },
  full: { page: '100%', prose: '100%' },
};

function parseStoredAppearance(): AppearanceSettings {
  if (typeof window === 'undefined') return DEFAULT_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
      return {
        theme: VALID_THEMES.includes(parsed.theme as ThemeMode)
          ? (parsed.theme as ThemeMode)
          : DEFAULT_APPEARANCE.theme,
        accent: VALID_ACCENTS.includes(parsed.accent as AccentColor)
          ? (parsed.accent as AccentColor)
          : DEFAULT_APPEARANCE.accent,
        density: VALID_DENSITIES.includes(parsed.density as UiDensity)
          ? (parsed.density as UiDensity)
          : DEFAULT_APPEARANCE.density,
        fontScale: VALID_SCALES.includes(parsed.fontScale as FontScale)
          ? (parsed.fontScale as FontScale)
          : DEFAULT_APPEARANCE.fontScale,
        radius: VALID_RADII.includes(parsed.radius as PanelRadius)
          ? (parsed.radius as PanelRadius)
          : DEFAULT_APPEARANCE.radius,
        glassEffects:
          typeof parsed.glassEffects === 'boolean'
            ? parsed.glassEffects
            : DEFAULT_APPEARANCE.glassEffects,
        reduceMotion:
          typeof parsed.reduceMotion === 'boolean'
            ? parsed.reduceMotion
            : DEFAULT_APPEARANCE.reduceMotion,
        sidebarMode: VALID_SIDEBAR_MODES.includes(parsed.sidebarMode as SidebarMode)
          ? (parsed.sidebarMode as SidebarMode)
          : DEFAULT_APPEARANCE.sidebarMode,
        contentWidth: VALID_CONTENT_WIDTHS.includes(parsed.contentWidth as ContentWidthMode)
          ? (parsed.contentWidth as ContentWidthMode)
          : DEFAULT_APPEARANCE.contentWidth,
        mobileHandMode: VALID_MOBILE_HANDS.includes(parsed.mobileHandMode as MobileHandMode)
          ? (parsed.mobileHandMode as MobileHandMode)
          : DEFAULT_APPEARANCE.mobileHandMode,
      };
    }
    const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'light' || legacy === 'dark') {
      return { ...DEFAULT_APPEARANCE, theme: legacy };
    }
  } catch {
    // Ignore malformed storage
  }
  return DEFAULT_APPEARANCE;
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyAppearanceToDom(settings: AppearanceSettings, resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.dataset.accent = settings.accent;
  root.dataset.density = settings.density;
  root.dataset.fontScale = settings.fontScale;
  root.dataset.radius = settings.radius;
  root.dataset.glass = settings.glassEffects ? 'on' : 'off';
  root.dataset.reduceMotion = settings.reduceMotion ? 'true' : 'false';
  root.dataset.contentWidth = settings.contentWidth;
  root.dataset.mobileHand = settings.mobileHandMode;
  const widthSpec = CONTENT_WIDTH_VARS[settings.contentWidth] ?? CONTENT_WIDTH_VARS.wide;
  root.style.setProperty('--tm-page-max-w', widthSpec.page);
  root.style.setProperty('--tm-prose-max-w', widthSpec.prose);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<AppearanceSettings>(DEFAULT_APPEARANCE);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>('dark');

  // Hydrate saved preferences once on client mount
  useEffect(() => {
    const stored = parseStoredAppearance();
    const sys = getSystemTheme();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAppearance(stored);
    setSystemTheme(sys);
  }, []);

  // Listen for OS dark/light preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    appearance.theme === 'system' ? systemTheme : appearance.theme;

  useEffect(() => {
    applyAppearanceToDom(appearance, resolvedTheme);
  }, [appearance, resolvedTheme]);

  // Cross-tab sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === APPEARANCE_STORAGE_KEY || e.key === LEGACY_THEME_KEY) {
        setAppearance(parseStoredAppearance());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persist = useCallback((next: AppearanceSettings) => {
    try {
      window.localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(next));
      window.localStorage.setItem(LEGACY_THEME_KEY, next.theme);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateAppearance = useCallback(
    (patch: Partial<AppearanceSettings>) => {
      setAppearance((prev) => {
        const next = { ...prev, ...patch };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setTheme = useCallback(
    (next: ThemeMode) => {
      updateAppearance({ theme: next });
    },
    [updateAppearance]
  );

  const toggleTheme = useCallback(() => {
    updateAppearance({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' });
  }, [resolvedTheme, updateAppearance]);

  const cycleSidebarMode = useCallback(() => {
    setAppearance((prev) => {
      const order: SidebarMode[] = ['expanded', 'rail', 'hidden'];
      const nextMode = order[(order.indexOf(prev.sidebarMode) + 1) % order.length];
      const next = { ...prev, sidebarMode: nextMode };
      persist(next);
      return next;
    });
  }, [persist]);

  const resetAppearance = useCallback(() => {
    setAppearance(DEFAULT_APPEARANCE);
    persist(DEFAULT_APPEARANCE);
  }, [persist]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: appearance.theme,
      resolvedTheme,
      appearance,
      setTheme,
      toggleTheme,
      cycleSidebarMode,
      updateAppearance,
      resetAppearance,
    }),
    [
      appearance,
      resolvedTheme,
      setTheme,
      toggleTheme,
      cycleSidebarMode,
      updateAppearance,
      resetAppearance,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
