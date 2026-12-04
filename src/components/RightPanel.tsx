import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  Crown,
  KeyRound,
  LogOut,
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
import { Modal } from './Modal';
import { isGroupAdminUser } from '../lib/constants';
import { getPlayableMembers } from '../lib/scoring';
import { sanitizePlainText } from '../lib/validation';
import type { ChatMessage, Group, ScoreEditGrant, User } from '../types/models';

const CHAT_EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minuti

interface RightPanelProps {
  currentUser: User;
  groups: Group[];
  activeGroup: Group | null;
  messages: ChatMessage[];
  scoreGrants: ScoreEditGrant[];
  nowMs: number;
  onSelectGroup: (groupId: string) => void;
  onOpenCreateGroup: () => void;
  onOpenManageMembers: () => void;
  onLeaveGroup: (groupId: string) => Promise<void>;
  onSendMessage: (message: string) => Promise<void>;
  onEditMessage: (messageId: string, newMessage: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onRequestScorePermission: () => Promise<void>;
  onRespondScoreRequest: (
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ) => Promise<void>;
}

function formatTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('it-IT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatHourMinute(iso: string): string {
  try {
    return new Intl.DateTimeFormat('it-IT', {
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
  const [chatText, setChatText] = useState('');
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

  // Tendina "Elimina" visibile solo agli amministratori del gruppo
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, activeGroup?.id]);

  const isGroupAdmin = isGroupAdminUser(activeGroup, currentUser.id);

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
      'La chat accetta solo messaggi di testo: foto, video, audio e allegati non sono consentiti.'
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
      setChatWarning(check.error ?? 'Inserisci un messaggio di testo valido.');
      return;
    }

    setSending(true);
    try {
      await onSendMessage(check.text);
      setChatText('');
    } catch (err) {
      setChatWarning(
        err instanceof Error ? err.message : 'Impossibile inviare il messaggio.'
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
      setChatWarning(check.error ?? 'Inserisci un messaggio di testo valido.');
      return;
    }
    setSavingEdit(true);
    try {
      await onEditMessage(messageId, check.text);
      setEditingMsgId(null);
      setEditingText('');
    } catch (err) {
      setChatWarning(
        err instanceof Error ? err.message : 'Impossibile modificare il messaggio.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setChatWarning(null);
    setOpenMenuMsgId(null);
    setDeletingMsgId(messageId);
    try {
      await onDeleteMessage(messageId);
    } catch (err) {
      setChatWarning(
        err instanceof Error ? err.message : 'Impossibile eliminare il messaggio.'
      );
    } finally {
      setDeletingMsgId(null);
    }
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
          title="Opzioni messaggio"
          aria-label="Opzioni messaggio"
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
              onClick={() => void handleDeleteMessage(msgId)}
              className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft/80 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3 shrink-0" />
              <span>Elimina</span>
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
        err instanceof Error ? err.message : 'Impossibile inviare la richiesta.'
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
        err instanceof Error ? err.message : 'Operazione non riuscita.'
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
      aria-label="Gruppi e Chat di gruppo"
      className="flex flex-col gap-4 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-96px)]"
    >
      {/* SEZIONE SUPERIORE: GRUPPI PERSONALI */}
      <section className="flex flex-col rounded-2xl border border-queens-border bg-white p-3.5 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-queens-skyDeep" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-queens-ink">
              I tuoi Gruppi
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenCreateGroup}
            className="inline-flex items-center gap-1 rounded-xl border border-queens-sky bg-queens-skySoft px-2.5 py-1 text-xs font-bold text-queens-skyDeep transition hover:bg-queens-sky/45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Aggiungi Gruppo</span>
          </button>
        </div>

        {groups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/70 px-3 py-4 text-center">
            <p className="text-xs font-semibold text-queens-ink">
              Non fai ancora parte di nessun gruppo
            </p>
            <p className="mt-1 text-[11px] text-queens-muted">
              Clicca su &ldquo;+ Aggiungi Gruppo&rdquo; e invita i tuoi amici (subito o in seguito).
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
                          aria-label="Sei amministratore del gruppo"
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-queens-muted">
                      {playersCount}{' '}
                      {playersCount === 1 ? 'partecipante' : 'partecipanti'}
                    </p>
                  </div>
                  {isActive && (
                    <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep border border-queens-sky/60">
                      Attivo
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
                {isGroupAdmin ? 'Gestisci gruppo' : 'Partecipanti'}
              </span>
            </button>

            {canLeaveActiveGroup && (
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="flex items-center justify-center gap-1 rounded-xl border border-queens-coral/40 bg-queens-coralSoft/70 px-2.5 py-1.5 text-xs font-semibold text-queens-coralDeep transition hover:bg-queens-coralSoft"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Abbandona gruppo</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* SEZIONE INFERIORE: CHAT DI GRUPPO (@username + modifica entro 15 min) */}
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="flex flex-1 min-h-[340px] max-h-[480px] flex-col rounded-2xl border border-queens-border bg-white p-3.5 shadow-card"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-queens-border pb-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <MessageSquareText className="h-4 w-4 shrink-0 text-queens-sageDeep" />
            <div className="min-w-0">
              <h2 className="truncate text-xs font-bold uppercase tracking-wider text-queens-ink">
                Chat del Gruppo
              </h2>
              <p className="truncate text-[11px] text-queens-muted">
                {activeGroup ? activeGroup.name : 'Seleziona un gruppo'} · Solo testo
              </p>
            </div>
          </div>

          {/* Pulsante / Stato permesso temporaneo SOLO per i non-amministratori del gruppo */}
          {activeGroup && !isGroupAdmin && (
            <div>
              {myActiveGrant ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-queens-sage bg-queens-sageSoft px-2.5 py-1 text-[10px] font-bold text-queens-sageDeep">
                  <Clock className="h-3 w-3" />
                  <span>
                    Punteggi attivi fino alle {formatHourMinute(myActiveGrant.expiresAt)}
                  </span>
                </span>
              ) : myPendingRequest ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-900">
                  <Clock className="h-3 w-3" />
                  <span>Richiesta in attesa</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={requestBusy}
                  onClick={() => void handleRequestScoreEdit()}
                  className="inline-flex items-center gap-1 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-2.5 py-1 text-[11px] font-bold text-queens-lavenderDeep transition hover:bg-queens-lavender/40 disabled:opacity-50"
                  title="Invia nella chat una richiesta all'amministratore del gruppo per poter aggiornare temporaneamente i punteggi"
                >
                  <KeyRound className="h-3 w-3" />
                  <span>Richiedi modifica punteggi</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Lista messaggi */}
        <div className="flex-1 space-y-2 overflow-y-auto ls-scroll pr-1">
          {!activeGroup ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-xs text-queens-muted">
              Crea o seleziona un gruppo per visualizzare e scrivere nella chat.
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full items-center justify-center px-4 text-center text-xs text-queens-muted">
              Nessun messaggio ancora in {activeGroup.name}. Rompi il ghiaccio!
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.userId === currentUser.id;
              const authorHandle = `@${msg.username || 'utente'}`;

              if (msg.kind === 'score_notice') {
                return (
                  <div
                    key={msg.id}
                    className="rounded-xl border border-amber-200/90 bg-amber-50/75 px-3 py-2 text-[11px] text-amber-950 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <p className="font-semibold leading-snug break-words">
                          {msg.message}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="text-[10px] text-amber-800/75">
                          {formatTime(msg.createdAt)}
                        </span>
                        {renderAdminMessageMenu(msg.id)}
                      </div>
                    </div>
                  </div>
                );
              }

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
                      </span>
                      <div className="flex items-center gap-1 text-queens-muted">
                        <span>{formatTime(msg.createdAt)}</span>
                        {renderAdminMessageMenu(msg.id)}
                      </div>
                    </div>

                    <p className="mt-1 text-queens-ink font-medium">{msg.message}</p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      {msg.requestStatus === 'pending' && (
                        <>
                          <span className="text-[11px] font-semibold text-amber-800">
                            ⏳ In attesa di approvazione
                          </span>
                          {isGroupAdmin && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={respondingId === msg.id}
                                onClick={() => void handleRespond(msg.id, 'approve')}
                                className="inline-flex items-center gap-1 rounded-lg bg-queens-sageDeep px-2.5 py-1 text-[11px] font-bold text-white transition hover:opacity-90 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                                <span>Approva (15 min)</span>
                              </button>
                              <button
                                type="button"
                                disabled={respondingId === msg.id}
                                onClick={() => void handleRespond(msg.id, 'reject')}
                                className="inline-flex items-center gap-1 rounded-lg border border-queens-coral/50 bg-white px-2.5 py-1 text-[11px] font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft disabled:opacity-50"
                              >
                                <X className="h-3 w-3" />
                                <span>Rifiuta</span>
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
                                ✅ Approvata · valida fino alle{' '}
                                {msg.approvedUntil
                                  ? formatHourMinute(msg.approvedUntil)
                                  : ''}
                              </span>
                              {isGroupAdmin && (
                                <button
                                  type="button"
                                  disabled={respondingId === msg.id}
                                  onClick={() => void handleRespond(msg.id, 'revoke')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-queens-coral/50 bg-white px-2 py-0.5 text-[10px] font-bold text-queens-coralDeep hover:bg-queens-coralSoft disabled:opacity-50"
                                >
                                  <ShieldOff className="h-3 w-3" />
                                  <span>Revoca</span>
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] font-medium text-queens-muted">
                              ⌛ Permesso temporaneo scaduto
                            </span>
                          )}
                        </>
                      )}

                      {msg.requestStatus === 'rejected' && (
                        <span className="text-[11px] font-semibold text-queens-coralDeep">
                          ✕ Richiesta rifiutata dall&apos;amministratore
                        </span>
                      )}

                      {msg.requestStatus === 'revoked' && (
                        <span className="text-[11px] font-medium text-queens-muted">
                          ⊘ Permesso revocato dall&apos;amministratore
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
                      <span className="font-bold text-queens-skyDeep">
                        {authorHandle}
                      </span>
                      <div className="flex items-center gap-1 text-queens-muted">
                        <span>
                          {formatTime(msg.createdAt)}
                          {msg.editedAt ? ' · (modificato)' : ''}
                        </span>
                        {canStillEdit && !isEditingThis && (
                          <button
                            type="button"
                            onClick={() => startEditingMessage(msg)}
                            className="rounded p-0.5 text-queens-muted hover:bg-white/80 hover:text-queens-skyDeep"
                            title="Modifica messaggio (disponibile entro 15 min dall'invio)"
                            aria-label="Modifica messaggio"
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
                          aria-label="Testo messaggio modificato"
                          className="w-full min-w-[160px] rounded-lg border border-queens-sky bg-white px-2 py-1 text-xs text-queens-ink outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingEdit || !editingText.trim()}
                          onClick={() => void submitEditMessage(msg.id)}
                          className="rounded-lg bg-queens-sageDeep p-1 text-white hover:opacity-90 disabled:opacity-50"
                          title="Salva modifica"
                          aria-label="Salva modifica"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingMessage}
                          className="rounded-lg bg-slate-200 p-1 text-slate-700 hover:bg-slate-300"
                          title="Annulla modifica"
                          aria-label="Annulla modifica"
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

        {/* Input testo puro */}
        <form
          onSubmit={handleSend}
          className="mt-2.5 flex gap-2 border-t border-queens-border pt-2.5"
        >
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
              activeGroup
                ? 'Scrivi un messaggio (solo testo)...'
                : 'Seleziona un gruppo...'
            }
            aria-label="Messaggio chat di gruppo"
            className="flex-1 rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-xs text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!activeGroup || sending || !chatText.trim()}
            className="inline-flex items-center justify-center rounded-xl bg-queens-skyDeep px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#234994] disabled:opacity-45"
            aria-label="Invia messaggio"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </section>

      {/* Modale conferma abbandono gruppo */}
      <Modal
        open={confirmLeaveOpen}
        onClose={() => setConfirmLeaveOpen(false)}
        title="Abbandona gruppo"
        subtitle={activeGroup ? `Gruppo: ${activeGroup.name}` : undefined}
      >
        <p className="text-sm text-queens-ink">
          Sei sicuro di voler abbandonare il gruppo{' '}
          <strong>{activeGroup?.name}</strong>? Non vedrai più la sua classifica
          né la chat finché non verrai aggiunto nuovamente.
          {isGroupAdmin &&
            activeGroup &&
            (activeGroup.adminIds?.length ?? 1) <= 1 &&
            activeGroup.memberIds.length > 1 && (
              <span className="mt-2 block text-xs text-queens-muted">
                Nota: poiché sei l&apos;unico amministratore rimasto nel gruppo, il
                ruolo di Amministratore del gruppo passerà automaticamente al
                partecipante più anziano rimasto.
              </span>
            )}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmLeaveOpen(false)}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
          >
            Annulla
          </button>
          <button
            type="button"
            disabled={leaving}
            onClick={handleConfirmLeave}
            className="rounded-xl bg-queens-coralDeep px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {leaving ? 'Uscita...' : 'Conferma e abbandona'}
          </button>
        </div>
      </Modal>
    </aside>
  );
};
