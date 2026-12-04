import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { LeaderboardRow } from '../types/models';

interface LeaderCongratsBannerProps {
  rows: LeaderboardRow[];
  sectionLabel: string;
}

function formatItalianNamesList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export const LeaderCongratsBanner: React.FC<LeaderCongratsBannerProps> = ({
  rows,
  sectionLabel,
}) => {
  const [phraseIndex, setPhraseIndex] = useState<number>(0);
  const loopCounterRef = useRef<number>(0);
  const lastSwitchMsRef = useRef<number>(Date.now());

  const leaders = useMemo(() => {
    const maxPts = rows[0]?.points ?? 0;
    if (maxPts <= 0) return [];
    return rows.filter((r) => r.rank === 1 && r.points > 0);
  }, [rows]);

  const phrases = useMemo(() => {
    if (leaders.length === 0) {
      return [
        `🏁 La sfida in ${sectionLabel} è ufficialmente aperta: chi conquisterà per primo la vetta del podio?`,
        `🧩 Neuroni caldi e cronometro pronto: il trono di ${sectionLabel} aspetta ancora il suo primo campione!`,
        `✨ Tutto ancora a zero in ${sectionLabel}: basta il primo puzzle di giornata per prendersi la corona!`,
        `🚀 Chi romperà il ghiaccio oggi? Il primo posto del podio è libero e cerca padrone!`,
      ];
    }

    const pts = leaders[0].points;

    if (leaders.length === 1) {
      const name = leaders[0].fullName;
      return [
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

    const joinedNames = formatItalianNamesList(leaders.map((l) => l.fullName));
    return [
      `👑 Clamoroso in vetta a ${sectionLabel}! ${joinedNames} condividono il 1° posto a parimerito con ${pts} pt!`,
      `⚡ Testa a testa spettacolare! Complimenti a ${joinedNames}, appaiati al comando con ${pts} pt!`,
      `🔥 Trono condiviso in ${sectionLabel}: ${joinedNames} guidano il gruppo a pari merito (${pts} pt)! Chi piazzerà l'allungo?`,
      `🏆 Doppio applauso per ${joinedNames}, insieme sul gradino più alto del podio con ${pts} pt!`,
      `🎉 Equilibrio perfetto in cima! ${joinedNames} guardano tutti dall'alto a quota ${pts} pt!`,
    ];
  }, [leaders, sectionLabel]);

  // Reset indice in modo sicuro quando cambia il set di frasi o il leader
  useEffect(() => {
    loopCounterRef.current = 0;
    lastSwitchMsRef.current = Date.now();
    setPhraseIndex(0);
  }, [phrases]);

  // Fallback timer nel caso le animazioni CSS siano ridotte dal sistema operativo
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
    // Ogni 2 passaggi completi (così si vede rientrare da destra effetto Pac-Man e ogni tanto varia la frase mentre è fuori schermo)
    if (loopCounterRef.current % 2 === 0 && phrases.length > 1) {
      lastSwitchMsRef.current = Date.now();
      setPhraseIndex((prev) => (prev + 1) % phrases.length);
    }
  };

  return (
    <div
      aria-label="Banner congratulazioni primo classificato"
      className="ls-pacman-banner relative flex items-center overflow-hidden rounded-2xl border border-amber-300/80 bg-gradient-to-r from-queens-lemonSoft/85 via-amber-50/95 to-queens-peachSoft/80 py-2.5 shadow-sm"
    >
      {/* Badge fisso laterale sinistro discreto */}
      <div
        aria-hidden="true"
        className="z-10 ml-3 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-amber-300/80 bg-white/90 text-amber-600 shadow-sm"
      >
        <Sparkles className="h-3.5 w-3.5" />
      </div>

      {/* Corsia di scorrimento da destra a sinistra con rientro effetto Pac-Man */}
      <div className="relative flex-1 overflow-hidden">
        <div
          onAnimationIteration={handleAnimationIteration}
          className="ls-pacman-track text-sm sm:text-[15px] font-semibold tracking-tight text-amber-950"
        >
          {currentPhrase}
        </div>
      </div>
    </div>
  );
};
