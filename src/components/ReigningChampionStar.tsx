import React, { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { usePreferences } from '../lib/preferences';

interface ReigningChampionStarProps {
  /** 1 = Oro (Campione in carica), 2 = Argento (2° classificato), 3 = Bronzo (3° classificato) */
  place?: 1 | 2 | 3;
  seasonNumber?: number;
  className?: string;
  /** Se true (es. su Podio e Classifiche), cliccando sulla stella appare una nuvoletta */
  interactive?: boolean;
}

export const ReigningChampionStar: React.FC<ReigningChampionStarProps> = ({
  place = 1,
  seasonNumber,
  className = 'h-3.5 w-3.5',
  interactive = false,
}) => {
  const { tr } = usePreferences();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);

  const shortLabel =
    place === 1
      ? tr('Campione in carica', 'Reigning Champion')
      : place === 2
      ? tr('2° stagione precedente', '2nd last season')
      : tr('3° stagione precedente', '3rd last season');

  const fullLabel = seasonNumber
    ? place === 1
      ? tr(
          `Campione in carica (Stagione ${seasonNumber})`,
          `Reigning Champion (Season ${seasonNumber})`
        )
      : place === 2
      ? tr(
          `2° classificato (Stagione ${seasonNumber})`,
          `2nd place (Season ${seasonNumber})`
        )
      : tr(
          `3° classificato (Stagione ${seasonNumber})`,
          `3rd place (Season ${seasonNumber})`
        )
    : shortLabel;

  const starColorClass =
    place === 1
      ? 'fill-amber-400 text-amber-500 dark:fill-amber-300 dark:text-amber-400'
      : place === 2
      ? 'fill-slate-300 text-slate-500 dark:fill-slate-300 dark:text-slate-400'
      : 'fill-orange-400 text-amber-800 dark:fill-orange-400 dark:text-orange-300';

  const ringColorClass =
    place === 1
      ? 'focus:ring-amber-300'
      : place === 2
      ? 'focus:ring-slate-300'
      : 'focus:ring-orange-300';

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!interactive) {
    return (
      <span
        title={fullLabel}
        aria-label={fullLabel}
        className="inline-flex shrink-0 items-center"
      >
        <Star className={`${className} ${starColorClass}`} />
      </span>
    );
  }

  return (
    <span ref={wrapperRef} className="relative inline-flex shrink-0 items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={fullLabel}
        aria-label={fullLabel}
        aria-expanded={open}
        className={`inline-flex items-center justify-center rounded-full p-0.5 transition hover:scale-110 focus:outline-none focus:ring-2 ${ringColorClass}`}
      >
        <Star className={`${className} ${starColorClass}`} />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-slate-300/90 bg-slate-100/95 px-3 py-1.5 text-[11px] font-bold text-slate-800 shadow-md backdrop-blur-sm dark:border-slate-600 dark:bg-slate-800/95 dark:text-slate-100"
        >
          {shortLabel}
          {seasonNumber ? (
            <span className="ml-1 font-semibold text-slate-500 dark:text-slate-400">
              · S{seasonNumber}
            </span>
          ) : null}
          {/* Freccetta del fumetto */}
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-full -mt-1.5 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-slate-300/90 bg-slate-100/95 dark:border-slate-600 dark:bg-slate-800/95"
          />
        </span>
      )}
    </span>
  );
};
