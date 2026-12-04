import React from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { usePreferences } from '../lib/preferences';
import { formatGamePointsScale } from '../lib/scoring';
import type { Game } from '../types/models';

interface GameToggleBarProps {
  games: Game[];
  selectedGameIds: string[];
  onToggleGame: (gameId: string) => void;
  onSelectAll: () => void;
}

export const GameToggleBar: React.FC<GameToggleBarProps> = ({
  games,
  selectedGameIds,
  onToggleGame,
  onSelectAll,
}) => {
  const { isDark, tr } = usePreferences();
  const allSelected =
    games.length > 0 && games.every((g) => selectedGameIds.includes(g.id));

  return (
    <section
      aria-label={tr(
        'Filtra giochi nella Classifica Generale',
        'Filter games in the Overall Leaderboard'
      )}
      className="rounded-2xl border border-queens-border bg-queens-canvas/75 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-queens-ink">
            {tr('Filtra per giochi', 'Filter by games')} ({selectedGameIds.length}/{games.length})
          </h3>
          <p className="text-[11px] text-queens-muted">
            {tr(
              'Attiva o disattiva i giochi per ricalcolare subito podio e classifica parziale.',
              'Toggle games on or off to instantly recalculate the partial podium and leaderboard.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onSelectAll}
          disabled={allSelected}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            allSelected
              ? 'border-queens-border bg-white/70 text-queens-muted cursor-default'
              : 'border-queens-sky bg-queens-skySoft text-queens-skyDeep hover:bg-queens-sky/40'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{tr('Seleziona tutto', 'Select all')}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {games.map((game) => {
          const active = selectedGameIds.includes(game.id);
          return (
            <button
              key={game.id}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => onToggleGame(game.id)}
              className={`inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? 'bg-white text-queens-ink shadow-sm'
                  : 'border-queens-border bg-slate-100/80 text-queens-muted opacity-65 hover:opacity-90'
              }`}
              style={
                active
                  ? {
                      borderColor: game.accentColor,
                      boxShadow: `0 0 0 1px ${game.accentColor}55`,
                    }
                  : undefined
              }
            >
              <img
                src={game.iconUrl}
                alt=""
                className={`h-5 w-5 rounded object-cover ${active ? '' : 'grayscale'}`}
              />
              <span>{game.name}</span>
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-queens-ink"
                style={{
                  backgroundColor: active
                    ? `${game.accentColor}55`
                    : isDark
                    ? 'rgba(71, 85, 105, 0.7)'
                    : '#E2E8F0',
                }}
              >
                {formatGamePointsScale(game.pointsPerWin)}
              </span>
              {active && <Check className="h-3.5 w-3.5 text-queens-sageDeep" />}
            </button>
          );
        })}
      </div>
    </section>
  );
};
