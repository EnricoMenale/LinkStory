import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Archive,
  Calendar,
  Check,
  Clock,
  Crown,
  Flag,
  Gamepad2,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Mail,
  MessageSquareText,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ConfirmModal } from './components/ConfirmModal';
import { EditProfileModal } from './components/EditProfileModal';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { LeaderCongratsBanner } from './components/LeaderCongratsBanner';
import { Podium } from './components/Podium';
import { GameToggleBar } from './components/GameToggleBar';
import { LeaderboardList } from './components/LeaderboardList';
import { HeadToHeadView } from './components/HeadToHeadView';
import { PlayerMedalsModal } from './components/PlayerMedalsModal';
import { ScoreInteractionsModal } from './components/ScoreInteractionsModal';
import { SeasonRaceChart } from './components/SeasonRaceChart';
import { SeasonWrappedModal } from './components/SeasonWrappedModal';
import { SharePodiumModal } from './components/SharePodiumModal';
import { SpeedStatsCard } from './components/SpeedStatsCard';
import { RightPanel } from './components/RightPanel';
import {
  AddGameModal,
  AddUserModal,
  CreateGroupModal,
  InvitationsInboxModal,
  ManageGroupMembersModal,
  SeasonDeadlineModal,
} from './components/AdminModals';
import { getDisplayName, isGroupAdminUser } from './lib/constants';
import {
  buildSeasonRaceSeries,
  computeDailyPodiumSnapshot,
  computeIntermediateAchievements,
  computePlayerPersonalRecords,
  computePlayerRadarProfile,
  computeSeasonWrapped,
} from './lib/analytics';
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
  DailyTimeEntryInput,
  Game,
  Group,
  GroupInvitation,
  GroupSnapshot,
  LeaderboardRow,
  LoginInput,
  PodiumPlace,
  RegisterInput,
  Season,
  UpdateProfileInput,
  User,
  PasswordResetRequest,
} from './types/models';

const SESSION_TOKEN_KEY = 'linkstory_session_token';
const ACTIVE_GROUP_KEY = 'linkstory_active_group_id';
const MOBILE_TAB_KEY = 'linkstory_mobile_tab';

type MobileTab = 'leaderboard' | 'games' | 'groups';
const MOBILE_TAB_ORDER: MobileTab[] = ['leaderboard', 'games', 'groups'];

function readInitialMobileTab(): MobileTab {
  try {
    const saved = window.localStorage.getItem(MOBILE_TAB_KEY);
    if (saved === 'leaderboard' || saved === 'games' || saved === 'groups') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'leaderboard';
}

function AppInner() {
  const { lang, tr } = usePreferences();
  const locale = lang === 'en' ? 'en-US' : 'it-IT';
  const repo = useMemo(() => getRepository(), []);

  const [token, setToken] = useState<string | null>(() =>
    window.localStorage.getItem(SESSION_TOKEN_KEY)
  );
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [bootstrapping, setBootstrapping] = useState<boolean>(Boolean(token));

  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const prevActiveSeasonRef = useRef<number | null>(null);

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

  const [mobileTab, setMobileTab] = useState<MobileTab>(readInitialMobileTab);
  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);
  const programmaticScrollRef = useRef<boolean>(false);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Modali
  const [addGameOpen, setAddGameOpen] = useState(false);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [endSeasonConfirmOpen, setEndSeasonConfirmOpen] = useState(false);
  const [endingSeason, setEndingSeason] = useState(false);
  const [seasonDeadlineOpen, setSeasonDeadlineOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [manageMembersOpen, setManageMembersOpen] = useState(false);
  const [invitationsOpen, setInvitationsOpen] = useState(false);
  const [interactionTargetUserId, setInteractionTargetUserId] = useState<
    string | null
  >(null);
  const [medalsTargetUserId, setMedalsTargetUserId] = useState<string | null>(
    null
  );
  const [centerMode, setCenterMode] = useState<'standings' | 'race' | 'h2h'>(
    'standings'
  );
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [autoWrappedPayload, setAutoWrappedPayload] = useState<{
    groupName: string;
    wrapped: ReturnType<typeof computeSeasonWrapped>;
  } | null>(null);
  const [sharePodiumOpen, setSharePodiumOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  // Stato Admin di sistema: gestione utenti e richieste reset password
  const [adminUsers, setAdminUsers] = useState<User[]>([]);
  const [passwordResetRequests, setPasswordResetRequests] = useState<
    PasswordResetRequest[]
  >([]);
  const [adminUserSearch, setAdminUserSearch] = useState('');
  const [directResetUserId, setDirectResetUserId] = useState<string | null>(
    null
  );
  const [directResetPw, setDirectResetPw] = useState('');
  const [adminResetBusyId, setAdminResetBusyId] = useState<string | null>(null);

  // Toast feedback discreto
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const currentSeasonNumber = useMemo(() => {
    const active = seasons.find((s) => s.status === 'active');
    if (active) return active.number;
    if (seasons.length > 0) {
      return seasons.reduce((m, s) => Math.max(m, s.number), 1);
    }
    return snapshot?.currentSeasonNumber ?? 1;
  }, [seasons, snapshot?.currentSeasonNumber]);

  const currentSeasonObj = useMemo(
    () => seasons.find((s) => s.number === currentSeasonNumber) ?? null,
    [seasons, currentSeasonNumber]
  );

  const displayedSeasonObj = useMemo(
    () => seasons.find((s) => s.number === selectedSeason) ?? currentSeasonObj,
    [seasons, selectedSeason, currentSeasonObj]
  );

  const isPastSeason =
    selectedSeason !== currentSeasonNumber ||
    displayedSeasonObj?.status === 'completed';

  const seasonDeadlineBanner = useMemo(() => {
    const target = displayedSeasonObj;
    if (!target?.scheduledEndDate) return null;
    const parts = target.scheduledEndDate.split('-');
    if (parts.length !== 3) return null;
    const [yyyy, mm, dd] = parts;
    const formattedDate =
      lang === 'en' ? `${mm}/${dd}/${yyyy}` : `${dd}/${mm}/${yyyy}`;
    const label = tr(
      `Termine Stagione ${target.number}: ${formattedDate}`,
      `Season ${target.number} Ends: ${formattedDate}`
    );
    return (
      <div
        role="status"
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-queens-coral/40 bg-queens-coralSoft/70 px-3 py-1.5 text-xs font-semibold text-queens-coralDeep"
      >
        <Calendar className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </div>
    );
  }, [displayedSeasonObj, lang, tr]);

  const selectMobileTab = useCallback(
    (nextTab: MobileTab, smooth = true) => {
      setMobileTab(nextTab);
      try {
        window.localStorage.setItem(MOBILE_TAB_KEY, nextTab);
      } catch {
        // ignore storage errors
      }
      const el = mobileCarouselRef.current;
      if (el && el.clientWidth > 0 && window.innerWidth < 1024) {
        const idx = MOBILE_TAB_ORDER.indexOf(nextTab);
        const targetLeft = idx * el.clientWidth;
        programmaticScrollRef.current = true;
        if (typeof el.scrollTo === 'function') {
          el.scrollTo({
            left: targetLeft,
            behavior: smooth ? 'smooth' : 'auto',
          });
        } else {
          el.scrollLeft = targetLeft;
        }
        window.setTimeout(() => {
          programmaticScrollRef.current = false;
        }, 350);
      }
    },
    []
  );

  // Al caricamento della vista mobile dopo il bootstrap, posiziona subito lo scroll sulla tab salvata (es. Gruppi & Chat)
  useLayoutEffect(() => {
    if (!currentUser || currentUser.role === 'admin') return;
    const el = mobileCarouselRef.current;
    if (!el || el.clientWidth <= 0 || window.innerWidth >= 1024) return;
    const idx = MOBILE_TAB_ORDER.indexOf(mobileTab);
    if (idx >= 0) {
      el.scrollLeft = idx * el.clientWidth;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const handleMobileCarouselScroll = () => {
    if (programmaticScrollRef.current) return;
    const el = mobileCarouselRef.current;
    if (!el || el.clientWidth <= 0 || window.innerWidth >= 1024) return;
    const idx = Math.min(
      MOBILE_TAB_ORDER.length - 1,
      Math.max(0, Math.round(el.scrollLeft / el.clientWidth))
    );
    const detected = MOBILE_TAB_ORDER[idx];
    if (detected && detected !== mobileTab) {
      setMobileTab(detected);
      try {
        window.localStorage.setItem(MOBILE_TAB_KEY, detected);
      } catch {
        // ignore storage errors
      }
    }
  };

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
      const [loadedSeasons, loadedGames, loadedGroups, loadedInvitations] =
        await Promise.all([
          repo.listSeasons(token),
          repo.listGames(token),
          repo.listGroups(token),
          repo.listMyInvitations(token),
        ]);

      setSeasons(loadedSeasons);
      const activeSeasonObj = loadedSeasons.find((s) => s.status === 'active');
      const latestActiveNum =
        activeSeasonObj?.number ??
        loadedSeasons.reduce((m, s) => Math.max(m, s.number), 1);

      if (prevActiveSeasonRef.current === null) {
        prevActiveSeasonRef.current = latestActiveNum;
        setSelectedSeason(latestActiveNum);
      } else if (latestActiveNum !== prevActiveSeasonRef.current) {
        const oldActive = prevActiveSeasonRef.current;
        prevActiveSeasonRef.current = latestActiveNum;
        setSelectedSeason((prevSelected) =>
          prevSelected === oldActive ? latestActiveNum : prevSelected
        );
      }

      setGames(loadedGames);
      setMyInvitations(loadedInvitations);

      if (currentUser.role === 'admin') {
        const [allUsers, resetReqs] = await Promise.all([
          repo.adminListUsers(token),
          repo.adminListPasswordResetRequests(token),
        ]);
        setAdminUsers(allUsers);
        setPasswordResetRequests(resetReqs);
      }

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
      const nextSnap = await repo.getGroupSnapshot(
        token,
        activeGroupId,
        selectedSeason
      );
      setSnapshot(nextSnap);
      setNowMs(Date.now());
    } catch {
      setSnapshot(null);
    }
  }, [repo, token, currentUser, activeGroupId, selectedSeason]);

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
    prevActiveSeasonRef.current = null;
    setSelectedGameIds([]);
    setToken(session.token);
    setCurrentUser(session.user);
  };

  const handleRegister = async (input: RegisterInput) => {
    const session = await repo.register(input);
    window.localStorage.setItem(SESSION_TOKEN_KEY, session.token);
    knownGameIdsRef.current = null;
    prevActiveSeasonRef.current = null;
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
    prevActiveSeasonRef.current = null;
    setToken(null);
    setCurrentUser(null);
    setSeasons([]);
    setGroups([]);
    setMyInvitations([]);
    setSnapshot(null);
    setSelectedGameIds([]);
    setActiveView('overall');
    setWrappedOpen(false);
    setAutoWrappedPayload(null);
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

  const handleEndSeasonClick = () => {
    if (currentUser?.role === 'admin') {
      setEndSeasonConfirmOpen(true);
    }
  };

  const handleConfirmEndSeason = async () => {
    if (!token || currentUser?.role !== 'admin') return;
    setEndingSeason(true);
    try {
      const nextSeason = await repo.endCurrentSeason(token);
      await refreshCoreData();
      setSelectedSeason(nextSeason.number);
      setEndSeasonConfirmOpen(false);
      showToast(
        tr(
          `Stagione ${nextSeason.number - 1} conclusa! È iniziata la Stagione ${nextSeason.number}.`,
          `Season ${nextSeason.number - 1} ended! Season ${nextSeason.number} has begun.`
        )
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tr(
              'Impossibile terminare la stagione. Riprova.',
              'Unable to end the season. Please try again.'
            )
      );
    } finally {
      setEndingSeason(false);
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
    if (!token || !activeGroupId || activeView === 'overall' || isPastSeason) {
      return;
    }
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
    if (!token || !activeGroupId || activeView === 'overall' || isPastSeason) {
      return;
    }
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

  const handleAwardBatchTimes = async (entries: DailyTimeEntryInput[]) => {
    if (!token || !activeGroupId || activeView === 'overall' || isPastSeason) {
      return;
    }
    await repo.awardBatchTimes(token, activeGroupId, activeView, entries);
    await refreshSnapshot();
    showToast(
      tr(
        'Tempi registrati e punteggi calcolati automaticamente!',
        'Times saved and scores calculated automatically!'
      )
    );
  };

  const handleManualScore = async (targetUserId: string, points: number) => {
    if (!token || !activeGroupId || activeView === 'overall' || isPastSeason) {
      return;
    }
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

  const handleSendChatMessage = async (message: string, asNotice = false) => {
    if (!token || !activeGroupId) return;
    await repo.sendChatMessage(token, activeGroupId, message, asNotice);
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
    if (!token || !activeGroupId || isPastSeason) return;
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

  const handleSaveSeasonDeadline = async (scheduledEndDate: string | null) => {
    if (!token) return;
    const updated = await repo.setSeasonDeadline(token, scheduledEndDate);
    setSeasons((prev) => {
      const idx = prev.findIndex((s) => s.number === updated.number);
      if (idx === -1) return [...prev, updated];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
    showToast(
      updated.scheduledEndDate
        ? tr(
            `Data fine Stagione ${updated.number} salvata!`,
            `Season ${updated.number} end date saved!`
          )
        : tr(
            `Data fine Stagione ${updated.number} rimossa.`,
            `Season ${updated.number} end date removed.`
          )
    );
  };

  const handleSaveProfile = async (input: UpdateProfileInput) => {
    if (!token) return;
    const updatedUser = await repo.updateProfile(token, input);
    setCurrentUser(updatedUser);
    await refreshCoreData();
    await refreshSnapshot();
    showToast(
      tr('Profilo aggiornato con successo!', 'Profile updated successfully!')
    );
  };

  const handleChangeOwnPassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    if (!token) return;
    await repo.changeOwnPassword(token, currentPassword, newPassword);
    showToast(
      tr('Password aggiornata con successo!', 'Password updated successfully!')
    );
  };

  const handleResolveResetRequest = async (
    requestId: string,
    decision: 'approve' | 'reject'
  ) => {
    if (!token) return;
    setAdminResetBusyId(requestId);
    try {
      await repo.adminResolvePasswordResetRequest(token, requestId, decision);
      await refreshCoreData();
      showToast(
        decision === 'approve'
          ? tr(
              'Nuova password approvata! L’utente può accedere subito.',
              'New password approved! The user can log in immediately.'
            )
          : tr('Richiesta di reset rifiutata.', 'Reset request rejected.')
      );
    } finally {
      setAdminResetBusyId(null);
    }
  };

  const handleAdminDirectPasswordReset = async (targetUserId: string) => {
    if (!token) return;
    if (directResetPw.length < 6) {
      showToast(
        tr(
          'La nuova password deve avere almeno 6 caratteri.',
          'New password must be at least 6 characters.'
        )
      );
      return;
    }
    setAdminResetBusyId(targetUserId);
    try {
      await repo.adminResetUserPassword(token, targetUserId, directResetPw);
      setDirectResetUserId(null);
      setDirectResetPw('');
      await refreshCoreData();
      showToast(
        tr(
          'Password reimpostata con successo!',
          'Password reset successfully!'
        )
      );
    } finally {
      setAdminResetBusyId(null);
    }
  };

  // ==================== HANDLERS REAZIONI & COMMENTI ====================
  const handleToggleReaction = async (targetUserId: string, emoji: string) => {
    if (!token || !activeGroupId || isPastSeason) return;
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
    if (!token || !activeGroupId || isPastSeason) return;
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

  // Podio in carica: 1° (Oro), 2° (Argento), 3° (Bronzo) Classifica Generale della stagione precedente
  const reigningSeasonNumber = currentSeasonNumber > 1 ? currentSeasonNumber - 1 : 0;
  const reigningPodiumByUserId = useMemo(() => {
    const map = new Map<string, 1 | 2 | 3>();
    if (reigningSeasonNumber < 1 || !snapshot?.playerMedals) return map;
    for (const [uid, medals] of Object.entries(snapshot.playerMedals)) {
      const overallMedal = medals.find(
        (m) =>
          m.kind === 'overall' &&
          (m.place === 1 || m.place === 2 || m.place === 3) &&
          m.seasonNumber === reigningSeasonNumber
      );
      if (overallMedal) {
        map.set(uid, overallMedal.place);
      }
    }
    return map;
  }, [reigningSeasonNumber, snapshot?.playerMedals]);

  const myActiveScoreGrant = useMemo(() => {
    if (!currentUser || !activeGroup || !snapshot?.scoreGrants || isPastSeason) {
      return null;
    }
    return (
      snapshot.scoreGrants.find(
        (g) =>
          g.groupId === activeGroup.id &&
          g.userId === currentUser.id &&
          Date.parse(g.expiresAt) > nowMs
      ) ?? null
    );
  }, [currentUser, activeGroup, snapshot?.scoreGrants, nowMs, isPastSeason]);

  // Niente è modificabile quando è selezionata una stagione passata, nemmeno dagli amministratori!
  const canEditActiveGroupScores = Boolean(
    !isPastSeason && (isGroupAdmin || myActiveScoreGrant)
  );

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
      bonusScores: snapshot?.bonusScores ?? [],
      daysFirstByUserId: snapshot?.daysFirstByScope?.[activeView] ?? {},
      dailySnapshots: snapshot?.dailySnapshots ?? [],
      dailyBonusDates: snapshot?.dailyBonusDates ?? [],
      activeView,
      selectedGameIds,
    });
  }, [
    activeGroup,
    games,
    snapshot?.scores,
    snapshot?.bonusScores,
    snapshot?.daysFirstByScope,
    snapshot?.dailySnapshots,
    snapshot?.dailyBonusDates,
    activeView,
    selectedGameIds,
  ]);

  const contextGameId = activeGame ? activeGame.id : 'overall';
  const interactionRow = useMemo(
    () =>
      interactionTargetUserId
        ? leaderboardRows.find((r) => r.user.id === interactionTargetUserId) ??
          null
        : null,
    [interactionTargetUserId, leaderboardRows]
  );

  const medalsRow = useMemo(
    () =>
      medalsTargetUserId
        ? leaderboardRows.find((r) => r.user.id === medalsTargetUserId) ?? null
        : null,
    [medalsTargetUserId, leaderboardRows]
  );

  const overallRowsForWrapped = useMemo(() => {
    if (!activeGroup) return [];
    return computeLeaderboard({
      members: activeGroup.members,
      games,
      scores: snapshot?.scores ?? [],
      bonusScores: snapshot?.bonusScores ?? [],
      daysFirstByUserId: snapshot?.daysFirstByScope?.overall ?? {},
      dailySnapshots: snapshot?.dailySnapshots ?? [],
      dailyBonusDates: snapshot?.dailyBonusDates ?? [],
      activeView: 'overall',
    });
  }, [
    activeGroup,
    games,
    snapshot?.scores,
    snapshot?.bonusScores,
    snapshot?.daysFirstByScope,
    snapshot?.dailySnapshots,
    snapshot?.dailyBonusDates,
  ]);

  const timelineParams = useMemo(
    () => ({
      members: activeGroup?.members ?? [],
      games,
      scores: snapshot?.scores ?? [],
      bonusScores: snapshot?.bonusScores ?? [],
      dailySnapshots: snapshot?.dailySnapshots ?? [],
      dailyBonusDates: snapshot?.dailyBonusDates ?? [],
      timeEntries: snapshot?.timeEntries ?? [],
      messages: snapshot?.messages ?? [],
      season: displayedSeasonObj,
      activeView,
      selectedGameIds,
    }),
    [
      activeGroup?.members,
      games,
      snapshot?.scores,
      snapshot?.bonusScores,
      snapshot?.dailySnapshots,
      snapshot?.dailyBonusDates,
      snapshot?.timeEntries,
      snapshot?.messages,
      displayedSeasonObj,
      activeView,
      selectedGameIds,
    ]
  );

  const raceData = useMemo(
    () => buildSeasonRaceSeries(timelineParams),
    [timelineParams]
  );

  const dailyPodium = useMemo(
    () => computeDailyPodiumSnapshot(timelineParams),
    [timelineParams]
  );

  const achievementsByUser = useMemo(
    () => computeIntermediateAchievements(timelineParams),
    [timelineParams]
  );

  const medalsRadarProfile = useMemo(() => {
    if (!medalsRow || !activeGroup) return null;
    return computePlayerRadarProfile(
      medalsRow.user,
      activeGroup.members,
      games,
      snapshot?.scores ?? [],
      snapshot?.bonusScores ?? []
    );
  }, [
    medalsRow,
    activeGroup,
    games,
    snapshot?.scores,
    snapshot?.bonusScores,
  ]);

  const medalsPersonalRecords = useMemo(() => {
    if (!medalsRow) return [];
    return computePlayerPersonalRecords(medalsRow.user, timelineParams);
  }, [medalsRow, timelineParams]);

  const wrappedSummary = useMemo(
    () =>
      computeSeasonWrapped({
        ...timelineParams,
        leaderboardRows: overallRowsForWrapped,
        daysFirstOverall: snapshot?.daysFirstByScope?.overall ?? {},
        currentUserId: currentUser?.id,
      }),
    [
      timelineParams,
      overallRowsForWrapped,
      snapshot?.daysFirstByScope,
      currentUser?.id,
    ]
  );

  // Mostra automaticamente il Wrapped della stagione appena conclusa SOLO al primo accesso dell'utente
  useEffect(() => {
    if (
      !token ||
      !currentUser ||
      currentUser.role === 'admin' ||
      !activeGroupId ||
      games.length === 0 ||
      currentSeasonNumber <= 1
    ) {
      return;
    }

    const prevSeasonNum = currentSeasonNumber - 1;
    const prevSeasonObj = seasons.find((s) => s.number === prevSeasonNum);
    if (!prevSeasonObj || prevSeasonObj.status !== 'completed') return;

    const seenKey = `linkstory_wrapped_seen_${currentUser.id}_s${prevSeasonNum}`;
    try {
      if (window.localStorage.getItem(seenKey) === '1') return;
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    repo
      .getGroupSnapshot(token, activeGroupId, prevSeasonNum)
      .then((prevSnap) => {
        if (cancelled) return;
        try {
          window.localStorage.setItem(seenKey, '1');
        } catch {
          // ignore storage errors
        }
        const prevOverallRows = computeLeaderboard({
          members: prevSnap.group.members,
          games,
          scores: prevSnap.scores,
          bonusScores: prevSnap.bonusScores ?? [],
          daysFirstByUserId: prevSnap.daysFirstByScope?.overall ?? {},
          activeView: 'overall',
        });
        const prevWrapped = computeSeasonWrapped({
          members: prevSnap.group.members,
          games,
          scores: prevSnap.scores,
          bonusScores: prevSnap.bonusScores ?? [],
          dailySnapshots: prevSnap.dailySnapshots ?? [],
          dailyBonusDates: prevSnap.dailyBonusDates ?? [],
          messages: prevSnap.messages ?? [],
          season: prevSeasonObj,
          activeView: 'overall',
          leaderboardRows: prevOverallRows,
          daysFirstOverall: prevSnap.daysFirstByScope?.overall ?? {},
          currentUserId: currentUser.id,
        });
        if (prevWrapped.totalPointsAwarded > 0) {
          setAutoWrappedPayload({
            groupName: prevSnap.group.name,
            wrapped: prevWrapped,
          });
        }
      })
      .catch(() => {
        // ignore transient fetch errors
      });

    return () => {
      cancelled = true;
    };
  }, [token, currentUser, activeGroupId, games, seasons, currentSeasonNumber, repo]);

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
    return (
      <AuthGate
        onLogin={handleLogin}
        onRegister={handleRegister}
        onRequestPasswordReset={(u, pw) => repo.requestPasswordReset(u, pw)}
      />
    );
  }

  const isSystemAdmin = currentUser.role === 'admin';
  const sectionLabel = activeGame
    ? activeGame.name
    : tr('Classifica Generale', 'Overall Leaderboard');

  return (
    <div className="min-h-screen bg-queens-canvas text-queens-ink flex flex-col">
      {/* Blocco sticky unico in alto (Header + barra sezioni mobile): zero sovrapposizioni su smartphone! */}
      <div className="sticky top-0 z-30">
        <Header
          currentUser={currentUser}
          activeGroup={activeGroup}
          seasons={seasons}
          selectedSeason={selectedSeason}
          currentSeasonNumber={currentSeasonNumber}
          currentUserReigningPlace={reigningPodiumByUserId.get(currentUser.id)}
          pendingInvitationsCount={myInvitations.length}
          onSelectSeason={setSelectedSeason}
          onEndSeasonClick={handleEndSeasonClick}
          onOpenInvitationsClick={() => setInvitationsOpen(true)}
          onManageGroupClick={() => setManageMembersOpen(true)}
          onAddGameClick={handleAddGameClick}
          onAddUserClick={handleAddUserClick}
          onOpenEditProfileClick={() => setEditProfileOpen(true)}
          onLogout={() => void handleLogout()}
        />

        {!isSystemAdmin && (
          <div className="lg:hidden border-b border-queens-border bg-white/95 px-3 py-2 backdrop-blur-sm">
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-queens-canvas p-1 border border-queens-border">
              <button
                type="button"
                onClick={() => selectMobileTab('leaderboard')}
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
                onClick={() => selectMobileTab('games')}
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
                onClick={() => selectMobileTab('groups')}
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
        )}
      </div>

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
                      "Per garantire la privacy totale, l'account Admin non ha visibilità sui gruppi creati dagli utenti né sulle relative classifiche o chat. Da qui puoi gestire i giochi globali, gli account utente e il passaggio da una stagione alla successiva.",
                      'To guarantee complete privacy, the system Admin account cannot see user groups, leaderboards, or chats. From here you manage global games, user accounts, and season transitions.'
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
                <button
                  type="button"
                  onClick={handleEndSeasonClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-queens-coralDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                >
                  <Flag className="h-4 w-4" />
                  <span>
                    {tr(
                      `Termina Stagione ${currentSeasonNumber}`,
                      `End Season ${currentSeasonNumber}`
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeasonDeadlineOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-queens-coral/40 bg-queens-coralSoft/70 px-4 py-2 text-xs font-semibold text-queens-coralDeep transition hover:bg-queens-coralSoft"
                >
                  <Calendar className="h-4 w-4 shrink-0" />
                  <span>
                    {tr('Data Fine Stagione', 'Season End Date')}
                  </span>
                </button>
              </div>
              {seasonDeadlineBanner && (
                <div className="w-full flex justify-end">
                  {seasonDeadlineBanner}
                </div>
              )}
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

          {/* SEZIONE ADMIN: RICHIESTE RESET PASSWORD & GESTIONE PASSWORD UTENTI */}
          <div className="rounded-2xl border border-queens-border bg-white p-6 shadow-card space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-queens-border pb-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-queens-skyDeep" />
                <div>
                  <h3 className="text-base font-extrabold text-queens-ink">
                    {tr(
                      'Recupero & Gestione Password Utenti',
                      'User Password Recovery & Management'
                    )}
                  </h3>
                  <p className="text-xs text-queens-muted">
                    {tr(
                      'Approva le richieste inviate da "Password dimenticata?" oppure assegna direttamente una nuova password a un utente.',
                      'Approve requests sent from "Forgot password?" or directly set a new password for any user.'
                    )}
                  </p>
                </div>
              </div>
              {passwordResetRequests.length > 0 && (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 border border-amber-300">
                  {passwordResetRequests.length}{' '}
                  {tr('richieste in attesa', 'pending requests')}
                </span>
              )}
            </div>

            {/* Richieste pendenti inviate dalla pagina di Login */}
            {passwordResetRequests.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  {tr(
                    'Richieste di cambio password in attesa',
                    'Pending password reset requests'
                  )}
                </h4>
                {passwordResetRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 dark:border-amber-500/45 dark:bg-amber-950/50"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-queens-ink">
                        {req.userFullName}{' '}
                        <span className="text-queens-skyDeep">
                          (@{req.username})
                        </span>
                      </p>
                      <p className="text-[11px] text-queens-muted">
                        {tr(
                          'Ha impostato una nuova password cifrata in attesa di approvazione',
                          'Submitted a new encrypted password awaiting approval'
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={adminResetBusyId === req.id}
                        onClick={() =>
                          void handleResolveResetRequest(req.id, 'approve')
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-queens-sageDeep px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>
                          {tr('Approva cambio password', 'Approve reset')}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={adminResetBusyId === req.id}
                        onClick={() =>
                          void handleResolveResetRequest(req.id, 'reject')
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-queens-coral/50 bg-white px-3 py-1.5 text-xs font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{tr('Rifiuta', 'Reject')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Elenco utenti registrati per reset diretto da parte dell'Admin */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-queens-muted">
                  {tr(
                    `Account Utenti Registrati (${adminUsers.length})`,
                    `Registered User Accounts (${adminUsers.length})`
                  )}
                </h4>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-queens-muted" />
                  <input
                    type="text"
                    value={adminUserSearch}
                    onChange={(e) => setAdminUserSearch(e.target.value)}
                    placeholder={tr(
                      'Cerca per nome o @username...',
                      'Search by name or @username...'
                    )}
                    className="w-full rounded-xl border border-queens-border bg-queens-canvas pl-8 pr-3 py-1.5 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
                  />
                </div>
              </div>

              {adminUsers.length === 0 ? (
                <p className="text-xs text-queens-muted">
                  {tr(
                    'Nessun utente registrato al momento.',
                    'No registered users yet.'
                  )}
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto ls-scroll pr-1">
                  {adminUsers
                    .filter((u) => {
                      const q = adminUserSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        u.username.toLowerCase().includes(q) ||
                        getDisplayName(u).toLowerCase().includes(q)
                      );
                    })
                    .map((u) => {
                      const isEditingPw = directResetUserId === u.id;
                      return (
                        <div
                          key={u.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-queens-border bg-queens-canvas/60 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-queens-ink">
                              {getDisplayName(u)}{' '}
                              <span className="font-semibold text-queens-muted">
                                (@{u.username})
                              </span>
                            </p>
                          </div>

                          {!isEditingPw ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDirectResetUserId(u.id);
                                setDirectResetPw('');
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-white px-2.5 py-1 text-xs font-semibold text-queens-ink transition hover:border-queens-sky hover:text-queens-skyDeep"
                            >
                              <KeyRound className="h-3 w-3" />
                              <span>
                                {tr('Reimposta password', 'Reset password')}
                              </span>
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="password"
                                value={directResetPw}
                                onChange={(e) =>
                                  setDirectResetPw(e.target.value)
                                }
                                placeholder={tr(
                                  'Nuova password (min. 6)',
                                  'New password (min. 6)'
                                )}
                                aria-label={tr(
                                  `Nuova password per ${u.username}`,
                                  `New password for ${u.username}`
                                )}
                                className="w-44 rounded-lg border border-queens-border bg-white px-2.5 py-1 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
                              />
                              <button
                                type="button"
                                disabled={adminResetBusyId === u.id}
                                onClick={() =>
                                  void handleAdminDirectPasswordReset(u.id)
                                }
                                className="rounded-lg bg-queens-sageDeep px-2.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                              >
                                {tr('Salva', 'Save')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDirectResetUserId(null);
                                  setDirectResetPw('');
                                }}
                                className="rounded-lg border border-queens-border bg-white px-2 py-1 text-xs font-semibold text-queens-muted"
                              >
                                {tr('Annulla', 'Cancel')}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </main>
      ) : (
        /* Mobile: Carosello orizzontale scroll-snap a 3 sezioni (swipe destra/sinistra) | Desktop lg+: Griglia 3 Colonne */
        <main className="mx-auto w-full max-w-[1600px] flex-1 py-4 sm:py-5 lg:px-6">
          <div
            ref={mobileCarouselRef}
            onScroll={handleMobileCarouselScroll}
            className="flex overflow-x-auto snap-x snap-mandatory ls-no-scrollbar lg:grid lg:grid-cols-[245px_minmax(0,1fr)_345px] lg:gap-5 lg:overflow-visible items-start"
          >
            {/* SLIDE 1 MOBILE (Classifica) / COLONNA CENTRALE DESKTOP (lg:order-2) */}
            <div
              className={`w-full shrink-0 snap-start px-3 sm:px-6 lg:px-0 lg:order-2 min-w-0 ${
                mobileTab !== 'leaderboard'
                  ? 'max-lg:max-h-[78vh] max-lg:overflow-hidden'
                  : ''
              }`}
            >
              <div className="rounded-2xl border border-queens-border bg-white p-4 sm:p-6 shadow-card space-y-5">
                {/* Banner informativo stagione passata in sola lettura */}
                {isPastSeason && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/80 dark:text-amber-100">
                    <div className="flex items-center gap-2 font-bold">
                      <Archive className="h-4 w-4 shrink-0" />
                      <span>
                        {tr(
                          `Stai consultando l'archivio della Stagione ${selectedSeason} (conclusa): tutti i punteggi sono definitivi e non modificabili.`,
                          `Viewing archived Season ${selectedSeason} (ended): all scores are final and read-only.`
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSeason(currentSeasonNumber)}
                      className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-100"
                    >
                      {tr(
                        `Torna a Stagione ${currentSeasonNumber} (attuale)`,
                        `Back to Season ${currentSeasonNumber} (current)`
                      )}
                    </button>
                  </div>
                )}

                {/* Intestazione sezione attiva */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 border-b border-queens-border pb-4">
                  <div className="flex flex-1 items-center gap-3 min-w-0">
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
                              'Somma automatica dei giochi selezionati (+3 pt bonus per 1° posto in tutti i giochi in un giorno).',
                              'Automatic sum of selected games (+3 bonus pt for finishing 1st in all games in a day).'
                            )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {seasonDeadlineBanner}

                    {activeGame && activeGroup && (
                    <div>
                      {isPastSeason ? (
                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-queens-border bg-queens-canvas px-3 py-1.5 text-xs font-bold text-queens-muted">
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {tr(
                              `Stagione ${selectedSeason} conclusa (sola lettura)`,
                              `Season ${selectedSeason} ended (read-only)`
                            )}
                          </span>
                        </span>
                      ) : isGroupAdmin ? (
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
                    {/* Banner Season Wrapped visibile SOLO nelle stagioni precedenti concluse */}
                    {isPastSeason && wrappedSummary.totalPointsAwarded > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-400/50 bg-gradient-to-r from-slate-950 via-indigo-950 to-purple-950 px-4 py-3 text-white shadow-sm">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Sparkles className="h-5 w-5 shrink-0 text-amber-300" />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold">
                              {tr(
                                `Il Season ${selectedSeason} Wrapped di ${activeGroup.name} è disponibile!`,
                                `${activeGroup.name}'s Season ${selectedSeason} Wrapped is ready!`
                              )}
                            </p>
                            <p className="text-[11px] text-slate-300">
                              {tr(
                                'Scopri podio finale, Re della Costanza, Specialista della Rimonta ed Eterno Secondo.',
                                'Explore final podium, King of Consistency, Comeback Specialist, and Eternal Runner-Up.'
                              )}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setWrappedOpen(true)}
                          className="rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-black text-slate-950 transition hover:bg-amber-300"
                        >
                          {tr('Apri Wrapped', 'Open Wrapped')}
                        </button>
                      </div>
                    )}

                    {/* Barra strumenti vista centrale: Classifica / Curva Stagione / Testa a Testa + Azioni Wrapped & Esporta Immagine */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        role="tablist"
                        aria-label={tr(
                          'Modalità visualizzazione classifica e statistiche',
                          'Leaderboard and analytics views'
                        )}
                        className="inline-flex flex-wrap rounded-xl border border-queens-border bg-queens-canvas p-0.5 text-xs font-bold"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={centerMode === 'standings'}
                          onClick={() => setCenterMode('standings')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                            centerMode === 'standings'
                              ? 'bg-white text-queens-skyDeep shadow-sm'
                              : 'text-queens-muted hover:text-queens-ink'
                          }`}
                        >
                          <Trophy className="h-3.5 w-3.5" />
                          <span>{tr('Classifica', 'Standings')}</span>
                        </button>

                        <button
                          type="button"
                          role="tab"
                          aria-selected={centerMode === 'race'}
                          onClick={() => setCenterMode('race')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                            centerMode === 'race'
                              ? 'bg-white text-queens-sageDeep shadow-sm'
                              : 'text-queens-muted hover:text-queens-ink'
                          }`}
                        >
                          <TrendingUp className="h-3.5 w-3.5" />
                          <span>{tr('Curva Stagione', 'Race Chart')}</span>
                        </button>

                        <button
                          type="button"
                          role="tab"
                          aria-selected={centerMode === 'h2h'}
                          onClick={() => setCenterMode('h2h')}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                            centerMode === 'h2h'
                              ? 'bg-white text-queens-lavenderDeep shadow-sm'
                              : 'text-queens-muted hover:text-queens-ink'
                          }`}
                        >
                          <Swords className="h-3.5 w-3.5" />
                          <span>{tr('Testa a Testa', 'Head-to-Head')}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {isPastSeason && (
                          <button
                            type="button"
                            onClick={() => setWrappedOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-3 py-1.5 text-xs font-bold text-queens-lavenderDeep shadow-sm transition hover:bg-queens-lavender/35"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>
                              {tr(
                                `Season ${selectedSeason} Wrapped`,
                                `Season ${selectedSeason} Wrapped`
                              )}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setSharePodiumOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sky bg-queens-skySoft px-3 py-1.5 text-xs font-bold text-queens-skyDeep shadow-sm transition hover:bg-queens-sky/35"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>
                            {tr('Esporta immagine', 'Export image')}
                          </span>
                        </button>
                      </div>
                    </div>

                    {centerMode === 'race' ? (
                      <>
                        {activeView === 'overall' && (
                          <GameToggleBar
                            games={games}
                            selectedGameIds={selectedGameIds}
                            onToggleGame={handleToggleGame}
                            onSelectAll={handleSelectAllGames}
                          />
                        )}
                        <SeasonRaceChart
                          raceData={raceData}
                          sectionLabel={sectionLabel}
                          seasonNumber={selectedSeason}
                        />
                      </>
                    ) : centerMode === 'h2h' ? (
                      <HeadToHeadView
                        currentUser={currentUser}
                        timelineParams={timelineParams}
                        daysFirstOverall={
                          snapshot?.daysFirstByScope?.overall ?? {}
                        }
                        reigningPodiumByUserId={reigningPodiumByUserId}
                        reigningSeasonNumber={reigningSeasonNumber}
                      />
                    ) : (
                      <>
                        <LeaderCongratsBanner
                          rows={leaderboardRows}
                          sectionLabel={sectionLabel}
                          seasonNumber={selectedSeason}
                          isPastSeason={isPastSeason}
                        />

                        <Podium
                          rows={leaderboardRows}
                          accentColor={activeGame?.accentColor}
                          reigningPodiumByUserId={reigningPodiumByUserId}
                          reigningSeasonNumber={reigningSeasonNumber}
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
                          reigningPodiumByUserId={reigningPodiumByUserId}
                          reigningSeasonNumber={reigningSeasonNumber}
                          seasonNumber={selectedSeason}
                          isPastSeason={isPastSeason}
                          canEditScores={canEditActiveGroupScores}
                          reactions={snapshot?.reactions ?? []}
                          comments={snapshot?.comments ?? []}
                          timeEntries={snapshot?.timeEntries ?? []}
                          onAwardPlacement={handleAwardPlacement}
                          onAwardBatchPlacements={handleAwardBatchPlacements}
                          onAwardBatchTimes={handleAwardBatchTimes}
                          onManualScore={handleManualScore}
                          onToggleReaction={handleToggleReaction}
                          onOpenInteractions={(row) =>
                            setInteractionTargetUserId(row.user.id)
                          }
                          onOpenPlayerMedals={(row) =>
                            setMedalsTargetUserId(row.user.id)
                          }
                        />

                        <SpeedStatsCard
                          members={activeGroup.members}
                          games={games}
                          timeEntries={snapshot?.timeEntries ?? []}
                          activeGame={activeGame}
                          seasonNumber={selectedSeason}
                          reigningPodiumByUserId={reigningPodiumByUserId}
                          reigningSeasonNumber={reigningSeasonNumber}
                        />
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* SLIDE 2 MOBILE (Giochi) / COLONNA SINISTRA DESKTOP (lg:order-1) */}
            <div
              className={`w-full shrink-0 snap-start px-3 sm:px-6 lg:px-0 lg:order-1 ${
                mobileTab !== 'games'
                  ? 'max-lg:max-h-[78vh] max-lg:overflow-hidden'
                  : ''
              }`}
            >
              <Sidebar
                games={games}
                activeView={activeView}
                onSelectView={(view) => {
                  setActiveView(view);
                  selectMobileTab('leaderboard');
                }}
              />
            </div>

            {/* SLIDE 3 MOBILE (Gruppi & Chat) / COLONNA DESTRA DESKTOP (lg:order-3) */}
            <div
              className={`w-full shrink-0 snap-start px-3 sm:px-6 lg:px-0 lg:order-3 ${
                mobileTab !== 'groups'
                  ? 'max-lg:max-h-[78vh] max-lg:overflow-hidden'
                  : ''
              }`}
            >
              <RightPanel
                currentUser={currentUser}
                groups={groups}
                activeGroup={activeGroup}
                seasons={seasons}
                selectedSeason={selectedSeason}
                currentSeasonNumber={currentSeasonNumber}
                reigningPodiumByUserId={reigningPodiumByUserId}
                isPastSeason={isPastSeason}
                messages={snapshot?.messages ?? []}
                scoreGrants={snapshot?.scoreGrants ?? []}
                nowMs={nowMs}
                onSelectGroup={(id) => {
                  handleSelectGroup(id);
                  selectMobileTab('leaderboard');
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

      <SeasonDeadlineModal
        open={seasonDeadlineOpen}
        onClose={() => setSeasonDeadlineOpen(false)}
        seasonNumber={currentSeasonNumber}
        currentDeadline={currentSeasonObj?.scheduledEndDate}
        onSaveDeadline={handleSaveSeasonDeadline}
      />

      <ConfirmModal
        open={endSeasonConfirmOpen}
        onClose={() => setEndSeasonConfirmOpen(false)}
        title={tr(
          `Termina Stagione ${currentSeasonNumber}`,
          `End Season ${currentSeasonNumber}`
        )}
        tone="danger"
        loading={endingSeason}
        confirmLabel={tr(
          `Conferma e avvia Stagione ${currentSeasonNumber + 1}`,
          `Confirm & start Season ${currentSeasonNumber + 1}`
        )}
        onConfirm={handleConfirmEndSeason}
        message={
          <p>
            {tr(
              `Sei sicuro di voler terminare la Stagione ${currentSeasonNumber}? Tutti i punteggi finali della Stagione ${currentSeasonNumber} verranno archiviati definitivamente nello storico (senza più possibilità di modifica) e inizierà subito la Stagione ${
                currentSeasonNumber + 1
              } con classifiche azzerate per tutti i gruppi.`,
              `Are you sure you want to end Season ${currentSeasonNumber}? All final scores of Season ${currentSeasonNumber} will be permanently archived (read-only) and Season ${
                currentSeasonNumber + 1
              } will start immediately at 0 points for all groups.`
            )}
          </p>
        }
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

      <EditProfileModal
        open={editProfileOpen}
        onClose={() => setEditProfileOpen(false)}
        currentUser={currentUser}
        onSaveProfile={handleSaveProfile}
        onChangePassword={handleChangeOwnPassword}
      />

      <PlayerMedalsModal
        open={Boolean(medalsRow)}
        onClose={() => setMedalsTargetUserId(null)}
        playerName={medalsRow?.fullName ?? ''}
        groupName={activeGroup?.name ?? ''}
        seasonNumber={selectedSeason}
        medals={
          medalsRow
            ? snapshot?.playerMedals?.[medalsRow.user.id] ?? []
            : []
        }
        achievements={
          medalsRow ? achievementsByUser[medalsRow.user.id] ?? [] : []
        }
        personalRecords={medalsPersonalRecords}
        radarProfile={medalsRadarProfile}
      />

      <SeasonWrappedModal
        open={Boolean(autoWrappedPayload) || (isPastSeason && wrappedOpen)}
        onClose={() => {
          setAutoWrappedPayload(null);
          setWrappedOpen(false);
        }}
        groupName={autoWrappedPayload?.groupName ?? activeGroup?.name ?? 'LinkStory'}
        wrapped={autoWrappedPayload?.wrapped ?? wrappedSummary}
      />

      <SharePodiumModal
        open={sharePodiumOpen}
        onClose={() => setSharePodiumOpen(false)}
        groupName={activeGroup?.name ?? 'LinkStory'}
        sectionLabel={sectionLabel}
        seasonNumber={selectedSeason}
        seasonRows={leaderboardRows}
        dailyPodium={dailyPodium}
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
