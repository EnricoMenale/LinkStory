import React, { useMemo } from 'react';
import { Gauge, Timer, Zap } from 'lucide-react';
import { ReigningChampionStar } from './ReigningChampionStar';
import { SpeedCartesianChart } from './SpeedCartesianChart';
import {
  computeSpeedStats,
  formatDayShort,
} from '../lib/analytics';
import { usePreferences } from '../lib/preferences';
import { formatDurationSeconds } from '../lib/scoring';
import type { Game, GameTimeEntry, User } from '../types/models';

interface SpeedStatsCardProps {
  members: User[];
  games: Game[];
  timeEntries: GameTimeEntry[];
  activeGame: Game | null;
  seasonNumber: number;
  reigningPodiumByUserId?: Map<string, 1 | 2 | 3>;
  reigningSeasonNumber?: number;
}

export const SpeedStatsCard: React.FC<SpeedStatsCardProps> = ({
  members,
  games,
  timeEntries,
  activeGame,
  seasonNumber,
  reigningPodiumByUserId,
  reigningSeasonNumber,
}) => {
  const { lang, tr } = usePreferences();

  const stats = useMemo(
    () => computeSpeedStats(members, games, timeEntries),
    [members, games, timeEntries]
  );

  const activeGameSummary = useMemo(() => {
    if (!activeGame) return null;
    return stats.gameSummaries.find((gs) => gs.game.id === activeGame.id) ?? null;
  }, [stats, activeGame]);

  if (seasonNumber < 2 && stats.totalEntries === 0) {
    return null;
  }

  return (
    <section
      aria-label={tr(
        'Record di velocità e medie tempi',
        'Speed records and average times'
      )}
      className="rounded-2xl border border-queens-border bg-white p-4 sm:p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-queens-border pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/70 bg-amber-50 text-amber-700 dark:border-amber-500/45 dark:bg-amber-950/60 dark:text-amber-300">
            <Timer className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-queens-ink">
              {activeGame
                ? tr(
                    `Velocità & Record · ${activeGame.name}`,
                    `Speed & Records · ${activeGame.name}`
                  )
                : tr(
                    `Record di Velocità & Medie Tempi (Stagione ${seasonNumber})`,
                    `Speed Records & Average Times (Season ${seasonNumber})`
                  )}
            </h3>
            <p className="text-[11px] text-queens-muted">
              {tr(
                'Tempi più bassi = migliore prestazione. Medie e record aggiornati automaticamente.',
                'Lower time = better performance. Averages and records update automatically.'
              )}
            </p>
          </div>
        </div>

        {activeGame && activeGameSummary && activeGameSummary.entriesCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-queens-border bg-queens-canvas px-2.5 py-1 text-[11px] font-bold text-queens-ink">
            <Gauge className="h-3.5 w-3.5 text-queens-skyDeep" />
            <span>
              {tr(
                `Media gruppo: ${formatDurationSeconds(
                  activeGameSummary.groupAvgSeconds
                )}`,
                `Group avg: ${formatDurationSeconds(
                  activeGameSummary.groupAvgSeconds
                )}`
              )}
            </span>
          </span>
        ) : !activeGame && stats.groupAvgSeconds !== null ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-queens-border bg-queens-canvas px-2.5 py-1 text-[11px] font-bold text-queens-ink">
            <Gauge className="h-3.5 w-3.5 text-queens-skyDeep" />
            <span>
              {tr(
                `Media generale: ${formatDurationSeconds(
                  stats.groupAvgSeconds
                )} · ${stats.totalEntries} tempi`,
                `Overall avg: ${formatDurationSeconds(
                  stats.groupAvgSeconds
                )} · ${stats.totalEntries} times`
              )}
            </span>
          </span>
        ) : null}
      </div>

      {/* VISTA SINGOLO GIOCO */}
      {activeGame ? (
        !activeGameSummary || activeGameSummary.entriesCount === 0 ? (
          <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-4 py-5 text-center text-xs text-queens-muted">
            {tr(
              `Nessun tempo ancora registrato per ${activeGame.name} in Stagione ${seasonNumber}. Inserisci i tempi del giorno per sbloccare record e medie!`,
              `No times recorded for ${activeGame.name} in Season ${seasonNumber} yet. Enter daily times to unlock records and averages!`
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {activeGameSummary.record && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50/75 px-3.5 py-2.5 dark:border-amber-500/45 dark:bg-amber-950/45">
                <div className="flex items-center gap-2 min-w-0">
                  <Zap className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                      {tr(
                        `Record di Velocità · ${activeGame.name}`,
                        `Speed Record · ${activeGame.name}`
                      )}
                    </p>
                    <p className="truncate text-xs font-bold text-queens-ink">
                      {activeGameSummary.record.fullName} ·{' '}
                      <span className="text-queens-muted font-semibold">
                        {formatDayShort(activeGameSummary.record.puzzleDay, lang)}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-amber-500 px-3 py-1 text-sm font-black text-slate-950 shadow-sm">
                  {formatDurationSeconds(activeGameSummary.record.timeSeconds)}
                </span>
              </div>
            )}

            <SpeedCartesianChart
              members={members}
              timeEntries={timeEntries}
              activeGame={activeGame}
            />

            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-queens-muted">
                {tr(
                  'Classifica Medie & Miglior Tempo',
                  'Average & Best Time Ranking'
                )}
              </p>
              {activeGameSummary.playerStats.map((ps, idx) => (
                <div
                  key={`g-speed-${ps.user.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-queens-border bg-queens-canvas/55 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-queens-border bg-white text-[11px] font-extrabold text-queens-ink">
                      {idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate font-bold text-queens-ink">
                      <span className="truncate">{ps.fullName}</span>
                      {reigningPodiumByUserId?.get(ps.user.id) && (
                        <ReigningChampionStar
                          place={reigningPodiumByUserId.get(ps.user.id)}
                          seasonNumber={reigningSeasonNumber}
                          className="h-3 w-3"
                        />
                      )}
                    </span>
                    <span className="text-[10px] font-semibold text-queens-muted">
                      ({ps.count}{' '}
                      {ps.count === 1
                        ? tr('partita', 'game')
                        : tr('partite', 'games')}
                      )
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg border border-queens-sky/60 bg-queens-skySoft px-2 py-0.5 text-[11px] font-extrabold text-queens-skyDeep">
                      {tr('Media', 'Avg')}: {formatDurationSeconds(ps.avgSeconds)}
                    </span>
                    <span className="rounded-lg border border-emerald-300/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/60 dark:text-emerald-200">
                      ⚡ PB: {formatDurationSeconds(ps.bestSeconds)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : stats.totalEntries === 0 ? (
        <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-4 py-5 text-center text-xs text-queens-muted">
          {tr(
            `Nessun tempo ancora registrato nella Stagione ${seasonNumber}. Apri un gioco e inserisci i tempi giornalieri per popolare record di velocità e medie!`,
            `No times recorded in Season ${seasonNumber} yet. Open any game and enter daily times to populate speed records and averages!`
          )}
        </div>
      ) : (
        /* VISTA CLASSIFICA GENERALE */
        <div className="space-y-4">
          {/* Record assoluto stagione */}
          {stats.fastestOverall && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 bg-amber-50/75 px-3.5 py-2.5 dark:border-amber-500/45 dark:bg-amber-950/45">
              <div className="flex items-center gap-2 min-w-0">
                <Zap className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    {tr('Record Assoluto della Stagione', 'Season Overall Speed Record')}
                  </p>
                  <p className="truncate text-xs font-bold text-queens-ink">
                    {stats.fastestOverall.fullName} · {stats.fastestOverall.gameName}{' '}
                    <span className="text-queens-muted font-semibold">
                      ({formatDayShort(stats.fastestOverall.puzzleDay, lang)})
                    </span>
                  </p>
                </div>
              </div>
              <span className="rounded-xl bg-amber-500 px-3 py-1 text-sm font-black text-slate-950 shadow-sm">
                {formatDurationSeconds(stats.fastestOverall.timeSeconds)}
              </span>
            </div>
          )}

          {/* Griglia record per singolo gioco */}
          <SpeedCartesianChart
            members={members}
            timeEntries={timeEntries}
            activeGame={null}
          />

          <div>
            <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-queens-muted">
              {tr('Record di Velocità per Gioco', 'Speed Records by Game')}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {stats.gameSummaries.map((gs) => (
                <div
                  key={`rec-${gs.game.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-queens-border bg-queens-canvas/55 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={gs.game.iconUrl}
                      alt={gs.game.name}
                      className="h-7 w-7 shrink-0 rounded-lg border border-queens-border bg-white object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-extrabold text-queens-ink">
                        {gs.game.name}
                      </p>
                      <p className="truncate text-[11px] text-queens-muted">
                        {gs.record
                          ? `${gs.record.fullName} · ${tr('Media', 'Avg')} ${formatDurationSeconds(
                              gs.groupAvgSeconds
                            )}`
                          : tr('Nessun tempo', 'No times yet')}
                      </p>
                    </div>
                  </div>

                  {gs.record ? (
                    <span className="shrink-0 rounded-lg border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-xs font-black text-amber-900 dark:border-amber-500/45 dark:bg-amber-950/70 dark:text-amber-200">
                      ⚡ {formatDurationSeconds(gs.record.timeSeconds)}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-queens-muted">
                      —
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Classifica Medie Tempi dei Giocatori */}
          {stats.playerSummaries.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-queens-muted">
                {tr(
                  'Medie Tempi & Record Personali Giocatori',
                  'Player Average & Best Times'
                )}
              </p>
              {stats.playerSummaries.map((p, idx) => (
                <div
                  key={`p-speed-${p.user.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-queens-border bg-queens-canvas/55 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-queens-border bg-white text-[11px] font-extrabold text-queens-ink">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1 truncate font-bold text-queens-ink">
                        <span className="truncate">{p.fullName}</span>
                        {reigningPodiumByUserId?.get(p.user.id) && (
                          <ReigningChampionStar
                            place={reigningPodiumByUserId.get(p.user.id)}
                            seasonNumber={reigningSeasonNumber}
                            className="h-3 w-3"
                          />
                        )}
                      </p>
                      <p className="text-[10px] text-queens-muted">
                        {tr(
                          `${p.entriesCount} tempi · Migliore: ${p.bestGameName}`,
                          `${p.entriesCount} times · Best: ${p.bestGameName}`
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg border border-queens-sky/60 bg-queens-skySoft px-2 py-0.5 text-[11px] font-extrabold text-queens-skyDeep">
                      {tr('Media', 'Avg')}:{' '}
                      {formatDurationSeconds(p.avgTimeSeconds)}
                    </span>
                    <span className="rounded-lg border border-emerald-300/80 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/60 dark:text-emerald-200">
                      ⚡ PB: {formatDurationSeconds(p.bestTimeSeconds)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
