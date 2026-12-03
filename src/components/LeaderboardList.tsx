import React, { useState } from 'react';
import { Check, Crown, MessageCircle, Minus, Pencil, X } from 'lucide-react';
import { REACTION_EMOJIS } from '../lib/constants';
import { formatPointsLabel, formatWinsLabel } from '../lib/scoring';
import type {
  Game,
  LeaderboardRow,
  ScoreComment,
  ScoreReaction,
  User,
} from '../types/models';

interface LeaderboardListProps {
  rows: LeaderboardRow[];
  activeGame: Game | null; // null = Classifica Generale
  currentUser: User;
  groupAdminIds?: string[];
  canEditScores: boolean;
  reactions: ScoreReaction[];
  comments: ScoreComment[];
  onAwardWin: (targetUserId: string, deltaWins: number) => Promise<void>;
  onManualScore: (targetUserId: string, points: number) => Promise<void>;
  onToggleReaction: (targetUserId: string, emoji: string) => Promise<void>;
  onOpenInteractions: (row: LeaderboardRow) => void;
}

export const LeaderboardList: React.FC<LeaderboardListProps> = ({
  rows,
  activeGame,
  currentUser,
  groupAdminIds,
  canEditScores,
  reactions,
  comments,
  onAwardWin,
  onManualScore,
  onToggleReaction,
  onOpenInteractions,
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState<string>('');

  const contextGameId = activeGame ? activeGame.id : 'overall';
  const barColor = activeGame ? activeGame.accentColor : '#9CBCF8';

  const handleAward = async (userId: string, delta: number) => {
    const key = `${userId}-${delta}`;
    setBusyKey(key);
    try {
      await onAwardWin(userId, delta);
    } finally {
      setBusyKey(null);
    }
  };

  const startManualEdit = (row: LeaderboardRow) => {
    setEditingUserId(row.user.id);
    setManualValue(String(row.points));
  };

  const saveManualEdit = async (userId: string) => {
    const parsed = Number.parseInt(manualValue, 10);
    if (Number.isNaN(parsed) || parsed < 0) return;
    setBusyKey(`${userId}-manual`);
    try {
      await onManualScore(userId, parsed);
      setEditingUserId(null);
    } finally {
      setBusyKey(null);
    }
  };

  if (rows.length === 0) {
    return null;
  }

  return (
    <section aria-label="Classifica dettagliata" className="space-y-3">
      {rows.map((row) => {
        const rowReactions = reactions.filter(
          (r) => r.gameId === contextGameId && r.targetUserId === row.user.id
        );
        const rowComments = comments.filter(
          (c) => c.gameId === contextGameId && c.targetUserId === row.user.id
        );

        const emojiCounts = REACTION_EMOJIS.map((emoji) => {
          const matching = rowReactions.filter((r) => r.emoji === emoji);
          return {
            emoji,
            count: matching.length,
            userReacted: matching.some((r) => r.userId === currentUser.id),
          };
        });

        const activeEmojis = emojiCounts.filter((e) => e.count > 0);
        const isEditing = editingUserId === row.user.id;
        const isRowGroupAdmin = Boolean(groupAdminIds?.includes(row.user.id));

        return (
          <div
            key={row.user.id}
            className="rounded-2xl border border-queens-border bg-white p-3.5 sm:p-4 shadow-sm transition hover:border-queens-sky/70"
          >
            {/* Riga superiore: Posizione + Nome Cognome + Punteggio */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                    row.rank === 1
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : row.rank === 2
                      ? 'bg-slate-100 text-slate-700 border border-slate-300'
                      : row.rank === 3
                      ? 'bg-orange-50 text-orange-800 border border-orange-200'
                      : 'bg-queens-canvas text-queens-muted border border-queens-border'
                  }`}
                >
                  {row.rank}
                </span>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-queens-ink">
                      {row.fullName}
                    </span>
                    {row.user.id === currentUser.id && (
                      <span className="rounded-full bg-queens-skySoft px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep">
                        Tu
                      </span>
                    )}
                    {isRowGroupAdmin && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                        title="Amministratore del gruppo"
                      >
                        <Crown className="h-2.5 w-2.5" />
                        Admin gruppo
                      </span>
                    )}
                  </div>
                  {activeGame && (
                    <p className="text-[11px] text-queens-muted">
                      {formatWinsLabel(row.wins)} · {activeGame.pointsPerWin} pt/vittoria
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-xl bg-queens-canvas px-3 py-1 text-sm font-extrabold text-queens-ink border border-queens-border">
                  {formatPointsLabel(row.points)}
                </span>
              </div>
            </div>

            {/* Barra orizzontale proporzionale anti-overflow (contenitore 100% fisso) */}
            <div className="mt-3 w-full overflow-hidden rounded-full bg-queens-canvas h-3 border border-queens-border/80">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${row.barWidthPercent}%`,
                  backgroundColor: barColor,
                }}
                aria-label={`Barra punteggio ${row.fullName}: ${row.points} punti`}
              />
            </div>

            {/* Controlli Rapidi Punteggi: visibili all'Admin del gruppo o a un membro temporaneamente autorizzato */}
            {canEditScores && activeGame && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-queens-border/70 pt-2.5">
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => handleAward(row.user.id, 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sage bg-queens-sageSoft px-3 py-1.5 text-xs font-bold text-queens-sageDeep transition hover:bg-queens-sage/50 disabled:opacity-50"
                >
                  <span>🏆 +1 Vittoria (+{activeGame.pointsPerWin} pt)</span>
                </button>

                <button
                  type="button"
                  disabled={busyKey !== null || row.points === 0}
                  onClick={() => handleAward(row.user.id, -1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-queens-canvas px-2.5 py-1.5 text-xs font-semibold text-queens-muted transition hover:border-queens-coral/50 hover:bg-queens-coralSoft hover:text-queens-coralDeep disabled:opacity-40"
                  title={`Rimuovi ${activeGame.pointsPerWin} pt`}
                >
                  <Minus className="h-3 w-3" />
                  <span>{activeGame.pointsPerWin} pt</span>
                </button>

                {!isEditing ? (
                  <button
                    type="button"
                    onClick={() => startManualEdit(row)}
                    className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-white px-2.5 py-1.5 text-xs font-semibold text-queens-muted transition hover:border-queens-sky hover:text-queens-skyDeep"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Modifica</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sky bg-queens-skySoft/60 px-2 py-1">
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      className="w-16 rounded-lg border border-queens-border bg-white px-2 py-0.5 text-xs font-bold text-queens-ink outline-none"
                      aria-label={`Modifica punteggio manuale di ${row.fullName}`}
                    />
                    <button
                      type="button"
                      onClick={() => saveManualEdit(row.user.id)}
                      className="rounded-lg bg-queens-sageDeep p-1 text-white hover:opacity-90"
                      title="Salva punteggio"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUserId(null)}
                      className="rounded-lg bg-slate-200 p-1 text-slate-700 hover:bg-slate-300"
                      title="Annulla"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Reazioni Emoji + Pop-Up Commenti */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-queens-border/60 pt-2.5">
              <div className="flex flex-wrap items-center gap-1">
                {REACTION_EMOJIS.map((emoji) => {
                  const stat = emojiCounts.find((e) => e.emoji === emoji)!;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => onToggleReaction(row.user.id, emoji)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                        stat.userReacted
                          ? 'border-queens-skyDeep bg-queens-skySoft font-bold text-queens-skyDeep'
                          : stat.count > 0
                          ? 'border-queens-border bg-queens-canvas text-queens-ink hover:border-queens-sky'
                          : 'border-transparent bg-transparent text-queens-muted opacity-70 hover:border-queens-border hover:bg-queens-canvas hover:opacity-100'
                      }`}
                      title={`Reagisci con ${emoji}`}
                    >
                      <span>{emoji}</span>
                      {stat.count > 0 && (
                        <span className="text-[11px]">{stat.count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onOpenInteractions(row)}
                className="inline-flex items-center gap-1.5 rounded-full border border-queens-border bg-queens-canvas px-2.5 py-1 text-xs font-semibold text-queens-muted transition hover:border-queens-sky hover:bg-queens-skySoft hover:text-queens-skyDeep"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>
                  {rowComments.length > 0
                    ? `${rowComments.length} ${
                        rowComments.length === 1 ? 'messaggio' : 'messaggi'
                      }`
                    : activeEmojis.length > 0
                    ? 'Dettagli & commenti'
                    : 'Commenta'}
                </span>
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
};
