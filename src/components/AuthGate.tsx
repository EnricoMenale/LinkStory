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
import { PreferenceToggles } from './PreferenceToggles';
import { usePreferences } from '../lib/preferences';
import {
  validatePassword,
  validateRegistrationInput,
  validateUsername,
} from '../lib/validation';
import type { LoginInput, RegisterInput } from '../types/models';

interface AuthGateProps {
  onLogin: (input: LoginInput) => Promise<void>;
  onRegister: (input: RegisterInput) => Promise<void>;
  onRequestPasswordReset?: (
    username: string,
    newPassword: string
  ) => Promise<void>;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  onLogin,
  onRegister,
  onRequestPasswordReset,
}) => {
  const { tr } = usePreferences();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);

  // Modale recupero password dimenticata
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotNewPw, setForgotNewPw] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [forgotBusy, setForgotBusy] = useState(false);

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRequestPasswordReset) return;
    setForgotError(null);
    const cleanU = forgotUsername.trim();
    if (!cleanU) {
      setForgotError(
        tr('Inserisci il tuo username.', 'Please enter your username.')
      );
      return;
    }
    const pwCheck = validatePassword(forgotNewPw);
    if (!pwCheck.valid) {
      setForgotError(
        pwCheck.error ??
          tr(
            'La nuova password deve contenere almeno 6 caratteri.',
            'New password must be at least 6 characters.'
          )
      );
      return;
    }
    setForgotBusy(true);
    try {
      await onRequestPasswordReset(cleanU, forgotNewPw);
      setForgotSuccess(true);
      setForgotNewPw('');
    } catch (err) {
      setForgotError(
        err instanceof Error
          ? err.message
          : tr(
              'Impossibile inviare la richiesta.',
              'Unable to submit reset request.'
            )
      );
    } finally {
      setForgotBusy(false);
    }
  };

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
        setError(
          validation.error ??
            tr('Controlla i dati inseriti.', 'Please check your input.')
        );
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
          err instanceof Error
            ? err.message
            : tr('Errore durante la registrazione.', 'Registration failed.')
        );
      } finally {
        setLoading(false);
      }
    } else {
      if (!username.trim() || !password) {
        setError(
          tr('Inserisci username e password.', 'Please enter username and password.')
        );
        return;
      }
      setLoading(true);
      try {
        await onLogin({ username: username.trim(), password });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : tr('Credenziali non valide.', 'Invalid credentials.')
        );
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-queens-canvas flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
      {/* Barra superiore fissa in pagina Login: Toggle Tema (☀️/🌙) + Toggle Lingua (🇮🇹/🇺🇸) */}
      <div className="fixed top-4 right-4 z-30 rounded-2xl border border-queens-border bg-white/95 p-1.5 shadow-card backdrop-blur-sm">
        <PreferenceToggles />
      </div>

      {/* Accent decorativi pastello (palette Queens) */}
      <div
        className="pointer-events-none fixed -top-24 -left-24 h-72 w-72 rounded-full opacity-35 blur-3xl"
        style={{ backgroundColor: '#9CBCF8' }}
      />
      <div
        className="pointer-events-none fixed top-1/3 -right-24 h-72 w-72 rounded-full opacity-30 blur-3xl"
        style={{ backgroundColor: '#BCDCA4' }}
      />
      <div
        className="pointer-events-none fixed -bottom-24 left-1/3 h-64 w-64 rounded-full opacity-30 blur-3xl"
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
              {tr('Accedi', 'Log in')}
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
              {tr('Registrati', 'Sign up')}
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
                    {tr('Nome *', 'First name *')}
                  </label>
                  <input
                    id="auth-firstname"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={tr('Es. Marco', 'e.g. Marco')}
                    autoComplete="given-name"
                    className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-lastname"
                    className="mb-1 block text-xs font-semibold text-queens-ink"
                  >
                    {tr('Cognome *', 'Last name *')}
                  </label>
                  <input
                    id="auth-lastname"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={tr('Es. Rossi', 'e.g. Rossi')}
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
                placeholder={
                  mode === 'register'
                    ? tr('Es. marco_99', 'e.g. marco_99')
                    : tr('Il tuo username', 'Your username')
                }
                autoComplete="username"
                className="w-full rounded-xl border border-queens-border bg-queens-canvas/50 px-3 py-2 text-sm text-queens-ink outline-none transition focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
              />
              {mode === 'register' && (
                <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                  {usernameCheck?.valid ? (
                    <span className="inline-flex items-center gap-1 text-queens-sageDeep font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {tr('Username valido', 'Valid username')}
                    </span>
                  ) : (
                    <span className="text-queens-muted">
                      {tr(
                        'Inizia con una lettera, almeno 3 lettere, nessuno spazio.',
                        'Starts with a letter, at least 3 letters, no spaces.'
                      )}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-queens-ink"
                >
                  Password *
                </label>
                {mode === 'login' && onRequestPasswordReset && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotUsername(username.trim());
                      setForgotNewPw('');
                      setForgotError(null);
                      setForgotSuccess(false);
                      setForgotOpen(true);
                    }}
                    className="text-[11px] font-bold text-queens-skyDeep hover:underline"
                  >
                    {tr('Password dimenticata?', 'Forgot password?')}
                  </button>
                )}
              </div>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tr('Almeno 6 caratteri', 'At least 6 characters')}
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
                      {tr(
                        'Password valida (min. 6 caratteri)',
                        'Valid password (min. 6 characters)'
                      )}
                    </span>
                  ) : (
                    <span className="text-queens-muted">
                      {tr(
                        'Minimo 6 caratteri (lettere, numeri o simboli).',
                        'Minimum 6 characters (letters, numbers or symbols).'
                      )}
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
                ? tr('Attendere...', 'Please wait...')
                : mode === 'login'
                ? tr('Accedi a LinkStory', 'Log in to LinkStory')
                : tr('Crea account e accedi', 'Create account & log in')}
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
              <span>
                {tr('Come funziona LinkStory?', 'How does LinkStory work?')}
              </span>
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-queens-muted">
              <Lock className="h-3 w-3 text-queens-skyDeep" />
              <span>
                {tr(
                  'Gruppi privati · Area riservata ai giocatori registrati',
                  'Private groups · Reserved for registered players'
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Pop-up recupero Password Dimenticata */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title={tr('Password dimenticata?', 'Forgot your password?')}
        subtitle={tr(
          "Scegli una nuova password: la richiesta verrà approvata dall'Admin",
          'Choose a new password: your request will be approved by the Admin'
        )}
      >
        {forgotSuccess ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-queens-sage bg-queens-sageSoft p-4 text-xs leading-relaxed text-queens-sageDeep">
              <p className="font-extrabold">
                {tr(
                  '✅ Richiesta inviata con successo!',
                  '✅ Reset request submitted!'
                )}
              </p>
              <p className="mt-1">
                {tr(
                  "La tua nuova password è stata cifrata e messa in attesa. Avvisa l'Admin: non appena approva la richiesta dal suo pannello (senza vedere la tua password), potrai accedere subito con la nuova password scelta.",
                  'Your new password has been encrypted and queued. Let the Admin know: as soon as they approve it in their panel (without seeing your password), you can log in right away.'
                )}
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-bold text-white"
              >
                {tr('Torna al Login', 'Back to Login')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleForgotSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="forgot-username"
                className="mb-1 block text-xs font-bold text-queens-ink"
              >
                {tr('Il tuo Username', 'Your Username')}
              </label>
              <input
                id="forgot-username"
                type="text"
                required
                value={forgotUsername}
                onChange={(e) => setForgotUsername(e.target.value)}
                placeholder={tr('Es. marco_99', 'e.g. marco_99')}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs font-semibold text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>

            <div>
              <label
                htmlFor="forgot-new-password"
                className="mb-1 block text-xs font-bold text-queens-ink"
              >
                {tr(
                  'Nuova password desiderata (min. 6 caratteri)',
                  'Desired new password (min. 6 characters)'
                )}
              </label>
              <input
                id="forgot-new-password"
                type="password"
                required
                value={forgotNewPw}
                onChange={(e) => setForgotNewPw(e.target.value)}
                placeholder={tr('Almeno 6 caratteri', 'At least 6 characters')}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>

            {forgotError && (
              <div className="flex items-start gap-2 rounded-xl border border-queens-coral/50 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{forgotError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink hover:bg-queens-canvas"
              >
                {tr('Annulla', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={forgotBusy}
                className="rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
              >
                {forgotBusy
                  ? tr('Invio...', 'Submitting...')
                  : tr('Invia richiesta reset', 'Submit reset request')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Pop-up breve "Come funziona LinkStory" */}
      <Modal
        open={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        title={tr('Come funziona LinkStory in breve', 'How LinkStory works in brief')}
        subtitle={tr(
          'La classifica condivisa per i Puzzle Games giornalieri di LinkedIn',
          'The shared leaderboard for daily LinkedIn Puzzle Games'
        )}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3.5 text-xs leading-relaxed text-queens-ink">
          <div className="flex items-start gap-3 rounded-xl border border-queens-sky/50 bg-queens-skySoft/60 p-3">
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-queens-skyDeep" />
            <div>
              <p className="font-bold text-queens-ink">
                {tr('1. Gruppi privati su invito', '1. Invite-only private groups')}
              </p>
              <p className="mt-0.5 text-queens-muted">
                {tr(
                  "Registrati e crea un gruppo invitando i tuoi amici tramite il loro username: riceveranno l'invito nella casella della posta in alto accanto al nome ed entreranno nel gruppo accettandolo.",
                  'Sign up and create a group by inviting friends via their username: they will receive the invite in their inbox next to their name and join upon accepting.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-queens-lemon bg-queens-lemonSoft/70 p-3">
            <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-queens-lemonDeep" />
            <div>
              <p className="font-bold text-queens-ink">
                {tr(
                  '2. Punteggi sul podio e filtri parziali',
                  '2. Podium points & partial filters'
                )}
              </p>
              <p className="mt-0.5 text-queens-muted">
                {tr(
                  'Su SumBreak e Wend i primi tre prendono 3, 2 e 1 pt; su Queens, Patches e Zip prendono 6, 4 e 2 pt (0 pt dal 4° in giù, con gestione automatica dei parimerito). Nella Classifica Generale puoi filtrare i giochi con i toggle.',
                  'In SumBreak and Wend the top three earn 3, 2 and 1 pt; in Queens, Patches and Zip they earn 6, 4 and 2 pt (0 pt from 4th place down, with automatic tie handling). Filter any subset of games in the Overall Leaderboard.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-queens-sage bg-queens-sageSoft/70 p-3">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-queens-sageDeep" />
            <div>
              <p className="font-bold text-queens-ink">
                {tr(
                  '3. Aggiornamento punteggi, reazioni e chat',
                  '3. Score updates, reactions & chat'
                )}
              </p>
              <p className="mt-0.5 text-queens-muted">
                {tr(
                  "L'amministratore del gruppo aggiorna i risultati giornalieri. Se non sei amministratore del gruppo, puoi inviare con un clic una richiesta nella chat per ottenere 15 minuti di permesso temporaneo!",
                  'Group admins update daily results. Non-admin members can send a one-click request in chat to get a temporary 15-minute score editing permission!'
                )}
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
            {tr('Tutto chiaro!', 'Got it!')}
          </button>
        </div>
      </Modal>
    </div>
  );
};
