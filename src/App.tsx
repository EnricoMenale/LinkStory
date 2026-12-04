import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Crown,
  Gamepad2,
  KeyRound,
  Lock,
  Mail,
  MessageSquareText,
  Plus,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { LeaderCongratsBanner } from './components/LeaderCongratsBanner';
import { Podium } from './components/Podium';
import { GameToggleBar } from './components/GameToggleBar';
import { LeaderboardList } from './components/LeaderboardList';
import { ScoreInteractionsModal } from './components/ScoreInteractionsModal';
import { RightPanel } from './components/RightPanel';
import {
  AddGameModal,
  AddUserModal,
  CreateGroupModal,
  InvitationsInboxModal,
  ManageGroupMembersModal,
} from './components/AdminModals';
import { isGroupAdminUser } from './lib/constants';
import { PreferencesProvider, usePreferences } from './lib/preferences';
import {
  computeLeaderboard,
  formatGamePointsScale,
  getPointsForPlace,
} from './lib/scoring';
import { getRepository } from './repositories';
import type {
  CreateGameInput,
  DailyPlacementInput,
  Game,
  Group,
  GroupInvitation,
  GroupSnapshot,
  LeaderboardRow,
  LoginInput,
  PodiumPlace,
  RegisterInput,
  User,
} from './types/models';

const SESSION_TOKEN_KEY = 'linkstory_session_token';
const ACTIVE_GROUP_KEY = 'linkstory_active_group_id';

type MobileTab = 'leaderboard' | 'games' | 'groups';

function AppInner() {
  const { lang, tr } = usePreferences();
  const locale = lang === 'en' ? 'en-US' : 'it-IT';
  const repo = useMemo(() => getRepository(), []);

  const [token, setToken] = useState<string | null>(() =>
    window.localStorage.getItem(SESSION_TOKEN_KEY)
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [bootstrapping, setBootstrapping] = useState<boolean>(Boolean(token));

  const [games, setGames] = useState<Game[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [myInvitations, setMyInvitations] = useState<GroupInvitation[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(() =>
    window.localStorage.getItem(ACTIVE_GROUP_KEY)
  );
  const [snapshot, setSnapshot] = useState<GroupSnapshot | null>(null);

  const [activeView, setActiveView] = useState<'overall' | string>('overall');
  const [selectedGameIds, setSelectedGameIds] = useState<string[]>([]);
  const knownGameIdsRef = useRef<Set<string> | null>(null);

  const [mobileTab, setMobileTab] = useState<MobileTab>('leaderboard');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Modali
  const [addGameOpen, setAddGameOpen] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [manageMembersOpen, setManageMembersOpen] = useState(false);
  const [invitationsOpen, setInvitationsOpen] = useState(false);
  const [interactionTargetUserId, setInteractionTargetUserId] = useState<
    string | null
  >(null);

  // Toast feedback discreto
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!token) {
      setBootstrapping(false);
      return;
    }
    let cancelled = false;
    setBootstrapping(true);
    repo
      .getMe(token)
      .then((user) => {
        if (!cancelled) {
          setCurrentUser(user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          window.localStorage.removeItem(SESSION_TOKEN_KEY);
          setToken(null);
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setBootstrapping(false);
      });

    return () => {
      cancelled = true;
    };
  }, [repo, token]);

  const refreshCoreData = useCallback(async () => {
    if (!token || !currentUser) return;
    try {
      const [loadedGames, loadedGroups, loadedInvitations] = await Promise.all([
        repo.listGames(token),
        repo.listGroups(token),
        repo.listMyInvitations(token),
      ]);

      setGames(loadedGames);
      setMyInvitations(loadedInvitations);

      if (knownGameIdsRef.current === null) {
        knownGameIdsRef.current = new Set(loadedGames.map((g) => g.id));
        setSelectedGameIds(loadedGames.map((g) => g.id));
      } else {
        const knownSet = knownGameIdsRef.current;
        const brandNewIds = loadedGames
          .filter((g) => !knownSet.has(g.id))
          .map((g) => g.id);

        if (brandNewIds.length > 0) {
          for (const id of brandNewIds) {
            knownSet.add(id);
          }
          setSelectedGameIds((prev) => [...prev, ...brandNewIds]);
        }

        const loadedSet = new Set(loadedGames.map((g) => g.id));
        setSelectedGameIds((prev) => {
          const filtered = prev.filter((id) => loadedSet.has(id));
          return filtered.length === prev.length ? prev : filtered;
        });
      }

      setGroups(loadedGroups);
      setActiveGroupId((prevId) => {
        if (prevId && loadedGroups.some((g) => g.id === prevId)) {
          return prevId;
        }
        const nextId = loadedGroups[0]?.id ?? null;
        if (nextId) {
          window.localStorage.setItem(ACTIVE_GROUP_KEY, nextId);
        } else {
          window.localStorage.removeItem(ACTIVE_GROUP_KEY);
        }
        return nextId;
      });
    } catch (err) {
      console.error('[LinkStory] Errore caricamento dati:', err);
    }
  }, [repo, token, currentUser]);

  const refreshSnapshot = useCallback(async () => {
    if (!token || !currentUser || currentUser.role === 'admin' || !activeGroupId) {
      setSnapshot(null);
      return;
    }
    try {
      const nextSnap = await repo.getGroupSnapshot(token, activeGroupId);
      setSnapshot(nextSnap);
      setNowMs(Date.now());
    } catch {
      setSnapshot(null);
    }
  }, [repo, token, currentUser, activeGroupId]);

  useEffect(() => {
    void refreshCoreData();
  }, [refreshCoreData]);

  useEffect(() => {
    void refreshSnapshot();
  }, [refreshSnapshot]);

  useEffect(() => {
    if (!token || !currentUser) return;
    return repo.subscribeToUpdates(activeGroupId, () => {
      void refreshCoreData();
      void refreshSnapshot();
    });
  }, [repo, token, currentUser, activeGroupId, refreshCoreData, refreshSnapshot]);

  // ==================== HANDLERS AUTH ====================
  const handleLogin = async (input: LoginInput) => {
    const session = await repo.login(input);
    window.localStorage.setItem(SESSION_TOKEN_KEY, session.token);
    knownGameIdsRef.current = null;
    setSelectedGameIds([]);
    setToken(session.token);
    setCurrentUser(session.user);
  };

  const handleRegister = async (input: RegisterInput) => {
    const session = await repo.register(input);
    window.localStorage.setItem(SESSION_TOKEN_KEY, session.token);
    knownGameIdsRef.current = null;
    setSelectedGameIds([]);
    setToken(session.token);
    setCurrentUser(session.user);
    showToast(
      tr(
        `Benvenuto in LinkStory, ${session.user.firstName}!`,
        `Welcome to LinkStory, ${session.user.firstName}!`
      )
    );
  };

  const handleLogout = async () => {
    if (token) {
      await repo.logout(token).catch(() => undefined);
    }
    window.localStorage.removeItem(SESSION_TOKEN_KEY);
    knownGameIdsRef.current = null;
    setToken(null);
    setCurrentUser(null);
    setGroups([]);
    setMyInvitations([]);
    setSnapshot(null);
    setSelectedGameIds([]);
    setActiveView('overall');
  };

  // ==================== HANDLERS SYSTEM ADMIN ====================
  const handleAddGameClick = () => {
    if (currentUser?.role === 'admin') {
      setAddGameOpen(true);
    }
  };

  const handleAddUserClick = () => {
    if (currentUser?.role === 'admin') {
      setAddUserOpen(true);
    }
  };

  const handleCreateGame = async (input: CreateGameInput) => {
    if (!token) return;
    const created = await repo.createGame(token, input);
    knownGameIdsRef.current?.add(created.id);
    setGames((prev) => [...prev, created]);
    setSelectedGameIds((prev) =>
      prev.includes(created.id) ? prev : [...prev, created.id]
    );
    showToast(
      tr(
        `Gioco "${created.name}" (${formatGamePointsScale(created.pointsPerWin)}) aggiunto!`,
        `Game "${created.name}" (${formatGamePointsScale(created.pointsPerWin)}) added!`
      )
    );
  };

  const handleAdminCreateUser = async (input: RegisterInput) => {
    if (!token) return;
    const created = await repo.adminCreateUser(token, input);
    showToast(
      tr(
        `Utente "${created.firstName} ${created.lastName}" (@${created.username}) creato!`,
        `User "${created.firstName} ${created.lastName}" (@${created.username}) created!`
      )
    );
  };

  // ==================== HANDLERS PUNTEGGI GRUPPO ====================
  const handleAwardPlacement = async (
    targetUserId: string,
    place: PodiumPlace
  ) => {
    if (!token || !activeGroupId || activeView === 'overall') return;
    await repo.awardPlacement(
      token,
      activeGroupId,
      activeView,
      targetUserId,
      place
    );
    await refreshSnapshot();
  };

  const handleAwardBatchPlacements = async (
    placements: DailyPlacementInput[]
  ) => {
    if (!token || !activeGroupId || activeView === 'overall') return;
    await repo.awardBatchPlacements(
      token,
      activeGroupId,
      activeView,
      placements
    );
    await refreshSnapshot();
    showToast(
      tr('Classifica di giornata registrata!', 'Daily standings recorded!')
    );
  };

  const handleManualScore = async (targetUserId: string, points: number) => {
    if (!token || !activeGroupId || activeView === 'overall') return;
    await repo.setScoreManual(token, activeGroupId, activeView, targetUserId, points);
    await refreshSnapshot();
  };

  // ==================== HANDLERS GRUPPI, MEMBRI & CHAT ====================
  const handleSelectGroup = (groupId: string) => {
    setActiveGroupId(groupId);
    window.localStorage.setItem(ACTIVE_GROUP_KEY, groupId);
  };

  const handleCreateGroup = async (name: string, memberUsernames: string[]) => {
    if (!token) return;
    const created = await repo.createGroup(token, { name, memberUsernames });
    await refreshCoreData();
    handleSelectGroup(created.id);
    showToast(
      memberUsernames.length > 0
        ? tr(
            `Gruppo "${created.name}" creato e inviti inviati!`,
            `Group "${created.name}" created and invites sent!`
          )
        : tr(
            `Gruppo "${created.name}" creato!`,
            `Group "${created.name}" created!`
          )
    );
  };

  const handleInviteMembersToGroup = async (
    groupId: string,
    usernames: string[]
  ) => {
    if (!token) return;
    await repo.inviteGroupMembers(token, groupId, usernames);
    await refreshSnapshot();
    showToast(
      tr(
        'Invito inviato nella casella posta del giocatore!',
        "Invitation sent to the player's inbox!"
      )
    );
  };

  const handleRenameGroup = async (groupId: string, newName: string) => {
    if (!token) return;
    await repo.renameGroup(token, groupId, newName);
    await refreshCoreData();
    await refreshSnapshot();
    showToast(
      tr(
        `Gruppo rinominato in "${newName}"!`,
        `Group renamed to "${newName}"!`
      )
    );
  };

  const handlePromoteGroupAdmin = async (
    groupId: string,
    targetUserId: string
  ) => {
    if (!token) return;
    await repo.promoteGroupAdmin(token, groupId, targetUserId);
    await refreshCoreData();
    await refreshSnapshot();
    showToast(
      tr(
        'Nuovo amministratore del gruppo nominato!',
        'New group administrator appointed!'
      )
    );
  };

  const handleCancelGroupInvitation = async (
    groupId: string,
    invitationId: string
  ) => {
    if (!token) return;
    await repo.cancelGroupInvitation(token, groupId, invitationId);
    await refreshSnapshot();
    showToast(tr('Invito annullato.', 'Invitation cancelled.'));
  };

  const handleRespondGroupInvitation = async (
    invitationId: string,
    decision: 'accept' | 'decline'
  ) => {
    if (!token) return;
    const result = await repo.respondGroupInvitation(
      token,
      invitationId,
      decision
    );
    await refreshCoreData();
    if (decision === 'accept' && result.group) {
      handleSelectGroup(result.group.id);
      setInvitationsOpen(false);
      showToast(
        tr(
          `Sei entrato nel gruppo "${result.group.name}"!`,
          `You joined "${result.group.name}"!`
        )
      );
    } else {
      showToast(tr('Invito rifiutato.', 'Invitation declined.'));
    }
  };

  const handleRemoveMemberFromGroup = async (
    groupId: string,
    targetUserId: string
  ) => {
    if (!token) return;
    await repo.removeGroupMember(token, groupId, targetUserId);
    await refreshCoreData();
    await refreshSnapshot();
    showToast(
      tr(
        'Partecipante rimosso dal gruppo.',
        'Member removed from the group.'
      )
    );
  };

  const handleLeaveGroup = async (groupId: string) => {
    if (!token) return;
    await repo.leaveGroup(token, groupId);
    await refreshCoreData();
    showToast(tr('Hai abbandonato il gruppo.', 'You left the group.'));
  };

  const handleSendChatMessage = async (message: string) => {
    if (!token || !activeGroupId) return;
    await repo.sendChatMessage(token, activeGroupId, message);
    await refreshSnapshot();
  };

  const handleEditChatMessage = async (
    messageId: string,
    newMessage: string
  ) => {
    if (!token || !activeGroupId) return;
    await repo.editChatMessage(token, activeGroupId, messageId, newMessage);
    await refreshSnapshot();
    showToast(tr('Messaggio modificato!', 'Message edited!'));
  };

  const handleDeleteChatMessage = async (messageId: string) => {
    if (!token || !activeGroupId) return;
    await repo.deleteChatMessage(token, activeGroupId, messageId);
    await refreshSnapshot();
    showToast(tr('Messaggio eliminato.', 'Message deleted.'));
  };

  const handleRequestScorePermission = async () => {
    if (!token || !activeGroupId) return;
    await repo.requestScoreEditPermission(token, activeGroupId);
    await refreshSnapshot();
    showToast(
      tr(
        "Richiesta inviata nella chat all'amministratore del gruppo!",
        'Request sent in chat to the group admin!'
      )
    );
  };

  const handleRespondScoreRequest = async (
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ) => {
    if (!token || !activeGroupId) return;
    await repo.respondScoreEditRequest(token, activeGroupId, messageId, decision);
    await refreshSnapshot();
    if (decision === 'approve') {
      showToast(
        tr(
          'Permesso temporaneo (15 min) concesso!',
          'Temporary permission (15 min) granted!'
        )
      );
    } else if (decision === 'reject') {
      showToast(tr('Richiesta rifiutata.', 'Request rejected.'));
    } else {
      showToast(
        tr('Permesso temporaneo revocato.', 'Temporary permission revoked.')
      );
    }
  };

  // ==================== HANDLERS REAZIONI & COMMENTI ====================
  const handleToggleReaction = async (targetUserId: string, emoji: string) => {
    if (!token || !activeGroupId) return;
    const contextGameId = activeView === 'overall' ? 'overall' : activeView;
    await repo.toggleReaction(
      token,
      activeGroupId,
      contextGameId,
      targetUserId,
      emoji
    );
    await refreshSnapshot();
  };

  const handleAddComment = async (targetUserId: string, message: string) => {
    if (!token || !activeGroupId) return;
    const contextGameId = activeView === 'overall' ? 'overall' : activeView;
    await repo.addComment(
      token,
      activeGroupId,
      contextGameId,
      targetUserId,
      message
    );
    await refreshSnapshot();
  };

  // ==================== HANDLERS TOGGLE CLASSIFICA GENERALE ====================
  const handleToggleGame = (gameId: string) => {
    setSelectedGameIds((prev) =>
      prev.includes(gameId)
        ? prev.filter((id) => id !== gameId)
        : [...prev, gameId]
    );
  };

  const handleSelectAllGames = () => {
    setSelectedGameIds(games.map((g) => g.id));
  };

  // ==================== DATI DERIVATI ====================
  const activeGroup = useMemo(
    () =>
      snapshot?.group ?? groups.find((g) => g.id === activeGroupId) ?? null,
    [snapshot, groups, activeGroupId]
  );

  const activeGame = useMemo(
    () =>
      activeView === 'overall'
        ? null
        : games.find((g) => g.id === activeView) ?? null,
    [activeView, games]
  );

  const isGroupAdmin = useMemo(
    () => isGroupAdminUser(activeGroup, currentUser?.id),
    [currentUser, activeGroup]
  );

  const myActiveScoreGrant = useMemo(() => {
    if (!currentUser || !activeGroup || !snapshot?.scoreGrants) return null;
    return (
      snapshot.scoreGrants.find(
        (g) =>
          g.groupId === activeGroup.id &&
          g.userId === currentUser.id &&
          Date.parse(g.expiresAt) > nowMs
      ) ?? null
    );
  }, [currentUser, activeGroup, snapshot?.scoreGrants, nowMs]);

  const canEditActiveGroupScores = Boolean(isGroupAdmin || myActiveScoreGrant);

  const hasPendingScoreRequest = useMemo(() => {
    if (!currentUser || !snapshot?.messages) return false;
    return snapshot.messages.some(
      (m) =>
        m.userId === currentUser.id &&
        m.kind === 'score_request' &&
        m.requestStatus === 'pending'
    );
  }, [currentUser, snapshot?.messages]);

  const leaderboardRows: LeaderboardRow[] = useMemo(() => {
    if (!activeGroup) return [];
    return computeLeaderboard({
      members: activeGroup.members,
      games,
      scores: snapshot?.scores ?? [],
      activeView,
      selectedGameIds,
    });
  }, [activeGroup, games, snapshot?.scores, activeView, selectedGameIds]);

  const contextGameId = activeGame ? activeGame.id : 'overall';
  const interactionRow = useMemo(
    () =>
      interactionTargetUserId
        ? leaderboardRows.find((r) => r.user.id === interactionTargetUserId) ??
          null
        : null,
    [interactionTargetUserId, leaderboardRows]
  );

  // ==================== RENDER ====================
  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-queens-canvas flex items-center justify-center">
        <div className="rounded-2xl border border-queens-border bg-white px-6 py-4 text-sm font-semibold text-queens-muted shadow-card">
          {tr('Caricamento LinkStory...', 'Loading LinkStory...')}
        </div>
      </div>
    );
  }

  if (!currentUser || !token) {
    return <AuthGate onLogin={handleLogin} onRegister={handleRegister} />;
  }

  const isSystemAdmin = currentUser.role === 'admin';
  const sectionLabel = activeGame
    ? activeGame.name
    : tr('Classifica Generale', 'Overall Leaderboard');

  return (
    <div className="min-h-screen bg-queens-canvas text-queens-ink flex flex-col">
      <Header
        currentUser={currentUser}
        activeGroup={activeGroup}
        pendingInvitationsCount={myInvitations.length}
        onOpenInvitationsClick={() => setInvitationsOpen(true)}
        onManageGroupClick={() => setManageMembersOpen(true)}
        onAddGameClick={handleAddGameClick}
        onAddUserClick={handleAddUserClick}
        onLogout={() => void handleLogout()}
      />

      {isSystemAdmin ? (
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-6">
          <div className="rounded-2xl border border-queens-border bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-queens-border pb-5">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-queens-lavenderSoft border border-queens-lavender text-queens-lavenderDeep">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-queens-ink">
                    {tr(
                      'Pannello Amministratore di Sistema',
                      'System Administrator Panel'
                    )}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-queens-muted max-w-2xl">
                    {tr(
                      "Per garantire la privacy totale, l'account Admin non ha visibilità sui gruppi creati dagli utenti né sulle relative classifiche o chat. I punteggi di ciascun gruppo vengono gestiti direttamente dall'Amministratore del gruppo (o dai membri da lui temporaneamente autorizzati in chat).",
                      'To guarantee complete privacy, the system Admin account cannot see user groups, leaderboards, or chats. Group scores are managed directly by each Group Admin (or members temporarily authorized in chat).'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleAddGameClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-queens-sageDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                >
                  <Plus className="h-4 w-4" />
                  <span>{tr('Aggiungi Gioco', 'Add Game')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddUserClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-queens-lavenderDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                >
                  <Plus className="h-4 w-4" />
                  <span>{tr('Aggiungi Utente', 'Add User')}</span>
                </button>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-queens-muted">
                {tr(
                  `Giochi attivi nel sistema (${games.length})`,
                  `Active games in the system (${games.length})`
                )}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                {games.map((g) => (
                  <div
                    key={g.id}
                    className="flex items-center gap-3 rounded-xl border border-queens-border bg-queens-canvas/65 p-3"
                  >
                    <img
                      src={g.iconUrl}
                      alt={g.name}
                      className="h-10 w-10 rounded-lg border border-queens-border bg-white object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-queens-ink">
                        {g.name}
                      </p>
                      <p className="text-xs text-queens-muted">
                        {tr('Scala podio', 'Podium scale')}:{' '}
                        {formatGamePointsScale(g.pointsPerWin)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 rounded-xl border border-queens-sky/50 bg-queens-skySoft/60 px-3.5 py-2.5 text-xs text-queens-skyDeep">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                {tr(
                  "I gruppi degli utenti sono isolati e invisibili all'Admin di sistema.",
                  'User groups are isolated and invisible to the system Admin.'
                )}
              </span>
            </div>
          </div>
        </main>
      ) : (
        <>
          {/* Barra tab mobile/tablet */}
          <div className="lg:hidden sticky top-[64px] z-20 border-b border-queens-border bg-white/95 px-4 py-2 backdrop-blur-sm">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-queens-canvas p-1 border border-queens-border">
              <button
                type="button"
                onClick={() => setMobileTab('leaderboard')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mobileTab === 'leaderboard'
                    ? 'bg-white text-queens-skyDeep shadow-sm'
                    : 'text-queens-muted'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>{tr('Classifica', 'Leaderboard')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('games')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mobileTab === 'games'
                    ? 'bg-white text-queens-sageDeep shadow-sm'
                    : 'text-queens-muted'
                }`}
              >
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>{tr('Giochi', 'Games')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('groups')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                  mobileTab === 'groups'
                    ? 'bg-white text-queens-lavenderDeep shadow-sm'
                    : 'text-queens-muted'
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                <span>{tr('Gruppi & Chat', 'Groups & Chat')}</span>
              </button>
            </div>
          </div>

          {/* Layout Desktop a 3 Colonne */}
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[245px_minmax(0,1fr)_345px] items-start">
              {/* COLONNA SINISTRA: Sidebar Navigazione Giochi */}
              <div
                className={mobileTab === 'games' ? 'block' : 'hidden lg:block'}
              >
                <Sidebar
                  games={games}
                  activeView={activeView}
                  onSelectView={(view) => {
                    setActiveView(view);
                    setMobileTab('leaderboard');
                  }}
                />
              </div>

              {/* COLONNA CENTRALE */}
              <div
                className={
                  mobileTab === 'leaderboard'
                    ? 'block min-w-0'
                    : 'hidden lg:block min-w-0'
                }
              >
                <div className="rounded-2xl border border-queens-border bg-white p-4 sm:p-6 shadow-card space-y-5">
                  {/* Intestazione sezione attiva */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-queens-border pb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {activeGame ? (
                        <img
                          src={activeGame.iconUrl}
                          alt={activeGame.name}
                          className="h-11 w-11 shrink-0 rounded-xl border border-queens-border bg-white object-cover shadow-sm"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-queens-lemonSoft border border-queens-lemon text-queens-lemonDeep shadow-sm">
                          <Trophy className="h-5 w-5" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-lg sm:text-xl font-extrabold text-queens-ink">
                            {sectionLabel}
                          </h2>
                          {activeGame && (
                            <span
                              className="rounded-full px-2.5 py-0.5 text-xs font-bold text-queens-ink border border-black/5"
                              style={{
                                backgroundColor: `${activeGame.accentColor}66`,
                              }}
                            >
                              {formatGamePointsScale(activeGame.pointsPerWin)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-queens-muted">
                          {activeGame
                            ? tr(
                                `1° posto: ${getPointsForPlace(
                                  1,
                                  activeGame.pointsPerWin
                                )} pt · 2° posto: ${getPointsForPlace(
                                  2,
                                  activeGame.pointsPerWin
                                )} pt · 3° posto: ${getPointsForPlace(
                                  3,
                                  activeGame.pointsPerWin
                                )} pt · dal 4°: 0 pt`,
                                `1st place: ${getPointsForPlace(
                                  1,
                                  activeGame.pointsPerWin
                                )} pt · 2nd place: ${getPointsForPlace(
                                  2,
                                  activeGame.pointsPerWin
                                )} pt · 3rd place: ${getPointsForPlace(
                                  3,
                                  activeGame.pointsPerWin
                                )} pt · 4th+: 0 pt`
                              )
                            : tr(
                                'Somma automatica dei punti ottenuti nei giochi selezionati.',
                                'Automatic sum of points earned across selected games.'
                              )}
                        </p>
                      </div>
                    </div>

                    {activeGame && activeGroup && (
                      <div>
                        {isGroupAdmin ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                            <Crown className="h-3.5 w-3.5" />
                            <span>
                              {tr(
                                'Admin gruppo: puoi aggiornare i punteggi',
                                'Group admin: you can update scores'
                              )}
                            </span>
                          </span>
                        ) : myActiveScoreGrant ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sage bg-queens-sageSoft px-3 py-1.5 text-xs font-bold text-queens-sageDeep">
                            <Clock className="h-3.5 w-3.5" />
                            <span>
                              {tr(
                                `Permesso temporaneo attivo fino alle ${new Intl.DateTimeFormat(
                                  locale,
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }
                                ).format(new Date(myActiveScoreGrant.expiresAt))}`,
                                `Temporary permission active until ${new Intl.DateTimeFormat(
                                  locale,
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }
                                ).format(new Date(myActiveScoreGrant.expiresAt))}`
                              )}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={hasPendingScoreRequest}
                            onClick={() => void handleRequestScorePermission()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-3 py-1.5 text-xs font-bold text-queens-lavenderDeep transition hover:bg-queens-lavender/45 disabled:opacity-60"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>
                              {hasPendingScoreRequest
                                ? tr(
                                    'Richiesta punteggi in attesa in chat',
                                    'Score request pending in chat'
                                  )
                                : tr(
                                    'Chiedi permesso punteggi in chat',
                                    'Request score permission in chat'
                                  )}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!activeGroup ? (
                    <div className="rounded-2xl border border-dashed border-queens-sky bg-queens-skySoft/45 px-6 py-12 text-center">
                      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-queens-sky/60 text-queens-skyDeep shadow-sm">
                        <Users className="h-6 w-6" />
                      </div>
                      <h3 className="text-base font-bold text-queens-ink">
                        {tr(
                          'Crea il tuo primo gruppo per iniziare!',
                          'Create your first group to get started!'
                        )}
                      </h3>
                      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-queens-muted">
                        {tr(
                          "Le classifiche, i podi e la chat sono privati e isolati per gruppo. Crea un gruppo ora: diventerai l'amministratore del gruppo e potrai invitare o rimuovere amici in qualsiasi momento.",
                          'Leaderboards, podiums, and chats are private and isolated per group. Create a group now to become Group Admin and invite your friends anytime.'
                        )}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setCreateGroupOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#234994]"
                        >
                          <Plus className="h-4 w-4" />
                          <span>{tr('Aggiungi Gruppo', 'Add Group')}</span>
                        </button>
                        {myInvitations.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setInvitationsOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sage bg-queens-sageSoft px-4 py-2 text-xs font-bold text-queens-sageDeep shadow-sm transition hover:bg-queens-sage/45"
                          >
                            <Mail className="h-4 w-4" />
                            <span>
                              {tr(
                                `Apri inviti ricevuti (${myInvitations.length})`,
                                `Open received invites (${myInvitations.length})`
                              )}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <LeaderCongratsBanner
                        rows={leaderboardRows}
                        sectionLabel={sectionLabel}
                      />

                      <Podium
                        rows={leaderboardRows}
                        accentColor={activeGame?.accentColor}
                      />

                      {activeView === 'overall' && (
                        <GameToggleBar
                          games={games}
                          selectedGameIds={selectedGameIds}
                          onToggleGame={handleToggleGame}
                          onSelectAll={handleSelectAllGames}
                        />
                      )}

                      <LeaderboardList
                        rows={leaderboardRows}
                        activeGame={activeGame}
                        currentUser={currentUser}
                        groupAdminIds={activeGroup.adminIds}
                        canEditScores={canEditActiveGroupScores}
                        reactions={snapshot?.reactions ?? []}
                        comments={snapshot?.comments ?? []}
                        onAwardPlacement={handleAwardPlacement}
                        onAwardBatchPlacements={handleAwardBatchPlacements}
                        onManualScore={handleManualScore}
                        onToggleReaction={handleToggleReaction}
                        onOpenInteractions={(row) =>
                          setInteractionTargetUserId(row.user.id)
                        }
                      />
                    </>
                  )}
                </div>
              </div>

              {/* COLONNA DESTRA: Pannello Gruppi & Chat Testuale */}
              <div
                className={mobileTab === 'groups' ? 'block' : 'hidden lg:block'}
              >
                <RightPanel
                  currentUser={currentUser}
                  groups={groups}
                  activeGroup={activeGroup}
                  messages={snapshot?.messages ?? []}
                  scoreGrants={snapshot?.scoreGrants ?? []}
                  nowMs={nowMs}
                  onSelectGroup={(id) => {
                    handleSelectGroup(id);
                    setMobileTab('leaderboard');
                  }}
                  onOpenCreateGroup={() => setCreateGroupOpen(true)}
                  onOpenManageMembers={() => setManageMembersOpen(true)}
                  onLeaveGroup={handleLeaveGroup}
                  onSendMessage={handleSendChatMessage}
                  onEditMessage={handleEditChatMessage}
                  onDeleteMessage={handleDeleteChatMessage}
                  onRequestScorePermission={handleRequestScorePermission}
                  onRespondScoreRequest={handleRespondScoreRequest}
                />
              </div>
            </div>
          </main>
        </>
      )}

      {/* Modali */}
      <AddGameModal
        open={addGameOpen}
        onClose={() => setAddGameOpen(false)}
        onCreateGame={handleCreateGame}
      />

      <AddUserModal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        onCreateUser={handleAdminCreateUser}
      />

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        currentUser={currentUser}
        onLookupUsername={(u) => repo.lookupUserByUsername(token, u)}
        onSearchUsers={(q) => repo.searchUsers(token, q)}
        onCreateGroup={handleCreateGroup}
      />

      <ManageGroupMembersModal
        open={manageMembersOpen}
        onClose={() => setManageMembersOpen(false)}
        group={activeGroup}
        pendingInvitations={snapshot?.pendingGroupInvitations ?? []}
        currentUser={currentUser}
        onLookupUsername={(u) => repo.lookupUserByUsername(token, u)}
        onSearchUsers={(q) => repo.searchUsers(token, q)}
        onRenameGroup={handleRenameGroup}
        onPromoteAdmin={handlePromoteGroupAdmin}
        onInviteMembers={handleInviteMembersToGroup}
        onCancelInvitation={handleCancelGroupInvitation}
        onRemoveMember={handleRemoveMemberFromGroup}
      />

      <InvitationsInboxModal
        open={invitationsOpen}
        onClose={() => setInvitationsOpen(false)}
        invitations={myInvitations}
        onRespondInvitation={handleRespondGroupInvitation}
      />

      <ScoreInteractionsModal
        open={Boolean(interactionRow)}
        onClose={() => setInteractionTargetUserId(null)}
        row={interactionRow}
        sectionLabel={sectionLabel}
        currentUser={currentUser}
        reactions={(snapshot?.reactions ?? []).filter(
          (r) =>
            r.gameId === contextGameId &&
            r.targetUserId === interactionTargetUserId
        )}
        comments={(snapshot?.comments ?? []).filter(
          (c) =>
            c.gameId === contextGameId &&
            c.targetUserId === interactionTargetUserId
        )}
        onToggleReaction={handleToggleReaction}
        onAddComment={handleAddComment}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-xl border border-queens-sage bg-queens-sageSoft px-4 py-2.5 text-xs font-bold text-queens-sageDeep shadow-soft"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <PreferencesProvider>
      <AppInner />
    </PreferencesProvider>
  );
}

export default App;
