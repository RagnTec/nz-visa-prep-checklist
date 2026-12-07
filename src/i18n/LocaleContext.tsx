import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOCALE, getMessages } from './index';
import type { AvailableLocale, LocaleMessages, ShellUiMessages } from './types';

/** Public browser storage namespace for UI locale preference. */
export const LOCALE_STORAGE_KEY = 'nzVisaPrepChecklist.ui.locale';

export interface LocaleContextValue {
  readonly locale: AvailableLocale;
  readonly setLocale: (next: AvailableLocale) => void;
  readonly messages: LocaleMessages;
  readonly t: <K extends keyof ShellUiMessages>(key: K) => ShellUiMessages[K];
  readonly isFallbackContent: boolean;
}

export function parseStoredLocale(value: unknown): AvailableLocale | null {
  return value === 'zh-CN' || value === 'en' ? value : null;
}

export function readStoredLocale(): AvailableLocale {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return parseStoredLocale(raw) ?? DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function writeStoredLocale(locale: AvailableLocale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

const defaultMessages = getMessages(DEFAULT_LOCALE);

export const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
  readonly initialLocale?: AvailableLocale;
  readonly children: React.ReactNode;
}

export function LocaleProvider({ initialLocale, children }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<AvailableLocale>(
    () => initialLocale ?? readStoredLocale()
  );

  const setLocale = useCallback((next: AvailableLocale) => {
    setLocaleState(next);
    writeStoredLocale(next);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const value = useMemo<LocaleContextValue>(() => {
    const messages = getMessages(locale);
    return {
      locale,
      setLocale,
      messages,
      t: (key) => messages.ui[key],
      isFallbackContent: locale !== 'zh-CN'
    };
  }, [locale, setLocale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/**
 * Ensures a live LocaleProvider exists when App is mounted directly in tests
 * without wrapping in main.tsx, while reusing any ancestor LocaleProvider.
 */
export function EnsureLocaleProvider({ children }: { readonly children: React.ReactNode }) {
  const existing = useContext(LocaleContext);
  if (existing) return <>{children}</>;
  return <LocaleProvider>{children}</LocaleProvider>;
}

export function useI18n(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (ctx) return ctx;
  return {
    locale: DEFAULT_LOCALE,
    setLocale: () => {},
    messages: defaultMessages,
    t: (key) => defaultMessages.ui[key],
    isFallbackContent: false
  };
}
