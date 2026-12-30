import { getDisplayName } from './constants';
import { formatDurationSeconds, getPlayableMembers } from './scoring';
import type {
  BonusScoreEntry,
  ChatMessage,
  DailyBonusDateEntry,
  DailyScoreSnapshotEntry,
  Game,
  GameTimeEntry,
  LeaderboardRow,
  ScoreEntry,
  Season,
  User,
} from '../types/models';

export const RACE_CHART_PALETTE = [
  '#3B82F6', // Sky Blue
  '#F59E0B', // Amber Gold
  '#10B981', // Emerald
  '#A855F7', // Purple
  '#EF4444', // Coral Red
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#84CC16', // Lime
];

export function getPuzzleDayKey(isoOrDate: string | Date = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
  const y = get('year');
  const m = get('month');
  const day = get('day');
  const hour = get('hour') % 24;
  const utcDate = new Date(Date.UTC(y, m - 1, hour < 9 ? day - 1 : day));
  return utcDate.toISOString().slice(0, 10);
}

function shiftIsoDay(dayIso: string, deltaDays: number): string {
  const [y, m, d] = dayIso.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function normalizeSpacesLower(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function formatDayShort(dayIso: string, lang: 'it' | 'en'): string {
  const parts = dayIso.split('-');
  if (parts.length !== 3) return dayIso;
  const [, mm, dd] = parts;
  return lang === 'en' ? `${mm}/${dd}` : `${dd}/${mm}`;
}

export function formatDayFull(dayIso: string, lang: 'it' | 'en'): string {
  const parts = dayIso.split('-');
  if (parts.length !== 3) return dayIso;
  const [yyyy, mm, dd] = parts;
  return lang === 'en' ? `${mm}/${dd}/${yyyy}` : `${dd}/${mm}/${yyyy}`;
}

export interface RacePlayerSeries {
  user: User;
  fullName: string;
  color: string;
  /** Punti cumulativi per ogni giorno in `days` */
  cumulative: number[];
  /** Variazione punti (delta >= 0) guadagnata in ciascun giorno di `days` */
  dailyGain: number[];
}

export interface SeasonRaceData {
  days: string[];
  series: RacePlayerSeries[];
  /** Mappa [dayIndex][gameId][userId] -> punti guadagnati quel giorno su quel gioco */
  perGameDailyGain: Array<Record<string, Record<string, number>>>;
}

export interface BuildTimelineParams {
  members: User[];
  games: Game[];
  scores: ScoreEntry[];
  bonusScores?: BonusScoreEntry[];
  dailySnapshots?: DailyScoreSnapshotEntry[];
  dailyBonusDates?: DailyBonusDateEntry[];
  /** Tempi registrati (attivi dalla Stagione 2 in poi) */
  timeEntries?: GameTimeEntry[];
  /** Messaggi/log attività (usati per ricostruire automaticamente tutto lo storico della Stagione 1) */
  messages?: ChatMessage[];
  season?: Season | null;
  activeView?: 'overall' | string;
  selectedGameIds?: string[];
  now?: Date;
}

/**
 * Ricostruisce automaticamente snapshot giornalieri e bonus En Plein dai log `score_notice`
 * presenti nelle attività del gruppo, inclusi eventuali punteggi pre-esistenti (`da X a Y` con X > 0).
 */
export function mergeSnapshotsWithActivityMessages(
  playable: User[],
  games: Game[],
  dailySnapshots: DailyScoreSnapshotEntry[],
  dailyBonusDates: DailyBonusDateEntry[],
  messages: ChatMessage[] = [],
  season: Season | null = null
): {
  mergedSnapshots: DailyScoreSnapshotEntry[];
  mergedBonuses: DailyBonusDateEntry[];
} {
  if (messages.length === 0) {
    return {
      mergedSnapshots: dailySnapshots,
      mergedBonuses: dailyBonusDates,
    };
  }

  const seasonNum = season?.number ?? 1;
  const startMs =
    seasonNum > 1 && season?.startedAt ? Date.parse(season.startedAt) : null;
  const endMs =
    season?.status === 'completed' && season?.endedAt
      ? Date.parse(season.endedAt) + 60_000
      : null;

  const userByNormName = new Map<string, User>();
  for (const u of playable) {
    userByNormName.set(normalizeSpacesLower(getDisplayName(u)), u);
  }

  const gameByNormName = new Map<string, Game>();
  for (const g of games) {
    gameByNormName.set(normalizeSpacesLower(g.name), g);
  }

  // Mappa `${gameId}|${userId}|${puzzleDay}` -> points
  const snapMap = new Map<string, DailyScoreSnapshotEntry>();
  for (const s of dailySnapshots) {
    snapMap.set(`${s.gameId}|${s.userId}|${s.puzzleDay}`, { ...s });
  }

  const seenFirstNotice = new Set<string>();
  const bonusMap = new Map<string, DailyBonusDateEntry>();
  for (const b of dailyBonusDates) {
    bonusMap.set(`${b.userId}|${b.puzzleDay}`, { ...b });
  }

  const sortedNotices = messages
    .filter((m) => m.kind === 'score_notice')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const scoreRegex =
    /^@\S+\s+ha modificato il punteggio di\s+(.+?)\s+\((.+?)\)\s+da\s+(\d+)\s+a\s+(\d+)$/;
  const bonusRegex =
    /^🌟 Bonus En Plein!\s+(.+?)\s+è arrivato 1° in tutti i giochi di oggi e riceve \+(\d+) punti bonus!$/;

  for (const msg of sortedNotices) {
    const tMs = Date.parse(msg.createdAt);
    if (startMs !== null && !Number.isNaN(tMs) && tMs < startMs) continue;
    if (endMs !== null && !Number.isNaN(tMs) && tMs > endMs) continue;

    const puzzleDay = getPuzzleDayKey(msg.createdAt);
    const mScore = msg.message.match(scoreRegex);
    if (mScore) {
      const [, rawUser, rawGame, rawFrom, rawTo] = mScore;
      const user = userByNormName.get(normalizeSpacesLower(rawUser));
      const game = gameByNormName.get(normalizeSpacesLower(rawGame));
      if (!user || !game) continue;

      const fromPts = Number.parseInt(rawFrom, 10);
      const toPts = Number.parseInt(rawTo, 10);
      const pairKey = `${game.id}|${user.id}`;

      if (!seenFirstNotice.has(pairKey)) {
        seenFirstNotice.add(pairKey);
        if (fromPts > 0) {
          const prevDay = shiftIsoDay(puzzleDay, -1);
          const hasEarlier = Array.from(snapMap.values()).some(
            (s) =>
              s.gameId === game.id &&
              s.userId === user.id &&
              s.puzzleDay <= prevDay
          );
          if (!hasEarlier) {
            snapMap.set(`${game.id}|${user.id}|${prevDay}`, {
              gameId: game.id,
              userId: user.id,
              puzzleDay: prevDay,
              points: fromPts,
            });
          }
        }
      }

      snapMap.set(`${game.id}|${user.id}|${puzzleDay}`, {
        gameId: game.id,
        userId: user.id,
        puzzleDay,
        points: toPts,
      });
      continue;
    }

    const mBonus = msg.message.match(bonusRegex);
    if (mBonus) {
      const [, rawUser, rawBonusPts] = mBonus;
      const user = userByNormName.get(normalizeSpacesLower(rawUser));
      if (!user) continue;
      const bKey = `${user.id}|${puzzleDay}`;
      if (!bonusMap.has(bKey)) {
        bonusMap.set(bKey, {
          userId: user.id,
          puzzleDay,
          points: Number.parseInt(rawBonusPts, 10),
        });
      }
    }
  }

  return {
    mergedSnapshots: Array.from(snapMap.values()),
    mergedBonuses: Array.from(bonusMap.values()),
  };
}

export function buildSeasonRaceSeries({
  members,
  games,
  scores,
  bonusScores = [],
  dailySnapshots = [],
  dailyBonusDates = [],
  messages = [],
  season = null,
  activeView = 'overall',
  selectedGameIds,
  now = new Date(),
}: BuildTimelineParams): SeasonRaceData {
  const playable = getPlayableMembers(members);
  if (playable.length === 0 || games.length === 0) {
    return { days: [], series: [], perGameDailyGain: [] };
  }

  const { mergedSnapshots, mergedBonuses } = mergeSnapshotsWithActivityMessages(
    playable,
    games,
    dailySnapshots,
    dailyBonusDates,
    messages,
    season
  );

  const validGameIds = new Set(games.map((g) => g.id));
  const includedGameIds =
    activeView === 'overall'
      ? new Set(
          (selectedGameIds ?? games.map((g) => g.id)).filter((id) =>
            validGameIds.has(id)
          )
        )
      : new Set([activeView]);

  const includeBonuses =
    activeView === 'overall' &&
    validGameIds.size > 0 &&
    includedGameIds.size === validGameIds.size;

  const candidateDays: string[] = [];
  for (const s of mergedSnapshots) {
    if (validGameIds.has(s.gameId)) candidateDays.push(s.puzzleDay);
  }
  for (const b of mergedBonuses) {
    candidateDays.push(b.puzzleDay);
  }
  for (const sc of scores) {
    if (sc.points > 0 && validGameIds.has(sc.gameId)) {
      candidateDays.push(getPuzzleDayKey(sc.updatedAt));
    }
  }

  if (candidateDays.length === 0) {
    const today = getPuzzleDayKey(now);
    return {
      days: [today],
      series: playable.map((user, idx) => ({
        user,
        fullName: getDisplayName(user),
        color: RACE_CHART_PALETTE[idx % RACE_CHART_PALETTE.length],
        cumulative: [0],
        dailyGain: [0],
      })),
      perGameDailyGain: [{}],
    };
  }

  candidateDays.sort();
  const startDay = candidateDays[0];
  const isCompleted = season?.status === 'completed';
  const rawEndDay =
    isCompleted && season?.endedAt
      ? getPuzzleDayKey(season.endedAt)
      : getPuzzleDayKey(now);
  const maxCandidate = candidateDays[candidateDays.length - 1];
  const endDay = [rawEndDay, maxCandidate, startDay].sort()[2];

  const days: string[] = [];
  const cursor = new Date(`${startDay}T00:00:00Z`);
  const endUtc = new Date(`${endDay}T00:00:00Z`);
  let guard = 0;
  while (cursor <= endUtc && guard < 400) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }

  const snapIndex = new Map<
    string,
    Array<{ puzzleDay: string; points: number }>
  >();
  for (const s of mergedSnapshots) {
    const key = `${s.gameId}|${s.userId}`;
    const list = snapIndex.get(key) ?? [];
    list.push({ puzzleDay: s.puzzleDay, points: Math.max(0, s.points) });
    snapIndex.set(key, list);
  }
  for (const list of snapIndex.values()) {
    list.sort((a, b) => a.puzzleDay.localeCompare(b.puzzleDay));
  }

  const liveScoreIndex = new Map<string, ScoreEntry>();
  for (const sc of scores) {
    liveScoreIndex.set(`${sc.gameId}|${sc.userId}`, sc);
    const key = `${sc.gameId}|${sc.userId}`;
    if (!snapIndex.has(key) && sc.points > 0) {
      snapIndex.set(key, [
        { puzzleDay: getPuzzleDayKey(sc.updatedAt), points: sc.points },
      ]);
    }
  }

  const getGameCumulativeOnDay = (
    gameId: string,
    userId: string,
    day: string,
    isFinalDay: boolean
  ): number => {
    if (!isCompleted && isFinalDay) {
      const live = liveScoreIndex.get(`${gameId}|${userId}`);
      if (live) return Math.max(0, live.points);
    }
    const list = snapIndex.get(`${gameId}|${userId}`);
    if (!list) return 0;
    let latest = 0;
    for (const item of list) {
      if (item.puzzleDay <= day) {
        latest = item.points;
      } else {
        break;
      }
    }
    return Math.max(0, latest);
  };

  const getBonusCumulativeOnDay = (
    userId: string,
    day: string,
    isFinalDay: boolean
  ): number => {
    if (mergedBonuses.length === 0) {
      if (isFinalDay) {
        const agg = bonusScores.find((b) => b.userId === userId);
        return agg ? Math.max(0, agg.bonusPoints) : 0;
      }
      return 0;
    }
    let sum = 0;
    for (const b of mergedBonuses) {
      if (b.userId === userId && b.puzzleDay <= day) {
        sum += Math.max(0, b.points);
      }
    }
    return sum;
  };

  const perGameDailyGain: Array<Record<string, Record<string, number>>> =
    days.map(() => ({}));

  for (const g of games) {
    for (const u of playable) {
      let prevPts = 0;
      for (let dIdx = 0; dIdx < days.length; dIdx += 1) {
        const isLast = dIdx === days.length - 1;
        const currPts = getGameCumulativeOnDay(g.id, u.id, days[dIdx], isLast);
        const delta = Math.max(0, currPts - prevPts);
        if (!perGameDailyGain[dIdx][g.id]) {
          perGameDailyGain[dIdx][g.id] = {};
        }
        perGameDailyGain[dIdx][g.id][u.id] = delta;
        prevPts = currPts;
      }
    }
  }

  const series: RacePlayerSeries[] = playable.map((user, idx) => {
    const cumulative: number[] = [];
    const dailyGain: number[] = [];
    let prevTotal = 0;

    for (let dIdx = 0; dIdx < days.length; dIdx += 1) {
      const day = days[dIdx];
      const isLast = dIdx === days.length - 1;
      let total = includeBonuses
        ? getBonusCumulativeOnDay(user.id, day, isLast)
        : 0;
      for (const g of games) {
        if (includedGameIds.has(g.id)) {
          total += getGameCumulativeOnDay(g.id, user.id, day, isLast);
        }
      }
      cumulative.push(total);
      dailyGain.push(Math.max(0, total - prevTotal));
      prevTotal = total;
    }

    return {
      user,
      fullName: getDisplayName(user),
      color: RACE_CHART_PALETTE[idx % RACE_CHART_PALETTE.length],
      cumulative,
      dailyGain,
    };
  });

  series.sort((a, b) => {
    const lastA = a.cumulative[a.cumulative.length - 1] ?? 0;
    const lastB = b.cumulative[b.cumulative.length - 1] ?? 0;
    if (lastB !== lastA) return lastB - lastA;
    return a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' });
  });

  return { days, series, perGameDailyGain };
}

/* ============================================================================
 * PODIO DEL GIORNO (per Card Esportabile WhatsApp)
 * ========================================================================== */
export interface DailyPodiumSnapshot {
  puzzleDay: string;
  isToday: boolean;
  rows: LeaderboardRow[];
}

export function computeDailyPodiumSnapshot(
  params: BuildTimelineParams
): DailyPodiumSnapshot {
  const race = buildSeasonRaceSeries(params);
  const today = getPuzzleDayKey(params.now ?? new Date());
  if (race.days.length === 0) {
    return { puzzleDay: today, isToday: true, rows: [] };
  }

  let chosenIdx = race.days.length - 1;
  for (let i = race.days.length - 1; i >= 0; i -= 1) {
    const anyGain = race.series.some((s) => (s.dailyGain[i] ?? 0) > 0);
    if (anyGain) {
      chosenIdx = i;
      break;
    }
  }

  const chosenDay = race.days[chosenIdx];
  const raw = race.series.map((s) => ({
    user: s.user,
    fullName: s.fullName,
    points: s.dailyGain[chosenIdx] ?? 0,
  }));

  raw.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' });
  });

  const maxPts = raw[0]?.points ?? 0;
  let currentRank = 1;
  const rows: LeaderboardRow[] = raw.map((r, idx) => {
    if (idx > 0 && r.points < raw[idx - 1].points) {
      currentRank += 1;
    }
    return {
      user: r.user,
      fullName: r.fullName,
      points: r.points,
      bonusPoints: 0,
      daysFirst: 0,
      wins: 0,
      seconds: 0,
      thirds: 0,
      rank: currentRank,
      barWidthPercent:
        maxPts > 0 ? Math.max(4, Math.round((r.points / maxPts) * 100)) : 0,
    };
  });

  return {
    puzzleDay: chosenDay,
    isToday: chosenDay === today,
    rows,
  };
}

/* ============================================================================
 * RADAR GIOCATORE & ARCHETIPI AUTOMATICI
 * ========================================================================== */
export interface PlayerRadarAxis {
  game: Game;
  points: number;
  maxGroupPoints: number;
  normalized: number;
  wins: number;
  podiums: number;
  rankInGroup: number;
}

export interface PlayerArchetype {
  key: string;
  titleIt: string;
  titleEn: string;
  descIt: string;
  descEn: string;
}

export interface PlayerRadarProfile {
  user: User;
  fullName: string;
  totalPoints: number;
  axes: PlayerRadarAxis[];
  archetype: PlayerArchetype;
}

export function computePlayerRadarProfile(
  targetUser: User,
  members: User[],
  games: Game[],
  scores: ScoreEntry[],
  bonusScores: BonusScoreEntry[] = []
): PlayerRadarProfile {
  const playable = getPlayableMembers(members);
  const fullName = getDisplayName(targetUser);

  const axes: PlayerRadarAxis[] = games.map((game) => {
    const gameScores = playable.map((u) => {
      const entry = scores.find(
        (s) => s.gameId === game.id && s.userId === u.id
      );
      return {
        userId: u.id,
        points: entry ? Math.max(0, entry.points) : 0,
        wins: entry ? Math.max(0, entry.wins) : 0,
        podiums: entry
          ? Math.max(0, entry.wins) +
            Math.max(0, entry.seconds ?? 0) +
            Math.max(0, entry.thirds ?? 0)
          : 0,
      };
    });

    const maxGroupPoints = Math.max(0, ...gameScores.map((gs) => gs.points));
    const distinctDesc = Array.from(
      new Set(gameScores.map((gs) => gs.points))
    ).sort((a, b) => b - a);

    const mine = gameScores.find((gs) => gs.userId === targetUser.id) ?? {
      userId: targetUser.id,
      points: 0,
      wins: 0,
      podiums: 0,
    };

    const rankInGroup =
      mine.points > 0 ? distinctDesc.indexOf(mine.points) + 1 : playable.length;
    const normalized =
      maxGroupPoints > 0 ? Math.round((mine.points / maxGroupPoints) * 100) : 0;

    return {
      game,
      points: mine.points,
      maxGroupPoints,
      normalized,
      wins: mine.wins,
      podiums: mine.podiums,
      rankInGroup,
    };
  });

  const userBonus =
    bonusScores.find((b) => b.userId === targetUser.id)?.bonusPoints ?? 0;
  const userSweeps =
    bonusScores.find((b) => b.userId === targetUser.id)?.sweepsCount ?? 0;
  const sumGamePoints = axes.reduce((acc, a) => acc + a.points, 0);
  const totalPoints = sumGamePoints + userBonus;
  const totalWins = axes.reduce((acc, a) => acc + a.wins, 0);
  const totalPodiums = axes.reduce((acc, a) => acc + a.podiums, 0);
  const totalSeconds = scores
    .filter((s) => s.userId === targetUser.id)
    .reduce((acc, s) => acc + Math.max(0, s.seconds ?? 0), 0);

  let archetype: PlayerArchetype;

  if (totalPoints === 0) {
    archetype = {
      key: 'rising_challenger',
      titleIt: 'Sfidante in Rampa di Lancio',
      titleEn: 'Rising Challenger',
      descIt:
        'Motori in riscaldamento: pronto a sbloccare i primi punti stagionali.',
      descEn:
        'Warming up the engines: ready to score the first points of the season.',
    };
  } else {
    const bestAxis = [...axes].sort(
      (a, b) => b.normalized - a.normalized || b.points - a.points
    )[0];
    const gamesScored = axes.filter((a) => a.points > 0).length;
    const minNormalized = Math.min(...axes.map((a) => a.normalized));
    const avgNormalized =
      axes.reduce((acc, a) => acc + a.normalized, 0) / Math.max(1, axes.length);
    const bestShare =
      sumGamePoints > 0 ? (bestAxis?.points ?? 0) / sumGamePoints : 0;

    if (userSweeps > 0 && avgNormalized >= 75) {
      archetype = {
        key: 'clean_sweep_master',
        titleIt: 'Signore degli En Plein',
        titleEn: 'Clean-Sweep Sovereign',
        descIt:
          'Capace di dominare tutti i puzzle nella stessa giornata senza punti deboli.',
        descEn:
          'Capable of sweeping every daily puzzle on the board without a weak spot.',
      };
    } else if (
      axes.length >= 3 &&
      gamesScored === axes.length &&
      minNormalized >= 50 &&
      avgNormalized >= 68
    ) {
      archetype = {
        key: 'all_rounder',
        titleIt: 'Tuttofare Completo',
        titleEn: 'Complete All-Rounder',
        descIt:
          'Rendimento equilibrato e competitivo su tutti i giochi della stagione.',
        descEn:
          'Balanced, competitive performance across every single puzzle game.',
      };
    } else if (
      bestAxis &&
      bestAxis.rankInGroup === 1 &&
      bestAxis.points >= 6 &&
      (bestShare >= 0.3 || bestAxis.normalized === 100)
    ) {
      archetype = {
        key: `dominator_${bestAxis.game.slug}`,
        titleIt: `Dominatore di ${bestAxis.game.name}`,
        titleEn: `${bestAxis.game.name} Dominator`,
        descIt: `Punto di riferimento del gruppo in ${bestAxis.game.name} (${bestAxis.points} pt).`,
        descEn: `Group benchmark in ${bestAxis.game.name} (${bestAxis.points} pt).`,
      };
    } else if (
      totalWins >= 3 &&
      totalPodiums > 0 &&
      totalWins / totalPodiums >= 0.55
    ) {
      archetype = {
        key: 'podium_sniper',
        titleIt: 'Cecchino dei Primi Posti',
        titleEn: 'First-Place Sniper',
        descIt:
          'Quando sale sul podio punta dritto all’oro con altissima percentuale di vittorie.',
        descEn: 'Whenever stepping onto the podium, aims straight for gold.',
      };
    } else if (totalSeconds >= 3 && totalSeconds > totalWins) {
      archetype = {
        key: 'silver_specialist',
        titleIt: 'Predatore in Scia',
        titleEn: 'Slipstream Predator',
        descIt:
          'Sempre col fiato sul collo dei leader grazie a una collezione di secondi posti.',
        descEn:
          'Always breathing down the leaders’ necks with a stack of runner-up finishes.',
      };
    } else {
      archetype = {
        key: 'steady_grinder',
        titleIt: 'Maratoneta Costante',
        titleEn: 'Steady Marathoner',
        descIt: `Costruisce la classifica passo dopo passo (${gamesScored}/${axes.length} giochi a punti).`,
        descEn: `Builds momentum brick by brick (${gamesScored}/${axes.length} games scored).`,
      };
    }
  }

  return {
    user: targetUser,
    fullName,
    totalPoints,
    axes,
    archetype,
  };
}

/* ============================================================================
 * TESTA A TESTA (HEAD-TO-HEAD 1 VS 1)
 * ========================================================================== */
export interface HeadToHeadGameRow {
  game: Game;
  pointsA: number;
  pointsB: number;
  winsA: number;
  winsB: number;
  diff: number;
  sharePercentA: number;
}

export interface HeadToHeadComparison {
  userA: User;
  userB: User;
  nameA: string;
  nameB: string;
  totalPointsA: number;
  totalPointsB: number;
  totalWinsA: number;
  totalWinsB: number;
  daysFirstA: number;
  daysFirstB: number;
  dailyDuelsWonA: number;
  dailyDuelsWonB: number;
  dailyDuelsTied: number;
  winRatePercentA: number;
  winRatePercentB: number;
  avgGameGap: number;
  gameRows: HeadToHeadGameRow[];
}

export function computeHeadToHead(
  userA: User,
  userB: User,
  params: BuildTimelineParams,
  daysFirstOverall: Record<string, number> = {}
): HeadToHeadComparison {
  const { games, scores, bonusScores = [] } = params;
  const race = buildSeasonRaceSeries({ ...params, activeView: 'overall' });
  const seriesA = race.series.find((s) => s.user.id === userA.id);
  const seriesB = race.series.find((s) => s.user.id === userB.id);

  let dailyDuelsWonA = 0;
  let dailyDuelsWonB = 0;
  let dailyDuelsTied = 0;

  for (let i = 0; i < race.days.length; i += 1) {
    const gainA = seriesA?.dailyGain[i] ?? 0;
    const gainB = seriesB?.dailyGain[i] ?? 0;
    if (gainA === 0 && gainB === 0) continue;
    if (gainA > gainB) dailyDuelsWonA += 1;
    else if (gainB > gainA) dailyDuelsWonB += 1;
    else dailyDuelsTied += 1;
  }

  const decisiveDuels = dailyDuelsWonA + dailyDuelsWonB;
  const winRatePercentA =
    decisiveDuels > 0 ? Math.round((dailyDuelsWonA / decisiveDuels) * 100) : 50;
  const winRatePercentB = decisiveDuels > 0 ? 100 - winRatePercentA : 50;

  let totalWinsA = 0;
  let totalWinsB = 0;

  const gameRows: HeadToHeadGameRow[] = games.map((game) => {
    const scA = scores.find(
      (s) => s.gameId === game.id && s.userId === userA.id
    );
    const scB = scores.find(
      (s) => s.gameId === game.id && s.userId === userB.id
    );
    const pointsA = scA ? Math.max(0, scA.points) : 0;
    const pointsB = scB ? Math.max(0, scB.points) : 0;
    const winsA = scA ? Math.max(0, scA.wins) : 0;
    const winsB = scB ? Math.max(0, scB.wins) : 0;
    totalWinsA += winsA;
    totalWinsB += winsB;
    const sum = pointsA + pointsB;
    return {
      game,
      pointsA,
      pointsB,
      winsA,
      winsB,
      diff: pointsA - pointsB,
      sharePercentA: sum > 0 ? Math.round((pointsA / sum) * 100) : 50,
    };
  });

  const bonusA =
    bonusScores.find((b) => b.userId === userA.id)?.bonusPoints ?? 0;
  const bonusB =
    bonusScores.find((b) => b.userId === userB.id)?.bonusPoints ?? 0;
  const totalPointsA =
    gameRows.reduce((acc, r) => acc + r.pointsA, 0) + bonusA;
  const totalPointsB =
    gameRows.reduce((acc, r) => acc + r.pointsB, 0) + bonusB;

  const avgGameGap =
    games.length > 0
      ? Number(((totalPointsA - totalPointsB) / games.length).toFixed(1))
      : 0;

  return {
    userA,
    userB,
    nameA: getDisplayName(userA),
    nameB: getDisplayName(userB),
    totalPointsA,
    totalPointsB,
    totalWinsA,
    totalWinsB,
    daysFirstA: daysFirstOverall[userA.id] ?? 0,
    daysFirstB: daysFirstOverall[userB.id] ?? 0,
    dailyDuelsWonA,
    dailyDuelsWonB,
    dailyDuelsTied,
    winRatePercentA,
    winRatePercentB,
    avgGameGap,
    gameRows,
  };
}

/* ============================================================================
 * ACHIEVEMENT INTERMEDI SBLOCCABILI IN CORSA (con un Cecchino distinto per gioco!)
 * ========================================================================== */
export type AchievementCode =
  | 'en_plein'
  | 'sniper'
  | 'party_crasher'
  | 'pentathlon'
  | 'podium_regular';

export interface UnlockedAchievement {
  /** Chiave univoca per il giocatore (es. 'sniper_queens', 'sniper_sumbreak', 'en_plein') */
  id: string;
  code: AchievementCode;
  iconUrl: string;
  titleIt: string;
  titleEn: string;
  detailIt: string;
  detailEn: string;
  /** Descrizione completa mostrata nel pop-up ingrandito della medaglia */
  fullDescIt: string;
  fullDescEn: string;
  count: number;
}

export function computeIntermediateAchievements(
  params: BuildTimelineParams
): Record<string, UnlockedAchievement[]> {
  const playable = getPlayableMembers(params.members);
  const result: Record<string, UnlockedAchievement[]> = {};
  for (const u of playable) {
    result[u.id] = [];
  }
  if (playable.length === 0 || params.games.length === 0) return result;

  const race = buildSeasonRaceSeries({ ...params, activeView: 'overall' });
  const { mergedBonuses } = mergeSnapshotsWithActivityMessages(
    playable,
    params.games,
    params.dailySnapshots ?? [],
    params.dailyBonusDates ?? [],
    params.messages ?? [],
    params.season ?? null
  );
  const bonusScores = params.bonusScores ?? [];

  // 1) EN PLEIN (+3 pt bonus giornaliero)
  for (const u of playable) {
    const sweepEntry = bonusScores.find((b) => b.userId === u.id);
    const sweepsFromDates = mergedBonuses.filter((b) => b.userId === u.id).length;
    const sweeps = Math.max(sweepEntry?.sweepsCount ?? 0, sweepsFromDates);
    if (sweeps > 0) {
      result[u.id].push({
        id: 'en_plein',
        code: 'en_plein',
        iconUrl: '/assets/medals/ach-en-plein.png',
        titleIt: 'En Plein',
        titleEn: 'Clean Sweep',
        detailIt:
          sweeps === 1
            ? '1° posto in tutti i giochi nella stessa giornata (+3 pt bonus)'
            : `${sweeps} giornate chiuse al 1° posto in tutti i giochi`,
        detailEn:
          sweeps === 1
            ? 'Finished 1st in all games on the same day (+3 bonus pt)'
            : `${sweeps} days finishing 1st across every active game`,
        fullDescIt: `Sbloccato arrivando al 1° posto in tutti e ${params.games.length} i puzzle della stessa giornata (vale +3 punti bonus in Classifica Generale). Raggiunto ${sweeps} ${
          sweeps === 1 ? 'volta' : 'volte'
        } in questa stagione.`,
        fullDescEn: `Unlocked by finishing 1st across all ${params.games.length} daily puzzles on the very same day (+3 bonus points in the Overall Leaderboard). Achieved ${sweeps} ${
          sweeps === 1 ? 'time' : 'times'
        } this season.`,
        count: sweeps,
      });
    }
  }

  // 2) UN CECCHINO SEPARATO PER CIASCUN GIOCO (3+ vittorie consecutive in quel gioco) & GUASTAFESTE
  const partyCrashCountByUser = new Map<string, number>();

  for (const game of params.games) {
    let currentStreakHolder: string | null = null;
    let currentStreakLen = 0;
    const streakByUser = new Map<string, number>();
    const maxStreakByUser = new Map<string, number>();

    for (let dIdx = 0; dIdx < race.days.length; dIdx += 1) {
      const gains = race.perGameDailyGain[dIdx]?.[game.id] ?? {};
      let maxGain = 0;
      for (const u of playable) {
        const g = gains[u.id] ?? 0;
        if (g > maxGain) maxGain = g;
      }
      if (maxGain <= 0) continue; // Nessun punteggio registrato su questo gioco in questa data

      const dayWinners = playable
        .filter((u) => (gains[u.id] ?? 0) === maxGain)
        .map((u) => u.id);

      if (
        currentStreakHolder &&
        currentStreakLen >= 2 &&
        !dayWinners.includes(currentStreakHolder)
      ) {
        for (const wId of dayWinners) {
          partyCrashCountByUser.set(
            wId,
            (partyCrashCountByUser.get(wId) ?? 0) + 1
          );
        }
      }

      for (const u of playable) {
        if (dayWinners.includes(u.id)) {
          const next = (streakByUser.get(u.id) ?? 0) + 1;
          streakByUser.set(u.id, next);
          if (next > (maxStreakByUser.get(u.id) ?? 0)) {
            maxStreakByUser.set(u.id, next);
          }
        } else {
          streakByUser.set(u.id, 0);
        }
      }

      if (dayWinners.length === 1) {
        const sole = dayWinners[0];
        if (currentStreakHolder === sole) {
          currentStreakLen += 1;
        } else {
          currentStreakHolder = sole;
          currentStreakLen = 1;
        }
      } else {
        currentStreakHolder = null;
        currentStreakLen = 0;
      }
    }

    // Emette una medaglia Cecchino distinta per ogni singolo gioco in cui l'utente ha fatto >= 3 primi posti di fila!
    for (const u of playable) {
      const bestGameStreak = maxStreakByUser.get(u.id) ?? 0;
      if (bestGameStreak >= 3) {
        result[u.id].push({
          id: `sniper_${game.slug}`,
          code: 'sniper',
          iconUrl: '/assets/medals/ach-sniper.png',
          titleIt: `Cecchino · ${game.name}`,
          titleEn: `Sniper · ${game.name}`,
          detailIt: `${bestGameStreak} primi posti consecutivi a ${game.name}`,
          detailEn: `${bestGameStreak} consecutive 1st places in ${game.name}`,
          fullDescIt: `Assegnato a chi conquista almeno 3 primi posti consecutivi nelle giornate disputate di ${game.name}. Serie record ottenuta da ${getDisplayName(
            u
          )} a ${game.name}: ${bestGameStreak} vittorie di fila.`,
          fullDescEn: `Awarded for winning at least 3 consecutive daily 1st-place finishes in ${game.name}. Best streak by ${getDisplayName(
            u
          )} in ${game.name}: ${bestGameStreak} wins in a row.`,
          count: 1,
        });
      }
    }
  }

  // Guastafeste aggiuntivo: superare nel punteggio complessivo di giornata il leader solitario della Classifica Generale
  for (let dIdx = 1; dIdx < race.days.length; dIdx += 1) {
    let prevLeaderPts = 0;
    for (const s of race.series) {
      const p = s.cumulative[dIdx - 1] ?? 0;
      if (p > prevLeaderPts) prevLeaderPts = p;
    }
    if (prevLeaderPts <= 0) continue;
    const prevLeaders = race.series.filter(
      (s) => (s.cumulative[dIdx - 1] ?? 0) === prevLeaderPts
    );
    if (prevLeaders.length !== 1) continue;
    const leaderSeries = prevLeaders[0];
    const leaderGainToday = leaderSeries.dailyGain[dIdx] ?? 0;

    let maxGainToday = 0;
    for (const s of race.series) {
      const g = s.dailyGain[dIdx] ?? 0;
      if (g > maxGainToday) maxGainToday = g;
    }
    if (maxGainToday > leaderGainToday && leaderGainToday > 0) {
      for (const s of race.series) {
        if (
          s.user.id !== leaderSeries.user.id &&
          (s.dailyGain[dIdx] ?? 0) === maxGainToday
        ) {
          partyCrashCountByUser.set(
            s.user.id,
            (partyCrashCountByUser.get(s.user.id) ?? 0) + 1
          );
        }
      }
    }
  }

  // Giorni attivi in cui il gruppo ha giocato (almeno un punto assegnato a qualcuno)
  const activeGroupDayIndices = race.days
    .map((_, idx) => idx)
    .filter((idx) => race.series.some((s) => (s.dailyGain[idx] ?? 0) > 0));

  for (const u of playable) {
    const crashes = partyCrashCountByUser.get(u.id) ?? 0;
    if (crashes > 0) {
      result[u.id].push({
        id: 'party_crasher',
        code: 'party_crasher',
        iconUrl: '/assets/medals/ach-party-crasher.png',
        titleIt: 'Guastafeste',
        titleEn: 'Party Crasher',
        detailIt:
          crashes === 1
            ? 'Ha interrotto una serie di vittorie avversaria o battuto il leader'
            : `Ha spezzato strisce vincenti o battuto di giornata il leader ${crashes} volte`,
        detailEn:
          crashes === 1
            ? 'Broke a rival win streak or outscored the reigning leader'
            : `Broke win streaks or outscored the reigning leader ${crashes} times`,
        fullDescIt: `Sbloccato interrompendo la striscia di almeno 2 vittorie consecutive di un avversario su un gioco, oppure realizzando il miglior punteggio di giornata davanti al leader solitario della Classifica Generale.`,
        fullDescEn: `Unlocked by breaking another player's 2+ consecutive win streak on a game, or by topping the daily score ahead of the reigning sole Overall #1 leader.`,
        count: crashes,
      });
    }

    // 4) PENTATLETA COMPLETO (a punti su tutti i giochi attivi + almeno 1 primo posto)
    const userScores = params.scores.filter((s) => s.userId === u.id);
    const gamesWithPoints = params.games.filter((g) =>
      userScores.some((s) => s.gameId === g.id && s.points > 0)
    );
    const totalWins = userScores.reduce(
      (acc, s) => acc + Math.max(0, s.wins),
      0
    );
    if (
      params.games.length >= 3 &&
      gamesWithPoints.length === params.games.length &&
      totalWins >= 1
    ) {
      result[u.id].push({
        id: 'pentathlon',
        code: 'pentathlon',
        iconUrl: '/assets/medals/ach-pentathlon.png',
        titleIt: 'Pentatleta Completo',
        titleEn: 'Complete Pentathlete',
        detailIt: `Salito a podio su tutti e ${params.games.length} i giochi con almeno un 1° posto`,
        detailEn: `Reached the podium across all ${params.games.length} games with at least one 1st place`,
        fullDescIt: `Assegnato per la versatilità completa: aver conquistato piazzamenti a podio (1°, 2° o 3° posto) in tutti e ${params.games.length} i giochi attivi del gruppo, includendo almeno una vittoria al 1° posto.`,
        fullDescEn: `Awarded for complete versatility: earning podium points (1st, 2nd, or 3rd place) across every single active game in the group, including at least one 1st-place win.`,
        count: 1,
      });
    }

    // 5) PRESENZA FISSA SUL PODIO (chiaro e auto-esplicativo: >= 5 giornate consecutive con almeno un podio 1°/2°/3°!)
    const uSeries = race.series.find((s) => s.user.id === u.id);
    let curPodiumStreak = 0;
    let bestPodiumStreak = 0;
    for (const dIdx of activeGroupDayIndices) {
      if ((uSeries?.dailyGain[dIdx] ?? 0) > 0) {
        curPodiumStreak += 1;
        if (curPodiumStreak > bestPodiumStreak) {
          bestPodiumStreak = curPodiumStreak;
        }
      } else {
        curPodiumStreak = 0;
      }
    }

    if (bestPodiumStreak >= 5) {
      result[u.id].push({
        id: 'podium_regular',
        code: 'podium_regular',
        iconUrl: '/assets/medals/ach-consistency.png',
        titleIt: 'Presenza Fissa sul Podio',
        titleEn: 'Podium Regular',
        detailIt: `Sul podio (1°, 2° o 3° posto) per ${bestPodiumStreak} giornate consecutive`,
        detailEn: `On the podium (1st, 2nd, or 3rd) for ${bestPodiumStreak} consecutive days`,
        fullDescIt: `Sbloccato salendo sul podio (1°, 2° o 3° posto in almeno un gioco del gruppo) per almeno 5 giornate consecutive senza mai chiudere una giornata a zero punti. Striscia record raggiunta: ${bestPodiumStreak} giornate di fila sul podio.`,
        fullDescEn: `Unlocked by reaching the podium (1st, 2nd, or 3rd place in at least one game) for at least 5 consecutive battle days without ever scoring zero. Best streak: ${bestPodiumStreak} days in a row.`,
        count: 1,
      });
    }
  }

  return result;
}

/* ============================================================================
 * SEZIONE RECORD PERSONALI NEL MEDAGLIERE
 * (es. "Enrico Menale è arrivato 1° per 4 giorni di fila a Queens")
 * ========================================================================== */
export interface PlayerPersonalRecord {
  id: string;
  textIt: string;
  textEn: string;
  highlightIt: string;
  highlightEn: string;
}

export function computePlayerPersonalRecords(
  targetUser: User,
  params: BuildTimelineParams
): PlayerPersonalRecord[] {
  const playable = getPlayableMembers(params.members);
  const fullName = getDisplayName(targetUser);
  if (playable.length === 0 || params.games.length === 0) return [];

  const race = buildSeasonRaceSeries({ ...params, activeView: 'overall' });
  const records: PlayerPersonalRecord[] = [];

  // 1) Serie record di 1° posti consecutivi per ciascun gioco
  const gameStreaks: Array<{ game: Game; bestStreak: number }> = [];
  for (const game of params.games) {
    let cur = 0;
    let best = 0;
    for (let dIdx = 0; dIdx < race.days.length; dIdx += 1) {
      const gains = race.perGameDailyGain[dIdx]?.[game.id] ?? {};
      let maxGain = 0;
      for (const u of playable) {
        const g = gains[u.id] ?? 0;
        if (g > maxGain) maxGain = g;
      }
      if (maxGain <= 0) continue;
      if ((gains[targetUser.id] ?? 0) === maxGain) {
        cur += 1;
        if (cur > best) best = cur;
      } else {
        cur = 0;
      }
    }
    if (best > 0) {
      gameStreaks.push({ game, bestStreak: best });
    }
  }

  gameStreaks.sort(
    (a, b) => b.bestStreak - a.bestStreak || a.game.sortOrder - b.game.sortOrder
  );

  const multiDayGameStreaks = gameStreaks.filter((gs) => gs.bestStreak >= 2);
  if (multiDayGameStreaks.length > 0) {
    for (const gs of multiDayGameStreaks) {
      records.push({
        id: `streak-game-${gs.game.slug}`,
        textIt: `${fullName} è arrivato 1° per ${gs.bestStreak} giorni di fila a ${gs.game.name}`,
        textEn: `${fullName} finished 1st for ${gs.bestStreak} days in a row in ${gs.game.name}`,
        highlightIt: `${gs.bestStreak} gg 1° · ${gs.game.name}`,
        highlightEn: `${gs.bestStreak}d #1 · ${gs.game.name}`,
      });
    }
  } else if (gameStreaks.length > 0) {
    const firstGame = gameStreaks[0].game;
    records.push({
      id: `streak-game-${firstGame.slug}`,
      textIt: `${fullName} è arrivato 1° per 1 giorno a ${firstGame.name}`,
      textEn: `${fullName} finished 1st for 1 day in ${firstGame.name}`,
      highlightIt: `1 g 1° · ${firstGame.name}`,
      highlightEn: `1d #1 · ${firstGame.name}`,
    });
  }

  // 2) Giorni consecutivi da 1° in Classifica Generale
  let curLead = 0;
  let bestLead = 0;
  for (let dIdx = 0; dIdx < race.days.length; dIdx += 1) {
    let maxCum = 0;
    for (const s of race.series) {
      const v = s.cumulative[dIdx] ?? 0;
      if (v > maxCum) maxCum = v;
    }
    if (maxCum <= 0) continue;
    const mySeries = race.series.find((s) => s.user.id === targetUser.id);
    if ((mySeries?.cumulative[dIdx] ?? 0) === maxCum) {
      curLead += 1;
      if (curLead > bestLead) bestLead = curLead;
    } else {
      curLead = 0;
    }
  }
  if (bestLead >= 2) {
    records.push({
      id: 'streak-overall-lead',
      textIt: `${fullName} ha guidato la Classifica Generale da 1° per ${bestLead} giorni di fila`,
      textEn: `${fullName} led the Overall Leaderboard in 1st place for ${bestLead} consecutive days`,
      highlightIt: `${bestLead} gg di fila in vetta`,
      highlightEn: `${bestLead}d straight at #1`,
    });
  }

  // 3) Giorni consecutivi salendo sul podio (1°, 2° o 3° posto in almeno un gioco)
  const mySeries = race.series.find((s) => s.user.id === targetUser.id);
  const activeDayIndices = race.days
    .map((_, idx) => idx)
    .filter((idx) => race.series.some((s) => (s.dailyGain[idx] ?? 0) > 0));
  let curPodium = 0;
  let bestPodium = 0;
  let bestSingleDayPts = 0;
  let bestSingleDayIso = '';

  for (const dIdx of activeDayIndices) {
    const gain = mySeries?.dailyGain[dIdx] ?? 0;
    if (gain > bestSingleDayPts) {
      bestSingleDayPts = gain;
      bestSingleDayIso = race.days[dIdx];
    }
    if (gain > 0) {
      curPodium += 1;
      if (curPodium > bestPodium) bestPodium = curPodium;
    } else {
      curPodium = 0;
    }
  }

  if (bestPodium >= 2) {
    records.push({
      id: 'streak-podium-days',
      textIt: `${fullName} è salito sul podio per ${bestPodium} giornate consecutive`,
      textEn: `${fullName} stepped onto the podium for ${bestPodium} consecutive battle days`,
      highlightIt: `${bestPodium} gg di fila a podio`,
      highlightEn: `${bestPodium}d podium streak`,
    });
  }

  if (bestSingleDayPts > 0 && bestSingleDayIso) {
    records.push({
      id: 'best-single-day',
      textIt: `Miglior bottino giornaliero di ${fullName}: +${bestSingleDayPts} pt il ${formatDayFull(
        bestSingleDayIso,
        'it'
      )}`,
      textEn: `${fullName}'s highest single-day haul: +${bestSingleDayPts} pt on ${formatDayFull(
        bestSingleDayIso,
        'en'
      )}`,
      highlightIt: `Record +${bestSingleDayPts} pt`,
      highlightEn: `Record +${bestSingleDayPts} pt`,
    });
  }

  // 4) Record di velocità e tempi medi personali (dalla Stagione 2 in poi)
  const myTimes = (params.timeEntries ?? []).filter(
    (t) => t.userId === targetUser.id && t.timeSeconds > 0
  );
  if (myTimes.length > 0) {
    const gameById = new Map(params.games.map((g) => [g.id, g]));
    const fastest = [...myTimes].sort(
      (a, b) =>
        a.timeSeconds - b.timeSeconds || a.puzzleDay.localeCompare(b.puzzleDay)
    )[0];
    const fastestGame = gameById.get(fastest.gameId);
    const overallAvg = Math.round(
      myTimes.reduce((acc, t) => acc + t.timeSeconds, 0) / myTimes.length
    );

    if (fastestGame) {
      records.push({
        id: 'speed-personal-best-overall',
        textIt: `Miglior tempo assoluto di ${fullName}: ${formatDurationSeconds(
          fastest.timeSeconds
        )} a ${fastestGame.name} (${formatDayFull(fastest.puzzleDay, 'it')})`,
        textEn: `${fullName}'s fastest solve overall: ${formatDurationSeconds(
          fastest.timeSeconds
        )} in ${fastestGame.name} (${formatDayFull(fastest.puzzleDay, 'en')})`,
        highlightIt: `⚡ ${formatDurationSeconds(fastest.timeSeconds)}`,
        highlightEn: `⚡ ${formatDurationSeconds(fastest.timeSeconds)}`,
      });
    }

    records.push({
      id: 'speed-personal-avg-overall',
      textIt: `Tempo medio di ${fullName} su ${myTimes.length} ${
        myTimes.length === 1 ? 'partita cronometrata' : 'partite cronometrate'
      }: ${formatDurationSeconds(overallAvg)}`,
      textEn: `${fullName}'s average solve time across ${myTimes.length} timed ${
        myTimes.length === 1 ? 'game' : 'games'
      }: ${formatDurationSeconds(overallAvg)}`,
      highlightIt: `Media ${formatDurationSeconds(overallAvg)}`,
      highlightEn: `Avg ${formatDurationSeconds(overallAvg)}`,
    });

    for (const game of params.games) {
      const gTimes = myTimes.filter((t) => t.gameId === game.id);
      if (gTimes.length === 0) continue;
      const gBest = Math.min(...gTimes.map((t) => t.timeSeconds));
      const gAvg = Math.round(
        gTimes.reduce((acc, t) => acc + t.timeSeconds, 0) / gTimes.length
      );
      records.push({
        id: `speed-game-${game.slug}`,
        textIt: `${game.name}: miglior tempo ${formatDurationSeconds(
          gBest
        )} · media ${formatDurationSeconds(gAvg)} (${gTimes.length} ${
          gTimes.length === 1 ? 'giorno' : 'giorni'
        })`,
        textEn: `${game.name}: best time ${formatDurationSeconds(
          gBest
        )} · avg ${formatDurationSeconds(gAvg)} (${gTimes.length} ${
          gTimes.length === 1 ? 'day' : 'days'
        })`,
        highlightIt: `⏱ ${formatDurationSeconds(gBest)} · ${game.name}`,
        highlightEn: `⏱ ${formatDurationSeconds(gBest)} · ${game.name}`,
      });
    }
  }

  return records;
}

/* ============================================================================
 * STATISTICHE DI VELOCITÀ, RECORD E MEDIE TEMPI (STAGIONE 2+)
 * ========================================================================== */
export interface SpeedRecordEntry {
  gameId: string;
  gameName: string;
  gameSlug: string;
  userId: string;
  fullName: string;
  timeSeconds: number;
  puzzleDay: string;
}

export interface PlayerGameSpeedStat {
  user: User;
  fullName: string;
  count: number;
  avgSeconds: number;
  bestSeconds: number;
  bestDay: string;
  worstSeconds: number;
}

export interface GameSpeedSummary {
  game: Game;
  entriesCount: number;
  groupAvgSeconds: number;
  record: SpeedRecordEntry | null;
  playerStats: PlayerGameSpeedStat[];
}

export interface PlayerSpeedSummary {
  user: User;
  fullName: string;
  entriesCount: number;
  avgTimeSeconds: number;
  bestTimeSeconds: number;
  bestGameName: string;
  bestPuzzleDay: string;
  worstTimeSeconds: number;
  perGame: Record<
    string,
    {
      count: number;
      avgSeconds: number;
      bestSeconds: number;
      bestDay: string;
    }
  >;
}

export interface GroupSpeedStats {
  totalEntries: number;
  groupAvgSeconds: number | null;
  fastestOverall: SpeedRecordEntry | null;
  gameSummaries: GameSpeedSummary[];
  playerSummaries: PlayerSpeedSummary[];
}

export function computeSpeedStats(
  members: User[],
  games: Game[],
  timeEntries: GameTimeEntry[] = []
): GroupSpeedStats {
  const playable = getPlayableMembers(members);
  const userById = new Map(playable.map((u) => [u.id, u]));
  const gameById = new Map(games.map((g) => [g.id, g]));

  const valid = timeEntries.filter(
    (t) =>
      t.timeSeconds > 0 && userById.has(t.userId) && gameById.has(t.gameId)
  );

  if (valid.length === 0) {
    return {
      totalEntries: 0,
      groupAvgSeconds: null,
      fastestOverall: null,
      gameSummaries: games.map((game) => ({
        game,
        entriesCount: 0,
        groupAvgSeconds: 0,
        record: null,
        playerStats: [],
      })),
      playerSummaries: [],
    };
  }

  const groupAvgSeconds = Math.round(
    valid.reduce((acc, t) => acc + t.timeSeconds, 0) / valid.length
  );

  const sortedFastest = [...valid].sort(
    (a, b) =>
      a.timeSeconds - b.timeSeconds || a.puzzleDay.localeCompare(b.puzzleDay)
  );
  const topFastest = sortedFastest[0];
  const topFastestUser = userById.get(topFastest.userId)!;
  const topFastestGame = gameById.get(topFastest.gameId)!;
  const fastestOverall: SpeedRecordEntry = {
    gameId: topFastestGame.id,
    gameName: topFastestGame.name,
    gameSlug: topFastestGame.slug,
    userId: topFastestUser.id,
    fullName: getDisplayName(topFastestUser),
    timeSeconds: topFastest.timeSeconds,
    puzzleDay: topFastest.puzzleDay,
  };

  const gameSummaries: GameSpeedSummary[] = games.map((game) => {
    const gEntries = valid.filter((t) => t.gameId === game.id);
    if (gEntries.length === 0) {
      return {
        game,
        entriesCount: 0,
        groupAvgSeconds: 0,
        record: null,
        playerStats: [],
      };
    }

    const gAvg = Math.round(
      gEntries.reduce((acc, t) => acc + t.timeSeconds, 0) / gEntries.length
    );

    const bestEntry = [...gEntries].sort(
      (a, b) =>
        a.timeSeconds - b.timeSeconds || a.puzzleDay.localeCompare(b.puzzleDay)
    )[0];
    const bestUser = userById.get(bestEntry.userId)!;

    const record: SpeedRecordEntry = {
      gameId: game.id,
      gameName: game.name,
      gameSlug: game.slug,
      userId: bestUser.id,
      fullName: getDisplayName(bestUser),
      timeSeconds: bestEntry.timeSeconds,
      puzzleDay: bestEntry.puzzleDay,
    };

    const byPlayer = new Map<string, GameTimeEntry[]>();
    for (const e of gEntries) {
      const list = byPlayer.get(e.userId) ?? [];
      list.push(e);
      byPlayer.set(e.userId, list);
    }

    const playerStats: PlayerGameSpeedStat[] = Array.from(byPlayer.entries())
      .map(([uid, list]) => {
        const user = userById.get(uid)!;
        const sorted = [...list].sort(
          (a, b) =>
            a.timeSeconds - b.timeSeconds ||
            a.puzzleDay.localeCompare(b.puzzleDay)
        );
        const sum = list.reduce((acc, x) => acc + x.timeSeconds, 0);
        return {
          user,
          fullName: getDisplayName(user),
          count: list.length,
          avgSeconds: Math.round(sum / list.length),
          bestSeconds: sorted[0].timeSeconds,
          bestDay: sorted[0].puzzleDay,
          worstSeconds: sorted[sorted.length - 1].timeSeconds,
        };
      })
      .sort(
        (a, b) =>
          a.avgSeconds - b.avgSeconds ||
          a.bestSeconds - b.bestSeconds ||
          a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' })
      );

    return {
      game,
      entriesCount: gEntries.length,
      groupAvgSeconds: gAvg,
      record,
      playerStats,
    };
  });

  const playerSummaries: PlayerSpeedSummary[] = [];
  for (const user of playable) {
    const uEntries = valid.filter((t) => t.userId === user.id);
    if (uEntries.length === 0) continue;

    const sorted = [...uEntries].sort(
      (a, b) =>
        a.timeSeconds - b.timeSeconds || a.puzzleDay.localeCompare(b.puzzleDay)
    );
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    const bestGame = gameById.get(best.gameId)!;
    const avg = Math.round(
      uEntries.reduce((acc, x) => acc + x.timeSeconds, 0) / uEntries.length
    );

    const perGame: PlayerSpeedSummary['perGame'] = {};
    for (const g of games) {
      const gList = uEntries.filter((e) => e.gameId === g.id);
      if (gList.length === 0) continue;
      const gSorted = [...gList].sort(
        (a, b) =>
          a.timeSeconds - b.timeSeconds ||
          a.puzzleDay.localeCompare(b.puzzleDay)
      );
      perGame[g.id] = {
        count: gList.length,
        avgSeconds: Math.round(
          gList.reduce((acc, x) => acc + x.timeSeconds, 0) / gList.length
        ),
        bestSeconds: gSorted[0].timeSeconds,
        bestDay: gSorted[0].puzzleDay,
      };
    }

    playerSummaries.push({
      user,
      fullName: getDisplayName(user),
      entriesCount: uEntries.length,
      avgTimeSeconds: avg,
      bestTimeSeconds: best.timeSeconds,
      bestGameName: bestGame.name,
      bestPuzzleDay: best.puzzleDay,
      worstTimeSeconds: worst.timeSeconds,
      perGame,
    });
  }

  playerSummaries.sort(
    (a, b) =>
      a.avgTimeSeconds - b.avgTimeSeconds ||
      a.bestTimeSeconds - b.bestTimeSeconds ||
      a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' })
  );

  return {
    totalEntries: valid.length,
    groupAvgSeconds,
    fastestOverall,
    gameSummaries,
    playerSummaries,
  };
}

/* ============================================================================
 * SEASON WRAPPED AUTOMATICO (Stile Spotify Wrapped + Premi Ironici sui Dati)
 * ========================================================================== */
export interface WrappedIronicAward {
  id:
    | 'consistency'
    | 'comeback'
    | 'balanced_day'
    | 'eternal_second'
    | 'speed_demon';
  badgeTitleIt: string;
  badgeTitleEn: string;
  winnerLabel: string;
  statIt: string;
  statEn: string;
  quipIt: string;
  quipEn: string;
}

export interface SeasonWrappedSummary {
  seasonNumber: number;
  isCompleted: boolean;
  scheduledEndDate?: string;
  totalPointsAwarded: number;
  totalActiveDays: number;
  podium: LeaderboardRow[];
  mostDaysFirstWinner: { fullName: string; days: number } | null;
  hottestGame: { name: string; totalPoints: number } | null;
  ironicAwards: WrappedIronicAward[];
  personal: {
    fullName: string;
    rank: number;
    points: number;
    bestGameName: string | null;
    archetypeIt: string;
    archetypeEn: string;
  } | null;
}

export function computeSeasonWrapped(
  params: BuildTimelineParams & {
    leaderboardRows: LeaderboardRow[];
    daysFirstOverall?: Record<string, number>;
    currentUserId?: string;
  }
): SeasonWrappedSummary {
  const {
    members,
    games,
    scores,
    bonusScores = [],
    season,
    leaderboardRows,
    daysFirstOverall = {},
    currentUserId,
  } = params;

  const playable = getPlayableMembers(members);
  const race = buildSeasonRaceSeries({ ...params, activeView: 'overall' });
  const seasonNumber = season?.number ?? 1;
  const isCompleted = season?.status === 'completed';

  const totalPointsAwarded = leaderboardRows.reduce(
    (acc, r) => acc + r.points,
    0
  );
  const activeDayIndices = race.days
    .map((_, idx) => idx)
    .filter((idx) => race.series.some((s) => (s.dailyGain[idx] ?? 0) > 0));
  const totalActiveDays = Math.max(
    activeDayIndices.length,
    totalPointsAwarded > 0 ? 1 : 0
  );

  let mostDaysFirstWinner: { fullName: string; days: number } | null = null;
  let maxDays = 0;
  const dayLeaders: string[] = [];
  for (const r of leaderboardRows) {
    const d = daysFirstOverall[r.user.id] ?? 0;
    if (d > maxDays) {
      maxDays = d;
      dayLeaders.length = 0;
      dayLeaders.push(r.fullName);
    } else if (d > 0 && d === maxDays) {
      dayLeaders.push(r.fullName);
    }
  }
  if (maxDays > 0) {
    mostDaysFirstWinner = {
      fullName: dayLeaders.join(' & '),
      days: maxDays,
    };
  }

  let hottestGame: { name: string; totalPoints: number } | null = null;
  for (const g of games) {
    const pts = scores
      .filter((s) => s.gameId === g.id)
      .reduce((acc, s) => acc + Math.max(0, s.points), 0);
    if (pts > 0 && (!hottestGame || pts > hottestGame.totalPoints)) {
      hottestGame = { name: g.name, totalPoints: pts };
    }
  }

  const ironicAwards: WrappedIronicAward[] = [];

  if (playable.length > 0 && totalPointsAwarded > 0) {
    const consistencyStats = race.series.map((s) => {
      const daysScored = s.dailyGain.filter((g) => g > 0).length;
      const gamesCovered = games.filter((gm) =>
        scores.some(
          (sc) =>
            sc.userId === s.user.id && sc.gameId === gm.id && sc.points > 0
        )
      ).length;
      return {
        fullName: s.fullName,
        daysScored,
        gamesCovered,
        total: s.cumulative[s.cumulative.length - 1] ?? 0,
      };
    });
    consistencyStats.sort(
      (a, b) =>
        b.daysScored - a.daysScored ||
        b.gamesCovered - a.gamesCovered ||
        b.total - a.total
    );
    const best = consistencyStats[0];
    if (best && best.daysScored > 0) {
      ironicAwards.push({
        id: 'consistency',
        badgeTitleIt: 'Re della Costanza',
        badgeTitleEn: 'King of Consistency',
        winnerLabel: best.fullName,
        statIt: `Sul podio in ${best.daysScored} giornate · ${best.gamesCovered}/${games.length} giochi a punti`,
        statEn: `On the podium on ${best.daysScored} days · ${best.gamesCovered}/${games.length} games scored`,
        quipIt:
          'Pioggia, sole o lunedì mattina: il suo nome sul podio di giornata non manca mai.',
        quipEn:
          'Rain, shine, or Monday morning: never misses a chance to put points on the board.',
      });
    }
  }

  if (race.days.length >= 2 && totalPointsAwarded > 0) {
    const earlyIdx = Math.max(0, Math.floor((race.days.length - 1) * 0.35));
    const finalIdx = race.days.length - 1;

    const rankAt = (dayIdx: number): Map<string, number> => {
      const vals = Array.from(
        new Set(race.series.map((s) => s.cumulative[dayIdx] ?? 0))
      ).sort((a, b) => b - a);
      const map = new Map<string, number>();
      for (const s of race.series) {
        const v = s.cumulative[dayIdx] ?? 0;
        map.set(s.user.id, vals.indexOf(v) + 1);
      }
      return map;
    };

    const earlyRanks = rankAt(earlyIdx);
    const finalRanks = rankAt(finalIdx);

    const comebackCandidates = race.series.map((s) => {
      const rEarly = earlyRanks.get(s.user.id) ?? playable.length;
      const rFinal = finalRanks.get(s.user.id) ?? playable.length;
      const placesClimbed = rEarly - rFinal;
      const latePoints =
        (s.cumulative[finalIdx] ?? 0) - (s.cumulative[earlyIdx] ?? 0);
      return {
        fullName: s.fullName,
        rEarly,
        rFinal,
        placesClimbed,
        latePoints,
      };
    });

    comebackCandidates.sort(
      (a, b) =>
        b.placesClimbed - a.placesClimbed || b.latePoints - a.latePoints
    );
    const topComeback = comebackCandidates[0];
    if (
      topComeback &&
      (topComeback.placesClimbed > 0 || topComeback.latePoints > 0)
    ) {
      ironicAwards.push({
        id: 'comeback',
        badgeTitleIt: 'Specialista della Rimonta',
        badgeTitleEn: 'Comeback Specialist',
        winnerLabel: topComeback.fullName,
        statIt:
          topComeback.placesClimbed > 0
            ? `Dal ${topComeback.rEarly}° al ${topComeback.rFinal}° posto (+${topComeback.latePoints} pt nello sprint finale)`
            : `+${topComeback.latePoints} pt macinati nella seconda metà di stagione`,
        statEn:
          topComeback.placesClimbed > 0
            ? `Climbed from #${topComeback.rEarly} to #${topComeback.rFinal} (+${topComeback.latePoints} pt late surge)`
            : `+${topComeback.latePoints} pt scored in the second half of the season`,
        quipIt:
          'Partenza diesel, finale col turbo: mai darlo per spacciato prima dell’ultimo puzzle.',
        quipEn:
          'Slow start, turbo finish: never count them out before the final puzzle.',
      });
    }
  }

  if (playable.length >= 2 && totalPointsAwarded > 0) {
    const secondStats = playable.map((u) => {
      const uScores = scores.filter((s) => s.userId === u.id);
      const seconds = uScores.reduce(
        (acc, s) => acc + Math.max(0, s.seconds ?? 0),
        0
      );
      const row = leaderboardRows.find((r) => r.user.id === u.id);
      return {
        fullName: getDisplayName(u),
        seconds,
        overallRank: row?.rank ?? 99,
        points: row?.points ?? 0,
      };
    });

    secondStats.sort(
      (a, b) =>
        b.seconds - a.seconds ||
        (a.overallRank === 2 ? -1 : b.overallRank === 2 ? 1 : 0) ||
        b.points - a.points
    );
    const runnerUp =
      secondStats[0]?.seconds > 0
        ? secondStats[0]
        : secondStats.find((s) => s.overallRank === 2 && s.points > 0) ?? null;

    if (runnerUp) {
      const leaderPts = leaderboardRows[0]?.points ?? runnerUp.points;
      const gap = Math.max(0, leaderPts - runnerUp.points);
      ironicAwards.push({
        id: 'eternal_second',
        badgeTitleIt: 'Eterno Secondo',
        badgeTitleEn: 'Eternal Runner-Up',
        winnerLabel: runnerUp.fullName,
        statIt:
          runnerUp.seconds > 0
            ? `${runnerUp.seconds} medaglie d'argento di giornata conquistate`
            : `2° posto generale a soli ${gap} pt dalla vetta`,
        statEn:
          runnerUp.seconds > 0
            ? `${runnerUp.seconds} daily silver finishes collected`
            : `#2 overall, just ${gap} pt shy of the crown`,
        quipIt:
          'Abbonamento VIP al secondo gradino del podio: l’oro era questione di millisecondi!',
        quipEn:
          'VIP season pass to the second step of the podium: gold was milliseconds away!',
      });
    }
  }

  if (activeDayIndices.length > 0) {
    let bestDay = race.days[activeDayIndices[0]];
    let bestTieCount = -1;
    let bestScorersCount = 0;

    for (const dIdx of activeDayIndices) {
      const gainsByGame = race.perGameDailyGain[dIdx] ?? {};
      let tiesOnDay = 0;
      for (const g of games) {
        const gMap = gainsByGame[g.id] ?? {};
        const posValues = Object.values(gMap).filter((v) => v > 0);
        const uniquePos = new Set(posValues);
        tiesOnDay += posValues.length - uniquePos.size;
      }
      const scorersOnDay = race.series.filter(
        (s) => (s.dailyGain[dIdx] ?? 0) > 0
      ).length;

      if (
        tiesOnDay > bestTieCount ||
        (tiesOnDay === bestTieCount && scorersOnDay > bestScorersCount)
      ) {
        bestTieCount = tiesOnDay;
        bestScorersCount = scorersOnDay;
        bestDay = race.days[dIdx];
      }
    }

    ironicAwards.push({
      id: 'balanced_day',
      badgeTitleIt: 'Giornata più Equilibrata',
      badgeTitleEn: 'Most Balanced Battle Day',
      winnerLabel: formatDayFull(bestDay, 'it'),
      statIt:
        bestTieCount > 0
          ? `${bestTieCount} parimerito registrati · ${bestScorersCount} giocatori a podio`
          : `${bestScorersCount} giocatori tutti a podio nella stessa giornata`,
      statEn:
        bestTieCount > 0
          ? `${bestTieCount} tied placements · ${bestScorersCount} players on the podium`
          : `${bestScorersCount} players all scoring on the very same day`,
      quipIt:
        'Fotofinish al centesimo di secondo: nemmeno il VAR riusciva a separarli.',
      quipEn:
        'Photo finish down to the millisecond: even VAR couldn’t separate them.',
    });
  }

  // Premio speciale Fulmine della Stagione (quando ci sono tempi cronometrati dalla Stagione 2+)
  const speedStats = computeSpeedStats(members, games, params.timeEntries ?? []);
  if (speedStats.fastestOverall) {
    const f = speedStats.fastestOverall;
    ironicAwards.push({
      id: 'speed_demon',
      badgeTitleIt: 'Fulmine della Stagione',
      badgeTitleEn: 'Season Speed Demon',
      winnerLabel: f.fullName,
      statIt: `Tempo record ${formatDurationSeconds(f.timeSeconds)} a ${
        f.gameName
      } (${formatDayFull(f.puzzleDay, 'it')})`,
      statEn: `Record time ${formatDurationSeconds(f.timeSeconds)} in ${
        f.gameName
      } (${formatDayFull(f.puzzleDay, 'en')})`,
      quipIt:
        'Ha chiuso il puzzle prima ancora che gli altri finissero di leggere le regole.',
      quipEn:
        'Solved the puzzle before everyone else even finished reading the rules.',
    });
  }

  let personal: SeasonWrappedSummary['personal'] = null;
  if (currentUserId) {
    const myRow = leaderboardRows.find((r) => r.user.id === currentUserId);
    if (myRow) {
      const profile = computePlayerRadarProfile(
        myRow.user,
        members,
        games,
        scores,
        bonusScores
      );
      const bestAxis = [...profile.axes]
        .filter((a) => a.points > 0)
        .sort((a, b) => b.points - a.points)[0];
      personal = {
        fullName: myRow.fullName,
        rank: myRow.rank,
        points: myRow.points,
        bestGameName: bestAxis?.game.name ?? null,
        archetypeIt: profile.archetype.titleIt,
        archetypeEn: profile.archetype.titleEn,
      };
    }
  }

  return {
    seasonNumber,
    isCompleted,
    scheduledEndDate: season?.scheduledEndDate,
    totalPointsAwarded,
    totalActiveDays,
    podium: leaderboardRows.slice(0, 3).filter((r) => r.points > 0),
    mostDaysFirstWinner,
    hottestGame,
    ironicAwards,
    personal,
  };
}
