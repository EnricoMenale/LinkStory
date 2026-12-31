export type UserRole = 'admin' | 'user';

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  username: string;
  role: UserRole;
  createdAt: string;
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  pointsPerWin: number;
  iconUrl: string;
  accentColor: string;
  sortOrder: number;
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  /** ID dell'utente fondatore del gruppo */
  createdBy: string;
  /** Lista degli ID di tutti gli amministratori del gruppo */
  adminIds: string[];
  createdAt: string;
  memberIds: string[];
  members: User[];
}

export interface Season {
  number: number;
  status: 'active' | 'completed';
  startedAt: string;
  endedAt?: string;
  scheduledEndDate?: string;
}

export interface ScoreEntry {
  id: string;
  groupId: string;
  seasonNumber?: number;
  gameId: string;
  userId: string;
  wins: number;
  seconds?: number;
  thirds?: number;
  points: number;
  updatedAt: string;
}

export interface BonusScoreEntry {
  groupId: string;
  seasonNumber: number;
  userId: string;
  sweepsCount: number;
  bonusPoints: number;
}

export interface PlayerMedal {
  kind: 'overall' | 'most_days_first' | 'game';
  place: 1 | 2 | 3;
  seasonNumber: number;
  points: number;
  daysFirst?: number;
  gameId?: string;
  gameSlug?: string;
  gameName?: string;
}

export interface DailyScoreSnapshotEntry {
  gameId: string;
  userId: string;
  puzzleDay: string;
  points: number;
}

export interface DailyBonusDateEntry {
  userId: string;
  puzzleDay: string;
  points: number;
}

export interface GameTimeEntry {
  id: string;
  groupId: string;
  seasonNumber: number;
  gameId: string;
  userId: string;
  puzzleDay: string;
  /** Tempo di completamento in secondi interi (> 0) */
  timeSeconds: number;
  /** Posizione effettiva calcolata in giornata con parimerito denso (1, 2, 3, 4...) */
  effectiveRank: number;
  pointsAwarded: number;
  createdAt: string;
}

export interface DailyTimeEntryInput {
  userId: string;
  timeSeconds: number;
}

export interface ScoreReaction {
  id: string;
  groupId: string;
  seasonNumber?: number;
  /** Game UUID or 'overall' for Classifica Generale */
  gameId: string;
  targetUserId: string;
  userId: string;
  userFullName: string;
  emoji: string;
  createdAt: string;
}

export interface ScoreComment {
  id: string;
  groupId: string;
  seasonNumber?: number;
  /** Game UUID or 'overall' for Classifica Generale */
  gameId: string;
  targetUserId: string;
  userId: string;
  userFullName: string;
  message: string;
  createdAt: string;
}

export type ChatMessageKind =
  | 'text'
  | 'score_request'
  | 'score_notice'
  | 'group_notice';
export type ScoreRequestStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface ChatMessage {
  id: string;
  groupId: string;
  userId: string;
  username: string;
  userFullName: string;
  message: string;
  createdAt: string;
  editedAt?: string;
  kind?: ChatMessageKind;
  requestStatus?: ScoreRequestStatus;
  approvedUntil?: string;
}

export interface ScoreEditGrant {
  groupId: string;
  userId: string;
  grantedBy: string;
  expiresAt: string;
}

export type GroupInvitationStatus = 'pending' | 'accepted' | 'declined';

export interface GroupInvitation {
  id: string;
  groupId: string;
  groupName: string;
  invitedByUserId: string;
  invitedByFullName: string;
  invitedByUsername: string;
  inviteeUserId: string;
  inviteeFullName: string;
  inviteeUsername: string;
  status: GroupInvitationStatus;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  user: User;
}

export interface GroupSnapshot {
  group: Group;
  seasonNumber: number;
  currentSeasonNumber: number;
  scores: ScoreEntry[];
  bonusScores: BonusScoreEntry[];
  reactions: ScoreReaction[];
  comments: ScoreComment[];
  messages: ChatMessage[];
  scoreGrants: ScoreEditGrant[];
  pendingGroupInvitations: GroupInvitation[];
  daysFirstByScope?: Record<string, Record<string, number>>;
  playerMedals?: Record<string, PlayerMedal[]>;
  dailySnapshots?: DailyScoreSnapshotEntry[];
  dailyBonusDates?: DailyBonusDateEntry[];
  timeEntries?: GameTimeEntry[];
}

export interface LeaderboardRow {
  user: User;
  fullName: string;
  points: number;
  bonusPoints: number;
  daysFirst: number;
  wins: number;
  seconds: number;
  thirds: number;
  rank: number;
  barWidthPercent: number;
  /** Valorizzato se la posizione rispetto a un altro giocatore a pari punti è decisa dagli scontri diretti */
  tieBreakReason?: 'h2h' | 'podiums';
}

export type PodiumPlace = 1 | 2 | 3;

export interface DailyPlacementInput {
  userId: string;
  place: PodiumPlace;
}

export interface CreateGameInput {
  name: string;
  pointsPerWin: number;
  iconUrl: string;
  accentColor: string;
}

export interface RegisterInput {
  firstName: string;
  lastName: string;
  username: string;
  password: string;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface UpdateProfileInput {
  firstName: string;
  lastName: string;
  username: string;
}

export interface PasswordResetRequest {
  id: string;
  userId: string;
  username: string;
  userFullName: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface CreateGroupInput {
  name: string;
  memberUsernames: string[];
}
