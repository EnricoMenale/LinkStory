import type {
  BonusScoreEntry,
  DailyBonusDateEntry,
  DailyPlacementInput,
  DailyScoreSnapshotEntry,
  DailyTimeEntryInput,
  Game,
  LeaderboardRow,
  PodiumPlace,
  ScoreEntry,
  User,
} from '../types/models';
import { getDisplayName } from './constants';

export const DAILY_SWEEP_BONUS_POINTS = 3;

/**
 * Filtra sempre l'Admin: l'account Admin NON deve mai comparire in nessuna
 * classifica, podio o barra punteggi.
 */
export function getPlayableMembers(members: User[]): User[] {
  return members.filter((u) => u.role !== 'admin');
}

/**
 * Calcola i punti assegnati per un piazzamento sul podio in base al peso base del gioco:
 * - Giochi peso 1 (SumBreak, Wend): 1° = 3 pt, 2° = 2 pt, 3° = 1 pt, altri = 0 pt
 * - Giochi peso 2 (Queens, Patches, Zip): 1° = 6 pt, 2° = 4 pt, 3° = 2 pt, altri = 0 pt
 * - In generale per peso W: 1° = 3*W, 2° = 2*W, 3° = 1*W, >=4° = 0
 */
export function getPointsForPlace(
  place: number,
  pointsPerWin: number
): number {
  if (place === 1) return 3 * pointsPerWin;
  if (place === 2) return 2 * pointsPerWin;
  if (place === 3) return 1 * pointsPerWin;
  return 0;
}

export function formatGamePointsScale(pointsPerWin: number): string {
  return `${3 * pointsPerWin}/${2 * pointsPerWin}/${1 * pointsPerWin} pt`;
}

export interface ResolvedDailyAward {
  userId: string;
  chosenPlace: PodiumPlace;
  effectiveRank: number;
  pointsAwarded: number;
}

/**
 * Risolve una classifica giornaliera applicando la regola del parimerito denso ("dense rank"):
 * tutti i giocatori a parimerito valgono insieme UNA singola posizione!
 * - Se ci sono due (o più) primi, sono entrambi 1° posto (3 o 6 pt) e chi viene subito dopo è 2° posto (2 o 4 pt), poi 3° posto (1 o 2 pt).
 * - Stesso discorso se nello stesso giorno ci sono più primi, più secondi e più terzi:
 *   tutti i 1° prendono i punti del 1°, tutti i 2° i punti del 2° e tutti i 3° i punti del 3°.
 */
export function resolveDailyPlacementsWithTies(
  placements: DailyPlacementInput[],
  pointsPerWin: number
): ResolvedDailyAward[] {
  // Deduplica per userId tenendo l'ultima scelta valida (1, 2 o 3)
  const byUser = new Map<string, PodiumPlace>();
  for (const item of placements) {
    if (item.place === 1 || item.place === 2 || item.place === 3) {
      byUser.set(item.userId, item.place);
    }
  }

  const entries = Array.from(byUser.entries()).map(([userId, chosenPlace]) => ({
    userId,
    chosenPlace,
  }));

  const hasFirstPlace = entries.some((e) => e.chosenPlace === 1);

  return entries.map((entry) => {
    let effectiveRank: number;
    if (hasFirstPlace) {
      const distinctBetterPlaces = new Set(
        entries
          .filter((other) => other.chosenPlace < entry.chosenPlace)
          .map((other) => other.chosenPlace)
      ).size;
      effectiveRank = 1 + distinctBetterPlaces;
    } else {
      effectiveRank = entry.chosenPlace;
    }

    const pointsAwarded = getPointsForPlace(effectiveRank, pointsPerWin);

    return {
      userId: entry.userId,
      chosenPlace: entry.chosenPlace,
      effectiveRank,
      pointsAwarded,
    };
  });
}

export interface ComputeLeaderboardParams {
  members: User[];
  games: Game[];
  scores: ScoreEntry[];
  bonusScores?: BonusScoreEntry[];
  daysFirstByUserId?: Record<string, number>;
  /** Snapshot giornalieri della stagione, usati per risolvere i pari punti tramite scontri diretti */
  dailySnapshots?: DailyScoreSnapshotEntry[];
  dailyBonusDates?: DailyBonusDateEntry[];
  /** 'overall' per Classifica Generale, oppure game.id per singolo gioco */
  activeView: 'overall' | string;
  /** Usato solo quando activeView === 'overall' */
  selectedGameIds?: string[];
}

/**
 * Calcola le vittorie negli scontri diretti giornalieri (classifica avulsa) tra un gruppo di giocatori a pari punti.
 * Per ogni giorno presente negli snapshot, calcola i punti guadagnati quel giorno sui giochi inclusi;
 * per ogni coppia (A, B) nel gruppo a pari punti, se gainA > gainB allora A guadagna 1 vittoria negli scontri diretti.
 */
function computeHeadToHeadWinsAmongTied(
  tiedUserIds: string[],
  includedGameIds: Set<string>,
  includeSweepBonuses: boolean,
  dailySnapshots: DailyScoreSnapshotEntry[],
  dailyBonusDates: DailyBonusDateEntry[]
): Map<string, number> {
  const winsMap = new Map<string, number>();
  for (const uid of tiedUserIds) {
    winsMap.set(uid, 0);
  }
  if (tiedUserIds.length < 2 || dailySnapshots.length === 0) {
    return winsMap;
  }

  const tiedSet = new Set(tiedUserIds);
  const daysSet = new Set<string>();
  const snapByUserGameDay = new Map<string, Array<{ day: string; pts: number }>>();

  for (const s of dailySnapshots) {
    if (!tiedSet.has(s.userId) || !includedGameIds.has(s.gameId)) continue;
    daysSet.add(s.puzzleDay);
    const key = `${s.userId}|${s.gameId}`;
    const arr = snapByUserGameDay.get(key) ?? [];
    arr.push({ day: s.puzzleDay, pts: Math.max(0, s.points) });
    snapByUserGameDay.set(key, arr);
  }

  const bonusByUserDay = new Map<string, number>();
  if (includeSweepBonuses) {
    for (const b of dailyBonusDates) {
      if (!tiedSet.has(b.userId)) continue;
      daysSet.add(b.puzzleDay);
      const key = `${b.userId}|${b.puzzleDay}`;
      bonusByUserDay.set(key, (bonusByUserDay.get(key) ?? 0) + Math.max(0, b.points));
    }
  }

  const sortedDays = Array.from(daysSet).sort();
  if (sortedDays.length === 0) return winsMap;

  for (const arr of snapByUserGameDay.values()) {
    arr.sort((a, b) => a.day.localeCompare(b.day));
  }

  // Calcola il delta punti giornaliero per ogni giocatore del gruppo a pari punti
  const dailyGainByUser = new Map<string, number[]>();
  const gameIdList = Array.from(includedGameIds);

  for (const uid of tiedUserIds) {
    const prevCumByGame = new Map<string, number>();
    const ptrByGame = new Map<string, number>();
    const gains: number[] = [];

    for (const day of sortedDays) {
      let dayGain = includeSweepBonuses
        ? bonusByUserDay.get(`${uid}|${day}`) ?? 0
        : 0;

      for (const gid of gameIdList) {
        const arr = snapByUserGameDay.get(`${uid}|${gid}`);
        if (!arr) continue;
        let ptr = ptrByGame.get(gid) ?? 0;
        let latest = prevCumByGame.get(gid) ?? 0;
        while (ptr < arr.length && arr[ptr].day <= day) {
          latest = arr[ptr].pts;
          ptr += 1;
        }
        ptrByGame.set(gid, ptr);
        const prev = prevCumByGame.get(gid) ?? 0;
        if (latest > prev) {
          dayGain += latest - prev;
        }
        prevCumByGame.set(gid, latest);
      }

      gains.push(dayGain);
    }

    dailyGainByUser.set(uid, gains);
  }

  // Classifica avulsa: confronta ogni coppia (A, B) su tutte le giornate
  for (let i = 0; i < tiedUserIds.length; i += 1) {
    for (let j = i + 1; j < tiedUserIds.length; j += 1) {
      const uidA = tiedUserIds[i];
      const uidB = tiedUserIds[j];
      const gainsA = dailyGainByUser.get(uidA) ?? [];
      const gainsB = dailyGainByUser.get(uidB) ?? [];

      for (let d = 0; d < sortedDays.length; d += 1) {
        const gA = gainsA[d] ?? 0;
        const gB = gainsB[d] ?? 0;
        if (gA === 0 && gB === 0) continue;
        if (gA > gB) {
          winsMap.set(uidA, (winsMap.get(uidA) ?? 0) + 1);
        } else if (gB > gA) {
          winsMap.set(uidB, (winsMap.get(uidB) ?? 0) + 1);
        }
      }
    }
  }

  return winsMap;
}

export function computeLeaderboard({
  members,
  games,
  scores,
  bonusScores = [],
  daysFirstByUserId = {},
  dailySnapshots = [],
  dailyBonusDates = [],
  activeView,
  selectedGameIds,
}: ComputeLeaderboardParams): LeaderboardRow[] {
  const playableMembers = getPlayableMembers(members);
  const validGameIds = new Set(games.map((g) => g.id));

  const includedGameIds =
    activeView === 'overall'
      ? new Set(
          (selectedGameIds ?? games.map((g) => g.id)).filter((id) =>
            validGameIds.has(id)
          )
        )
      : new Set([activeView]);

  const includeSweepBonuses =
    activeView === 'overall' &&
    validGameIds.size > 0 &&
    includedGameIds.size === validGameIds.size;

  const rawRows = playableMembers.map((user) => {
    let points = 0;
    let bonusPoints = 0;
    let wins = 0;
    let seconds = 0;
    let thirds = 0;

    for (const s of scores) {
      if (s.userId === user.id && includedGameIds.has(s.gameId)) {
        points += Math.max(0, s.points);
        wins += Math.max(0, s.wins);
        seconds += Math.max(0, s.seconds ?? 0);
        thirds += Math.max(0, s.thirds ?? 0);
      }
    }

    if (includeSweepBonuses) {
      for (const b of bonusScores) {
        if (b.userId === user.id) {
          const addBonus = Math.max(0, b.bonusPoints);
          bonusPoints += addBonus;
          points += addBonus;
        }
      }
    }

    return {
      user,
      fullName: getDisplayName(user),
      points,
      bonusPoints,
      daysFirst: Math.max(0, daysFirstByUserId[user.id] ?? 0),
      wins,
      seconds,
      thirds,
    };
  });

  // Raggruppa per punteggio per calcolare gli scontri diretti (classifica avulsa) tra chi è a pari punti
  const usersByPoints = new Map<number, string[]>();
  for (const r of rawRows) {
    if (r.points <= 0) continue;
    const arr = usersByPoints.get(r.points) ?? [];
    arr.push(r.user.id);
    usersByPoints.set(r.points, arr);
  }

  const h2hWinsByUser = new Map<string, number>();
  const h2hResolvedPointsSet = new Set<number>();

  for (const [pts, tiedIds] of usersByPoints.entries()) {
    if (tiedIds.length < 2) continue;
    const h2h = computeHeadToHeadWinsAmongTied(
      tiedIds,
      includedGameIds,
      includeSweepBonuses,
      dailySnapshots,
      dailyBonusDates
    );
    const distinctH2h = new Set<number>();
    for (const [uid, w] of h2h.entries()) {
      h2hWinsByUser.set(uid, w);
      distinctH2h.add(w);
    }
    if (distinctH2h.size > 1) {
      h2hResolvedPointsSet.add(pts);
    }
  }

  // Ordinamento: punti decrescenti, poi SCONTRI DIRETTI (classifica avulsa), poi 1°/2°/3° posti, poi alfabetico
  rawRows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const h2hA = h2hWinsByUser.get(a.user.id) ?? 0;
    const h2hB = h2hWinsByUser.get(b.user.id) ?? 0;
    if (h2hB !== h2hA) return h2hB - h2hA;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.seconds !== a.seconds) return b.seconds - a.seconds;
    if (b.thirds !== a.thirds) return b.thirds - a.thirds;
    return a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' });
  });

  const maxScore = rawRows.length > 0 ? rawRows[0].points : 0;

  let currentRank = 1;
  return rawRows.map((row, index) => {
    let tieBreakReason: 'h2h' | 'podiums' | undefined;

    if (index > 0) {
      const prev = rawRows[index - 1];
      const prevH2h = h2hWinsByUser.get(prev.user.id) ?? 0;
      const currH2h = h2hWinsByUser.get(row.user.id) ?? 0;

      const isStrictlyBehind =
        row.points < prev.points ||
        (row.points > 0 &&
          row.points === prev.points &&
          (currH2h < prevH2h ||
            (currH2h === prevH2h &&
              (row.wins < prev.wins ||
                (row.wins === prev.wins &&
                  (row.seconds < prev.seconds ||
                    (row.seconds === prev.seconds &&
                      row.thirds < prev.thirds)))))));

      if (isStrictlyBehind) {
        currentRank += 1;
      }
    }

    if (row.points > 0 && h2hResolvedPointsSet.has(row.points)) {
      const myH2h = h2hWinsByUser.get(row.user.id) ?? 0;
      const samePtsRows = rawRows.filter((r) => r.points === row.points);
      const minH2h = Math.min(
        ...samePtsRows.map((r) => h2hWinsByUser.get(r.user.id) ?? 0)
      );
      if (myH2h > minH2h) {
        tieBreakReason = 'h2h';
      }
    }

    const barWidthPercent =
      maxScore > 0
        ? Math.max(
            4,
            Math.min(100, Number(((row.points / maxScore) * 100).toFixed(2)))
          )
        : 0;

    return {
      ...row,
      rank: currentRank,
      barWidthPercent,
      tieBreakReason,
    };
  });
}

export function formatPointsLabel(points: number): string {
  return `${points} pt`;
}

export function formatPodiumSummary(
  wins: number,
  seconds: number,
  thirds: number
): string {
  return `🥇 ${wins} · 🥈 ${seconds} · 🥉 ${thirds}`;
}

/**
 * Formatta un tempo in secondi interi come "m:ss" (es. 42 -> "0:42", 85 -> "1:25").
 */
export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Converte input minuti e secondi in secondi totali (> 0), oppure null se entrambi vuoti / non validi.
 */
export function parseMinutesSecondsToTotal(
  minutesRaw: string,
  secondsRaw: string
): number | null {
  const mTrim = minutesRaw.trim();
  const sTrim = secondsRaw.trim();
  if (mTrim === '' && sTrim === '') return null;
  if (mTrim !== '' && !/^\d+$/.test(mTrim)) return null;
  if (sTrim !== '' && !/^\d+$/.test(sTrim)) return null;
  const mins = mTrim === '' ? 0 : Number.parseInt(mTrim, 10);
  const secs = sTrim === '' ? 0 : Number.parseInt(sTrim, 10);
  if (mins < 0 || mins > 599 || secs < 0 || secs > 59) return null;
  const total = mins * 60 + secs;
  return total > 0 ? total : null;
}

export interface ResolvedDailyTimeAward {
  userId: string;
  timeSeconds: number;
  effectiveRank: number;
  pointsAwarded: number;
}

/**
 * Dalla Stagione 2 in poi: risolve i tempi di completamento giornalieri
 * applicando la regola del parimerito denso ("dense rank"):
 * - Tempo più basso = migliore prestazione (1° posto).
 * - Tempi identici condividono la stessa posizione e contano insieme come UNA singola posizione
 *   (es. due 1° a 0:45 -> entrambi 1°, il successivo a 0:52 è 2°, il successivo a 1:04 è 3°).
 * - Punteggi: 3*W / 2*W / 1*W / 0 (cioè +6/+4/+2 o +3/+2/+1, 0 dal 4° in poi).
 */
export function resolveDailyTimesWithTies(
  entries: DailyTimeEntryInput[],
  pointsPerWin: number
): ResolvedDailyTimeAward[] {
  const byUser = new Map<string, number>();
  for (const item of entries) {
    if (
      item.userId &&
      Number.isInteger(item.timeSeconds) &&
      item.timeSeconds > 0
    ) {
      byUser.set(item.userId, item.timeSeconds);
    }
  }

  const sorted = Array.from(byUser.entries())
    .map(([userId, timeSeconds]) => ({ userId, timeSeconds }))
    .sort((a, b) => a.timeSeconds - b.timeSeconds);

  const distinctTimes = Array.from(
    new Set(sorted.map((s) => s.timeSeconds))
  ).sort((a, b) => a - b);

  return sorted.map((entry) => {
    const effectiveRank = distinctTimes.indexOf(entry.timeSeconds) + 1;
    const pointsAwarded = getPointsForPlace(effectiveRank, pointsPerWin);
    return {
      userId: entry.userId,
      timeSeconds: entry.timeSeconds,
      effectiveRank,
      pointsAwarded,
    };
  });
}
