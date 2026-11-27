'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_CONTENT_LANGUAGES,
  UI_MESSAGES,
  type ContentLanguage,
  type MessageKey,
  type UiLocale,
} from '@/lib/i18n/messages';

interface I18nContextValue {
  locale: UiLocale;
  setLocale: (next: UiLocale) => void;
  t: (key: MessageKey) => string;
  contentLanguages: ContentLanguage[];
  enabledLanguages: ContentLanguage[];
  defaultContentLocale: string;
  addContentLanguage: (lang: { code: string; name: string; nativeName: string }) => Promise<boolean>;
  toggleContentLanguage: (code: string) => Promise<void>;
  setDefaultContentLanguage: (code: string) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<UiLocale>('vi');
  const [contentLanguages, setContentLanguages] = useState<ContentLanguage[]>(
    DEFAULT_CONTENT_LANGUAGES
  );
  const [dbConnected, setDbConnected] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/languages')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.connected) {
          setDbConnected(true);
          if (Array.isArray(data.items) && data.items.length > 0) {
            setContentLanguages(data.items);
          }
        }
      })
      .catch(() => {
        // Stay on default languages if API is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocale = useCallback((next: UiLocale) => {
    setLocaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  }, []);

  const t = useCallback(
    (key: MessageKey): string => {
      return UI_MESSAGES[locale][key] ?? UI_MESSAGES.vi[key] ?? key;
    },
    [locale]
  );

  const addContentLanguage = useCallback(
    async (lang: { code: string; name: string; nativeName: string }): Promise<boolean> => {
      const normalized = lang.code.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (!normalized) return false;
      if (contentLanguages.some((l) => l.code === normalized)) return false;

      const payload = {
        code: normalized,
        name: lang.name.trim() || normalized.toUpperCase(),
        nativeName: lang.nativeName.trim() || lang.name.trim() || normalized.toUpperCase(),
      };

      if (dbConnected) {
        try {
          const res = await apiFetch('/api/languages', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!res.ok) return false;
          const data = await res.json();
          if (data?.item) {
            setContentLanguages((prev) => [...prev, data.item]);
            return true;
          }
        } catch {
          return false;
        }
      }

      setContentLanguages((prev) => [
        ...prev,
        { ...payload, enabled: true, isDefault: false },
      ]);
      return true;
    },
    [contentLanguages, dbConnected]
  );

  const toggleContentLanguage = useCallback(
    async (code: string) => {
      const target = contentLanguages.find((l) => l.code === code);
      if (!target || target.isDefault) return;
      const nextEnabled = !target.enabled;

      setContentLanguages((prev) =>
        prev.map((l) => (l.code === code ? { ...l, enabled: nextEnabled } : l))
      );

      if (dbConnected) {
        try {
          await apiFetch(`/api/languages/${encodeURIComponent(code)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: nextEnabled }),
          });
        } catch {
          // Ignore network error
        }
      }
    },
    [contentLanguages, dbConnected]
  );

  const setDefaultContentLanguage = useCallback(
    async (code: string) => {
      setContentLanguages((prev) =>
        prev.map((l) => ({
          ...l,
          isDefault: l.code === code,
          enabled: l.code === code ? true : l.enabled,
        }))
      );

      if (dbConnected) {
        try {
          await apiFetch(`/api/languages/${encodeURIComponent(code)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isDefault: true }),
          });
        } catch {
          // Ignore network error
        }
      }
    },
    [dbConnected]
  );

  const enabledLanguages = useMemo(
    () => contentLanguages.filter((l) => l.enabled),
    [contentLanguages]
  );

  const defaultContentLocale = useMemo(
    () => contentLanguages.find((l) => l.isDefault)?.code ?? 'vi',
    [contentLanguages]
  );

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t,
      contentLanguages,
      enabledLanguages,
      defaultContentLocale,
      addContentLanguage,
      toggleContentLanguage,
      setDefaultContentLanguage,
    }),
    [
      locale,
      setLocale,
      t,
      contentLanguages,
      enabledLanguages,
      defaultContentLocale,
      addContentLanguage,
      toggleContentLanguage,
      setDefaultContentLanguage,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}
