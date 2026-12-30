import type {
  AuthSession,
  ChatMessage,
  CreateGameInput,
  CreateGroupInput,
  DailyPlacementInput,
  DailyTimeEntryInput,
  Game,
  Group,
  GroupInvitation,
  GroupSnapshot,
  LoginInput,
  PasswordResetRequest,
  PodiumPlace,
  RegisterInput,
  ScoreComment,
  ScoreEntry,
  Season,
  UpdateProfileInput,
  User,
} from '../types/models';

export interface LinkStoryRepository {
  readonly mode: 'local' | 'supabase';

  // Auth & Profile
  register(input: RegisterInput): Promise<AuthSession>;
  login(input: LoginInput): Promise<AuthSession>;
  logout(token: string): Promise<void>;
  getMe(token: string): Promise<User>;
  updateProfile(token: string, input: UpdateProfileInput): Promise<User>;
  changeOwnPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void>;
  requestPasswordReset(username: string, newPassword: string): Promise<void>;

  // Users
  adminCreateUser(token: string, input: RegisterInput): Promise<User>;
  adminListUsers(token: string): Promise<User[]>;
  adminResetUserPassword(
    token: string,
    targetUserId: string,
    newPassword: string
  ): Promise<void>;
  adminListPasswordResetRequests(token: string): Promise<PasswordResetRequest[]>;
  adminResolvePasswordResetRequest(
    token: string,
    requestId: string,
    decision: 'approve' | 'reject'
  ): Promise<void>;
  lookupUserByUsername(token: string, username: string): Promise<User | null>;
  searchUsers(token: string, query: string): Promise<User[]>;

  // Seasons & Games
  listSeasons(token: string): Promise<Season[]>;
  endCurrentSeason(token: string): Promise<Season>;
  setSeasonDeadline(token: string, scheduledEndDate: string | null): Promise<Season>;
  listGames(token: string): Promise<Game[]>;
  createGame(token: string, input: CreateGameInput): Promise<Game>;

  // Groups, Invitations & Members
  listGroups(token: string): Promise<Group[]>;
  createGroup(token: string, input: CreateGroupInput): Promise<Group>;
  renameGroup(token: string, groupId: string, name: string): Promise<Group>;
  promoteGroupAdmin(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group>;
  inviteGroupMembers(
    token: string,
    groupId: string,
    memberUsernames: string[]
  ): Promise<GroupInvitation[]>;
  cancelGroupInvitation(
    token: string,
    groupId: string,
    invitationId: string
  ): Promise<void>;
  listMyInvitations(token: string): Promise<GroupInvitation[]>;
  respondGroupInvitation(
    token: string,
    invitationId: string,
    decision: 'accept' | 'decline'
  ): Promise<{ group: Group | null }>;
  removeGroupMember(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group>;
  leaveGroup(token: string, groupId: string): Promise<void>;
  getGroupSnapshot(
    token: string,
    groupId: string,
    seasonNumber?: number
  ): Promise<GroupSnapshot>;

  // Score-edit requests in group chat
  requestScoreEditPermission(
    token: string,
    groupId: string,
    note?: string
  ): Promise<ChatMessage>;
  respondScoreEditRequest(
    token: string,
    groupId: string,
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ): Promise<void>;

  // Scores (Group Admin or temporarily approved member)
  awardPlacement(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    place: PodiumPlace
  ): Promise<ScoreEntry>;
  awardBatchPlacements(
    token: string,
    groupId: string,
    gameId: string,
    placements: DailyPlacementInput[]
  ): Promise<ScoreEntry[]>;
  awardBatchTimes(
    token: string,
    groupId: string,
    gameId: string,
    entries: DailyTimeEntryInput[]
  ): Promise<ScoreEntry[]>;
  setScoreManual(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    points: number
  ): Promise<ScoreEntry>;

  // Reactions & Comments
  toggleReaction(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    emoji: string
  ): Promise<{ added: boolean }>;
  addComment(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    message: string
  ): Promise<ScoreComment>;

  // Text-only Group Chat & Creator Notices
  sendChatMessage(
    token: string,
    groupId: string,
    message: string,
    asNotice?: boolean
  ): Promise<ChatMessage>;
  editChatMessage(
    token: string,
    groupId: string,
    messageId: string,
    newMessage: string
  ): Promise<ChatMessage>;
  deleteChatMessage(
    token: string,
    groupId: string,
    messageId: string
  ): Promise<void>;

  // Realtime / Live Sync subscription
  subscribeToUpdates(
    groupId: string | null,
    onChange: () => void
  ): () => void;
}
