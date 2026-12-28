import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { Modal } from './Modal';
import { usePreferences } from '../lib/preferences';
import {
  formatDayFull,
  type DailyPodiumSnapshot,
} from '../lib/analytics';
import type { LeaderboardRow } from '../types/models';

interface SharePodiumModalProps {
  open: boolean;
  onClose: () => void;
  groupName: string;
  sectionLabel: string;
  seasonNumber: number;
  seasonRows: LeaderboardRow[];
  dailyPodium: DailyPodiumSnapshot;
}

type CardScope = 'season' | 'daily';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

export const SharePodiumModal: React.FC<SharePodiumModalProps> = ({
  open,
  onClose,
  groupName,
  sectionLabel,
  seasonNumber,
  seasonRows,
  dailyPodium,
}) => {
  const { lang, tr } = usePreferences();
  const [scope, setScope] = useState<CardScope>('season');
  const [quipIdx, setQuipIdx] = useState(0);
  const [dataUrl, setDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const quips =
    lang === 'en'
      ? [
          'View from the top is crystal clear today.',
          'Numbers talk, excuses walk.',
          'Another day, another puzzle clinic.',
          'Binoculars recommended from 4th place down!',
        ]
      : [
          'Lassù in cima l’aria è decisamente più frizzante.',
          'I numeri parlano, le scuse in chat restano a zero.',
          'Altro giro di puzzle, altra lezione a domicilio.',
          'Dal quarto posto in giù si consiglia l’uso del binocolo!',
        ];

  const targetRows = scope === 'season' ? seasonRows : dailyPodium.rows;

  const renderCardToCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;

    // 1. Sfondo Dark Palette LinkStory (#0F172A -> #1E293B)
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#0B1120');
    bgGrad.addColorStop(0.5, '#0F172A');
    bgGrad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Bagliori decorativi soffusi
    const glowGold = ctx.createRadialGradient(540, 420, 40, 540, 420, 460);
    glowGold.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
    glowGold.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = glowGold;
    ctx.fillRect(0, 0, W, H);

    // Cornice esterna card
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 3;
    roundRect(ctx, 36, 36, W - 72, H - 72, 42);
    ctx.stroke();

    // 2. Header Brand Logo "ls" + Gruppo & Stagione
    const logoGrad = ctx.createLinearGradient(84, 84, 176, 176);
    logoGrad.addColorStop(0, '#4A7CE0');
    logoGrad.addColorStop(1, '#2D57A8');
    ctx.fillStyle = logoGrad;
    roundRect(ctx, 84, 84, 92, 92, 24);
    ctx.fill();

    ctx.fillStyle = '#E8F094';
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♛', 130, 114);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('ls', 130, 158);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText('LinkStory', 200, 126);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      truncateText(ctx, `${groupName} · ${sectionLabel}`, 680),
      200,
      164
    );

    // Badge Scope in alto a destra
    const badgeText =
      scope === 'season'
        ? lang === 'en'
          ? `SEASON ${seasonNumber} PODIUM`
          : `PODIO STAGIONE ${seasonNumber}`
        : lang === 'en'
        ? `DAILY PODIUM · ${formatDayFull(dailyPodium.puzzleDay, lang)}`
        : `PODIO DEL GIORNO · ${formatDayFull(dailyPodium.puzzleDay, lang)}`;

    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const bw = ctx.measureText(badgeText).width + 48;
    ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, 84, 210, bw, 52, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#93C5FD';
    ctx.fillText(badgeText, 108, 244);

    // 3. Titolo principale
    const firstPlayers = targetRows.filter((r) => r.rank === 1 && r.points > 0);
    const secondPlayers = targetRows.filter((r) => r.rank === 2 && r.points > 0);
    const thirdPlayers = targetRows.filter((r) => r.rank === 3 && r.points > 0);

    // Card Podio a 3 colonne (2° a sinistra, 1° al centro più alto, 3° a destra)
    const slots = [
      {
        place: 2,
        players: secondPlayers,
        x: 84,
        y: 430,
        w: 284,
        h: 430,
        bg: '#1E293B',
        border: '#94A3B8',
        accent: '#E2E8F0',
        pillBg: 'rgba(148, 163, 184, 0.22)',
        medalLabel: '2°',
      },
      {
        place: 1,
        players: firstPlayers,
        x: 398,
        y: 340,
        w: 284,
        h: 520,
        bg: '#272011',
        border: '#F59E0B',
        accent: '#FDE68A',
        pillBg: 'rgba(245, 158, 11, 0.26)',
        medalLabel: '1°',
      },
      {
        place: 3,
        players: thirdPlayers,
        x: 712,
        y: 470,
        w: 284,
        h: 390,
        bg: '#261914',
        border: '#EA580C',
        accent: '#FDBA74',
        pillBg: 'rgba(234, 88, 12, 0.24)',
        medalLabel: '3°',
      },
    ];

    for (const slot of slots) {
      ctx.fillStyle = slot.bg;
      ctx.strokeStyle = slot.border;
      ctx.lineWidth = slot.place === 1 ? 4 : 2.5;
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 32);
      ctx.fill();
      ctx.stroke();

      const centerX = slot.x + slot.w / 2;

      // Cerchio medaglia
      ctx.beginPath();
      ctx.arc(centerX, slot.y + 78, 42, 0, Math.PI * 2);
      ctx.fillStyle = slot.pillBg;
      ctx.fill();
      ctx.strokeStyle = slot.border;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = slot.accent;
      ctx.font = '900 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(slot.medalLabel, centerX, slot.y + 90);

      if (slot.players.length === 0) {
        ctx.fillStyle = '#64748B';
        ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText('—', centerX, slot.y + 200);
      } else {
        const names = slot.players.map((p) => p.fullName);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 27px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const maxLines = 2;
        const shown = names.slice(0, maxLines);
        shown.forEach((nm, i) => {
          const extra =
            i === maxLines - 1 && names.length > maxLines
              ? ` +${names.length - maxLines}`
              : '';
          ctx.fillText(
            truncateText(ctx, nm + extra, slot.w - 36),
            centerX,
            slot.y + 185 + i * 36
          );
        });

        // Pill Punti
        const ptsText = `${slot.players[0].points} pt`;
        ctx.font = '900 32px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const pw = Math.max(130, ctx.measureText(ptsText).width + 48);
        ctx.fillStyle = slot.pillBg;
        roundRect(ctx, centerX - pw / 2, slot.y + slot.h - 118, pw, 62, 31);
        ctx.fill();
        ctx.fillStyle = slot.accent;
        ctx.fillText(ptsText, centerX, slot.y + slot.h - 76);
      }
    }

    // 4. Classifica inseguitori (4° - 6° posto)
    const chasers = targetRows.filter((r) => r.rank > 3 && r.points > 0).slice(0, 3);
    if (chasers.length > 0) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 2;
      roundRect(ctx, 84, 910, W - 168, 210, 28);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(
        lang === 'en' ? 'CHASING PACK' : 'GLI INSEGUITORI',
        120,
        952
      );

      chasers.forEach((row, idx) => {
        const yRow = 998 + idx * 42;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(
          truncateText(ctx, `#${row.rank}  ${row.fullName}`, 650),
          120,
          yRow
        );
        ctx.textAlign = 'right';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillText(`${row.points} pt`, W - 120, yRow);
      });
    }

    // 5. Frase trash-talk amichevole in basso
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FDE68A';
    ctx.font = 'italic 700 26px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      `“${quips[quipIdx % quips.length]}”`,
      W / 2,
      1205
    );

    ctx.fillStyle = '#64748B';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      'LinkStory · LinkedIn PuzzleGames History',
      W / 2,
      1265
    );

    try {
      setDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setDataUrl('');
    }
  }, [
    groupName,
    sectionLabel,
    scope,
    seasonNumber,
    dailyPodium.puzzleDay,
    targetRows,
    lang,
    quipIdx,
    quips,
  ]);

  useEffect(() => {
    if (open) {
      renderCardToCanvas();
    }
  }, [open, renderCardToCanvas]);

  const filename = `linkstory-${groupName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}-${scope}-s${seasonNumber}.png`;

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
  };

  const handleNativeShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof navigator.share !== 'function') {
      handleDownload();
      return;
    }
    canvas.toBlob(async (blob) => {
      if (!blob) {
        handleDownload();
        return;
      }
      const file = new File([blob], filename, { type: 'image/png' });
      try {
        await navigator.share({
          title: `LinkStory · ${groupName}`,
          text: quips[quipIdx % quips.length],
          files: [file],
        });
      } catch {
        // Utente ha annullato lo share sheet
      }
    }, 'image/png');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={tr('Esporta Card del Podio', 'Export Podium Card')}
      subtitle={tr(
        'Immagine in stile Dark pronta da inviare su WhatsApp o salvare',
        'Dark-themed graphic card ready to share on WhatsApp or download'
      )}
    >
      <div className="space-y-4">
        {/* Scelta Podio Stagione vs Podio del Giorno + Cambio battuta */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-queens-border bg-queens-canvas p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setScope('season')}
              className={`rounded-lg px-3 py-1.5 transition ${
                scope === 'season'
                  ? 'bg-white text-queens-skyDeep shadow-sm'
                  : 'text-queens-muted'
              }`}
            >
              {tr(`Podio Stagione ${seasonNumber}`, `Season ${seasonNumber}`)}
            </button>
            <button
              type="button"
              onClick={() => setScope('daily')}
              className={`rounded-lg px-3 py-1.5 transition ${
                scope === 'daily'
                  ? 'bg-white text-queens-skyDeep shadow-sm'
                  : 'text-queens-muted'
              }`}
            >
              {tr('Podio del Giorno', 'Daily Podium')}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuipIdx((prev) => prev + 1)}
            className="rounded-xl border border-queens-border bg-queens-canvas px-2.5 py-1.5 text-xs font-semibold text-queens-ink transition hover:border-queens-sky"
          >
            {tr('🎲 Cambia frase', '🎲 Next quip')}
          </button>
        </div>

        {/* Canvas nascosto HD + Anteprima visiva */}
        <canvas ref={canvasRef} className="hidden" />
        <div className="flex justify-center rounded-2xl border border-slate-800 bg-slate-950 p-2.5">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={tr('Anteprima Card Podio', 'Podium Card Preview')}
              className="max-h-[370px] w-auto rounded-xl object-contain shadow-lg"
            />
          ) : (
            <div className="py-16 text-xs text-slate-400">
              {tr('Generazione anteprima...', 'Rendering preview...')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {typeof navigator !== 'undefined' &&
            typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sage bg-queens-sageSoft px-3.5 py-2 text-xs font-bold text-queens-sageDeep transition hover:bg-queens-sage/45"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{tr('Condividi (WhatsApp)', 'Share')}</span>
              </button>
            )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{tr('Scarica PNG', 'Download PNG')}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
