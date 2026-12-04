import React from 'react';
import { Crown, LogOut, Mail, Pencil, Plus, ShieldCheck, Users } from 'lucide-react';
import { LinkStoryLogo } from './LinkStoryLogo';
import { PreferenceToggles } from './PreferenceToggles';
import { getDisplayName, isGroupAdminUser } from '../lib/constants';
import { usePreferences } from '../lib/preferences';
import { getPlayableMembers } from '../lib/scoring';
import type { Group, User } from '../types/models';

interface HeaderProps {
  currentUser: User;
  activeGroup: Group | null;
  pendingInvitationsCount: number;
  onOpenInvitationsClick: () => void;
  onManageGroupClick: () => void;
  onAddGameClick: () => void;
  onAddUserClick: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeGroup,
  pendingInvitationsCount,
  onOpenInvitationsClick,
  onManageGroupClick,
  onAddGameClick,
  onAddUserClick,
  onLogout,
}) => {
  const { tr } = usePreferences();
  const isSystemAdmin = currentUser.role === 'admin';
  const playableCount = activeGroup
    ? getPlayableMembers(activeGroup.members).length
    : 0;
  const isGroupAdmin = isGroupAdminUser(activeGroup, currentUser.id);

  return (
    <header className="sticky top-0 z-30 border-b border-queens-border bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Sinistra: Logo LS + Titolo */}
        <div className="flex items-center gap-3 min-w-0">
          <LinkStoryLogo size={40} className="shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate text-base sm:text-lg font-extrabold tracking-tight text-queens-ink">
              LinkedIn PuzzleGames History
            </h1>
            <p className="text-[11px] font-medium text-queens-muted leading-none">
              LinkStory
            </p>
          </div>
        </div>

        {/* Centro: Badge Gruppo Attivo (o Modalità Sistema per Admin) */}
        <div className="order-3 w-full sm:order-2 sm:w-auto flex justify-center">
          {isSystemAdmin ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-queens-lavender bg-queens-lavenderSoft px-3.5 py-1.5 text-xs font-semibold text-queens-lavenderDeep">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>
                {tr(
                  'Gestione Globale Giochi & Utenti',
                  'Global Games & Users Management'
                )}
              </span>
            </div>
          ) : activeGroup ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-queens-sky/70 bg-queens-skySoft px-3.5 py-1.5 text-xs font-semibold text-queens-skyDeep">
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[180px] truncate">{activeGroup.name}</span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-queens-ink border border-queens-sky/40">
                {playableCount}{' '}
                {playableCount === 1
                  ? tr('giocatore', 'player')
                  : tr('giocatori', 'players')}
              </span>
              {isGroupAdmin && (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300">
                    <Crown className="h-3 w-3" />
                    {tr('Admin gruppo', 'Group admin')}
                  </span>
                  <button
                    type="button"
                    onClick={onManageGroupClick}
                    title={tr(
                      'Rinomina o gestisci il gruppo',
                      'Rename or manage group'
                    )}
                    aria-label={tr(
                      'Rinomina o gestisci il gruppo',
                      'Rename or manage group'
                    )}
                    className="rounded-full bg-white/90 p-1 text-queens-skyDeep border border-queens-sky/50 transition hover:bg-white"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-queens-border bg-queens-canvas px-3.5 py-1.5 text-xs font-medium text-queens-muted">
              <Users className="h-3.5 w-3.5" />
              <span>
                {tr('Nessun gruppo selezionato', 'No group selected')}
              </span>
            </div>
          )}
        </div>

        {/* Destra: Pulsanti Admin (solo Admin), Nome + Casella Posta + Toggle Tema & Lingua, Esci */}
        <div className="order-2 sm:order-3 flex flex-wrap items-center gap-2">
          {isSystemAdmin && (
            <>
              <button
                type="button"
                onClick={onAddGameClick}
                className="inline-flex items-center gap-1 rounded-xl border border-queens-sage bg-queens-sageSoft px-3 py-1.5 text-xs font-semibold text-queens-sageDeep transition hover:bg-queens-sage/45"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Aggiungi Gioco', 'Add Game')}</span>
              </button>

              <button
                type="button"
                onClick={onAddUserClick}
                className="inline-flex items-center gap-1 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-3 py-1.5 text-xs font-semibold text-queens-lavenderDeep transition hover:bg-queens-lavender/40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Aggiungi Utente', 'Add User')}</span>
              </button>
            </>
          )}

          {/* Blocco Utente + Casella Posta Inviti + Toggle Tema (☀️/🌙) + Toggle Lingua (🇮🇹/🇺🇸) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-xl border border-queens-border bg-queens-canvas px-3 py-1.5 text-xs font-semibold text-queens-ink">
              {isSystemAdmin && (
                <ShieldCheck className="h-3.5 w-3.5 text-queens-skyDeep" />
              )}
              <span className="max-w-[130px] sm:max-w-[160px] truncate">
                {getDisplayName(currentUser)}
              </span>
            </div>

            {!isSystemAdmin && (
              <button
                type="button"
                onClick={onOpenInvitationsClick}
                aria-label={
                  pendingInvitationsCount > 0
                    ? tr(
                        `Casella inviti (${pendingInvitationsCount} in attesa)`,
                        `Invitations inbox (${pendingInvitationsCount} pending)`
                      )
                    : tr('Casella inviti', 'Invitations inbox')
                }
                title={tr(
                  'Richieste pendenti di invito ai gruppi',
                  'Pending group invitations'
                )}
                className={`relative inline-flex items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                  pendingInvitationsCount > 0
                    ? 'border-queens-skyDeep bg-queens-skySoft text-queens-skyDeep shadow-sm hover:bg-queens-sky/45'
                    : 'border-queens-border bg-white text-queens-muted hover:border-queens-sky hover:bg-queens-canvas hover:text-queens-ink'
                }`}
              >
                <Mail className="h-4 w-4" />
                {pendingInvitationsCount > 0 && (
                  <span className="ml-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-queens-coralDeep px-1 text-[10px] font-extrabold text-white">
                    {pendingInvitationsCount}
                  </span>
                )}
              </button>
            )}

            <PreferenceToggles />
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 rounded-xl border border-queens-border bg-white px-3 py-1.5 text-xs font-semibold text-queens-muted transition hover:border-queens-coral/50 hover:bg-queens-coralSoft hover:text-queens-coralDeep"
            title={tr("Esci dall'account", 'Log out')}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{tr('Esci', 'Log out')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
