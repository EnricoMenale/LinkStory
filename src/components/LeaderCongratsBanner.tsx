import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const [phraseIndex, setPhraseIndex] = useState<number>(() =>
    Math.floor(Math.random() * 100)
  );
  const lastSwitchMsRef = useRef<number>(Date.now());

  const leaders = useMemo(() => {
    const maxPts = rows[0]?.points ?? 0;
    if (maxPts <= 0) return [];
    return rows.filter((r) => r.rank === 1 && r.points > 0);
  }, [rows]);

  // Chiave stabile che cambia solo quando cambiano davvero leader/sezione/stagione/lingua (non ad ogni polling!)
  const leaderSignature = useMemo(() => {
    const ids = leaders.map((l) => `${l.user.id}:${l.points}`).join('|');
    return `${isPastSeason ? 'past' : 'live'}:${seasonNumber}:${sectionLabel}:${lang}:${ids}`;
  }, [leaders, isPastSeason, seasonNumber, sectionLabel, lang]);

  const phrases = useMemo(() => {
    // Modalità archivio stagione conclusa: complimenti al vincitore (o co-vincitori) di quella stagione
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
              `🏆 Vincitore Season ${seasonNumber} — Official Champion in ${sectionLabel}: huge congratulations to ${name} (${pts} pt)!`,
              `👑 Season ${seasonNumber} Champion in ${sectionLabel}: ${name} conquered the crown with ${pts} pt!`,
              `🌟 Official Season ${seasonNumber} Winner: hats off to ${name}, forever etched in the Hall of Fame at ${pts} pt!`,
              `🥇 Season ${seasonNumber} Champion: ${name} looked down on everyone from the top with ${pts} pt!`,
              `🏛️ Season ${seasonNumber} Hall of Fame (${sectionLabel}): ${name} sealed a historic victory with ${pts} pt!`,
              `✨ Season ${seasonNumber} Champion: ${name} dominated ${sectionLabel} from start to finish (${pts} pt)!`,
              `🎖️ Season ${seasonNumber} Champion: standing ovation for ${name}, undisputed #1 at ${pts} pt!`,
              `🚀 Season ${seasonNumber} Champion: nobody could catch ${name} in ${sectionLabel} (${pts} pt)!`,
            ]
          : [
              `🏆 Vincitore della Stagione ${seasonNumber} in ${sectionLabel}: complimenti a ${name} (${pts} pt)!`,
              `👑 Vincitore della Stagione ${seasonNumber} — Albo d'Oro: ${name} ha conquistato ${sectionLabel} con ${pts} pt!`,
              `🌟 Vincitore della Stagione ${seasonNumber}: onore a ${name}, che ha chiuso guardando tutti dall'alto a quota ${pts} pt!`,
              `🥇 Vincitore della Stagione ${seasonNumber}: trionfo memorabile di ${name} in ${sectionLabel} con ${pts} pt!`,
              `🏛️ Vincitore della Stagione ${seasonNumber}: il nome di ${name} (${pts} pt) resta scolpito nella storia di ${sectionLabel}!`,
              `✨ Vincitore della Stagione ${seasonNumber}: dominio assoluto di ${name} in ${sectionLabel} con ${pts} pt!`,
              `🎖️ Vincitore della Stagione ${seasonNumber}: standing ovation per ${name}, campione indiscusso a ${pts} pt!`,
              `🚀 Vincitore della Stagione ${seasonNumber}: nessuno è riuscito a fermare ${name} (${pts} pt) in ${sectionLabel}!`,
            ];
      }

      const joinedNames = formatNamesList(
        leaders.map((l) => l.fullName),
        lang
      );
      return lang === 'en'
        ? [
            `🏆 Season ${seasonNumber} Co-Champions in ${sectionLabel}: congratulations to ${joinedNames} (${pts} pt)!`,
            `👑 Season ${seasonNumber} Champions — Hall of Fame: ${joinedNames} shared the crown tied at ${pts} pt!`,
            `🌟 Legendary photo finish in Season ${seasonNumber}: ${joinedNames} won ${sectionLabel} together with ${pts} pt!`,
            `🥇 Season ${seasonNumber} Co-Winners: double standing ovation for ${joinedNames} (${pts} pt)!`,
          ]
        : [
            `🏆 Vincitori della Stagione ${seasonNumber} a parimerito in ${sectionLabel}: complimenti a ${joinedNames} (${pts} pt)!`,
            `👑 Vincitori della Stagione ${seasonNumber} — Albo d'Oro: ${joinedNames} hanno condiviso il titolo a quota ${pts} pt!`,
            `🌟 Finale leggendario nella Stagione ${seasonNumber}: ${joinedNames} hanno trionfato insieme in ${sectionLabel} (${pts} pt)!`,
            `🥇 Vincitori della Stagione ${seasonNumber}: doppio applauso per ${joinedNames}, primi a pari merito con ${pts} pt!`,
          ];
    }

    // Modalità stagione attuale in corso — punteggi ancora a zero
    if (leaders.length === 0) {
      return lang === 'en'
        ? [
            `🏁 Season ${seasonNumber} in ${sectionLabel} is officially on: who will claim the top spot first?`,
            `🧩 Warm up your brain cells: the ${sectionLabel} throne is waiting for its first ruler!`,
            `✨ Everyone is still at zero in ${sectionLabel}: one daily puzzle is all it takes to grab the crown!`,
            `🚀 Who will break the ice today? First place on the podium is wide open!`,
            `🔭 The view from the top of ${sectionLabel} is still vacant: step up and make it yours!`,
            `⚡ Fresh season, clean slate in ${sectionLabel}: ready, set, puzzle!`,
          ]
        : [
            `🏁 La sfida della Stagione ${seasonNumber} in ${sectionLabel} è aperta: chi conquisterà per primo la vetta?`,
            `🧩 Neuroni caldi e cronometro pronto: il trono di ${sectionLabel} aspetta ancora il suo primo sovrano!`,
            `✨ Tutto ancora a zero in ${sectionLabel}: basta il primo puzzle di giornata per prendersi la corona!`,
            `🚀 Chi romperà il ghiaccio oggi? Il gradino più alto del podio cerca padrone!`,
            `🔭 Lassù in cima a ${sectionLabel} il posto è ancora libero: chi salirà a guardare tutti dall'alto?`,
            `⚡ Nuova stagione, tabula rasa in ${sectionLabel}: che inizi la caccia al primo posto!`,
          ];
    }

    const pts = leaders[0].points;

    // Leader singolo in stagione attiva: ampia rotazione di frasi ironiche e dinamiche
    if (leaders.length === 1) {
      const name = leaders[0].fullName;
      return lang === 'en'
        ? [
            `👑 ${name} looks down on everyone from the top of ${sectionLabel} with ${pts} pt!`,
            `🔭 Binoculars needed! ${name} is way up high leading ${sectionLabel} at ${pts} pt!`,
            `🎉 Huge congrats to ${name}: commanding ${sectionLabel} with ${pts} pt! Who dares attempt an overtake?`,
            `🏔️ Thin air at the summit! ${name} rules ${sectionLabel} alone at ${pts} pt!`,
            `🚀 ${name} is cruising at supersonic speed (${pts} pt) in ${sectionLabel}: catch them if you can!`,
            `🧠 Big-brain energy: ${name} dominates ${sectionLabel} with ${pts} pt! Hats off!`,
            `🔥 ${name} is on an unstoppable streak at #1 (${pts} pt) in ${sectionLabel}!`,
            `☕ ${name} is sipping coffee comfortably on the ${sectionLabel} throne (${pts} pt)... for now!`,
            `🎯 Surgical precision on the grid: ${name} leads ${sectionLabel} with ${pts} pt!`,
            `⚡ Blink and you'll miss ${name}! Sitting #1 in ${sectionLabel} with ${pts} pt!`,
            `🏆 Standing ovation for ${name}, current boss of ${sectionLabel} (${pts} pt): don't let your guard down!`,
            `🦅 Eagle-eye view for ${name}, soaring above the pack in ${sectionLabel} at ${pts} pt!`,
            `🧩 Puzzle grandmaster alert: ${name} holds the ${sectionLabel} crown with ${pts} pt!`,
            `👑 Heavy is the crown? Not for ${name}, effortlessly leading ${sectionLabel} at ${pts} pt!`,
            `🚨 Radar locked on ${name} (${pts} pt): public target #1 in ${sectionLabel}!`,
            `🌟 All spotlights on ${name}: ${pts} pt and top billing in ${sectionLabel}!`,
            `🏎️ Pole position and fastest lap: ${name} is setting the pace in ${sectionLabel} (${pts} pt)!`,
            `🎩 Chapeau to ${name}! Giving puzzle lessons in ${sectionLabel} from ${pts} pt!`,
            `🧭 Everyone else is chasing ${name}'s shadow in ${sectionLabel} (${pts} pt)!`,
            `💎 Ice in the veins and ${pts} pt on the board: ${name} leads ${sectionLabel}!`,
            `🌋 ${name} is erupting with points (${pts} pt) at the top of ${sectionLabel}!`,
            `🛸 Out-of-this-world pace by ${name}: ${pts} pt and #1 in ${sectionLabel}!`,
            `🥇 Golden seat reserved for ${name} in ${sectionLabel} (${pts} pt) — challengers wanted!`,
            `📈 Stocks only go up for ${name}: leading ${sectionLabel} at ${pts} pt!`,
          ]
        : [
            `👑 ${name} guarda tutti dall'alto in ${sectionLabel} dall'alto dei suoi ${pts} pt!`,
            `🔭 Serve il binocolo per vedere ${name} lassù in cima a ${sectionLabel} (${pts} pt)!`,
            `🎉 Complimenti a ${name}: comanda ${sectionLabel} con ${pts} pt! Chi tenterà il sorpasso?`,
            `🏔️ Aria d'alta quota per ${name}, solitario in vetta a ${sectionLabel} con ${pts} pt!`,
            `🚀 ${name} viaggia a velocità supersonica in ${sectionLabel} (${pts} pt): gli inseguitori prendono appunti!`,
            `🧠 Neuroni turbo e riflessi fulminei: ${name} domina ${sectionLabel} con ${pts} pt! Chapeau!`,
            `🔥 ${name} è in stato di grazia al 1° posto di ${sectionLabel} (${pts} pt)! Chi spezza l'incantesimo?`,
            `☕ ${name} si gode il panorama comodamente seduto sul trono di ${sectionLabel} (${pts} pt)... ma per quanto?`,
            `🎯 Precisione chirurgica nei puzzle: ${name} detta legge in ${sectionLabel} a quota ${pts} pt!`,
            `⚡ Ritmo martellante di ${name}: ${pts} pt e primo posto blindato (per ora!) in ${sectionLabel}!`,
            `🏆 Applausi a scena aperta per ${name}, capolista di ${sectionLabel} (${pts} pt): vietato distrarsi!`,
            `🦅 Volo ad alta quota per ${name}, che plana sopra tutto il gruppo in ${sectionLabel} con ${pts} pt!`,
            `🧩 Maestro di logica in azione: ${name} tiene stretta la corona di ${sectionLabel} (${pts} pt)!`,
            `👑 Altro che vertigini: ${name} si trova benissimo a guardare tutti dall'alto in ${sectionLabel} (${pts} pt)!`,
            `🚨 Mirino puntato su ${name} (${pts} pt): è ufficialmente l'uomo da battere in ${sectionLabel}!`,
            `🌟 Riflettori tutti per ${name}: ${pts} pt e primato meritatissimo in ${sectionLabel}!`,
            `🏎️ Pole position e giro veloce: ${name} fa l'andatura in ${sectionLabel} con ${pts} pt!`,
            `🎩 Giù il cappello davanti a ${name}: lezioni di puzzle a tutto il gruppo in ${sectionLabel} (${pts} pt)!`,
            `🧭 Tutti all'inseguimento di ${name}, che guida la carovana di ${sectionLabel} con ${pts} pt!`,
            `💎 Sangue freddo e ${pts} pt in cassaforte: ${name} regna in testa a ${sectionLabel}!`,
            `🌋 ${name} è un vulcano di punti (${pts} pt) sul gradino più alto di ${sectionLabel}!`,
            `🛸 Passo da extraterrestre per ${name}: ${pts} pt e vetta di ${sectionLabel}!`,
            `🥇 Poltrona d'oro occupata da ${name} in ${sectionLabel} (${pts} pt) — cercasi sfidanti coraggiosi!`,
            `📈 Quotazioni alle stelle per ${name}: guarda il gruppo dallo specchietto retrovisore a ${pts} pt!`,
          ];
    }

    // Co-leader a parimerito
    const joinedNames = formatNamesList(
      leaders.map((l) => l.fullName),
      lang
    );
    return lang === 'en'
      ? [
          `👑 Photo finish at the top of ${sectionLabel}! ${joinedNames} look down on everyone tied at ${pts} pt!`,
          `⚡ Thrilling neck-and-neck battle! ${joinedNames} share the lead in ${sectionLabel} with ${pts} pt!`,
          `🔥 Crowded throne in ${sectionLabel}: ${joinedNames} rule side by side (${pts} pt)! Who breaks away tomorrow?`,
          `🏆 Double applause for ${joinedNames}, sharing the highest step of the podium at ${pts} pt!`,
          `🎉 Perfect balance at the summit! ${joinedNames} command ${sectionLabel} together with ${pts} pt!`,
          `⚔️ Clash of titans in ${sectionLabel}: ${joinedNames} are deadlocked at #1 (${pts} pt)!`,
          `🔭 View from the top for ${joinedNames}: co-leaders of ${sectionLabel} at ${pts} pt!`,
          `🚀 Synchronized flight at #1! ${joinedNames} set the pace together in ${sectionLabel} (${pts} pt)!`,
        ]
      : [
          `👑 Clamoroso in vetta a ${sectionLabel}! ${joinedNames} guardano tutti dall'alto a parimerito con ${pts} pt!`,
          `⚡ Testa a testa da brividi! ${joinedNames} condividono il comando di ${sectionLabel} a ${pts} pt!`,
          `🔥 Trono affollato in ${sectionLabel}: ${joinedNames} guidano spalla a spalla (${pts} pt)! Chi piazzerà la stoccata?`,
          `🏆 Applausi moltiplicati per ${joinedNames}, insieme sul gradino più alto del podio con ${pts} pt!`,
          `🎉 Equilibrio millimetrico in cima! ${joinedNames} dettano il ritmo a quota ${pts} pt!`,
          `⚔️ Scontro tra titani in ${sectionLabel}: ${joinedNames} appaiati al 1° posto con ${pts} pt!`,
          `🔭 Panorama condiviso lassù in vetta: ${joinedNames} dominano ${sectionLabel} a pari merito (${pts} pt)!`,
          `🚀 Volo sincronizzato in testa a ${sectionLabel}: ${joinedNames} viaggiano appaiati a ${pts} pt!`,
        ];
  }, [leaders, sectionLabel, lang, seasonNumber, isPastSeason]);

  const pickNextDifferentIndex = useCallback(
    (currentIdx: number, len: number): number => {
      if (len <= 1) return 0;
      const safeCurrent = currentIdx % len;
      // Salto primo coprimo / randomizzato diverso dall'indice corrente per massima varietà
      const offset = 1 + Math.floor(Math.random() * (len - 1));
      return (safeCurrent + offset) % len;
    },
    []
  );

  // Quando cambia davvero leader/sezione/stagione, sceglie una frase iniziale casuale
  useEffect(() => {
    lastSwitchMsRef.current = Date.now();
    setPhraseIndex(Math.floor(Math.random() * Math.max(1, phrases.length)));
  }, [leaderSignature, phrases.length]);

  // Fallback timer ravvicinato (ogni 12s) nel caso le animazioni CSS siano sospese dal browser
  useEffect(() => {
    if (phrases.length <= 1) return;
    const timer = window.setInterval(() => {
      if (Date.now() - lastSwitchMsRef.current >= 12000) {
        lastSwitchMsRef.current = Date.now();
        setPhraseIndex((prev) => pickNextDifferentIndex(prev, phrases.length));
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [phrases.length, pickNextDifferentIndex]);

  if (rows.length === 0) {
    return null;
  }

  const currentPhrase = phrases[phraseIndex % phrases.length];

  // Cambia frase ad OGNI singolo passaggio del banner Pac-Man!
  const handleAnimationIteration = () => {
    if (phrases.length > 1) {
      lastSwitchMsRef.current = Date.now();
      setPhraseIndex((prev) => pickNextDifferentIndex(prev, phrases.length));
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
