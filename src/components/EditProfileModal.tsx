import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, UserCheck } from 'lucide-react';
import { Modal } from './Modal';
import { usePreferences } from '../lib/preferences';
import {
  validatePassword,
  validateProfileInput,
  validateUsername,
} from '../lib/validation';
import type { UpdateProfileInput, User } from '../types/models';

interface EditProfileModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: User;
  onSaveProfile: (input: UpdateProfileInput) => Promise<void>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  onClose,
  currentUser,
  onSaveProfile,
  onChangePassword,
}) => {
  const { tr } = usePreferences();
  const [firstName, setFirstName] = useState(currentUser.firstName);
  const [lastName, setLastName] = useState(currentUser.lastName);
  const [username, setUsername] = useState(currentUser.username);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (open) {
      setFirstName(currentUser.firstName);
      setLastName(currentUser.lastName);
      setUsername(currentUser.username);
      setProfileError(null);
      setCurrentPassword('');
      setNewPassword('');
      setPwError(null);
      setPwSuccess(null);
    }
  }, [open, currentUser.firstName, currentUser.lastName, currentUser.username]);

  const usernameCheck = username ? validateUsername(username) : null;

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);

    const check = validateProfileInput({ firstName, lastName, username });
    if (!check.valid) {
      setProfileError(
        check.error ??
          tr('Controlla i dati inseriti.', 'Please check your input.')
      );
      return;
    }

    setSavingProfile(true);
    try {
      await onSaveProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
      });
      onClose();
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : tr(
              'Impossibile aggiornare il profilo.',
              'Unable to update profile.'
            )
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError(
        tr(
          'Inserisci la tua password attuale.',
          'Please enter your current password.'
        )
      );
      return;
    }
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.valid) {
      setPwError(
        pwCheck.error ??
          tr(
            'La nuova password deve avere almeno 6 caratteri.',
            'New password must be at least 6 characters.'
          )
      );
      return;
    }

    setSavingPw(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwSuccess(
        tr('Password aggiornata con successo!', 'Password updated successfully!')
      );
    } catch (err) {
      setPwError(
        err instanceof Error
          ? err.message
          : tr(
              'Impossibile aggiornare la password.',
              'Unable to update password.'
            )
      );
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-md"
      title={tr('Modifica il tuo Profilo', 'Edit Your Profile')}
      subtitle={tr(
        'Aggiorna Nome, Cognome, Username univoco o la tua password',
        'Update First Name, Last Name, unique Username, or your password'
      )}
    >
      <div className="max-h-[76vh] overflow-y-auto ls-scroll pr-1 space-y-5">
        {/* FORM 1: NOME, COGNOME, USERNAME */}
        <form onSubmit={handleProfileSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-first-name"
                className="mb-1 block text-xs font-bold text-queens-ink"
              >
                {tr('Nome', 'First Name')}
              </label>
              <input
                id="profile-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                maxLength={60}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs font-semibold text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>

            <div>
              <label
                htmlFor="profile-last-name"
                className="mb-1 block text-xs font-bold text-queens-ink"
              >
                {tr('Cognome', 'Last Name')}
              </label>
              <input
                id="profile-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                maxLength={60}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs font-semibold text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-username"
              className="mb-1 block text-xs font-bold text-queens-ink"
            >
              {tr('Username (univoco)', 'Username (unique)')}
            </label>
            <input
              id="profile-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={40}
              className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs font-semibold text-queens-ink outline-none focus:border-queens-skyDeep"
            />
            {usernameCheck && !usernameCheck.valid && (
              <p className="mt-1 text-[11px] font-medium text-queens-coralDeep">
                {usernameCheck.error}
              </p>
            )}
          </div>

          {profileError && (
            <div className="flex items-start gap-2 rounded-xl border border-queens-coral/50 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-1.5 rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>
                {savingProfile
                  ? tr('Salvataggio...', 'Saving...')
                  : tr('Salva dati profilo', 'Save profile')}
              </span>
            </button>
          </div>
        </form>

        {/* FORM 2: CAMBIA PASSWORD PERSONALE */}
        <form
          onSubmit={handlePasswordSubmit}
          className="space-y-3 border-t border-queens-border pt-4"
        >
          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-queens-muted">
            <KeyRound className="h-3.5 w-3.5" />
            <span>{tr('Cambia Password', 'Change Password')}</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-current-pw"
                className="mb-1 block text-[11px] font-bold text-queens-ink"
              >
                {tr('Password attuale', 'Current password')}
              </label>
              <input
                id="profile-current-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>

            <div>
              <label
                htmlFor="profile-new-pw"
                className="mb-1 block text-[11px] font-bold text-queens-ink"
              >
                {tr('Nuova password (min. 6)', 'New password (min. 6)')}
              </label>
              <input
                id="profile-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
              />
            </div>
          </div>

          {pwError && (
            <div className="flex items-start gap-2 rounded-xl border border-queens-coral/50 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{pwError}</span>
            </div>
          )}

          {pwSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-queens-sage bg-queens-sageSoft px-3 py-2 text-xs font-bold text-queens-sageDeep">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{pwSuccess}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink hover:bg-queens-canvas"
            >
              {tr('Chiudi', 'Close')}
            </button>
            <button
              type="submit"
              disabled={savingPw}
              className="inline-flex items-center gap-1.5 rounded-xl border border-queens-lavender bg-queens-lavenderSoft px-3.5 py-2 text-xs font-bold text-queens-lavenderDeep transition hover:bg-queens-lavender/35 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>
                {savingPw
                  ? tr('Aggiornamento...', 'Updating...')
                  : tr('Aggiorna password', 'Update password')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
