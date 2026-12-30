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

async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : `Errore di rete (${res.status})`
    );
  }
  return data as T;
}

export class LocalApiRepository implements LinkStoryRepository {
  public readonly mode = 'local' as const;

  async register(input: RegisterInput): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: input,
    });
  }

  async login(input: LoginInput): Promise<AuthSession> {
    return apiRequest<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: input,
    });
  }

  async logout(token: string): Promise<void> {
    await apiRequest('/api/auth/logout', { method: 'POST', token });
  }

  async getMe(token: string): Promise<User> {
    const res = await apiRequest<{ user: User }>('/api/auth/me', { token });
    return res.user;
  }

  async updateProfile(token: string, input: UpdateProfileInput): Promise<User> {
    const res = await apiRequest<{ user: User }>('/api/auth/profile', {
      method: 'PUT',
      token,
      body: input,
    });
    return res.user;
  }

  async changeOwnPassword(
    token: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    await apiRequest('/api/auth/password', {
      method: 'PUT',
      token,
      body: { currentPassword, newPassword },
    });
  }

  async requestPasswordReset(
    username: string,
    newPassword: string
  ): Promise<void> {
    await apiRequest('/api/auth/password-reset-requests', {
      method: 'POST',
      body: { username, newPassword },
    });
  }

  async adminCreateUser(token: string, input: RegisterInput): Promise<User> {
    const res = await apiRequest<{ user: User }>('/api/users', {
      method: 'POST',
      token,
      body: input,
    });
    return res.user;
  }

  async adminListUsers(token: string): Promise<User[]> {
    const res = await apiRequest<{ users: User[] }>('/api/admin/users', {
      token,
    });
    return res.users;
  }

  async adminResetUserPassword(
    token: string,
    targetUserId: string,
    newPassword: string
  ): Promise<void> {
    await apiRequest(`/api/admin/users/${encodeURIComponent(targetUserId)}/password`, {
      method: 'PUT',
      token,
      body: { newPassword },
    });
  }

  async adminListPasswordResetRequests(
    token: string
  ): Promise<PasswordResetRequest[]> {
    const res = await apiRequest<{ requests: PasswordResetRequest[] }>(
      '/api/admin/password-reset-requests',
      { token }
    );
    return res.requests;
  }

  async adminResolvePasswordResetRequest(
    token: string,
    requestId: string,
    decision: 'approve' | 'reject'
  ): Promise<void> {
    await apiRequest(
      `/api/admin/password-reset-requests/${encodeURIComponent(requestId)}`,
      {
        method: 'POST',
        token,
        body: { decision },
      }
    );
  }

  async lookupUserByUsername(token: string, username: string): Promise<User | null> {
    const res = await apiRequest<{ user: User | null }>(
      `/api/users/lookup?username=${encodeURIComponent(username)}`,
      { token }
    );
    return res.user;
  }

  async searchUsers(token: string, query: string): Promise<User[]> {
    const res = await apiRequest<{ users: User[] }>(
      `/api/users/search?q=${encodeURIComponent(query)}`,
      { token }
    );
    return res.users;
  }

  async listSeasons(token: string): Promise<Season[]> {
    const res = await apiRequest<{ seasons: Season[] }>('/api/seasons', { token });
    return res.seasons;
  }

  async endCurrentSeason(token: string): Promise<Season> {
    const res = await apiRequest<{ season: Season }>('/api/seasons/end', {
      method: 'POST',
      token,
    });
    return res.season;
  }

  async setSeasonDeadline(
    token: string,
    scheduledEndDate: string | null
  ): Promise<Season> {
    const res = await apiRequest<{ season: Season }>(
      '/api/seasons/current/deadline',
      {
        method: 'PUT',
        token,
        body: { scheduledEndDate },
      }
    );
    return res.season;
  }

  async listGames(token: string): Promise<Game[]> {
    const res = await apiRequest<{ games: Game[] }>('/api/games', { token });
    return res.games;
  }

  async createGame(token: string, input: CreateGameInput): Promise<Game> {
    const res = await apiRequest<{ game: Game }>('/api/games', {
      method: 'POST',
      token,
      body: input,
    });
    return res.game;
  }

  async listGroups(token: string): Promise<Group[]> {
    const res = await apiRequest<{ groups: Group[] }>('/api/groups', { token });
    return res.groups;
  }

  async createGroup(token: string, input: CreateGroupInput): Promise<Group> {
    const res = await apiRequest<{ group: Group }>('/api/groups', {
      method: 'POST',
      token,
      body: input,
    });
    return res.group;
  }

  async renameGroup(
    token: string,
    groupId: string,
    name: string
  ): Promise<Group> {
    const res = await apiRequest<{ group: Group }>(
      `/api/groups/${encodeURIComponent(groupId)}`,
      {
        method: 'PATCH',
        token,
        body: { name },
      }
    );
    return res.group;
  }

  async promoteGroupAdmin(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group> {
    const res = await apiRequest<{ group: Group }>(
      `/api/groups/${encodeURIComponent(groupId)}/admins`,
      {
        method: 'POST',
        token,
        body: { targetUserId },
      }
    );
    return res.group;
  }

  async inviteGroupMembers(
    token: string,
    groupId: string,
    memberUsernames: string[]
  ): Promise<GroupInvitation[]> {
    const res = await apiRequest<{ invitations: GroupInvitation[] }>(
      `/api/groups/${encodeURIComponent(groupId)}/invitations`,
      {
        method: 'POST',
        token,
        body: { memberUsernames },
      }
    );
    return res.invitations;
  }

  async cancelGroupInvitation(
    token: string,
    groupId: string,
    invitationId: string
  ): Promise<void> {
    await apiRequest(
      `/api/groups/${encodeURIComponent(groupId)}/invitations/${encodeURIComponent(
        invitationId
      )}`,
      {
        method: 'DELETE',
        token,
      }
    );
  }

  async listMyInvitations(token: string): Promise<GroupInvitation[]> {
    const res = await apiRequest<{ invitations: GroupInvitation[] }>(
      '/api/invitations',
      { token }
    );
    return res.invitations;
  }

  async respondGroupInvitation(
    token: string,
    invitationId: string,
    decision: 'accept' | 'decline'
  ): Promise<{ group: Group | null }> {
    return apiRequest<{ group: Group | null }>(
      `/api/invitations/${encodeURIComponent(invitationId)}/respond`,
      {
        method: 'POST',
        token,
        body: { decision },
      }
    );
  }

  async removeGroupMember(
    token: string,
    groupId: string,
    targetUserId: string
  ): Promise<Group> {
    const res = await apiRequest<{ group: Group }>(
      `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(
        targetUserId
      )}`,
      {
        method: 'DELETE',
        token,
      }
    );
    return res.group;
  }

  async leaveGroup(token: string, groupId: string): Promise<void> {
    await apiRequest(`/api/groups/${encodeURIComponent(groupId)}/leave`, {
      method: 'POST',
      token,
    });
  }

  async getGroupSnapshot(
    token: string,
    groupId: string,
    seasonNumber?: number
  ): Promise<GroupSnapshot> {
    const query =
      seasonNumber && seasonNumber >= 1 ? `?season=${seasonNumber}` : '';
    return apiRequest<GroupSnapshot>(
      `/api/groups/${encodeURIComponent(groupId)}/snapshot${query}`,
      { token }
    );
  }

  async requestScoreEditPermission(
    token: string,
    groupId: string,
    note = ''
  ): Promise<ChatMessage> {
    const res = await apiRequest<{ message: ChatMessage }>(
      `/api/groups/${encodeURIComponent(groupId)}/score-requests`,
      {
        method: 'POST',
        token,
        body: { note },
      }
    );
    return res.message;
  }

  async respondScoreEditRequest(
    token: string,
    groupId: string,
    messageId: string,
    decision: 'approve' | 'reject' | 'revoke'
  ): Promise<void> {
    await apiRequest(
      `/api/groups/${encodeURIComponent(groupId)}/score-requests/${encodeURIComponent(
        messageId
      )}/respond`,
      {
        method: 'POST',
        token,
        body: { decision },
      }
    );
  }

  async awardPlacement(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    place: PodiumPlace
  ): Promise<ScoreEntry> {
    const res = await apiRequest<{ score: ScoreEntry }>(
      `/api/groups/${encodeURIComponent(groupId)}/scores/placement`,
      {
        method: 'POST',
        token,
        body: { gameId, targetUserId, place },
      }
    );
    return res.score;
  }

  async awardBatchPlacements(
    token: string,
    groupId: string,
    gameId: string,
    placements: DailyPlacementInput[]
  ): Promise<ScoreEntry[]> {
    const res = await apiRequest<{ scores: ScoreEntry[] }>(
      `/api/groups/${encodeURIComponent(groupId)}/scores/daily`,
      {
        method: 'POST',
        token,
        body: { gameId, placements },
      }
    );
    return res.scores;
  }

  async awardBatchTimes(
    token: string,
    groupId: string,
    gameId: string,
    entries: DailyTimeEntryInput[]
  ): Promise<ScoreEntry[]> {
    const res = await apiRequest<{ scores: ScoreEntry[] }>(
      `/api/groups/${encodeURIComponent(groupId)}/scores/times`,
      {
        method: 'POST',
        token,
        body: { gameId, entries },
      }
    );
    return res.scores;
  }

  async setScoreManual(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    points: number
  ): Promise<ScoreEntry> {
    const res = await apiRequest<{ score: ScoreEntry }>(
      `/api/groups/${encodeURIComponent(groupId)}/scores/manual`,
      {
        method: 'PUT',
        token,
        body: { gameId, targetUserId, points },
      }
    );
    return res.score;
  }

  async toggleReaction(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    emoji: string
  ): Promise<{ added: boolean }> {
    return apiRequest<{ added: boolean }>(
      `/api/groups/${encodeURIComponent(groupId)}/reactions/toggle`,
      {
        method: 'POST',
        token,
        body: { gameId, targetUserId, emoji },
      }
    );
  }

  async addComment(
    token: string,
    groupId: string,
    gameId: string,
    targetUserId: string,
    message: string
  ): Promise<ScoreComment> {
    const res = await apiRequest<{ comment: ScoreComment }>(
      `/api/groups/${encodeURIComponent(groupId)}/comments`,
      {
        method: 'POST',
        token,
        body: { gameId, targetUserId, message },
      }
    );
    return res.comment;
  }

  async sendChatMessage(
    token: string,
    groupId: string,
    message: string,
    asNotice = false
  ): Promise<ChatMessage> {
    const res = await apiRequest<{ message: ChatMessage }>(
      `/api/groups/${encodeURIComponent(groupId)}/messages`,
      {
        method: 'POST',
        token,
        body: { message, asNotice },
      }
    );
    return res.message;
  }

  async editChatMessage(
    token: string,
    groupId: string,
    messageId: string,
    newMessage: string
  ): Promise<ChatMessage> {
    const res = await apiRequest<{ message: ChatMessage }>(
      `/api/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(
        messageId
      )}`,
      {
        method: 'PATCH',
        token,
        body: { message: newMessage },
      }
    );
    return res.message;
  }

  async deleteChatMessage(
    token: string,
    groupId: string,
    messageId: string
  ): Promise<void> {
    await apiRequest(
      `/api/groups/${encodeURIComponent(groupId)}/messages/${encodeURIComponent(
        messageId
      )}`,
      {
        method: 'DELETE',
        token,
      }
    );
  }

  subscribeToUpdates(groupId: string | null, onChange: () => void): () => void {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        onChange();
      }
    }, 5000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        onChange();
      }
    };
    window.addEventListener('visibilitychange', handleVisibility);
    void groupId;

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('visibilitychange', handleVisibility);
    };
  }
}
