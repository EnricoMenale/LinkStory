import React from 'react';
import { usePreferences } from '../lib/preferences';

interface PreferenceTogglesProps {
  className?: string;
}

/**
 * Coppia di pulsanti toggle compatti e consistenti tra Login e Home:
 * 1) Tema Light (☀️) <-> Dark (🌙)
 * 2) Lingua Italiano (🇮🇹) <-> English US (🇺🇸)
 */
export const PreferenceToggles: React.FC<PreferenceTogglesProps> = ({
  className = '',
}) => {
  const { theme, lang, toggleTheme, toggleLang, tr } = usePreferences();

  return (
    <div className={`inline-flex items-center gap-1.5 ${className}`}>
      {/* Toggle Tema Light / Dark */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={tr(
          `Tema: ${theme === 'light' ? 'Light' : 'Dark'} (clicca per cambiare)`,
          `Theme: ${theme === 'light' ? 'Light' : 'Dark'} (click to switch)`
        )}
        title={tr(
          theme === 'light'
            ? 'Passa alla modalità Dark 🌙'
            : 'Passa alla modalità Light ☀️',
          theme === 'light'
            ? 'Switch to Dark mode 🌙'
            : 'Switch to Light mode ☀️'
        )}
        className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-queens-canvas p-0.5 text-xs font-semibold transition hover:border-queens-sky"
      >
        <span
          className={`inline-flex items-center justify-center rounded-lg px-1.5 py-1 text-xs leading-none transition ${
            theme === 'light'
              ? 'bg-white text-queens-ink shadow-sm'
              : 'text-queens-muted opacity-65'
          }`}
        >
          ☀️
        </span>
        <span
          className={`inline-flex items-center justify-center rounded-lg px-1.5 py-1 text-xs leading-none transition ${
            theme === 'dark'
              ? 'bg-queens-skySoft text-queens-skyDeep shadow-sm'
              : 'text-queens-muted opacity-65'
          }`}
        >
          🌙
        </span>
      </button>

      {/* Toggle Lingua Italiano 🇮🇹 / English 🇺🇸 */}
      <button
        type="button"
        onClick={toggleLang}
        aria-label={tr(
          `Lingua: ${lang === 'it' ? 'Italiano' : 'English'} (clicca per cambiare)`,
          `Language: ${lang === 'it' ? 'Italiano' : 'English'} (click to switch)`
        )}
        title={tr(
          lang === 'it' ? 'Switch to English 🇺🇸' : 'Passa a Italiano 🇮🇹',
          lang === 'it' ? 'Switch to English 🇺🇸' : 'Switch to Italian 🇮🇹'
        )}
        className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-queens-canvas p-0.5 text-xs font-semibold transition hover:border-queens-sky"
      >
        <span
          className={`inline-flex items-center justify-center rounded-lg px-1.5 py-1 text-xs leading-none transition ${
            lang === 'it'
              ? 'bg-white text-queens-ink shadow-sm'
              : 'text-queens-muted opacity-65'
          }`}
        >
          🇮🇹
        </span>
        <span
          className={`inline-flex items-center justify-center rounded-lg px-1.5 py-1 text-xs leading-none transition ${
            lang === 'en'
              ? 'bg-queens-skySoft text-queens-skyDeep shadow-sm'
              : 'text-queens-muted opacity-65'
          }`}
        >
          🇺🇸
        </span>
      </button>
    </div>
  );
};
