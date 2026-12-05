import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeMode = 'light' | 'dark';
export type Language = 'it' | 'en';

export const THEME_STORAGE_KEY = 'linkstory_theme';
export const LANGUAGE_STORAGE_KEY = 'linkstory_lang';

interface PreferencesContextValue {
  theme: ThemeMode;
  lang: Language;
  isDark: boolean;
  isEn: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  /** Helper rapido bilingue: tr('Testo Italiano', 'English Text') */
  tr: (itText: string, enText: string) => string;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function readInitialLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === 'en' ? 'en' : 'it';
  } catch {
    return 'it';
  }
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);
  const [lang, setLangState] = useState<Language>(readInitialLang);

  // Sincronizza classe html.dark, attributo data-theme e meta color-scheme/theme-color (evita auto-darkening mobile)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-theme', theme);

    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute('content', theme === 'dark' ? 'dark' : 'only light');
    }
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', theme === 'dark' ? '#0F172A' : '#4A7CE0');
    }

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'it' ? 'en' : 'it'));
  }, []);

  const tr = useCallback(
    (itText: string, enText: string) => (lang === 'en' ? enText : itText),
    [lang]
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      theme,
      lang,
      isDark: theme === 'dark',
      isEn: lang === 'en',
      setTheme,
      toggleTheme,
      setLang,
      toggleLang,
      tr,
    }),
    [theme, lang, setTheme, toggleTheme, setLang, toggleLang, tr]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
};

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences deve essere usato dentro PreferencesProvider');
  }
  return ctx;
}

/**
 * Traduce al volo in inglese i messaggi automatici di sistema salvati in italiano
 * (es. avvisi modifica punteggio e richiesta permesso standard) quando la lingua attiva è EN.
 */
export function localizeSystemChatMessage(
  rawMessage: string,
  kind: string | undefined,
  lang: Language
): string {
  if (lang !== 'en') return rawMessage;

  if (kind === 'score_notice') {
    const sweepMatch = rawMessage.match(
      /^🌟 Bonus En Plein!\s+(.+?)\s+è arrivato 1° in tutti i giochi di oggi e riceve \+(\d+) punti bonus!$/
    );
    if (sweepMatch) {
      const [, targetName, bonusPts] = sweepMatch;
      return `🌟 Clean Sweep Bonus! ${targetName} finished 1st in all games today and earned +${bonusPts} bonus points!`;
    }

    const match = rawMessage.match(
      /^(@\S+)\s+ha modificato il punteggio di\s+(.+?)\s+\((.+?)\)\s+da\s+(\d+)\s+a\s+(\d+)$/
    );
    if (match) {
      const [, handle, targetName, gameName, fromPts, toPts] = match;
      return `${handle} updated ${targetName}'s score (${gameName}) from ${fromPts} to ${toPts}`;
    }
  }

  if (
    kind === 'score_request' &&
    rawMessage ===
      'Richiedo il permesso temporaneo di aggiornare i punteggi del gruppo.'
  ) {
    return 'I request temporary permission to update the group scores.';
  }

  return rawMessage;
}
