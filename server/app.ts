import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { AppError, LocalJsonStore } from './store';

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) return undefined;
  const parts = authHeader.split(' ');
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
    return parts[1];
  }
  return undefined;
}

export function createServerApp(store = new LocalJsonStore()) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  const wrap =
    (handler: (req: Request, res: Response) => void | Promise<void>) =>
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        await handler(req, res);
      } catch (err) {
        next(err);
      }
    };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'local' });
  });

  // ==================== AUTH ====================
  app.post(
    '/api/auth/register',
    wrap((req, res) => {
      const session = store.register({
        firstName: String(req.body?.firstName ?? ''),
        lastName: String(req.body?.lastName ?? ''),
        username: String(req.body?.username ?? ''),
        password: String(req.body?.password ?? ''),
      });
      res.status(201).json(session);
    })
  );

  app.post(
    '/api/auth/login',
    wrap((req, res) => {
      const session = store.login({
        username: String(req.body?.username ?? ''),
        password: String(req.body?.password ?? ''),
      });
      res.json(session);
    })
  );

  app.post(
    '/api/auth/logout',
    wrap((req, res) => {
      store.logout(extractBearerToken(req));
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/auth/me',
    wrap((req, res) => {
      const user = store.authenticateToken(extractBearerToken(req));
      res.json({ user });
    })
  );

  app.put(
    '/api/auth/profile',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const user = store.updateProfile(actor, {
        firstName: String(req.body?.firstName ?? ''),
        lastName: String(req.body?.lastName ?? ''),
        username: String(req.body?.username ?? ''),
      });
      res.json({ user });
    })
  );

  app.put(
    '/api/auth/password',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      store.changeOwnPassword(
        actor,
        String(req.body?.currentPassword ?? ''),
        String(req.body?.newPassword ?? '')
      );
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/auth/password-reset-requests',
    wrap((req, res) => {
      store.requestPasswordReset(
        String(req.body?.username ?? ''),
        String(req.body?.newPassword ?? '')
      );
      res.status(201).json({ ok: true });
    })
  );

  // ==================== USERS ====================
  app.post(
    '/api/users',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const user = store.adminCreateUser(actor, {
        firstName: String(req.body?.firstName ?? ''),
        lastName: String(req.body?.lastName ?? ''),
        username: String(req.body?.username ?? ''),
        password: String(req.body?.password ?? ''),
      });
      res.status(201).json({ user });
    })
  );

  app.get(
    '/api/admin/users',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      res.json({ users: store.adminListUsers(actor) });
    })
  );

  app.put(
    '/api/admin/users/:userId/password',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      store.adminResetUserPassword(
        actor,
        String(req.params.userId ?? ''),
        String(req.body?.newPassword ?? '')
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/admin/password-reset-requests',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      res.json({ requests: store.adminListPasswordResetRequests(actor) });
    })
  );

  app.post(
    '/api/admin/password-reset-requests/:requestId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const rawDecision = String(req.body?.decision ?? '');
      const decision = rawDecision === 'approve' ? 'approve' : 'reject';
      store.adminResolvePasswordResetRequest(
        actor,
        String(req.params.requestId ?? ''),
        decision
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/users/lookup',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const username = String(req.query.username ?? '');
      const user = store.lookupUserByUsername(actor, username);
      res.json({ user });
    })
  );

  app.get(
    '/api/users/search',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const q = String(req.query.q ?? '');
      const users = store.searchUsersByUsername(actor, q);
      res.json({ users });
    })
  );

  // ==================== SEASONS & GAMES ====================
  app.get(
    '/api/seasons',
    wrap((req, res) => {
      store.authenticateToken(extractBearerToken(req));
      res.json({ seasons: store.listSeasons() });
    })
  );

  app.post(
    '/api/seasons/end',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const season = store.endCurrentSeason(actor);
      res.json({ season, seasons: store.listSeasons() });
    })
  );

  app.put(
    '/api/seasons/current/deadline',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const raw = req.body?.scheduledEndDate;
      const season = store.setSeasonDeadline(
        actor,
        typeof raw === 'string' ? raw : null
      );
      res.json({ season, seasons: store.listSeasons() });
    })
  );

  app.get(
    '/api/games',
    wrap((req, res) => {
      store.authenticateToken(extractBearerToken(req));
      res.json({ games: store.listGames() });
    })
  );

  app.post(
    '/api/games',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const game = store.createGame(actor, {
        name: String(req.body?.name ?? ''),
        pointsPerWin: Number(req.body?.pointsPerWin ?? 1),
        iconUrl: String(req.body?.iconUrl ?? ''),
        accentColor: String(req.body?.accentColor ?? '#9CBCF8'),
      });
      res.status(201).json({ game });
    })
  );

  // ==================== GROUPS, INVITATIONS & MEMBERS ====================
  app.get(
    '/api/groups',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      res.json({ groups: store.listGroups(actor) });
    })
  );

  app.post(
    '/api/groups',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const memberUsernames = Array.isArray(req.body?.memberUsernames)
        ? req.body.memberUsernames.map(String)
        : [];
      const group = store.createGroup(actor, {
        name: String(req.body?.name ?? ''),
        memberUsernames,
      });
      res.status(201).json({ group });
    })
  );

  app.patch(
    '/api/groups/:groupId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const group = store.renameGroup(
        actor,
        String(req.params.groupId),
        String(req.body?.name ?? '')
      );
      res.json({ group });
    })
  );

  app.post(
    '/api/groups/:groupId/admins',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const group = store.promoteGroupAdmin(
        actor,
        String(req.params.groupId),
        String(req.body?.targetUserId ?? '')
      );
      res.json({ group });
    })
  );

  app.post(
    '/api/groups/:groupId/invitations',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const memberUsernames = Array.isArray(req.body?.memberUsernames)
        ? req.body.memberUsernames.map(String)
        : [];
      const invitations = store.inviteGroupMembers(
        actor,
        String(req.params.groupId),
        memberUsernames
      );
      res.status(201).json({ invitations });
    })
  );

  app.delete(
    '/api/groups/:groupId/invitations/:invitationId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      store.cancelGroupInvitation(
        actor,
        String(req.params.groupId),
        String(req.params.invitationId)
      );
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/invitations',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      res.json({ invitations: store.listMyPendingInvitations(actor) });
    })
  );

  app.post(
    '/api/invitations/:invitationId/respond',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const rawDecision = String(req.body?.decision ?? '');
      if (rawDecision !== 'accept' && rawDecision !== 'decline') {
        throw new AppError('Decisione invito non valida.', 400);
      }
      const result = store.respondGroupInvitation(
        actor,
        String(req.params.invitationId),
        rawDecision
      );
      res.json(result);
    })
  );

  app.delete(
    '/api/groups/:groupId/members/:userId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const group = store.removeGroupMember(
        actor,
        String(req.params.groupId),
        String(req.params.userId)
      );
      res.json({ group });
    })
  );

  app.post(
    '/api/groups/:groupId/leave',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      store.leaveGroup(actor, String(req.params.groupId));
      res.json({ ok: true });
    })
  );

  app.get(
    '/api/groups/:groupId/snapshot',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const rawSeason = req.query.season ? Number(req.query.season) : undefined;
      const seasonNumber =
        rawSeason && Number.isInteger(rawSeason) && rawSeason >= 1
          ? rawSeason
          : undefined;
      const snapshot = store.getGroupSnapshot(
        actor,
        String(req.params.groupId),
        seasonNumber
      );
      res.json(snapshot);
    })
  );

  // ==================== SCORE EDIT REQUESTS IN CHAT ====================
  app.post(
    '/api/groups/:groupId/score-requests',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const message = store.requestScoreEditPermission(
        actor,
        String(req.params.groupId),
        String(req.body?.note ?? '')
      );
      res.status(201).json({ message });
    })
  );

  app.post(
    '/api/groups/:groupId/score-requests/:messageId/respond',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const rawDecision = String(req.body?.decision ?? '');
      if (
        rawDecision !== 'approve' &&
        rawDecision !== 'reject' &&
        rawDecision !== 'revoke'
      ) {
        throw new AppError('Decisione non valida.', 400);
      }
      const result = store.respondScoreEditRequest(
        actor,
        String(req.params.groupId),
        String(req.params.messageId),
        rawDecision
      );
      res.json(result);
    })
  );

  // ==================== SCORES (PODIO 1°/2°/3° & PARIMERITO) ====================
  app.post(
    '/api/groups/:groupId/scores/placement',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const rawPlace = Number(req.body?.place);
      if (rawPlace !== 1 && rawPlace !== 2 && rawPlace !== 3) {
        throw new AppError('Piazzamento non valido.', 400);
      }
      const score = store.awardPlacement(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? ''),
        String(req.body?.targetUserId ?? ''),
        rawPlace
      );
      res.json({ score });
    })
  );

  app.post(
    '/api/groups/:groupId/scores/daily',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const placements = Array.isArray(req.body?.placements)
        ? req.body.placements.map((p: { userId?: unknown; place?: unknown }) => ({
            userId: String(p?.userId ?? ''),
            place: Number(p?.place) as 1 | 2 | 3,
          }))
        : [];
      const scores = store.awardBatchPlacements(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? ''),
        placements
      );
      res.json({ scores });
    })
  );

  app.post(
    '/api/groups/:groupId/scores/times',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const entries = Array.isArray(req.body?.entries)
        ? req.body.entries.map(
            (e: { userId?: unknown; timeSeconds?: unknown }) => ({
              userId: String(e?.userId ?? ''),
              timeSeconds: Number(e?.timeSeconds),
            })
          )
        : [];
      const scores = store.awardBatchTimes(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? ''),
        entries
      );
      res.json({ scores });
    })
  );

  app.put(
    '/api/groups/:groupId/scores/manual',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const score = store.setScoreManual(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? ''),
        String(req.body?.targetUserId ?? ''),
        Number(req.body?.points ?? 0)
      );
      res.json({ score });
    })
  );

  // ==================== REACTIONS & COMMENTS ====================
  app.post(
    '/api/groups/:groupId/reactions/toggle',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const result = store.toggleReaction(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? 'overall'),
        String(req.body?.targetUserId ?? ''),
        String(req.body?.emoji ?? '')
      );
      res.json(result);
    })
  );

  app.post(
    '/api/groups/:groupId/comments',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const comment = store.addComment(
        actor,
        String(req.params.groupId),
        String(req.body?.gameId ?? 'overall'),
        String(req.body?.targetUserId ?? ''),
        String(req.body?.message ?? '')
      );
      res.status(201).json({ comment });
    })
  );

  // ==================== TEXT-ONLY CHAT ====================
  app.post(
    '/api/groups/:groupId/messages',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const message = store.sendChatMessage(
        actor,
        String(req.params.groupId),
        String(req.body?.message ?? ''),
        Boolean(req.body?.asNotice)
      );
      res.status(201).json({ message });
    })
  );

  app.patch(
    '/api/groups/:groupId/messages/:messageId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      const message = store.editChatMessage(
        actor,
        String(req.params.groupId),
        String(req.params.messageId),
        String(req.body?.message ?? '')
      );
      res.json({ message });
    })
  );

  app.delete(
    '/api/groups/:groupId/messages/:messageId',
    wrap((req, res) => {
      const actor = store.authenticateToken(extractBearerToken(req));
      store.deleteChatMessage(
        actor,
        String(req.params.groupId),
        String(req.params.messageId)
      );
      res.json({ ok: true });
    })
  );

  // ==================== ERROR HANDLER ====================
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[LinkStory API Error]', err);
    res.status(500).json({ error: 'Errore interno del server.' });
  });

  return app;
}
