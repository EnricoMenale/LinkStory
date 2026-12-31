import React from 'react';
import { Crown } from 'lucide-react';
import { ReigningChampionStar } from './ReigningChampionStar';
import { usePreferences } from '../lib/preferences';
import { formatPointsLabel } from '../lib/scoring';
import type { LeaderboardRow } from '../types/models';

interface PodiumProps {
  rows: LeaderboardRow[];
  accentColor?: string;
  reigningPodiumByUserId?: Map<string, 1 | 2 | 3>;
  reigningSeasonNumber?: number;
}

interface PodiumSlot {
  players: LeaderboardRow[];
  place: 1 | 2 | 3;
  medal: string;
  label: string;
  points: number;
  heightClass: string;
  bgClass: string;
  borderClass: string;
  badgeClass: string;
}

export const Podium: React.FC<PodiumProps> = ({
  rows,
  reigningPodiumByUserId,
  reigningSeasonNumber,
}) => {
  const { tr } = usePreferences();

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-queens-border bg-queens-canvas/70 px-6 py-8 text-center">
        <p className="text-sm font-semibold text-queens-ink">
          {tr('Nessun giocatore in classifica', 'No players on the leaderboard')}
        </p>
        <p className="mt-1 text-xs text-queens-muted">
          {tr(
            'Aggiungi amici al gruppo per iniziare la sfida quotidiana.',
            'Invite friends to the group to start the daily challenge.'
          )}
        </p>
      </div>
    );
  }

  const maxPoints = rows[0]?.points ?? 0;

  const getPlayersForStep = (place: 1 | 2 | 3): LeaderboardRow[] => {
    if (maxPoints <= 0) {
      return rows[place - 1] ? [rows[place - 1]] : [];
    }
    return rows.filter((r) => r.rank === place && r.points > 0);
  };

  const firstPlayers = getPlayersForStep(1);
  const secondPlayers = getPlayersForStep(2);
  const thirdPlayers = getPlayersForStep(3);

  const tiedSuffix = tr(' (parimerito)', ' (tied)');

  // Ordine visivo: 2° (sinistra), 1° (centro rialzato), 3° (destra)
  const slots: PodiumSlot[] = [
    {
      players: secondPlayers,
      place: 2,
      medal: '🥈',
      label: `${tr('2° posto', '2nd place')}${
        secondPlayers.length > 1 && maxPoints > 0 ? tiedSuffix : ''
      }`,
      points: secondPlayers[0]?.points ?? 0,
      heightClass: 'min-h-[126px] sm:min-h-[138px]',
      bgClass: 'bg-gradient-to-b from-queens-skySoft to-white',
      borderClass: 'border-queens-sky/70',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    },
    {
      players: firstPlayers,
      place: 1,
      medal: '🥇',
      label: `${tr('1° posto', '1st place')}${
        firstPlayers.length > 1 && maxPoints > 0 ? tiedSuffix : ''
      }`,
      points: firstPlayers[0]?.points ?? 0,
      heightClass: 'min-h-[154px] sm:min-h-[168px]',
      bgClass: 'bg-gradient-to-b from-queens-lemonSoft via-queens-peachSoft/50 to-white',
      borderClass: 'border-queens-peach',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    },
    {
      players: thirdPlayers,
      place: 3,
      medal: '🥉',
      label: `${tr('3° posto', '3rd place')}${
        thirdPlayers.length > 1 && maxPoints > 0 ? tiedSuffix : ''
      }`,
      points: thirdPlayers[0]?.points ?? 0,
      heightClass: 'min-h-[110px] sm:min-h-[122px]',
      bgClass: 'bg-gradient-to-b from-queens-sageSoft to-white',
      borderClass: 'border-queens-sage/80',
      badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    },
  ];

  return (
    <section aria-label={tr('Podio Top 3', 'Top 3 Podium')} className="pt-2">
      <div className="grid grid-cols-3 items-end gap-2.5 sm:gap-4">
        {slots.map((slot) => (
          <div
            key={slot.place}
            className={`relative flex flex-col items-center justify-between rounded-2xl border p-3 sm:p-4 text-center shadow-card transition-all ${slot.heightClass} ${slot.bgClass} ${slot.borderClass} ${
              slot.players.length === 0 ? 'opacity-50' : ''
            }`}
          >
            {slot.place === 1 && slot.players.length > 0 && maxPoints > 0 && (
              <span
                className="absolute -top-3 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 shadow-sm"
              >
                <Crown className="h-3 w-3" />
                {slot.players.length > 1 ? 'Co-Leader' : 'Leader'}
              </span>
            )}

            <div className="mt-1 text-2xl sm:text-3xl leading-none" aria-hidden="true">
              {slot.medal}
            </div>

            {slot.players.length > 0 ? (
              <div className="my-2 w-full min-w-0 space-y-0.5">
                {slot.players.map((p) => (
                  <p
                    key={p.user.id}
                    className="flex items-center justify-center gap-1 text-xs sm:text-sm font-bold text-queens-ink"
                    title={p.fullName}
                  >
                    <span className="truncate">{p.fullName}</span>
                    {reigningPodiumByUserId?.get(p.user.id) && (
                      <ReigningChampionStar
                        place={reigningPodiumByUserId.get(p.user.id)}
                        seasonNumber={reigningSeasonNumber}
                        interactive
                      />
                    )}
                  </p>
                ))}
                <p className="pt-0.5 text-[11px] text-queens-muted">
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
              {slot.players.length > 0 ? formatPointsLabel(slot.points) : '0 pt'}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
