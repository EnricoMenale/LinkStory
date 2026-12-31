import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Sparkles, Swords } from 'lucide-react';
import { PlayerRadarChart } from './PlayerRadarChart';
import { ReigningChampionStar } from './ReigningChampionStar';
import { getDisplayName } from '../lib/constants';
import { usePreferences } from '../lib/preferences';
import {
  computeHeadToHead,
  computePlayerRadarProfile,
  computeSpeedStats,
  type BuildTimelineParams,
} from '../lib/analytics';
import { formatDurationSeconds, getPlayableMembers } from '../lib/scoring';
import type { User } from '../types/models';

interface HeadToHeadViewProps {
  currentUser: User;
  timelineParams: BuildTimelineParams;
  daysFirstOverall: Record<string, number>;
  reigningPodiumByUserId?: Map<string, 1 | 2 | 3>;
  reigningSeasonNumber?: number;
}

export const HeadToHeadView: React.FC<HeadToHeadViewProps> = ({
  currentUser,
  timelineParams,
  daysFirstOverall,
  reigningPodiumByUserId,
  reigningSeasonNumber,
}) => {
  const { lang, tr } = usePreferences();
  const playable = useMemo(
    () => getPlayableMembers(timelineParams.members),
    [timelineParams.members]
  );

  const [userAId, setUserAId] = useState<string>('');
  const [userBId, setUserBId] = useState<string>('');

  useEffect(() => {
    if (playable.length === 0) return;
    const validIds = new Set(playable.map((u) => u.id));
    let nextA = validIds.has(userAId)
      ? userAId
      : validIds.has(currentUser.id)
      ? currentUser.id
      : playable[0].id;

    let nextB =
      validIds.has(userBId) && userBId !== nextA
        ? userBId
        : playable.find((u) => u.id !== nextA)?.id ?? nextA;

    if (nextA !== userAId) setUserAId(nextA);
    if (nextB !== userBId) setUserBId(nextB);
  }, [playable, currentUser.id, userAId, userBId]);

  if (playable.length < 2) {
    return (
      <div className="rounded-2xl border border-dashed border-queens-border bg-queens-canvas/60 px-6 py-10 text-center">
        <Swords className="mx-auto h-7 w-7 text-queens-lavenderDeep" />
        <p className="mt-2 text-sm font-bold text-queens-ink">
          {tr(
            'Invita almeno un amico nel gruppo per sbloccare il Testa a Testa 1 contro 1!',
            'Invite at least one friend to the group to unlock 1-vs-1 Head-to-Head!'
          )}
        </p>
      </div>
    );
  }

  const userA = playable.find((u) => u.id === userAId) ?? playable[0];
  const userB =
    playable.find((u) => u.id === userBId) ??
    playable.find((u) => u.id !== userA.id) ??
    playable[0];

  const comparison = computeHeadToHead(
    userA,
    userB,
    timelineParams,
    daysFirstOverall
  );

  const profileA = computePlayerRadarProfile(
    userA,
    timelineParams.members,
    timelineParams.games,
    timelineParams.scores,
    timelineParams.bonusScores
  );
  const profileB = computePlayerRadarProfile(
    userB,
    timelineParams.members,
    timelineParams.games,
    timelineParams.scores,
    timelineParams.bonusScores
  );

  const speedStats = computeSpeedStats(
    timelineParams.members,
    timelineParams.games,
    timelineParams.timeEntries ?? []
  );
  const speedA = speedStats.playerSummaries.find((p) => p.user.id === userA.id);
  const speedB = speedStats.playerSummaries.find((p) => p.user.id === userB.id);

  const swapPlayers = () => {
    setUserAId(userB.id);
    setUserBId(userA.id);
  };

  return (
    <section
      aria-label={tr('Testa a Testa 1 contro 1', '1-vs-1 Head-to-Head')}
      className="space-y-5"
    >
      {/* Selettori Giocatore A vs Giocatore B */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-queens-border bg-queens-canvas/70 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div>
          <label
            htmlFor="h2h-player-a"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400"
          >
            {tr('Sfidante 1', 'Challenger 1')}
          </label>
          <select
            id="h2h-player-a"
            value={userA.id}
            onChange={(e) => {
              const val = e.target.value;
              if (val === userB.id) setUserBId(userA.id);
              setUserAId(val);
            }}
            className="w-full rounded-xl border border-sky-400/70 bg-white px-3 py-2 text-sm font-bold text-queens-ink outline-none"
          >
            {playable.map((u) => (
              <option key={`a-${u.id}`} value={u.id}>
                {getDisplayName(u)} (@{u.username})
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-center pt-2 sm:pt-5">
          <button
            type="button"
            onClick={swapPlayers}
            title={tr('Inverti giocatori', 'Swap players')}
            aria-label={tr('Inverti giocatori', 'Swap players')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-queens-border bg-white text-queens-muted shadow-sm transition hover:border-queens-sky hover:text-queens-skyDeep"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
        </div>

        <div>
          <label
            htmlFor="h2h-player-b"
            className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400"
          >
            {tr('Sfidante 2', 'Challenger 2')}
          </label>
          <select
            id="h2h-player-b"
            value={userB.id}
            onChange={(e) => {
              const val = e.target.value;
              if (val === userA.id) setUserAId(userB.id);
              setUserBId(val);
            }}
            className="w-full rounded-xl border border-amber-400/70 bg-white px-3 py-2 text-sm font-bold text-queens-ink outline-none"
          >
            {playable.map((u) => (
              <option key={`b-${u.id}`} value={u.id}>
                {getDisplayName(u)} (@{u.username})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Archetipi + Radar Sovrapposto */}
      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-queens-border bg-white p-4 shadow-sm md:grid-cols-[1fr_270px_1fr] md:items-center">
        <div className="rounded-xl border border-sky-300/60 bg-sky-50/65 p-3.5 dark:border-sky-500/40 dark:bg-sky-950/45">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{tr('Archetipo', 'Archetype')}</span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-sm font-extrabold text-queens-ink">
            <span>{comparison.nameA}</span>
            {reigningPodiumByUserId?.get(userA.id) && (
              <ReigningChampionStar
                place={reigningPodiumByUserId.get(userA.id)}
                seasonNumber={reigningSeasonNumber}
              />
            )}
          </p>
          <span className="mt-1 inline-block rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
            {lang === 'en'
              ? profileA.archetype.titleEn
              : profileA.archetype.titleIt}
          </span>
          <p className="mt-1.5 text-xs text-queens-muted leading-snug">
            {lang === 'en'
              ? profileA.archetype.descEn
              : profileA.archetype.descIt}
          </p>
        </div>

        <PlayerRadarChart
          primary={profileA}
          secondary={profileB}
          primaryColor="#3B82F6"
          secondaryColor="#F59E0B"
        />

        <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-3.5 dark:border-amber-500/40 dark:bg-amber-950/45">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{tr('Archetipo', 'Archetype')}</span>
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-sm font-extrabold text-queens-ink">
            <span>{comparison.nameB}</span>
            {reigningPodiumByUserId?.get(userB.id) && (
              <ReigningChampionStar
                place={reigningPodiumByUserId.get(userB.id)}
                seasonNumber={reigningSeasonNumber}
              />
            )}
          </p>
          <span className="mt-1 inline-block rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
            {lang === 'en'
              ? profileB.archetype.titleEn
              : profileB.archetype.titleIt}
          </span>
          <p className="mt-1.5 text-xs text-queens-muted leading-snug">
            {lang === 'en'
              ? profileB.archetype.descEn
              : profileB.archetype.descIt}
          </p>
        </div>
      </div>

      {/* Statistiche chiave 1v1 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-queens-border bg-queens-canvas/70 p-3 text-center">
          <p className="text-[11px] font-bold text-queens-muted">
            {tr('Punti Totali', 'Total Points')}
          </p>
          <p className="mt-1 text-sm font-extrabold text-queens-ink">
            <span className="text-sky-600 dark:text-sky-400">
              {comparison.totalPointsA}
            </span>{' '}
            –{' '}
            <span className="text-amber-600 dark:text-amber-400">
              {comparison.totalPointsB}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-queens-border bg-queens-canvas/70 p-3 text-center">
          <p className="text-[11px] font-bold text-queens-muted">
            {tr('% Vittorie Dirette', 'Direct Win %')}
          </p>
          <p className="mt-1 text-sm font-extrabold text-queens-ink">
            <span className="text-sky-600 dark:text-sky-400">
              {comparison.winRatePercentA}%
            </span>{' '}
            –{' '}
            <span className="text-amber-600 dark:text-amber-400">
              {comparison.winRatePercentB}%
            </span>
          </p>
          <p className="text-[10px] text-queens-muted">
            {comparison.dailyDuelsWonA}V · {comparison.dailyDuelsTied}P ·{' '}
            {comparison.dailyDuelsWonB}S
          </p>
        </div>

        <div className="rounded-xl border border-queens-border bg-queens-canvas/70 p-3 text-center">
          <p className="text-[11px] font-bold text-queens-muted">
            {tr('Scarto Medio / Gioco', 'Avg Gap / Game')}
          </p>
          <p className="mt-1 text-sm font-extrabold text-queens-ink">
            {comparison.avgGameGap > 0
              ? `+${comparison.avgGameGap} pt`
              : `${comparison.avgGameGap} pt`}
          </p>
          <p className="text-[10px] text-queens-muted">
            {comparison.avgGameGap > 0
              ? comparison.nameA
              : comparison.avgGameGap < 0
              ? comparison.nameB
              : tr('Parità', 'Even')}
          </p>
        </div>

        <div className="rounded-xl border border-queens-border bg-queens-canvas/70 p-3 text-center">
          <p className="text-[11px] font-bold text-queens-muted">
            {tr('Giorni da 1°', 'Days at #1')}
          </p>
          <p className="mt-1 text-sm font-extrabold text-queens-ink">
            <span className="text-sky-600 dark:text-sky-400">
              {comparison.daysFirstA}g
            </span>{' '}
            –{' '}
            <span className="text-amber-600 dark:text-amber-400">
              {comparison.daysFirstB}g
            </span>
          </p>
        </div>
      </div>

      {/* Confronto diretto su tutti i giochi */}
      <div className="space-y-2.5 rounded-2xl border border-queens-border bg-white p-4 shadow-sm">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-muted">
          {tr(
            'Confronto Gioco per Gioco',
            'Game-by-Game Breakdown'
          )}
        </h3>

        {comparison.gameRows.map((row) => (
          <div
            key={`h2h-${row.game.id}`}
            className="rounded-xl border border-queens-border bg-queens-canvas/55 p-3"
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-sky-700 dark:text-sky-300">
                {row.pointsA} pt{' '}
                <span className="text-[10px] font-normal text-queens-muted">
                  (🥇 {row.winsA})
                </span>
              </span>

              <div className="flex items-center gap-1.5 font-extrabold text-queens-ink">
                <img
                  src={row.game.iconUrl}
                  alt={row.game.name}
                  className="h-5 w-5 rounded object-cover"
                />
                <span>{row.game.name}</span>
              </div>

              <span className="font-extrabold text-amber-700 dark:text-amber-300">
                <span className="text-[10px] font-normal text-queens-muted">
                  (🥇 {row.winsB})
                </span>{' '}
                {row.pointsB} pt
              </span>
            </div>

            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-amber-400/85">
              <div
                className="h-full bg-sky-500 transition-all duration-500"
                style={{ width: `${row.sharePercentA}%` }}
              />
            </div>

            {(speedA?.perGame[row.game.id] || speedB?.perGame[row.game.id]) && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-queens-muted">
                <span>
                  {speedA?.perGame[row.game.id]
                    ? `⏱ ${tr('Media', 'Avg')} ${formatDurationSeconds(
                        speedA.perGame[row.game.id].avgSeconds
                      )} · PB ${formatDurationSeconds(
                        speedA.perGame[row.game.id].bestSeconds
                      )}`
                    : '—'}
                </span>
                <span>
                  {speedB?.perGame[row.game.id]
                    ? `⏱ ${tr('Media', 'Avg')} ${formatDurationSeconds(
                        speedB.perGame[row.game.id].avgSeconds
                      )} · PB ${formatDurationSeconds(
                        speedB.perGame[row.game.id].bestSeconds
                      )}`
                    : '—'}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Confronto Velocità Globale (Stagione 2+) */}
      {(speedA || speedB) && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-queens-border bg-queens-canvas/60 p-4 sm:grid-cols-2">
          <div className="rounded-xl border border-sky-300/60 bg-white p-3">
            <p className="text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
              ⏱ {comparison.nameA}
            </p>
            {speedA ? (
              <p className="mt-1 text-xs font-bold text-queens-ink">
                {tr('Media', 'Avg')}:{' '}
                {formatDurationSeconds(speedA.avgTimeSeconds)} · ⚡ PB:{' '}
                {formatDurationSeconds(speedA.bestTimeSeconds)} (
                {speedA.bestGameName})
              </p>
            ) : (
              <p className="mt-1 text-xs text-queens-muted">
                {tr('Nessun tempo registrato', 'No times recorded')}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-amber-300/60 bg-white p-3">
            <p className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
              ⏱ {comparison.nameB}
            </p>
            {speedB ? (
              <p className="mt-1 text-xs font-bold text-queens-ink">
                {tr('Media', 'Avg')}:{' '}
                {formatDurationSeconds(speedB.avgTimeSeconds)} · ⚡ PB:{' '}
                {formatDurationSeconds(speedB.bestTimeSeconds)} (
                {speedB.bestGameName})
              </p>
            ) : (
              <p className="mt-1 text-xs text-queens-muted">
                {tr('Nessun tempo registrato', 'No times recorded')}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
