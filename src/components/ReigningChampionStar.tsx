import React, { useEffect, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import { usePreferences } from '../lib/preferences';

interface ReigningChampionStarProps {
  seasonNumber?: number;
  className?: string;
  /** Se true (es. su Podio e Classifiche), cliccando sulla stella appare una nuvoletta "Campione in carica" */
  interactive?: boolean;
}

export const ReigningChampionStar: React.FC<ReigningChampionStarProps> = ({
  seasonNumber,
  className = 'h-3.5 w-3.5',
  interactive = false,
}) => {
  const { tr } = usePreferences();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);

  const shortLabel = tr('Campione in carica', 'Reigning Champion');
  const fullLabel = seasonNumber
    ? tr(
        `Campione in carica (Stagione ${seasonNumber})`,
        `Reigning Champion (Season ${seasonNumber})`
      )
    : shortLabel;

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
        className="inline-flex shrink-0 items-center text-amber-500 dark:text-amber-400"
      >
        <Star
          className={`${className} fill-amber-400 text-amber-500 dark:fill-amber-300 dark:text-amber-400`}
        />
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
        className="inline-flex items-center justify-center rounded-full p-0.5 text-amber-500 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-300 dark:text-amber-400"
      >
        <Star
          className={`${className} fill-amber-400 text-amber-500 dark:fill-amber-300 dark:text-amber-400`}
        />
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
