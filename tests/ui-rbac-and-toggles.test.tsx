import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../src/App';
import { LocalJsonStore } from '../server/store';
import { resetRepositoryForTests, type LinkStoryRepository } from '../src/repositories';

function createInProcessRepo(
  store: LocalJsonStore,
  onSubscribe?: (cb: () => void) => void
): LinkStoryRepository {
  return {
    mode: 'local',
    register: async (input) => store.register(input),
    login: async (input) => store.login(input),
    logout: async (token) => store.logout(token),
    getMe: async (token) => store.authenticateToken(token),
    updateProfile: async (token, input) =>
      store.updateProfile(store.authenticateToken(token), input),
    changeOwnPassword: async (token, currentPw, newPw) =>
      store.changeOwnPassword(store.authenticateToken(token), currentPw, newPw),
    requestPasswordReset: async (username, newPw) =>
      store.requestPasswordReset(username, newPw),
    adminCreateUser: async (token, input) =>
      store.adminCreateUser(store.authenticateToken(token), input),
    adminListUsers: async (token) =>
      store.adminListUsers(store.authenticateToken(token)),
    adminResetUserPassword: async (token, targetUserId, newPw) =>
      store.adminResetUserPassword(
        store.authenticateToken(token),
        targetUserId,
        newPw
      ),
    adminListPasswordResetRequests: async (token) =>
      store.adminListPasswordResetRequests(store.authenticateToken(token)),
    adminResolvePasswordResetRequest: async (token, requestId, decision) =>
      store.adminResolvePasswordResetRequest(
        store.authenticateToken(token),
        requestId,
        decision
      ),
    lookupUserByUsername: async (token, username) =>
      store.lookupUserByUsername(store.authenticateToken(token), username),
    searchUsers: async (token, query) =>
      store.searchUsersByUsername(store.authenticateToken(token), query),
    listSeasons: async (token) => {
      store.authenticateToken(token);
      return store.listSeasons();
    },
    endCurrentSeason: async (token) =>
      store.endCurrentSeason(store.authenticateToken(token)),
    setSeasonDeadline: async (token, scheduledEndDate) =>
      store.setSeasonDeadline(store.authenticateToken(token), scheduledEndDate),
    listGames: async (token) => {
      store.authenticateToken(token);
      return store.listGames();
    },
    createGame: async (token, input) =>
      store.createGame(store.authenticateToken(token), input),
    listGroups: async (token) => store.listGroups(store.authenticateToken(token)),
    createGroup: async (token, input) =>
      store.createGroup(store.authenticateToken(token), input),
    renameGroup: async (token, groupId, name) =>
      store.renameGroup(store.authenticateToken(token), groupId, name),
    promoteGroupAdmin: async (token, groupId, targetUserId) =>
      store.promoteGroupAdmin(
        store.authenticateToken(token),
        groupId,
        targetUserId
      ),
    inviteGroupMembers: async (token, groupId, usernames) =>
      store.inviteGroupMembers(store.authenticateToken(token), groupId, usernames),
    cancelGroupInvitation: async (token, groupId, invitationId) =>
      store.cancelGroupInvitation(
        store.authenticateToken(token),
        groupId,
        invitationId
      ),
    listMyInvitations: async (token) =>
      store.listMyPendingInvitations(store.authenticateToken(token)),
    respondGroupInvitation: async (token, invitationId, decision) =>
      store.respondGroupInvitation(
        store.authenticateToken(token),
        invitationId,
        decision
      ),
    removeGroupMember: async (token, groupId, targetUserId) =>
      store.removeGroupMember(
        store.authenticateToken(token),
        groupId,
        targetUserId
      ),
    leaveGroup: async (token, groupId) =>
      store.leaveGroup(store.authenticateToken(token), groupId),
    getGroupSnapshot: async (token, groupId, seasonNumber) =>
      store.getGroupSnapshot(
        store.authenticateToken(token),
        groupId,
        seasonNumber
      ),
    requestScoreEditPermission: async (token, groupId, note) =>
      store.requestScoreEditPermission(
        store.authenticateToken(token),
        groupId,
        note
      ),
    respondScoreEditRequest: async (token, groupId, messageId, decision) => {
      store.respondScoreEditRequest(
        store.authenticateToken(token),
        groupId,
        messageId,
        decision
      );
    },
    awardPlacement: async (token, groupId, gameId, targetUserId, place) =>
      store.awardPlacement(
        store.authenticateToken(token),
        groupId,
        gameId,
        targetUserId,
        place
      ),
    awardBatchPlacements: async (token, groupId, gameId, placements) =>
      store.awardBatchPlacements(
        store.authenticateToken(token),
        groupId,
        gameId,
        placements
      ),
    awardBatchTimes: async (token, groupId, gameId, entries) =>
      store.awardBatchTimes(
        store.authenticateToken(token),
        groupId,
        gameId,
        entries
      ),
    setScoreManual: async (token, groupId, gameId, targetUserId, points) =>
      store.setScoreManual(
        store.authenticateToken(token),
        groupId,
        gameId,
        targetUserId,
        points
      ),
    toggleReaction: async (token, groupId, gameId, targetUserId, emoji) =>
      store.toggleReaction(
        store.authenticateToken(token),
        groupId,
        gameId,
        targetUserId,
        emoji
      ),
    addComment: async (token, groupId, gameId, targetUserId, message) =>
      store.addComment(
        store.authenticateToken(token),
        groupId,
        gameId,
        targetUserId,
        message
      ),
    sendChatMessage: async (token, groupId, message, asNotice) =>
      store.sendChatMessage(
        store.authenticateToken(token),
        groupId,
        message,
        asNotice
      ),
    editChatMessage: async (token, groupId, messageId, newMessage) =>
      store.editChatMessage(
        store.authenticateToken(token),
        groupId,
        messageId,
        newMessage
      ),
    deleteChatMessage: async (token, groupId, messageId) =>
      store.deleteChatMessage(
        store.authenticateToken(token),
        groupId,
        messageId
      ),
    subscribeToUpdates: (_groupId, onChange) => {
      onSubscribe?.(onChange);
      return () => {};
    },
  };
}

describe('UI Integrazione: Casella Posta Inviti, Pop-up Login, Pulsanti Admin e Fix Toggle', () => {
  let tmpDir: string;
  let store: LocalJsonStore;
  let triggerLiveSync: (() => void) | null = null;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = 'it';
    triggerLiveSync = null;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'linkstory-ui-'));
    store = new LocalJsonStore(path.join(tmpDir, 'db.json'));
    resetRepositoryForTests(
      createInProcessRepo(store, (cb) => {
        triggerLiveSync = cb;
      })
    );
  });

  afterEach(() => {
    cleanup();
    resetRepositoryForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('mostra la casella della posta accanto a Nome Cognome con gli inviti pendenti e permette di accettare l ingresso nel gruppo', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });

    // Marco crea il gruppo invitando Elena: Elena riceve una richiesta pendente, non è ancora nel gruppo
    store.createGroup(marco.user, {
      name: 'Gruppo Ufficio',
      memberUsernames: ['elena_n'],
    });

    render(<App />);

    // Login come Elena
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'elena_n' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    // Elena vede Nome Cognome in alto e di fianco l'icona della posta con "1 in attesa"
    const inboxButton = await screen.findByRole('button', {
      name: /Casella inviti \(1 in attesa\)/i,
    });
    expect(screen.getByText('Elena Neri')).toBeInTheDocument();
    expect(inboxButton).toBeInTheDocument();

    // Prima di accettare, Elena non vede "Gruppo Ufficio" nei suoi gruppi
    expect(
      screen.getByText('Non fai ancora parte di nessun gruppo')
    ).toBeInTheDocument();

    // Apre la casella della posta e clicca "Accetta"
    fireEvent.click(inboxButton);
    expect(screen.getByText('Casella Inviti ai Gruppi')).toBeInTheDocument();
    expect(screen.getByText('Gruppo Ufficio')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Accetta/i }));

    // Ora Elena fa parte del gruppo attivo e il contatore inviti pendenti è scomparso
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Casella inviti' })
      ).toBeInTheDocument();
      expect(screen.getAllByText('Gruppo Ufficio').length).toBeGreaterThan(0);
    });
  });

  it('apre il pop-up esplicativo sotto il login, nasconde i pulsanti Admin agli utenti e mantiene stabili i toggle parziali dopo il polling', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'Gruppo Ufficio',
      memberUsernames: ['elena_n'],
    });
    store.respondGroupInvitation(
      elena.user,
      store.listMyPendingInvitations(elena.user)[0].id,
      'accept'
    );

    // Marco: 1° su SumBreak (+3pt) + 1° su Queens (+6pt) + 2° su Patches (+4pt) = 13pt
    store.awardPlacement(marco.user, group.id, 'game-sumbreak', marco.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-queens', marco.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-patches', marco.user.id, 2);
    store.awardPlacement(marco.user, group.id, 'game-zip', elena.user.id, 3); // +2pt

    render(<App />);

    // 1. Pop-up sotto il form di login
    fireEvent.click(
      screen.getByRole('button', { name: /Come funziona LinkStory\?/i })
    );
    expect(
      screen.getByText('Come funziona LinkStory in breve')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tutto chiaro!/i }));

    // 2. Login come Marco
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Marco Rossi').length).toBeGreaterThan(0);
    });

    // 3. Pulsanti Admin assenti per utenti normali
    expect(
      screen.queryByRole('button', { name: /Aggiungi Gioco/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Aggiungi Utente/i })
    ).not.toBeInTheDocument();

    // 3b. Banner di congratulazioni a scorrimento sopra il podio (che varia frase ai cicli successivi) + avvisi modifica punteggio in chat
    const banner = screen.getByLabelText(
      /Banner congratulazioni primo classificato/i
    );
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain('Marco Rossi');
    const initialBannerText = banner.textContent;
    const marqueeTrack = banner.querySelector('.ls-pacman-track')!;
    fireEvent.animationIteration(marqueeTrack);
    expect(banner.textContent).not.toBe(initialBannerText);

    // Nella Chat pulita i log automatici dei punteggi non interrompono più le conversazioni: sono nel tab Attività!
    expect(
      screen.queryByText(
        '@marco_r ha modificato il punteggio di Marco Rossi (Queens) da 0 a 6'
      )
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Attività/i }));
    expect(
      screen.getByText(
        '@marco_r ha modificato il punteggio di Marco Rossi (Queens) da 0 a 6'
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Chat$/i }));

    // 4. Disattiva 2 giochi (Queens -6pt e Patches -4pt) -> Marco scende a 3 pt e resta stabile durante il polling
    await waitFor(() => {
      expect(screen.getAllByText('13 pt').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('switch', { name: /Queens/i }));
    fireEvent.click(screen.getByRole('switch', { name: /Patches/i }));

    await waitFor(() => {
      expect(screen.queryByText('13 pt')).not.toBeInTheDocument();
      expect(screen.getAllByText('3 pt').length).toBeGreaterThan(0);
    });

    await act(async () => {
      triggerLiveSync?.();
    });
    await act(async () => {
      triggerLiveSync?.();
    });

    expect(screen.getByRole('switch', { name: /Queens/i })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.getByRole('switch', { name: /Patches/i })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.queryByText('13 pt')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Seleziona tutto/i }));
    await waitFor(() => {
      expect(screen.getAllByText('13 pt').length).toBeGreaterThan(0);
    });

    // 5. Verifica in chat @username (NON Nome Cognome) e modifica messaggio entro 15 min
    const chatInput = screen.getByLabelText(/Messaggio chat di gruppo/i);
    fireEvent.change(chatInput, { target: { value: 'Ciao a tutti!' } });
    fireEvent.click(screen.getByRole('button', { name: /Invia messaggio/i }));

    await waitFor(() => {
      expect(screen.getByText('@marco_r')).toBeInTheDocument();
      expect(screen.getByText('Ciao a tutti!')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Modifica messaggio/i }));
    const editInput = screen.getByLabelText(/Testo messaggio modificato/i);
    fireEvent.change(editInput, { target: { value: 'Ciao team aggiornato!' } });
    fireEvent.click(screen.getByRole('button', { name: /Salva modifica/i }));

    await waitFor(() => {
      expect(screen.getByText('Ciao team aggiornato!')).toBeInTheDocument();
      expect(screen.getByText(/\(modificato\)/i)).toBeInTheDocument();
    });

    // 6. Marco (Admin del gruppo) può aprire il tab Attività ed eliminare singolarmente un log con conferma
    fireEvent.click(screen.getByRole('tab', { name: /Attività/i }));
    const firstMenuTriggers = screen.getAllByRole('button', {
      name: /Opzioni messaggio/i,
    });
    expect(firstMenuTriggers.length).toBeGreaterThanOrEqual(4);
    // In Attività (ordine cronologico: più vecchi in alto, più recenti in basso) eliminiamo il primo elemento (SumBreak da 0 a 3)
    fireEvent.click(firstMenuTriggers[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Elimina/i }));
    fireEvent.click(screen.getByRole('button', { name: /Conferma elimina/i }));
    await waitFor(() => {
      expect(
        screen.queryByText(
          '@marco_r ha modificato il punteggio di Marco Rossi (SumBreak) da 0 a 3'
        )
      ).not.toBeInTheDocument();
    });
  });

  it('mostra i pulsanti Aggiungi Gioco e Aggiungi Utente solo all Admin di sistema e nasconde i gruppi degli utenti', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    store.createGroup(marco.user, {
      name: 'Gruppo Privato Marco',
      memberUsernames: [],
    });

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'Admin' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: '689951' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Pannello Amministratore di Sistema')
      ).toBeInTheDocument();
    });

    expect(
      screen.getAllByRole('button', { name: /Aggiungi Gioco/i }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('button', { name: /Aggiungi Utente/i }).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText('Gruppo Privato Marco')).not.toBeInTheDocument();
  });

  it('consente di rinominare il gruppo, nominare co-admin e nasconde il pulsante di richiesta punteggi a tutti gli amministratori', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });
    const luca = store.register({
      firstName: 'Luca',
      lastName: 'Bianchi',
      username: 'luca_b',
      password: 'password123',
    });

    store.createGroup(marco.user, {
      name: 'Gruppo Ufficio',
      memberUsernames: ['elena_n', 'luca_b'],
    });
    store.respondGroupInvitation(
      elena.user,
      store.listMyPendingInvitations(elena.user)[0].id,
      'accept'
    );
    store.respondGroupInvitation(
      luca.user,
      store.listMyPendingInvitations(luca.user)[0].id,
      'accept'
    );

    render(<App />);

    // 1. Login come Marco (fondatore / Admin gruppo)
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Gruppo Ufficio').length).toBeGreaterThan(0);
    });

    // Marco è Admin: NON deve vedere "Richiedi modifica punteggi"
    expect(
      screen.queryByRole('button', { name: /Richiedi modifica punteggi/i })
    ).not.toBeInTheDocument();

    // Apre "Gestisci gruppo", rinomina il gruppo e nomina Elena co-amministratrice
    fireEvent.click(screen.getByRole('button', { name: /Gestisci gruppo/i }));

    const renameInput = screen.getByLabelText(/Nome del gruppo/i);
    fireEvent.change(renameInput, { target: { value: 'Super Team Queens' } });
    fireEvent.click(screen.getByRole('button', { name: /^Rinomina$/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Super Team Queens').length).toBeGreaterThan(0);
    });

    // Nomina Elena come Admin confermando nella modale "Sei sicuro..."
    const promoteButtons = screen.getAllByRole('button', {
      name: /Nomina Admin/i,
    });
    fireEvent.click(promoteButtons[0]);
    fireEvent.click(screen.getByRole('button', { name: /Conferma nomina/i }));

    await waitFor(() => {
      // Rimane solo 1 pulsante "Nomina Admin" (per Luca)
      expect(
        screen.getAllByRole('button', { name: /Nomina Admin/i })
      ).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));

    // 2. Login come Elena (appena nominata co-admin): NON deve vedere il pulsante di richiesta modifica punteggi!
    const elenaUsernameInput = await screen.findByLabelText(/Username/i);
    fireEvent.change(elenaUsernameInput, {
      target: { value: 'elena_n' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Super Team Queens').length).toBeGreaterThan(0);
    });

    expect(
      screen.queryByRole('button', { name: /Richiedi modifica punteggi/i })
    ).not.toBeInTheDocument();

    // Anche entrando su Queens, Elena vede il badge Admin, i bottoni Primo/Secondo/Terzo posto e NON il pulsante di richiesta in chat
    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);
    await waitFor(() => {
      expect(
        screen.getByText(/Admin gruppo: puoi aggiornare i punteggi/i)
      ).toBeInTheDocument();
      expect(
        screen.getAllByRole('button', { name: /Primo posto \(\+6 pt\)/i }).length
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByRole('button', { name: /Secondo posto \(\+4 pt\)/i }).length
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByRole('button', { name: /Terzo posto \(\+2 pt\)/i }).length
      ).toBeGreaterThan(0);
    });
    expect(
      screen.queryByRole('button', { name: /Chiedi permesso punteggi in chat/i })
    ).not.toBeInTheDocument();

    // 3. Logout e login come Luca (membro NON admin): Luca VEDE il pulsante di richiesta e NON vede la tendina per eliminare i messaggi!
    store.sendChatMessage(elena.user, store.listGroups(elena.user)[0].id, 'Messaggio visibile a Luca');
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const lucaUsernameInput = await screen.findByLabelText(/Username/i);
    fireEvent.change(lucaUsernameInput, {
      target: { value: 'luca_b' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Richiedi modifica punteggi/i })
      ).toBeInTheDocument();
      expect(
        screen.getByText('Messaggio visibile a Luca')
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /Opzioni messaggio/i })
    ).not.toBeInTheDocument();
  });

  it('mantiene consistenti Tema (Light/Dark) e Lingua (IT/EN) tra Login e Home e raggruppa le serie di avvisi in chat con Nascondi/Mostra avvisi', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'Team Internazionale',
      memberUsernames: ['elena_n'],
    });
    store.respondGroupInvitation(
      elena.user,
      store.listMyPendingInvitations(elena.user)[0].id,
      'accept'
    );

    // Serie 1 di 3 aggiornamenti consecutivi:
    store.awardPlacement(marco.user, group.id, 'game-sumbreak', marco.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-wend', marco.user.id, 2);
    store.awardPlacement(marco.user, group.id, 'game-queens', elena.user.id, 1);
    // Messaggio normale di un utente in mezzo:
    store.sendChatMessage(elena.user, group.id, 'Grande sfida oggi!');
    // Serie 2 di 2 aggiornamenti consecutivi dopo il messaggio normale:
    store.awardPlacement(marco.user, group.id, 'game-patches', marco.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-zip', elena.user.id, 2);

    render(<App />);

    // 1. Nella pagina Login: attiva Dark Mode e lingua Inglese (US)
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Tema:/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Lingua:/i }));
    expect(
      screen.getByRole('button', { name: /Log in to LinkStory/i })
    ).toBeInTheDocument();

    // 2. Effettua il login come Elena (membro normale) -> Home resta in Dark Mode e in Inglese!
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'elena_n' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Log in to LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Overall Leaderboard').length).toBeGreaterThan(0);
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(screen.getByRole('button', { name: /Log out/i })).toBeInTheDocument();

    // 3. Verifica che la Chat mostri subito il messaggio reale senza essere spezzata dai log punteggio, mentre il tab Activity contiene i 5 log!
    expect(screen.getByText('Grande sfida oggi!')).toBeInTheDocument();
    expect(
      screen.queryByText(/updated Marco Rossi's score \(SumBreak\)/i)
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Activity/i }));
    expect(
      screen.getByText(/updated Marco Rossi's score \(SumBreak\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/updated Marco Rossi's score \(Patches\)/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /^Chat$/i }));
    expect(screen.getByText('Grande sfida oggi!')).toBeInTheDocument();

    // 4. Torna a Light Mode e Italiano dalla Home -> facendo Log out, la pagina Login mantiene Light Mode e Italiano!
    fireEvent.click(screen.getByRole('button', { name: /Theme:/i }));
    fireEvent.click(screen.getByRole('button', { name: /Language:/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByRole('button', { name: /Esci/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Accedi a LinkStory/i })
      ).toBeInTheDocument();
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('gestisce Bonus +3 En Plein giornaliero, avvisi del creatore in chat e archivio Stagioni bloccato in sola lettura', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'Gruppo Campioni',
      memberUsernames: [],
    });

    // Marco arriva 1° in tutti i 5 giochi oggi: 3 + 3 + 6 + 6 + 6 = 24 pt + 3 pt bonus = 27 pt!
    for (const g of store.listGames()) {
      store.awardPlacement(marco.user, group.id, g.id, marco.user.id, 1);
    }

    render(<App />);

    // 1. Login come Marco (creatore del gruppo)
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('27 pt').length).toBeGreaterThan(0);
      expect(screen.getByText(/🌟 \+3 bonus/i)).toBeInTheDocument();
      expect(screen.getByText(/Stagione 1 \(attuale\)/i)).toBeInTheDocument();
    });

    // Marco (creatore) invia un avviso in chat: finisce nel blocco comprimibile "Nascondi avvisi"
    fireEvent.click(screen.getByRole('button', { name: /Scrivi avviso/i }));
    fireEvent.change(screen.getByLabelText(/Messaggio chat di gruppo/i), {
      target: { value: 'Finale di stagione stasera!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Invia messaggio/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/📢 @marco_r: Finale di stagione stasera!/i)
      ).toBeInTheDocument();
      // Solo l'avviso umano del creatore compare in Chat sotto "Nascondi avvisi (1)", mentre i 6 log punteggio/bonus sono nel tab Attività!
      expect(
        screen.getByRole('button', { name: /Nascondi avvisi \(1\)/i })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('tab', { name: /^Attività$/i })
      ).toBeInTheDocument();
    });

    // Logout da Marco -> Login come Admin (689951) -> Termina Stagione 1 con conferma
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const adminUser = await screen.findByLabelText(/Username/i);
    fireEvent.change(adminUser, { target: { value: 'Admin' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: '689951' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Termina Stagione 1/i })
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Termina Stagione 1/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Conferma e avvia Stagione 2/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Stagione 2 \(attuale\)/i)).toBeInTheDocument();
    });

    // Rientra come Marco: siamo in Stagione 2 (0 pt), e aprendo Stagione 1 (conclusa) rivede 27 pt, vincitore nel banner e zero tasti modifica!
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const marcoUser2 = await screen.findByLabelText(/Username/i);
    fireEvent.change(marcoUser2, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getByText(/Stagione 2 \(attuale\)/i)).toBeInTheDocument();
      expect(screen.queryByText('27 pt')).not.toBeInTheDocument();
    });

    // Seleziona Stagione 1 (conclusa) dalla tendina accanto al nome
    fireEvent.click(screen.getByRole('button', { name: /Seleziona stagione/i }));
    fireEvent.click(screen.getByRole('option', { name: /Stagione 1 \(conclusa\)/i }));

    await waitFor(() => {
      expect(screen.getAllByText('27 pt').length).toBeGreaterThan(0);
      expect(
        screen.getByLabelText(/Banner congratulazioni primo classificato/i)
          .textContent
      ).toContain('Vincitore della Stagione 1');
    });

    // Anche entrando su Queens nella Stagione 1 conclusa, Marco (Admin gruppo) NON può modificare alcun punteggio!
    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);
    await waitFor(() => {
      expect(
        screen.getByText(/Stagione 1 conclusa \(sola lettura\)/i)
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: /Primo posto/i })
    ).not.toBeInTheDocument();
  });

  it('mantiene persistente la scelta Nascondi/Mostra avvisi dopo logout e nuovo login', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const group = store.createGroup(marco.user, {
      name: 'Gruppo Avvisi',
      memberUsernames: [],
    });
    store.sendChatMessage(
      marco.user,
      group.id,
      'Comunicazione importante del fondatore!',
      true
    );

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          '📢 @marco_r: Comunicazione importante del fondatore!'
        )
      ).toBeInTheDocument();
    });

    // Nasconde gli avvisi del creatore
    fireEvent.click(screen.getByRole('button', { name: /Nascondi avvisi \(1\)/i }));
    expect(
      screen.queryByText(
        '📢 @marco_r: Comunicazione importante del fondatore!'
      )
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Mostra avvisi \(1\)/i })
    ).toBeInTheDocument();

    // Logout e nuovo login: gli avvisi devono restare nascosti
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userInput2 = await screen.findByLabelText(/Username/i);
    fireEvent.change(userInput2, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Mostra avvisi \(1\)/i })
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(
        '📢 @marco_r: Comunicazione importante del fondatore!'
      )
    ).not.toBeInTheDocument();

    // Ora l'utente mostra di nuovo gli avvisi e rifà logout/login: devono restare visibili
    fireEvent.click(screen.getByRole('button', { name: /Mostra avvisi \(1\)/i }));
    expect(
      screen.getByText(
        '📢 @marco_r: Comunicazione importante del fondatore!'
      )
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userInput3 = await screen.findByLabelText(/Username/i);
    fireEvent.change(userInput3, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByText(
          '📢 @marco_r: Comunicazione importante del fondatore!'
        )
      ).toBeInTheDocument();
    });
  });

  it('permette all Admin di impostare la data di fine stagione e mostra il banner rosso ovunque', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    store.createGroup(marco.user, {
      name: 'Gruppo Deadline',
      memberUsernames: [],
    });

    render(<App />);

    // Login come Admin
    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'Admin' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: '689951' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Data Fine Stagione/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Data Fine Stagione/i }));
    fireEvent.change(screen.getByLabelText(/Data di scadenza/i), {
      target: { value: '2026-12-31' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salva data/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Termine Stagione 1: 31/12/2026')
      ).toBeInTheDocument();
    });

    // Logout e login come Marco: vede il banner rosso in Classifica Generale e nei singoli giochi
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userInput = await screen.findByLabelText(/Username/i);
    fireEvent.change(userInput, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Termine Stagione 1: 31/12/2026')
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);
    await waitFor(() => {
      expect(
        screen.getByText('Termine Stagione 1: 31/12/2026')
      ).toBeInTheDocument();
    });
  });

  it('mostra i giorni al 1° posto nella barra in basso e azzera le reazioni al cambio punteggio lasciando i commenti', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const group = store.createGroup(marco.user, {
      name: 'Gruppo Giorni',
      memberUsernames: [],
    });
    store.awardPlacement(marco.user, group.id, 'game-queens', marco.user.id, 1);
    store.toggleReaction(marco.user, group.id, 'overall', marco.user.id, '😂');
    store.addComment(marco.user, group.id, 'overall', marco.user.id, 'Resto qui!');

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getByText('1 giorno 1°')).toBeInTheDocument();
      expect(screen.getByText('1 messaggio')).toBeInTheDocument();
    });

    // Entra in Queens e assegna un altro 1° posto: la reazione su overall sparisce, il commento resta
    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Primo posto/i })
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Primo posto/i }));

    await waitFor(() => {
      expect(screen.getAllByText('12 pt').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Classifica Generale/i }));
    await waitFor(() => {
      expect(screen.getByText('1 messaggio')).toBeInTheDocument();
    });
    // La reazione 😂 non ha più il contatore "1"
    const laughBtn = screen.getAllByTitle(/Reagisci con 😂/i)[0];
    expect(laughBtn.textContent).toBe('😂');
  });

  it('mostra il tasto info medagliere solo in Classifica Generale, lo aggiorna al termine della stagione e varia frase ad ogni ciclo del banner', async () => {
    const admin = store.login({ username: 'Admin', password: '689951' }).user;
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });
    const luca = store.register({
      firstName: 'Luca',
      lastName: 'Verdi',
      username: 'luca_v',
      password: 'password123',
    });
    const sara = store.register({
      firstName: 'Sara',
      lastName: 'Bianchi',
      username: 'sara_b',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'Gruppo Medagliere',
      memberUsernames: ['elena_n', 'luca_v', 'sara_b'],
    });
    for (const u of [elena.user, luca.user, sara.user]) {
      store.respondGroupInvitation(
        u,
        store.listMyPendingInvitations(u)[0].id,
        'accept'
      );
    }

    // Stagione 1: Marco 1° in Queens (6 pt), Elena 1ª in SumBreak (3 pt), Luca 3° in Queens (2 pt), Sara 0 pt
    store.awardPlacement(marco.user, group.id, 'game-queens', marco.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-sumbreak', elena.user.id, 1);
    store.awardPlacement(marco.user, group.id, 'game-queens', luca.user.id, 3);

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
      ).toBeInTheDocument();
    });

    // Il banner cambia frase ad OGNI singolo passaggio (senza dover attendere 2 cicli)
    const banner = screen.getByLabelText(
      /Banner congratulazioni primo classificato/i
    );
    const firstBannerText = banner.textContent;
    const marqueeTrack = banner.querySelector('.ls-pacman-track')!;
    fireEvent.animationIteration(marqueeTrack);
    expect(banner.textContent).not.toBe(firstBannerText);

    // Prima che la Stagione 1 termini, la bacheca di Marco è ancora vuota
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
    );
    expect(
      screen.getByText(
        /Marco Rossi si è impegnato al massimo, ma non è ancora salito sul podio di alcuna stagione!/i
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));

    // Nei singoli giochi il tasto info medagliere NON deve comparire
    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);
    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: /Premi e medagliere di Marco Rossi/i,
        })
      ).not.toBeInTheDocument();
    });

    // Torna su Classifica Generale e termina la Stagione 1 tramite Admin
    fireEvent.click(screen.getByRole('button', { name: /Classifica Generale/i }));
    store.endCurrentSeason(admin);

    // Ricarica con logout/login rapido per leggere lo snapshot aggiornato della Stagione 2
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userInput2 = await screen.findByLabelText(/Username/i);
    fireEvent.change(userInput2, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
      ).toBeInTheDocument();
    });

    // Marco: 1° Classifica Generale (overall-gold.png) + Più giorni da 1° (most-days-first.png) + 1° in Queens (game-queens.png)
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
    );
    expect(screen.getByText('1° Classifica Generale')).toBeInTheDocument();
    expect(screen.getByText('Più giorni da 1°')).toBeInTheDocument();
    expect(screen.getByText('1 giorno da 1°')).toBeInTheDocument();
    expect(screen.getByText('1° in Queens')).toBeInTheDocument();
    expect(
      screen
        .getByAltText('1° Classifica Generale')
        .getAttribute('src')
    ).toBe('/assets/medals/overall-gold.png');
    expect(
      screen
        .getByAltText('Premio più giorni da 1°')
        .getAttribute('src')
    ).toBe('/assets/medals/most-days-first.png');
    expect(
      screen
        .getByAltText('Medaglia 1° posto Queens')
        .getAttribute('src')
    ).toBe('/assets/medals/game-queens.png');
    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));

    // Elena: 2° Classifica Generale (overall-silver.png) + 1° in SumBreak (game-sumbreak.png), senza premio più giorni da 1°
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Elena Neri/i })
    );
    expect(screen.getByText('2° Classifica Generale')).toBeInTheDocument();
    expect(screen.queryByText('Più giorni da 1°')).not.toBeInTheDocument();
    expect(screen.getByText('1° in SumBreak')).toBeInTheDocument();
    expect(
      screen
        .getByAltText('2° Classifica Generale')
        .getAttribute('src')
    ).toBe('/assets/medals/overall-silver.png');
    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));

    // Luca: 3° Classifica Generale (overall-bronze.png) e nessuna vittoria singolo gioco
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Luca Verdi/i })
    );
    expect(screen.getByText('3° Classifica Generale')).toBeInTheDocument();
    expect(
      screen
        .getByAltText('3° Classifica Generale')
        .getAttribute('src')
    ).toBe('/assets/medals/overall-bronze.png');
    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));

    // Sara (0 vittorie): frase simpatica personalizzata con empty-case.png
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Sara Bianchi/i })
    );
    expect(
      screen.getByText(
        /Sara Bianchi si è impegnato al massimo, ma non è ancora salito sul podio di alcuna stagione!/i
      )
    ).toBeInTheDocument();
    expect(
      screen
        .getByAltText('Bacheca trofei ancora vuota')
        .getAttribute('src')
    ).toBe('/assets/medals/empty-case.png');
  });

  it('espone Curva Stagione, Testa a Testa con Radar/Archetipi, Achievement in corsa, Season Wrapped e Card Podio', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'UniPisa Big Update',
      memberUsernames: ['elena_n'],
    });
    store.respondGroupInvitation(
      elena.user,
      store.listMyPendingInvitations(elena.user)[0].id,
      'accept'
    );

    for (const g of store.listGames()) {
      store.awardPlacement(marco.user, group.id, g.id, marco.user.id, 1);
    }
    store.awardPlacement(marco.user, group.id, 'game-zip', elena.user.id, 2);

    render(<App />);

    fireEvent.change(screen.getByLabelText(/Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
      ).toBeInTheDocument();
    });

    // 1. Achievement intermedi in corsa + Record Personali + Zoom grande medaglia con descrizione sotto
    fireEvent.click(
      screen.getByRole('button', { name: /Premi e medagliere di Marco Rossi/i })
    );
    expect(screen.getByText('En Plein')).toBeInTheDocument();
    expect(screen.getByText('Pentatleta Completo')).toBeInTheDocument();
    expect(screen.getByText('Signore degli En Plein')).toBeInTheDocument();
    expect(
      screen.getByText(/Record Personali \(Stagione 1\)/i)
    ).toBeInTheDocument();

    // Cliccando su una medaglia/achievement si apre il pop-up zoom grande con la descrizione sotto!
    fireEvent.click(screen.getByText('En Plein'));
    expect(
      screen.getByRole('dialog', { name: /Dettaglio medaglia: En Plein/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/vale \+3 punti bonus in Classifica Generale/i)
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Torna al Medagliere/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /^Chiudi$/i }));

    // 2. Curva della Stagione (Race Chart)
    fireEvent.click(screen.getByRole('tab', { name: /Curva Stagione/i }));
    expect(
      screen.getByText(/Curva della Stagione 1 — Classifica Generale/i)
    ).toBeInTheDocument();

    // 3. Testa a Testa (1 vs 1) + Radar sovrapposto
    fireEvent.click(screen.getByRole('tab', { name: /Testa a Testa/i }));
    expect(screen.getByText(/Confronto Gioco per Gioco/i)).toBeInTheDocument();
    expect(screen.getByText(/% Vittorie Dirette/i)).toBeInTheDocument();

    // 4. Nella stagione corrente (Stagione 1 attuale) il Wrapped NON deve essere visibile!
    expect(
      screen.queryByRole('button', { name: /Season 1 Wrapped/i })
    ).not.toBeInTheDocument();

    // 5. Card del Podio Esportabile
    fireEvent.click(
      screen.getByRole('button', { name: /Esporta immagine/i })
    );
    expect(screen.getByText(/Esporta Card del Podio/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Podio del Giorno/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Scarica PNG/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chiudi finestra/i }));

    // 6. Admin termina la Stagione 1 -> al PRIMO accesso di Marco si apre automaticamente il Wrapped della Stagione 1!
    const admin = store.login({ username: 'Admin', password: '689951' }).user;
    store.endCurrentSeason(admin);

    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userAgain = await screen.findByLabelText(/Username/i);
    fireEvent.change(userAgain, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    // Al primo accesso dopo la fine della Stagione 1 si apre subito Season 1 Wrapped!
    await waitFor(() => {
      expect(screen.getByText(/Stagione 1 in Numeri/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Avanti/i }));
    expect(
      screen.getByText(/Il Podio della Stagione 1/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Avanti/i }));
    expect(screen.getByText('Re della Costanza')).toBeInTheDocument();
    expect(screen.getByText('Eterno Secondo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Avanti/i }));
    expect(screen.getByText(/Il tuo Archetipo Ufficiale/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getAllByRole('button', { name: /Chiudi Wrapped/i })[0]
    );

    // Nella Stagione 2 (attuale) NON compare alcun tasto Wrapped
    expect(
      screen.queryByRole('button', { name: /Season 2 Wrapped/i })
    ).not.toBeInTheDocument();

    // Al SECONDO accesso (logout + login) NON si riapre più automaticamente!
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));
    const userThird = await screen.findByLabelText(/Username/i);
    fireEvent.change(userThird, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getByText(/Stagione 2 \(attuale\)/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Stagione 1 in Numeri/i)).not.toBeInTheDocument();

    // Selezionando dalla tendina la Stagione 1 (conclusa) può riaprirlo cliccando sul bottone dedicato!
    fireEvent.click(screen.getByRole('button', { name: /Seleziona stagione/i }));
    fireEvent.click(
      screen.getByRole('option', { name: /Stagione 1 \(conclusa\)/i })
    );
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Season 1 Wrapped/i })
      ).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Season 1 Wrapped/i })
    );
    expect(screen.getByText(/Stagione 1 in Numeri/i)).toBeInTheDocument();
  });

  it('consente di modificare Nome, Cognome e Username (solo se univoco) e di recuperare una password dimenticata tramite approvazione Admin', async () => {
    store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });

    render(<App />);

    // 1. Marco dimentica la password: usa "Password dimenticata?" dal Login
    fireEvent.click(
      screen.getByRole('button', { name: /Password dimenticata\?/i })
    );
    fireEvent.change(screen.getByLabelText(/Il tuo Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/Nuova password desiderata/i), {
      target: { value: 'nuovapass999' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Invia richiesta reset/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Richiesta inviata con successo!/i)
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Torna al Login/i }));

    // 2. Admin entra e approva il cambio password di Marco
    fireEvent.change(screen.getByLabelText(/^Username/i), {
      target: { value: 'Admin' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: '689951' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Approva cambio password/i })
      ).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Approva cambio password/i })
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Approva cambio password/i })
      ).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Esci/i }));

    // 3. Marco accede subito con la nuova password "nuovapass999" e modifica Nome, Cognome e Username
    const loginUser = await screen.findByLabelText(/^Username/i);
    fireEvent.change(loginUser, { target: { value: 'marco_r' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'nuovapass999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Modifica profilo/i })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Modifica profilo/i }));
    fireEvent.change(screen.getByLabelText(/^Nome$/i), {
      target: { value: 'Marco Aurelio' },
    });
    fireEvent.change(screen.getByLabelText(/^Cognome$/i), {
      target: { value: 'Rossini' },
    });
    // Tenta prima uno username già occupato ("elena_n") -> bloccato!
    fireEvent.change(screen.getByLabelText(/Username \(univoco\)/i), {
      target: { value: 'elena_n' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Salva dati profilo/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/già occupato/i)).toBeInTheDocument();
    });

    // Sceglie uno username univoco ("marco_pro") -> aggiornato ovunque!
    fireEvent.change(screen.getByLabelText(/Username \(univoco\)/i), {
      target: { value: 'marco_pro' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Salva dati profilo/i })
    );

    await waitFor(() => {
      expect(screen.getByText('Marco Aurelio Rossini')).toBeInTheDocument();
    });
  });

  it('dalla Stagione 2 in poi usa inserimento tempi (min:sec) con calcolo automatico + record velocità/medie e nasconde completamente l’assegnazione punteggi nelle stagioni precedenti', async () => {
    const marco = store.register({
      firstName: 'Marco',
      lastName: 'Rossi',
      username: 'marco_r',
      password: 'password123',
    });
    const elena = store.register({
      firstName: 'Elena',
      lastName: 'Neri',
      username: 'elena_n',
      password: 'password123',
    });
    const luca = store.register({
      firstName: 'Luca',
      lastName: 'Bianchi',
      username: 'luca_b',
      password: 'password123',
    });

    const group = store.createGroup(marco.user, {
      name: 'Gruppo Crono',
      memberUsernames: ['elena_n', 'luca_b'],
    });
    store.respondGroupInvitation(
      elena.user,
      store.listMyPendingInvitations(elena.user)[0].id,
      'accept'
    );
    store.respondGroupInvitation(
      luca.user,
      store.listMyPendingInvitations(luca.user)[0].id,
      'accept'
    );

    // Qualche punto nella Stagione 1 e chiusura della Stagione 1 -> inizia Stagione 2
    store.awardPlacement(marco.user, group.id, 'game-queens', marco.user.id, 1);
    const adminSession = store.login({
      username: 'Admin',
      password: String(689951),
    });
    store.endCurrentSeason(adminSession.user);

    // Marca il Wrapped Stagione 1 come già visto per non sovrapporre la modale al test
    window.localStorage.setItem(
      `linkstory_wrapped_seen_${marco.user.id}_s1`,
      '1'
    );

    render(<App />);

    // Login come Marco (Admin del gruppo) -> apre direttamente Stagione 2 (attuale)
    fireEvent.change(screen.getByLabelText(/^Username/i), {
      target: { value: 'marco_r' },
    });
    fireEvent.change(screen.getByLabelText(/^Password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Accedi a LinkStory/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Gruppo Crono').length).toBeGreaterThan(0);
    });

    // Va su Queens nella Stagione 2
    fireEvent.click(screen.getAllByRole('button', { name: /Queens/i })[0]);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Inserisci tempi/i })
      ).toBeInTheDocument();
    });

    // In Stagione 2 NON devono apparire i vecchi pulsanti 1°/2°/3° posto né "Assegna con parimerito"
    expect(
      screen.queryByRole('button', { name: /Assegna con parimerito/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Primo posto/i })
    ).not.toBeInTheDocument();

    // Apre il pannello tempi e inserisce: Marco 0:45, Elena 0:45 (parimerito 1° -> +6 pt), Luca 1:10 (2° -> +4 pt)
    fireEvent.click(screen.getByRole('button', { name: /Inserisci tempi/i }));

    fireEvent.change(screen.getByLabelText(/Secondi di Marco Rossi/i), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText(/Secondi di Elena Neri/i), {
      target: { value: '45' },
    });
    fireEvent.change(screen.getByLabelText(/Minuti di Luca Bianchi/i), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText(/Secondi di Luca Bianchi/i), {
      target: { value: '10' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Calcola e assegna punteggi/i })
    );

    await waitFor(() => {
      // Punteggi calcolati automaticamente (+6 a Marco ed Elena, +4 a Luca)
      expect(screen.getAllByText('6 pt').length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText('4 pt').length).toBeGreaterThanOrEqual(1);
      // Sezione Record di Velocità & Medie popolata con 0:45 e 1:10
      expect(screen.getByText(/Velocità & Record · Queens/i)).toBeInTheDocument();
      expect(screen.getAllByText(/0:45/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/1:10/).length).toBeGreaterThan(0);
    });

    // Ora l'Admin seleziona la Stagione 1 (precedente): NON deve vedere alcuna sezione per assegnare punteggi!
    fireEvent.click(
      screen.getByRole('button', { name: /Seleziona stagione/i })
    );
    fireEvent.click(screen.getByRole('option', { name: /Stagione 1/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Stagione 1 conclusa \(sola lettura\)/i)
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('button', { name: /Inserisci tempi/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Assegna con parimerito/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Primo posto/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Modifica$/i })
    ).not.toBeInTheDocument();
  });
});
