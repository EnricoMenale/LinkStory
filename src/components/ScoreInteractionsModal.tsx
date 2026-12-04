import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { Modal } from './Modal';
import { REACTION_EMOJIS } from '../lib/constants';
import { usePreferences } from '../lib/preferences';
import { formatPointsLabel } from '../lib/scoring';
import { sanitizePlainText } from '../lib/validation';
import type {
  LeaderboardRow,
  ScoreComment,
  ScoreReaction,
  User,
} from '../types/models';

interface ScoreInteractionsModalProps {
  open: boolean;
  onClose: () => void;
  row: LeaderboardRow | null;
  sectionLabel: string;
  currentUser: User;
  reactions: ScoreReaction[];
  comments: ScoreComment[];
  onToggleReaction: (targetUserId: string, emoji: string) => Promise<void>;
  onAddComment: (targetUserId: string, message: string) => Promise<void>;
}

function formatDateTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const ScoreInteractionsModal: React.FC<ScoreInteractionsModalProps> = ({
  open,
  onClose,
  row,
  sectionLabel,
  currentUser,
  reactions,
  comments,
  onToggleReaction,
  onAddComment,
}) => {
  const { lang, tr } = usePreferences();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!row) return null;

  const locale = lang === 'en' ? 'en-US' : 'it-IT';

  const groupedReactions = REACTION_EMOJIS.map((emoji) => {
    const items = reactions.filter((r) => r.emoji === emoji);
    return {
      emoji,
      items,
      userReacted: items.some((r) => r.userId === currentUser.id),
    };
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = sanitizePlainText(text, 400);
    if (!check.valid || !check.text) {
      setError(
        check.error ?? tr('Scrivi un messaggio valido.', 'Write a valid message.')
      );
      return;
    }

    setSubmitting(true);
    try {
      await onAddComment(row.user.id, check.text);
      setText('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Errore durante l'invio.", 'Error sending comment.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${row.fullName} — ${formatPointsLabel(row.points)}`}
      subtitle={`${tr('Reazioni e commenti', 'Reactions & comments')} · ${sectionLabel}`}
      maxWidthClass="max-w-lg"
    >
      {/* Barra rapida reazioni */}
      <div className="mb-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-queens-muted">
          {tr('Reazioni al punteggio', 'Score reactions')}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {groupedReactions.map(({ emoji, items, userReacted }) => (
            <button
              key={emoji}
              type="button"
              onClick={() => onToggleReaction(row.user.id, emoji)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                userReacted
                  ? 'border-queens-skyDeep bg-queens-skySoft text-queens-skyDeep'
                  : 'border-queens-border bg-queens-canvas text-queens-ink hover:border-queens-sky'
              }`}
            >
              <span>{emoji}</span>
              <span>{items.length}</span>
            </button>
          ))}
        </div>

        {/* Chi ha reagito */}
        {reactions.length > 0 && (
          <div className="mt-2.5 rounded-xl bg-queens-canvas/80 p-2.5 text-xs text-queens-muted space-y-1 border border-queens-border/70">
            {groupedReactions
              .filter((g) => g.items.length > 0)
              .map((g) => (
                <div key={g.emoji} className="flex items-start gap-2">
                  <span>{g.emoji}</span>
                  <span className="text-queens-ink">
                    {g.items.map((i) => i.userFullName).join(', ')}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Lista commenti */}
      <div className="mb-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-queens-muted">
          {tr('Messaggi', 'Comments')} ({comments.length})
        </p>
        <div className="max-h-56 space-y-2 overflow-y-auto ls-scroll pr-1">
          {comments.length === 0 ? (
            <p className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-3 py-4 text-center text-xs text-queens-muted">
              {tr(
                'Nessun messaggio ancora. Scrivi il primo commento su questo punteggio!',
                'No comments yet. Be the first to comment on this score!'
              )}
            </p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-queens-border bg-queens-canvas/70 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-queens-ink">{c.userFullName}</span>
                  <span className="text-queens-muted">
                    {formatDateTime(c.createdAt, locale)}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-xs text-queens-ink">
                  {c.message}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Nuovo commento */}
      <form onSubmit={handleSubmit} className="space-y-2">
        {error && (
          <p className="text-xs font-medium text-queens-coralDeep">{error}</p>
        )}
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={400}
            placeholder={tr(
              'Scrivi un messaggio su questo punteggio...',
              'Write a comment on this score...'
            )}
            className="flex-1 rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-xs text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
          />
          <button
            type="submit"
            disabled={submitting || !text.trim()}
            className="inline-flex items-center gap-1 rounded-xl bg-queens-skyDeep px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#234994] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{tr('Invia', 'Send')}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
