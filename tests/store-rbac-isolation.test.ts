import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppError, LocalJsonStore } from '../server/store';
import { ADMIN_ONLY_MESSAGE } from '../src/lib/constants';

describe('LocalJsonStore: Privacy Gruppi vs Admin, Casella Inviti, Gestione Membri e Permessi Temporanei Chat', () => {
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

  it('inizializza seed Admin (689951) con hash sicuro e i 5 giochi con pesi corretti', () => {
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
      store.awardWin(admin, group.id, 'game-queens', alice.id, 1)
    ).toThrow(/Non hai accesso/i);
    expect(() =>
      store.createGroup(admin, { name: 'Gruppo Admin', memberUsernames: [] })
    ).toThrow(/non i gruppi privati/i);
  });

  it('NON aggiunge mai gli utenti direttamente ma invia richieste pendenti nella casella posta (accetta, rifiuta, rimuovi)', () => {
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

    // 1. Alice crea il gruppo invitando subito Bob: Bob NON è membro finché non accetta!
    const group = store.createGroup(alice, {
      name: 'Team Puzzle',
      memberUsernames: ['bob_neri'],
    });
    expect(group.memberIds).toEqual([alice.id]);
    expect(store.listGroups(bob)).toEqual([]);
    expect(() => store.getGroupSnapshot(bob, group.id)).toThrow(/Non hai accesso/i);

    // 2. Alice invita anche Carla in seguito
    const sentInvites = store.inviteGroupMembers(alice, group.id, ['carla_g']);
    expect(sentInvites).toHaveLength(1);
    expect(sentInvites[0].inviteeUserId).toBe(carla.id);

    // 3. Bob controlla la propria casella inviti e ACCETTA
    const bobInbox = store.listMyPendingInvitations(bob);
    expect(bobInbox).toHaveLength(1);
    expect(bobInbox[0].groupName).toBe('Team Puzzle');

    const bobJoined = store.respondGroupInvitation(bob, bobInbox[0].id, 'accept');
    expect(bobJoined.group?.memberIds).toEqual([alice.id, bob.id]);
    expect(store.listMyPendingInvitations(bob)).toEqual([]);
    expect(store.listGroups(bob).map((g) => g.id)).toEqual([group.id]);

    // 4. Carla controlla la propria casella inviti e RIFIUTA
    const carlaInbox = store.listMyPendingInvitations(carla);
    expect(carlaInbox).toHaveLength(1);
    const carlaDeclined = store.respondGroupInvitation(
      carla,
      carlaInbox[0].id,
      'decline'
    );
    expect(carlaDeclined.group).toBeNull();
    expect(store.listMyPendingInvitations(carla)).toEqual([]);
    expect(store.listGroups(carla)).toEqual([]);

    // 5. Bob (non creatore) NON può inviare inviti né rimuovere membri
    expect(() => store.inviteGroupMembers(bob, group.id, ['carla_g'])).toThrow(
      /amministratore del gruppo/i
    );

    // 6. Alice (creatrice) può rimuovere Bob dal gruppo
    store.awardWin(alice, group.id, 'game-queens', bob.id, 2);
    const afterRemoval = store.removeGroupMember(alice, group.id, bob.id);
    expect(afterRemoval.memberIds).toEqual([alice.id]);
    expect(() => store.getGroupSnapshot(bob, group.id)).toThrow(/Non hai accesso/i);
  });

  it('gestisce modifica punteggi per Admin Gruppo e permesso temporaneo via richiesta in chat senza consentire azioni illegali', () => {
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
    // Bob e Carla accettano gli inviti dalla casella posta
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

    // Alice (Admin gruppo) aggiorna i punteggi
    const sSum = store.awardWin(alice, group.id, 'game-sumbreak', alice.id, 1);
    const sQueens = store.awardWin(alice, group.id, 'game-queens', alice.id, 1);
    expect(sSum.points).toBe(1);
    expect(sQueens.points).toBe(2);

    // Bob non può modificare senza autorizzazione
    expect(() =>
      store.awardWin(bob, group.id, 'game-queens', bob.id, 1)
    ).toThrow(/amministratore del gruppo o un membro temporaneamente autorizzato/i);

    // Bob invia richiesta in chat
    const reqMsg = store.requestScoreEditPermission(bob, group.id);
    expect(reqMsg.kind).toBe('score_request');
    expect(reqMsg.requestStatus).toBe('pending');

    // Né Bob né Carla possono approvare la richiesta
    expect(() =>
      store.respondScoreEditRequest(bob, group.id, reqMsg.id, 'approve')
    ).toThrow(/amministratore del gruppo/i);
    expect(() =>
      store.respondScoreEditRequest(carla, group.id, reqMsg.id, 'approve')
    ).toThrow(/amministratore del gruppo/i);

    // Alice approva la richiesta
    const approved = store.respondScoreEditRequest(
      alice,
      group.id,
      reqMsg.id,
      'approve'
    );
    expect(approved.message.requestStatus).toBe('approved');
    expect(approved.scoreGrants).toHaveLength(1);

    // Ora Bob può aggiornare temporaneamente i punteggi
    const bobScore = store.awardWin(bob, group.id, 'game-patches', bob.id, 2);
    expect(bobScore.points).toBe(4);

    // Azioni illegali comunque bloccate per Bob:
    expect(() => store.removeGroupMember(bob, group.id, carla.id)).toThrow(
      /amministratore del gruppo/i
    );
    expect(() => store.inviteGroupMembers(bob, group.id, ['carla_g'])).toThrow(
      /amministratore del gruppo/i
    );
    try {
      store.createGame(bob, {
        name: 'Gioco Illegale',
        pointsPerWin: 5,
        iconUrl: '/favicon.svg',
        accentColor: '#9CBCF8',
      });
      expect.unreachable('Avrebbe dovuto fallire');
    } catch (err) {
      expect((err as AppError).message).toBe(ADMIN_ONLY_MESSAGE);
    }

    const carlaReq = store.requestScoreEditPermission(carla, group.id);
    expect(() =>
      store.respondScoreEditRequest(bob, group.id, carlaReq.id, 'approve')
    ).toThrow(/amministratore del gruppo/i);

    // Revoca immediata del permesso
    store.respondScoreEditRequest(alice, group.id, reqMsg.id, 'revoke');
    expect(() =>
      store.awardWin(bob, group.id, 'game-patches', bob.id, 1)
    ).toThrow(/amministratore del gruppo o un membro temporaneamente autorizzato/i);

    // Persistenza su disco
    const reloaded = new LocalJsonStore(dbPath);
    const snap = reloaded.getGroupSnapshot(alice, group.id);
    expect(snap.scores.find((s) => s.userId === bob.id)?.points).toBe(4);
  });

  it('permette agli amministratori di rinominare il gruppo e nominare altri membri amministratori', () => {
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
      name: 'Nome Iniziale',
      memberUsernames: ['bob_neri'],
    });
    store.respondGroupInvitation(
      bob,
      store.listMyPendingInvitations(bob)[0].id,
      'accept'
    );

    // Bob (non admin) non può rinominare il gruppo né promuovere membri
    expect(() => store.renameGroup(bob, group.id, 'Nuovo Nome')).toThrow(
      /solo un amministratore del gruppo/i
    );
    expect(() => store.promoteGroupAdmin(bob, group.id, bob.id)).toThrow(
      /solo un amministratore del gruppo/i
    );

    // Alice rinomina il gruppo e nomina Bob co-amministratore
    const renamed = store.renameGroup(alice, group.id, 'Sfida LinkedIn');
    expect(renamed.name).toBe('Sfida LinkedIn');

    const promoted = store.promoteGroupAdmin(alice, group.id, bob.id);
    expect(promoted.adminIds).toEqual([alice.id, bob.id]);

    // Ora Bob è amministratore: può modificare i punteggi e rinominare il gruppo,
    // non può inviare richieste di permesso temporaneo (è già admin) e non può rimuovere il fondatore Alice
    expect(store.awardWin(bob, group.id, 'game-queens', bob.id, 1).points).toBe(2);
    expect(store.renameGroup(bob, group.id, 'Sfida Pro').name).toBe('Sfida Pro');
    expect(() => store.requestScoreEditPermission(bob, group.id)).toThrow(
      /già amministratore del gruppo/i
    );
    expect(() => store.removeGroupMember(bob, group.id, alice.id)).toThrow(
      /fondatore/i
    );
  });
});
