import { describe, expect, it } from 'vitest';
import { DEFAULT_GAMES_SEED } from '../src/lib/constants';
import {
  buildSeasonRaceSeries,
  computeHeadToHead,
  computeIntermediateAchievements,
  computePlayerPersonalRecords,
  computePlayerRadarProfile,
  computeSeasonWrapped,
} from '../src/lib/analytics';
import { computeLeaderboard } from '../src/lib/scoring';
import type {
  ChatMessage,
  DailyScoreSnapshotEntry,
  Game,
  ScoreEntry,
  User,
} from '../src/types/models';

const games: Game[] = DEFAULT_GAMES_SEED.map((g) => ({
  ...g,
  createdAt: '2026-12-01T09:00:00.000Z',
}));

const alice: User = {
  id: 'u-alice',
  firstName: 'Alice',
  lastName: 'Verdi',
  username: 'alice',
  role: 'user',
  createdAt: '2026-12-01T09:00:00.000Z',
};

const bob: User = {
  id: 'u-bob',
  firstName: 'Bob',
  lastName: 'Neri',
  username: 'bob',
  role: 'user',
  createdAt: '2026-12-01T09:00:00.000Z',
};

const carla: User = {
  id: 'u-carla',
  firstName: 'Carla',
  lastName: 'Gialli',
  username: 'carla',
  role: 'user',
  createdAt: '2026-12-01T09:00:00.000Z',
};

describe('Analytics Engine: Cecchino per singolo gioco, Record Personali, Ricostruzione Storico e Wrapped', () => {
  it('assegna un Cecchino distinto per ciascun gioco con 3+ vittorie consecutive, Presenza Fissa sul Podio e Record Personali', () => {
    // 5 giornate: Alice vince 3 giorni di fila sia su Zip sia su SumBreak (2 badge Cecchino distinti!),
    // Bob va a podio tutte e 5 le giornate di fila (sblocca Presenza Fissa sul Podio!)
    const dailySnapshots: DailyScoreSnapshotEntry[] = [
      { gameId: 'game-zip', userId: alice.id, puzzleDay: '2026-12-20', points: 6 },
      { gameId: 'game-sumbreak', userId: alice.id, puzzleDay: '2026-12-20', points: 3 },
      { gameId: 'game-zip', userId: bob.id, puzzleDay: '2026-12-20', points: 4 },

      { gameId: 'game-zip', userId: alice.id, puzzleDay: '2026-12-21', points: 12 },
      { gameId: 'game-sumbreak', userId: alice.id, puzzleDay: '2026-12-21', points: 6 },
      { gameId: 'game-zip', userId: bob.id, puzzleDay: '2026-12-21', points: 8 },

      { gameId: 'game-zip', userId: alice.id, puzzleDay: '2026-12-22', points: 18 },
      { gameId: 'game-sumbreak', userId: alice.id, puzzleDay: '2026-12-22', points: 9 },
      { gameId: 'game-zip', userId: bob.id, puzzleDay: '2026-12-22', points: 12 },

      // Day 4: Carla spezza la striscia di Alice su Zip
      { gameId: 'game-zip', userId: carla.id, puzzleDay: '2026-12-23', points: 6 },
      { gameId: 'game-zip', userId: bob.id, puzzleDay: '2026-12-23', points: 16 },
      { gameId: 'game-queens', userId: carla.id, puzzleDay: '2026-12-23', points: 18 },

      // Day 5: Bob conquista la 5ª giornata consecutiva a podio!
      { gameId: 'game-wend', userId: bob.id, puzzleDay: '2026-12-24', points: 3 },
      { gameId: 'game-queens', userId: carla.id, puzzleDay: '2026-12-24', points: 24 },
    ];

    const scores: ScoreEntry[] = [
      {
        id: 's1',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-zip',
        userId: alice.id,
        wins: 3,
        seconds: 0,
        thirds: 0,
        points: 18,
        updatedAt: '2026-12-22T12:00:00.000Z',
      },
      {
        id: 's1b',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-sumbreak',
        userId: alice.id,
        wins: 3,
        seconds: 0,
        thirds: 0,
        points: 9,
        updatedAt: '2026-12-22T12:00:00.000Z',
      },
      {
        id: 's2',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-zip',
        userId: bob.id,
        wins: 0,
        seconds: 4,
        thirds: 0,
        points: 16,
        updatedAt: '2026-12-23T12:00:00.000Z',
      },
      {
        id: 's2b',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-wend',
        userId: bob.id,
        wins: 1,
        seconds: 0,
        thirds: 0,
        points: 3,
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
      {
        id: 's3',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-zip',
        userId: carla.id,
        wins: 1,
        seconds: 0,
        thirds: 0,
        points: 6,
        updatedAt: '2026-12-23T12:00:00.000Z',
      },
      {
        id: 's4',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-queens',
        userId: carla.id,
        wins: 4,
        seconds: 0,
        thirds: 0,
        points: 24,
        updatedAt: '2026-12-24T12:00:00.000Z',
      },
    ];

    const params = {
      members: [alice, bob, carla],
      games,
      scores,
      dailySnapshots,
      now: new Date('2026-12-24T15:00:00.000Z'),
    };

    const achievements = computeIntermediateAchievements(params);
    // Due medaglie Cecchino separate per Alice: una per SumBreak e una per Zip!
    const aliceSnipers = achievements[alice.id].filter(
      (a) => a.code === 'sniper'
    );
    expect(aliceSnipers.map((a) => a.titleIt)).toEqual([
      'Cecchino · SumBreak',
      'Cecchino · Zip',
    ]);

    // Carla ha sbloccato Guastafeste
    expect(
      achievements[carla.id].some((a) => a.code === 'party_crasher')
    ).toBe(true);

    // Bob ha sbloccato Presenza Fissa sul Podio (5 giornate consecutive a podio!)
    const bobRegular = achievements[bob.id].find(
      (a) => a.code === 'podium_regular'
    );
    expect(bobRegular?.titleIt).toBe('Presenza Fissa sul Podio');
    expect(bobRegular?.detailIt).toContain('5 giornate consecutive');

    // Sezione Record Personali di Alice
    const aliceRecords = computePlayerPersonalRecords(alice, params);
    expect(
      aliceRecords.some((r) =>
        r.textIt.includes('Alice Verdi è arrivato 1° per 3 giorni di fila a Zip')
      )
    ).toBe(true);

    // Testa a Testa & Wrapped
    const aliceRadar = computePlayerRadarProfile(
      alice,
      [alice, bob, carla],
      games,
      scores
    );
    expect(aliceRadar.archetype.titleIt).toBe('Dominatore di Zip');

    const h2h = computeHeadToHead(alice, bob, params);
    expect(h2h.dailyDuelsWonA).toBe(3);

    const rows = computeLeaderboard({
      members: [alice, bob, carla],
      games,
      scores,
      activeView: 'overall',
    });
    const wrapped = computeSeasonWrapped({
      ...params,
      leaderboardRows: rows,
      currentUserId: carla.id,
    });
    expect(
      wrapped.ironicAwards.find((a) => a.id === 'comeback')?.winnerLabel
    ).toBe('Carla Gialli');
    expect(
      wrapped.ironicAwards.find((a) => a.id === 'eternal_second')?.winnerLabel
    ).toBe('Bob Neri');
  });

  it('ricostruisce automaticamente la curva storica della Stagione 1 dai log score_notice (inclusi punti pre-avvisi da X a Y)', () => {
    const messages: ChatMessage[] = [
      {
        id: 'm1',
        groupId: 'g1',
        userId: alice.id,
        username: 'alice',
        userFullName: 'Alice Verdi',
        message:
          '@alice ha modificato il punteggio di Alice Verdi (Queens) da 12 a 18',
        createdAt: '2026-12-04T12:00:00.000Z',
        kind: 'score_notice',
      },
      {
        id: 'm2',
        groupId: 'g1',
        userId: alice.id,
        username: 'alice',
        userFullName: 'Alice Verdi',
        message:
          '@alice ha modificato il punteggio di Alice Verdi (Queens) da 18 a 24',
        createdAt: '2026-12-05T12:00:00.000Z',
        kind: 'score_notice',
      },
    ];

    const scores: ScoreEntry[] = [
      {
        id: 'sc1',
        groupId: 'g1',
        seasonNumber: 1,
        gameId: 'game-queens',
        userId: alice.id,
        wins: 4,
        seconds: 0,
        thirds: 0,
        points: 24,
        updatedAt: '2026-12-05T12:00:00.000Z',
      },
    ];

    const race = buildSeasonRaceSeries({
      members: [alice, bob],
      games,
      scores,
      dailySnapshots: [],
      messages,
      now: new Date('2026-12-05T18:00:00.000Z'),
    });

    // Giorno baseline 03/12 = 12 pt -> 04/12 = 18 pt (+6) -> 05/12 = 24 pt (+6)!
    expect(race.days).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
    const aliceSeries = race.series.find((s) => s.user.id === alice.id)!;
    expect(aliceSeries.cumulative).toEqual([12, 18, 24]);
    expect(aliceSeries.dailyGain).toEqual([12, 6, 6]);
  });
});
