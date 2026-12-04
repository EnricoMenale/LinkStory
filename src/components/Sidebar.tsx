import React from 'react';
import { Trophy } from 'lucide-react';
import { usePreferences } from '../lib/preferences';
import { formatGamePointsScale } from '../lib/scoring';
import type { Game } from '../types/models';

interface SidebarProps {
  games: Game[];
  activeView: 'overall' | string;
  onSelectView: (view: 'overall' | string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  games,
  activeView,
  onSelectView,
}) => {
  const { tr } = usePreferences();

  return (
    <aside
      aria-label={tr('Navigazione giochi', 'Games navigation')}
      className="flex flex-col rounded-2xl border border-queens-border bg-white p-3 shadow-card"
    >
      <p className="px-2.5 pb-2 pt-1 text-[11px] font-bold uppercase tracking-wider text-queens-muted">
        {tr('Classifiche', 'Leaderboards')}
      </p>

      <nav className="space-y-1">
        {/* Prima voce: Classifica Generale */}
        <button
          type="button"
          onClick={() => onSelectView('overall')}
          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-all ${
            activeView === 'overall'
              ? 'bg-queens-skySoft text-queens-skyDeep border border-queens-sky/70 shadow-sm'
              : 'text-queens-ink hover:bg-queens-canvas border border-transparent'
          }`}
        >
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              activeView === 'overall'
                ? 'bg-queens-sky/50 text-queens-skyDeep'
                : 'bg-queens-lemonSoft text-queens-lemonDeep'
            }`}
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate">
              {tr('Classifica Generale', 'Overall Leaderboard')}
            </div>
            <div className="text-[11px] font-normal text-queens-muted">
              {tr('Somma ponderata', 'Weighted total')}
            </div>
          </div>
        </button>

        <div className="my-2 border-t border-queens-border" />

        <p className="px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-queens-muted">
          {tr('Singoli Giochi', 'Individual Games')} ({games.length})
        </p>

        {games.map((game) => {
          const isActive = activeView === game.id;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectView(game.id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition-all border ${
                isActive
                  ? 'bg-queens-canvas text-queens-ink shadow-sm'
                  : 'border-transparent text-queens-ink hover:bg-queens-canvas/80'
              }`}
              style={
                isActive
                  ? {
                      borderColor: game.accentColor,
                      backgroundColor: `${game.accentColor}26`,
                    }
                  : undefined
              }
            >
              <img
                src={game.iconUrl}
                alt={game.name}
                className="h-8 w-8 shrink-0 rounded-lg border border-queens-border bg-white object-cover"
              />
              <span className="min-w-0 flex-1 truncate">{game.name}</span>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-queens-ink border border-black/5"
                style={{ backgroundColor: `${game.accentColor}55` }}
                title={`1st: ${3 * game.pointsPerWin} pt · 2nd: ${2 * game.pointsPerWin} pt · 3rd: ${game.pointsPerWin} pt`}
              >
                {formatGamePointsScale(game.pointsPerWin)}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};
