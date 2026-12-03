import type {
  DailyPlacementInput,
  Game,
  LeaderboardRow,
  PodiumPlace,
  ScoreEntry,
  User,
} from '../types/models';
import { getDisplayName } from './constants';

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
 * Risolve una classifica giornaliera applicando automaticamente la regola del parimerito:
 * es. se due giocatori sono a parimerito al 1° posto, entrambi prendono il punteggio del 1° (3 o 6 pt)
 * e il giocatore successivo prende il punteggio del 3° posto (1 o 2 pt); dal 4° in poi 0 pt.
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

  return entries.map((entry) => {
    const strictlyAhead = entries.filter(
      (other) => other.chosenPlace < entry.chosenPlace
    ).length;
    const effectiveRank = Math.max(entry.chosenPlace, 1 + strictlyAhead);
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
  /** 'overall' per Classifica Generale, oppure game.id per singolo gioco */
  activeView: 'overall' | string;
  /** Usato solo quando activeView === 'overall' */
  selectedGameIds?: string[];
}

export function computeLeaderboard({
  members,
  games,
  scores,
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

  const rawRows = playableMembers.map((user) => {
    let points = 0;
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

    return {
      user,
      fullName: getDisplayName(user),
      points,
      wins,
      seconds,
      thirds,
    };
  });

  // Ordinamento: punti decrescenti, poi primi posti, poi secondi posti, poi terzi posti, poi alfabetico
  rawRows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.seconds !== a.seconds) return b.seconds - a.seconds;
    if (b.thirds !== a.thirds) return b.thirds - a.thirds;
    return a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' });
  });

  const maxScore = rawRows.length > 0 ? rawRows[0].points : 0;

  let currentRank = 1;
  return rawRows.map((row, index) => {
    if (index > 0 && row.points < rawRows[index - 1].points) {
      currentRank = index + 1;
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
