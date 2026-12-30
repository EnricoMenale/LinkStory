import React, { useMemo, useState } from 'react';
import { LineChart } from 'lucide-react';
import {
  formatDayFull,
  formatDayShort,
  RACE_CHART_PALETTE,
} from '../lib/analytics';
import { getDisplayName } from '../lib/constants';
import { usePreferences } from '../lib/preferences';
import { formatDurationSeconds, getPlayableMembers } from '../lib/scoring';
import type { Game, GameTimeEntry, User } from '../types/models';

interface SpeedCartesianChartProps {
  members: User[];
  timeEntries: GameTimeEntry[];
  activeGame: Game | null;
}

export const SpeedCartesianChart: React.FC<SpeedCartesianChartProps> = ({
  members,
  timeEntries,
  activeGame,
}) => {
  const { lang, tr } = usePreferences();
  const [hiddenUserIds, setHiddenUserIds] = useState<Record<string, boolean>>(
    {}
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartData = useMemo(() => {
    const playable = getPlayableMembers(members);
    const playableIds = new Set(playable.map((u) => u.id));

    const filtered = timeEntries.filter(
      (t) =>
        t.timeSeconds > 0 &&
        playableIds.has(t.userId) &&
        (!activeGame || t.gameId === activeGame.id)
    );

    if (filtered.length === 0) {
      return { days: [] as string[], series: [], groupAvg: 0, maxSec: 60 };
    }

    const days = Array.from(new Set(filtered.map((t) => t.puzzleDay))).sort();
    const groupAvg = Math.round(
      filtered.reduce((acc, t) => acc + t.timeSeconds, 0) / filtered.length
    );

    const series = playable
      .map((user, idx) => {
        const values: Array<number | null> = days.map((day) => {
          const dayItems = filtered.filter(
            (t) => t.userId === user.id && t.puzzleDay === day
          );
          if (dayItems.length === 0) return null;
          return Math.round(
            dayItems.reduce((acc, x) => acc + x.timeSeconds, 0) /
              dayItems.length
          );
        });
        const hasAny = values.some((v) => v !== null);
        if (!hasAny) return null;
        return {
          user,
          fullName: getDisplayName(user),
          color: RACE_CHART_PALETTE[idx % RACE_CHART_PALETTE.length],
          values,
        };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    let maxSec = 0;
    for (const s of series) {
      for (const v of s.values) {
        if (v !== null && v > maxSec) maxSec = v;
      }
    }
    const niceMax = Math.max(30, Math.ceil(maxSec / 15) * 15);

    return { days, series, groupAvg, maxSec: niceMax };
  }, [members, timeEntries, activeGame]);

  const visibleSeries = useMemo(
    () => chartData.series.filter((s) => !hiddenUserIds[s.user.id]),
    [chartData.series, hiddenUserIds]
  );

  if (chartData.days.length === 0 || chartData.series.length === 0) {
    return null;
  }

  const width = 740;
  const height = 260;
  const padLeft = 48;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const nDays = chartData.days.length;

  const getX = (dayIdx: number) =>
    nDays <= 1 ? padLeft + plotW / 2 : padLeft + (dayIdx / (nDays - 1)) * plotW;

  const getY = (sec: number) =>
    padTop + plotH - (Math.max(0, sec) / chartData.maxSec) * plotH;

  const yTicks = Array.from(
    new Set([0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(chartData.maxSec * r)))
  );
  const xLabelStep = Math.max(1, Math.ceil(nDays / 7));
  const activeDayIdx =
    hoverIdx !== null && hoverIdx < nDays ? hoverIdx : nDays - 1;

  const dayRanking = visibleSeries
    .map((s) => ({
      user: s.user,
      fullName: s.fullName,
      color: s.color,
      sec: s.values[activeDayIdx],
    }))
    .filter((item): item is { user: User; fullName: string; color: string; sec: number } => item.sec !== null)
    .sort((a, b) => a.sec - b.sec);

  return (
    <div
      aria-label={tr(
        'Grafico cartesiano andamento tempi',
        'Cartesian chart of completion times'
      )}
      className="space-y-3 rounded-xl border border-queens-border bg-queens-canvas/55 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <LineChart className="h-4 w-4 text-queens-skyDeep" />
          <p className="text-xs font-extrabold text-queens-ink">
            {activeGame
              ? tr(
                  `Grafico Tempi Giornalieri · ${activeGame.name}`,
                  `Daily Times Chart · ${activeGame.name}`
                )
              : tr(
                  'Grafico Andamento Tempo Medio Giornaliero',
                  'Daily Average Solve Time Chart'
                )}
          </p>
        </div>
        <span className="text-[11px] font-semibold text-queens-muted">
          {tr(
            'In basso = più veloce · Linea tratteggiata = media gruppo',
            'Lower = faster · Dashed line = group average'
          )}
        </span>
      </div>

      {/* Legenda interattiva giocatori */}
      <div className="flex flex-wrap items-center gap-1.5">
        {chartData.series.map((s) => {
          const isHidden = Boolean(hiddenUserIds[s.user.id]);
          return (
            <button
              key={`tc-leg-${s.user.id}`}
              type="button"
              onClick={() =>
                setHiddenUserIds((prev) => ({
                  ...prev,
                  [s.user.id]: !prev[s.user.id],
                }))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                isHidden
                  ? 'border-queens-border bg-queens-canvas text-queens-muted opacity-50'
                  : 'border-queens-border bg-white text-queens-ink shadow-sm'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.fullName}</span>
            </button>
          );
        })}
      </div>

      {/* Piano Cartesiano SVG */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[460px] select-none"
          role="img"
          aria-label={tr(
            'Grafico cartesiano dei tempi in minuti e secondi',
            'Cartesian chart of completion times in minutes and seconds'
          )}
        >
          {/* Griglia orizzontale & etichette asse Y (m:ss) */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={`yt-${tick}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.12}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  opacity={0.65}
                >
                  {formatDurationSeconds(tick)}
                </text>
              </g>
            );
          })}

          {/* Assi cartesiani X e Y */}
          <line
            x1={padLeft}
            y1={padTop}
            x2={padLeft}
            y2={padTop + plotH}
            stroke="currentColor"
            strokeOpacity={0.3}
            strokeWidth={1.2}
          />
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="currentColor"
            strokeOpacity={0.3}
            strokeWidth={1.2}
          />

          {/* Linea tratteggiata Media Gruppo */}
          {chartData.groupAvg > 0 && (
            <g>
              <line
                x1={padLeft}
                y1={getY(chartData.groupAvg)}
                x2={width - padRight}
                y2={getY(chartData.groupAvg)}
                stroke="#F59E0B"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                strokeOpacity={0.85}
              />
              <text
                x={width - padRight - 4}
                y={Math.max(padTop + 10, getY(chartData.groupAvg) - 5)}
                textAnchor="end"
                fontSize="10"
                fontWeight="700"
                fill="#D97706"
              >
                {tr('Media', 'Avg')} {formatDurationSeconds(chartData.groupAvg)}
              </text>
            </g>
          )}

          {/* Linea verticale giorno selezionato */}
          <line
            x1={getX(activeDayIdx)}
            y1={padTop}
            x2={getX(activeDayIdx)}
            y2={padTop + plotH}
            stroke="currentColor"
            strokeOpacity={0.2}
            strokeDasharray="3 3"
          />

          {/* Curve & Punti per giocatore */}
          {visibleSeries.map((s) => {
            const pts = s.values
              .map((v, idx) => (v !== null ? { idx, v } : null))
              .filter((p): p is { idx: number; v: number } => p !== null);

            const pathD = pts
              .map(
                (p, i) =>
                  `${i === 0 ? 'M' : 'L'} ${getX(p.idx).toFixed(1)} ${getY(
                    p.v
                  ).toFixed(1)}`
              )
              .join(' ');

            return (
              <g key={`tc-line-${s.user.id}`}>
                {pts.length >= 2 && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((p) => (
                  <circle
                    key={`pt-${s.user.id}-${p.idx}`}
                    cx={getX(p.idx)}
                    cy={getY(p.v)}
                    r={p.idx === activeDayIdx ? 5 : 3.5}
                    fill={s.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                ))}
              </g>
            );
          })}

          {/* Etichette asse X (giorni) + zone interattive */}
          {chartData.days.map((day, idx) => {
            const x = getX(idx);
            const showLabel =
              idx === 0 || idx === nDays - 1 || idx % xLabelStep === 0;
            const hitW = nDays <= 1 ? plotW : plotW / Math.max(1, nDays - 1);
            return (
              <g key={`xt-${day}`}>
                {showLabel && (
                  <text
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill="currentColor"
                    opacity={0.7}
                  >
                    {formatDayShort(day, lang)}
                  </text>
                )}
                <rect
                  x={x - hitW / 2}
                  y={padTop}
                  width={hitW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onClick={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Riepilogo tempi del giorno selezionato */}
      {dayRanking.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-queens-border/70 pt-2 text-[11px]">
          <span className="font-extrabold text-queens-ink">
            {formatDayFull(chartData.days[activeDayIdx], lang)}:
          </span>
          {dayRanking.map((item, idx) => (
            <span
              key={`day-r-${item.user.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-queens-border bg-white px-2 py-0.5 font-bold text-queens-ink"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>
                {idx + 1}° {item.fullName}: {formatDurationSeconds(item.sec)}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
