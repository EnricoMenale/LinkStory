import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  ADMIN_ONLY_MESSAGE,
  DEFAULT_GAMES_SEED,
  getDisplayName,
} from '../src/lib/constants';
import {
  computeLeaderboard,
  DAILY_SWEEP_BONUS_POINTS,
  formatDurationSeconds,
  getPointsForPlace,
  resolveDailyPlacementsWithTies,
  resolveDailyTimesWithTies,
} from '../src/lib/scoring';
import {
  sanitizePlainText,
  validatePassword,
  validatePointsPerWin,
  validateProfileInput,
  validateRegistrationInput,
} from '../src/lib/validation';
import type {
  AuthSession,
  BonusScoreEntry,
  ChatMessage,
  CreateGameInput,
  CreateGroupInput,
  DailyPlacementInput,
  DailyTimeEntryInput,
  Game,
  GameTimeEntry,
  Group,
  GroupInvitation,
  GroupInvitationStatus,
  GroupSnapshot,
  LoginInput,
  PasswordResetRequest,
  PlayerMedal,
  PodiumPlace,
  RegisterInput,
  ScoreComment,
  ScoreEditGrant,
  ScoreEntry,
  ScoreReaction,
  Season,
  UpdateProfileInput,
  User,
} from '../src/types/models';

export const TEMP_SCORE_GRANT_DURATION_MS = 15 * 60 * 1000; // 15 minuti
export const CHAT_EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minuti

interface StoredUser extends User {
  passwordHash: string;
}

interface StoredSession {
  token: string;
  userId: string;
  createdAt: string;
}

interface StoredGroup {
  id: string;
  name: string;
  createdBy: string;
  adminIds: string[];
  createdAt: string;
  memberIds: string[];
}

interface StoredGroupInvitation {
  id: string;
  groupId: string;
  invitedByUserId: string;
  inviteeUserId: string;
  status: GroupInvitationStatus;
  createdAt: string;
}

interface StoredDailyFirstPlace {
  groupId: string;
  seasonNumber: number;
  dayKey: string;
  gameId: string;
  userId: string;
}

interface StoredDailySweepBonus {
  groupId: string;
  seasonNumber: number;
  dayKey: string;
  userId: string;
  points: number;
  createdAt: string;
}

interface StoredDailyScoreSnapshot {
  groupId: string;
  seasonNumber: number;
  gameId: string;
  userId: string;
  puzzleDay: string;
  points: number;
}

interface StoredPasswordResetRequest {
  id: string;
  userId: string;
  newPasswordHash: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface DatabaseSchema {
  version: number;
  seasons: Season[];
  users: StoredUser[];
  sessions: StoredSession[];
  passwordResetRequests?: StoredPasswordResetRequest[];
  games: Game[];
  groups: StoredGroup[];
  invitations: StoredGroupInvitation[];
  scores: ScoreEntry[];
  dailyFirstPlaces: StoredDailyFirstPlace[];
  dailySweepBonuses: StoredDailySweepBonus[];
  dailyScoreSnapshots: StoredDailyScoreSnapshot[];
  timeEntries?: GameTimeEntry[];
  reactions: ScoreReaction[];
  comments: ScoreComment[];
  messages: ChatMessage[];
  scoreGrants: ScoreEditGrant[];
}

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export class LocalJsonStore {
  private filePath: string;
  private db: DatabaseSchema;

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.resolve(process.cwd(), 'data', 'linkstory-db.json');
    this.db = this.loadOrInitialize();
  }

  private createInitialSeed(): DatabaseSchema {
    const now = new Date().toISOString();
    const adminPasswordHash = bcrypt.hashSync('689951', 10);

    const adminUser: StoredUser = {
      id: 'user-admin',
      firstName: 'Admin',
      lastName: '',
      username: 'Admin',
      role: 'admin',
      passwordHash: adminPasswordHash,
      createdAt: now,
    };

    const seededGames: Game[] = DEFAULT_GAMES_SEED.map((g) => ({
      ...g,
      createdAt: now,
    }));

    return {
      version: 4,
      seasons: [
        {
          number: 1,
          status: 'active',
          startedAt: now,
        },
      ],
      users: [adminUser],
      sessions: [],
      passwordResetRequests: [],
      games: seededGames,
      groups: [],
      invitations: [],
      scores: [],
      dailyFirstPlaces: [],
      dailySweepBonuses: [],
      dailyScoreSnapshots: [],
      reactions: [],
      comments: [],
      messages: [],
      scoreGrants: [],
    };
  }

  private loadOrInitialize(): DatabaseSchema {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (!parsed.users?.some((u) => u.role === 'admin')) {
          const seed = this.createInitialSeed();
          parsed.users = [seed.users[0], ...(parsed.users ?? [])];
        }
        if (!parsed.games || parsed.games.length === 0) {
          parsed.games = this.createInitialSeed().games;
        }
        if (!Array.isArray(parsed.seasons) || parsed.seasons.length === 0) {
          parsed.seasons = [
            {
              number: 1,
              status: 'active',
              startedAt: new Date().toISOString(),
            },
          ];
        }
        parsed.sessions = parsed.sessions ?? [];
        parsed.passwordResetRequests = parsed.passwordResetRequests ?? [];
        parsed.groups = (parsed.groups ?? [])
          .filter((g) => Array.isArray(g.memberIds) && g.memberIds.length > 0)
          .map((g) => {
            const validCreatedBy = g.memberIds.includes(g.createdBy)
              ? g.createdBy
              : g.memberIds[0];
            const rawAdmins = Array.isArray(g.adminIds) ? g.adminIds : [validCreatedBy];
            const validAdmins = rawAdmins.filter((id) => g.memberIds.includes(id));
            return {
              ...g,
              createdBy: validCreatedBy,
              adminIds: validAdmins.length > 0 ? validAdmins : [validCreatedBy],
            };
          });
        parsed.invitations = parsed.invitations ?? [];
        parsed.scores = (parsed.scores ?? []).map((s) => ({
          ...s,
          seasonNumber: s.seasonNumber ?? 1,
        }));
        parsed.dailyFirstPlaces = parsed.dailyFirstPlaces ?? [];
        parsed.dailySweepBonuses = parsed.dailySweepBonuses ?? [];
        parsed.dailyScoreSnapshots = parsed.dailyScoreSnapshots ?? [];
        parsed.timeEntries = parsed.timeEntries ?? [];
        if (parsed.dailyScoreSnapshots.length === 0 && parsed.scores.length > 0) {
          for (const s of parsed.scores) {
            if (s.points > 0) {
              parsed.dailyScoreSnapshots.push({
                groupId: s.groupId,
                seasonNumber: s.seasonNumber ?? 1,
                gameId: s.gameId,
                userId: s.userId,
                puzzleDay: this.getDayKey(s.updatedAt),
                points: s.points,
              });
            }
          }
        }
        parsed.reactions = (parsed.reactions ?? []).map((r) => ({
          ...r,
          seasonNumber: r.seasonNumber ?? 1,
        }));
        parsed.comments = (parsed.comments ?? []).map((c) => ({
          ...c,
          seasonNumber: c.seasonNumber ?? 1,
        }));
        parsed.messages = parsed.messages ?? [];
        parsed.scoreGrants = parsed.scoreGrants ?? [];
        return parsed;
      } catch {
        // File corrotto: ricrea seed pulito
      }
    }

    const initial = this.createInitialSeed();
    this.persist(initial);
    return initial;
  }

  private persist(data: DatabaseSchema = this.db): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  private toPublicUser(u: StoredUser): User {
    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      username: u.username,
      role: u.role,
      createdAt: u.createdAt,
    };
  }

  private hydrateGroup(g: StoredGroup): Group {
    const members = g.memberIds
      .map((id) => this.db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => this.toPublicUser(u));

    return {
      id: g.id,
      name: g.name,
      createdBy: g.createdBy,
      adminIds: [...g.adminIds],
      createdAt: g.createdAt,
      memberIds: [...g.memberIds],
      members,
    };
  }

  private hydrateInvitation(inv: StoredGroupInvitation): GroupInvitation | null {
    const group = this.db.groups.find((g) => g.id === inv.groupId);
    const inviter = this.db.users.find((u) => u.id === inv.invitedByUserId);
    const invitee = this.db.users.find((u) => u.id === inv.inviteeUserId);
    if (!group || !inviter || !invitee) return null;

    return {
      id: inv.id,
      groupId: group.id,
      groupName: group.name,
      invitedByUserId: inviter.id,
      invitedByFullName: getDisplayName(inviter),
      invitedByUsername: inviter.username,
      inviteeUserId: invitee.id,
      inviteeFullName: getDisplayName(invitee),
      inviteeUsername: invitee.username,
      status: inv.status,
      createdAt: inv.createdAt,
    };
  }

  public authenticateToken(token: string | undefined): User {
    if (!token) {
      throw new AppError('Sessione non valida o scaduta. Effettua il login.', 401);
    }
    const session = this.db.sessions.find((s) => s.token === token);
    if (!session) {
      throw new AppError('Sessione non valida o scaduta. Effettua il login.', 401);
    }
    const user = this.db.users.find((u) => u.id === session.userId);
    if (!user) {
      throw new AppError('Utente non trovato.', 401);
    }
    return this.toPublicUser(user);
  }

  private requireSystemAdmin(user: User): void {
    if (user.role !== 'admin') {
      throw new AppError(ADMIN_ONLY_MESSAGE, 403);
    }
  }

  private requireGroupMember(user: User, groupId: string): StoredGroup {
    const group = this.db.groups.find((g) => g.id === groupId);
    if (!group) {
      throw new AppError('Gruppo non trovato.', 404);
    }
    if (user.role === 'admin' || !group.memberIds.includes(user.id)) {
      throw new AppError('Non hai accesso a questo gruppo.', 403);
    }
    return group;
  }

  private isGroupAdmin(group: StoredGroup, userId: string): boolean {
    return group.adminIds.includes(userId);
  }

  private requireGroupAdmin(user: User, groupId: string): StoredGroup {
    const group = this.requireGroupMember(user, groupId);
    if (!this.isGroupAdmin(group, user.id)) {
      throw new AppError(
        "Azione non consentita: solo un amministratore del gruppo può eseguire questa operazione.",
        403
      );
    }
    return group;
  }

  private getActiveGrantsForGroup(groupId: string, nowMs = Date.now()): ScoreEditGrant[] {
    return this.db.scoreGrants.filter(
      (g) => g.groupId === groupId && Date.parse(g.expiresAt) > nowMs
    );
  }

  private requireGroupScoreEditor(user: User, groupId: string, nowMs = Date.now()): StoredGroup {
    const group = this.requireGroupMember(user, groupId);
    if (this.isGroupAdmin(group, user.id)) {
      return group;
    }
    const hasValidGrant = this.getActiveGrantsForGroup(groupId, nowMs).some(
      (g) => g.userId === user.id
    );
    if (!hasValidGrant) {
      throw new AppError(
        "Azione non consentita: solo l'amministratore del gruppo o un membro temporaneamente autorizzato può aggiornare i punteggi.",
        403
      );
    }
    return group;
  }

  // ==================== AUTH ====================

  public register(input: RegisterInput): AuthSession {
    const check = validateRegistrationInput(input);
    if (!check.valid) {
      throw new AppError(check.error ?? 'Dati di registrazione non validi.', 400);
    }

    const cleanUsername = input.username.trim();
    const exists = this.db.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (exists) {
      throw new AppError(
        `Lo username "${cleanUsername}" è già occupato. Scegline un altro.`,
        409
      );
    }

    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      username: cleanUsername,
      role: 'user',
      passwordHash: bcrypt.hashSync(input.password, 10),
      createdAt: now,
    };

    const token = crypto.randomBytes(32).toString('hex');
    this.db.users.push(newUser);
    this.db.sessions.push({ token, userId: newUser.id, createdAt: now });
    this.persist();

    return {
      token,
      user: this.toPublicUser(newUser),
    };
  }

  public login(input: LoginInput): AuthSession {
    const username = input.username.trim();
    if (!username || !input.password) {
      throw new AppError('Inserisci username e password.', 400);
    }

    const stored = this.db.users.find(
      (u) => u.username.toLowerCase() === username.toLowerCase()
    );
    if (!stored || !bcrypt.compareSync(input.password, stored.passwordHash)) {
      throw new AppError('Username o password non corretti.', 401);
    }

    const token = crypto.randomBytes(32).toString('hex');
    this.db.sessions.push({
      token,
      userId: stored.id,
      createdAt: new Date().toISOString(),
    });
    this.persist();

    return {
      token,
      user: this.toPublicUser(stored),
    };
  }

  public logout(token: string | undefined): void {
    if (!token) return;
    this.db.sessions = this.db.sessions.filter((s) => s.token !== token);
    this.persist();
  }

  // ==================== SYSTEM ADMIN USER CREATION ====================

  public adminCreateUser(actor: User, input: RegisterInput): User {
    this.requireSystemAdmin(actor);
    const check = validateRegistrationInput(input);
    if (!check.valid) {
      throw new AppError(check.error ?? 'Dati utente non validi.', 400);
    }

    const cleanUsername = input.username.trim();
    const exists = this.db.users.some(
      (u) => u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (exists) {
      throw new AppError(
        `Lo username "${cleanUsername}" è già occupato. Scegline un altro.`,
        409
      );
    }

    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      username: cleanUsername,
      role: 'user',
      passwordHash: bcrypt.hashSync(input.password, 10),
      createdAt: new Date().toISOString(),
    };

    this.db.users.push(newUser);
    this.persist();
    return this.toPublicUser(newUser);
  }

  public updateProfile(actor: User, input: UpdateProfileInput): User {
    if (actor.role === 'admin') {
      throw new AppError(
        "L'account Admin di sistema non può modificare il proprio profilo.",
        403
      );
    }
    const check = validateProfileInput(input);
    if (!check.valid) {
      throw new AppError(check.error ?? 'Dati profilo non validi.', 400);
    }

    const stored = this.db.users.find((u) => u.id === actor.id);
    if (!stored) {
      throw new AppError('Utente non trovato.', 404);
    }

    const cleanFirst = input.firstName.trim();
    const cleanLast = input.lastName.trim();
    const cleanUsername = input.username.trim();

    if (cleanUsername.toLowerCase() === 'admin') {
      throw new AppError('Questo username è riservato al sistema.', 409);
    }

    const duplicate = this.db.users.some(
      (u) =>
        u.id !== stored.id &&
        u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (duplicate) {
      throw new AppError(
        `Lo username "${cleanUsername}" è già occupato. Scegline un altro.`,
        409
      );
    }

    const oldFullName = getDisplayName(stored);
    const oldUsername = stored.username;

    stored.firstName = cleanFirst;
    stored.lastName = cleanLast;
    stored.username = cleanUsername;
    const newFullName = getDisplayName(stored);

    // Aggiorna i riferimenti testuali cached in reazioni, commenti e log attività
    for (const r of this.db.reactions) {
      if (r.userId === stored.id) r.userFullName = newFullName;
    }
    for (const c of this.db.comments) {
      if (c.userId === stored.id) c.userFullName = newFullName;
    }
    const memberGroupIds = new Set(
      this.db.groups
        .filter((g) => g.memberIds.includes(stored.id))
        .map((g) => g.id)
    );
    for (const m of this.db.messages) {
      if (m.userId === stored.id) {
        m.username = cleanUsername;
        m.userFullName = newFullName;
      }
      if (m.kind === 'score_notice' && memberGroupIds.has(m.groupId)) {
        if (oldUsername !== cleanUsername && m.message.startsWith(`@${oldUsername} `)) {
          m.message = `@${cleanUsername} ${m.message.slice(oldUsername.length + 2)}`;
        }
        if (oldFullName !== newFullName) {
          m.message = m.message
            .replace(
              `ha modificato il punteggio di ${oldFullName} (`,
              `ha modificato il punteggio di ${newFullName} (`
            )
            .replace(
              `🌟 Bonus En Plein! ${oldFullName} è arrivato`,
              `🌟 Bonus En Plein! ${newFullName} è arrivato`
            );
        }
      }
    }

    this.persist();
    return this.toPublicUser(stored);
  }

  public changeOwnPassword(
    actor: User,
    currentPassword: string,
    newPassword: string
  ): void {
    const stored = this.db.users.find((u) => u.id === actor.id);
    if (!stored) {
      throw new AppError('Utente non trovato.', 404);
    }
    if (!currentPassword || !bcrypt.compareSync(currentPassword, stored.passwordHash)) {
      throw new AppError('La password attuale non è corretta.', 401);
    }
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.valid) {
      throw new AppError(pwCheck.error ?? 'Nuova password non valida.', 400);
    }
    stored.passwordHash = bcrypt.hashSync(newPassword, 10);
    this.persist();
  }

  public requestPasswordReset(username: string, newPassword: string): void {
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      throw new AppError('Inserisci il tuo username.', 400);
    }
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.valid) {
      throw new AppError(pwCheck.error ?? 'Nuova password non valida.', 400);
    }
    const stored = this.db.users.find(
      (u) =>
        u.role !== 'admin' &&
        u.username.toLowerCase() === cleanUsername.toLowerCase()
    );
    if (!stored) {
      throw new AppError('Nessun utente trovato con questo username.', 404);
    }

    this.db.passwordResetRequests = (
      this.db.passwordResetRequests ?? []
    ).filter((r) => !(r.userId === stored.id && r.status === 'pending'));

    this.db.passwordResetRequests.push({
      id: crypto.randomUUID(),
      userId: stored.id,
      newPasswordHash: bcrypt.hashSync(newPassword, 10),
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    this.persist();
  }

  public adminListUsers(actor: User): User[] {
    this.requireSystemAdmin(actor);
    return this.db.users
      .filter((u) => u.role !== 'admin')
      .map((u) => this.toPublicUser(u))
      .sort((a, b) =>
        getDisplayName(a).localeCompare(getDisplayName(b), 'it', {
          sensitivity: 'base',
        })
      );
  }

  public adminResetUserPassword(
    actor: User,
    targetUserId: string,
    newPassword: string
  ): void {
    this.requireSystemAdmin(actor);
    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.valid) {
      throw new AppError(pwCheck.error ?? 'Nuova password non valida.', 400);
    }
    const target = this.db.users.find(
      (u) => u.id === targetUserId && u.role !== 'admin'
    );
    if (!target) {
      throw new AppError('Utente non trovato.', 404);
    }
    target.passwordHash = bcrypt.hashSync(newPassword, 10);
    this.db.sessions = this.db.sessions.filter((s) => s.userId !== target.id);
    this.db.passwordResetRequests = (
      this.db.passwordResetRequests ?? []
    ).filter((r) => !(r.userId === target.id && r.status === 'pending'));
    this.persist();
  }

  public adminListPasswordResetRequests(actor: User): PasswordResetRequest[] {
    this.requireSystemAdmin(actor);
    const list: PasswordResetRequest[] = [];
    for (const r of this.db.passwordResetRequests ?? []) {
      if (r.status !== 'pending') continue;
      const u = this.db.users.find((usr) => usr.id === r.userId);
      if (!u || u.role === 'admin') continue;
      list.push({
        id: r.id,
        userId: u.id,
        username: u.username,
        userFullName: getDisplayName(u),
        status: r.status,
        createdAt: r.createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public adminResolvePasswordResetRequest(
    actor: User,
    requestId: string,
    decision: 'approve' | 'reject'
  ): void {
    this.requireSystemAdmin(actor);
    if (decision !== 'approve' && decision !== 'reject') {
      throw new AppError('Decisione non valida.', 400);
    }
    const req = (this.db.passwordResetRequests ?? []).find(
      (r) => r.id === requestId && r.status === 'pending'
    );
    if (!req) {
      throw new AppError('Richiesta non trovata o già gestita.', 404);
    }
    if (decision === 'approve') {
      const target = this.db.users.find(
        (u) => u.id === req.userId && u.role !== 'admin'
      );
      if (!target) {
        throw new AppError('Utente non trovato.', 404);
      }
      target.passwordHash = req.newPasswordHash;
      this.db.sessions = this.db.sessions.filter((s) => s.userId !== target.id);
      req.status = 'approved';
    } else {
      req.status = 'rejected';
    }
    this.persist();
  }

  public lookupUserByUsername(actor: User, username: string): User | null {
    void actor;
    const clean = username.trim().toLowerCase();
    if (!clean) return null;
    const found = this.db.users.find(
      (u) => u.role !== 'admin' && u.username.toLowerCase() === clean
    );
    return found ? this.toPublicUser(found) : null;
  }

  public searchUsersByUsername(actor: User, query: string): User[] {
    const clean = query.trim().toLowerCase();
    if (!clean) return [];
    return this.db.users
      .filter(
        (u) =>
          u.role !== 'admin' &&
          u.id !== actor.id &&
          (u.username.toLowerCase().includes(clean) ||
            `${u.firstName} ${u.lastName}`.toLowerCase().includes(clean))
      )
      .slice(0, 8)
      .map((u) => this.toPublicUser(u));
  }

  // ==================== SEASONS & GAMES ====================

  public listSeasons(): Season[] {
    return [...this.db.seasons].sort((a, b) => a.number - b.number);
  }

  public getCurrentSeason(): Season {
    const active = this.db.seasons.find((s) => s.status === 'active');
    if (active) return { ...active };
    const sorted = this.listSeasons();
    return sorted[sorted.length - 1];
  }

  public endCurrentSeason(actor: User): Season {
    this.requireSystemAdmin(actor);
    const now = new Date().toISOString();
    const active = this.db.seasons.find((s) => s.status === 'active');
    const currentNum = active
      ? active.number
      : this.db.seasons.reduce((m, s) => Math.max(m, s.number), 1);

    for (const s of this.db.seasons) {
      if (s.status === 'active') {
        s.status = 'completed';
        s.endedAt = now;
      }
    }

    const nextSeason: Season = {
      number: currentNum + 1,
      status: 'active',
      startedAt: now,
    };
    this.db.seasons.push(nextSeason);
    this.db.scoreGrants = [];
    this.persist();
    return { ...nextSeason };
  }

  public setSeasonDeadline(
    actor: User,
    scheduledEndDate: string | null
  ): Season {
    this.requireSystemAdmin(actor);
    const active = this.db.seasons.find((s) => s.status === 'active');
    if (!active) {
      throw new AppError('Nessuna stagione attiva trovata.', 404);
    }
    const clean = (scheduledEndDate ?? '').trim();
    if (!clean) {
      delete active.scheduledEndDate;
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        throw new AppError(
          'Formato data non valido. Usa YYYY-MM-DD.',
          400
        );
      }
      const parsed = new Date(`${clean}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError('Data di scadenza non valida.', 400);
      }
      active.scheduledEndDate = clean;
    }
    this.persist();
    return { ...active };
  }

  public listGames(): Game[] {
    return [...this.db.games].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  public createGame(actor: User, input: CreateGameInput): Game {
    this.requireSystemAdmin(actor);
    const name = input.name.trim();
    if (!name || name.length > 50) {
      throw new AppError('Inserisci un nome valido per il gioco (max 50 caratteri).', 400);
    }
    const weightCheck = validatePointsPerWin(input.pointsPerWin);
    if (!weightCheck.valid) {
      throw new AppError(weightCheck.error ?? 'Peso non valido.', 400);
    }
    const exists = this.db.games.some(
      (g) => g.name.toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      throw new AppError(`Il gioco "${name}" esiste già.`, 409);
    }

    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `game-${Date.now()}`;

    const maxSort = this.db.games.reduce((m, g) => Math.max(m, g.sortOrder), 0);
    const newGame: Game = {
      id: crypto.randomUUID(),
      slug,
      name,
      pointsPerWin: input.pointsPerWin,
      iconUrl: input.iconUrl.trim() || '/favicon.svg',
      accentColor: input.accentColor.trim() || '#9CBCF8',
      sortOrder: maxSort + 1,
      createdAt: new Date().toISOString(),
    };

    this.db.games.push(newGame);
    this.persist();
    return newGame;
  }

  // ==================== GROUPS & INVITATIONS (NO DIRECT ADDITION!) ====================

  public listGroups(actor: User): Group[] {
    if (actor.role === 'admin') {
      return [];
    }

    return this.db.groups
      .filter((g) => g.memberIds.includes(actor.id))
      .map((g) => this.hydrateGroup(g))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  private createPendingInvitesInternal(
    actor: User,
    group: StoredGroup,
    rawUsernames: string[]
  ): GroupInvitation[] {
    const cleaned = rawUsernames.map((u) => u.trim()).filter(Boolean);
    const missingUsernames: string[] = [];
    const invitees: StoredUser[] = [];

    for (const uname of cleaned) {
      const found = this.db.users.find(
        (u) => u.role !== 'admin' && u.username.toLowerCase() === uname.toLowerCase()
      );
      if (!found) {
        missingUsernames.push(uname);
      } else if (
        found.id !== actor.id &&
        !group.memberIds.includes(found.id) &&
        !invitees.some((i) => i.id === found.id)
      ) {
        invitees.push(found);
      }
    }

    if (missingUsernames.length > 0) {
      throw new AppError(
        `Username non trovati: ${missingUsernames.join(', ')}`,
        404
      );
    }

    const now = new Date().toISOString();
    const createdInvites: GroupInvitation[] = [];

    for (const target of invitees) {
      const existingPending = this.db.invitations.find(
        (inv) =>
          inv.groupId === group.id &&
          inv.inviteeUserId === target.id &&
          inv.status === 'pending'
      );
      if (existingPending) {
        const hydrated = this.hydrateInvitation(existingPending);
        if (hydrated) createdInvites.push(hydrated);
        continue;
      }

      const newInv: StoredGroupInvitation = {
        id: crypto.randomUUID(),
        groupId: group.id,
        invitedByUserId: actor.id,
        inviteeUserId: target.id,
        status: 'pending',
        createdAt: now,
      };
      this.db.invitations.push(newInv);
      const hydrated = this.hydrateInvitation(newInv);
      if (hydrated) createdInvites.push(hydrated);
    }

    return createdInvites;
  }

  /**
   * Creazione gruppo:
   * Il creatore entra subito come unico membro e Amministratore del gruppo;
   * gli altri username indicati NON vengono aggiunti direttamente ma ricevono
   * un invito pendente nella propria casella della posta!
   */
  public createGroup(actor: User, input: CreateGroupInput): Group {
    if (actor.role === 'admin') {
      throw new AppError(
        "L'account Admin di sistema gestisce esclusivamente giochi e utenti globali, non i gruppi privati.",
        403
      );
    }

    const name = input.name.trim();
    if (!name || name.length > 60) {
      throw new AppError('Inserisci un nome valido per il gruppo (max 60 caratteri).', 400);
    }

    // Valida prima eventuali username da invitare così la creazione è atomica
    const cleanedInvites = input.memberUsernames.map((u) => u.trim()).filter(Boolean);
    const missingUsernames = cleanedInvites.filter(
      (uname) =>
        !this.db.users.some(
          (u) => u.role !== 'admin' && u.username.toLowerCase() === uname.toLowerCase()
        )
    );
    if (missingUsernames.length > 0) {
      throw new AppError(
        `Username non trovati: ${missingUsernames.join(', ')}`,
        404
      );
    }

    const storedGroup: StoredGroup = {
      id: crypto.randomUUID(),
      name,
      createdBy: actor.id,
      adminIds: [actor.id],
      createdAt: new Date().toISOString(),
      memberIds: [actor.id],
    };

    this.db.groups.push(storedGroup);
    if (cleanedInvites.length > 0) {
      this.createPendingInvitesInternal(actor, storedGroup, cleanedInvites);
    }
    this.persist();
    return this.hydrateGroup(storedGroup);
  }

  public renameGroup(actor: User, groupId: string, newName: string): Group {
    const group = this.requireGroupAdmin(actor, groupId);
    const cleanName = newName.trim();
    if (!cleanName || cleanName.length > 60) {
      throw new AppError(
        'Inserisci un nome valido per il gruppo (max 60 caratteri).',
        400
      );
    }
    group.name = cleanName;
    this.persist();
    return this.hydrateGroup(group);
  }

  public promoteGroupAdmin(
    actor: User,
    groupId: string,
    targetUserId: string
  ): Group {
    const group = this.requireGroupAdmin(actor, groupId);
    if (!group.memberIds.includes(targetUserId)) {
      throw new AppError('Questo utente non fa parte del gruppo.', 404);
    }
    if (!group.adminIds.includes(targetUserId)) {
      group.adminIds.push(targetUserId);
    }
    // Rimuove eventuali permessi temporanei o richieste pendenti ora superflui
    this.db.scoreGrants = this.db.scoreGrants.filter(
      (g) => !(g.groupId === groupId && g.userId === targetUserId)
    );
    for (const msg of this.db.messages) {
      if (
        msg.groupId === groupId &&
        msg.userId === targetUserId &&
        msg.kind === 'score_request' &&
        msg.requestStatus === 'pending'
      ) {
        msg.requestStatus = 'approved';
      }
    }
    this.persist();
    return this.hydrateGroup(group);
  }

  /**
   * Invita nuovi utenti in un gruppo esistente (solo Amministratore del gruppo).
   * Invia richieste pendenti nella casella posta degli utenti invitati (nessuna aggiunta diretta!).
   */
  public inviteGroupMembers(
    actor: User,
    groupId: string,
    memberUsernames: string[]
  ): GroupInvitation[] {
    const group = this.requireGroupAdmin(actor, groupId);
    const cleaned = memberUsernames.map((u) => u.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      throw new AppError('Inserisci almeno uno username da invitare.', 400);
    }

    // Verifica se l'utente fa già parte del gruppo
    for (const uname of cleaned) {
      const found = this.db.users.find(
        (u) => u.role !== 'admin' && u.username.toLowerCase() === uname.toLowerCase()
      );
      if (found && group.memberIds.includes(found.id)) {
        throw new AppError(
          `${getDisplayName(found)} fa già parte di questo gruppo.`,
          409
        );
      }
    }

    const invites = this.createPendingInvitesInternal(actor, group, cleaned);
    this.persist();
    return invites;
  }

  public cancelGroupInvitation(
    actor: User,
    groupId: string,
    invitationId: string
  ): void {
    this.requireGroupAdmin(actor, groupId);
    const idx = this.db.invitations.findIndex(
      (i) => i.id === invitationId && i.groupId === groupId && i.status === 'pending'
    );
    if (idx === -1) {
      throw new AppError('Invito non trovato o già gestito.', 404);
    }
    this.db.invitations.splice(idx, 1);
    this.persist();
  }

  public listMyPendingInvitations(actor: User): GroupInvitation[] {
    if (actor.role === 'admin') {
      return [];
    }
    return this.db.invitations
      .filter((i) => i.inviteeUserId === actor.id && i.status === 'pending')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((i) => this.hydrateInvitation(i))
      .filter((i): i is GroupInvitation => Boolean(i));
  }

  public respondGroupInvitation(
    actor: User,
    invitationId: string,
    decision: 'accept' | 'decline'
  ): { group: Group | null } {
    if (actor.role === 'admin') {
      throw new AppError('Operazione non consentita.', 403);
    }

    const inv = this.db.invitations.find(
      (i) => i.id === invitationId && i.inviteeUserId === actor.id
    );
    if (!inv || inv.status !== 'pending') {
      throw new AppError('Invito non trovato o già gestito.', 404);
    }

    const group = this.db.groups.find((g) => g.id === inv.groupId);
    if (!group) {
      inv.status = 'declined';
      this.persist();
      throw new AppError('Il gruppo non esiste più.', 404);
    }

    if (decision === 'accept') {
      inv.status = 'accepted';
      if (!group.memberIds.includes(actor.id)) {
        group.memberIds.push(actor.id);
      }
      this.persist();
      return { group: this.hydrateGroup(group) };
    }

    if (decision === 'decline') {
      inv.status = 'declined';
      this.persist();
      return { group: null };
    }

    throw new AppError('Decisione non valida.', 400);
  }

  public removeGroupMember(
    actor: User,
    groupId: string,
    targetUserId: string
  ): Group {
    const group = this.requireGroupAdmin(actor, groupId);
    if (targetUserId === actor.id) {
      throw new AppError(
        'Non puoi rimuovere te stesso da qui: usa il pulsante "Abbandona gruppo".',
        400
      );
    }
    if (targetUserId === group.createdBy) {
      throw new AppError(
        'Non è possibile rimuovere il fondatore del gruppo.',
        403
      );
    }
    if (!group.memberIds.includes(targetUserId)) {
      throw new AppError('Questo utente non fa parte del gruppo.', 404);
    }

    group.memberIds = group.memberIds.filter((id) => id !== targetUserId);
    group.adminIds = group.adminIds.filter((id) => id !== targetUserId);
    this.db.scores = this.db.scores.filter(
      (s) => !(s.groupId === groupId && s.userId === targetUserId)
    );
    this.db.dailyFirstPlaces = this.db.dailyFirstPlaces.filter(
      (d) => !(d.groupId === groupId && d.userId === targetUserId)
    );
    this.db.dailySweepBonuses = this.db.dailySweepBonuses.filter(
      (b) => !(b.groupId === groupId && b.userId === targetUserId)
    );
    this.db.timeEntries = (this.db.timeEntries ?? []).filter(
      (t) => !(t.groupId === groupId && t.userId === targetUserId)
    );
    this.db.scoreGrants = this.db.scoreGrants.filter(
      (g) => !(g.groupId === groupId && g.userId === targetUserId)
    );
    for (const msg of this.db.messages) {
      if (
        msg.groupId === groupId &&
        msg.userId === targetUserId &&
        msg.kind === 'score_request' &&
        (msg.requestStatus === 'pending' || msg.requestStatus === 'approved')
      ) {
        msg.requestStatus = 'revoked';
      }
    }

    this.persist();
    return this.hydrateGroup(group);
  }

  public leaveGroup(actor: User, groupId: string): void {
    const group = this.requireGroupMember(actor, groupId);
    group.memberIds = group.memberIds.filter((id) => id !== actor.id);
    group.adminIds = group.adminIds.filter((id) => id !== actor.id);
    this.db.scoreGrants = this.db.scoreGrants.filter(
      (g) => !(g.groupId === groupId && g.userId === actor.id)
    );

    if (group.memberIds.length === 0) {
      this.db.groups = this.db.groups.filter((g) => g.id !== groupId);
      this.db.invitations = this.db.invitations.filter((i) => i.groupId !== groupId);
      this.db.scores = this.db.scores.filter((s) => s.groupId !== groupId);
      this.db.dailyFirstPlaces = this.db.dailyFirstPlaces.filter(
        (d) => d.groupId !== groupId
      );
      this.db.dailySweepBonuses = this.db.dailySweepBonuses.filter(
        (b) => b.groupId !== groupId
      );
      this.db.timeEntries = (this.db.timeEntries ?? []).filter(
        (t) => t.groupId !== groupId
      );
      this.db.reactions = this.db.reactions.filter((r) => r.groupId !== groupId);
      this.db.comments = this.db.comments.filter((c) => c.groupId !== groupId);
      this.db.messages = this.db.messages.filter((m) => m.groupId !== groupId);
      this.db.scoreGrants = this.db.scoreGrants.filter((g) => g.groupId !== groupId);
    } else {
      if (group.adminIds.length === 0) {
        group.adminIds = [group.memberIds[0]];
      }
      if (group.createdBy === actor.id) {
        group.createdBy = group.adminIds[0];
      }
    }

    this.persist();
  }

  private hydrateMessage(m: ChatMessage): ChatMessage {
    const author = this.db.users.find((u) => u.id === m.userId);
    return {
      ...m,
      username: author?.username ?? m.username ?? 'utente',
      userFullName: author ? getDisplayName(author) : m.userFullName,
    };
  }

  public getGroupSnapshot(
    actor: User,
    groupId: string,
    requestedSeasonNumber?: number
  ): GroupSnapshot {
    const group = this.requireGroupMember(actor, groupId);
    const hydrated = this.hydrateGroup(group);
    const nowMs = Date.now();
    const currentSeasonNumber = this.getCurrentSeason().number;
    const targetSeason =
      requestedSeasonNumber &&
      this.db.seasons.some((s) => s.number === requestedSeasonNumber)
        ? requestedSeasonNumber
        : currentSeasonNumber;

    const activeGrants =
      targetSeason === currentSeasonNumber
        ? this.getActiveGrantsForGroup(groupId, nowMs)
        : [];

    const pendingGroupInvitations = this.isGroupAdmin(group, actor.id)
      ? this.db.invitations
          .filter((i) => i.groupId === groupId && i.status === 'pending')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((i) => this.hydrateInvitation(i))
          .filter((i): i is GroupInvitation => Boolean(i))
      : [];

    const bonusMap = new Map<string, BonusScoreEntry>();
    for (const b of this.db.dailySweepBonuses) {
      if (b.groupId === groupId && b.seasonNumber === targetSeason) {
        const prev = bonusMap.get(b.userId);
        if (prev) {
          prev.sweepsCount += 1;
          prev.bonusPoints += b.points;
        } else {
          bonusMap.set(b.userId, {
            groupId,
            seasonNumber: targetSeason,
            userId: b.userId,
            sweepsCount: 1,
            bonusPoints: b.points,
          });
        }
      }
    }

    return {
      group: hydrated,
      seasonNumber: targetSeason,
      currentSeasonNumber,
      scores: this.db.scores
        .filter(
          (s) => s.groupId === groupId && (s.seasonNumber ?? 1) === targetSeason
        )
        .map((s) => ({ ...s })),
      bonusScores: Array.from(bonusMap.values()),
      reactions: this.db.reactions
        .filter(
          (r) => r.groupId === groupId && (r.seasonNumber ?? 1) === targetSeason
        )
        .map((r) => ({ ...r })),
      comments: this.db.comments
        .filter(
          (c) => c.groupId === groupId && (c.seasonNumber ?? 1) === targetSeason
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((c) => ({ ...c })),
      messages: this.db.messages
        .filter((m) => m.groupId === groupId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((m) => this.hydrateMessage(m)),
      scoreGrants: activeGrants.map((g) => ({ ...g })),
      pendingGroupInvitations,
      daysFirstByScope: this.computeDaysFirstByScope(group, targetSeason),
      playerMedals: this.computePlayerMedalsForGroup(group),
      dailySnapshots: this.db.dailyScoreSnapshots
        .filter(
          (s) => s.groupId === groupId && s.seasonNumber === targetSeason
        )
        .map((s) => ({
          gameId: s.gameId,
          userId: s.userId,
          puzzleDay: s.puzzleDay,
          points: s.points,
        })),
      dailyBonusDates: this.db.dailySweepBonuses
        .filter(
          (b) => b.groupId === groupId && b.seasonNumber === targetSeason
        )
        .map((b) => ({
          userId: b.userId,
          puzzleDay: b.dayKey,
          points: b.points,
        })),
      timeEntries: (this.db.timeEntries ?? [])
        .filter(
          (t) => t.groupId === groupId && t.seasonNumber === targetSeason
        )
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((t) => ({ ...t })),
    };
  }

  private computePlayerMedalsForGroup(
    group: StoredGroup
  ): Record<string, PlayerMedal[]> {
    const playableUserIds = group.memberIds.filter((id) => {
      const u = this.db.users.find((usr) => usr.id === id);
      return Boolean(u && u.role !== 'admin');
    });

    const result: Record<string, PlayerMedal[]> = {};
    for (const uid of playableUserIds) {
      result[uid] = [];
    }
    if (playableUserIds.length === 0) return result;

    const completedSeasons = this.db.seasons
      .filter((s) => s.status === 'completed')
      .sort((a, b) => a.number - b.number);
    if (completedSeasons.length === 0) return result;

    const sortedGames = this.listGames();
    const validGameIds = new Set(sortedGames.map((g) => g.id));

    for (const season of completedSeasons) {
      const sNum = season.number;
      const seasonScores = this.db.scores.filter(
        (s) =>
          s.groupId === group.id &&
          (s.seasonNumber ?? 1) === sNum &&
          validGameIds.has(s.gameId)
      );
      const seasonBonuses = this.db.dailySweepBonuses.filter(
        (b) => b.groupId === group.id && b.seasonNumber === sNum
      );
      const seasonSnapshots = this.db.dailyScoreSnapshots
        .filter((s) => s.groupId === group.id && s.seasonNumber === sNum)
        .map((s) => ({
          gameId: s.gameId,
          userId: s.userId,
          puzzleDay: s.puzzleDay,
          points: s.points,
        }));
      const seasonBonusDates = seasonBonuses.map((b) => ({
        userId: b.userId,
        puzzleDay: b.dayKey,
        points: b.points,
      }));
      const bonusByUserMap = new Map<string, BonusScoreEntry>();
      for (const b of seasonBonuses) {
        const prev = bonusByUserMap.get(b.userId);
        if (prev) {
          prev.sweepsCount += 1;
          prev.bonusPoints += b.points;
        } else {
          bonusByUserMap.set(b.userId, {
            groupId: group.id,
            seasonNumber: sNum,
            userId: b.userId,
            sweepsCount: 1,
            bonusPoints: b.points,
          });
        }
      }
      const playableUsers = playableUserIds
        .map((id) => this.db.users.find((u) => u.id === id))
        .filter((u): u is StoredUser => Boolean(u))
        .map((u) => this.toPublicUser(u));

      // 1) Podio Classifica Generale (1°, 2°, 3° con spareggio automatico tramite scontri diretti)
      const overallBoard = computeLeaderboard({
        members: playableUsers,
        games: sortedGames,
        scores: seasonScores,
        bonusScores: Array.from(bonusByUserMap.values()),
        dailySnapshots: seasonSnapshots,
        dailyBonusDates: seasonBonusDates,
        activeView: 'overall',
      });

      for (const row of overallBoard) {
        if (
          row.points > 0 &&
          (row.rank === 1 || row.rank === 2 || row.rank === 3)
        ) {
          result[row.user.id].push({
            kind: 'overall',
            place: row.rank,
            seasonNumber: sNum,
            points: row.points,
          });
        }
      }

      // 1b) Premio speciale "Più giorni al 1° posto" nella Classifica Generale della stagione
      const daysByScope = this.computeDaysFirstByScope(group, sNum);
      const overallDays = daysByScope.overall ?? {};
      let maxDaysFirst = 0;
      for (const uid of playableUserIds) {
        const d = overallDays[uid] ?? 0;
        if (d > maxDaysFirst) maxDaysFirst = d;
      }
      if (maxDaysFirst > 0) {
        for (const uid of playableUserIds) {
          if ((overallDays[uid] ?? 0) === maxDaysFirst) {
            result[uid].push({
              kind: 'most_days_first',
              place: 1,
              seasonNumber: sNum,
              points: maxDaysFirst,
              daysFirst: maxDaysFirst,
            });
          }
        }
      }

      // 2) Vincitori (1° posto con punti > 0) delle classifiche dei singoli giochi (con spareggio scontri diretti)
      for (const game of sortedGames) {
        const gameBoard = computeLeaderboard({
          members: playableUsers,
          games: sortedGames,
          scores: seasonScores,
          dailySnapshots: seasonSnapshots,
          activeView: game.id,
        });
        for (const row of gameBoard) {
          if (row.points > 0 && row.rank === 1) {
            result[row.user.id].push({
              kind: 'game',
              place: 1,
              seasonNumber: sNum,
              points: row.points,
              gameId: game.id,
              gameSlug: game.slug,
              gameName: game.name,
            });
          }
        }
      }
    }

    // Ordina i premi di ciascun giocatore: prima Classifica Generale (1° -> 2° -> 3°), poi Più giorni da 1°, poi singoli giochi
    const kindRank = (k: PlayerMedal['kind']): number =>
      k === 'overall' ? 0 : k === 'most_days_first' ? 1 : 2;
    for (const uid of playableUserIds) {
      result[uid].sort((a, b) => {
        if (a.kind !== b.kind) return kindRank(a.kind) - kindRank(b.kind);
        if (a.place !== b.place) return a.place - b.place;
        return a.seasonNumber - b.seasonNumber;
      });
    }

    return result;
  }

  // ==================== RICHIESTA & APPROVAZIONE PERMESSO PUNTEGGI IN CHAT ====================

  public requestScoreEditPermission(
    actor: User,
    groupId: string,
    optionalNote = ''
  ): ChatMessage {
    const group = this.requireGroupMember(actor, groupId);
    if (this.isGroupAdmin(group, actor.id)) {
      throw new AppError(
        "Sei già amministratore del gruppo: puoi modificare i punteggi direttamente.",
        400
      );
    }

    const activeGrants = this.getActiveGrantsForGroup(groupId);
    if (activeGrants.some((g) => g.userId === actor.id)) {
      throw new AppError(
        'Hai già il permesso temporaneo attivo per aggiornare i punteggi.',
        409
      );
    }

    const hasPending = this.db.messages.some(
      (m) =>
        m.groupId === groupId &&
        m.userId === actor.id &&
        m.kind === 'score_request' &&
        m.requestStatus === 'pending'
    );
    if (hasPending) {
      throw new AppError(
        "Hai già una richiesta in attesa di approvazione dall'amministratore del gruppo.",
        409
      );
    }

    let text = 'Richiedo il permesso temporaneo di aggiornare i punteggi del gruppo.';
    if (optionalNote.trim()) {
      const sanitized = sanitizePlainText(optionalNote, 240);
      if (!sanitized.valid || !sanitized.text) {
        throw new AppError(sanitized.error ?? 'Nota richiesta non valida.', 400);
      }
      text = sanitized.text;
    }

    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      groupId,
      userId: actor.id,
      username: actor.username,
      userFullName: getDisplayName(actor),
      message: text,
      createdAt: new Date().toISOString(),
      kind: 'score_request',
      requestStatus: 'pending',
    };

    this.db.messages.push(msg);
    this.persist();
    return this.hydrateMessage(msg);
  }

  public respondScoreEditRequest(
    actor: User,
    groupId: string,
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke',
    durationMs = TEMP_SCORE_GRANT_DURATION_MS
  ): { message: ChatMessage; scoreGrants: ScoreEditGrant[] } {
    const group = this.requireGroupAdmin(actor, groupId);

    const msg = this.db.messages.find(
      (m) => m.id === messageId && m.groupId === groupId && m.kind === 'score_request'
    );
    if (!msg) {
      throw new AppError('Richiesta non trovata nella chat del gruppo.', 404);
    }

    if (!group.memberIds.includes(msg.userId)) {
      throw new AppError(
        "L'utente che ha inviato la richiesta non fa più parte del gruppo.",
        400
      );
    }

    if (decision === 'approve') {
      if (msg.requestStatus !== 'pending') {
        throw new AppError('Questa richiesta è già stata gestita.', 400);
      }
      const safeDuration = Math.min(
        Math.max(1000, durationMs),
        24 * 60 * 60 * 1000
      );
      const expiresAt = new Date(Date.now() + safeDuration).toISOString();
      msg.requestStatus = 'approved';
      msg.approvedUntil = expiresAt;

      this.db.scoreGrants = this.db.scoreGrants.filter(
        (g) => !(g.groupId === groupId && g.userId === msg.userId)
      );
      this.db.scoreGrants.push({
        groupId,
        userId: msg.userId,
        grantedBy: actor.id,
        expiresAt,
      });
    } else if (decision === 'reject') {
      if (msg.requestStatus !== 'pending') {
        throw new AppError('Questa richiesta è già stata gestita.', 400);
      }
      msg.requestStatus = 'rejected';
    } else if (decision === 'revoke') {
      msg.requestStatus = 'revoked';
      this.db.scoreGrants = this.db.scoreGrants.filter(
        (g) => !(g.groupId === groupId && g.userId === msg.userId)
      );
    } else {
      throw new AppError('Azione non valida.', 400);
    }

    this.persist();
    return {
      message: { ...msg },
      scoreGrants: this.getActiveGrantsForGroup(groupId).map((g) => ({ ...g })),
    };
  }

  // ==================== SCORES (PODIO 1°/2°/3° CON PARIMERITO & MANUALE) ====================

  private appendScoreNotice(
    actor: User,
    groupId: string,
    targetUser: User,
    gameName: string,
    oldPoints: number,
    newPoints: number,
    now: string
  ): void {
    if (oldPoints === newPoints) return;
    const noticeText = `@${actor.username} ha modificato il punteggio di ${getDisplayName(
      targetUser
    )} (${gameName}) da ${oldPoints} a ${newPoints}`;

    this.db.messages.push({
      id: crypto.randomUUID(),
      groupId,
      userId: actor.id,
      username: actor.username,
      userFullName: getDisplayName(actor),
      message: noticeText,
      createdAt: now,
      kind: 'score_notice',
    });
  }

  private getDayKey(isoOrDate: string | Date): string {
    const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Rome',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (type: string) =>
      Number.parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);
    const y = get('year');
    const m = get('month');
    const day = get('day');
    const hour = get('hour') % 24;
    // I giochi LinkedIn escono alle 09:00 ora italiana: prima delle 09:00 appartiene al giorno precedente
    const utcDate = new Date(Date.UTC(y, m - 1, hour < 9 ? day - 1 : day));
    return utcDate.toISOString().slice(0, 10);
  }

  private recordDailyScoreSnapshot(
    groupId: string,
    seasonNumber: number,
    gameId: string,
    userId: string,
    puzzleDay: string,
    points: number
  ): void {
    const existing = this.db.dailyScoreSnapshots.find(
      (s) =>
        s.groupId === groupId &&
        s.seasonNumber === seasonNumber &&
        s.gameId === gameId &&
        s.userId === userId &&
        s.puzzleDay === puzzleDay
    );
    if (existing) {
      existing.points = points;
    } else {
      this.db.dailyScoreSnapshots.push({
        groupId,
        seasonNumber,
        gameId,
        userId,
        puzzleDay,
        points,
      });
    }
  }

  private clearReactionsOnScoreChange(
    groupId: string,
    seasonNumber: number,
    gameId: string,
    targetUserId: string
  ): void {
    this.db.reactions = this.db.reactions.filter(
      (r) =>
        !(
          r.groupId === groupId &&
          (r.seasonNumber ?? 1) === seasonNumber &&
          r.targetUserId === targetUserId &&
          (r.gameId === gameId || r.gameId === 'overall')
        )
    );
  }

  private computeDaysFirstByScope(
    group: StoredGroup,
    seasonNumber: number
  ): Record<string, Record<string, number>> {
    const playableUserIds = group.memberIds.filter((id) => {
      const u = this.db.users.find((usr) => usr.id === id);
      return Boolean(u && u.role !== 'admin');
    });
    if (playableUserIds.length === 0) return {};

    const snapshots = this.db.dailyScoreSnapshots.filter(
      (s) => s.groupId === group.id && s.seasonNumber === seasonNumber
    );
    const bonuses = this.db.dailySweepBonuses.filter(
      (b) => b.groupId === group.id && b.seasonNumber === seasonNumber
    );
    const liveScores = this.db.scores.filter(
      (s) => s.groupId === group.id && (s.seasonNumber ?? 1) === seasonNumber
    );

    const allDays: string[] = [
      ...snapshots.map((s) => s.puzzleDay),
      ...bonuses.map((b) => b.dayKey),
    ];
    for (const sc of liveScores) {
      if (sc.points > 0) {
        allDays.push(this.getDayKey(sc.updatedAt));
      }
    }
    if (allDays.length === 0) return {};

    allDays.sort();
    const startDay = allDays[0];
    const seasonObj = this.db.seasons.find((s) => s.number === seasonNumber);
    const rawEndDay =
      seasonObj?.status === 'completed' && seasonObj.endedAt
        ? this.getDayKey(seasonObj.endedAt)
        : this.getDayKey(new Date());
    const endDay = rawEndDay >= startDay ? rawEndDay : startDay;

    const result: Record<string, Record<string, number>> = { overall: {} };
    for (const g of this.db.games) {
      result[g.id] = {};
    }

    const isActiveSeason = !seasonObj || seasonObj.status === 'active';

    const snapMap = new Map<string, Array<{ puzzleDay: string; points: number }>>();
    for (const s of snapshots) {
      const k = `${s.gameId}|${s.userId}`;
      const arr = snapMap.get(k) ?? [];
      arr.push({ puzzleDay: s.puzzleDay, points: s.points });
      snapMap.set(k, arr);
    }
    for (const arr of snapMap.values()) {
      arr.sort((a, b) => a.puzzleDay.localeCompare(b.puzzleDay));
    }

    const getGamePointsOnDay = (
      gameId: string,
      userId: string,
      day: string
    ): number => {
      if (isActiveSeason && day === endDay) {
        const live = liveScores.find(
          (s) => s.gameId === gameId && s.userId === userId
        );
        if (live) return Math.max(0, live.points);
      }
      const arr = snapMap.get(`${gameId}|${userId}`);
      if (!arr) return 0;
      let latest = 0;
      for (const item of arr) {
        if (item.puzzleDay <= day) {
          latest = item.points;
        } else {
          break;
        }
      }
      return Math.max(0, latest);
    };

    const getBonusPointsOnDay = (userId: string, day: string): number => {
      let sum = 0;
      for (const b of bonuses) {
        if (b.userId === userId && b.dayKey <= day) {
          sum += Math.max(0, b.points);
        }
      }
      return sum;
    };

    let cursor = new Date(`${startDay}T00:00:00Z`);
    const endDate = new Date(`${endDay}T00:00:00Z`);

    while (cursor <= endDate) {
      const day = cursor.toISOString().slice(0, 10);

      for (const g of this.db.games) {
        let maxPts = 0;
        const ptsByUser = new Map<string, number>();
        for (const uid of playableUserIds) {
          const pts = getGamePointsOnDay(g.id, uid, day);
          ptsByUser.set(uid, pts);
          if (pts > maxPts) maxPts = pts;
        }
        if (maxPts > 0) {
          for (const uid of playableUserIds) {
            if (ptsByUser.get(uid) === maxPts) {
              result[g.id][uid] = (result[g.id][uid] ?? 0) + 1;
            }
          }
        }
      }

      let maxOverall = 0;
      const overallByUser = new Map<string, number>();
      for (const uid of playableUserIds) {
        let sum = getBonusPointsOnDay(uid, day);
        for (const g of this.db.games) {
          sum += getGamePointsOnDay(g.id, uid, day);
        }
        overallByUser.set(uid, sum);
        if (sum > maxOverall) maxOverall = sum;
      }
      if (maxOverall > 0) {
        for (const uid of playableUserIds) {
          if (overallByUser.get(uid) === maxOverall) {
            result.overall[uid] = (result.overall[uid] ?? 0) + 1;
          }
        }
      }

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    return result;
  }

  private checkAndAwardDailySweepBonus(
    actor: User,
    groupId: string,
    seasonNumber: number,
    targetUser: User,
    gameId: string,
    now: string
  ): void {
    const totalGamesCount = this.db.games.length;
    if (totalGamesCount <= 0) return;

    const dayKey = this.getDayKey(now);
    const alreadyLogged = this.db.dailyFirstPlaces.some(
      (d) =>
        d.groupId === groupId &&
        d.seasonNumber === seasonNumber &&
        d.dayKey === dayKey &&
        d.gameId === gameId &&
        d.userId === targetUser.id
    );
    if (!alreadyLogged) {
      this.db.dailyFirstPlaces.push({
        groupId,
        seasonNumber,
        dayKey,
        gameId,
        userId: targetUser.id,
      });
    }

    const alreadyBonusAwarded = this.db.dailySweepBonuses.some(
      (b) =>
        b.groupId === groupId &&
        b.seasonNumber === seasonNumber &&
        b.dayKey === dayKey &&
        b.userId === targetUser.id
    );
    if (alreadyBonusAwarded) return;

    const validGameIds = new Set(this.db.games.map((g) => g.id));
    const wonGamesToday = new Set(
      this.db.dailyFirstPlaces
        .filter(
          (d) =>
            d.groupId === groupId &&
            d.seasonNumber === seasonNumber &&
            d.dayKey === dayKey &&
            d.userId === targetUser.id &&
            validGameIds.has(d.gameId)
        )
        .map((d) => d.gameId)
    );

    if (wonGamesToday.size >= totalGamesCount) {
      this.db.dailySweepBonuses.push({
        groupId,
        seasonNumber,
        dayKey,
        userId: targetUser.id,
        points: DAILY_SWEEP_BONUS_POINTS,
        createdAt: now,
      });

      this.db.messages.push({
        id: crypto.randomUUID(),
        groupId,
        userId: actor.id,
        username: actor.username,
        userFullName: getDisplayName(actor),
        message: `🌟 Bonus En Plein! ${getDisplayName(
          targetUser
        )} è arrivato 1° in tutti i giochi di oggi e riceve +${DAILY_SWEEP_BONUS_POINTS} punti bonus!`,
        createdAt: now,
        kind: 'score_notice',
      });
    }
  }

  private applyPlacementToUser(
    actor: User,
    groupId: string,
    game: Game,
    targetUser: User,
    effectiveRank: number,
    now: string
  ): ScoreEntry | null {
    const earned = getPointsForPlace(effectiveRank, game.pointsPerWin);
    if (earned <= 0) return null;

    const currentSeasonNumber = this.getCurrentSeason().number;

    let entry = this.db.scores.find(
      (s) =>
        s.groupId === groupId &&
        (s.seasonNumber ?? 1) === currentSeasonNumber &&
        s.gameId === game.id &&
        s.userId === targetUser.id
    );

    const oldPoints = entry ? entry.points : 0;
    const addFirst = effectiveRank === 1 ? 1 : 0;
    const addSecond = effectiveRank === 2 ? 1 : 0;
    const addThird = effectiveRank === 3 ? 1 : 0;

    if (!entry) {
      entry = {
        id: crypto.randomUUID(),
        groupId,
        seasonNumber: currentSeasonNumber,
        gameId: game.id,
        userId: targetUser.id,
        wins: addFirst,
        seconds: addSecond,
        thirds: addThird,
        points: earned,
        updatedAt: now,
      };
      this.db.scores.push(entry);
    } else {
      entry.seasonNumber = currentSeasonNumber;
      entry.wins = (entry.wins ?? 0) + addFirst;
      entry.seconds = (entry.seconds ?? 0) + addSecond;
      entry.thirds = (entry.thirds ?? 0) + addThird;
      entry.points = Math.max(0, entry.points + earned);
      entry.updatedAt = now;
    }

    this.appendScoreNotice(
      actor,
      groupId,
      targetUser,
      game.name,
      oldPoints,
      entry.points,
      now
    );

    this.recordDailyScoreSnapshot(
      groupId,
      currentSeasonNumber,
      game.id,
      targetUser.id,
      this.getDayKey(now),
      entry.points
    );

    if (oldPoints !== entry.points) {
      this.clearReactionsOnScoreChange(
        groupId,
        currentSeasonNumber,
        game.id,
        targetUser.id
      );
    }

    if (effectiveRank === 1) {
      this.checkAndAwardDailySweepBonus(
        actor,
        groupId,
        currentSeasonNumber,
        targetUser,
        game.id,
        now
      );
    }

    return { ...entry };
  }

  /**
   * Assegna direttamente un piazzamento sul podio (1° = Primo posto, 2° = Secondo posto, 3° = Terzo posto)
   */
  public awardPlacement(
    actor: User,
    groupId: string,
    gameId: string,
    targetUserId: string,
    place: PodiumPlace
  ): ScoreEntry {
    const group = this.requireGroupScoreEditor(actor, groupId);
    if (place !== 1 && place !== 2 && place !== 3) {
      throw new AppError('Piazzamento non valido (scegli 1°, 2° o 3° posto).', 400);
    }

    const game = this.db.games.find((g) => g.id === gameId);
    if (!game) {
      throw new AppError('Gioco non trovato.', 404);
    }
    const targetUser = this.db.users.find((u) => u.id === targetUserId);
    if (
      !targetUser ||
      targetUser.role === 'admin' ||
      !group.memberIds.includes(targetUserId)
    ) {
      throw new AppError('Giocatore non presente nel gruppo selezionato.', 404);
    }

    const now = new Date().toISOString();
    const updated = this.applyPlacementToUser(
      actor,
      groupId,
      game,
      targetUser,
      place,
      now
    )!;
    this.persist();
    return updated;
  }

  /**
   * Assegna un'intera classifica giornaliera gestendo automaticamente i parimerito densi:
   * tutti quelli a parimerito valgono una posizione (più 1°, più 2°, più 3° nello stesso giorno).
   */
  public awardBatchPlacements(
    actor: User,
    groupId: string,
    gameId: string,
    placements: DailyPlacementInput[]
  ): ScoreEntry[] {
    const group = this.requireGroupScoreEditor(actor, groupId);
    const game = this.db.games.find((g) => g.id === gameId);
    if (!game) {
      throw new AppError('Gioco non trovato.', 404);
    }
    if (!Array.isArray(placements) || placements.length === 0) {
      throw new AppError('Seleziona almeno un piazzamento sul podio.', 400);
    }

    const targetMap = new Map<string, User>();
    for (const item of placements) {
      const targetUser = this.db.users.find((u) => u.id === item.userId);
      if (
        !targetUser ||
        targetUser.role === 'admin' ||
        !group.memberIds.includes(item.userId)
      ) {
        throw new AppError('Uno dei giocatori selezionati non fa parte del gruppo.', 404);
      }
      targetMap.set(targetUser.id, targetUser);
    }

    const resolved = resolveDailyPlacementsWithTies(
      placements,
      game.pointsPerWin
    );
    const now = new Date().toISOString();
    const updatedEntries: ScoreEntry[] = [];

    for (const award of resolved) {
      const targetUser = targetMap.get(award.userId);
      if (!targetUser) continue;
      const updated = this.applyPlacementToUser(
        actor,
        groupId,
        game,
        targetUser,
        award.effectiveRank,
        now
      );
      if (updated) {
        updatedEntries.push(updated);
      }
    }

    this.persist();
    return updatedEntries;
  }

  /**
   * Dalla Stagione 2 in poi: registra i tempi giornalieri (in secondi) di tutti i partecipanti
   * e calcola automaticamente posizioni (parimerito denso) e punteggi (+6/+4/+2 o +3/+2/+1).
   */
  public awardBatchTimes(
    actor: User,
    groupId: string,
    gameId: string,
    entries: DailyTimeEntryInput[]
  ): ScoreEntry[] {
    const group = this.requireGroupScoreEditor(actor, groupId);
    const currentSeasonNumber = this.getCurrentSeason().number;
    if (currentSeasonNumber < 2) {
      throw new AppError(
        'L’assegnazione tramite tempi è attiva dalla Stagione 2 in poi.',
        400
      );
    }

    const game = this.db.games.find((g) => g.id === gameId);
    if (!game) {
      throw new AppError('Gioco non trovato.', 404);
    }
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new AppError('Inserisci almeno un tempo valido.', 400);
    }

    const targetMap = new Map<string, User>();
    for (const item of entries) {
      if (
        !Number.isInteger(item.timeSeconds) ||
        item.timeSeconds < 1 ||
        item.timeSeconds > 35999
      ) {
        throw new AppError(
          'Ogni tempo deve essere un valore valido in minuti e secondi (almeno 0:01).',
          400
        );
      }
      const targetUser = this.db.users.find((u) => u.id === item.userId);
      if (
        !targetUser ||
        targetUser.role === 'admin' ||
        !group.memberIds.includes(item.userId)
      ) {
        throw new AppError(
          'Uno dei giocatori selezionati non fa parte del gruppo.',
          404
        );
      }
      targetMap.set(targetUser.id, targetUser);
    }

    const resolved = resolveDailyTimesWithTies(entries, game.pointsPerWin);
    const now = new Date().toISOString();
    const puzzleDay = this.getDayKey(now);
    const updatedEntries: ScoreEntry[] = [];

    if (!Array.isArray(this.db.timeEntries)) {
      this.db.timeEntries = [];
    }

    const summaryParts: string[] = [];

    for (const award of resolved) {
      const targetUser = targetMap.get(award.userId);
      if (!targetUser) continue;

      // Salva/aggiorna il record del tempo giornaliero
      const existingIdx = this.db.timeEntries.findIndex(
        (t) =>
          t.groupId === groupId &&
          t.seasonNumber === currentSeasonNumber &&
          t.gameId === game.id &&
          t.userId === targetUser.id &&
          t.puzzleDay === puzzleDay
      );
      const timeRecord: GameTimeEntry = {
        id:
          existingIdx >= 0
            ? this.db.timeEntries[existingIdx].id
            : crypto.randomUUID(),
        groupId,
        seasonNumber: currentSeasonNumber,
        gameId: game.id,
        userId: targetUser.id,
        puzzleDay,
        timeSeconds: award.timeSeconds,
        effectiveRank: award.effectiveRank,
        pointsAwarded: award.pointsAwarded,
        createdAt: now,
      };
      if (existingIdx >= 0) {
        this.db.timeEntries[existingIdx] = timeRecord;
      } else {
        this.db.timeEntries.push(timeRecord);
      }

      summaryParts.push(
        `${getDisplayName(targetUser)} ${formatDurationSeconds(
          award.timeSeconds
        )} (${award.effectiveRank}°${
          award.pointsAwarded > 0 ? ` · +${award.pointsAwarded} pt` : ''
        })`
      );

      if (award.pointsAwarded > 0) {
        const updated = this.applyPlacementToUser(
          actor,
          groupId,
          game,
          targetUser,
          award.effectiveRank,
          now
        );
        if (updated) {
          updatedEntries.push(updated);
        }
      }
    }

    if (summaryParts.length > 0) {
      this.db.messages.push({
        id: crypto.randomUUID(),
        groupId,
        userId: actor.id,
        username: actor.username,
        userFullName: getDisplayName(actor),
        message: `⏱️ @${actor.username} ha registrato i tempi di ${
          game.name
        }: ${summaryParts.join(', ')}`,
        createdAt: now,
        kind: 'score_notice',
      });
    }

    this.persist();
    return updatedEntries;
  }

  public setScoreManual(
    actor: User,
    groupId: string,
    gameId: string,
    targetUserId: string,
    points: number
  ): ScoreEntry {
    const group = this.requireGroupScoreEditor(actor, groupId);
    const game = this.db.games.find((g) => g.id === gameId);
    if (!game) {
      throw new AppError('Gioco non trovato.', 404);
    }
    if (!Number.isInteger(points) || points < 0 || points > 1000000) {
      throw new AppError(
        'Il punteggio deve essere un numero intero maggiore o uguale a 0.',
        400
      );
    }
    const targetUser = this.db.users.find((u) => u.id === targetUserId);
    if (!targetUser || targetUser.role === 'admin' || !group.memberIds.includes(targetUserId)) {
      throw new AppError('Giocatore non presente nel gruppo selezionato.', 404);
    }

    const currentSeasonNumber = this.getCurrentSeason().number;
    let entry = this.db.scores.find(
      (s) =>
        s.groupId === groupId &&
        (s.seasonNumber ?? 1) === currentSeasonNumber &&
        s.gameId === gameId &&
        s.userId === targetUserId
    );
    const oldPoints = entry ? entry.points : 0;
    const now = new Date().toISOString();

    if (!entry) {
      entry = {
        id: crypto.randomUUID(),
        groupId,
        seasonNumber: currentSeasonNumber,
        gameId,
        userId: targetUserId,
        wins: 0,
        seconds: 0,
        thirds: 0,
        points,
        updatedAt: now,
      };
      this.db.scores.push(entry);
    } else {
      entry.seasonNumber = currentSeasonNumber;
      entry.points = points;
      if (points === 0) {
        entry.wins = 0;
        entry.seconds = 0;
        entry.thirds = 0;
        const dayKey = this.getDayKey(now);
        this.db.dailyFirstPlaces = this.db.dailyFirstPlaces.filter(
          (d) =>
            !(
              d.groupId === groupId &&
              d.seasonNumber === currentSeasonNumber &&
              d.dayKey === dayKey &&
              d.gameId === gameId &&
              d.userId === targetUserId
            )
        );
      }
      entry.updatedAt = now;
    }

    this.appendScoreNotice(
      actor,
      groupId,
      targetUser,
      game.name,
      oldPoints,
      entry.points,
      now
    );

    this.recordDailyScoreSnapshot(
      groupId,
      currentSeasonNumber,
      gameId,
      targetUserId,
      this.getDayKey(now),
      entry.points
    );

    if (oldPoints !== entry.points) {
      this.clearReactionsOnScoreChange(
        groupId,
        currentSeasonNumber,
        gameId,
        targetUserId
      );
    }

    this.persist();
    return { ...entry };
  }

  // ==================== REACTIONS & COMMENTS ====================

  public toggleReaction(
    actor: User,
    groupId: string,
    gameId: string,
    targetUserId: string,
    emoji: string
  ): { added: boolean; reactions: ScoreReaction[] } {
    const group = this.requireGroupMember(actor, groupId);
    if (!group.memberIds.includes(targetUserId)) {
      throw new AppError('Giocatore non trovato nel gruppo.', 404);
    }
    const cleanEmoji = emoji.trim();
    if (!cleanEmoji || cleanEmoji.length > 8) {
      throw new AppError('Reazione emoji non valida.', 400);
    }

    const currentSeasonNumber = this.getCurrentSeason().number;
    const existingIndex = this.db.reactions.findIndex(
      (r) =>
        r.groupId === groupId &&
        (r.seasonNumber ?? 1) === currentSeasonNumber &&
        r.gameId === gameId &&
        r.targetUserId === targetUserId &&
        r.userId === actor.id &&
        r.emoji === cleanEmoji
    );

    let added = false;
    if (existingIndex >= 0) {
      this.db.reactions.splice(existingIndex, 1);
    } else {
      this.db.reactions.push({
        id: crypto.randomUUID(),
        groupId,
        seasonNumber: currentSeasonNumber,
        gameId,
        targetUserId,
        userId: actor.id,
        userFullName: getDisplayName(actor),
        emoji: cleanEmoji,
        createdAt: new Date().toISOString(),
      });
      added = true;
    }

    this.persist();
    return {
      added,
      reactions: this.db.reactions.filter(
        (r) =>
          r.groupId === groupId && (r.seasonNumber ?? 1) === currentSeasonNumber
      ),
    };
  }

  public addComment(
    actor: User,
    groupId: string,
    gameId: string,
    targetUserId: string,
    rawMessage: string
  ): ScoreComment {
    const group = this.requireGroupMember(actor, groupId);
    if (!group.memberIds.includes(targetUserId)) {
      throw new AppError('Giocatore non trovato nel gruppo.', 404);
    }
    const sanitized = sanitizePlainText(rawMessage, 400);
    if (!sanitized.valid || !sanitized.text) {
      throw new AppError(sanitized.error ?? 'Commento non valido.', 400);
    }

    const currentSeasonNumber = this.getCurrentSeason().number;
    const comment: ScoreComment = {
      id: crypto.randomUUID(),
      groupId,
      seasonNumber: currentSeasonNumber,
      gameId,
      targetUserId,
      userId: actor.id,
      userFullName: getDisplayName(actor),
      message: sanitized.text,
      createdAt: new Date().toISOString(),
    };

    this.db.comments.push(comment);
    this.persist();
    return { ...comment };
  }

  // ==================== TEXT-ONLY GROUP CHAT ====================

  public sendChatMessage(
    actor: User,
    groupId: string,
    rawMessage: string,
    asNotice = false
  ): ChatMessage {
    const group = this.requireGroupMember(actor, groupId);
    if (asNotice && group.createdBy !== actor.id) {
      throw new AppError(
        'Solo il creatore del gruppo può inviare messaggi di avviso in chat.',
        403
      );
    }
    const sanitized = sanitizePlainText(rawMessage, 1000);
    if (!sanitized.valid || !sanitized.text) {
      throw new AppError(sanitized.error ?? 'Messaggio non valido.', 400);
    }

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      groupId,
      userId: actor.id,
      username: actor.username,
      userFullName: getDisplayName(actor),
      message: sanitized.text,
      createdAt: new Date().toISOString(),
      kind: asNotice ? 'group_notice' : 'text',
    };

    this.db.messages.push(message);
    this.persist();
    return this.hydrateMessage(message);
  }

  public editChatMessage(
    actor: User,
    groupId: string,
    messageId: string,
    rawNewMessage: string,
    nowMs = Date.now()
  ): ChatMessage {
    this.requireGroupMember(actor, groupId);
    const msg = this.db.messages.find(
      (m) => m.id === messageId && m.groupId === groupId
    );
    if (!msg) {
      throw new AppError('Messaggio non trovato.', 404);
    }
    if (msg.userId !== actor.id) {
      throw new AppError('Puoi modificare solo i messaggi inviati da te.', 403);
    }
    if ((msg.kind ?? 'text') !== 'text') {
      throw new AppError('Questo messaggio non è modificabile.', 400);
    }

    const elapsedMs = nowMs - Date.parse(msg.createdAt);
    if (elapsedMs > CHAT_EDIT_WINDOW_MS) {
      throw new AppError(
        "Tempo scaduto: puoi modificare un messaggio solo entro 15 minuti dall'invio.",
        403
      );
    }

    const sanitized = sanitizePlainText(rawNewMessage, 1000);
    if (!sanitized.valid || !sanitized.text) {
      throw new AppError(sanitized.error ?? 'Messaggio non valido.', 400);
    }

    msg.message = sanitized.text;
    msg.editedAt = new Date(nowMs).toISOString();
    this.persist();
    return this.hydrateMessage(msg);
  }

  public deleteChatMessage(
    actor: User,
    groupId: string,
    messageId: string
  ): void {
    this.requireGroupAdmin(actor, groupId);
    const idx = this.db.messages.findIndex(
      (m) => m.id === messageId && m.groupId === groupId
    );
    if (idx === -1) {
      throw new AppError('Messaggio non trovato.', 404);
    }
    this.db.messages.splice(idx, 1);
    this.persist();
  }
}
