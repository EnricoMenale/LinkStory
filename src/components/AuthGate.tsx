import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  KeyRound,
  Lock,
  LogIn,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { LinkStoryLogo } from './LinkStoryLogo';
import { Modal } from './Modal';
import {
  validatePassword,
  validateRegistrationInput,
  validateUsername,
} from '../lib/validation';
import type { LoginInput, RegisterInput } from '../types/models';

interface AuthGateProps {
  onLogin: (input: LoginInput) => Promise<void>;
  onRegister: (input: RegisterInput) => Promise<void>;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onLogin, onRegister }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);

  const usernameCheck = username ? validateUsername(username) : null;
  const passwordCheck = password ? validatePassword(password) : null;

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      const validation = validateRegistrationInput({
        firstName,
        lastName,
        username,
        password,
      });
      if (!validation.valid) {
        setError(validation.error ?? 'Controlla i dati inseriti.');
        return;
      }
      setLoading(true);
      try {
        await onRegister({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          username: username.trim(),
          password,
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Errore durante la registrazione.'
        );
      } finally {
        setLoading(false);
      }
    } else {
      if (!username.trim() || !password) {
        setError('Inserisci username e password.');
        return;
      }
      setLoading(true);
      try {
        await onLogin({ username: username.trim(), password });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Credenziali non valide.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-queens-canvas flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Accent decorativi pastello (palette Queens) */}
      <div
        className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full opacity-45 blur-3xl"
        style={{ backgroundColor: '#9CBCF8' }}
      />
      <div
        className="pointer-events-none fixed top-1/3 -right-24 h-72 w-72 rounded-full opacity-40 blur-3xl"
        style={{ backgroundColor: '#BCDCA4' }}
      />
      <div
        className="pointer-events-none fixed -bottom-24 left-1/3 h-64 w-64 rounded-full opacity-45 blur-3xl"
        style={{ backgroundColor: '#E8F094' }}
      />

      <div className="relative z-10 w-full max-w-md">
        {/* Branding Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 rounded-2xl bg-white p-2 shadow-card border border-queens-border">
            <LinkStoryLogo size={54} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-queens-ink">
            LinkStory
          </h1>
          <p className="mt-1 text-sm font-medium text-queens-muted">
            LinkedIn PuzzleGames History
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-queens-border bg-white p-6 shadow-soft">
          {/* Tabs */}
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-queens-canvas p-1 border border-queens-border">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-white text-queens-skyDeep shadow-sm border border-queens-border/80'
                  : 'text-queens-muted hover:text-queens-ink'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Accedi
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-white text-queens-sageDeep shadow-sm border border-queens-border/80'
                  : 'text-queens-muted hover:text-queens-ink'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              Registrati
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3.5 py-2.5 text-sm text-queens-coralDeep"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="auth-firstname"
                    className="mb-1 block text-xs font-semibold text-queens-ink"
                  >
                    Nome *
                  </label>
                  <input
                    id="auth-firstname"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Es. Marco"
                    autoComplete="given-name"
                    className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-lastname"
                    className="mb-1 block text-xs font-semibold text-queens-ink"
                  >
                    Cognome *
                  </label>
                  <input
                    id="auth-lastname"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Es. Rossi"
                    autoComplete="family-name"
                    className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-username"
                className="mb-1 block text-xs font-semibold text-queens-ink"
              >
                Username *
              </label>
              <input
                id="auth-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={mode === 'register' ? 'Es. marco_99' : 'Il tuo username'}
                autoComplete="username"
                className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
              />
              {mode === 'register' && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                  {usernameCheck?.valid ? (
                    <span className="inline-flex items-center gap-1 text-queens-sageDeep font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Username valido
                    </span>
                  ) : (
                    <span className="text-queens-muted">
                      Inizia con una lettera, almeno 3 lettere, nessuno spazio.
                    </span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1 block text-xs font-semibold text-queens-ink"
              >
                Password *
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Almeno 6 caratteri"
                autoComplete={
                  mode === 'register' ? 'new-password' : 'current-password'
                }
                className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
              />
              {mode === 'register' && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                  {passwordCheck?.valid ? (
                    <span className="inline-flex items-center gap-1 text-queens-sageDeep font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Password valida (min. 6 caratteri)
                    </span>
                  ) : (
                    <span className="text-queens-muted">
                      Minimo 6 caratteri (lettere, numeri o simboli).
                    </span>
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-queens-skyDeep px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#234994] disabled:opacity-60"
            >
              {loading
                ? 'Attendere...'
                : mode === 'login'
                ? 'Accedi a LinkStory'
                : 'Crea account e accedi'}
            </button>
          </form>

          {/* Pulsante Pop-up informativo sotto il form di login */}
          <div className="mt-5 flex flex-col items-center gap-2.5 border-t border-queens-border pt-4">
            <button
              type="button"
              onClick={() => setHowItWorksOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sky/70 bg-queens-skySoft px-3.5 py-2 text-xs font-bold text-queens-skyDeep transition hover:bg-queens-sky/45"
            >
              <HelpCircle className="h-4 w-4" />
              <span>Come funziona LinkStory?</span>
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-queens-muted">
              <Lock className="h-3 w-3 text-queens-skyDeep" />
              <span>Gruppi privati · Area riservata ai giocatori registrati</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pop-up breve "Come funziona LinkStory" */}
      <Modal
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        title="Come funziona LinkStory in breve"
        subtitle="La classifica condivisa per i Puzzle Games giornalieri di LinkedIn"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3.5 text-xs leading-relaxed text-queens-ink">
          <div className="flex items-start gap-3 rounded-xl border border-queens-sky/50 bg-queens-skySoft/60 p-3">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-queens-skyDeep" />
            <div>
              <p className="font-bold text-queens-ink">1. Gruppi privati su invito</p>
              <p className="mt-0.5 text-queens-muted">
                Registrati e crea un gruppo invitando i tuoi amici tramite il loro{' '}
                <strong>username</strong>: riceveranno l&apos;invito nella{' '}
                <strong>casella della posta</strong> in alto accanto al nome e
                entreranno nel gruppo accettandolo. Chi crea il gruppo può inviare
                nuovi inviti o rimuovere partecipanti anche in seguito.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-queens-lemon bg-queens-lemonSoft/70 p-3">
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-queens-lemonDeep" />
            <div>
              <p className="font-bold text-queens-ink">
                2. Punteggi sul podio e filtri parziali
              </p>
              <p className="mt-0.5 text-queens-muted">
                Su <em>SumBreak</em> e <em>Wend</em> i primi tre prendono{' '}
                <strong>3, 2 e 1 pt</strong>; su <em>Queens</em>, <em>Patches</em> e{' '}
                <em>Zip</em> prendono <strong>6, 4 e 2 pt</strong> (0 pt dal 4° in giù,
                con gestione automatica dei parimerito). Nella{' '}
                <strong>Classifica Generale</strong> puoi filtrare i punteggi parziali
                con i toggle.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-queens-sage bg-queens-sageSoft/70 p-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-queens-sageDeep" />
            <div>
              <p className="font-bold text-queens-ink">
                3. Aggiornamento punteggi, reazioni e chat
              </p>
              <p className="mt-0.5 text-queens-muted">
                L&apos;amministratore del gruppo aggiorna le vittorie giornaliere. Se non
                sei amministratore del gruppo, puoi inviare con un clic una{' '}
                <strong>richiesta nella chat</strong>: quando l&apos;amministratore
                approva, puoi aggiornare temporaneamente i punteggi!
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setHowItWorksOpen(false)}
            className="rounded-xl bg-queens-skyDeep px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#234994]"
          >
            Tutto chiaro!
          </button>
        </div>
      </Modal>
    </div>
  );
};
