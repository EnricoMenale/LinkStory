import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Info,
  ListOrdered,
  MessageCircle,
  Pencil,
  Timer,
  X,
} from 'lucide-react';
import { REACTION_EMOJIS } from '../lib/constants';
import { getPuzzleDayKey } from '../lib/analytics';
import { usePreferences } from '../lib/preferences';
import { ReigningChampionStar } from './ReigningChampionStar';
import {
  formatDurationSeconds,
  formatPodiumSummary,
  formatPointsLabel,
  getPointsForPlace,
  parseMinutesSecondsToTotal,
  resolveDailyPlacementsWithTies,
  resolveDailyTimesWithTies,
} from '../lib/scoring';
import type {
  DailyPlacementInput,
  DailyTimeEntryInput,
  Game,
  GameTimeEntry,
  LeaderboardRow,
  PodiumPlace,
  ScoreComment,
  ScoreReaction,
  User,
} from '../types/models';

interface LeaderboardListProps {
  rows: LeaderboardRow[];
  activeGame: Game | null; // null = Classifica Generale
  currentUser: User;
  groupAdminIds?: string[];
  reigningPodiumByUserId?: Map<string, 1 | 2 | 3>;
  reigningSeasonNumber?: number;
  seasonNumber?: number;
  isPastSeason?: boolean;
  canEditScores: boolean;
  reactions: ScoreReaction[];
  comments: ScoreComment[];
  timeEntries?: GameTimeEntry[];
  onAwardPlacement: (targetUserId: string, place: PodiumPlace) => Promise<void>;
  onAwardBatchPlacements: (placements: DailyPlacementInput[]) => Promise<void>;
  onAwardBatchTimes?: (entries: DailyTimeEntryInput[]) => Promise<void>;
  onManualScore: (targetUserId: string, points: number) => Promise<void>;
  onToggleReaction: (targetUserId: string, emoji: string) => Promise<void>;
  onOpenInteractions: (row: LeaderboardRow) => void;
  onOpenPlayerMedals?: (row: LeaderboardRow) => void;
}

export const LeaderboardList: React.FC<LeaderboardListProps> = ({
  rows,
  activeGame,
  currentUser,
  groupAdminIds,
  reigningPodiumByUserId,
  reigningSeasonNumber,
  seasonNumber = 1,
  isPastSeason = false,
  canEditScores,
  reactions,
  comments,
  timeEntries = [],
  onAwardPlacement,
  onAwardBatchPlacements,
  onAwardBatchTimes,
  onManualScore,
  onToggleReaction,
  onOpenInteractions,
  onOpenPlayerMedals,
}) => {
  const { tr } = usePreferences();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState<string>('');

  const [batchOpen, setBatchOpen] = useState(false);
  const [draftPlaces, setDraftPlaces] = useState<Record<string, PodiumPlace | null>>({});
  const [draftTimes, setDraftTimes] = useState<
    Record<string, { minutes: string; seconds: string }>
  >({});
  const [timeValidationError, setTimeValidationError] = useState<string | null>(
    null
  );
  const [batchBusy, setBatchBusy] = useState(false);

  // Niente è modificabile o visibile per assegnare punteggi nelle stagioni precedenti!
  const effectiveCanEdit = Boolean(canEditScores && !isPastSeason);
  const isTimeBasedSeason = seasonNumber >= 2;

  useEffect(() => {
    setBatchOpen(false);
    setEditingUserId(null);
    setDraftPlaces({});
    setDraftTimes({});
    setTimeValidationError(null);
  }, [seasonNumber, isPastSeason, activeGame?.id]);

  const contextGameId = activeGame ? activeGame.id : 'overall';
  const barColor = activeGame ? activeGame.accentColor : '#9CBCF8';

  const firstPts = activeGame ? getPointsForPlace(1, activeGame.pointsPerWin) : 0;
  const secondPts = activeGame ? getPointsForPlace(2, activeGame.pointsPerWin) : 0;
  const thirdPts = activeGame ? getPointsForPlace(3, activeGame.pointsPerWin) : 0;

  // Statistiche tempi per riga nel gioco attivo (best & avg)
  const playerTimeSummaryByUser = useMemo(() => {
    const map = new Map<string, { best: number; avg: number; count: number }>();
    if (!activeGame || timeEntries.length === 0) return map;
    const grouped = new Map<string, number[]>();
    for (const t of timeEntries) {
      if (t.gameId !== activeGame.id || t.timeSeconds <= 0) continue;
      const arr = grouped.get(t.userId) ?? [];
      arr.push(t.timeSeconds);
      grouped.set(t.userId, arr);
    }
    for (const [uid, arr] of grouped.entries()) {
      const best = Math.min(...arr);
      const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      map.set(uid, { best, avg, count: arr.length });
    }
    return map;
  }, [activeGame, timeEntries]);

  // Dalla Stagione 2 in poi: tempo giornaliero (singolo gioco) o media tempi giornaliera (classifica generale)
  // da mostrare accanto al badge "Admin gruppo" nella riga del giocatore.
  // Usa la giornata odierna se ha già tempi registrati, altrimenti l'ultima giornata cronometrata della stagione.
  const { dailyTimeBadgeByUser, dailyBadgeIsToday } = useMemo(() => {
    const map = new Map<string, number>();
    if (seasonNumber < 2 || timeEntries.length === 0) {
      return { dailyTimeBadgeByUser: map, dailyBadgeIsToday: true };
    }

    const relevantEntries = activeGame
      ? timeEntries.filter(
          (t) => t.gameId === activeGame.id && t.timeSeconds > 0
        )
      : timeEntries.filter((t) => t.timeSeconds > 0);

    if (relevantEntries.length === 0) {
      return { dailyTimeBadgeByUser: map, dailyBadgeIsToday: true };
    }

    const todayKey = getPuzzleDayKey();
    const hasToday =
      !isPastSeason && relevantEntries.some((t) => t.puzzleDay === todayKey);
    const targetDay = hasToday
      ? todayKey
      : relevantEntries.reduce(
          (max, t) => (t.puzzleDay > max ? t.puzzleDay : max),
          ''
        );

    if (!targetDay) {
      return { dailyTimeBadgeByUser: map, dailyBadgeIsToday: hasToday };
    }

    if (activeGame) {
      for (const t of relevantEntries) {
        if (t.puzzleDay === targetDay) {
          map.set(t.userId, t.timeSeconds);
        }
      }
    } else {
      const grouped = new Map<string, number[]>();
      for (const t of relevantEntries) {
        if (t.puzzleDay === targetDay) {
          const arr = grouped.get(t.userId) ?? [];
          arr.push(t.timeSeconds);
          grouped.set(t.userId, arr);
        }
      }
      for (const [uid, arr] of grouped.entries()) {
        map.set(
          uid,
          Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)
        );
      }
    }

    return { dailyTimeBadgeByUser: map, dailyBadgeIsToday: hasToday };
  }, [seasonNumber, isPastSeason, activeGame, timeEntries]);

  const resolvedPreview = useMemo(() => {
    if (!activeGame) return new Map<string, { effectiveRank: number; pointsAwarded: number }>();
    const inputs: DailyPlacementInput[] = [];
    for (const [userId, place] of Object.entries(draftPlaces)) {
      if (place === 1 || place === 2 || place === 3) {
        inputs.push({ userId, place });
      }
    }
    const resolved = resolveDailyPlacementsWithTies(inputs, activeGame.pointsPerWin);
    const map = new Map<string, { effectiveRank: number; pointsAwarded: number }>();
    for (const r of resolved) {
      map.set(r.userId, {
        effectiveRank: r.effectiveRank,
        pointsAwarded: r.pointsAwarded,
      });
    }
    return map;
  }, [draftPlaces, activeGame]);

  const { resolvedTimePreview, invalidTimeUserIds } = useMemo(() => {
    const map = new Map<
      string,
      { timeSeconds: number; effectiveRank: number; pointsAwarded: number }
    >();
    const invalid = new Set<string>();
    if (!activeGame) return { resolvedTimePreview: map, invalidTimeUserIds: invalid };

    const inputs: DailyTimeEntryInput[] = [];
    for (const [userId, raw] of Object.entries(draftTimes)) {
      const mTrim = raw.minutes.trim();
      const sTrim = raw.seconds.trim();
      if (mTrim === '' && sTrim === '') continue;
      const total = parseMinutesSecondsToTotal(raw.minutes, raw.seconds);
      if (total === null) {
        invalid.add(userId);
      } else {
        inputs.push({ userId, timeSeconds: total });
      }
    }
    const resolved = resolveDailyTimesWithTies(inputs, activeGame.pointsPerWin);
    for (const r of resolved) {
      map.set(r.userId, {
        timeSeconds: r.timeSeconds,
        effectiveRank: r.effectiveRank,
        pointsAwarded: r.pointsAwarded,
      });
    }
    return { resolvedTimePreview: map, invalidTimeUserIds: invalid };
  }, [draftTimes, activeGame]);

  const handleSinglePlacement = async (userId: string, place: PodiumPlace) => {
    const key = `${userId}-place-${place}`;
    setBusyKey(key);
    try {
      await onAwardPlacement(userId, place);
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmBatch = async () => {
    const inputs: DailyPlacementInput[] = [];
    for (const [userId, place] of Object.entries(draftPlaces)) {
      if (place === 1 || place === 2 || place === 3) {
        inputs.push({ userId, place });
      }
    }
    if (inputs.length === 0) return;

    setBatchBusy(true);
    try {
      await onAwardBatchPlacements(inputs);
      setDraftPlaces({});
      setBatchOpen(false);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleConfirmBatchTimes = async () => {
    if (!onAwardBatchTimes) return;
    if (invalidTimeUserIds.size > 0) {
      setTimeValidationError(
        tr(
          'Controlla i tempi evidenziati: inserisci minuti (0-599) e secondi (0-59) con tempo maggiore di 0:00.',
          'Check highlighted times: enter minutes (0-599) and seconds (0-59) greater than 0:00.'
        )
      );
      return;
    }

    const entries: DailyTimeEntryInput[] = [];
    for (const [userId, preview] of resolvedTimePreview.entries()) {
      entries.push({ userId, timeSeconds: preview.timeSeconds });
    }
    if (entries.length === 0) return;

    setTimeValidationError(null);
    setBatchBusy(true);
    try {
      await onAwardBatchTimes(entries);
      setDraftTimes({});
      setBatchOpen(false);
    } catch (err) {
      setTimeValidationError(
        err instanceof Error
          ? err.message
          : tr('Errore nel salvataggio dei tempi.', 'Error saving times.')
      );
    } finally {
      setBatchBusy(false);
    }
  };

  const updateDraftTimeField = (
    userId: string,
    field: 'minutes' | 'seconds',
    rawVal: string
  ) => {
    const cleaned = rawVal.replace(/[^\d]/g, '').slice(0, field === 'seconds' ? 2 : 3);
    setTimeValidationError(null);
    setDraftTimes((prev) => ({
      ...prev,
      [userId]: {
        minutes: prev[userId]?.minutes ?? '',
        seconds: prev[userId]?.seconds ?? '',
        [field]: cleaned,
      },
    }));
  };

  const startManualEdit = (row: LeaderboardRow) => {
    setEditingUserId(row.user.id);
    setManualValue(String(row.points));
  };

  const saveManualEdit = async (userId: string) => {
    const parsed = Number.parseInt(manualValue, 10);
    if (Number.isNaN(parsed) || parsed < 0) return;
    setBusyKey(`${userId}-manual`);
    try {
      await onManualScore(userId, parsed);
      setEditingUserId(null);
    } finally {
      setBusyKey(null);
    }
  };

  if (rows.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={tr('Classifica dettagliata', 'Detailed leaderboard')}
      className="space-y-3"
    >
      {/* Pannello rapido assegnazione punteggi:
          - Stagione 1: Podio 1°/2°/3° con gestione parimerito
          - Stagione 2+: Inserimento Tempi (minuti e secondi) con calcolo automatico punti
          - Stagioni passate: nascosto completamente anche agli admin! */}
      {effectiveCanEdit && activeGame && (
        isTimeBasedSeason ? (
          <div className="rounded-2xl border border-queens-sky/70 bg-queens-skySoft/45 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-queens-skyDeep" />
                <div>
                  <p className="text-xs font-bold text-queens-ink">
                    {tr(
                      'Assegna Punteggi tramite Tempi (minuti e secondi)',
                      'Assign Scores via Completion Times (minutes & seconds)'
                    )}
                  </p>
                  <p className="text-[11px] text-queens-muted">
                    {tr(
                      `Inserisci il tempo di chi ha giocato (lascia vuoto chi non ha giocato). Tempi più bassi = migliore posizione (+${firstPts}/+${secondPts}/+${thirdPts} pt, parimerito automatico).`,
                      `Enter each player's time (leave blank if they didn't play). Lower time = better rank (+${firstPts}/+${secondPts}/+${thirdPts} pt, automatic ties).`
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setBatchOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-xl border border-queens-sky bg-white px-3 py-1.5 text-xs font-bold text-queens-skyDeep transition hover:bg-queens-skySoft"
              >
                <span>
                  {batchOpen
                    ? tr('Chiudi pannello', 'Close panel')
                    : tr('Inserisci tempi', 'Enter times')}
                </span>
                {batchOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {batchOpen && (
              <div className="mt-3 space-y-2 border-t border-queens-sky/40 pt-3">
                {rows.map((r) => {
                  const draft = draftTimes[r.user.id] ?? {
                    minutes: '',
                    seconds: '',
                  };
                  const preview = resolvedTimePreview.get(r.user.id);
                  const isInvalid = invalidTimeUserIds.has(r.user.id);

                  return (
                    <div
                      key={r.user.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 ${
                        isInvalid
                          ? 'border-queens-coral'
                          : 'border-queens-border'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-queens-ink">
                          {r.fullName}
                        </span>
                        {preview && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-queens-sageSoft border border-queens-sage px-2 py-0.5 text-[10px] font-bold text-queens-sageDeep">
                            {preview.effectiveRank <= 3
                              ? tr(
                                  `${formatDurationSeconds(
                                    preview.timeSeconds
                                  )} · ${preview.effectiveRank}° → +${
                                    preview.pointsAwarded
                                  } pt`,
                                  `${formatDurationSeconds(
                                    preview.timeSeconds
                                  )} · #${preview.effectiveRank} → +${
                                    preview.pointsAwarded
                                  } pt`
                                )
                              : tr(
                                  `${formatDurationSeconds(
                                    preview.timeSeconds
                                  )} · ${preview.effectiveRank}° → 0 pt`,
                                  `${formatDurationSeconds(
                                    preview.timeSeconds
                                  )} · #${preview.effectiveRank} → 0 pt`
                                )}
                          </span>
                        )}
                        {isInvalid && (
                          <span className="ml-2 text-[10px] font-bold text-queens-coralDeep">
                            {tr('Tempo non valido', 'Invalid time')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-queens-muted">
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={draft.minutes}
                            onChange={(e) =>
                              updateDraftTimeField(
                                r.user.id,
                                'minutes',
                                e.target.value
                              )
                            }
                            aria-label={tr(
                              `Minuti di ${r.fullName}`,
                              `Minutes for ${r.fullName}`
                            )}
                            className="w-14 rounded-lg border border-queens-border bg-queens-canvas px-2 py-1 text-center text-xs font-bold text-queens-ink outline-none focus:border-queens-sky"
                          />
                          <span>min</span>
                        </label>
                        <span className="text-xs font-extrabold text-queens-muted">
                          :
                        </span>
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-queens-muted">
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="00"
                            value={draft.seconds}
                            onChange={(e) =>
                              updateDraftTimeField(
                                r.user.id,
                                'seconds',
                                e.target.value
                              )
                            }
                            aria-label={tr(
                              `Secondi di ${r.fullName}`,
                              `Seconds for ${r.fullName}`
                            )}
                            className="w-14 rounded-lg border border-queens-border bg-queens-canvas px-2 py-1 text-center text-xs font-bold text-queens-ink outline-none focus:border-queens-sky"
                          />
                          <span>sec</span>
                        </label>
                      </div>
                    </div>
                  );
                })}

                {timeValidationError && (
                  <p className="rounded-xl border border-queens-coral/60 bg-queens-coralSoft/50 px-3 py-2 text-xs font-semibold text-queens-coralDeep">
                    {timeValidationError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTimes({});
                      setTimeValidationError(null);
                    }}
                    className="rounded-xl border border-queens-border bg-white px-3 py-1.5 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
                  >
                    {tr('Azzera tempi', 'Clear times')}
                  </button>
                  <button
                    type="button"
                    disabled={
                      batchBusy ||
                      resolvedTimePreview.size === 0 ||
                      invalidTimeUserIds.size > 0
                    }
                    onClick={() => void handleConfirmBatchTimes()}
                    className="rounded-xl bg-queens-sageDeep px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                  >
                    {batchBusy
                      ? tr('Salvataggio...', 'Saving...')
                      : tr(
                          'Calcola e assegna punteggi',
                          'Calculate & assign scores'
                        )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
        <div className="rounded-2xl border border-queens-sky/70 bg-queens-skySoft/45 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListOrdered className="h-4 w-4 text-queens-skyDeep" />
              <div>
                <p className="text-xs font-bold text-queens-ink">
                  {tr(
                    'Assegna Podio del Giorno (gestione automatica parimerito)',
                    'Assign Daily Podium (automatic tie handling)'
                  )}
                </p>
                <p className="text-[11px] text-queens-muted">
                  {tr(
                    `Ogni parimerito vale una posizione: puoi assegnare più 1° (+${firstPts} pt), più 2° (+${secondPts} pt) e più 3° (+${thirdPts} pt) nello stesso giorno.`,
                    `Every tied group counts as one place: you can assign multiple 1st (+${firstPts} pt), 2nd (+${secondPts} pt), and 3rd (+${thirdPts} pt) on the same day.`
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setBatchOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-xl border border-queens-sky bg-white px-3 py-1.5 text-xs font-bold text-queens-skyDeep transition hover:bg-queens-skySoft"
            >
              <span>
                {batchOpen
                  ? tr('Chiudi pannello', 'Close panel')
                  : tr('Assegna con parimerito', 'Assign with ties')}
              </span>
              {batchOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {batchOpen && (
            <div className="mt-3 space-y-2 border-t border-queens-sky/40 pt-3">
              {rows.map((r) => {
                const chosen = draftPlaces[r.user.id] ?? null;
                const preview = resolvedPreview.get(r.user.id);
                return (
                  <div
                    key={r.user.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-queens-border bg-white px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-queens-ink">
                        {r.fullName}
                      </span>
                      {preview && (
                        <span className="ml-2 inline-flex items-center rounded-full bg-queens-sageSoft border border-queens-sage px-2 py-0.5 text-[10px] font-bold text-queens-sageDeep">
                          {preview.effectiveRank <= 3
                            ? tr(
                                `${preview.effectiveRank}° effettivo → +${preview.pointsAwarded} pt`,
                                `Effective #${preview.effectiveRank} → +${preview.pointsAwarded} pt`
                              )
                            : tr(
                                `${preview.effectiveRank}° effettivo → 0 pt`,
                                `Effective #${preview.effectiveRank} → 0 pt`
                              )}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {([1, 2, 3] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() =>
                            setDraftPlaces((prev) => ({
                              ...prev,
                              [r.user.id]: prev[r.user.id] === p ? null : p,
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                            chosen === p
                              ? p === 1
                                ? 'border-amber-400 bg-amber-100 text-amber-900'
                                : p === 2
                                ? 'border-slate-400 bg-slate-200 text-slate-900'
                                : 'border-orange-300 bg-orange-100 text-orange-900'
                              : 'border-queens-border bg-queens-canvas text-queens-muted hover:text-queens-ink'
                          }`}
                        >
                          {p === 1
                            ? tr('🥇 1°', '🥇 1st')
                            : p === 2
                            ? tr('🥈 2°', '🥈 2nd')
                            : tr('🥉 3°', '🥉 3rd')}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPlaces((prev) => ({ ...prev, [r.user.id]: null }))
                        }
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                          chosen === null
                            ? 'border-queens-sky/60 bg-queens-skySoft text-queens-skyDeep'
                            : 'border-queens-border bg-white text-queens-muted hover:text-queens-ink'
                        }`}
                      >
                        0 pt
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDraftPlaces({})}
                  className="rounded-xl border border-queens-border bg-white px-3 py-1.5 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
                >
                  {tr('Azzera selezione', 'Clear selection')}
                </button>
                <button
                  type="button"
                  disabled={batchBusy || resolvedPreview.size === 0}
                  onClick={() => void handleConfirmBatch()}
                  className="rounded-xl bg-queens-sageDeep px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                >
                  {batchBusy
                    ? tr('Salvataggio...', 'Saving...')
                    : tr(
                        'Conferma risultati del giorno',
                        'Confirm daily results'
                      )}
                </button>
              </div>
            </div>
          )}
        </div>
        )
      )}

      {rows.map((row) => {
        const rowReactions = reactions.filter(
          (r) => r.gameId === contextGameId && r.targetUserId === row.user.id
        );
        const rowComments = comments.filter(
          (c) => c.gameId === contextGameId && c.targetUserId === row.user.id
        );

        const emojiCounts = REACTION_EMOJIS.map((emoji) => {
          const matching = rowReactions.filter((r) => r.emoji === emoji);
          return {
            emoji,
            count: matching.length,
            userReacted: matching.some((r) => r.userId === currentUser.id),
          };
        });

        const activeEmojis = emojiCounts.filter((e) => e.count > 0);
        const isEditing = editingUserId === row.user.id;
        const isRowGroupAdmin = Boolean(groupAdminIds?.includes(row.user.id));

        return (
          <div
            key={row.user.id}
            className="rounded-2xl border border-queens-border bg-white p-3.5 sm:p-4 shadow-sm transition hover:border-queens-sky/70"
          >
            {/* Riga superiore: Posizione + Nome Cognome + Punteggio */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    row.rank === 1
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : row.rank === 2
                      ? 'bg-slate-100 text-slate-700 border border-slate-300'
                      : row.rank === 3
                      ? 'bg-orange-50 text-orange-800 border border-orange-200'
                      : 'bg-queens-canvas text-queens-muted border border-queens-border'
                  }`}
                >
                  {row.rank}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-queens-ink">
                      {row.fullName}
                    </span>
                    {reigningPodiumByUserId?.get(row.user.id) && (
                      <ReigningChampionStar
                        place={reigningPodiumByUserId.get(row.user.id)}
                        seasonNumber={reigningSeasonNumber}
                        interactive
                      />
                    )}
                    {row.user.id === currentUser.id && (
                      <span className="rounded-full bg-queens-skySoft px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep">
                        {tr('Tu', 'You')}
                      </span>
                    )}
                    {isRowGroupAdmin && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                        title={tr('Amministratore del gruppo', 'Group administrator')}
                      >
                        <Crown className="h-2.5 w-2.5" />
                        {tr('Admin gruppo', 'Group admin')}
                      </span>
                    )}
                    {seasonNumber >= 2 &&
                      dailyTimeBadgeByUser.has(row.user.id) && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-queens-sky/70 bg-queens-skySoft/80 px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep"
                          title={
                            activeGame
                              ? tr(
                                  `Tempo giornaliero su ${activeGame.name}`,
                                  `Daily time on ${activeGame.name}`
                                )
                              : tr(
                                  'Media dei tempi giornaliera sui giochi di oggi',
                                  "Today's average completion time across games"
                                )
                          }
                        >
                          <Timer className="h-2.5 w-2.5 shrink-0" />
                          <span>
                            {activeGame
                              ? dailyBadgeIsToday
                                ? tr(
                                    `Oggi: ${formatDurationSeconds(
                                      dailyTimeBadgeByUser.get(row.user.id)!
                                    )}`,
                                    `Today: ${formatDurationSeconds(
                                      dailyTimeBadgeByUser.get(row.user.id)!
                                    )}`
                                  )
                                : tr(
                                    `Tempo: ${formatDurationSeconds(
                                      dailyTimeBadgeByUser.get(row.user.id)!
                                    )}`,
                                    `Time: ${formatDurationSeconds(
                                      dailyTimeBadgeByUser.get(row.user.id)!
                                    )}`
                                  )
                              : dailyBadgeIsToday
                              ? tr(
                                  `Media oggi: ${formatDurationSeconds(
                                    dailyTimeBadgeByUser.get(row.user.id)!
                                  )}`,
                                  `Today avg: ${formatDurationSeconds(
                                    dailyTimeBadgeByUser.get(row.user.id)!
                                  )}`
                                )
                              : tr(
                                  `Media giorno: ${formatDurationSeconds(
                                    dailyTimeBadgeByUser.get(row.user.id)!
                                  )}`,
                                  `Day avg: ${formatDurationSeconds(
                                    dailyTimeBadgeByUser.get(row.user.id)!
                                  )}`
                                )}
                          </span>
                        </span>
                      )}
                    {row.bonusPoints > 0 && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-queens-sage bg-queens-sageSoft px-2 py-0.5 text-[10px] font-bold text-queens-sageDeep"
                        title={tr(
                          'Bonus En Plein (+3 pt per ogni giornata con 1° posto in tutti i giochi)',
                          'Clean Sweep Bonus (+3 pt for each day finishing 1st in all games)'
                        )}
                      >
                        🌟 +{row.bonusPoints} bonus
                      </span>
                    )}
                    {row.tieBreakReason === 'h2h' && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-queens-lavender bg-queens-lavenderSoft px-2 py-0.5 text-[10px] font-bold text-queens-lavenderDeep"
                        title={tr(
                          'Posizione davanti a pari punti grazie agli scontri diretti giornalieri',
                          'Ranked ahead on equal points via daily head-to-head tiebreaker'
                        )}
                      >
                        ⚔️ {tr('Scontri diretti', 'Head-to-head')}
                      </span>
                    )}
                  </div>
                  {activeGame && (
                    <p className="text-[11px] text-queens-muted">
                      {formatPodiumSummary(row.wins, row.seconds, row.thirds)}
                      {(() => {
                        const ts = playerTimeSummaryByUser.get(row.user.id);
                        if (!ts) return null;
                        return (
                          <span className="ml-2 font-semibold text-queens-skyDeep">
                            · ⏱ {tr('PB', 'PB')} {formatDurationSeconds(ts.best)} ·{' '}
                            {tr('Media', 'Avg')} {formatDurationSeconds(ts.avg)}
                          </span>
                        );
                      })()}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!activeGame && onOpenPlayerMedals && (
                  <button
                    type="button"
                    onClick={() => onOpenPlayerMedals(row)}
                    aria-label={tr(
                      `Premi e medagliere di ${row.fullName}`,
                      `Awards and trophy case for ${row.fullName}`
                    )}
                    title={tr(
                      `Premi e medagliere di ${row.fullName}`,
                      `Awards and trophy case for ${row.fullName}`
                    )}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-queens-border bg-queens-canvas text-queens-skyDeep shadow-sm transition hover:border-queens-sky hover:bg-queens-skySoft"
                  >
                    <Info className="h-4 w-4" />
                  </button>
                )}
                <span className="rounded-xl bg-queens-canvas px-3 py-1 text-sm font-extrabold text-queens-ink border border-queens-border">
                  {formatPointsLabel(row.points)}
                </span>
              </div>
            </div>

            {/* Barra orizzontale proporzionale anti-overflow */}
            <div className="mt-3 w-full overflow-hidden rounded-full bg-queens-canvas h-3 border border-queens-border/80">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${row.barWidthPercent}%`,
                  backgroundColor: barColor,
                }}
                aria-label={tr(
                  `Barra punteggio ${row.fullName}: ${row.points} punti`,
                  `Score bar for ${row.fullName}: ${row.points} points`
                )}
              />
            </div>

            {/* Bottoni rapidi per Amministratore del gruppo (nascosti nelle stagioni passate!):
                - Stagione 1: Primo / Secondo / Terzo posto + Modifica manuale
                - Stagione 2+: i punteggi si assegnano tramite i tempi sopra; resta solo Modifica manuale per correzioni */}
            {effectiveCanEdit && activeGame && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-queens-border/70 pt-2.5">
                {!isTimeBasedSeason && (
                  <>
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleSinglePlacement(row.user.id, 1)}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                    >
                      <span>
                        {tr(
                          `🥇 Primo posto (+${firstPts} pt)`,
                          `🥇 1st place (+${firstPts} pt)`
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleSinglePlacement(row.user.id, 2)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-200 disabled:opacity-50"
                    >
                      <span>
                        {tr(
                          `🥈 Secondo posto (+${secondPts} pt)`,
                          `🥈 2nd place (+${secondPts} pt)`
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleSinglePlacement(row.user.id, 3)}
                      className="inline-flex items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-900 transition hover:bg-orange-100 disabled:opacity-50"
                    >
                      <span>
                        {tr(
                          `🥉 Terzo posto (+${thirdPts} pt)`,
                          `🥉 3rd place (+${thirdPts} pt)`
                        )}
                      </span>
                    </button>
                  </>
                )}

                {!isEditing ? (
                  <button
                    type="button"
                    onClick={() => startManualEdit(row)}
                    className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-white px-2.5 py-1.5 text-xs font-semibold text-queens-muted transition hover:border-queens-sky hover:text-queens-skyDeep"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{tr('Modifica', 'Edit')}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sky bg-queens-skySoft/60 px-2 py-1">
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      className="w-16 rounded-lg border border-queens-border bg-white px-2 py-0.5 text-xs font-bold text-queens-ink outline-none"
                      aria-label={tr(
                        `Modifica punteggio manuale di ${row.fullName}`,
                        `Edit manual score for ${row.fullName}`
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => void saveManualEdit(row.user.id)}
                      className="rounded-lg bg-queens-sageDeep p-1 text-white hover:opacity-90"
                      title={tr('Salva punteggio', 'Save score')}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUserId(null)}
                      className="rounded-lg bg-slate-200 p-1 text-slate-700 hover:bg-slate-300"
                      title={tr('Annulla', 'Cancel')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Reazioni Emoji + Pop-Up Commenti */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-queens-border/60 pt-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {REACTION_EMOJIS.map((emoji) => {
                  const stat = emojiCounts.find((e) => e.emoji === emoji)!;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => void onToggleReaction(row.user.id, emoji)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                        stat.userReacted
                          ? 'border-queens-skyDeep bg-queens-skySoft font-bold text-queens-skyDeep'
                          : stat.count > 0
                          ? 'border-queens-border bg-queens-canvas text-queens-ink hover:border-queens-sky'
                          : 'border-transparent bg-transparent text-queens-muted opacity-70 hover:border-queens-border hover:bg-queens-canvas hover:opacity-100'
                      }`}
                      title={tr(`Reagisci con ${emoji}`, `React with ${emoji}`)}
                    >
                      <span>{emoji}</span>
                      {stat.count > 0 && (
                        <span className="text-[11px]">{stat.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50/90 px-2.5 py-1 text-[11px] font-bold text-amber-900 dark:border-amber-500/45 dark:bg-amber-950/70 dark:text-amber-100"
                  title={tr(
                    'Giorni trascorsi al 1° posto in questa classifica (aggiornamento giornaliero alle 09:00)',
                    'Days spent in 1st place in this leaderboard (updated daily at 09:00)'
                  )}
                >
                  <Crown className="h-3 w-3 shrink-0" />
                  <span>
                    {row.daysFirst}{' '}
                    {row.daysFirst === 1
                      ? tr('giorno 1°', 'day 1st')
                      : tr('giorni 1°', 'days 1st')}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => onOpenInteractions(row)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-queens-border bg-queens-canvas px-2.5 py-1 text-xs font-semibold text-queens-muted transition hover:border-queens-sky hover:bg-queens-skySoft hover:text-queens-skyDeep"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>
                    {rowComments.length > 0
                      ? `${rowComments.length} ${
                          rowComments.length === 1
                            ? tr('messaggio', 'comment')
                            : tr('messaggi', 'comments')
                        }`
                      : activeEmojis.length > 0
                      ? tr('Dettagli & commenti', 'Details & comments')
                      : tr('Commenta', 'Comment')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
};
