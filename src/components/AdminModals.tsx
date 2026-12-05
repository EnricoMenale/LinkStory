import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  Crown,
  Inbox,
  Mail,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { ConfirmModal } from './ConfirmModal';
import { QUEENS_PALETTE, getDisplayName, isGroupAdminUser } from '../lib/constants';
import { usePreferences } from '../lib/preferences';
import {
  validatePointsPerWin,
  validateRegistrationInput,
} from '../lib/validation';
import type {
  CreateGameInput,
  Group,
  GroupInvitation,
  RegisterInput,
  User,
} from '../types/models';

/* ============================================================================
 * 1. MODALE + AGGIUNGI GIOCO (SOLO ADMIN DI SISTEMA)
 * ========================================================================== */
interface AddGameModalProps {
  open: boolean;
  onClose: () => void;
  onCreateGame: (input: CreateGameInput) => Promise<void>;
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato immagine non valido.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const AddGameModal: React.FC<AddGameModalProps> = ({
  open,
  onClose,
  onCreateGame,
}) => {
  const { tr } = usePreferences();
  const [name, setName] = useState('');
  const [weightMode, setWeightMode] = useState<'1' | '2' | 'custom'>('1');
  const [customWeight, setCustomWeight] = useState('3');
  const [accentColor, setAccentColor] = useState(QUEENS_PALETTE[0].hex);
  const [iconUrl, setIconUrl] = useState('/favicon.svg');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const resolvedPoints =
    weightMode === '1'
      ? 1
      : weightMode === '2'
      ? 2
      : Number.parseInt(customWeight, 10);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(
        tr(
          'Seleziona un file immagine (PNG, JPG, WebP o SVG).',
          'Please select an image file (PNG, JPG, WebP or SVG).'
        )
      );
      return;
    }
    setError(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setIconUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Errore nel caricamento icona.', 'Error uploading icon.')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError(tr('Inserisci il nome del gioco.', 'Please enter the game name.'));
      return;
    }
    const weightCheck = validatePointsPerWin(resolvedPoints);
    if (!weightCheck.valid) {
      setError(
        weightCheck.error ?? tr('Peso punti non valido.', 'Invalid point scale.')
      );
      return;
    }

    setLoading(true);
    try {
      await onCreateGame({
        name: name.trim(),
        pointsPerWin: resolvedPoints,
        iconUrl,
        accentColor,
      });
      setName('');
      setWeightMode('1');
      setCustomWeight('3');
      setIconUrl('/favicon.svg');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Errore nella creazione del gioco.', 'Error creating game.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Aggiungi Nuovo Gioco', 'Add New Game')}
      subtitle={tr(
        'Il nuovo gioco sarà disponibile per tutti i gruppi nella sidebar, nella Classifica Generale e nei filtri toggle.',
        'The new game will be available to all groups in the sidebar, Overall Leaderboard, and toggle filters.'
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="new-game-name"
            className="mb-1 block text-xs font-semibold text-queens-ink"
          >
            {tr('Nome del gioco *', 'Game name *')}
          </label>
          <input
            id="new-game-name"
            type="text"
            required
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Es. Tango, Pinpoint, Crossclimb..."
            className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
          />
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-queens-ink">
            {tr(
              'Scala punti podio (1° / 2° / 3° posto) *',
              'Podium point scale (1st / 2nd / 3rd place) *'
            )}
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(['1', '2', 'custom'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setWeightMode(opt)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  weightMode === opt
                    ? 'border-queens-skyDeep bg-queens-skySoft text-queens-skyDeep'
                    : 'border-queens-border bg-queens-canvas text-queens-muted hover:text-queens-ink'
                }`}
              >
                {opt === '1'
                  ? '3 / 2 / 1 pt'
                  : opt === '2'
                  ? '6 / 4 / 2 pt'
                  : tr('Personalizzato', 'Custom')}
              </button>
            ))}
          </div>
          {weightMode === 'custom' && (
            <input
              type="number"
              min={1}
              max={100}
              value={customWeight}
              onChange={(e) => setCustomWeight(e.target.value)}
              className="mt-2 w-full rounded-xl border border-queens-border bg-white px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep"
              placeholder={tr(
                'Moltiplicatore intero (es. 3 → 9/6/3 pt)',
                'Integer multiplier (e.g. 3 → 9/6/3 pt)'
              )}
            />
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-queens-ink">
            {tr('Icona del gioco', 'Game icon')}
          </span>
          <div className="flex items-center gap-3">
            <img
              src={iconUrl}
              alt={tr('Anteprima icona', 'Icon preview')}
              className="h-12 w-12 rounded-xl border border-queens-border bg-white object-cover"
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-xs font-semibold text-queens-ink transition hover:border-queens-sky hover:bg-queens-skySoft">
              <Upload className="h-3.5 w-3.5" />
              <span>{tr('Carica icona', 'Upload icon')}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-queens-ink">
            {tr('Colore pastello (Palette Queens)', 'Pastel color (Queens Palette)')}
          </span>
          <div className="flex flex-wrap gap-2">
            {QUEENS_PALETTE.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setAccentColor(c.hex)}
                title={c.name}
                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition ${
                  accentColor === c.hex
                    ? 'border-queens-ink scale-110'
                    : 'border-white shadow-sm hover:scale-105'
                }`}
                style={{ backgroundColor: c.hex }}
              >
                {accentColor === c.hex && (
                  <Check className="h-4 w-4 text-slate-900" />
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
          >
            {tr('Annulla', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-queens-sageDeep px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {loading
              ? tr('Creazione...', 'Creating...')
              : tr('Salva gioco', 'Save game')}
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* ============================================================================
 * 2. MODALE + AGGIUNGI UTENTE (SOLO ADMIN DI SISTEMA)
 * ========================================================================== */
interface AddUserModalProps {
  open: boolean;
  onClose: () => void;
  onCreateUser: (input: RegisterInput) => Promise<void>;
}

export const AddUserModal: React.FC<AddUserModalProps> = ({
  open,
  onClose,
  onCreateUser,
}) => {
  const { tr } = usePreferences();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateRegistrationInput({
      firstName,
      lastName,
      username,
      password,
    });
    if (!check.valid) {
      setError(check.error ?? tr('Dati non validi.', 'Invalid data.'));
      return;
    }

    setLoading(true);
    try {
      await onCreateUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        username: username.trim(),
        password,
      });
      setFirstName('');
      setLastName('');
      setUsername('');
      setPassword('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Errore creazione utente.', 'Error creating user.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Aggiungi Nuovo Utente', 'Add New User')}
      subtitle={tr(
        'Crea manualmente un account giocatore con le stesse regole di validazione.',
        'Manually create a player account with the same validation rules.'
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-queens-ink">
              {tr('Nome *', 'First name *')}
            </label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder={tr('Es. Giulia', 'e.g. Giulia')}
              className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-queens-ink">
              {tr('Cognome *', 'Last name *')}
            </label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={tr('Es. Bianchi', 'e.g. Bianchi')}
              className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-queens-ink">
            Username *
          </label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={tr('Es. giulia_b98', 'e.g. giulia_b98')}
            className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white"
          />
          <p className="mt-1 text-[11px] text-queens-muted">
            {tr(
              'Inizia con una lettera, almeno 3 lettere, nessuno spazio.',
              'Starts with a letter, at least 3 letters, no spaces.'
            )}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-queens-ink">
            Password *
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tr('Almeno 6 caratteri', 'At least 6 characters')}
            className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
          >
            {tr('Annulla', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-queens-lavenderDeep px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {loading
              ? tr('Creazione...', 'Creating...')
              : tr('Crea utente', 'Create user')}
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* ============================================================================
 * 3. MODALE + AGGIUNGI GRUPPO (CON INVIO RICHIESTE NELLA CASELLA POSTA)
 * ========================================================================== */
interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: User;
  onLookupUsername: (username: string) => Promise<User | null>;
  onSearchUsers: (query: string) => Promise<User[]>;
  onCreateGroup: (name: string, memberUsernames: string[]) => Promise<void>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  open,
  onClose,
  currentUser,
  onLookupUsername,
  onSearchUsers,
  onCreateGroup,
}) => {
  const { tr } = usePreferences();
  const [groupName, setGroupName] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleQueryChange = async (value: string) => {
    setUsernameInput(value);
    setError(null);
    if (value.trim().length >= 2) {
      try {
        const res = await onSearchUsers(value.trim());
        setSuggestions(
          res.filter(
            (u) =>
              u.id !== currentUser.id &&
              !selectedUsers.some((s) => s.id === u.id)
          )
        );
      } catch {
        setSuggestions([]);
      }
    } else {
      setSuggestions([]);
    }
  };

  const addUserChip = (user: User) => {
    if (user.id === currentUser.id) return;
    if (selectedUsers.some((s) => s.id === user.id)) return;
    setSelectedUsers((prev) => [...prev, user]);
    setUsernameInput('');
    setSuggestions([]);
    setError(null);
  };

  const handleAddByExactUsername = async () => {
    const clean = usernameInput.trim();
    if (!clean) return;
    setError(null);
    try {
      const found = await onLookupUsername(clean);
      if (!found) {
        setError(
          tr(
            `Nessun utente trovato con username "${clean}".`,
            `No user found with username "${clean}".`
          )
        );
        return;
      }
      if (found.id === currentUser.id) {
        setError(
          tr(
            'Sei già incluso automaticamente nel gruppo.',
            'You are already automatically included in the group.'
          )
        );
        return;
      }
      addUserChip(found);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Errore nella verifica username.', 'Error checking username.')
      );
    }
  };

  const removeChip = (id: string) => {
    setSelectedUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!groupName.trim()) {
      setError(
        tr('Inserisci un nome per il gruppo.', 'Please enter a group name.')
      );
      return;
    }

    setLoading(true);
    try {
      await onCreateGroup(
        groupName.trim(),
        selectedUsers.map((u) => u.username)
      );
      setGroupName('');
      setUsernameInput('');
      setSelectedUsers([]);
      setSuggestions([]);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Errore creazione gruppo.', 'Error creating group.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Crea Nuovo Gruppo', 'Create New Group')}
      subtitle={tr(
        "Gli utenti selezionati non vengono aggiunti direttamente: riceveranno l'invito nella propria casella della posta.",
        'Selected users are not added directly: they will receive an invitation in their inbox.'
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="group-name-input"
            className="mb-1 block text-xs font-semibold text-queens-ink"
          >
            {tr('Nome del gruppo *', 'Group name *')}
          </label>
          <input
            id="group-name-input"
            type="text"
            required
            maxLength={60}
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder={tr(
              'Es. Colleghi Milano, Amici Queens...',
              'e.g. Office Crew, Queens Friends...'
            )}
            className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 px-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white focus:ring-2 focus:ring-queens-sky/40"
          />
        </div>

        <div>
          <label
            htmlFor="group-member-search"
            className="mb-1 block text-xs font-semibold text-queens-ink"
          >
            {tr(
              'Invita amici tramite username (opzionale: puoi invitarli anche dopo)',
              'Invite friends by username (optional: you can also invite later)'
            )}
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-queens-muted" />
              <input
                id="group-member-search"
                type="text"
                value={usernameInput}
                onChange={(e) => handleQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddByExactUsername();
                  }
                }}
                placeholder={tr(
                  'Digita lo username di un amico...',
                  "Type a friend's username..."
                )}
                className="w-full rounded-xl border border-queens-border bg-queens-canvas/60 pl-9 pr-3 py-2 text-sm text-queens-ink outline-none focus:border-queens-skyDeep focus:bg-white"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleAddByExactUsername()}
              className="inline-flex items-center gap-1 rounded-xl border border-queens-sky bg-queens-skySoft px-3 py-2 text-xs font-bold text-queens-skyDeep hover:bg-queens-sky/45"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('Invita', 'Invite')}</span>
            </button>
          </div>

          {suggestions.length > 0 && (
            <div className="mt-1.5 rounded-xl border border-queens-border bg-white p-1 shadow-sm">
              {suggestions.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => addUserChip(u)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-queens-skySoft"
                >
                  <span className="font-semibold text-queens-ink">
                    {getDisplayName(u)}
                  </span>
                  <span className="text-queens-muted">@{u.username}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
              <Crown className="h-3 w-3" />
              {getDisplayName(currentUser)} ({tr('Admin gruppo', 'Group admin')})
            </span>
            {selectedUsers.map((u) => (
              <span
                key={u.id}
                className="inline-flex items-center gap-1 rounded-full border border-queens-sky bg-queens-skySoft px-2.5 py-1 text-xs font-semibold text-queens-skyDeep"
              >
                <Mail className="h-3 w-3" />
                <span>
                  {tr('Invito', 'Invite')}: {getDisplayName(u)} (@{u.username})
                </span>
                <button
                  type="button"
                  onClick={() => removeChip(u.id)}
                  className="rounded-full p-0.5 hover:bg-white/70"
                  aria-label={tr(
                    `Rimuovi invito per ${u.username}`,
                    `Remove invite for ${u.username}`
                  )}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-muted hover:bg-queens-canvas"
          >
            {tr('Annulla', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-xl bg-queens-skyDeep px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#234994] disabled:opacity-50"
          >
            {loading
              ? tr('Creazione...', 'Creating...')
              : selectedUsers.length > 0
              ? tr('Crea gruppo e invia inviti', 'Create group & send invites')
              : tr('Crea gruppo', 'Create group')}
          </button>
        </div>
      </form>
    </Modal>
  );
};

/* ============================================================================
 * 4. MODALE GESTIONE GRUPPO, RINOMINA, CO-ADMIN E PARTECIPANTI
 * ========================================================================== */
interface ManageGroupMembersModalProps {
  open: boolean;
  onClose: () => void;
  group: Group | null;
  pendingInvitations: GroupInvitation[];
  currentUser: User;
  onLookupUsername: (username: string) => Promise<User | null>;
  onSearchUsers: (query: string) => Promise<User[]>;
  onRenameGroup: (groupId: string, newName: string) => Promise<void>;
  onPromoteAdmin: (groupId: string, targetUserId: string) => Promise<void>;
  onInviteMembers: (groupId: string, usernames: string[]) => Promise<void>;
  onCancelInvitation: (groupId: string, invitationId: string) => Promise<void>;
  onRemoveMember: (groupId: string, targetUserId: string) => Promise<void>;
}

export const ManageGroupMembersModal: React.FC<ManageGroupMembersModalProps> = ({
  open,
  onClose,
  group,
  pendingInvitations,
  currentUser,
  onLookupUsername,
  onSearchUsers,
  onRenameGroup,
  onPromoteAdmin,
  onInviteMembers,
  onCancelInvitation,
  onRemoveMember,
}) => {
  const { tr } = usePreferences();
  const [groupNameInput, setGroupNameInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [suggestions, setSuggestions] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'promote'; user: User }
    | { type: 'remove'; user: User }
    | null
  >(null);

  useEffect(() => {
    if (group && open) {
      setGroupNameInput(group.name);
      setError(null);
      setConfirmAction(null);
    }
  }, [group?.id, group?.name, open]);

  if (!group) return null;

  const isGroupAdmin = isGroupAdminUser(group, currentUser.id);
  const pendingUserIds = new Set(pendingInvitations.map((i) => i.inviteeUserId));

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = groupNameInput.trim();
    if (!clean) {
      setError(
        tr(
          'Inserisci un nome valido per il gruppo.',
          'Please enter a valid group name.'
        )
      );
      return;
    }
    if (clean === group.name) return;
    setError(null);
    setBusyId('renaming');
    try {
      await onRenameGroup(group.id, clean);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Impossibile rinominare il gruppo.', 'Unable to rename group.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePromote = async (targetUserId: string) => {
    setError(null);
    setBusyId(`promote-${targetUserId}`);
    try {
      await onPromoteAdmin(group.id, targetUserId);
      setConfirmAction(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Impossibile nominare amministratore.', 'Unable to promote admin.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQueryChange = async (value: string) => {
    setUsernameInput(value);
    setError(null);
    if (value.trim().length >= 2) {
      try {
        const res = await onSearchUsers(value.trim());
        setSuggestions(
          res.filter(
            (u) => !group.memberIds.includes(u.id) && !pendingUserIds.has(u.id)
          )
        );
      } catch {
        setSuggestions([]);
      }
    } else {
      setSuggestions([]);
    }
  };

  const handleSendInvite = async (rawUsername: string) => {
    const clean = rawUsername.trim();
    if (!clean) return;
    setError(null);
    setBusyId('inviting');
    try {
      const found = await onLookupUsername(clean);
      if (!found) {
        setError(
          tr(
            `Nessun utente trovato con username "${clean}".`,
            `No user found with username "${clean}".`
          )
        );
        return;
      }
      if (group.memberIds.includes(found.id)) {
        setError(
          tr(
            `${getDisplayName(found)} fa già parte di questo gruppo.`,
            `${getDisplayName(found)} is already a member of this group.`
          )
        );
        return;
      }
      if (pendingUserIds.has(found.id)) {
        setError(
          tr(
            `${getDisplayName(found)} ha già un invito in attesa per questo gruppo.`,
            `${getDisplayName(found)} already has a pending invite for this group.`
          )
        );
        return;
      }
      await onInviteMembers(group.id, [found.username]);
      setUsernameInput('');
      setSuggestions([]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Impossibile inviare l'invito.", 'Unable to send invite.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelInvite = async (invitationId: string) => {
    setError(null);
    setBusyId(invitationId);
    try {
      await onCancelInvitation(group.id, invitationId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr("Impossibile annullare l'invito.", 'Unable to cancel invite.')
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (targetUserId: string) => {
    setError(null);
    setBusyId(targetUserId);
    try {
      await onRemoveMember(group.id, targetUserId);
      setConfirmAction(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Impossibile rimuovere il partecipante.', 'Unable to remove member.')
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isGroupAdmin
          ? `${tr('Gestisci', 'Manage')} · ${group.name}`
          : `${tr('Partecipanti', 'Members')} · ${group.name}`
      }
      subtitle={
        isGroupAdmin
          ? tr(
              'Rinomina il gruppo, invia inviti, nomina altri amministratori o rimuovi partecipanti.',
              'Rename the group, send invites, promote co-admins, or remove members.'
            )
          : tr(
              'Elenco dei giocatori iscritti a questo gruppo.',
              'List of players in this group.'
            )
      }
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Rinomina gruppo (solo Amministratori del gruppo) */}
        {isGroupAdmin && (
          <form
            onSubmit={(e) => void handleRenameSubmit(e)}
            className="rounded-xl border border-queens-border bg-queens-canvas/75 p-3"
          >
            <label
              htmlFor="manage-group-rename"
              className="mb-1.5 block text-xs font-bold text-queens-ink"
            >
              {tr('Nome del gruppo', 'Group name')}
            </label>
            <div className="flex gap-2">
              <input
                id="manage-group-rename"
                type="text"
                maxLength={60}
                value={groupNameInput}
                onChange={(e) => setGroupNameInput(e.target.value)}
                placeholder={tr('Nuovo nome del gruppo...', 'New group name...')}
                className="flex-1 rounded-xl border border-queens-border bg-white px-3 py-2 text-xs font-semibold text-queens-ink outline-none focus:border-queens-skyDeep"
              />
              <button
                type="submit"
                disabled={
                  busyId === 'renaming' ||
                  !groupNameInput.trim() ||
                  groupNameInput.trim() === group.name
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-queens-sage bg-queens-sageSoft px-3.5 py-2 text-xs font-bold text-queens-sageDeep transition hover:bg-queens-sage/50 disabled:opacity-45"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{tr('Rinomina', 'Rename')}</span>
              </button>
            </div>
          </form>
        )}

        {/* Invio inviti (solo Amministratore del gruppo) */}
        {isGroupAdmin && (
          <div className="rounded-xl border border-queens-sky/60 bg-queens-skySoft/45 p-3">
            <label
              htmlFor="manage-group-add-user"
              className="mb-1.5 block text-xs font-bold text-queens-ink"
            >
              {tr(
                'Invia richiesta di invito tramite username',
                'Send invitation request by username'
              )}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-queens-muted" />
                <input
                  id="manage-group-add-user"
                  type="text"
                  value={usernameInput}
                  onChange={(e) => void handleQueryChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSendInvite(usernameInput);
                    }
                  }}
                  placeholder={tr(
                    'Cerca o digita username...',
                    'Search or type username...'
                  )}
                  className="w-full rounded-xl border border-queens-border bg-white pl-9 pr-3 py-2 text-xs text-queens-ink outline-none focus:border-queens-skyDeep"
                />
              </div>
              <button
                type="button"
                disabled={busyId === 'inviting' || !usernameInput.trim()}
                onClick={() => void handleSendInvite(usernameInput)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-queens-skyDeep px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#234994] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{tr('Invia invito', 'Send invite')}</span>
              </button>
            </div>

            {suggestions.length > 0 && (
              <div className="mt-2 rounded-xl border border-queens-border bg-white p-1 shadow-sm">
                {suggestions.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => void handleSendInvite(u.username)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-queens-skySoft"
                  >
                    <span className="font-semibold text-queens-ink">
                      {getDisplayName(u)}
                    </span>
                    <span className="text-queens-skyDeep font-semibold">
                      {tr('Invia invito', 'Send invite')} (@{u.username})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inviti pendenti inviati */}
        {isGroupAdmin && pendingInvitations.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-queens-muted">
              {tr(
                `Inviti in attesa di risposta (${pendingInvitations.length})`,
                `Pending invitations (${pendingInvitations.length})`
              )}
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto ls-scroll pr-1">
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3 w-3 shrink-0 text-amber-700" />
                      <span className="truncate text-xs font-bold text-queens-ink">
                        {inv.inviteeFullName}
                      </span>
                      <span className="text-[11px] text-queens-muted">
                        @{inv.inviteeUsername}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={() => void handleCancelInvite(inv.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-queens-border bg-white px-2 py-1 text-[11px] font-semibold text-queens-muted hover:border-queens-coral/50 hover:text-queens-coralDeep disabled:opacity-50"
                  >
                    <X className="h-3 w-3" />
                    <span>{tr('Annulla', 'Cancel')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Elenco membri effettivi */}
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-queens-muted">
            {tr(
              `Membri attuali (${group.members.length})`,
              `Current members (${group.members.length})`
            )}
          </p>
          <div className="max-h-60 space-y-2 overflow-y-auto ls-scroll pr-1">
            {group.members.map((member) => {
              const memberIsAdmin = isGroupAdminUser(group, member.id);
              const memberIsFounder = member.id === group.createdBy;
              const isMe = member.id === currentUser.id;
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-queens-border bg-queens-canvas/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-queens-ink">
                        {getDisplayName(member)}
                      </span>
                      {isMe && (
                        <span className="rounded-full bg-queens-skySoft px-2 py-0.5 text-[10px] font-bold text-queens-skyDeep">
                          {tr('Tu', 'You')}
                        </span>
                      )}
                      {memberIsAdmin && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <Crown className="h-2.5 w-2.5" />
                          {tr('Admin gruppo', 'Group admin')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-queens-muted">@{member.username}</p>
                  </div>

                  {isGroupAdmin && !isMe && (
                    <div className="flex items-center gap-1.5">
                      {!memberIsAdmin && (
                        <button
                          type="button"
                          disabled={busyId === `promote-${member.id}`}
                          onClick={() =>
                            setConfirmAction({ type: 'promote', user: member })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                          title={tr(
                            `Nomina ${getDisplayName(member)} amministratore del gruppo`,
                            `Promote ${getDisplayName(member)} to group admin`
                          )}
                        >
                          <Crown className="h-3 w-3" />
                          <span>{tr('Nomina Admin', 'Make Admin')}</span>
                        </button>
                      )}
                      {!memberIsFounder && (
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() =>
                            setConfirmAction({ type: 'remove', user: member })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-2.5 py-1 text-xs font-semibold text-queens-coralDeep transition hover:bg-queens-coral/25 disabled:opacity-50"
                          title={tr(
                            `Rimuovi ${getDisplayName(member)} dal gruppo`,
                            `Remove ${getDisplayName(member)} from group`
                          )}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{tr('Rimuovi', 'Remove')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink hover:bg-queens-canvas"
          >
            {tr('Chiudi', 'Close')}
          </button>
        </div>
      </div>

      {/* Conferma per azioni critiche sul gruppo (Nomina Admin / Rimuovi partecipante) */}
      <ConfirmModal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={
          confirmAction?.type === 'promote'
            ? tr('Conferma nomina Admin', 'Confirm Admin Promotion')
            : tr('Conferma rimozione partecipante', 'Confirm Member Removal')
        }
        tone={confirmAction?.type === 'promote' ? 'warning' : 'danger'}
        loading={
          confirmAction?.type === 'promote'
            ? busyId === `promote-${confirmAction.user.id}`
            : busyId === confirmAction?.user.id
        }
        confirmLabel={
          confirmAction?.type === 'promote'
            ? tr('Conferma nomina', 'Confirm promotion')
            : tr('Conferma rimozione', 'Confirm removal')
        }
        onConfirm={async () => {
          if (!confirmAction) return;
          if (confirmAction.type === 'promote') {
            await handlePromote(confirmAction.user.id);
          } else {
            await handleRemove(confirmAction.user.id);
          }
        }}
        message={
          confirmAction?.type === 'promote' ? (
            <p>
              {tr('Sei sicuro di voler nominare ', 'Are you sure you want to promote ')}
              <strong>{getDisplayName(confirmAction.user)}</strong>
              {tr(
                ' amministratore del gruppo? Potrà gestire punteggi, inviti e membri.',
                ' to group admin? They will be able to manage scores, invites, and members.'
              )}
            </p>
          ) : confirmAction?.type === 'remove' ? (
            <p>
              {tr('Sei sicuro di voler rimuovere ', 'Are you sure you want to remove ')}
              <strong>{getDisplayName(confirmAction.user)}</strong>
              {tr(
                ' dal gruppo? I suoi punteggi in questo gruppo verranno rimossi.',
                ' from the group? Their scores in this group will be removed.'
              )}
            </p>
          ) : null
        }
      />
    </Modal>
  );
};

/* ============================================================================
 * 5. CASELLA POSTA INVITI (RICHIESTE PENDENTI PER L'UTENTE LOGGATO)
 * ========================================================================== */
interface InvitationsInboxModalProps {
  open: boolean;
  onClose: () => void;
  invitations: GroupInvitation[];
  onRespondInvitation: (
    invitationId: string,
    decision: 'accept' | 'decline'
  ) => Promise<void>;
}

function formatInviteDate(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export const InvitationsInboxModal: React.FC<InvitationsInboxModalProps> = ({
  open,
  onClose,
  invitations,
  onRespondInvitation,
}) => {
  const { lang, tr } = usePreferences();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const locale = lang === 'en' ? 'en-US' : 'it-IT';

  const handleAction = async (
    invitationId: string,
    decision: 'accept' | 'decline'
  ) => {
    setError(null);
    setBusyId(invitationId);
    try {
      await onRespondInvitation(invitationId, decision);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr(
              "Impossibile elaborare la risposta all'invito.",
              'Unable to process invitation response.'
            )
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Casella Inviti ai Gruppi', 'Group Invitations Inbox')}
      subtitle={tr(
        'Accetta o rifiuta le richieste di partecipazione ai gruppi che hai ricevuto.',
        'Accept or decline the group invitations you have received.'
      )}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/40 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {invitations.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-queens-border bg-queens-canvas/70 px-6 py-10 text-center">
            <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white border border-queens-border text-queens-muted">
              <Inbox className="h-5 w-5" />
            </div>
            <p className="text-sm font-bold text-queens-ink">
              {tr('Nessun invito pendente', 'No pending invitations')}
            </p>
            <p className="mt-1 text-xs text-queens-muted max-w-xs">
              {tr(
                'Quando un amico ti inviterà nel suo gruppo, troverai qui la richiesta pronta da accettare o rifiutare.',
                'When a friend invites you to their group, it will show up here ready to accept or decline.'
              )}
            </p>
          </div>
        ) : (
          <div className="max-h-80 space-y-2.5 overflow-y-auto ls-scroll pr-1">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-queens-sky/70 bg-queens-skySoft/55 p-3.5 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-queens-ink">
                    {inv.groupName}
                  </p>
                  <p className="mt-0.5 text-xs text-queens-muted">
                    {tr('Invitato da', 'Invited by')}{' '}
                    <strong className="text-queens-ink">
                      {inv.invitedByFullName}
                    </strong>{' '}
                    (@{inv.invitedByUsername})
                  </p>
                  <p className="mt-0.5 text-[11px] text-queens-muted">
                    {formatInviteDate(inv.createdAt, locale)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={() => void handleAction(inv.id, 'accept')}
                    className="inline-flex items-center gap-1 rounded-xl bg-queens-sageDeep px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{tr('Accetta', 'Accept')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inv.id}
                    onClick={() => void handleAction(inv.id, 'decline')}
                    className="inline-flex items-center gap-1 rounded-xl border border-queens-coral/50 bg-white px-3 py-1.5 text-xs font-bold text-queens-coralDeep transition hover:bg-queens-coralSoft disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{tr('Rifiuta', 'Decline')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink hover:bg-queens-canvas"
          >
            {tr('Chiudi', 'Close')}
          </button>
        </div>
      </div>
    </Modal>
  );
};

/* ============================================================================
 * 6. MODALE ADMIN: IMPOSTA DATA FINE STAGIONE CORRENTE
 * ========================================================================== */
interface SeasonDeadlineModalProps {
  open: boolean;
  onClose: () => void;
  seasonNumber: number;
  currentDeadline?: string;
  onSaveDeadline: (scheduledEndDate: string | null) => Promise<void>;
}

export const SeasonDeadlineModal: React.FC<SeasonDeadlineModalProps> = ({
  open,
  onClose,
  seasonNumber,
  currentDeadline,
  onSaveDeadline,
}) => {
  const { tr } = usePreferences();
  const [dateValue, setDateValue] = useState(currentDeadline ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setDateValue(currentDeadline ?? '');
      setError(null);
    }
  }, [open, currentDeadline]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const clean = dateValue.trim();
    if (!clean) {
      setError(
        tr(
          'Seleziona una data di scadenza oppure clicca "Rimuovi data".',
          'Select a deadline date or click "Remove date".'
        )
      );
      return;
    }
    setSubmitting(true);
    try {
      await onSaveDeadline(clean);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Impossibile salvare la data.', 'Unable to save date.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClear = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await onSaveDeadline(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Impossibile rimuovere la data.', 'Unable to remove date.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr(
        `Data fine Stagione ${seasonNumber}`,
        `Season ${seasonNumber} End Date`
      )}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-xs leading-relaxed text-queens-muted">
          {tr(
            `Imposta la data prevista di chiusura della Stagione ${seasonNumber}. Il badge "Termine Stagione ${seasonNumber}: gg/mm/aaaa" sarà mostrato a tutti gli utenti.`,
            `Set the scheduled end date for Season ${seasonNumber}. The badge "Season ${seasonNumber} Ends: mm/dd/yyyy" will be visible to all users.`
          )}
        </p>

        <div>
          <label
            htmlFor="season-deadline-input"
            className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-queens-ink"
          >
            <Calendar className="h-3.5 w-3.5 text-queens-coralDeep" />
            <span>{tr('Data di scadenza', 'Deadline date')}</span>
          </label>
          <input
            id="season-deadline-input"
            type="date"
            value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            className="w-full rounded-xl border border-queens-border bg-queens-canvas px-3 py-2 text-sm font-semibold text-queens-ink outline-none focus:border-queens-sky"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-queens-coral/50 bg-queens-coralSoft px-3 py-2 text-xs text-queens-coralDeep">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {currentDeadline ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleClear()}
              className="rounded-xl border border-queens-coral/60 bg-queens-coralSoft px-3 py-2 text-xs font-bold text-queens-coralDeep transition hover:opacity-90 disabled:opacity-50"
            >
              {tr('Rimuovi data', 'Remove date')}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-xl border border-queens-border bg-white px-4 py-2 text-xs font-semibold text-queens-ink hover:bg-queens-canvas disabled:opacity-50"
            >
              {tr('Annulla', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-queens-coralDeep px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
            >
              {submitting
                ? tr('Salvataggio...', 'Saving...')
                : tr('Salva data', 'Save date')}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
