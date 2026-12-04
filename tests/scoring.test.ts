import { describe, expect, it } from 'vitest';
import { DEFAULT_GAMES_SEED } from '../src/lib/constants';
import {
  computeLeaderboard,
  getPlayableMembers,
  getPointsForPlace,
  resolveDailyPlacementsWithTies,
} from '../src/lib/scoring';
import type { Game, ScoreEntry, User } from '../src/types/models';

const now = '2026-01-01T10:00:00.000Z';

const games: Game[] = DEFAULT_GAMES_SEED.map((g) => ({ ...g, createdAt: now }));

const users: User[] = [
  {
    id: 'user-admin',
    firstName: 'Admin',
    lastName: '',
    username: 'Admin',
    role: 'admin',
    createdAt: now,
  },
  {
    id: 'u1',
    firstName: 'Elena',
    lastName: 'Neri',
    username: 'elena_n',
    role: 'user',
    createdAt: now,
  },
  {
    id: 'u2',
    firstName: 'Marco',
    lastName: 'Rossi',
    username: 'marco_r',
    role: 'user',
    createdAt: now,
  },
  {
    id: 'u3',
    firstName: 'Sara',
    lastName: 'Bianchi',
    username: 'sara_b',
    role: 'user',
    createdAt: now,
  },
];

// Pesi: SumBreak (1pt), Wend (1pt), Queens (2pt), Patches (2pt), Zip (2pt)
const scores: ScoreEntry[] = [
  // Elena: 3 vittorie SumBreak (3pt) + 2 vittorie Queens (4pt) = 7pt
  { id: 's1', groupId: 'g1', gameId: 'game-sumbreak', userId: 'u1', wins: 3, points: 3, updatedAt: now },
  { id: 's2', groupId: 'g1', gameId: 'game-queens', userId: 'u1', wins: 2, points: 4, updatedAt: now },
  // Marco: 1 vittoria Wend (1pt) + 4 vittorie Patches (8pt) + 1 vittoria Zip (2pt) = 11pt
  { id: 's3', groupId: 'g1', gameId: 'game-wend', userId: 'u2', wins: 1, points: 1, updatedAt: now },
  { id: 's4', groupId: 'g1', gameId: 'game-patches', userId: 'u2', wins: 4, points: 8, updatedAt: now },
  { id: 's5', groupId: 'g1', gameId: 'game-zip', userId: 'u2', wins: 1, points: 2, updatedAt: now },
  // Sara: 1 vittoria SumBreak (1pt) = 1pt
  { id: 's6', groupId: 'g1', gameId: 'game-sumbreak', userId: 'u3', wins: 1, points: 1, updatedAt: now },
  // Anche se per errore ci fosse un record per Admin, deve essere sempre escluso
  { id: 's7', groupId: 'g1', gameId: 'game-queens', userId: 'user-admin', wins: 50, points: 100, updatedAt: now },
];

describe('Calcolo Classifiche, Esclusione Admin, Pesi e Toggle Parziali', () => {
  it('esclude sempre Admin da ogni classifica e podio', () => {
    const playable = getPlayableMembers(users);
    expect(playable.some((u) => u.role === 'admin')).toBe(false);

    const overall = computeLeaderboard({
      members: users,
      games,
      scores,
      activeView: 'overall',
    });
    expect(overall).toHaveLength(3);
    expect(overall.some((r) => r.user.role === 'admin')).toBe(false);
  });

  it('calcola correttamente la somma ponderata nella Classifica Generale', () => {
    const overall = computeLeaderboard({
      members: users,
      games,
      scores,
      activeView: 'overall',
    });

    expect(overall.map((r) => [r.fullName, r.points, r.rank])).toEqual([
      ['Marco Rossi', 11, 1],
      ['Elena Neri', 7, 2],
      ['Sara Bianchi', 1, 3],
    ]);
  });

  it('ricalcola correttamente le somme parziali quando si filtrano i giochi con i toggle', () => {
    // Solo SumBreak (1pt) e Queens (2pt): Elena = 7pt, Sara = 1pt, Marco = 0pt
    const partial = computeLeaderboard({
      members: users,
      games,
      scores,
      activeView: 'overall',
      selectedGameIds: ['game-sumbreak', 'game-queens'],
    });

    expect(partial.map((r) => [r.fullName, r.points])).toEqual([
      ['Elena Neri', 7],
      ['Sara Bianchi', 1],
      ['Marco Rossi', 0],
    ]);
  });

  it('calcola correttamente la classifica del singolo gioco', () => {
    const queensBoard = computeLeaderboard({
      members: users,
      games,
      scores,
      activeView: 'game-queens',
    });

    expect(queensBoard[0].fullName).toBe('Elena Neri');
    expect(queensBoard[0].points).toBe(4);
    expect(queensBoard[0].wins).toBe(2);
    expect(queensBoard[0].barWidthPercent).toBe(100);
  });

  it('normalizza le barre orizzontali senza mai superare il 100% anche con punteggi altissimi', () => {
    const hugeScores: ScoreEntry[] = [
      { id: 'h1', groupId: 'g1', gameId: 'game-queens', userId: 'u1', wins: 25000, points: 50000, updatedAt: now },
      { id: 'h2', groupId: 'g1', gameId: 'game-queens', userId: 'u2', wins: 12500, points: 25000, updatedAt: now },
      { id: 'h3', groupId: 'g1', gameId: 'game-queens', userId: 'u3', wins: 1, points: 2, updatedAt: now },
    ];

    const rows = computeLeaderboard({
      members: users,
      games,
      scores: hugeScores,
      activeView: 'game-queens',
    });

    expect(rows[0].barWidthPercent).toBe(100);
    expect(rows[1].barWidthPercent).toBe(50);
    // Minimo visivo del 4% garantito per punteggi > 0 o quando maxScore > 0
    expect(rows[2].barWidthPercent).toBe(4);
  });

  it('assegna 3/2/1/0 pt e 6/4/2/0 pt considerando ogni gruppo a parimerito come una singola posizione (più 1°, più 2°, più 3°)', () => {
    // Giochi peso 1 (SumBreak, Wend): 3, 2, 1, 0
    expect([1, 2, 3, 4].map((p) => getPointsForPlace(p, 1))).toEqual([
      3, 2, 1, 0,
    ]);
    // Giochi peso 2 (Queens, Patches, Zip): 6, 4, 2, 0
    expect([1, 2, 3, 4].map((p) => getPointsForPlace(p, 2))).toEqual([
      6, 4, 2, 0,
    ]);

    // Parimerito al 1° posto su gioco peso 1:
    // u1 e u2 sono entrambi primi (3 pt), u3 subito dopo è 2° (2 pt), u4 è 3° (1 pt)!
    const tiedWeight1 = resolveDailyPlacementsWithTies(
      [
        { userId: 'u1', place: 1 },
        { userId: 'u2', place: 1 },
        { userId: 'u3', place: 2 },
        { userId: 'u4', place: 3 },
      ],
      1
    );
    expect(
      tiedWeight1.map((r) => [r.userId, r.effectiveRank, r.pointsAwarded])
    ).toEqual([
      ['u1', 1, 3],
      ['u2', 1, 3],
      ['u3', 2, 2],
      ['u4', 3, 1],
    ]);

    // Stesso giorno con più primi, più secondi e più terzi su gioco peso 2 (Queens):
    const multiTiesWeight2 = resolveDailyPlacementsWithTies(
      [
        { userId: 'u1', place: 1 },
        { userId: 'u2', place: 1 },
        { userId: 'u3', place: 2 },
        { userId: 'u4', place: 2 },
        { userId: 'u5', place: 3 },
        { userId: 'u6', place: 3 },
      ],
      2
    );
    expect(
      multiTiesWeight2.map((r) => [r.userId, r.effectiveRank, r.pointsAwarded])
    ).toEqual([
      ['u1', 1, 6],
      ['u2', 1, 6],
      ['u3', 2, 4],
      ['u4', 2, 4],
      ['u5', 3, 2],
      ['u6', 3, 2],
    ]);

    // Anche nella classifica generale i parimerito valgono una singola posizione (rank denso 1, 1, 2)
    const tiedBoard = computeLeaderboard({
      members: users,
      games,
      scores: [
        { id: 't1', groupId: 'g1', gameId: 'game-queens', userId: 'u1', wins: 1, points: 6, updatedAt: now },
        { id: 't2', groupId: 'g1', gameId: 'game-queens', userId: 'u2', wins: 1, points: 6, updatedAt: now },
        { id: 't3', groupId: 'g1', gameId: 'game-queens', userId: 'u3', wins: 0, seconds: 1, points: 4, updatedAt: now },
      ],
      activeView: 'game-queens',
    });
    expect(tiedBoard.map((r) => [r.user.id, r.rank])).toEqual([
      ['u1', 1],
      ['u2', 1],
      ['u3', 2],
    ]);
  });
});
