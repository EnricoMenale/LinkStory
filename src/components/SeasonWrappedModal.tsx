import React, { useEffect, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Sparkles,
  X,
} from 'lucide-react';
import { usePreferences } from '../lib/preferences';
import type { SeasonWrappedSummary } from '../lib/analytics';

interface SeasonWrappedModalProps {
  open: boolean;
  onClose: () => void;
  groupName: string;
  wrapped: SeasonWrappedSummary;
}

const SLIDE_GRADIENTS = [
  'from-slate-950 via-indigo-950 to-sky-950',
  'from-slate-950 via-amber-950/90 to-slate-900',
  'from-slate-950 via-purple-950 to-fuchsia-950/80',
  'from-slate-950 via-emerald-950 to-slate-900',
];

export const SeasonWrappedModal: React.FC<SeasonWrappedModalProps> = ({
  open,
  onClose,
  groupName,
  wrapped,
}) => {
  const { lang, tr } = usePreferences();
  const [slide, setSlide] = useState(0);
  const totalSlides = 4;

  useEffect(() => {
    if (open) {
      setSlide(0);
    }
  }, [open, wrapped.seasonNumber]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        setSlide((prev) => Math.min(totalSlides - 1, prev + 1));
      }
      if (e.key === 'ArrowLeft') {
        setSlide((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const statusTag = wrapped.isCompleted
    ? tr(
        `Edizione Ufficiale Conclusa · Stagione ${wrapped.seasonNumber}`,
        `Official Final Edition · Season ${wrapped.seasonNumber}`
      )
    : tr(
        `Anteprima Live · Stagione ${wrapped.seasonNumber}`,
        `Live Preview · Season ${wrapped.seasonNumber}`
      );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Season ${wrapped.seasonNumber} Wrapped`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex w-full max-w-lg flex-col justify-between overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br ${SLIDE_GRADIENTS[slide]} p-5 sm:p-7 text-slate-100 shadow-2xl min-h-[520px]`}
      >
        {/* Barre progresso stile Stories + Chiudi */}
        <div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSlides }).map((_, idx) => (
              <button
                key={`bar-${idx}`}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setSlide(idx)}
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    idx <= slide ? 'w-full bg-amber-400' : 'w-0'
                  }`}
                />
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{statusTag}</span>
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Chiudi Wrapped', 'Close Wrapped')}
              className="rounded-full bg-white/10 p-1.5 text-slate-300 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* CONTENUTO SLIDE */}
        <div className="my-6 flex-1 flex flex-col justify-center">
          {slide === 0 && (
            <div className="space-y-5 text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-sky-300">
                LinkStory Wrapped · {groupName}
              </p>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {tr(
                  `Stagione ${wrapped.seasonNumber} in Numeri`,
                  `Season ${wrapped.seasonNumber} Unwrapped`
                )}
              </h2>
              <p className="mx-auto max-w-sm text-xs sm:text-sm text-slate-300 leading-relaxed">
                {tr(
                  'Ogni mattina alle 09:00 è scattata la caccia al podio. Ecco cosa hanno raccontato i vostri puzzle!',
                  'Every morning at 09:00 the hunt for the podium began. Here is the story your puzzles told!'
                )}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                  <p className="text-2xl sm:text-3xl font-black text-amber-300">
                    {wrapped.totalPointsAwarded}
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {tr('Punti Assegnati', 'Total Points')}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-4">
                  <p className="text-2xl sm:text-3xl font-black text-sky-300">
                    {wrapped.totalActiveDays}
                  </p>
                  <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    {tr('Giornate di Sfida', 'Battle Days')}
                  </p>
                </div>
              </div>

              {wrapped.hottestGame && (
                <div className="rounded-2xl border border-orange-400/35 bg-orange-500/15 px-4 py-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-extrabold text-orange-300">
                    <Flame className="h-3.5 w-3.5" />
                    {tr('Arena più infuocata:', 'Hottest Arena:')}
                  </span>{' '}
                  <strong className="text-white">
                    {wrapped.hottestGame.name}
                  </strong>{' '}
                  ({wrapped.hottestGame.totalPoints} pt)
                </div>
              )}
            </div>
          )}

          {slide === 1 && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  {tr('Il Verdetto del Campo', 'Official Standings')}
                </p>
                <h2 className="mt-1 text-2xl sm:text-3xl font-black text-white">
                  {tr(
                    `Il Podio della Stagione ${wrapped.seasonNumber}`,
                    `Season ${wrapped.seasonNumber} Podium`
                  )}
                </h2>
              </div>

              {wrapped.podium.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-300">
                  {tr(
                    'Ancora nessun punteggio registrato in questa stagione.',
                    'No scores recorded in this season yet.'
                  )}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {wrapped.podium.map((row) => {
                    const img =
                      row.rank === 1
                        ? '/assets/medals/overall-gold.png'
                        : row.rank === 2
                        ? '/assets/medals/overall-silver.png'
                        : '/assets/medals/overall-bronze.png';
                    return (
                      <div
                        key={`wp-${row.user.id}`}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={img}
                            alt={`#${row.rank}`}
                            className="h-12 w-12 shrink-0 object-contain"
                          />
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                              {row.rank}° {tr('Posto', 'Place')}
                            </p>
                            <p className="truncate text-base font-black text-white">
                              {row.fullName}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-xl bg-slate-900/80 px-3 py-1.5 text-sm font-black text-amber-300 border border-amber-400/30">
                          {row.points} pt
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {wrapped.mostDaysFirstWinner && (
                <div className="flex items-center gap-3 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-4 py-3">
                  <img
                    src="/assets/medals/most-days-first.png"
                    alt="Most days #1"
                    className="h-11 w-11 shrink-0 object-contain"
                  />
                  <div className="text-xs">
                    <p className="font-extrabold uppercase tracking-wider text-sky-300">
                      {tr('Sovrano della Vetta', 'King of the Summit')}
                    </p>
                    <p className="text-white font-bold">
                      {wrapped.mostDaysFirstWinner.fullName} ·{' '}
                      <span className="text-amber-300">
                        {wrapped.mostDaysFirstWinner.days}{' '}
                        {wrapped.mostDaysFirstWinner.days === 1
                          ? tr('giorno da 1°', 'day at #1')
                          : tr('giorni da 1°', 'days at #1')}
                      </span>
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {slide === 2 && (
            <div className="space-y-3.5">
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">
                  {tr('Premi Speciali & Ironici', 'Data-Driven Special Awards')}
                </p>
                <h2 className="mt-1 text-2xl font-black text-white">
                  {tr(
                    'Dietro le Quinte della Sfida',
                    'Behind the Leaderboard'
                  )}
                </h2>
              </div>

              {wrapped.ironicAwards.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-300">
                  {tr(
                    'Giocate qualche giornata in più per sbloccare i premi ironici!',
                    'Play a few more days to unlock the special awards!'
                  )}
                </p>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto ls-scroll pr-1">
                  {wrapped.ironicAwards.map((aw) => (
                    <div
                      key={aw.id}
                      className="rounded-2xl border border-white/15 bg-white/10 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-fuchsia-300">
                          <Award className="h-3.5 w-3.5" />
                          {lang === 'en' ? aw.badgeTitleEn : aw.badgeTitleIt}
                        </span>
                        <span className="text-xs font-black text-amber-300">
                          {aw.winnerLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-white">
                        {lang === 'en' ? aw.statEn : aw.statIt}
                      </p>
                      <p className="mt-0.5 text-[11px] italic text-slate-300">
                        “{lang === 'en' ? aw.quipEn : aw.quipIt}”
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {slide === 3 && (
            <div className="space-y-5 text-center">
              <Crown className="mx-auto h-10 w-10 text-emerald-300" />
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                {tr('La Tua Impronta', 'Your Personal Highlight')}
              </p>

              {wrapped.personal ? (
                <>
                  <h2 className="text-2xl sm:text-3xl font-black text-white">
                    {wrapped.personal.fullName}
                  </h2>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5">
                      <p className="text-2xl font-black text-emerald-300">
                        #{wrapped.personal.rank}
                      </p>
                      <p className="text-[11px] font-bold uppercase text-slate-300">
                        {tr('Posizione', 'Rank')}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5">
                      <p className="text-2xl font-black text-amber-300">
                        {wrapped.personal.points} pt
                      </p>
                      <p className="text-[11px] font-bold uppercase text-slate-300">
                        {tr('Bottino Punti', 'Total Score')}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-4 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      {tr('Il tuo Archetipo Ufficiale', 'Your Official Archetype')}
                    </p>
                    <p className="text-lg font-black text-white">
                      {lang === 'en'
                        ? wrapped.personal.archetypeEn
                        : wrapped.personal.archetypeIt}
                    </p>
                    {wrapped.personal.bestGameName && (
                      <p className="text-xs text-slate-200">
                        {tr('Terreno di caccia preferito:', 'Signature game:')}{' '}
                        <strong>{wrapped.personal.bestGameName}</strong>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-300">
                  {tr(
                    'Grazie per aver animato la stagione su LinkStory!',
                    'Thanks for making this season unforgettable on LinkStory!'
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Navigazione inferiore */}
        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>{tr('Indietro', 'Back')}</span>
          </button>

          <span className="text-xs font-bold text-slate-400">
            {slide + 1} / {totalSlides}
          </span>

          {slide < totalSlides - 1 ? (
            <button
              type="button"
              onClick={() => setSlide((s) => Math.min(totalSlides - 1, s + 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-amber-300"
            >
              <span>{tr('Avanti', 'Next')}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-300"
            >
              <span>{tr('Chiudi Wrapped', 'Finish')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
