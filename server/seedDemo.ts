import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { LocalJsonStore, type DatabaseSchema } from './store';

const DEMO_DB_PATH = path.resolve(
  process.cwd(),
  'data',
  'linkstory-local-demo.json'
);

const shouldReset = process.argv.includes('--reset');

if (fs.existsSync(DEMO_DB_PATH) && !shouldReset) {
  console.log(
    `[LinkStory Demo] Database locale già presente in ${DEMO_DB_PATH} (usa "npm run seed:local" per rigenerarlo da zero).`
  );
  process.exit(0);
}

if (fs.existsSync(DEMO_DB_PATH)) {
  fs.unlinkSync(DEMO_DB_PATH);
}

const store = new LocalJsonStore(DEMO_DB_PATH);
const admin = store.login({ username: 'Admin', password: '689951' }).user;
store.setSeasonDeadline(admin, '2026-12-31');

const enrico = store.register({
  firstName: 'Enrico',
  lastName: 'Menale',
  username: 'enrico',
  password: 'demo123',
}).user;
const gregory = store.register({
  firstName: 'Gregory',
  lastName: 'Bobov',
  username: 'gregory',
  password: 'demo123',
}).user;
const antonio = store.register({
  firstName: 'Antonio',
  lastName: 'Mignogna',
  username: 'antonio',
  password: 'demo123',
}).user;
const giulia = store.register({
  firstName: 'Giulia',
  lastName: 'Ferri',
  username: 'giulia',
  password: 'demo123',
}).user;
const matteo = store.register({
  firstName: 'Matteo',
  lastName: 'Conti',
  username: 'matteo',
  password: 'demo123',
}).user;

const group = store.createGroup(enrico, {
  name: 'UniPisa (Demo Locale)',
  memberUsernames: ['gregory', 'antonio', 'giulia', 'matteo'],
});

for (const u of [gregory, antonio, giulia, matteo]) {
  const inv = store.listMyPendingInvitations(u)[0];
  if (inv) {
    store.respondGroupInvitation(u, inv.id, 'accept');
  }
}

store.promoteGroupAdmin(enrico, group.id, gregory.id);

// Costruiamo 10 giornate storiche realistiche (fughe, sorpassi, parimerito, En Plein, Cecchino, Guastafeste)
const raw = JSON.parse(fs.readFileSync(DEMO_DB_PATH, 'utf-8')) as DatabaseSchema;
const games = raw.games;

// Genera gli ultimi 10 puzzleDays fino ad oggi
const baseToday = new Date();
baseToday.setUTCHours(12, 0, 0, 0);
const days: string[] = [];
for (let offset = 9; offset >= 0; offset -= 1) {
  const d = new Date(baseToday);
  d.setUTCDate(d.getUTCDate() - offset);
  days.push(d.toISOString().slice(0, 10));
}

// Pianificazione podi giornalieri: per ogni giorno e gioco, [1° id(s), 2° id(s), 3° id(s)]
type DayPlan = Record<string, [string[], string[], string[]]>;
const schedule: DayPlan[] = [
  // Giorno 1: Gregory parte fortissimo
  {
    'game-sumbreak': [[gregory.id], [antonio.id], [enrico.id]],
    'game-wend': [[gregory.id], [enrico.id], [antonio.id]],
    'game-queens': [[gregory.id], [antonio.id], [enrico.id]],
    'game-patches': [[enrico.id], [antonio.id], [gregory.id]],
    'game-zip': [[gregory.id], [antonio.id], [matteo.id]],
  },
  // Giorno 2: Gregory continua (2ª vittoria consecutiva su Zip)
  {
    'game-sumbreak': [[enrico.id], [gregory.id], [antonio.id]],
    'game-wend': [[antonio.id], [gregory.id], [enrico.id]],
    'game-queens': [[gregory.id], [antonio.id], [enrico.id]],
    'game-patches': [[gregory.id], [antonio.id], [giulia.id]],
    'game-zip': [[gregory.id], [enrico.id], [antonio.id]],
  },
  // Giorno 3: Gregory fa 3 di fila su Zip (sblocca CECCHINO!), Antonio collezione di 2° posti
  {
    'game-sumbreak': [[enrico.id], [antonio.id], [gregory.id]],
    'game-wend': [[enrico.id], [antonio.id], [matteo.id]],
    'game-queens': [[enrico.id], [antonio.id], [gregory.id]],
    'game-patches': [[antonio.id], [enrico.id], [gregory.id]],
    'game-zip': [[gregory.id], [antonio.id], [enrico.id]],
  },
  // Giorno 4: Antonio spezza la serie di Gregory su Zip (sblocca GUASTAFESTE!)
  {
    'game-sumbreak': [[antonio.id], [enrico.id], [gregory.id]],
    'game-wend': [[gregory.id], [antonio.id], [enrico.id]],
    'game-queens': [[enrico.id], [antonio.id], [giulia.id]],
    'game-patches': [[enrico.id], [gregory.id], [antonio.id]],
    'game-zip': [[antonio.id], [enrico.id], [gregory.id]],
  },
  // Giorno 5: Giornata super equilibrata piena di parimerito!
  {
    'game-sumbreak': [[enrico.id, gregory.id], [antonio.id, giulia.id], [matteo.id]],
    'game-wend': [[antonio.id, giulia.id], [enrico.id], [gregory.id]],
    'game-queens': [[enrico.id, antonio.id], [gregory.id, giulia.id], [matteo.id]],
    'game-patches': [[giulia.id], [enrico.id, antonio.id], [gregory.id]],
    'game-zip': [[enrico.id], [gregory.id, giulia.id], [antonio.id]],
  },
  // Giorno 6: Enrico fa EN PLEIN (1° in tutti e 5 i giochi -> +3 pt bonus!) e sorpassa Gregory!
  {
    'game-sumbreak': [[enrico.id], [antonio.id], [giulia.id]],
    'game-wend': [[enrico.id], [gregory.id], [giulia.id]],
    'game-queens': [[enrico.id], [antonio.id], [gregory.id]],
    'game-patches': [[enrico.id], [giulia.id], [antonio.id]],
    'game-zip': [[enrico.id], [antonio.id], [giulia.id]],
  },
  // Giorno 7: Giulia inizia la grande rimonta dal fondo
  {
    'game-sumbreak': [[giulia.id], [antonio.id], [enrico.id]],
    'game-wend': [[giulia.id], [enrico.id], [antonio.id]],
    'game-queens': [[giulia.id], [enrico.id], [gregory.id]],
    'game-patches': [[enrico.id], [giulia.id], [antonio.id]],
    'game-zip': [[giulia.id], [antonio.id], [enrico.id]],
  },
  // Giorno 8: Giulia continua la rimonta + Matteo vince su Wend!
  {
    'game-sumbreak': [[enrico.id], [giulia.id], [antonio.id]],
    'game-wend': [[matteo.id], [giulia.id], [enrico.id]],
    'game-queens': [[giulia.id], [antonio.id], [enrico.id]],
    'game-patches': [[giulia.id], [antonio.id], [gregory.id]],
    'game-zip': [[enrico.id], [giulia.id], [antonio.id]],
  },
  // Giorno 9: Enrico consolida la vetta, Giulia sale sul podio
  {
    'game-sumbreak': [[enrico.id], [antonio.id], [giulia.id]],
    'game-wend': [[enrico.id], [giulia.id], [antonio.id]],
    'game-queens': [[enrico.id], [giulia.id], [gregory.id]],
    'game-patches': [[giulia.id], [antonio.id], [enrico.id]],
    'game-zip': [[giulia.id], [antonio.id], [enrico.id]],
  },
  // Giorno 10 (Oggi): Sfida apertissima di giornata
  {
    'game-sumbreak': [[enrico.id], [giulia.id], [antonio.id]],
    'game-wend': [[giulia.id], [antonio.id], [enrico.id]],
    'game-queens': [[enrico.id], [antonio.id], [giulia.id]],
    'game-patches': [[enrico.id], [antonio.id], [gregory.id]],
    'game-zip': [[antonio.id], [enrico.id], [giulia.id]],
  },
];

const cumScores = new Map<
  string,
  { wins: number; seconds: number; thirds: number; points: number; updatedAt: string }
>();

const userNameById = new Map<string, string>([
  [enrico.id, 'Enrico Menale'],
  [gregory.id, 'Gregory Bobov'],
  [antonio.id, 'Antonio Mignogna'],
  [giulia.id, 'Giulia Ferri'],
  [matteo.id, 'Matteo Conti'],
]);

days.forEach((day, dIdx) => {
  const plan = schedule[dIdx];
  const ts = `${day}T10:15:00.000Z`;

  for (const game of games) {
    const podium = plan[game.id];
    if (!podium) continue;
    const scale = [3 * game.pointsPerWin, 2 * game.pointsPerWin, 1 * game.pointsPerWin];

    podium.forEach((uids, placeIdx) => {
      const earned = scale[placeIdx];
      for (const uid of uids) {
        const key = `${game.id}|${uid}`;
        const prev = cumScores.get(key) ?? {
          wins: 0,
          seconds: 0,
          thirds: 0,
          points: 0,
          updatedAt: ts,
        };
        const oldPts = prev.points;
        const next = {
          wins: prev.wins + (placeIdx === 0 ? 1 : 0),
          seconds: prev.seconds + (placeIdx === 1 ? 1 : 0),
          thirds: prev.thirds + (placeIdx === 2 ? 1 : 0),
          points: prev.points + earned,
          updatedAt: ts,
        };
        cumScores.set(key, next);

        raw.dailyScoreSnapshots.push({
          groupId: group.id,
          seasonNumber: 1,
          gameId: game.id,
          userId: uid,
          puzzleDay: day,
          points: next.points,
        });

        if (placeIdx === 0) {
          raw.dailyFirstPlaces.push({
            groupId: group.id,
            seasonNumber: 1,
            dayKey: day,
            gameId: game.id,
            userId: uid,
          });
        }

        raw.messages.push({
          id: crypto.randomUUID(),
          groupId: group.id,
          userId: enrico.id,
          username: 'enrico',
          userFullName: 'Enrico Menale',
          message: `@enrico ha modificato il punteggio di ${userNameById.get(uid)} (${game.name}) da ${oldPts} a ${next.points}`,
          createdAt: ts,
          kind: 'score_notice',
        });
      }
    });
  }

  // Giorno 6: registra il Bonus En Plein di Enrico
  if (dIdx === 5) {
    raw.dailySweepBonuses.push({
      groupId: group.id,
      seasonNumber: 1,
      dayKey: day,
      userId: enrico.id,
      points: 3,
      createdAt: `${day}T10:20:00.000Z`,
    });
    raw.messages.push({
      id: crypto.randomUUID(),
      groupId: group.id,
      userId: enrico.id,
      username: 'enrico',
      userFullName: 'Enrico Menale',
      message:
        '🌟 Bonus En Plein! Enrico Menale è arrivato 1° in tutti i giochi di oggi e riceve +3 punti bonus!',
      createdAt: `${day}T10:20:00.000Z`,
      kind: 'score_notice',
    });
  }
});

for (const [key, val] of cumScores.entries()) {
  const [gameId, userId] = key.split('|');
  raw.scores.push({
    id: crypto.randomUUID(),
    groupId: group.id,
    seasonNumber: 1,
    gameId,
    userId,
    wins: val.wins,
    seconds: val.seconds,
    thirds: val.thirds,
    points: val.points,
    updatedAt: val.updatedAt,
  });
}

// Conversazioni vere nella Chat (ora pulita e separata dai 150+ avvisi punteggio!)
const chatSamples = [
  {
    user: enrico,
    text: 'Benvenuti nella versione Demo Locale! Tutti i log punteggi ora sono nel tab Attività 🎉',
    kind: 'group_notice' as const,
    offsetMin: -180,
  },
  {
    user: gregory,
    text: 'Finalmente la chat non è più sommersa da 190 avvisi! Guardate la Curva Stagione sul giorno 6 😱',
    kind: 'text' as const,
    offsetMin: -120,
  },
  {
    user: giulia,
    text: 'Nel Testa a Testa si vede benissimo la mia rimonta dell’ultima settimana 🚀',
    kind: 'text' as const,
    offsetMin: -75,
  },
  {
    user: antonio,
    text: 'Ho già visto il Wrapped... "Eterno Secondo" con tutti quei secondi posti me lo aspettavo 😂',
    kind: 'text' as const,
    offsetMin: -30,
  },
];

for (const c of chatSamples) {
  const t = new Date(Date.now() + c.offsetMin * 60 * 1000).toISOString();
  raw.messages.push({
    id: crypto.randomUUID(),
    groupId: group.id,
    userId: c.user.id,
    username: c.user.username,
    userFullName: `${c.user.firstName} ${c.user.lastName}`,
    message: c.text,
    createdAt: t,
    kind: c.kind,
  });
}

// Chiude la Stagione 1 (così ci sono Medaglie, Season 1 Wrapped e Sola Lettura)
// e avvia la Stagione 2 con tempi cronometrati già popolati per testare subito velocità, medie e inserimento tempi!
const season1EndedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
raw.seasons = [
  {
    number: 1,
    status: 'completed',
    startedAt: raw.seasons[0]?.startedAt ?? new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    endedAt: season1EndedAt,
    scheduledEndDate: '2026-12-31',
  },
  {
    number: 2,
    status: 'active',
    startedAt: season1EndedAt,
    scheduledEndDate: '2027-06-30',
  },
];

// Tempi demo per Stagione 2 (2 giornate su tutti e 5 i giochi)
const s2Day1 = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const s2Day2 = new Date().toISOString().slice(0, 10);
raw.timeEntries = raw.timeEntries ?? [];

const s2TimesPlan: Array<{
  day: string;
  gameId: string;
  times: Array<{ userId: string; timeSeconds: number }>;
}> = [
  {
    day: s2Day1,
    gameId: 'game-queens',
    times: [
      { userId: enrico.id, timeSeconds: 42 },
      { userId: giulia.id, timeSeconds: 42 }, // parimerito 1°!
      { userId: antonio.id, timeSeconds: 58 },
      { userId: gregory.id, timeSeconds: 74 },
      { userId: matteo.id, timeSeconds: 95 },
    ],
  },
  {
    day: s2Day1,
    gameId: 'game-zip',
    times: [
      { userId: giulia.id, timeSeconds: 29 },
      { userId: enrico.id, timeSeconds: 36 },
      { userId: gregory.id, timeSeconds: 44 },
      { userId: antonio.id, timeSeconds: 52 },
    ],
  },
  {
    day: s2Day1,
    gameId: 'game-sumbreak',
    times: [
      { userId: antonio.id, timeSeconds: 38 },
      { userId: enrico.id, timeSeconds: 45 },
      { userId: matteo.id, timeSeconds: 51 },
    ],
  },
  {
    day: s2Day2,
    gameId: 'game-queens',
    times: [
      { userId: giulia.id, timeSeconds: 37 },
      { userId: enrico.id, timeSeconds: 48 },
      { userId: gregory.id, timeSeconds: 55 },
      { userId: antonio.id, timeSeconds: 66 },
    ],
  },
  {
    day: s2Day2,
    gameId: 'game-patches',
    times: [
      { userId: enrico.id, timeSeconds: 54 },
      { userId: antonio.id, timeSeconds: 61 },
      { userId: giulia.id, timeSeconds: 68 },
    ],
  },
  {
    day: s2Day2,
    gameId: 'game-wend',
    times: [
      { userId: matteo.id, timeSeconds: 33 },
      { userId: giulia.id, timeSeconds: 41 },
      { userId: enrico.id, timeSeconds: 49 },
    ],
  },
];

const s2Cum = new Map<
  string,
  { wins: number; seconds: number; thirds: number; points: number; updatedAt: string }
>();

for (const item of s2TimesPlan) {
  const game = games.find((g) => g.id === item.gameId);
  if (!game) continue;
  const distinct = Array.from(new Set(item.times.map((t) => t.timeSeconds))).sort(
    (a, b) => a - b
  );
  const ts = `${item.day}T10:30:00.000Z`;

  for (const t of item.times) {
    const rank = distinct.indexOf(t.timeSeconds) + 1;
    const pts =
      rank === 1
        ? 3 * game.pointsPerWin
        : rank === 2
        ? 2 * game.pointsPerWin
        : rank === 3
        ? 1 * game.pointsPerWin
        : 0;

    raw.timeEntries.push({
      id: crypto.randomUUID(),
      groupId: group.id,
      seasonNumber: 2,
      gameId: game.id,
      userId: t.userId,
      puzzleDay: item.day,
      timeSeconds: t.timeSeconds,
      effectiveRank: rank,
      pointsAwarded: pts,
      createdAt: ts,
    });

    if (pts > 0) {
      const key = `${game.id}|${t.userId}`;
      const prev = s2Cum.get(key) ?? {
        wins: 0,
        seconds: 0,
        thirds: 0,
        points: 0,
        updatedAt: ts,
      };
      const next = {
        wins: prev.wins + (rank === 1 ? 1 : 0),
        seconds: prev.seconds + (rank === 2 ? 1 : 0),
        thirds: prev.thirds + (rank === 3 ? 1 : 0),
        points: prev.points + pts,
        updatedAt: ts,
      };
      s2Cum.set(key, next);

      raw.dailyScoreSnapshots.push({
        groupId: group.id,
        seasonNumber: 2,
        gameId: game.id,
        userId: t.userId,
        puzzleDay: item.day,
        points: next.points,
      });
    }
  }
}

for (const [key, val] of s2Cum.entries()) {
  const [gameId, userId] = key.split('|');
  raw.scores.push({
    id: crypto.randomUUID(),
    groupId: group.id,
    seasonNumber: 2,
    gameId,
    userId,
    wins: val.wins,
    seconds: val.seconds,
    thirds: val.thirds,
    points: val.points,
    updatedAt: val.updatedAt,
  });
}

fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(raw, null, 2), 'utf-8');
console.log(
  `[LinkStory Demo] Dataset demo pronto in ${DEMO_DB_PATH} (Stagione 1 conclusa + Stagione 2 attiva con tempi cronometrati)!\n` +
    `  -> Utenti demo: enrico / demo123 (creatore), gregory / demo123, antonio / demo123, giulia / demo123, matteo / demo123\n` +
    `  -> Admin sistema: Admin / 689951`
);
