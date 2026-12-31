import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Megaphone,
  MessageSquareText,
  Pencil,
  Plus,
  Send,
  ShieldOff,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { ReigningChampionStar } from './ReigningChampionStar';
import { isGroupAdminUser } from '../lib/constants';
import { localizeSystemChatMessage, usePreferences } from '../lib/preferences';
import { getPlayableMembers } from '../lib/scoring';
import { sanitizePlainText } from '../lib/validation';
import type {
  ChatMessage,
  Group,
  ScoreEditGrant,
  Season,
  User,
} from '../types/models';

const CHAT_EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minuti
const NOTICE_PREFS_STORAGE_PREFIX = 'linkstory_notice_prefs_';

interface NoticeVisibilityPrefs {
  defaultHidden: boolean;
  overrides: Record<string, boolean>;
}

function readNoticeVisibilityPrefs(userId: string): NoticeVisibilityPrefs {
  try {
    const raw = window.localStorage.getItem(`${NOTICE_PREFS_STORAGE_PREFIX}${userId}`);
    if (!raw) return { defaultHidden: false, overrides: {} };
    const parsed = JSON.parse(raw) as Partial<NoticeVisibilityPrefs>;
    return {
      defaultHidden: Boolean(parsed.defaultHidden),
      overrides:
        parsed.overrides && typeof parsed.overrides === 'object'
          ? (parsed.overrides as Record<string, boolean>)
          : {},
    };
  } catch {
    return { defaultHidden: false, overrides: {} };
  }
}

function writeNoticeVisibilityPrefs(
  userId: string,
  prefs: NoticeVisibilityPrefs
): void {
  try {
    window.localStorage.setItem(
      `${NOTICE_PREFS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(prefs)
    );
  } catch {
    // ignore storage errors
  }
}

interface RightPanelProps {
  currentUser: User;
  groups: Group[];
  activeGroup: Group | null;
  seasons?: Season[];
  selectedSeason?: number;
  currentSeasonNumber?: number;
  reigningPodiumByUserId?: Map<string, 1 | 2 | 3>;
  isPastSeason?: boolean;
  messages: ChatMessage[];
  scoreGrants: ScoreEditGrant[];
  nowMs: number;
  onSelectGroup: (groupId: string) => void;
  onOpenCreateGroup: () => void;
  onOpenManageMembers: () => void;
  onLeaveGroup: (groupId: string) => Promise<void>;
  onSendMessage: (message: string, asNotice?: boolean) => Promise<void>;
  onEditMessage: (messageId: string, newMessage: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onRequestScorePermission: () => Promise<void>;
  onRespondScoreRequest: (
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ) => Promise<void>;
}

type ChatRenderBlock =
  | { type: 'single'; msg: ChatMessage }
  | { type: 'notice_group'; groupKey: string; notices: ChatMessage[] };

function isCreatorNoticeKind(kind: ChatMessage['kind']): boolean {
  return kind === 'group_notice';
}

function formatTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatHourMinute(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const RightPanel: React.FC<RightPanelProps> = ({
  currentUser,
  groups,
  activeGroup,
  seasons = [],
  selectedSeason = 1,
  currentSeasonNumber = 1,
  reigningPodiumByUserId,
  isPastSeason = false,
  messages,
  scoreGrants,
  nowMs,
  onSelectGroup,
  onOpenCreateGroup,
  onOpenManageMembers,
  onLeaveGroup,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onRequestScorePermission,
  onRespondScoreRequest,
}) => {
  const { lang, tr } = usePreferences();
  const locale = lang === 'en' ? 'en-US' : 'it-IT';

  const [chatText, setChatText] = useState('');
  const [feedTab, setFeedTab] = useState<'chat' | 'activity'>('chat');
  const [activitySeason, setActivitySeason] = useState<number>(selectedSeason);
  const [sendAsNotice, setSendAsNotice] = useState(false);
  const [chatWarning, setChatWarning] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Modifica messaggio (consentita solo entro 15 minuti dall'invio)
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Tendina "Elimina" visibile solo agli amministratori del gruppo + conferma eliminazione
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  // Tendine "Nascondi avvisi" / "Mostra avvisi" persistenti per utente tra login e refresh
  const [noticePrefs, setNoticePrefs] = useState<NoticeVisibilityPrefs>(() =>
    readNoticeVisibilityPrefs(currentUser.id)
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const isGroupAdmin = isGroupAdminUser(activeGroup, currentUser.id);
  const isGroupCreator = Boolean(
    activeGroup && activeGroup.createdBy === currentUser.id
  );

  useEffect(() => {
    setNoticePrefs(readNoticeVisibilityPrefs(currentUser.id));
  }, [currentUser.id]);

  useEffect(() => {
    setSendAsNotice(false);
  }, [activeGroup?.id]);

  useEffect(() => {
    setActivitySeason(selectedSeason);
  }, [selectedSeason]);

  useEffect(() => {
    if (!isGroupCreator && sendAsNotice) {
      setSendAsNotice(false);
    }
  }, [isGroupCreator, sendAsNotice]);

  // Log automatici punteggi separati nel tab "Attività" dedicato, filtrati per la stagione scelta
  // e ordinati cronologicamente (più recenti in basso)
  const activityMessages = useMemo(() => {
    const allNotices = messages
      .filter((m) => m.kind === 'score_notice')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    if (seasons.length <= 1) {
      return allNotices;
    }

    const sortedSeasons = [...seasons].sort((a, b) => a.number - b.number);
    const targetSeasonObj =
      sortedSeasons.find((s) => s.number === activitySeason) ??
      sortedSeasons[sortedSeasons.length - 1];
    if (!targetSeasonObj) return allNotices;

    const startMs =
      targetSeasonObj.number === 1
        ? null
        : Date.parse(targetSeasonObj.startedAt);
    const endMs =
      targetSeasonObj.status === 'completed' && targetSeasonObj.endedAt
        ? Date.parse(targetSeasonObj.endedAt)
        : null;

    return allNotices.filter((m) => {
      const tMs = Date.parse(m.createdAt);
      if (Number.isNaN(tMs)) return true;
      if (startMs !== null && !Number.isNaN(startMs) && tMs < startMs) {
        return false;
      }
      if (endMs !== null && !Number.isNaN(endMs) && tMs > endMs) {
        return false;
      }
      return true;
    });
  }, [messages, seasons, activitySeason]);

  // Nella Chat restano solo conversazioni reali, richieste permesso e comunicazioni del creatore (group_notice)
  const chatBlocks: ChatRenderBlock[] = useMemo(() => {
    const blocks: ChatRenderBlock[] = [];
    for (const msg of messages) {
      if (msg.kind === 'score_notice') continue;
      if (isCreatorNoticeKind(msg.kind)) {
        const last = blocks[blocks.length - 1];
        if (last && last.type === 'notice_group') {
          last.notices.push(msg);
        } else {
          blocks.push({
            type: 'notice_group',
            groupKey: msg.id,
            notices: [msg],
          });
        }
      } else {
        blocks.push({ type: 'single', msg });
      }
    }
    return blocks;
  }, [messages]);

  const chatMessagesCount = useMemo(
    () => messages.filter((m) => m.kind !== 'score_notice').length,
    [messages]
  );

  // Auto-scroll SOLO nella Chat quando arrivano nuovi messaggi di conversazione (mai sul feed Attività!)
  useEffect(() => {
    if (feedTab !== 'chat') return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatMessagesCount, activeGroup?.id, feedTab]);

  useEffect(() => {
    if (!openMenuMsgId) return;
    const handleOutsideClick = () => setOpenMenuMsgId(null);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuMsgId(null);
    };
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuMsgId]);

  // Fissa lo stato iniziale dei blocchi appena comparsi usando defaultHidden,
  // così nascondere un blocco non chiude gli altri già visibili ma ricorda la preferenza per nuovi avvisi e login futuri
  useEffect(() => {
    const noticeKeys = chatBlocks
      .filter((b): b is Extract<ChatRenderBlock, { type: 'notice_group' }> => b.type === 'notice_group')
      .map((b) => b.groupKey);
    if (noticeKeys.length === 0) return;

    setNoticePrefs((prev) => {
      const missing = noticeKeys.filter((k) => prev.overrides[k] === undefined);
      if (missing.length === 0) return prev;
      const nextOverrides = { ...prev.overrides };
      for (const k of missing) {
        nextOverrides[k] = prev.defaultHidden;
      }
      const next: NoticeVisibilityPrefs = {
        defaultHidden: prev.defaultHidden,
        overrides: nextOverrides,
      };
      writeNoticeVisibilityPrefs(currentUser.id, next);
      return next;
    });
  }, [chatBlocks, currentUser.id]);

  const canLeaveActiveGroup =
    Boolean(activeGroup) &&
    currentUser.role !== 'admin' &&
    Boolean(activeGroup?.memberIds.includes(currentUser.id));

  const myActiveGrant = activeGroup
    ? scoreGrants.find(
        (g) =>
          g.groupId === activeGroup.id &&
          g.userId === currentUser.id &&
          Date.parse(g.expiresAt) > nowMs
      ) ?? null
    : null;

  const myPendingRequest = activeGroup
    ? messages.some(
        (m) =>
          m.userId === currentUser.id &&
          m.kind === 'score_request' &&
          m.requestStatus === 'pending'
      )
    : false;

  const showMediaBlockedWarning = () => {
    setChatWarning(
      tr(
        'La chat accetta solo messaggi di testo: foto, video, audio e allegati non sono consentiti.',
        'Chat accepts text messages only: photos, videos, audio, and attachments are not allowed.'
      )
    );
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      e.preventDefault();
      showMediaBlockedWarning();
      return;
    }
    if (items) {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file' || /^(image|audio|video)\//i.test(item.type)) {
          e.preventDefault();
          showMediaBlockedWarning();
          return;
        }
      }
    }
    const pastedText = e.clipboardData?.getData('text/plain') ?? '';
    if (/^data:(image|audio|video|application)\//i.test(pastedText.trim())) {
      e.preventDefault();
      showMediaBlockedWarning();
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      showMediaBlockedWarning();
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    setChatWarning(null);

    const check = sanitizePlainText(chatText, 1000);
    if (!check.valid || !check.text) {
      setChatWarning(
        check.error ??
          tr(
            'Inserisci un messaggio di testo valido.',
            'Please enter a valid text message.'
          )
      );
      return;
    }

    setSending(true);
    try {
      await onSendMessage(check.text, isGroupCreator && sendAsNotice);
      setChatText('');
      if (sendAsNotice) {
        setSendAsNotice(false);
      }
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : tr('Impossibile inviare il messaggio.', 'Unable to send message.')
      );
    } finally {
      setSending(false);
    }
  };

  const startEditingMessage = (msg: ChatMessage) => {
    setChatWarning(null);
    setEditingMsgId(msg.id);
    setEditingText(msg.message);
  };

  const cancelEditingMessage = () => {
    setEditingMsgId(null);
    setEditingText('');
  };

  const submitEditMessage = async (messageId: string) => {
    setChatWarning(null);
    const check = sanitizePlainText(editingText, 1000);
    if (!check.valid || !check.text) {
      setChatWarning(
        check.error ??
          tr(
            'Inserisci un messaggio di testo valido.',
            'Please enter a valid text message.'
          )
      );
      return;
    }
    setSavingEdit(true);
    try {
      await onEditMessage(messageId, check.text);
      setEditingMsgId(null);
      setEditingText('');
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : tr('Impossibile modificare il messaggio.', 'Unable to edit message.')
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const executeDeleteMessage = async () => {
    if (!confirmDeleteMsgId) return;
    const messageId = confirmDeleteMsgId;
    setChatWarning(null);
    setDeletingMsgId(messageId);
    try {
      await onDeleteMessage(messageId);
      setConfirmDeleteMsgId(null);
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : tr('Impossibile eliminare il messaggio.', 'Unable to delete message.')
      );
    } finally {
      setDeletingMsgId(null);
    }
  };

  const toggleNoticeGroup = (groupKey: string) => {
    setNoticePrefs((prev) => {
      const currentlyHidden = prev.overrides[groupKey] ?? prev.defaultHidden;
      const nextHidden = !currentlyHidden;
      const next: NoticeVisibilityPrefs = {
        defaultHidden: nextHidden,
        overrides: {
          ...prev.overrides,
          [groupKey]: nextHidden,
        },
      };
      writeNoticeVisibilityPrefs(currentUser.id, next);
      return next;
    });
  };

  const renderAdminMessageMenu = (msgId: string) => {
    if (!isGroupAdmin) return null;
    const isMenuOpen = openMenuMsgId === msgId;
    const isDeletingThis = deletingMsgId === msgId;

    return (
      <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          disabled={isDeletingThis}
          onClick={() =>
            setOpenMenuMsgId((prev) => (prev === msgId ? null : msgId))
          }
          className="rounded p-0.5 text-queens-muted transition hover:bg-black/5 hover:text-queens-ink disabled:opacity-50"
          title={tr('Opzioni messaggio', 'Message options')}
          aria-label={tr('Opzioni messaggio', 'Message options')}
          aria-expanded={isMenuOpen}
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>

        {isMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full z-30 mt-1 min-w-[104px] rounded-xl border border-queens-border bg-white p-1 shadow-soft"
          >
            <button
              type="button"
              role="menuitem"
              disabled={isDeletingThis}
              onClick={() => {
                setOpenMenuMsgId(null);
                setConfirmDeleteMsgId(msgId);
              }}
              className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft/80 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3 shrink-0" />
              <span>{tr('Elimina', 'Delete')}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleRequestScoreEdit = async () => {
    if (!activeGroup) return;
    setChatWarning(null);
    setRequestBusy(true);
    try {
      await onRequestScorePermission();
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : tr('Impossibile inviare la richiesta.', 'Unable to send request.')
      );
    } finally {
      setRequestBusy(false);
    }
  };

  const handleRespond = async (
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ) => {
    setChatWarning(null);
    setRespondingId(messageId);
    try {
      await onRespondScoreRequest(messageId, decision);
    } catch (err) {
      setChatWarning(
        err instanceof Error
          ? err.message
          : tr('Operazione non riuscita.', 'Action failed.')
      );
    } finally {
      setRespondingId(null);
    }
  };

  const handleConfirmLeave = async () => {
    if (!activeGroup) return;
    setLeaving(true);
    try {
      await onLeaveGroup(activeGroup.id);
      setConfirmLeaveOpen(false);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <aside
      aria-label={tr('Gruppi e Chat di gruppo', 'Groups and Group Chat')}
      className="flex flex-col gap-4 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-100px)]"
    >
      {/* SEZIONE SUPERIORE: GRUPPI PERSONALI */}
      <section className="flex flex-col rounded-2xl border border-queens-border bg-white p-3.5 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-queens-skyDeep" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-queens-ink">
              {tr('I tuoi Gruppi', 'Your Groups')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenCreateGroup}
            className="inline-flex items-center gap-1 rounded-xl border border-queens-sky bg-queens-skySoft px-2.5 py-1 text-xs font-bold text-queens-skyDeep transition hover:bg-queens-sky/45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{tr('Aggiungi Gruppo', 'Add Group')}</span>
          </button>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/70 px-3 py-4 text-center">
            <p className="text-xs font-semibold text-queens-ink">
              {tr(
                'Non fai ancora parte di nessun gruppo',
                'You are not in any group yet'
              )}
            </p>
            <p className="mt-1 text-[11px] text-queens-muted">
              {tr(
                'Clicca su "+ Aggiungi Gruppo" e invita i tuoi amici (subito o in seguito).',
                'Click "+ Add Group" and invite your friends (now or later).'
              )}
            </p>
          </div>
        ) : (
          <div className="max-h-40 space-y-1.5 overflow-y-auto ls-scroll pr-0.5">
            {groups.map((group) => {
              const isActive = activeGroup?.id === group.id;
              const playersCount = getPlayableMembers(group.members).length;
              const amIGroupAdmin = isGroupAdminUser(group, currentUser.id);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onSelectGroup(group.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    isActive
                      ? 'border-queens-skyDeep/60 bg-queens-skySoft text-queens-skyDeep shadow-sm'
                      : 'border-queens-border/80 bg-queens-canvas/50 text-queens-ink hover:bg-queens-canvas'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold">{group.name}</p>
                      {amIGroupAdmin && (
                        <Crown
                          className="h-3 w-3 shrink-0 text-amber-600"
                          aria-label={tr(
                            'Sei amministratore del gruppo',
                            'You are a group admin'
                          )}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-queens-muted">
                      {playersCount}{' '}
                      {playersCount === 1
                        ? tr('partecipante', 'member')
                        : tr('partecipanti', 'members')}
                    </p>
                  </div>
                  {isActive && (
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep border border-queens-sky/60">
                      {tr('Attivo', 'Active')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {activeGroup && (
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-queens-border pt-2.5">
            <button
              type="button"
              onClick={onOpenManageMembers}
              className="flex items-center justify-center gap-1 rounded-xl border border-queens-sage bg-queens-sageSoft px-2.5 py-1.5 text-xs font-semibold text-queens-sageDeep transition hover:bg-queens-sage/45"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isGroupAdmin
                  ? tr('Gestisci gruppo', 'Manage group')
                  : tr('Partecipanti', 'Members')}
              </span>
            </button>

            {canLeaveActiveGroup && (
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="flex items-center justify-center gap-1 rounded-xl border border-queens-coral/40 bg-queens-coralSoft/70 px-2.5 py-1.5 text-xs font-semibold text-queens-coralDeep transition hover:bg-queens-coralSoft"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {tr('Abbandona gruppo', 'Leave group')}
                </span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* SEZIONE INFERIORE: CHAT DI GRUPPO */}
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="flex flex-1 min-h-[340px] max-h-[500px] flex-col rounded-2xl border border-queens-border bg-white p-3.5 shadow-card"
      >
        <div className="mb-2.5 space-y-2 border-b border-queens-border pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {feedTab === 'chat' ? (
                <MessageSquareText className="h-4 w-4 shrink-0 text-queens-sageDeep" />
              ) : (
                <Activity className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <div className="min-w-0">
                <h2 className="truncate text-xs font-bold uppercase tracking-wider text-queens-ink">
                  {feedTab === 'chat'
                    ? tr('Chat del Gruppo', 'Group Chat')
                    : tr('Feed Attività Punteggi', 'Score Activity Feed')}
                </h2>
                <p className="truncate text-[11px] text-queens-muted">
                  {activeGroup
                    ? activeGroup.name
                    : tr('Seleziona un gruppo', 'Select a group')}{' '}
                  ·{' '}
                  {feedTab === 'chat'
                    ? tr('Solo conversazioni', 'Conversations only')
                    : tr('Log aggiornamenti', 'Score logs')}
                </p>
              </div>
            </div>

            {/* Pulsante permesso temporaneo SOLO per i non-amministratori nella stagione attuale */}
            {activeGroup && !isGroupAdmin && !isPastSeason && (
              <div>
                {myActiveGrant ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-queens-sage bg-queens-sageSoft px-2.5 py-1 text-[10px] font-bold text-queens-sageDeep">
                    <Clock className="h-3 w-3" />
                    <span>
                      {tr(
                        `Punteggi attivi fino alle ${formatHourMinute(
                          myActiveGrant.expiresAt,
                          locale
                        )}`,
                        `Score edit active until ${formatHourMinute(
                          myActiveGrant.expiresAt,
                          locale
                        )}`
                      )}
                    </span>
                  </span>
                ) : myPendingRequest ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900">
                    <Clock className="h-3 w-3" />
                    <span>{tr('Richiesta in attesa', 'Request pending')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={requestBusy}
                    onClick={() => {
                      setFeedTab('chat');
                      void handleRequestScoreEdit();
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-2.5 py-1 text-[11px] font-bold text-queens-lavenderDeep transition hover:bg-queens-lavender/40 disabled:opacity-50"
                    title={tr(
                      "Invia nella chat una richiesta all'amministratore del gruppo per poter aggiornare temporaneamente i punteggi",
                      'Send a request in chat to the group admin for temporary score-editing permission'
                    )}
                  >
                    <KeyRound className="h-3 w-3" />
                    <span>
                      {tr('Richiedi modifica punteggi', 'Request score edit')}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Selettore Tab: Chat pulita vs Feed Attività Punteggi */}
          <div
            role="tablist"
            aria-label={tr('Sezioni chat e attività', 'Chat and activity tabs')}
            className="grid grid-cols-2 gap-1 rounded-xl border border-queens-border bg-queens-canvas p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'chat'}
              onClick={() => setFeedTab('chat')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                feedTab === 'chat'
                  ? 'bg-white text-queens-ink shadow-sm'
                  : 'text-queens-muted hover:text-queens-ink'
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>{tr('Chat', 'Chat')}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={feedTab === 'activity'}
              onClick={() => setFeedTab('activity')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                feedTab === 'activity'
                  ? 'bg-white text-amber-800 shadow-sm dark:text-amber-300'
                  : 'text-queens-muted hover:text-queens-ink'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{tr('Attività', 'Activity')}</span>
            </button>
          </div>

          {feedTab === 'activity' && seasons.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label
                htmlFor="activity-season-select"
                className="text-[11px] font-bold text-queens-muted"
              >
                {tr('Mostra attività:', 'Show activity:')}
              </label>
              <select
                id="activity-season-select"
                aria-label={tr('Seleziona stagione attività', 'Select activity season')}
                value={activitySeason}
                onChange={(e) => setActivitySeason(Number(e.target.value))}
                className="rounded-lg border border-queens-border bg-queens-canvas px-2 py-1 text-[11px] font-bold text-queens-ink outline-none focus:border-queens-sky"
              >
                {[...seasons]
                  .sort((a, b) => b.number - a.number)
                  .map((s) => (
                    <option key={`act-s-${s.number}`} value={s.number}>
                      {s.number === currentSeasonNumber
                        ? tr(
                            `Stagione ${s.number} (attuale)`,
                            `Season ${s.number} (current)`
                          )
                        : tr(`Stagione ${s.number}`, `Season ${s.number}`)}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Contenuto Tab Attivo: Chat oppure Feed Attività */}
        <div className="flex-1 space-y-2 overflow-y-auto ls-scroll pr-1">
          {!activeGroup ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-xs text-queens-muted">
              {tr(
                'Crea o seleziona un gruppo per visualizzare chat e attività.',
                'Create or select a group to view chat and activity.'
              )}
            </div>
          ) : feedTab === 'activity' ? (
            activityMessages.length === 0 ? (
              <div className="flex h-full items-center justify-center px-4 text-center text-xs text-queens-muted">
                {tr(
                  `Nessun aggiornamento punteggio registrato nella Stagione ${activitySeason}.`,
                  `No score updates recorded in Season ${activitySeason}.`
                )}
              </div>
            ) : (
              activityMessages.map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-xl border border-amber-200/90 bg-amber-50/75 px-3 py-2 text-[11px] text-amber-950 shadow-sm dark:border-amber-500/45 dark:bg-amber-950/65 dark:text-amber-100"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                      <p className="font-semibold leading-snug break-words">
                        {localizeSystemChatMessage(
                          notice.message,
                          notice.kind,
                          lang
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="text-[10px] text-amber-800/75 dark:text-amber-200/80">
                        {formatTime(notice.createdAt, locale)}
                      </span>
                      {renderAdminMessageMenu(notice.id)}
                    </div>
                  </div>
                </div>
              ))
            )
          ) : chatBlocks.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-xs text-queens-muted">
              {tr(
                `Nessun messaggio ancora in ${activeGroup.name}. Rompi il ghiaccio!`,
                `No messages yet in ${activeGroup.name}. Break the ice!`
              )}
            </div>
          ) : (
            chatBlocks.map((block) => {
              if (block.type === 'notice_group') {
                const isHidden =
                  noticePrefs.overrides[block.groupKey] ?? noticePrefs.defaultHidden;
                const count = block.notices.length;

                return (
                  <div key={`notice-group-${block.groupKey}`} className="space-y-1.5">
                    {/* Tendina visibile a TUTTI all'inizio della serie di avvisi (aggiornamenti punteggio + avvisi creatore) */}
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => toggleNoticeGroup(block.groupKey)}
                        aria-expanded={!isHidden}
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50/90 px-3 py-1 text-[11px] font-bold text-amber-900 shadow-sm transition hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-950/90 dark:text-amber-100 dark:hover:bg-amber-900/90"
                      >
                        {isHidden ? (
                          <>
                            <Eye className="h-3 w-3 shrink-0" />
                            <span>
                              {tr('Mostra avvisi', 'Show notices')} ({count})
                            </span>
                            <ChevronDown className="h-3 w-3 shrink-0" />
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3 shrink-0" />
                            <span>
                              {tr('Nascondi avvisi', 'Hide notices')} ({count})
                            </span>
                            <ChevronUp className="h-3 w-3 shrink-0" />
                          </>
                        )}
                      </button>
                    </div>

                    {!isHidden &&
                      block.notices.map((notice) => {
                        const isCreatorNotice = notice.kind === 'group_notice';
                        return (
                          <div
                            key={notice.id}
                            className="rounded-xl border border-amber-200/90 bg-amber-50/75 px-3 py-2 text-[11px] text-amber-950 shadow-sm dark:border-amber-500/45 dark:bg-amber-950/65 dark:text-amber-100"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-1.5 min-w-0">
                                {isCreatorNotice ? (
                                  <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                                ) : (
                                  <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                                )}
                                <p className="font-semibold leading-snug break-words">
                                  {isCreatorNotice
                                    ? `📢 @${notice.username}: ${notice.message}`
                                    : localizeSystemChatMessage(
                                        notice.message,
                                        notice.kind,
                                        lang
                                      )}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <span className="text-[10px] text-amber-800/75 dark:text-amber-200/80">
                                  {formatTime(notice.createdAt, locale)}
                                </span>
                                {renderAdminMessageMenu(notice.id)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                );
              }

              const msg = block.msg;
              const isMine = msg.userId === currentUser.id;
              const authorHandle = `@${msg.username || 'utente'}`;

              if (msg.kind === 'score_request') {
                const isStillActive =
                  msg.requestStatus === 'approved' &&
                  Boolean(msg.approvedUntil) &&
                  Date.parse(msg.approvedUntil!) > nowMs &&
                  scoreGrants.some(
                    (g) =>
                      g.userId === msg.userId && Date.parse(g.expiresAt) > nowMs
                  );

                return (
                  <div
                    key={msg.id}
                    className="rounded-2xl border border-queens-lavender/70 bg-queens-lavenderSoft/65 p-3 text-xs shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="inline-flex items-center gap-1 font-bold text-queens-lavenderDeep">
                        <KeyRound className="h-3 w-3" />
                        <span>{authorHandle}</span>
                        {reigningPodiumByUserId?.get(msg.userId) && (
                          <ReigningChampionStar
                            place={reigningPodiumByUserId.get(msg.userId)}
                            seasonNumber={currentSeasonNumber - 1}
                            className="h-3 w-3"
                          />
                        )}
                      </span>
                      <div className="flex items-center gap-1 text-queens-muted">
                        <span>{formatTime(msg.createdAt, locale)}</span>
                        {renderAdminMessageMenu(msg.id)}
                      </div>
                    </div>

                    <p className="mt-1 text-queens-ink font-medium">
                      {localizeSystemChatMessage(msg.message, msg.kind, lang)}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      {msg.requestStatus === 'pending' && (
                        <>
                          <span className="text-[11px] font-semibold text-amber-800">
                            {tr(
                              '⏳ In attesa di approvazione',
                              '⏳ Waiting for approval'
                            )}
                          </span>
                          {isGroupAdmin && !isPastSeason && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={respondingId === msg.id}
                                onClick={() => void handleRespond(msg.id, 'approve')}
                                className="inline-flex items-center gap-1 rounded-lg bg-queens-sageDeep px-2.5 py-1 text-[11px] font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                                <span>
                                  {tr('Approva (15 min)', 'Approve (15 min)')}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={respondingId === msg.id}
                                onClick={() => void handleRespond(msg.id, 'reject')}
                                className="inline-flex items-center gap-1 rounded-lg border border-queens-coral/50 bg-white px-2.5 py-1 text-[11px] font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft disabled:opacity-50"
                              >
                                <X className="h-3 w-3" />
                                <span>{tr('Rifiuta', 'Reject')}</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}

                      {msg.requestStatus === 'approved' && (
                        <>
                          {isStillActive ? (
                            <>
                              <span className="text-[11px] font-bold text-queens-sageDeep">
                                {tr(
                                  `✅ Approvata · valida fino alle ${
                                    msg.approvedUntil
                                      ? formatHourMinute(msg.approvedUntil, locale)
                                      : ''
                                  }`,
                                  `✅ Approved · valid until ${
                                    msg.approvedUntil
                                      ? formatHourMinute(msg.approvedUntil, locale)
                                      : ''
                                  }`
                                )}
                              </span>
                              {isGroupAdmin && !isPastSeason && (
                                <button
                                  type="button"
                                  disabled={respondingId === msg.id}
                                  onClick={() => void handleRespond(msg.id, 'revoke')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-queens-coral/50 bg-white px-2 py-0.5 text-[10px] font-bold text-queens-coralDeep hover:bg-queens-coralSoft disabled:opacity-50"
                                >
                                  <ShieldOff className="h-3 w-3" />
                                  <span>{tr('Revoca', 'Revoke')}</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] font-medium text-queens-muted">
                              {tr(
                                '⌛ Permesso temporaneo scaduto',
                                '⌛ Temporary permission expired'
                              )}
                            </span>
                          )}
                        </>
                      )}

                      {msg.requestStatus === 'rejected' && (
                        <span className="text-[11px] font-semibold text-queens-coralDeep">
                          {tr(
                            "✕ Richiesta rifiutata dall'amministratore",
                            '✕ Request rejected by group admin'
                          )}
                        </span>
                      )}

                      {msg.requestStatus === 'revoked' && (
                        <span className="text-[11px] font-medium text-queens-muted">
                          {tr(
                            "⊘ Permesso revocato dall'amministratore",
                            '⊘ Permission revoked by group admin'
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              }

              const canStillEdit =
                isMine &&
                nowMs - Date.parse(msg.createdAt) <= CHAT_EDIT_WINDOW_MS;
              const isEditingThis = editingMsgId === msg.id;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-3 py-2 text-xs shadow-sm border ${
                      isMine
                        ? 'bg-queens-skySoft border-queens-sky/60 text-queens-ink rounded-br-sm'
                        : 'bg-queens-canvas border-queens-border text-queens-ink rounded-bl-sm'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center justify-between gap-2.5 text-[10px]">
                      <span className="inline-flex items-center gap-1 font-bold text-queens-skyDeep">
                        <span>{authorHandle}</span>
                        {reigningPodiumByUserId?.get(msg.userId) && (
                          <ReigningChampionStar
                            place={reigningPodiumByUserId.get(msg.userId)}
                            seasonNumber={currentSeasonNumber - 1}
                            className="h-3 w-3"
                          />
                        )}
                      </span>
                      <div className="flex items-center gap-1 text-queens-muted">
                        <span>
                          {formatTime(msg.createdAt, locale)}
                          {msg.editedAt
                            ? tr(' · (modificato)', ' · (edited)')
                            : ''}
                        </span>
                        {canStillEdit && !isEditingThis && (
                          <button
                            type="button"
                            onClick={() => startEditingMessage(msg)}
                            className="rounded p-0.5 text-queens-muted hover:bg-white/80 hover:text-queens-skyDeep"
                            title={tr(
                              "Modifica messaggio (disponibile entro 15 min dall'invio)",
                              'Edit message (available within 15 min of sending)'
                            )}
                            aria-label={tr('Modifica messaggio', 'Edit message')}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        {renderAdminMessageMenu(msg.id)}
                      </div>
                    </div>

                    {isEditingThis ? (
                      <div className="mt-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onPaste={handlePaste}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void submitEditMessage(msg.id);
                            } else if (e.key === 'Escape') {
                              cancelEditingMessage();
                            }
                          }}
                          maxLength={1000}
                          aria-label={tr(
                            'Testo messaggio modificato',
                            'Edited message text'
                          )}
                          className="w-full min-w-[160px] rounded-lg border border-queens-sky bg-white px-2 py-1 text-xs text-queens-ink outline-none dark:bg-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={savingEdit || !editingText.trim()}
                          onClick={() => void submitEditMessage(msg.id)}
                          className="rounded-lg bg-queens-sageDeep p-1 text-white hover:opacity-90 disabled:opacity-50"
                          title={tr('Salva modifica', 'Save edit')}
                          aria-label={tr('Salva modifica', 'Save edit')}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingMessage}
                          className="rounded-lg bg-slate-200 p-1 text-slate-700 hover:bg-slate-300"
                          title={tr('Annulla modifica', 'Cancel edit')}
                          aria-label={tr('Annulla modifica', 'Cancel edit')}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap break-words leading-relaxed">
                        {msg.message}
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Avviso chat solo testo */}
        {chatWarning && (
          <div
            role="alert"
            className="mt-2 flex items-start gap-1.5 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-2.5 py-1.5 text-[11px] text-queens-coralDeep"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{chatWarning}</span>
          </div>
        )}

        {/* Input testo puro (mostrato nel tab Chat) */}
        {feedTab === 'chat' && (
          <form
            onSubmit={handleSend}
            className="mt-2.5 space-y-1.5 border-t border-queens-border pt-2.5"
          >
          {isGroupCreator && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                aria-pressed={sendAsNotice}
                onClick={() => setSendAsNotice((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  sendAsNotice
                    ? 'border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-500/60 dark:bg-amber-950/90 dark:text-amber-100'
                    : 'border-queens-border bg-queens-canvas text-queens-muted hover:border-amber-300 hover:text-queens-ink'
                }`}
                title={tr(
                  'Solo creatore del gruppo: invia come avviso raggruppato in Nascondi/Mostra avvisi',
                  'Group creator only: send as a notice included in Hide/Show notices'
                )}
              >
                <Megaphone className="h-3 w-3 shrink-0" />
                <span>
                  {sendAsNotice
                    ? tr('📢 Modalità avviso attiva', '📢 Notice mode ON')
                    : tr('Scrivi avviso', 'Post notice')}
                </span>
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              disabled={!activeGroup || sending}
              value={chatText}
              onChange={(e) => {
                setChatText(e.target.value);
                if (chatWarning) setChatWarning(null);
              }}
              onPaste={handlePaste}
              maxLength={1000}
              placeholder={
                !activeGroup
                  ? tr('Seleziona un gruppo...', 'Select a group...')
                  : sendAsNotice && isGroupCreator
                  ? tr(
                      'Scrivi un avviso per il gruppo...',
                      'Write a notice for the group...'
                    )
                  : tr(
                      'Scrivi un messaggio (solo testo)...',
                      'Write a message (text only)...'
                    )
              }
              aria-label={tr('Messaggio chat di gruppo', 'Group chat message')}
              className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none transition disabled:opacity-50 ${
                sendAsNotice && isGroupCreator
                  ? 'border-amber-400 bg-amber-50/60 text-queens-ink focus:border-amber-500 dark:border-amber-500/60 dark:bg-slate-900 dark:text-slate-100'
                  : 'border-queens-border bg-queens-canvas/60 text-queens-ink focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40 dark:bg-slate-900 dark:focus:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={!activeGroup || sending || !chatText.trim()}
              className="inline-flex items-center justify-center rounded-xl bg-queens-skyDeep px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#234994] disabled:opacity-45"
              aria-label={tr('Invia messaggio', 'Send message')}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
        )}
      </section>

      {/* Modale conferma abbandono gruppo */}
      <ConfirmModal
        open={confirmLeaveOpen}
        onClose={() => setConfirmLeaveOpen(false)}
        title={tr('Abbandona gruppo', 'Leave group')}
        tone="danger"
        loading={leaving}
        confirmLabel={tr('Conferma e abbandona', 'Confirm & leave')}
        onConfirm={handleConfirmLeave}
        message={
          <div>
            <p>
              {tr(
                'Sei sicuro di voler abbandonare il gruppo ',
                'Are you sure you want to leave the group '
              )}
              <strong>{activeGroup?.name}</strong>?{' '}
              {tr(
                'Non vedrai più la sua classifica né la chat finché non verrai invitato nuovamente.',
                'You will no longer see its leaderboard or chat unless you are invited again.'
              )}
            </p>
            {isGroupAdmin &&
              activeGroup &&
              (activeGroup.adminIds?.length ?? 1) <= 1 &&
              activeGroup.memberIds.length > 1 && (
                <p className="mt-2 text-xs text-queens-muted">
                  {tr(
                    "Nota: poiché sei l'unico amministratore rimasto nel gruppo, il ruolo di Amministratore del gruppo passerà automaticamente al partecipante più anziano rimasto.",
                    'Note: since you are the only admin left in this group, the Group Admin role will automatically transfer to the longest-standing remaining member.'
                  )}
                </p>
              )}
          </div>
        }
      />

      {/* Modale conferma eliminazione singolo messaggio o avviso */}
      <ConfirmModal
        open={Boolean(confirmDeleteMsgId)}
        onClose={() => setConfirmDeleteMsgId(null)}
        title={tr('Elimina messaggio', 'Delete message')}
        tone="danger"
        loading={Boolean(deletingMsgId)}
        confirmLabel={tr('Conferma elimina', 'Confirm delete')}
        onConfirm={executeDeleteMessage}
        message={
          <p>
            {tr(
              'Sei sicuro di voler eliminare definitivamente questo messaggio? Nessun partecipante del gruppo potrà più vederlo.',
              'Are you sure you want to permanently delete this message? No group member will be able to see it anymore.'
            )}
          </p>
        }
      />
    </aside>
  );
};
