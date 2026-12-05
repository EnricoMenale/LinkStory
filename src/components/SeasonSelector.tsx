import React, { useEffect, useState } from 'react';
import { Archive, CalendarDays, Check, ChevronDown } from 'lucide-react';
import { usePreferences } from '../lib/preferences';
import type { Season } from '../types/models';

interface SeasonSelectorProps {
  seasons: Season[];
  selectedSeason: number;
  currentSeasonNumber: number;
  onSelectSeason: (seasonNumber: number) => void;
}

export const SeasonSelector: React.FC<SeasonSelectorProps> = ({
  seasons,
  selectedSeason,
  currentSeasonNumber,
  onSelectSeason,
}) => {
  const { tr } = usePreferences();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleOutside = () => setOpen(false);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('click', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const sortedDesc = [...seasons].sort((a, b) => b.number - a.number);
  const effectiveSeasons: Season[] =
    sortedDesc.length > 0
      ? sortedDesc
      : [
          {
            number: currentSeasonNumber,
            status: 'active',
            startedAt: new Date().toISOString(),
          },
        ];

  const isViewingPast = selectedSeason < currentSeasonNumber;

  const buttonLabel = isViewingPast
    ? tr(
        `Stagione ${selectedSeason} (conclusa)`,
        `Season ${selectedSeason} (ended)`
      )
    : tr(
        `Stagione ${selectedSeason} (attuale)`,
        `Season ${selectedSeason} (current)`
      );

  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={tr('Seleziona stagione', 'Select season')}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
          isViewingPast
            ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-500/60 dark:bg-amber-950/85 dark:text-amber-100'
            : 'border-queens-sky/70 bg-queens-skySoft text-queens-skyDeep hover:bg-queens-sky/40'
        }`}
      >
        {isViewingPast ? (
          <Archive className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="whitespace-nowrap">{buttonLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={tr('Storico stagioni', 'Season history')}
          className="absolute right-0 top-full z-40 mt-1.5 min-w-[200px] rounded-2xl border border-queens-border bg-white p-1.5 shadow-soft"
        >
          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-queens-muted">
            {tr('Storico Stagioni', 'Seasons History')}
          </p>
          <div className="max-h-56 space-y-0.5 overflow-y-auto ls-scroll">
            {effectiveSeasons.map((s) => {
              const isCurrent = s.number === currentSeasonNumber;
              const isSelected = s.number === selectedSeason;
              const itemLabel = isCurrent
                ? tr(
                    `Stagione ${s.number} (attuale)`,
                    `Season ${s.number} (current)`
                  )
                : tr(
                    `Stagione ${s.number} (conclusa)`,
                    `Season ${s.number} (ended)`
                  );

              return (
                <button
                  key={s.number}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectSeason(s.number);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-queens-skySoft text-queens-skyDeep font-bold'
                      : 'text-queens-ink hover:bg-queens-canvas'
                  }`}
                >
                  <span>{itemLabel}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
