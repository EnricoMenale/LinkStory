import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Trophy } from 'lucide-react';
import { usePreferences, type Language } from '../lib/preferences';
import type { LeaderboardRow } from '../types/models';

interface LeaderCongratsBannerProps {
  rows: LeaderboardRow[];
  sectionLabel: string;
  seasonNumber?: number;
  isPastSeason?: boolean;
}

function formatNamesList(names: string[], lang: Language): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  const conj = lang === 'en' ? ' and ' : ' e ';
  if (names.length === 2) return `${names[0]}${conj}${names[1]}`;
  return `${names.slice(0, -1).join(', ')}${conj}${names[names.length - 1]}`;
}

export const LeaderCongratsBanner: React.FC<LeaderCongratsBannerProps> = ({
  rows,
  sectionLabel,
  seasonNumber = 1,
  isPastSeason = false,
}) => {
  const { lang, tr } = usePreferences();
  const [phraseIndex, setPhraseIndex] = useState<number>(0);
  const loopCounterRef = useRef<number>(0);
  const lastSwitchMsRef = useRef<number>(Date.now());

  const leaders = useMemo(() => {
    const maxPts = rows[0]?.points ?? 0;
    if (maxPts <= 0) return [];
    return rows.filter((r) => r.rank === 1 && r.points > 0);
  }, [rows]);

  const phrases = useMemo(() => {
    // Modalità archivio stagione conclusa: complimenti al vincitore (o co-vincitori) di quella stagione!
    if (isPastSeason) {
      if (leaders.length === 0) {
        return lang === 'en'
          ? [
              `📜 Season ${seasonNumber} Archive (${sectionLabel}): no points were recorded during this season.`,
            ]
          : [
              `📜 Archivio Stagione ${seasonNumber} (${sectionLabel}): nessun punteggio registrato in questa stagione.`,
            ];
      }

      const pts = leaders[0].points;
      if (leaders.length === 1) {
        const name = leaders[0].fullName;
        return lang === 'en'
          ? [
              `🏆 Season ${seasonNumber} Champion in ${sectionLabel}: huge congratulations to ${name} (${pts} pt)!`,
              `👑 Hall of Fame — Season ${seasonNumber}: ${name} conquered ${sectionLabel} with ${pts} pt!`,
              `🌟 Official Season ${seasonNumber} Winner: hats off to ${name} for finishing #1 with ${pts} pt!`,
              `🥇 Unforgettable triumph in Season ${seasonNumber}: ${name} sealed the victory at ${pts} pt!`,
            ]
          : [
              `🏆 Vincitore della Stagione ${seasonNumber} in ${sectionLabel}: complimenti a ${name} (${pts} pt)!`,
              `👑 Albo d'Oro — Stagione ${seasonNumber}: ${name} ha conquistato ${sectionLabel} con ${pts} pt!`,
              `🌟 Campione ufficiale della Stagione ${seasonNumber}: onore a ${name}, primo classificato con ${pts} pt!`,
              `🥇 Trionfo memorabile nella Stagione ${seasonNumber}: ${name} ha chiuso davanti a tutti a quota ${pts} pt!`,
            ];
      }

      const joinedNames = formatNamesList(
        leaders.map((l) => l.fullName),
        lang
      );
      return lang === 'en'
        ? [
            `🏆 Season ${seasonNumber} Co-Champions in ${sectionLabel}: congratulations to ${joinedNames} (${pts} pt)!`,
            `👑 Hall of Fame — Season ${seasonNumber}: ${joinedNames} shared the crown tied at ${pts} pt!`,
          ]
        : [
            `🏆 Vincitori a parimerito della Stagione ${seasonNumber} in ${sectionLabel}: complimenti a ${joinedNames} (${pts} pt)!`,
            `👑 Albo d'Oro — Stagione ${seasonNumber}: ${joinedNames} hanno condiviso il titolo a quota ${pts} pt!`,
          ];
    }

    // Modalità stagione attuale in corso
    if (leaders.length === 0) {
      return lang === 'en'
        ? [
            `🏁 Season ${seasonNumber} in ${sectionLabel} is officially on: who will claim the top spot first?`,
            `🧩 Warm up your brain cells: the ${sectionLabel} throne is waiting for its first champion!`,
            `✨ Everyone is still at zero in ${sectionLabel}: win today's puzzle to grab the crown!`,
            `🚀 Who will break the ice today? First place on the podium is wide open!`,
          ]
        : [
            `🏁 La sfida della Stagione ${seasonNumber} in ${sectionLabel} è aperta: chi conquisterà per primo la vetta del podio?`,
            `🧩 Neuroni caldi e cronometro pronto: il trono di ${sectionLabel} aspetta ancora il suo primo campione!`,
            `✨ Tutto ancora a zero in ${sectionLabel}: basta il primo puzzle di giornata per prendersi la corona!`,
            `🚀 Chi romperà il ghiaccio oggi? Il primo posto del podio è libero e cerca padrone!`,
          ];
    }

    const pts = leaders[0].points;

    if (leaders.length === 1) {
      const name = leaders[0].fullName;
      return lang === 'en'
        ? [
            `🎉 Huge congrats to ${name}: leading ${sectionLabel} from the top with ${pts} pt! Who dares to challenge the throne?`,
            `👑 Take a bow for ${name}, current #1 in ${sectionLabel} with ${pts} pt!`,
            `🚀 ${name} is cruising at supersonic speed (${pts} pt): the chasers are already plotting a comeback!`,
            `🧠 Sharp mind and lightning reflexes: ${name} rules ${sectionLabel} with ${pts} pt! Hats off!`,
            `🔥 ${name} is on fire in 1st place (${pts} pt)! Can anyone pull off an overtake in the next puzzles?`,
            `🏆 Standing ovation for ${name}, leading ${sectionLabel} right now: don't let your guard down!`,
            `🎯 Surgical puzzle precision: ${name} commands the leaderboard with ${pts} pt! Way to go, champ!`,
            `🌟 All eyes on ${name} (${pts} pt): the top step of the podium speaks loud and clear!`,
          ]
        : [
            `🎉 Complimenti a ${name}: guarda tutti dall'alto in ${sectionLabel} con ${pts} pt! Chi avrà il coraggio di tentare il sorpasso?`,
            `👑 Inchinatevi (ma non troppo!) a ${name}, leader attuale di ${sectionLabel} con ${pts} pt!`,
            `🚀 ${name} viaggia a velocità supersonica (${pts} pt): gli inseguitori stanno già preparando la contromossa!`,
            `🧠 Cervello fumante e riflessi fulminei: ${name} domina la vetta di ${sectionLabel} con ${pts} pt! Chapeau!`,
            `🔥 ${name} è in stato di grazia al 1° posto (${pts} pt)! Riuscirà a difendere la corona anche nei prossimi puzzle?`,
            `🏆 Applausi a scena aperta per ${name}, attualmente in testa a ${sectionLabel}: vietato abbassare la guardia!`,
            `🎯 Precisione chirurgica nei puzzle: ${name} guida la classifica con ${pts} pt! Complimenti campione!`,
            `🌟 Riflettori puntati su ${name} (${pts} pt): il primo gradino del podio per ora parla chiaro!`,
          ];
    }

    const joinedNames = formatNamesList(
      leaders.map((l) => l.fullName),
      lang
    );
    return lang === 'en'
      ? [
          `👑 Photo finish at the top of ${sectionLabel}! ${joinedNames} share 1st place tied at ${pts} pt!`,
          `⚡ Thrilling neck-and-neck battle! Congrats to ${joinedNames}, tied for the lead with ${pts} pt!`,
          `🔥 Shared throne in ${sectionLabel}: ${joinedNames} lead together (${pts} pt)! Who will break away next?`,
          `🏆 Double applause for ${joinedNames}, standing side by side on top of the podium with ${pts} pt!`,
          `🎉 Dead heat at #1! ${joinedNames} are ruling the leaderboard together at ${pts} pt!`,
        ]
      : [
          `👑 Clamoroso in vetta a ${sectionLabel}! ${joinedNames} condividono il 1° posto a parimerito con ${pts} pt!`,
          `⚡ Testa a testa spettacolare! Complimenti a ${joinedNames}, appaiati al comando con ${pts} pt!`,
          `🔥 Trono condiviso in ${sectionLabel}: ${joinedNames} guidano il gruppo a pari merito (${pts} pt)! Chi piazzerà l'allungo?`,
          `🏆 Doppio applauso per ${joinedNames}, insieme sul gradino più alto del podio con ${pts} pt!`,
          `🎉 Equilibrio perfetto in cima! ${joinedNames} guardano tutti dall'alto a quota ${pts} pt!`,
        ];
  }, [leaders, sectionLabel, lang, seasonNumber, isPastSeason]);

  useEffect(() => {
    loopCounterRef.current = 0;
    lastSwitchMsRef.current = Date.now();
    setPhraseIndex(0);
  }, [phrases]);

  useEffect(() => {
    if (phrases.length <= 1) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastSwitchMsRef.current >= 28000) {
        lastSwitchMsRef.current = Date.now();
        setPhraseIndex((prev) => (prev + 1) % phrases.length);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [phrases.length]);

  if (rows.length === 0) {
    return null;
  }

  const currentPhrase = phrases[phraseIndex % phrases.length];

  const handleAnimationIteration = () => {
    loopCounterRef.current += 1;
    if (loopCounterRef.current % 2 === 0 && phrases.length > 1) {
      lastSwitchMsRef.current = Date.now();
      setPhraseIndex((prev) => (prev + 1) % phrases.length);
    }
  };

  return (
    <div
      aria-label={tr(
        'Banner congratulazioni primo classificato',
        'First place congratulations banner'
      )}
      className="ls-pacman-banner relative flex items-center overflow-hidden rounded-2xl border border-amber-300/80 bg-gradient-to-r from-queens-lemonSoft/85 via-amber-50/95 to-queens-peachSoft/80 py-2.5 shadow-sm dark:border-amber-500/45 dark:from-amber-950/90 dark:via-slate-900 dark:to-amber-950/90"
    >
      <div
        aria-hidden="true"
        className="z-10 ml-3 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-300/80 bg-white/90 text-amber-600 shadow-sm dark:border-amber-500/45 dark:bg-slate-800 dark:text-amber-300"
      >
        {isPastSeason ? (
          <Trophy className="h-3.5 w-3.5" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
      </div>

      <div className="relative flex-1 overflow-hidden">
        <div
          onAnimationIteration={handleAnimationIteration}
          className="ls-pacman-track text-sm sm:text-[15px] font-semibold tracking-tight text-amber-950 dark:text-amber-100"
        >
          {currentPhrase}
        </div>
      </div>
    </div>
  );
};
