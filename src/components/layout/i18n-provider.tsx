"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  UI_COPY,
  getLocaleIntlTag,
  normalizeLocale,
  type Locale,
  type UiDictionary,
} from "@/lib/i18n";

interface I18nContextValue {
  locale: Locale;
  intlTag: string;
  setLocale: (nextLocale: Locale) => void;
  t: UiDictionary;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function persistLocaleCookie(locale: Locale) {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.lang = locale === "en" ? "en" : "id";
}

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  initialLocale?: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => normalizeLocale(initialLocale));

  useEffect(() => {
    persistLocaleCookie(locale);
  }, [locale]);

  const setLocale = useCallback((nextLocale: Locale) => {
    const clean = normalizeLocale(nextLocale);
    setLocaleState(clean);
    persistLocaleCookie(clean);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      intlTag: getLocaleIntlTag(locale),
      setLocale,
      t: UI_COPY[locale],
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: DEFAULT_LOCALE,
      intlTag: getLocaleIntlTag(DEFAULT_LOCALE),
      setLocale: () => {},
      t: UI_COPY[DEFAULT_LOCALE],
    };
  }
  return ctx;
}
