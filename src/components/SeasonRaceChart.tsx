import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { usePreferences } from '../lib/preferences';
import {
  formatDayFull,
  formatDayShort,
  type SeasonRaceData,
} from '../lib/analytics';

interface SeasonRaceChartProps {
  raceData: SeasonRaceData;
  sectionLabel: string;
  seasonNumber: number;
}

type RangeFilter = 'all' | '14d' | '7d';

export const SeasonRaceChart: React.FC<SeasonRaceChartProps> = ({
  raceData,
  sectionLabel,
  seasonNumber,
}) => {
  const { lang, tr } = usePreferences();
  const [range, setRange] = useState<RangeFilter>('all');
  const [hiddenUserIds, setHiddenUserIds] = useState<Record<string, boolean>>(
    {}
  );
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const sliced = useMemo(() => {
    const totalDays = raceData.days.length;
    const count =
      range === '7d'
        ? Math.min(7, totalDays)
        : range === '14d'
        ? Math.min(14, totalDays)
        : totalDays;
    const startIdx = Math.max(0, totalDays - count);
    return {
      days: raceData.days.slice(startIdx),
      series: raceData.series.map((s) => ({
        ...s,
        cumulative: s.cumulative.slice(startIdx),
        dailyGain: s.dailyGain.slice(startIdx),
      })),
    };
  }, [raceData, range]);

  const visibleSeries = useMemo(
    () => sliced.series.filter((s) => !hiddenUserIds[s.user.id]),
    [sliced.series, hiddenUserIds]
  );

  const maxPoints = useMemo(() => {
    let m = 0;
    for (const s of visibleSeries) {
      for (const v of s.cumulative) {
        if (v > m) m = v;
      }
    }
    return Math.max(m, 6);
  }, [visibleSeries]);

  const anyPointsAtAll = useMemo(
    () =>
      raceData.series.some(
        (s) => (s.cumulative[s.cumulative.length - 1] ?? 0) > 0
      ),
    [raceData.series]
  );

  const togglePlayer = (userId: string) => {
    setHiddenUserIds((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  if (!anyPointsAtAll || sliced.days.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-queens-border bg-queens-canvas/60 px-6 py-10 text-center">
        <TrendingUp className="mx-auto h-7 w-7 text-queens-skyDeep" />
        <p className="mt-2 text-sm font-bold text-queens-ink">
          {tr(
            'La curva della stagione apparirà al primo punteggio registrato',
            'The season race chart will appear once the first score is recorded'
          )}
        </p>
        <p className="mt-1 text-xs text-queens-muted">
          {tr(
            'Qui potrai seguire giorno per giorno fughe, sorpassi e sprint dell’ultima settimana.',
            'Track breakaways, overtakes, and final-week sprints day by day here.'
          )}
        </p>
      </div>
    );
  }

  const width = 760;
  const height = 310;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const nDays = sliced.days.length;

  const getX = (dayIdx: number) =>
    nDays <= 1 ? padLeft + plotW / 2 : padLeft + (dayIdx / (nDays - 1)) * plotW;

  const getY = (val: number) =>
    padTop + plotH - (Math.max(0, val) / maxPoints) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxPoints * r));
  const uniqueYTicks = Array.from(new Set(yTicks));

  const xLabelStep = Math.max(1, Math.ceil(nDays / 8));
  const activeDayIdx =
    hoverIdx !== null && hoverIdx < nDays ? hoverIdx : nDays - 1;

  const dayRanking = [...visibleSeries]
    .map((s) => ({
      user: s.user,
      fullName: s.fullName,
      color: s.color,
      pts: s.cumulative[activeDayIdx] ?? 0,
      gain: s.dailyGain[activeDayIdx] ?? 0,
    }))
    .sort((a, b) => b.pts - a.pts);

  return (
    <section
      aria-label={tr('Curva della stagione', 'Season Race Chart')}
      className="space-y-4"
    >
      {/* Barra superiore: Titolo + Filtro temporale */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-queens-border bg-queens-canvas/65 px-4 py-3">
        <div>
          <h3 className="text-sm font-extrabold text-queens-ink">
            {tr(
              `Curva della Stagione ${seasonNumber} — ${sectionLabel}`,
              `Season ${seasonNumber} Race Chart — ${sectionLabel}`
            )}
          </h3>
          <p className="text-[11px] text-queens-muted">
            {tr(
              'Passa il cursore o tocca un giorno sul grafico per confrontare sorpassi e punti guadagnati.',
              'Hover or tap any day on the chart to inspect overtakes and daily gains.'
            )}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-queens-border bg-white p-0.5 text-xs font-bold">
          {(
            [
              ['all', tr('Tutta la stagione', 'Full season')],
              ['14d', tr('Ultimi 14 gg', 'Last 14d')],
              ['7d', tr('Ultimi 7 gg', 'Last 7d')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setRange(key);
                setHoverIdx(null);
              }}
              className={`rounded-lg px-2.5 py-1 transition ${
                range === key
                  ? 'bg-queens-skySoft text-queens-skyDeep'
                  : 'text-queens-muted hover:text-queens-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filtro giocatori interattivo */}
      <div className="flex flex-wrap items-center gap-1.5">
        {sliced.series.map((s) => {
          const isHidden = Boolean(hiddenUserIds[s.user.id]);
          const latestPts = s.cumulative[s.cumulative.length - 1] ?? 0;
          return (
            <button
              key={s.user.id}
              type="button"
              onClick={() => togglePlayer(s.user.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition ${
                isHidden
                  ? 'border-queens-border bg-queens-canvas/50 text-queens-muted opacity-50'
                  : 'border-queens-border bg-white text-queens-ink shadow-sm'
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span className="truncate max-w-[130px]">{s.fullName}</span>
              <span className="text-[11px] text-queens-muted">
                {latestPts} pt
              </span>
            </button>
          );
        })}
      </div>

      {/* Grafico SVG Lineare Interattivo */}
      <div className="rounded-2xl border border-queens-border bg-white p-3 sm:p-4 shadow-sm">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Linee orizzontali asse Y */}
          {uniqueYTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-queens-border"
                  strokeWidth={1}
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                />
                <text
                  x={padLeft - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-queens-muted text-[11px] font-semibold"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Etichette date asse X */}
          {sliced.days.map((day, idx) => {
            if (idx % xLabelStep !== 0 && idx !== nDays - 1) return null;
            return (
              <text
                key={`x-${day}`}
                x={getX(idx)}
                y={height - 10}
                textAnchor="middle"
                className="fill-queens-muted text-[10px] font-semibold"
              >
                {formatDayShort(day, lang)}
              </text>
            );
          })}

          {/* Linea verticale giorno selezionato/hover */}
          <line
            x1={getX(activeDayIdx)}
            y1={padTop}
            x2={getX(activeDayIdx)}
            y2={padTop + plotH}
            stroke="currentColor"
            className="text-queens-skyDeep/50"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />

          {/* Curve giocatori */}
          {visibleSeries.map((s) => {
            const pathD = s.cumulative
              .map(
                (val, idx) =>
                  `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(
                    val
                  ).toFixed(1)}`
              )
              .join(' ');
            const activeVal = s.cumulative[activeDayIdx] ?? 0;

            return (
              <g key={`line-${s.user.id}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {nDays <= 35 &&
                  s.cumulative.map((val, idx) => (
                    <circle
                      key={`pt-${s.user.id}-${idx}`}
                      cx={getX(idx)}
                      cy={getY(val)}
                      r={idx === activeDayIdx ? 4.8 : 2.5}
                      fill={s.color}
                    />
                  ))}
                {nDays > 35 && (
                  <circle
                    cx={getX(activeDayIdx)}
                    cy={getY(activeVal)}
                    r={5}
                    fill={s.color}
                  />
                )}
              </g>
            );
          })}

          {/* Colonne trasparenti hover/touch per ogni giorno */}
          {sliced.days.map((day, idx) => {
            const colW = nDays <= 1 ? plotW : plotW / nDays;
            const xStart =
              nDays <= 1
                ? padLeft
                : Math.max(padLeft, getX(idx) - colW / 2);
            return (
              <rect
                key={`hit-${day}`}
                x={xStart}
                y={padTop}
                width={colW}
                height={plotH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>

        {/* Riepilogo giornata selezionata */}
        <div className="mt-3 rounded-xl border border-queens-border bg-queens-canvas/70 px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-extrabold text-queens-ink">
              {tr('Situazione al', 'Standings on')}{' '}
              {formatDayFull(sliced.days[activeDayIdx], lang)}
            </span>
            <span className="text-[11px] text-queens-muted">
              {tr(
                `Giorno ${activeDayIdx + 1} di ${nDays}`,
                `Day ${activeDayIdx + 1} of ${nDays}`
              )}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {dayRanking.map((item, rankIdx) => (
              <span
                key={`snap-${item.user.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-queens-border bg-white px-2.5 py-1 text-xs font-semibold text-queens-ink"
              >
                <span className="text-[10px] font-extrabold text-queens-muted">
                  #{rankIdx + 1}
                </span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.fullName}:</span>
                <strong>{item.pts} pt</strong>
                {item.gain > 0 && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    (+{item.gain})
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
