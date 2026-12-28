import React from 'react';
import { usePreferences } from '../lib/preferences';
import type { PlayerRadarProfile } from '../lib/analytics';

interface PlayerRadarChartProps {
  primary: PlayerRadarProfile;
  secondary?: PlayerRadarProfile | null;
  primaryColor?: string;
  secondaryColor?: string;
  size?: number;
}

export const PlayerRadarChart: React.FC<PlayerRadarChartProps> = ({
  primary,
  secondary = null,
  primaryColor = '#3B82F6',
  secondaryColor = '#F59E0B',
  size = 250,
}) => {
  const { tr } = usePreferences();
  const axes = primary.axes;
  const count = axes.length;

  if (count < 3) {
    return (
      <div className="rounded-xl border border-dashed border-queens-border bg-queens-canvas/60 px-4 py-5 text-center text-xs text-queens-muted">
        {tr(
          'Servono almeno 3 giochi attivi per generare il grafico radar.',
          'At least 3 active games are needed to render the radar chart.'
        )}
      </div>
    );
  }

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.33;
  const labelRadius = size * 0.45;
  const levels = [0.25, 0.5, 0.75, 1];

  const getPoint = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return {
      x: cx + radius * ratio * Math.cos(angle),
      y: cy + radius * ratio * Math.sin(angle),
    };
  };

  const getLabelPoint = (index: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return {
      x: cx + labelRadius * Math.cos(angle),
      y: cy + labelRadius * Math.sin(angle),
    };
  };

  const buildPolygonPoints = (profile: PlayerRadarProfile) =>
    profile.axes
      .map((ax, idx) => {
        // Garantisce un minimo visibile (8%) se il giocatore ha 0 punti, per mostrare il vertice
        const ratio = ax.points > 0 ? Math.max(0.12, ax.normalized / 100) : 0.06;
        const pt = getPoint(idx, ratio);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[270px] overflow-visible select-none"
        role="img"
        aria-label={tr(
          `Grafico radar punti di forza di ${primary.fullName}`,
          `Strengths radar chart for ${primary.fullName}`
        )}
      >
        {/* Griglia concentrica poligonale */}
        {levels.map((lvl) => {
          const pts = axes
            .map((_, idx) => {
              const p = getPoint(idx, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={`grid-${lvl}`}
              points={pts}
              fill="none"
              stroke="currentColor"
              className="text-queens-border"
              strokeWidth={lvl === 1 ? 1.4 : 1}
              strokeDasharray={lvl === 1 ? undefined : '3 3'}
            />
          );
        })}

        {/* Raggi dal centro ai vertici */}
        {axes.map((ax, idx) => {
          const outer = getPoint(idx, 1);
          return (
            <line
              key={`ray-${ax.game.id}`}
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="currentColor"
              className="text-queens-border"
              strokeWidth={1}
            />
          );
        })}

        {/* Secondo giocatore (in modalità Testa a Testa) */}
        {secondary && (
          <>
            <polygon
              points={buildPolygonPoints(secondary)}
              fill={secondaryColor}
              fillOpacity={0.22}
              stroke={secondaryColor}
              strokeWidth={2.2}
              strokeLinejoin="round"
            />
            {secondary.axes.map((ax, idx) => {
              const ratio =
                ax.points > 0 ? Math.max(0.12, ax.normalized / 100) : 0.06;
              const pt = getPoint(idx, ratio);
              return (
                <circle
                  key={`sec-dot-${ax.game.id}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.2}
                  fill={secondaryColor}
                />
              );
            })}
          </>
        )}

        {/* Primo giocatore */}
        <polygon
          points={buildPolygonPoints(primary)}
          fill={primaryColor}
          fillOpacity={0.26}
          stroke={primaryColor}
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
        {primary.axes.map((ax, idx) => {
          const ratio =
            ax.points > 0 ? Math.max(0.12, ax.normalized / 100) : 0.06;
          const pt = getPoint(idx, ratio);
          return (
            <circle
              key={`pri-dot-${ax.game.id}`}
              cx={pt.x}
              cy={pt.y}
              r={3.6}
              fill={primaryColor}
            />
          );
        })}

        {/* Etichette vertici giochi */}
        {axes.map((ax, idx) => {
          const lp = getLabelPoint(idx);
          const anchor =
            Math.abs(lp.x - cx) < 10
              ? 'middle'
              : lp.x > cx
              ? 'start'
              : 'end';
          return (
            <text
              key={`lbl-${ax.game.id}`}
              x={lp.x}
              y={lp.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className="fill-queens-ink text-[10px] font-extrabold"
            >
              {ax.game.name}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
