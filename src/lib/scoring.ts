import type { Game, LeaderboardRow, ScoreEntry, User } from '../types/models';
import { getDisplayName } from './constants';

/**
 * Filtra sempre l'Admin: l'account Admin NON deve mai comparire in nessuna
 * classifica, podio o barra punteggi.
 */
export function getPlayableMembers(members: User[]): User[] {
  return members.filter((u) => u.role !== 'admin');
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

    for (const s of scores) {
      if (s.userId === user.id && includedGameIds.has(s.gameId)) {
        points += Math.max(0, s.points);
        wins += Math.max(0, s.wins);
      }
    }

    return {
      user,
      fullName: getDisplayName(user),
      points,
      wins,
    };
  });

  // Ordinamento: punti decrescenti, poi vittorie decrescenti, poi alfabetico
  rawRows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return a.fullName.localeCompare(b.fullName, 'it', { sensitivity: 'base' });
  });

  const maxScore = rawRows.length > 0 ? rawRows[0].points : 0;

  let currentRank = 1;
  return rawRows.map((row, index) => {
    if (index > 0 && row.points < rawRows[index - 1].points) {
      currentRank = index + 1;
    }

    // Normalizzazione anti-overflow: width% = maxScore > 0 ? Math.max(4, (score / maxScore) * 100) : 0
    const barWidthPercent =
      maxScore > 0
        ? Math.max(4, Math.min(100, Number(((row.points / maxScore) * 100).toFixed(2))))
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

export function formatWinsLabel(wins: number): string {
  return wins === 1 ? '1 vittoria' : `${wins} vittorie`;
}
