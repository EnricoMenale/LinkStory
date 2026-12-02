import React from 'react';
import { Crown } from 'lucide-react';
import { formatPointsLabel } from '../lib/scoring';
import type { LeaderboardRow } from '../types/models';

interface PodiumProps {
  rows: LeaderboardRow[];
  accentColor?: string;
}

interface PodiumSlot {
  row: LeaderboardRow | null;
  place: 1 | 2 | 3;
  medal: string;
  label: string;
  heightClass: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
}

export const Podium: React.FC<PodiumProps> = ({ rows }) => {
  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-queens-border bg-queens-canvas/70 px-6 py-8 text-center">
        <p className="text-sm font-semibold text-queens-ink">
          Nessun giocatore in classifica
        </p>
        <p className="mt-1 text-xs text-queens-muted">
          Aggiungi amici al gruppo per iniziare la sfida quotidiana.
        </p>
      </div>
    );
  }

  const first = rows[0] ?? null;
  const second = rows[1] ?? null;
  const third = rows[2] ?? null;

  const isTied = (row: LeaderboardRow | null, idx: number) => {
    if (!row) return false;
    return rows.some((other, i) => i !== idx && other.points === row.points && row.points > 0);
  };

  // Ordine visivo: 2° (sinistra), 1° (centro rialzato), 3° (destra)
  const slots: PodiumSlot[] = [
    {
      row: second,
      place: 2,
      medal: '🥈',
      label: second ? `${second.rank}° posto${isTied(second, 1) ? ' (pari)' : ''}` : '2° posto',
      heightClass: 'min-h-[126px] sm:min-h-[138px]',
      bgClass: 'bg-gradient-to-b from-queens-skySoft to-white',
      borderClass: 'border-queens-sky/70',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    },
    {
      row: first,
      place: 1,
      medal: '🥇',
      label: first ? `${first.rank}° posto${isTied(first, 0) ? ' (pari)' : ''}` : '1° posto',
      heightClass: 'min-h-[154px] sm:min-h-[168px]',
      bgClass: 'bg-gradient-to-b from-queens-lemonSoft via-queens-peachSoft/50 to-white',
      borderClass: 'border-queens-peach',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    },
    {
      row: third,
      place: 3,
      medal: '🥉',
      label: third ? `${third.rank}° posto${isTied(third, 2) ? ' (pari)' : ''}` : '3° posto',
      heightClass: 'min-h-[110px] sm:min-h-[122px]',
      bgClass: 'bg-gradient-to-b from-queens-sageSoft to-white',
      borderClass: 'border-queens-sage/80',
      badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    },
  ];

  return (
    <section aria-label="Podio Top 3" className="pt-2">
      <div className="grid grid-cols-3 items-end gap-2.5 sm:gap-4">
        {slots.map((slot) => (
          <div
            key={slot.place}
            className={`relative flex flex-col items-center justify-between rounded-2xl border p-3 sm:p-4 text-center shadow-card transition-all ${slot.heightClass} ${slot.bgClass} ${slot.borderClass} ${
              !slot.row ? 'opacity-50' : ''
            }`}
          >
            {slot.place === 1 && slot.row && (
              <span
                className="absolute -top-3 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 shadow-sm"
              >
                <Crown className="h-3 w-3" />
                Leader
              </span>
            )}

            <div className="mt-1 text-2xl sm:text-3xl leading-none" aria-hidden="true">
              {slot.medal}
            </div>

            {slot.row ? (
              <div className="my-2 w-full min-w-0">
                <p
                  className="truncate text-xs sm:text-sm font-bold text-queens-ink"
                  title={slot.row.fullName}
                >
                  {slot.row.fullName}
                </p>
                <p className="mt-0.5 text-[11px] text-queens-muted">
                  {slot.label}
                </p>
              </div>
            ) : (
              <div className="my-2">
                <p className="text-xs font-medium text-queens-muted">—</p>
                <p className="text-[11px] text-queens-muted/80">{slot.label}</p>
              </div>
            )}

            <div
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs sm:text-sm font-extrabold ${slot.badgeClass}`}
            >
              {slot.row ? formatPointsLabel(slot.row.points) : '0 pt'}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
