import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Sparkles, X, ZoomIn } from 'lucide-react';
import { Modal } from './Modal';
import { PlayerRadarChart } from './PlayerRadarChart';
import { usePreferences } from '../lib/preferences';
import type {
  PlayerPersonalRecord,
  PlayerRadarProfile,
  UnlockedAchievement,
} from '../lib/analytics';
import type { PlayerMedal } from '../types/models';

interface PlayerMedalsModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  groupName: string;
  seasonNumber?: number;
  medals: PlayerMedal[];
  achievements?: UnlockedAchievement[];
  personalRecords?: PlayerPersonalRecord[];
  radarProfile?: PlayerRadarProfile | null;
}

interface ZoomedMedalItem {
  imageUrl: string;
  categoryLabel: string;
  seasonPill?: string;
  title: string;
  statLine: string;
  description: string;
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
  seasonNumber = 1,
  medals,
  achievements = [],
  personalRecords = [],
  radarProfile = null,
}) => {
  const { lang, tr } = usePreferences();
  const [zoomedItem, setZoomedItem] = useState<ZoomedMedalItem | null>(null);

  useEffect(() => {
    if (!open) {
      setZoomedItem(null);
    }
  }, [open, playerName]);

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
    <>
      <Modal
        open={open}
        onClose={() => {
          setZoomedItem(null);
          onClose();
        }}
        maxWidthClass="max-w-xl"
        title={tr(`Medagliere di ${playerName}`, `${playerName}'s Trophy Case`)}
        subtitle={tr(
          `Tocca qualsiasi medaglia o achievement per ingrandirlo e leggerne la descrizione`,
          `Tap any medal or achievement to view it full-size with its description`
        )}
      >
        <div className="max-h-[76vh] overflow-y-auto ls-scroll pr-1 space-y-5">
          {/* 1. PROFILO RADAR & ARCHETIPO AUTOMATICO */}
          {radarProfile && radarProfile.axes.length >= 3 && (
            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-queens-border bg-queens-canvas/65 p-3.5 sm:grid-cols-[1fr_215px] sm:items-center">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-queens-sky/60 bg-queens-skySoft px-2.5 py-0.5 text-[11px] font-extrabold text-queens-skyDeep">
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {lang === 'en'
                      ? radarProfile.archetype.titleEn
                      : radarProfile.archetype.titleIt}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-queens-muted leading-relaxed">
                  {lang === 'en'
                    ? radarProfile.archetype.descEn
                    : radarProfile.archetype.descIt}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {radarProfile.axes.map((ax) => (
                    <span
                      key={`ax-${ax.game.id}`}
                      className="rounded-lg border border-queens-border bg-white px-2 py-0.5 text-[10px] font-bold text-queens-ink"
                    >
                      {ax.game.name}: {ax.points} pt
                    </span>
                  ))}
                </div>
              </div>

              <PlayerRadarChart primary={radarProfile} size={215} />
            </div>
          )}

          {/* 2. SEZIONE RECORD PERSONALI (es. "Utente è arrivato 1° per X giorni di fila a GiocoY") */}
          <div className="border-t border-queens-border pt-4 first:border-t-0 first:pt-0">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-ink">
                {tr(
                  `Record Personali (Stagione ${seasonNumber})`,
                  `Personal Records (Season ${seasonNumber})`
                )}
              </h3>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-500/45">
                {personalRecords.length}
              </span>
            </div>

            {personalRecords.length === 0 ? (
              <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/55 px-3.5 py-2.5 text-xs text-queens-muted">
                {tr(
                  `Ancora nessun record registrato per ${playerName} in questa stagione.`,
                  `No personal records recorded for ${playerName} in this season yet.`
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {personalRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/55 px-3 py-2 text-xs dark:border-amber-500/35 dark:bg-amber-950/35"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Flame className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="font-semibold text-queens-ink leading-snug">
                        {lang === 'en' ? rec.textEn : rec.textIt}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900 border border-amber-300/80 dark:bg-slate-900 dark:text-amber-200 dark:border-amber-500/45">
                      {lang === 'en' ? rec.highlightEn : rec.highlightIt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. ACHIEVEMENT INTERMEDI SBLOCCABILI IN CORSA (cliccabili per zoom HD!) */}
          <div className="border-t border-queens-border pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-queens-ink">
                {tr(
                  `Achievement in Corsa (Stagione ${seasonNumber})`,
                  `Live In-Season Achievements (Season ${seasonNumber})`
                )}
              </h3>
              <span className="rounded-full bg-queens-lavenderSoft px-2.5 py-0.5 text-[11px] font-bold text-queens-lavenderDeep">
                {achievements.length}
              </span>
            </div>

            {achievements.length === 0 ? (
              <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/55 px-3.5 py-2.5 text-xs text-queens-muted">
                {tr(
                  'Nessun achievement speciale sbloccato finora in questa stagione (caccia aperta a En Plein, Cecchino per singolo gioco, Guastafeste e Pentatleta!).',
                  'No live achievements unlocked yet this season (hunt for Clean Sweep, per-game Sniper, Party Crasher, and Pentathlete!).'
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {achievements.map((ach) => {
                  const achTitle = lang === 'en' ? ach.titleEn : ach.titleIt;
                  const achDetail = lang === 'en' ? ach.detailEn : ach.detailIt;
                  const achDesc =
                    lang === 'en' ? ach.fullDescEn : ach.fullDescIt;
                  return (
                    <button
                      key={ach.id}
                      type="button"
                      onClick={() =>
                        setZoomedItem({
                          imageUrl: ach.iconUrl,
                          categoryLabel: tr(
                            'Achievement Stagionale',
                            'In-Season Achievement'
                          ),
                          seasonPill: tr(
                            `Stagione ${seasonNumber}`,
                            `Season ${seasonNumber}`
                          ),
                          title: achTitle,
                          statLine: achDetail,
                          description: achDesc,
                        })
                      }
                      className="group flex items-center gap-3 rounded-xl border border-queens-lavender/60 bg-queens-lavenderSoft/45 p-2.5 text-left shadow-sm transition hover:scale-[1.015] hover:border-queens-lavender hover:bg-queens-lavenderSoft/75"
                    >
                      <img
                        src={ach.iconUrl}
                        alt={achTitle}
                        className="h-12 w-12 shrink-0 object-contain drop-shadow-sm transition group-hover:scale-105"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-xs font-extrabold text-queens-ink">
                              {achTitle}
                            </p>
                            {ach.count > 1 && (
                              <span className="rounded-full bg-queens-lavenderDeep px-1.5 py-0.2 text-[10px] font-extrabold text-white">
                                x{ach.count}
                              </span>
                            )}
                          </div>
                          <ZoomIn className="h-3.5 w-3.5 shrink-0 text-queens-muted opacity-60 group-hover:opacity-100" />
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-queens-muted">
                          {achDetail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. TROFEI UFFICIALI DELLE STAGIONI CONCLUSE (cliccabili per zoom HD!) */}
          <div className="border-t border-queens-border pt-4">
            {!hasAnyMedal ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-queens-border bg-queens-canvas/75 px-5 py-6 text-center">
                <img
                  src="/assets/medals/empty-case.png"
                  alt={tr('Bacheca trofei ancora vuota', 'Empty trophy case')}
                  className="h-24 w-24 object-contain drop-shadow-sm"
                />
                <p className="mt-3.5 text-sm font-bold text-queens-ink leading-relaxed">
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
                {/* A) PODI CLASSIFICA GENERALE */}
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

                        const imgUrl = getOverallTrophyImage(medal.place);
                        const fullDesc =
                          medal.place === 1
                            ? tr(
                                `Trofeo massimo di LinkStory: ${playerName} ha vinto ufficialmente la Classifica Generale di ${groupName} nella Stagione ${medal.seasonNumber}, chiudendo al 1° posto con ${medal.points} punti complessivi.`,
                                `LinkStory's highest honor: ${playerName} officially won the Overall Leaderboard of ${groupName} in Season ${medal.seasonNumber}, finishing 1st with ${medal.points} total points.`
                              )
                            : medal.place === 2
                            ? tr(
                                `Medaglia d'Argento Generale: ${playerName} ha conquistato il 2° gradino del podio generale di ${groupName} al termine della Stagione ${medal.seasonNumber} con ${medal.points} punti.`,
                                `Overall Silver Trophy: ${playerName} secured 2nd place on the Overall Leaderboard of ${groupName} at the end of Season ${medal.seasonNumber} with ${medal.points} points.`
                              )
                            : tr(
                                `Medaglia di Bronzo Generale: ${playerName} è salito sul 3° gradino del podio generale di ${groupName} al termine della Stagione ${medal.seasonNumber} con ${medal.points} punti.`,
                                `Overall Bronze Trophy: ${playerName} claimed 3rd place on the Overall Leaderboard of ${groupName} at the end of Season ${medal.seasonNumber} with ${medal.points} points.`
                              );

                        return (
                          <button
                            key={`overall-${medal.seasonNumber}-${medal.place}`}
                            type="button"
                            onClick={() =>
                              setZoomedItem({
                                imageUrl: imgUrl,
                                categoryLabel: tr(
                                  'Trofeo Classifica Generale',
                                  'Overall Leaderboard Trophy'
                                ),
                                seasonPill: tr(
                                  `Stagione ${medal.seasonNumber}`,
                                  `Season ${medal.seasonNumber}`
                                ),
                                title: placeTitle,
                                statLine: `${medal.points} pt`,
                                description: fullDesc,
                              })
                            }
                            className={`group flex items-center gap-3.5 rounded-2xl border p-3.5 text-left shadow-sm transition hover:scale-[1.015] ${cardStyle}`}
                          >
                            <img
                              src={imgUrl}
                              alt={placeTitle}
                              className="h-20 w-20 shrink-0 object-contain drop-shadow-md transition group-hover:scale-105"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-queens-ink border border-black/10 dark:border-white/15">
                                  {tr(
                                    `Stagione ${medal.seasonNumber}`,
                                    `Season ${medal.seasonNumber}`
                                  )}
                                </span>
                                <ZoomIn className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
                              </div>
                              <p className="mt-1 text-sm font-extrabold leading-tight">
                                {placeTitle}
                              </p>
                              <p className="mt-0.5 text-xs font-semibold opacity-80">
                                {medal.points} pt
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* B) PREMIO SPECIALE: PIÙ GIORNI DA 1° IN UNA STAGIONE */}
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
                        const titleText = tr(
                          'Più giorni da 1°',
                          'Most Days at #1'
                        );
                        return (
                          <button
                            key={`most-days-${medal.seasonNumber}`}
                            type="button"
                            onClick={() =>
                              setZoomedItem({
                                imageUrl: '/assets/medals/most-days-first.png',
                                categoryLabel: tr(
                                  'Premio Dominio Stagionale',
                                  'Seasonal Reign Award'
                                ),
                                seasonPill: tr(
                                  `Stagione ${medal.seasonNumber}`,
                                  `Season ${medal.seasonNumber}`
                                ),
                                title: titleText,
                                statLine: daysLabel,
                                description: tr(
                                  `Conferito a chi ha trascorso il maggior numero complessivo di giornate in vetta alla Classifica Generale durante la Stagione ${medal.seasonNumber} (${daysLabel}, calcolati con la soglia giornaliera delle 09:00).`,
                                  `Awarded to the player who spent the highest total number of days leading the Overall Leaderboard in 1st place during Season ${medal.seasonNumber} (${daysLabel}, tracked at the 09:00 daily cutoff).`
                                ),
                              })
                            }
                            className="group flex items-center gap-3 rounded-2xl border border-queens-sky/70 bg-gradient-to-br from-queens-skySoft/85 via-white to-amber-50/70 p-3 text-left shadow-sm transition hover:scale-[1.015] dark:border-sky-500/45 dark:from-slate-800/95 dark:via-slate-900 dark:to-amber-950/60"
                          >
                            <img
                              src="/assets/medals/most-days-first.png"
                              alt={tr(
                                'Premio più giorni da 1°',
                                'Most days at #1 award'
                              )}
                              className="h-16 w-16 shrink-0 object-contain drop-shadow-md transition group-hover:scale-105"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-queens-ink border border-black/10 dark:border-white/15">
                                  {tr(
                                    `Stagione ${medal.seasonNumber}`,
                                    `Season ${medal.seasonNumber}`
                                  )}
                                </span>
                                <ZoomIn className="h-3.5 w-3.5 shrink-0 text-queens-muted opacity-60 group-hover:opacity-100" />
                              </div>
                              <p className="mt-1 text-xs font-extrabold text-queens-ink leading-tight">
                                {titleText}
                              </p>
                              <p className="mt-0.5 text-[11px] font-bold text-queens-skyDeep">
                                {daysLabel}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* C) MEDAGLIE VINCITORE SINGOLI GIOCHI */}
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
                        const imgUrl = getGameMedalImage(medal.gameSlug);
                        const titleLabel = tr(
                          `1° in ${gameTitle}`,
                          `1st in ${gameTitle}`
                        );
                        return (
                          <button
                            key={`game-${medal.seasonNumber}-${
                              medal.gameId ?? gameTitle
                            }`}
                            type="button"
                            onClick={() =>
                              setZoomedItem({
                                imageUrl: imgUrl,
                                categoryLabel: tr(
                                  'Campione di Specialità',
                                  'Single-Game Champion'
                                ),
                                seasonPill: tr(
                                  `Stagione ${medal.seasonNumber}`,
                                  `Season ${medal.seasonNumber}`
                                ),
                                title: titleLabel,
                                statLine: `${medal.points} pt`,
                                description: tr(
                                  `Medaglia d'oro di specialità: ${playerName} ha chiuso la Stagione ${medal.seasonNumber} al 1° posto nella classifica dedicata di ${gameTitle} totalizzando ${medal.points} punti.`,
                                  `Specialty Gold Medal: ${playerName} finished Season ${medal.seasonNumber} in 1st place on the ${gameTitle} leaderboard with ${medal.points} points.`
                                ),
                              })
                            }
                            className="group flex items-center gap-3 rounded-xl border border-queens-border bg-queens-canvas/70 p-2.5 text-left shadow-sm transition hover:scale-[1.015] hover:border-queens-sky"
                          >
                            <img
                              src={imgUrl}
                              alt={tr(
                                `Medaglia 1° posto ${gameTitle}`,
                                `1st place medal in ${gameTitle}`
                              )}
                              className="h-12 w-12 shrink-0 object-contain drop-shadow-sm transition group-hover:scale-105"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <p className="truncate text-xs font-extrabold text-queens-ink">
                                  {titleLabel}
                                </p>
                                <ZoomIn className="h-3.5 w-3.5 shrink-0 text-queens-muted opacity-60 group-hover:opacity-100" />
                              </div>
                              <p className="text-[11px] font-semibold text-queens-muted">
                                {tr(
                                  `Stagione ${medal.seasonNumber} · ${medal.points} pt`,
                                  `Season ${medal.seasonNumber} · ${medal.points} pt`
                                )}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-queens-border pt-3">
            <button
              type="button"
              onClick={() => {
                setZoomedItem(null);
                onClose();
              }}
              className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink transition hover:bg-queens-canvas"
            >
              {tr('Chiudi', 'Close')}
            </button>
          </div>
        </div>
      </Modal>

      {/* POP-UP ZOOM GRANDE DELLA SINGOLA MEDAGLIA CON DESCRIZIONE COMPLETA SOTTO */}
      {open && zoomedItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tr(
            `Dettaglio medaglia: ${zoomedItem.title}`,
            `Medal detail: ${zoomedItem.title}`
          )}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedItem(null);
          }}
        >
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-queens-border bg-white p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setZoomedItem(null)}
              aria-label={tr('Chiudi ingrandimento', 'Close zoom')}
              className="absolute right-4 top-4 rounded-full bg-queens-canvas p-1.5 text-queens-muted transition hover:text-queens-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="rounded-full border border-queens-sky/50 bg-queens-skySoft px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-queens-skyDeep">
                {zoomedItem.categoryLabel}
              </span>
              {zoomedItem.seasonPill && (
                <span className="rounded-full border border-queens-border bg-queens-canvas px-2.5 py-0.5 text-[11px] font-bold text-queens-ink">
                  {zoomedItem.seasonPill}
                </span>
              )}
            </div>

            {/* Palco grande per vedere bene l'illustrazione HD */}
            <div className="my-5 flex items-center justify-center rounded-2xl border border-queens-border/70 bg-gradient-to-b from-queens-canvas/90 via-white to-queens-skySoft/35 py-6 dark:from-slate-900 dark:via-slate-800/85 dark:to-slate-900">
              <img
                src={zoomedItem.imageUrl}
                alt={zoomedItem.title}
                className="h-52 w-52 sm:h-56 sm:w-56 object-contain drop-shadow-xl"
              />
            </div>

            <h3 className="text-xl font-black text-queens-ink">
              {zoomedItem.title}
            </h3>
            <p className="mt-1 inline-block rounded-full bg-amber-100 px-3 py-0.5 text-xs font-extrabold text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-500/45">
              {zoomedItem.statLine}
            </p>

            {/* Descrizione dettagliata sotto la medaglia */}
            <p className="mt-3.5 rounded-2xl border border-queens-border bg-queens-canvas/75 px-4 py-3 text-xs sm:text-sm leading-relaxed text-queens-muted">
              {zoomedItem.description}
            </p>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setZoomedItem(null)}
                className="w-full rounded-xl bg-queens-skyDeep px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
              >
                {tr('Torna al Medagliere', 'Back to Trophy Case')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
