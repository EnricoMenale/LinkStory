import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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
import type { LinkStoryRepository } from './types';

export class SupabaseRepository implements LinkStoryRepository {
  public readonly mode = 'supabase' as const;
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private async rpc<T>(fnName: string, params: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(fnName, params);
    if (error) {
      throw new Error(error.message || 'Errore di comunicazione con Supabase.');
    }
    return data as T;
  }

  async register(input: RegisterInput): Promise<AuthSession> {
    return this.rpc<AuthSession>('ls_register', {
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_username: input.username,
      p_password: input.password,
    });
  }

  async login(input: LoginInput): Promise<AuthSession> {
    return this.rpc<AuthSession>('ls_login', {
      p_username: input.username,
      p_password: input.password,
    });
  }

  async logout(token: string): Promise<void> {
    await this.rpc('ls_logout', { p_token: token });
  }

  async getMe(token: string): Promise<User> {
    return this.rpc<User>('ls_me', { p_token: token });
  }

  async updateProfile(token: string, input: UpdateProfileInput): Promise<User> {
    return this.rpc<User>('ls_update_profile', {
      p_token: token,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_username: input.username,
    });
  }

  async changeOwnPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await this.rpc('ls_change_own_password', {
      p_token: token,
      p_current_password: currentPassword,
      p_new_password: newPassword,
    });
  }

  async requestPasswordReset(
    username: string,
    newPassword: string
  ): Promise<void> {
    await this.rpc('ls_request_password_reset', {
      p_username: username,
      p_new_password: newPassword,
    });
  }

  async adminCreateUser(token: string, input: RegisterInput): Promise<User> {
    return this.rpc<User>('ls_admin_create_user', {
      p_token: token,
      p_first_name: input.firstName,
      p_last_name: input.lastName,
      p_username: input.username,
      p_password: input.password,
    });
  }

  async adminListUsers(token: string): Promise<User[]> {
    return this.rpc<User[]>('ls_admin_list_users', { p_token: token });
  }

  async adminResetUserPassword(
    token: string,
    targetUserId: string,
    newPassword: string
  ): Promise<void> {
    await this.rpc('ls_admin_reset_user_password', {
      p_token: token,
      p_target_user_id: targetUserId,
      p_new_password: newPassword,
    });
  }

  async adminListPasswordResetRequests(
    token: string
  ): Promise<PasswordResetRequest[]> {
    return this.rpc<PasswordResetRequest[]>(
      'ls_admin_list_password_reset_requests',
      { p_token: token }
    );
  }

  async adminResolvePasswordResetRequest(
    token: string,
    requestId: string,
    decision: 'approve' | 'reject'
  ): Promise<void> {
    await this.rpc('ls_admin_resolve_password_reset_request', {
      p_token: token,
      p_request_id: requestId,
      p_decision: decision,
    });
  }

  async lookupUserByUsername(token: string, username: string): Promise<User | null> {
    return this.rpc<User | null>('ls_lookup_user', {
      p_token: token,
      p_username: username,
    });
  }

  async searchUsers(token: string, query: string): Promise<User[]> {
    return this.rpc<User[]>('ls_search_users', {
      p_token: token,
      p_query: query,
    });
  }

  async listSeasons(token: string): Promise<Season[]> {
    return this.rpc<Season[]>('ls_list_seasons', { p_token: token });
  }

  async endCurrentSeason(token: string): Promise<Season> {
    return this.rpc<Season>('ls_end_season', { p_token: token });
  }

  async setSeasonDeadline(
    token: string,
    scheduledEndDate: string | null
  ): Promise<Season> {
    return this.rpc<Season>('ls_set_season_deadline', {
      p_token: token,
      p_scheduled_end_date: scheduledEndDate,
    });
  }

  async listGames(token: string): Promise<Game[]> {
    return this.rpc<Game[]>('ls_list_games', { p_token: token });
  }

  async createGame(token: string, input: CreateGameInput): Promise<Game> {
    return this.rpc<Game>('ls_create_game', {
      p_token: token,
      p_name: input.name,
      p_points_per_win: input.pointsPerWin,
      p_icon_url: input.iconUrl,
      p_accent_color: input.accentColor,
    });
  }

  async listGroups(token: string): Promise<Group[]> {
    return this.rpc<Group[]>('ls_list_groups', { p_token: token });
  }

  async createGroup(token: string, input: CreateGroupInput): Promise<Group> {
    return this.rpc<Group>('ls_create_group', {
      p_token: token,
      p_name: input.name,
      p_member_usernames: input.memberUsernames,
    });
  }

  async renameGroup(
    token: string,
    groupId: string,
    name: string
  ): Promise<Group> {
    return this.rpc<Group>('ls_rename_group', {
      p_token: token,
      p_group_id: groupId,
      p_name: name,
    });
  }

  async promoteGroupAdmin(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group> {
    return this.rpc<Group>('ls_promote_group_admin', {
      p_token: token,
      p_group_id: groupId,
      p_target_user_id: targetUserId,
    });
  }

  async inviteGroupMembers(
    token: string,
    groupId: string,
    memberUsernames: string[]
  ): Promise<GroupInvitation[]> {
    return this.rpc<GroupInvitation[]>('ls_invite_group_members', {
      p_token: token,
      p_group_id: groupId,
      p_member_usernames: memberUsernames,
    });
  }

  async cancelGroupInvitation(
    token: string,
    groupId: string,
    invitationId: string
  ): Promise<void> {
    await this.rpc('ls_cancel_group_invitation', {
      p_token: token,
      p_group_id: groupId,
      p_invitation_id: invitationId,
    });
  }

  async listMyInvitations(token: string): Promise<GroupInvitation[]> {
    return this.rpc<GroupInvitation[]>('ls_list_my_invitations', {
      p_token: token,
    });
  }

  async respondGroupInvitation(
    token: string,
    invitationId: string,
    decision: 'accept' | 'decline'
  ): Promise<{ group: Group | null }> {
    return this.rpc<{ group: Group | null }>('ls_respond_group_invitation', {
      p_token: token,
      p_invitation_id: invitationId,
      p_decision: decision,
    });
  }

  async removeGroupMember(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group> {
    return this.rpc<Group>('ls_remove_group_member', {
      p_token: token,
      p_group_id: groupId,
      p_target_user_id: targetUserId,
    });
  }

  async leaveGroup(token: string, groupId: string): Promise<void> {
    await this.rpc('ls_leave_group', {
      p_token: token,
      p_group_id: groupId,
    });
  }

  async getGroupSnapshot(
    token: string,
    groupId: string,
    seasonNumber?: number
  ): Promise<GroupSnapshot> {
    return this.rpc<GroupSnapshot>('ls_get_group_snapshot', {
      p_token: token,
      p_group_id: groupId,
      p_season_number: seasonNumber ?? null,
    });
  }

  async requestScoreEditPermission(
    token: string,
    groupId: string,
    note = ''
  ): Promise<ChatMessage> {
    return this.rpc<ChatMessage>('ls_request_score_edit', {
      p_token: token,
      p_group_id: groupId,
      p_note: note,
    });
  }

  async respondScoreEditRequest(
    token: string,
    groupId: string,
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ): Promise<void> {
    await this.rpc('ls_respond_score_request', {
      p_token: token,
      p_group_id: groupId,
      p_message_id: messageId,
      p_decision: decision,
    });
  }

  async awardPlacement(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    place: PodiumPlace
  ): Promise<ScoreEntry> {
    return this.rpc<ScoreEntry>('ls_award_placement', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_target_user_id: targetUserId,
      p_place: place,
    });
  }

  async awardBatchPlacements(
    token: string,
    groupId: string,
    gameId: string,
    placements: DailyPlacementInput[]
  ): Promise<ScoreEntry[]> {
    return this.rpc<ScoreEntry[]>('ls_award_batch_placements', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_placements: placements,
    });
  }

  async awardBatchTimes(
    token: string,
    groupId: string,
    gameId: string,
    entries: DailyTimeEntryInput[]
  ): Promise<ScoreEntry[]> {
    return this.rpc<ScoreEntry[]>('ls_award_batch_times', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_entries: entries,
    });
  }

  async setScoreManual(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    points: number
  ): Promise<ScoreEntry> {
    return this.rpc<ScoreEntry>('ls_set_score_manual', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_target_user_id: targetUserId,
      p_points: points,
    });
  }

  async toggleReaction(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    emoji: string
  ): Promise<{ added: boolean }> {
    return this.rpc<{ added: boolean }>('ls_toggle_reaction', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_target_user_id: targetUserId,
      p_emoji: emoji,
    });
  }

  async addComment(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    message: string
  ): Promise<ScoreComment> {
    return this.rpc<ScoreComment>('ls_add_comment', {
      p_token: token,
      p_group_id: groupId,
      p_game_id: gameId,
      p_target_user_id: targetUserId,
      p_message: message,
    });
  }

  async sendChatMessage(
    token: string,
    groupId: string,
    message: string,
    asNotice = false
  ): Promise<ChatMessage> {
    return this.rpc<ChatMessage>('ls_send_chat_message', {
      p_token: token,
      p_group_id: groupId,
      p_message: message,
      p_as_notice: asNotice,
    });
  }

  async editChatMessage(
    token: string,
    groupId: string,
    messageId: string,
    newMessage: string
  ): Promise<ChatMessage> {
    return this.rpc<ChatMessage>('ls_edit_chat_message', {
      p_token: token,
      p_group_id: groupId,
      p_message_id: messageId,
      p_new_message: newMessage,
    });
  }

  async deleteChatMessage(
    token: string,
    groupId: string,
    messageId: string
  ): Promise<void> {
    await this.rpc('ls_delete_chat_message', {
      p_token: token,
      p_group_id: groupId,
      p_message_id: messageId,
    });
  }

  subscribeToUpdates(groupId: string | null, onChange: () => void): () => void {
    const channelName = `linkstory-live-${groupId ?? 'global'}`;
    const channel = this.client
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'seasons' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_sweep_bonuses' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'games' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'groups' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'scores' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_time_entries' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'score_reactions' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'score_comments' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_invitations' },
        () => onChange()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_score_grants' },
        () => onChange()
      )
      .subscribe();

    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        onChange();
      }
    }, 12000);

    return () => {
      window.clearInterval(fallbackTimer);
      void this.client.removeChannel(channel);
    };
  }
}
