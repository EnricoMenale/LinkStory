import React, { useMemo } from 'react';
import { Modal } from './Modal';
import { usePreferences } from '../lib/preferences';
import type { PlayerMedal } from '../types/models';

interface PlayerMedalsModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  groupName: string;
  medals: PlayerMedal[];
}

function getOverallTrophyImage(place: 1 | 2 | 3): string {
  if (place === 1) return '/assets/medals/overall-gold.png';
  if (place === 2) return '/assets/medals/overall-silver.png';
  return '/assets/medals/overall-bronze.png';
}

function getGameMedalImage(slug?: string): string {
  const clean = (slug ?? '').trim().toLowerCase();
  if (clean === 'queens') return '/assets/medals/game-queens.png';
  if (clean === 'sumbreak') return '/assets/medals/game-sumbreak.png';
  if (clean === 'wend') return '/assets/medals/game-wend.png';
  if (clean === 'patches') return '/assets/medals/game-patches.png';
  if (clean === 'zip') return '/assets/medals/game-zip.png';
  return '/assets/medals/game-default.png';
}

export const PlayerMedalsModal: React.FC<PlayerMedalsModalProps> = ({
  open,
  onClose,
  playerName,
  groupName,
  medals,
}) => {
  const { tr } = usePreferences();

  const overallMedals = useMemo(
    () =>
      medals
        .filter((m) => m.kind === 'overall')
        .sort((a, b) => a.place - b.place || a.seasonNumber - b.seasonNumber),
    [medals]
  );

  const mostDaysMedals = useMemo(
    () =>
      medals
        .filter((m) => m.kind === 'most_days_first')
        .sort((a, b) => a.seasonNumber - b.seasonNumber),
    [medals]
  );

  const gameMedals = useMemo(
    () =>
      medals
        .filter((m) => m.kind === 'game')
        .sort((a, b) => a.seasonNumber - b.seasonNumber),
    [medals]
  );

  const hasAnyMedal =
    overallMedals.length > 0 ||
    mostDaysMedals.length > 0 ||
    gameMedals.length > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={tr(`Medagliere di ${playerName}`, `${playerName}'s Trophy Case`)}
      subtitle={tr(
        `Premi ufficiali delle stagioni concluse in ${groupName}`,
        `Official awards from completed seasons in ${groupName}`
      )}
    >
      <div className="max-h-[72vh] overflow-y-auto ls-scroll pr-1 space-y-5">
        {!hasAnyMedal ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-queens-border bg-queens-canvas/75 px-5 py-7 text-center">
            <img
              src="/assets/medals/empty-case.png"
              alt={tr('Bacheca trofei ancora vuota', 'Empty trophy case')}
              className="h-24 w-24 object-contain drop-shadow-sm"
            />
            <p className="mt-4 text-sm font-bold text-queens-ink leading-relaxed">
              {tr(
                `${playerName} si è impegnato al massimo, ma non è ancora salito sul podio di alcuna stagione!`,
                `${playerName} gave it their very best, but hasn't stepped onto a seasonal podium yet!`
              )}
            </p>
            <p className="mt-1.5 text-xs text-queens-muted max-w-sm leading-relaxed">
              {tr(
                'La bacheca è già lucidata: al termine della stagione in corso i primi 3 della Classifica Generale, il leader per giorni da 1° e i vincitori dei singoli giochi riceveranno qui i loro trofei.',
                'The showcase is polished and ready: when the current season ends, the Overall Top 3, the Most Days at #1 leader, and each single-game champion will earn their trophies here.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* 1. SEZIONE PRINCIPALE: PODI CLASSIFICA GENERALE (loghi più grandi e importanti) */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-ink">
                  {tr(
                    'Trofei Classifica Generale',
                    'Overall Leaderboard Trophies'
                  )}
                </h3>
                <span className="rounded-full bg-queens-skySoft px-2.5 py-0.5 text-[11px] font-bold text-queens-skyDeep">
                  {overallMedals.length}
                </span>
              </div>

              {overallMedals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-3.5 py-3 text-xs text-queens-muted">
                  {tr(
                    'Nessun podio nella Classifica Generale finora — ma spiccano gli altri riconoscimenti stagionali qui sotto!',
                    'No Overall Leaderboard podiums yet — check out the other seasonal awards below!'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {overallMedals.map((medal) => {
                    const cardStyle =
                      medal.place === 1
                        ? 'border-amber-300 bg-gradient-to-br from-amber-50 via-queens-lemonSoft/60 to-amber-100/70 text-amber-950 dark:border-amber-500/50 dark:from-amber-950/85 dark:via-slate-900 dark:to-amber-900/60 dark:text-amber-100'
                        : medal.place === 2
                        ? 'border-slate-300 bg-gradient-to-br from-slate-50 via-white to-slate-100 text-slate-900 dark:border-slate-600 dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-800/80 dark:text-slate-100'
                        : 'border-orange-300 bg-gradient-to-br from-orange-50 via-queens-peachSoft/60 to-orange-100/70 text-orange-950 dark:border-orange-500/45 dark:from-orange-950/80 dark:via-slate-900 dark:to-orange-900/50 dark:text-orange-100';

                    const placeTitle =
                      medal.place === 1
                        ? tr('1° Classifica Generale', '1st Overall')
                        : medal.place === 2
                        ? tr('2° Classifica Generale', '2nd Overall')
                        : tr('3° Classifica Generale', '3rd Overall');

                    return (
                      <div
                        key={`overall-${medal.seasonNumber}-${medal.place}`}
                        className={`flex items-center gap-3.5 rounded-2xl border p-3.5 shadow-sm ${cardStyle}`}
                      >
                        <img
                          src={getOverallTrophyImage(medal.place)}
                          alt={placeTitle}
                          className="h-20 w-20 shrink-0 object-contain drop-shadow-md"
                        />
                        <div className="min-w-0">
                          <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-queens-ink border border-black/10 dark:border-white/15">
                            {tr(
                              `Stagione ${medal.seasonNumber}`,
                              `Season ${medal.seasonNumber}`
                            )}
                          </span>
                          <p className="mt-1 text-sm font-extrabold leading-tight">
                            {placeTitle}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold opacity-80">
                            {medal.points} pt
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. PREMIO SPECIALE: PIÙ GIORNI DA 1° IN UNA STAGIONE */}
            {mostDaysMedals.length > 0 && (
              <div className="border-t border-queens-border pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-ink">
                    {tr(
                      'Premio Dominio Stagionale (Più Giorni da 1°)',
                      'Seasonal Reign Award (Most Days at #1)'
                    )}
                  </h3>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 border border-amber-300">
                    {mostDaysMedals.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {mostDaysMedals.map((medal) => {
                    const daysCount = medal.daysFirst ?? medal.points;
                    const daysLabel =
                      daysCount === 1
                        ? tr('1 giorno da 1°', '1 day at #1')
                        : tr(
                            `${daysCount} giorni da 1°`,
                            `${daysCount} days at #1`
                          );
                    return (
                      <div
                        key={`most-days-${medal.seasonNumber}`}
                        className="flex items-center gap-3 rounded-2xl border border-queens-sky/70 bg-gradient-to-br from-queens-skySoft/85 via-white to-amber-50/70 p-3 shadow-sm dark:border-sky-500/45 dark:from-slate-800/95 dark:via-slate-900 dark:to-amber-950/60"
                      >
                        <img
                          src="/assets/medals/most-days-first.png"
                          alt={tr('Premio più giorni da 1°', 'Most days at #1 award')}
                          className="h-16 w-16 shrink-0 object-contain drop-shadow-md"
                        />
                        <div className="min-w-0">
                          <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-queens-ink border border-black/10 dark:border-white/15">
                            {tr(
                              `Stagione ${medal.seasonNumber}`,
                              `Season ${medal.seasonNumber}`
                            )}
                          </span>
                          <p className="mt-1 text-xs font-extrabold text-queens-ink leading-tight">
                            {tr('Più giorni da 1°', 'Most Days at #1')}
                          </p>
                          <p className="mt-0.5 text-[11px] font-bold text-queens-skyDeep">
                            {daysLabel}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. SOTTO-SEZIONE NELLA STESSA FINESTRA: MEDAGLIE VINCITORE SINGOLI GIOCHI */}
            <div className="border-t border-queens-border pt-4">
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-muted">
                  {tr(
                    'Titoli per Singolo Gioco (1° Posto)',
                    'Single-Game Championships (1st Place)'
                  )}
                </h3>
                <span className="rounded-full bg-queens-canvas px-2.5 py-0.5 text-[11px] font-bold text-queens-muted border border-queens-border">
                  {gameMedals.length}
                </span>
              </div>

              {gameMedals.length === 0 ? (
                <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-3.5 py-3 text-xs text-queens-muted">
                  {tr(
                    'Nessuna vittoria di singolo gioco registrata nelle stagioni concluse.',
                    'No single-game 1st place titles in completed seasons yet.'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {gameMedals.map((medal) => {
                    const gameTitle = medal.gameName ?? tr('Gioco', 'Game');
                    return (
                      <div
                        key={`game-${medal.seasonNumber}-${medal.gameId ?? gameTitle}`}
                        className="flex items-center gap-3 rounded-xl border border-queens-border bg-queens-canvas/70 p-2.5 shadow-sm"
                      >
                        <img
                          src={getGameMedalImage(medal.gameSlug)}
                          alt={tr(
                            `Medaglia 1° posto ${gameTitle}`,
                            `1st place medal in ${gameTitle}`
                          )}
                          className="h-12 w-12 shrink-0 object-contain drop-shadow-sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-queens-ink">
                            {tr(
                              `1° in ${gameTitle}`,
                              `1st in ${gameTitle}`
                            )}
                          </p>
                          <p className="text-[11px] font-semibold text-queens-muted">
                            {tr(
                              `Stagione ${medal.seasonNumber} · ${medal.points} pt`,
                              `Season ${medal.seasonNumber} · ${medal.points} pt`
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end border-t border-queens-border pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink transition hover:bg-queens-canvas"
          >
            {tr('Chiudi', 'Close')}
          </button>
        </div>
      </div>
    </Modal>
  );
};
