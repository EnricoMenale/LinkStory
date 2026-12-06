import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppError, CHAT_EDIT_WINDOW_MS, LocalJsonStore } from '../server/store';
import { ADMIN_ONLY_MESSAGE } from '../src/lib/constants';

describe('LocalJsonStore: Podio 3/2/1 & 6/4/2, Parimerito, Chat @username + Modifica 15 min, Multi-Admin e RBAC', () => {
  let tmpDir: string;
  let dbPath: string;
  let store: LocalJsonStore;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkstory-test-'));
    dbPath = path.join(tmpDir, 'db.json');
    store = new LocalJsonStore(dbPath);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('inizializza seed Admin (689951) con hash sicuro e i 5 giochi con moltiplicatori corretti', () => {
    const adminSession = store.login({ username: 'Admin', password: '689951' });
    expect(adminSession.user.role).toBe('admin');

    const rawFile = fs.readFileSync(dbPath, 'utf-8');
    expect(rawFile).not.toContain('689951');

    const games = store.listGames();
    expect(games.map((g) => [g.name, g.pointsPerWin])).toEqual([
      ['SumBreak', 1],
      ['Wend', 1],
      ['Queens', 2],
      ['Patches', 2],
      ['Zip', 2],
    ]);
  });

  it('impone che Admin NON possa vedere, creare o modificare alcun gruppo degli utenti', () => {
    const admin = store.login({ username: 'Admin', password: '689951' }).user;
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Gruppo Segreto Alice',
      memberUsernames: [],
    });

    expect(store.listGroups(admin)).toEqual([]);
    expect(() => store.getGroupSnapshot(admin, group.id)).toThrow(/Non hai accesso/i);
    expect(() =>
      store.awardPlacement(admin, group.id, 'game-queens', alice.id, 1)
    ).toThrow(/Non hai accesso/i);
    expect(() =>
      store.createGroup(admin, { name: 'Gruppo Admin', memberUsernames: [] })
    ).toThrow(/non i gruppi privati/i);
  });

  it('assegna 3/2/1 pt e 6/4/2 pt con parimerito denso e invia automaticamente in chat gli avvisi di modifica punteggio', () => {
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;
    const bob = store.register({
      firstName: 'Bob',
      lastName: 'Neri',
      username: 'bob_neri',
      password: 'password123',
    }).user;
    const carla = store.register({
      firstName: 'Carla',
      lastName: 'Gialli',
      username: 'carla_g',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Team Puzzle',
      memberUsernames: ['bob_neri', 'carla_g'],
    });
    store.respondGroupInvitation(
      bob,
      store.listMyPendingInvitations(bob)[0].id,
      'accept'
    );
    store.respondGroupInvitation(
      carla,
      store.listMyPendingInvitations(carla)[0].id,
      'accept'
    );

    // Piazzamenti singoli su Queens (peso 2 -> 6, 4, 2 pt)
    expect(
      store.awardPlacement(alice, group.id, 'game-queens', alice.id, 1).points
    ).toBe(6);
    expect(
      store.awardPlacement(alice, group.id, 'game-queens', bob.id, 2).points
    ).toBe(4);
    expect(
      store.awardPlacement(alice, group.id, 'game-queens', carla.id, 3).points
    ).toBe(2);

    // Modifica manuale di Bob su Queens da 4 a 10
    expect(
      store.setScoreManual(alice, group.id, 'game-queens', bob.id, 10).points
    ).toBe(10);

    // Parimerito al 1° posto su SumBreak (peso 1 -> 3 pt a entrambi i primi, 2 pt al secondo che viene subito dopo!)
    store.awardBatchPlacements(alice, group.id, 'game-sumbreak', [
      { userId: alice.id, place: 1 },
      { userId: bob.id, place: 1 },
      { userId: carla.id, place: 2 },
    ]);

    const snap = store.getGroupSnapshot(alice, group.id);
    const sumScores = snap.scores.filter((s) => s.gameId === 'game-sumbreak');
    expect(sumScores.find((s) => s.userId === alice.id)?.points).toBe(3);
    expect(sumScores.find((s) => s.userId === bob.id)?.points).toBe(3);
    expect(sumScores.find((s) => s.userId === carla.id)?.points).toBe(2);

    // Verifica avvisi automatici in chat ("@alice_v ha modificato il punteggio di ... da x a y")
    const notices = snap.messages.filter((m) => m.kind === 'score_notice');
    expect(notices.map((n) => n.message)).toEqual([
      '@alice_v ha modificato il punteggio di Alice Verdi (Queens) da 0 a 6',
      '@alice_v ha modificato il punteggio di Bob Neri (Queens) da 0 a 4',
      '@alice_v ha modificato il punteggio di Carla Gialli (Queens) da 0 a 2',
      '@alice_v ha modificato il punteggio di Bob Neri (Queens) da 4 a 10',
      '@alice_v ha modificato il punteggio di Alice Verdi (SumBreak) da 0 a 3',
      '@alice_v ha modificato il punteggio di Bob Neri (SumBreak) da 0 a 3',
      '@alice_v ha modificato il punteggio di Carla Gialli (SumBreak) da 0 a 2',
    ]);

    // Gli avvisi di sistema non possono essere modificati
    expect(() =>
      store.editChatMessage(alice, group.id, notices[0].id, 'Manomissione')
    ).toThrow(/non è modificabile/i);

    // Un membro non-admin (Bob) NON può eliminare né messaggi né avvisi
    const bobTextMsg = store.sendChatMessage(bob, group.id, 'Ciao da Bob');
    expect(() =>
      store.deleteChatMessage(bob, group.id, bobTextMsg.id)
    ).toThrow(/amministratore del gruppo/i);
    expect(() =>
      store.deleteChatMessage(bob, group.id, notices[0].id)
    ).toThrow(/amministratore del gruppo/i);

    // L'amministratrice del gruppo (Alice) può eliminare definitivamente sia un singolo messaggio sia un singolo avviso
    store.deleteChatMessage(alice, group.id, bobTextMsg.id);
    store.deleteChatMessage(alice, group.id, notices[0].id);

    // Nessun membro (né Alice né Bob né Carla) vede più i messaggi/avvisi eliminati
    for (const member of [alice, bob, carla]) {
      const memberSnap = store.getGroupSnapshot(member, group.id);
      expect(memberSnap.messages.some((m) => m.id === bobTextMsg.id)).toBe(false);
      expect(memberSnap.messages.some((m) => m.id === notices[0].id)).toBe(false);
    }
  });

  it('mostra username in chat e permette la modifica del messaggio solo entro 15 minuti dall invio', () => {
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;
    const bob = store.register({
      firstName: 'Bob',
      lastName: 'Neri',
      username: 'bob_neri',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Chat Team',
      memberUsernames: ['bob_neri'],
    });
    store.respondGroupInvitation(
      bob,
      store.listMyPendingInvitations(bob)[0].id,
      'accept'
    );

    const msg = store.sendChatMessage(alice, group.id, 'Messaggio iniziale');
    expect(msg.username).toBe('alice_v');

    const sentAtMs = Date.parse(msg.createdAt);

    // Bob non può modificare il messaggio di Alice
    expect(() =>
      store.editChatMessage(bob, group.id, msg.id, 'Hack', sentAtMs + 1000)
    ).toThrow(/solo i messaggi inviati da te/i);

    // Alice può modificarlo entro 15 minuti (es. dopo 10 minuti)
    const edited = store.editChatMessage(
      alice,
      group.id,
      msg.id,
      'Messaggio corretto!',
      sentAtMs + 10 * 60 * 1000
    );
    expect(edited.message).toBe('Messaggio corretto!');
    expect(edited.editedAt).toBeTruthy();

    // Oltre i 15 minuti (es. 15 min + 1 sec), la modifica viene rifiutata!
    expect(() =>
      store.editChatMessage(
        alice,
        group.id,
        msg.id,
        'Troppo tardi',
        sentAtMs + CHAT_EDIT_WINDOW_MS + 1000
      )
    ).toThrow(/entro 15 minuti/i);
  });

  it('gestisce permessi temporanei via richiesta in chat, rinomina gruppo e nomina co-admin senza consentire azioni illegali', () => {
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;
    const bob = store.register({
      firstName: 'Bob',
      lastName: 'Neri',
      username: 'bob_neri',
      password: 'password123',
    }).user;
    const carla = store.register({
      firstName: 'Carla',
      lastName: 'Gialli',
      username: 'carla_g',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Gruppo Sfida',
      memberUsernames: ['bob_neri', 'carla_g'],
    });
    store.respondGroupInvitation(
      bob,
      store.listMyPendingInvitations(bob)[0].id,
      'accept'
    );
    store.respondGroupInvitation(
      carla,
      store.listMyPendingInvitations(carla)[0].id,
      'accept'
    );

    // Bob non può modificare i punteggi senza autorizzazione
    expect(() =>
      store.awardPlacement(bob, group.id, 'game-queens', bob.id, 1)
    ).toThrow(/amministratore del gruppo/i);

    // Bob invia richiesta in chat e Alice approva
    const reqMsg = store.requestScoreEditPermission(bob, group.id);
    store.respondScoreEditRequest(alice, group.id, reqMsg.id, 'approve');

    // Bob ora può assegnare il 1° posto su Patches (+6 pt)
    expect(
      store.awardPlacement(bob, group.id, 'game-patches', bob.id, 1).points
    ).toBe(6);

    // Azioni illegali bloccate anche col permesso temporaneo:
    expect(() => store.removeGroupMember(bob, group.id, carla.id)).toThrow(
      /amministratore del gruppo/i
    );
    expect(() => store.renameGroup(bob, group.id, 'Nuovo')).toThrow(
      /amministratore del gruppo/i
    );
    try {
      store.createGame(bob, {
        name: 'Gioco Illegale',
        pointsPerWin: 2,
        iconUrl: '/favicon.svg',
        accentColor: '#9CBCF8',
      });
      expect.unreachable('Avrebbe dovuto fallire');
    } catch (err) {
      expect((err as AppError).message).toBe(ADMIN_ONLY_MESSAGE);
    }

    // Alice nomina Carla co-admin: Carla può rinominare il gruppo e assegnare punti
    store.promoteGroupAdmin(alice, group.id, carla.id);
    expect(store.renameGroup(carla, group.id, 'Sfida Pro').name).toBe('Sfida Pro');
    expect(
      store.awardPlacement(carla, group.id, 'game-wend', carla.id, 2).points
    ).toBe(2);

    // Solo la creatrice (Alice) può inviare messaggi di avviso in chat (nemmeno la co-admin Carla può!)
    expect(() =>
      store.sendChatMessage(carla, group.id, 'Avviso non autorizzato', true)
    ).toThrow(/creatore del gruppo/i);
    const creatorNotice = store.sendChatMessage(
      alice,
      group.id,
      'Ricordatevi di pubblicare i tempi entro le 21!',
      true
    );
    expect(creatorNotice.kind).toBe('group_notice');
  });

  it('assegna +3 punti bonus per 1° posto in tutti i giochi in un giorno e gestisce il passaggio di Stagione da parte di Admin', () => {
    const admin = store.login({ username: 'Admin', password: '689951' }).user;
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Gruppo Stagioni',
      memberUsernames: [],
    });

    // Stagione iniziale = 1
    expect(store.listSeasons()).toHaveLength(1);
    expect(store.getCurrentSeason().number).toBe(1);

    // Un utente normale NON può terminare la stagione
    expect(() => store.endCurrentSeason(alice)).toThrow(ADMIN_ONLY_MESSAGE);

    // Alice arriva 1ª in tutti e 5 i giochi nello stesso giorno -> +3 punti bonus automatici!
    for (const g of store.listGames()) {
      store.awardPlacement(alice, group.id, g.id, alice.id, 1);
    }

    const snapS1 = store.getGroupSnapshot(alice, group.id);
    expect(snapS1.seasonNumber).toBe(1);
    expect(snapS1.bonusScores).toEqual([
      {
        groupId: group.id,
        seasonNumber: 1,
        userId: alice.id,
        sweepsCount: 1,
        bonusPoints: 3,
      },
    ]);
    expect(
      snapS1.messages.some(
        (m) =>
          m.kind === 'score_notice' && m.message.includes('+3 punti bonus')
      )
    ).toBe(true);

    // Admin termina la Stagione 1 -> inizia la Stagione 2 con punteggi azzerati, mentre la Stagione 1 resta in archivio!
    const s2 = store.endCurrentSeason(admin);
    expect(s2.number).toBe(2);
    expect(s2.status).toBe('active');

    const snapS2 = store.getGroupSnapshot(alice, group.id);
    expect(snapS2.seasonNumber).toBe(2);
    expect(snapS2.scores).toEqual([]);
    expect(snapS2.bonusScores).toEqual([]);

    const archivedS1 = store.getGroupSnapshot(alice, group.id, 1);
    expect(archivedS1.seasonNumber).toBe(1);
    expect(archivedS1.scores).toHaveLength(5);
    expect(archivedS1.bonusScores[0].bonusPoints).toBe(3);
  });

  it('azzera le reazioni al cambio punteggio mantenendo i commenti, e calcola i giorni al 1° posto (soglia 09:00)', () => {
    const alice = store.register({
      firstName: 'Alice',
      lastName: 'Verdi',
      username: 'alice_v',
      password: 'password123',
    }).user;
    const bob = store.register({
      firstName: 'Bob',
      lastName: 'Neri',
      username: 'bob_neri',
      password: 'password123',
    }).user;

    const group = store.createGroup(alice, {
      name: 'Gruppo Reazioni',
      memberUsernames: ['bob_neri'],
    });
    store.respondGroupInvitation(
      bob,
      store.listMyPendingInvitations(bob)[0].id,
      'accept'
    );

    // Alice segna 6 pt su Queens -> è 1ª oggi sia su Queens sia in Generale
    store.awardPlacement(alice, group.id, 'game-queens', alice.id, 1);

    // Bob reagisce con 😂 sia su Generale che su Queens, e lascia un commento su Generale
    store.toggleReaction(bob, group.id, 'overall', alice.id, '😂');
    store.toggleReaction(bob, group.id, 'game-queens', alice.id, '🔥');
    store.addComment(bob, group.id, 'overall', alice.id, 'Ottimo punteggio!');

    const snapBefore = store.getGroupSnapshot(alice, group.id);
    expect(snapBefore.reactions).toHaveLength(2);
    expect(snapBefore.comments).toHaveLength(1);
    expect(snapBefore.daysFirstByScope?.overall?.[alice.id]).toBe(1);
    expect(snapBefore.daysFirstByScope?.['game-queens']?.[alice.id]).toBe(1);
    expect(snapBefore.daysFirstByScope?.overall?.[bob.id] ?? 0).toBe(0);

    // Aggiornamento del punteggio di Alice su Queens (6 -> 12): le reazioni spariscono, il commento resta!
    store.awardPlacement(alice, group.id, 'game-queens', alice.id, 1);

    const snapAfter = store.getGroupSnapshot(alice, group.id);
    expect(snapAfter.reactions).toHaveLength(0);
    expect(snapAfter.comments).toHaveLength(1);
    expect(snapAfter.comments[0].message).toBe('Ottimo punteggio!');
  });
});
