-- ============================================================================
-- LinkStory — LinkedIn PuzzleGames History
-- Schema PostgreSQL completo per Supabase (Piano Gratuito)
-- Include:
--   - Privacy totale sui gruppi (nemmeno l'Admin di sistema vede i gruppi)
--   - Ruolo Amministratore del gruppo (creatore) con aggiunta/rimozione membri
--   - Richiesta via chat e approvazione temporanea (15 min) per modifica punteggi
--   - Row Level Security (RLS), funzioni RPC sicure con RBAC, Realtime e seed
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABELLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON public.users (LOWER(username));

CREATE TABLE IF NOT EXISTS public.user_credentials (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  token TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions (user_id);

CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  new_password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_requests_status
  ON public.password_reset_requests (status, created_at DESC);

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  points_per_win INTEGER NOT NULL DEFAULT 1 CHECK (points_per_win >= 1 AND points_per_win <= 100),
  icon_url TEXT NOT NULL DEFAULT '/favicon.svg',
  accent_color TEXT NOT NULL DEFAULT '#9CBCF8',
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_games_name_lower
  ON public.games (LOWER(name));

CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.group_members (
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, user_id)
);

-- Migrazione idempotente per gruppi già esistenti su Supabase:
ALTER TABLE public.group_members ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE public.group_members gm
SET is_admin = TRUE
FROM public.groups g
WHERE gm.group_id = g.id AND gm.user_id = g.created_by AND gm.is_admin = FALSE;

CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON public.group_members (user_id);

-- Inviti pendenti ai gruppi (nessuna aggiunta diretta senza accettazione dell'invitato)
CREATE TABLE IF NOT EXISTS public.group_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  invited_by_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invitee_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_invitations_invitee
  ON public.group_invitations (invitee_user_id, status);
CREATE INDEX IF NOT EXISTS idx_group_invitations_group
  ON public.group_invitations (group_id, status);

-- Permessi temporanei concessi dall'Amministratore del gruppo per aggiornare i punteggi
CREATE TABLE IF NOT EXISTS public.group_score_grants (
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  granted_by UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_score_grants_expires
  ON public.group_score_grants (group_id, expires_at);

CREATE TABLE IF NOT EXISTS public.seasons (
  number INTEGER PRIMARY KEY CHECK (number >= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  scheduled_end_date DATE
);

ALTER TABLE public.seasons
  ADD COLUMN IF NOT EXISTS scheduled_end_date DATE;

INSERT INTO public.seasons (number, status)
VALUES (1, 'active')
ON CONFLICT (number) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  seconds INTEGER NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  thirds INTEGER NOT NULL DEFAULT 0 CHECK (thirds >= 0),
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, season_number, game_id, user_id)
);

-- Migrazione idempotente colonne podio e stagioni su scores
ALTER TABLE public.scores ADD COLUMN IF NOT EXISTS seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.scores ADD COLUMN IF NOT EXISTS thirds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.scores ADD COLUMN IF NOT EXISTS season_number INTEGER NOT NULL DEFAULT 1;

DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'scores'
      AND c.contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.scores DROP CONSTRAINT %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.scores
    ADD CONSTRAINT scores_group_season_game_user_key
    UNIQUE (group_id, season_number, game_id, user_id);
END $$;

CREATE INDEX IF NOT EXISTS idx_scores_group_id ON public.scores (group_id, season_number);
CREATE INDEX IF NOT EXISTS idx_scores_group_game ON public.scores (group_id, season_number, game_id);

-- Tracciamento 1° posti giornalieri e Bonus En Plein (+3 pt per 1° posto in tutti i giochi nello stesso giorno)
CREATE TABLE IF NOT EXISTS public.daily_first_places (
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  day_date DATE NOT NULL,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, season_number, day_date, game_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.daily_sweep_bonuses (
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  day_date DATE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  points INTEGER NOT NULL DEFAULT 3 CHECK (points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (group_id, season_number, day_date, user_id)
);

-- Snapshot cumulativo giornaliero per calcolare i giorni trascorsi al 1° posto (giorno gioco inizia alle 09:00 Europe/Rome)
CREATE TABLE IF NOT EXISTS public.daily_score_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  puzzle_day DATE NOT NULL,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, season_number, game_id, user_id, puzzle_day)
);

CREATE INDEX IF NOT EXISTS idx_daily_snapshots_lookup
  ON public.daily_score_snapshots (group_id, season_number, game_id, user_id, puzzle_day DESC);

CREATE TABLE IF NOT EXISTS public.score_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  game_id TEXT NOT NULL,
  target_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 8),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, season_number, game_id, target_user_id, user_id, emoji)
);

ALTER TABLE public.score_reactions ADD COLUMN IF NOT EXISTS season_number INTEGER NOT NULL DEFAULT 1;

DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'score_reactions'
      AND c.contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.score_reactions DROP CONSTRAINT %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.score_reactions
    ADD CONSTRAINT score_reactions_group_season_game_target_user_emoji_key
    UNIQUE (group_id, season_number, game_id, target_user_id, user_id, emoji);
END $$;

CREATE INDEX IF NOT EXISTS idx_score_reactions_group ON public.score_reactions (group_id, season_number);

CREATE TABLE IF NOT EXISTS public.score_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 1,
  game_id TEXT NOT NULL,
  target_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.score_comments ADD COLUMN IF NOT EXISTS season_number INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS idx_score_comments_group ON public.score_comments (group_id, season_number, created_at);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
  kind TEXT NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'score_request', 'score_notice', 'group_notice')),
  request_status TEXT CHECK (request_status IN ('pending', 'approved', 'rejected', 'revoked')),
  approved_until TIMESTAMPTZ,
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migrazione idempotente colonne e vincolo kind su chat_messages se tabella già esistente
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'text';
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS request_status TEXT;
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS approved_until TIMESTAMPTZ;
ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;

DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'chat_messages'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%kind%'
  LOOP
    EXECUTE format('ALTER TABLE public.chat_messages DROP CONSTRAINT %I', v_con.conname);
  END LOOP;

  ALTER TABLE public.chat_messages
    ADD CONSTRAINT chat_messages_kind_check
    CHECK (kind IN ('text', 'score_request', 'score_notice', 'group_notice'));
END $$;

CREATE INDEX IF NOT EXISTS idx_chat_messages_group ON public.chat_messages (group_id, created_at);

CREATE TABLE IF NOT EXISTS public.game_time_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  season_number INTEGER NOT NULL DEFAULT 2,
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  puzzle_day DATE NOT NULL,
  time_seconds INTEGER NOT NULL CHECK (time_seconds BETWEEN 1 AND 35999),
  effective_rank INTEGER NOT NULL CHECK (effective_rank >= 1),
  points_awarded INTEGER NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, season_number, game_id, user_id, puzzle_day)
);

CREATE INDEX IF NOT EXISTS idx_game_time_entries_group_season
  ON public.game_time_entries (group_id, season_number, game_id, puzzle_day);

-- ----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_score_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_first_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_sweep_bonuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_time_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "deny_direct_game_time_entries" ON public.game_time_entries;
CREATE POLICY "deny_direct_game_time_entries" ON public.game_time_entries FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "realtime_read_seasons" ON public.seasons;
CREATE POLICY "realtime_read_seasons" ON public.seasons FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "deny_direct_daily_first_places" ON public.daily_first_places;
CREATE POLICY "deny_direct_daily_first_places" ON public.daily_first_places FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_daily_sweep_bonuses" ON public.daily_sweep_bonuses;
CREATE POLICY "deny_direct_daily_sweep_bonuses" ON public.daily_sweep_bonuses FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_all_credentials" ON public.user_credentials;
CREATE POLICY "deny_all_credentials" ON public.user_credentials FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_all_sessions" ON public.user_sessions;
CREATE POLICY "deny_all_sessions" ON public.user_sessions FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_users" ON public.users;
CREATE POLICY "deny_direct_users" ON public.users FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_groups" ON public.groups;
CREATE POLICY "deny_direct_groups" ON public.groups FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_group_members" ON public.group_members;
CREATE POLICY "deny_direct_group_members" ON public.group_members FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_group_invitations" ON public.group_invitations;
CREATE POLICY "deny_direct_group_invitations" ON public.group_invitations FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "deny_direct_group_score_grants" ON public.group_score_grants;
CREATE POLICY "deny_direct_group_score_grants" ON public.group_score_grants FOR ALL USING (FALSE);

DROP POLICY IF EXISTS "realtime_read_games" ON public.games;
CREATE POLICY "realtime_read_games" ON public.games FOR SELECT USING (TRUE);

-- ----------------------------------------------------------------------------
-- 3. FUNZIONI HELPER INTERNE
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._ls_resolve_session(p_token TEXT)
RETURNS public.users
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
BEGIN
  IF p_token IS NULL OR trim(p_token) = '' THEN
    RAISE EXCEPTION 'Sessione non valida o scaduta. Effettua il login.';
  END IF;

  SELECT u.* INTO v_user
  FROM public.user_sessions s
  JOIN public.users u ON u.id = s.user_id
  WHERE s.token = p_token;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sessione non valida o scaduta. Effettua il login.';
  END IF;

  RETURN v_user;
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_require_group_member(
  p_actor public.users,
  p_group_id UUID
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_group public.groups;
BEGIN
  SELECT * INTO v_group FROM public.groups WHERE id = p_group_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gruppo non trovato.';
  END IF;

  -- Privacy assoluta: l'Admin di sistema NON ha accesso ai gruppi
  IF p_actor.role = 'admin' OR NOT EXISTS (
    SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = p_actor.id
  ) THEN
    RAISE EXCEPTION 'Non hai accesso a questo gruppo.';
  END IF;

  RETURN v_group;
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_is_group_admin(
  p_group_id UUID,
  p_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.group_id = p_group_id
      AND gm.user_id = p_user_id
      AND (gm.is_admin = TRUE OR g.created_by = p_user_id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_require_score_editor(
  p_actor public.users,
  p_group_id UUID
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_group public.groups := public._ls_require_group_member(p_actor, p_group_id);
BEGIN
  IF public._ls_is_group_admin(p_group_id, p_actor.id) THEN
    RETURN v_group;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_score_grants
    WHERE group_id = p_group_id
      AND user_id = p_actor.id
      AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Azione non consentita: solo l''amministratore del gruppo o un membro temporaneamente autorizzato può aggiornare i punteggi.';
  END IF;

  RETURN v_group;
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_validate_username(p_username TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_username, ''));
  v_letter_count INTEGER;
BEGIN
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Inserisci uno username.';
  END IF;
  IF v_clean ~ '\s' THEN
    RAISE EXCEPTION 'Lo username non può contenere spazi.';
  END IF;
  IF NOT (v_clean ~ '^[A-Za-z]') THEN
    RAISE EXCEPTION 'Lo username deve iniziare con una lettera (A-Z o a-z).';
  END IF;
  SELECT length(regexp_replace(v_clean, '[^A-Za-z]', '', 'g')) INTO v_letter_count;
  IF v_letter_count < 3 THEN
    RAISE EXCEPTION 'Lo username deve contenere almeno 3 lettere.';
  END IF;
  IF char_length(v_clean) > 40 THEN
    RAISE EXCEPTION 'Lo username non può superare i 40 caratteri.';
  END IF;
  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_sanitize_text(p_text TEXT, p_max_len INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_text, ''));
BEGIN
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Il messaggio non può essere vuoto.';
  END IF;
  IF v_clean ~* '^data:(image|audio|video|application)/' THEN
    RAISE EXCEPTION 'La chat accetta solo messaggi di testo. Allegati, foto, audio e video non sono consentiti.';
  END IF;
  v_clean := trim(regexp_replace(v_clean, '<[^>]*>', '', 'g'));
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Inserisci del testo valido (HTML non consentito).';
  END IF;
  IF char_length(v_clean) > p_max_len THEN
    RAISE EXCEPTION 'Il messaggio supera il limite consentito di % caratteri.', p_max_len;
  END IF;
  RETURN v_clean;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. FUNZIONI RPC PUBBLICHE
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.ls_register(
  p_first_name TEXT,
  p_last_name TEXT,
  p_username TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_first TEXT := trim(COALESCE(p_first_name, ''));
  v_last TEXT := trim(COALESCE(p_last_name, ''));
  v_username TEXT;
  v_user public.users;
  v_token TEXT;
BEGIN
  IF v_first = '' THEN RAISE EXCEPTION 'Inserisci il tuo Nome.'; END IF;
  IF v_last = '' THEN RAISE EXCEPTION 'Inserisci il tuo Cognome.'; END IF;
  v_username := public._ls_validate_username(p_username);

  IF p_password IS NULL OR char_length(p_password) < 6 THEN
    RAISE EXCEPTION 'La password deve contenere almeno 6 caratteri.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.users WHERE LOWER(username) = LOWER(v_username)) THEN
    RAISE EXCEPTION 'Lo username "%" è già occupato. Scegline un altro.', v_username;
  END IF;

  INSERT INTO public.users (first_name, last_name, username, role)
  VALUES (v_first, v_last, v_username, 'user')
  RETURNING * INTO v_user;

  INSERT INTO public.user_credentials (user_id, password_hash)
  VALUES (v_user.id, crypt(p_password, gen_salt('bf', 10)));

  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.user_sessions (token, user_id) VALUES (v_token, v_user.id);

  RETURN jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'firstName', v_user.first_name,
      'lastName', v_user.last_name,
      'username', v_user.username,
      'role', v_user.role,
      'createdAt', v_user.created_at
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_login(
  p_username TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users;
  v_hash TEXT;
  v_token TEXT;
BEGIN
  SELECT u.* INTO v_user
  FROM public.users u
  WHERE LOWER(u.username) = LOWER(trim(COALESCE(p_username, '')));

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Username o password non corretti.';
  END IF;

  SELECT c.password_hash INTO v_hash
  FROM public.user_credentials c
  WHERE c.user_id = v_user.id;

  IF NOT FOUND OR v_hash <> crypt(COALESCE(p_password, ''), v_hash) THEN
    RAISE EXCEPTION 'Username o password non corretti.';
  END IF;

  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.user_sessions (token, user_id) VALUES (v_token, v_user.id);

  RETURN jsonb_build_object(
    'token', v_token,
    'user', jsonb_build_object(
      'id', v_user.id,
      'firstName', v_user.first_name,
      'lastName', v_user.last_name,
      'username', v_user.username,
      'role', v_user.role,
      'createdAt', v_user.created_at
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_logout(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.user_sessions WHERE token = p_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_me(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user public.users := public._ls_resolve_session(p_token);
BEGIN
  RETURN jsonb_build_object(
    'id', v_user.id,
    'firstName', v_user.first_name,
    'lastName', v_user.last_name,
    'username', v_user.username,
    'role', v_user.role,
    'createdAt', v_user.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_update_profile(
  p_token TEXT,
  p_first_name TEXT,
  p_last_name TEXT,
  p_username TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_first TEXT := trim(COALESCE(p_first_name, ''));
  v_last TEXT := trim(COALESCE(p_last_name, ''));
  v_username TEXT;
  v_old_full TEXT;
  v_new_full TEXT;
  v_updated public.users;
BEGIN
  IF v_actor.role = 'admin' THEN
    RAISE EXCEPTION 'L''account Admin di sistema non può modificare il proprio profilo.';
  END IF;

  IF v_first = '' THEN RAISE EXCEPTION 'Inserisci il tuo Nome.'; END IF;
  IF v_last = '' THEN RAISE EXCEPTION 'Inserisci il tuo Cognome.'; END IF;
  IF char_length(v_first) > 60 OR char_length(v_last) > 60 THEN
    RAISE EXCEPTION 'Nome e Cognome non possono superare i 60 caratteri.';
  END IF;

  v_username := public._ls_validate_username(p_username);

  IF LOWER(v_username) = 'admin' THEN
    RAISE EXCEPTION 'Questo username è riservato al sistema.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.users
    WHERE LOWER(username) = LOWER(v_username) AND id <> v_actor.id
  ) THEN
    RAISE EXCEPTION 'Lo username "%" è già occupato. Scegline un altro.', v_username;
  END IF;

  v_old_full := trim(v_actor.first_name || ' ' || v_actor.last_name);
  v_new_full := trim(v_first || ' ' || v_last);

  UPDATE public.users
  SET first_name = v_first,
      last_name = v_last,
      username = v_username
  WHERE id = v_actor.id
  RETURNING * INTO v_updated;

  -- Allinea anche i testi storici degli avvisi punteggio nei gruppi dell'utente
  IF v_actor.username <> v_username THEN
    UPDATE public.chat_messages cm
    SET message = '@' || v_username || substring(cm.message FROM char_length(v_actor.username) + 2)
    WHERE cm.kind = 'score_notice'
      AND cm.user_id = v_actor.id
      AND cm.message LIKE '@' || v_actor.username || ' %';
  END IF;

  IF v_old_full <> v_new_full THEN
    UPDATE public.chat_messages cm
    SET message = replace(
      replace(
        cm.message,
        'ha modificato il punteggio di ' || v_old_full || ' (',
        'ha modificato il punteggio di ' || v_new_full || ' ('
      ),
      '🌟 Bonus En Plein! ' || v_old_full || ' è arrivato',
      '🌟 Bonus En Plein! ' || v_new_full || ' è arrivato'
    )
    WHERE cm.kind = 'score_notice'
      AND cm.group_id IN (
        SELECT gm.group_id FROM public.group_members gm WHERE gm.user_id = v_actor.id
      );
  END IF;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'firstName', v_updated.first_name,
    'lastName', v_updated.last_name,
    'username', v_updated.username,
    'role', v_updated.role,
    'createdAt', v_updated.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_change_own_password(
  p_token TEXT,
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_hash TEXT;
BEGIN
  SELECT password_hash INTO v_hash
  FROM public.user_credentials
  WHERE user_id = v_actor.id;

  IF v_hash IS NULL OR p_current_password IS NULL OR crypt(p_current_password, v_hash) <> v_hash THEN
    RAISE EXCEPTION 'La password attuale non è corretta.';
  END IF;

  IF p_new_password IS NULL OR char_length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'La password deve contenere almeno 6 caratteri.';
  END IF;

  UPDATE public.user_credentials
  SET password_hash = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = NOW()
  WHERE user_id = v_actor.id;

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_request_password_reset(
  p_username TEXT,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean TEXT := trim(COALESCE(p_username, ''));
  v_user public.users;
BEGIN
  IF v_clean = '' THEN
    RAISE EXCEPTION 'Inserisci il tuo username.';
  END IF;

  IF p_new_password IS NULL OR char_length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'La password deve contenere almeno 6 caratteri.';
  END IF;

  SELECT * INTO v_user
  FROM public.users
  WHERE role <> 'admin' AND LOWER(username) = LOWER(v_clean);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Nessun utente trovato con questo username.';
  END IF;

  DELETE FROM public.password_reset_requests
  WHERE user_id = v_user.id AND status = 'pending';

  INSERT INTO public.password_reset_requests (user_id, new_password_hash, status)
  VALUES (v_user.id, crypt(p_new_password, gen_salt('bf', 10)), 'pending');

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_admin_list_users(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', u.id,
          'firstName', u.first_name,
          'lastName', u.last_name,
          'username', u.username,
          'role', u.role,
          'createdAt', u.created_at
        ) ORDER BY LOWER(u.first_name), LOWER(u.last_name)
      )
      FROM public.users u
      WHERE u.role <> 'admin'
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_admin_reset_user_password(
  p_token TEXT,
  p_target_user_id UUID,
  p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_target public.users;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  IF p_new_password IS NULL OR char_length(p_new_password) < 6 THEN
    RAISE EXCEPTION 'La password deve contenere almeno 6 caratteri.';
  END IF;

  SELECT * INTO v_target
  FROM public.users
  WHERE id = p_target_user_id AND role <> 'admin';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Utente non trovato.';
  END IF;

  UPDATE public.user_credentials
  SET password_hash = crypt(p_new_password, gen_salt('bf', 10)),
      updated_at = NOW()
  WHERE user_id = v_target.id;

  DELETE FROM public.user_sessions WHERE user_id = v_target.id;
  DELETE FROM public.password_reset_requests WHERE user_id = v_target.id AND status = 'pending';

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_admin_list_password_reset_requests(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'userId', u.id,
          'username', u.username,
          'userFullName', trim(u.first_name || ' ' || u.last_name),
          'status', r.status,
          'createdAt', r.created_at
        ) ORDER BY r.created_at DESC
      )
      FROM public.password_reset_requests r
      JOIN public.users u ON u.id = r.user_id
      WHERE r.status = 'pending' AND u.role <> 'admin'
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_admin_resolve_password_reset_request(
  p_token TEXT,
  p_request_id UUID,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_req public.password_reset_requests;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  SELECT * INTO v_req
  FROM public.password_reset_requests
  WHERE id = p_request_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Richiesta non trovata o già gestita.';
  END IF;

  IF p_decision = 'approve' THEN
    UPDATE public.user_credentials
    SET password_hash = v_req.new_password_hash,
        updated_at = NOW()
    WHERE user_id = v_req.user_id;

    DELETE FROM public.user_sessions WHERE user_id = v_req.user_id;

    UPDATE public.password_reset_requests
    SET status = 'approved'
    WHERE id = v_req.id;
  ELSIF p_decision = 'reject' THEN
    UPDATE public.password_reset_requests
    SET status = 'rejected'
    WHERE id = v_req.id;
  ELSE
    RAISE EXCEPTION 'Decisione non valida.';
  END IF;

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_admin_create_user(
  p_token TEXT,
  p_first_name TEXT,
  p_last_name TEXT,
  p_username TEXT,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_first TEXT := trim(COALESCE(p_first_name, ''));
  v_last TEXT := trim(COALESCE(p_last_name, ''));
  v_username TEXT;
  v_user public.users;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  IF v_first = '' THEN RAISE EXCEPTION 'Inserisci il Nome.'; END IF;
  IF v_last = '' THEN RAISE EXCEPTION 'Inserisci il Cognome.'; END IF;
  v_username := public._ls_validate_username(p_username);

  IF p_password IS NULL OR char_length(p_password) < 6 THEN
    RAISE EXCEPTION 'La password deve contenere almeno 6 caratteri.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.users WHERE LOWER(username) = LOWER(v_username)) THEN
    RAISE EXCEPTION 'Lo username "%" è già occupato. Scegline un altro.', v_username;
  END IF;

  INSERT INTO public.users (first_name, last_name, username, role)
  VALUES (v_first, v_last, v_username, 'user')
  RETURNING * INTO v_user;

  INSERT INTO public.user_credentials (user_id, password_hash)
  VALUES (v_user.id, crypt(p_password, gen_salt('bf', 10)));

  RETURN jsonb_build_object(
    'id', v_user.id,
    'firstName', v_user.first_name,
    'lastName', v_user.last_name,
    'username', v_user.username,
    'role', v_user.role,
    'createdAt', v_user.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_lookup_user(p_token TEXT, p_username TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_user public.users;
BEGIN
  SELECT * INTO v_user
  FROM public.users
  WHERE role <> 'admin' AND LOWER(username) = LOWER(trim(COALESCE(p_username, '')));

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_user.id,
    'firstName', v_user.first_name,
    'lastName', v_user.last_name,
    'username', v_user.username,
    'role', v_user.role,
    'createdAt', v_user.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_search_users(p_token TEXT, p_query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_q TEXT := LOWER(trim(COALESCE(p_query, '')));
BEGIN
  IF v_q = '' THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', u.id,
          'firstName', u.first_name,
          'lastName', u.last_name,
          'username', u.username,
          'role', u.role,
          'createdAt', u.created_at
        )
      )
      FROM (
        SELECT *
        FROM public.users
        WHERE role <> 'admin'
          AND id <> v_actor.id
          AND (
            LOWER(username) LIKE '%' || v_q || '%'
            OR LOWER(first_name || ' ' || last_name) LIKE '%' || v_q || '%'
          )
        ORDER BY username ASC
        LIMIT 8
      ) u
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_list_seasons(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.seasons) THEN
    INSERT INTO public.seasons (number, status) VALUES (1, 'active') ON CONFLICT DO NOTHING;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'number', s.number,
          'status', s.status,
          'startedAt', s.started_at,
          'endedAt', s.ended_at,
          'scheduledEndDate', CASE
            WHEN s.scheduled_end_date IS NOT NULL THEN to_char(s.scheduled_end_date, 'YYYY-MM-DD')
            ELSE NULL
          END
        ) ORDER BY s.number ASC
      )
      FROM public.seasons s
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_current_season_number()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_num INTEGER;
BEGIN
  SELECT number INTO v_num
  FROM public.seasons
  WHERE status = 'active'
  ORDER BY number DESC
  LIMIT 1;

  IF v_num IS NULL THEN
    SELECT COALESCE(MAX(number), 0) + 1 INTO v_num FROM public.seasons;
    INSERT INTO public.seasons (number, status)
    VALUES (v_num, 'active')
    ON CONFLICT (number) DO UPDATE SET status = 'active';
  END IF;

  RETURN v_num;
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_end_season(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_curr INTEGER;
  v_next public.seasons;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  v_curr := public._ls_current_season_number();

  UPDATE public.seasons
  SET status = 'completed', ended_at = NOW()
  WHERE status = 'active';

  INSERT INTO public.seasons (number, status, started_at)
  VALUES (v_curr + 1, 'active', NOW())
  RETURNING * INTO v_next;

  DELETE FROM public.group_score_grants WHERE TRUE;

  RETURN jsonb_build_object(
    'number', v_next.number,
    'status', v_next.status,
    'startedAt', v_next.started_at,
    'endedAt', v_next.ended_at,
    'scheduledEndDate', CASE
      WHEN v_next.scheduled_end_date IS NOT NULL THEN to_char(v_next.scheduled_end_date, 'YYYY-MM-DD')
      ELSE NULL
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_set_season_deadline(
  p_token TEXT,
  p_scheduled_end_date TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_curr INTEGER;
  v_clean TEXT := NULLIF(btrim(COALESCE(p_scheduled_end_date, '')), '');
  v_date DATE;
  v_updated public.seasons;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  IF v_clean IS NOT NULL THEN
    IF v_clean !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Formato data non valido. Usa YYYY-MM-DD.';
    END IF;
    v_date := to_date(v_clean, 'YYYY-MM-DD');
  ELSE
    v_date := NULL;
  END IF;

  v_curr := public._ls_current_season_number();

  UPDATE public.seasons
  SET scheduled_end_date = v_date
  WHERE number = v_curr
  RETURNING * INTO v_updated;

  RETURN jsonb_build_object(
    'number', v_updated.number,
    'status', v_updated.status,
    'startedAt', v_updated.started_at,
    'endedAt', v_updated.ended_at,
    'scheduledEndDate', CASE
      WHEN v_updated.scheduled_end_date IS NOT NULL THEN to_char(v_updated.scheduled_end_date, 'YYYY-MM-DD')
      ELSE NULL
    END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_puzzle_day(
  p_ts TIMESTAMPTZ DEFAULT NOW()
)
RETURNS DATE
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT (p_ts AT TIME ZONE 'Europe/Rome' - INTERVAL '9 hours')::DATE;
$$;

CREATE OR REPLACE FUNCTION public._ls_check_and_award_daily_sweep(
  p_actor public.users,
  p_group_id UUID,
  p_season_number INTEGER,
  p_target public.users,
  p_game_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_today DATE := public._ls_puzzle_day(NOW());
  v_total_games INTEGER;
  v_won_today INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER INTO v_total_games FROM public.games;
  IF v_total_games <= 0 THEN
    RETURN;
  END IF;

  INSERT INTO public.daily_first_places (group_id, season_number, day_date, game_id, user_id)
  VALUES (p_group_id, p_season_number, v_today, p_game_id, p_target.id)
  ON CONFLICT DO NOTHING;

  IF EXISTS (
    SELECT 1 FROM public.daily_sweep_bonuses
    WHERE group_id = p_group_id
      AND season_number = p_season_number
      AND day_date = v_today
      AND user_id = p_target.id
  ) THEN
    RETURN;
  END IF;

  SELECT COUNT(DISTINCT d.game_id)::INTEGER INTO v_won_today
  FROM public.daily_first_places d
  JOIN public.games g ON g.id = d.game_id
  WHERE d.group_id = p_group_id
    AND d.season_number = p_season_number
    AND d.day_date = v_today
    AND d.user_id = p_target.id;

  IF v_won_today >= v_total_games THEN
    INSERT INTO public.daily_sweep_bonuses (group_id, season_number, day_date, user_id, points)
    VALUES (p_group_id, p_season_number, v_today, p_target.id, 3)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.chat_messages (group_id, user_id, message, kind)
    VALUES (
      p_group_id,
      p_actor.id,
      '🌟 Bonus En Plein! ' || trim(p_target.first_name || ' ' || p_target.last_name) ||
        ' è arrivato 1° in tutti i giochi di oggi e riceve +3 punti bonus!',
      'score_notice'
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_list_games(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', g.id,
          'slug', g.slug,
          'name', g.name,
          'pointsPerWin', g.points_per_win,
          'iconUrl', g.icon_url,
          'accentColor', g.accent_color,
          'sortOrder', g.sort_order,
          'createdAt', g.created_at
        ) ORDER BY g.sort_order ASC, g.created_at ASC
      )
      FROM public.games g
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_create_game(
  p_token TEXT,
  p_name TEXT,
  p_points_per_win INTEGER,
  p_icon_url TEXT,
  p_accent_color TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_slug TEXT;
  v_next_sort INTEGER;
  v_game public.games;
BEGIN
  IF v_actor.role <> 'admin' THEN
    RAISE EXCEPTION 'Spiacente, solo l''Admin ha accesso a questa funzione';
  END IF;

  IF v_name = '' OR char_length(v_name) > 50 THEN
    RAISE EXCEPTION 'Inserisci un nome valido per il gioco (max 50 caratteri).';
  END IF;

  IF p_points_per_win IS NULL OR p_points_per_win < 1 OR p_points_per_win > 100 THEN
    RAISE EXCEPTION 'I punti per vittoria devono essere un numero intero positivo (da 1 a 100).';
  END IF;

  IF EXISTS (SELECT 1 FROM public.games WHERE LOWER(name) = LOWER(v_name)) THEN
    RAISE EXCEPTION 'Il gioco "%" esiste già.', v_name;
  END IF;

  v_slug := regexp_replace(LOWER(v_name), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(BOTH '-' FROM v_slug);
  IF v_slug = '' THEN v_slug := 'game-' || extract(epoch from now())::bigint::text; END IF;

  SELECT COALESCE(MAX(sort_order), 0) + 1 INTO v_next_sort FROM public.games;

  INSERT INTO public.games (slug, name, points_per_win, icon_url, accent_color, sort_order)
  VALUES (
    v_slug,
    v_name,
    p_points_per_win,
    COALESCE(NULLIF(trim(p_icon_url), ''), '/favicon.svg'),
    COALESCE(NULLIF(trim(p_accent_color), ''), '#9CBCF8'),
    v_next_sort
  )
  RETURNING * INTO v_game;

  RETURN jsonb_build_object(
    'id', v_game.id,
    'slug', v_game.slug,
    'name', v_game.name,
    'pointsPerWin', v_game.points_per_win,
    'iconUrl', v_game.icon_url,
    'accentColor', v_game.accent_color,
    'sortOrder', v_game.sort_order,
    'createdAt', v_game.created_at
  );
END;
$$;

-- Elenco gruppi strettamente privato: l'Admin di sistema riceve sempre lista vuota
CREATE OR REPLACE FUNCTION public.ls_list_groups(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  IF v_actor.role = 'admin' THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', g.id,
          'name', g.name,
          'createdBy', g.created_by,
          'adminIds', COALESCE(
            (
              SELECT jsonb_agg(gm.user_id ORDER BY gm.joined_at ASC)
              FROM public.group_members gm
              WHERE gm.group_id = g.id AND (gm.is_admin = TRUE OR gm.user_id = g.created_by)
            ),
            jsonb_build_array(g.created_by)
          ),
          'createdAt', g.created_at,
          'memberIds', COALESCE(
            (SELECT jsonb_agg(gm.user_id ORDER BY gm.joined_at ASC) FROM public.group_members gm WHERE gm.group_id = g.id),
            '[]'::jsonb
          ),
          'members', COALESCE(
            (
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', u.id,
                  'firstName', u.first_name,
                  'lastName', u.last_name,
                  'username', u.username,
                  'role', u.role,
                  'createdAt', u.created_at
                ) ORDER BY gm.joined_at ASC
              )
              FROM public.group_members gm
              JOIN public.users u ON u.id = gm.user_id
              WHERE gm.group_id = g.id
            ),
            '[]'::jsonb
          )
        ) ORDER BY g.created_at ASC
      )
      FROM public.groups g
      WHERE EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = g.id AND gm.user_id = v_actor.id
      )
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_create_group(
  p_token TEXT,
  p_name TEXT,
  p_member_usernames TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_group public.groups;
  v_uname TEXT;
  v_member_id UUID;
BEGIN
  IF v_actor.role = 'admin' THEN
    RAISE EXCEPTION 'L''account Admin di sistema gestisce esclusivamente giochi e utenti globali, non i gruppi privati.';
  END IF;

  IF v_name = '' OR char_length(v_name) > 60 THEN
    RAISE EXCEPTION 'Inserisci un nome valido per il gruppo (max 60 caratteri).';
  END IF;

  -- Verifica preliminare username invitati
  IF p_member_usernames IS NOT NULL THEN
    FOREACH v_uname IN ARRAY p_member_usernames LOOP
      IF trim(COALESCE(v_uname, '')) <> '' THEN
        SELECT id INTO v_member_id
        FROM public.users
        WHERE role <> 'admin' AND LOWER(username) = LOWER(trim(v_uname));

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Username non trovato: %', trim(v_uname);
        END IF;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.groups (name, created_by)
  VALUES (v_name, v_actor.id)
  RETURNING * INTO v_group;

  -- Solo il creatore entra immediatamente nel gruppo come amministratore; gli altri ricevono invito pendente
  INSERT INTO public.group_members (group_id, user_id, is_admin)
  VALUES (v_group.id, v_actor.id, TRUE)
  ON CONFLICT (group_id, user_id) DO UPDATE SET is_admin = TRUE;

  IF p_member_usernames IS NOT NULL THEN
    FOREACH v_uname IN ARRAY p_member_usernames LOOP
      IF trim(COALESCE(v_uname, '')) <> '' THEN
        SELECT id INTO v_member_id
        FROM public.users
        WHERE role <> 'admin' AND LOWER(username) = LOWER(trim(v_uname));

        IF v_member_id <> v_actor.id AND NOT EXISTS (
          SELECT 1 FROM public.group_invitations
          WHERE group_id = v_group.id AND invitee_user_id = v_member_id AND status = 'pending'
        ) THEN
          INSERT INTO public.group_invitations (group_id, invited_by_user_id, invitee_user_id, status)
          VALUES (v_group.id, v_actor.id, v_member_id, 'pending');
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN (
    SELECT elem
    FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
    WHERE elem->>'id' = v_group.id::text
    LIMIT 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_rename_group(
  p_token TEXT,
  p_group_id UUID,
  p_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_name TEXT := trim(COALESCE(p_name, ''));
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può rinominare il gruppo.';
  END IF;

  IF v_name = '' OR char_length(v_name) > 60 THEN
    RAISE EXCEPTION 'Inserisci un nome valido per il gruppo (max 60 caratteri).';
  END IF;

  UPDATE public.groups SET name = v_name WHERE id = p_group_id;

  RETURN (
    SELECT elem
    FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
    WHERE elem->>'id' = p_group_id::text
    LIMIT 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_promote_group_admin(
  p_token TEXT,
  p_group_id UUID,
  p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può nominare altri amministratori.';
  END IF;

  UPDATE public.group_members
  SET is_admin = TRUE
  WHERE group_id = p_group_id AND user_id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Questo utente non fa parte del gruppo.';
  END IF;

  DELETE FROM public.group_score_grants
  WHERE group_id = p_group_id AND user_id = p_target_user_id;

  UPDATE public.chat_messages
  SET request_status = 'approved'
  WHERE group_id = p_group_id
    AND user_id = p_target_user_id
    AND kind = 'score_request'
    AND request_status = 'pending';

  RETURN (
    SELECT elem
    FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
    WHERE elem->>'id' = p_group_id::text
    LIMIT 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_invite_group_members(
  p_token TEXT,
  p_group_id UUID,
  p_member_usernames TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_uname TEXT;
  v_target public.users;
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può invitare partecipanti.';
  END IF;

  IF p_member_usernames IS NULL OR array_length(p_member_usernames, 1) IS NULL THEN
    RAISE EXCEPTION 'Inserisci almeno uno username da invitare.';
  END IF;

  FOREACH v_uname IN ARRAY p_member_usernames LOOP
    IF trim(COALESCE(v_uname, '')) <> '' THEN
      SELECT * INTO v_target
      FROM public.users
      WHERE role <> 'admin' AND LOWER(username) = LOWER(trim(v_uname));

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Username non trovato: %', trim(v_uname);
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = v_target.id
      ) THEN
        RAISE EXCEPTION '% fa già parte di questo gruppo.', trim(v_target.first_name || ' ' || v_target.last_name);
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.group_invitations
        WHERE group_id = p_group_id AND invitee_user_id = v_target.id AND status = 'pending'
      ) THEN
        INSERT INTO public.group_invitations (group_id, invited_by_user_id, invitee_user_id, status)
        VALUES (p_group_id, v_actor.id, v_target.id, 'pending');
      END IF;
    END IF;
  END LOOP;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'groupId', i.group_id,
          'groupName', v_group.name,
          'invitedByUserId', i.invited_by_user_id,
          'invitedByFullName', trim(u_from.first_name || ' ' || u_from.last_name),
          'invitedByUsername', u_from.username,
          'inviteeUserId', i.invitee_user_id,
          'inviteeFullName', trim(u_to.first_name || ' ' || u_to.last_name),
          'inviteeUsername', u_to.username,
          'status', i.status,
          'createdAt', i.created_at
        ) ORDER BY i.created_at DESC
      )
      FROM public.group_invitations i
      JOIN public.users u_from ON u_from.id = i.invited_by_user_id
      JOIN public.users u_to ON u_to.id = i.invitee_user_id
      WHERE i.group_id = p_group_id AND i.status = 'pending'
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_cancel_group_invitation(
  p_token TEXT,
  p_group_id UUID,
  p_invitation_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può annullare un invito.';
  END IF;

  DELETE FROM public.group_invitations
  WHERE id = p_invitation_id AND group_id = p_group_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invito non trovato o già gestito.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_list_my_invitations(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
BEGIN
  IF v_actor.role = 'admin' THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'groupId', i.group_id,
          'groupName', g.name,
          'invitedByUserId', i.invited_by_user_id,
          'invitedByFullName', trim(u_from.first_name || ' ' || u_from.last_name),
          'invitedByUsername', u_from.username,
          'inviteeUserId', i.invitee_user_id,
          'inviteeFullName', trim(v_actor.first_name || ' ' || v_actor.last_name),
          'inviteeUsername', v_actor.username,
          'status', i.status,
          'createdAt', i.created_at
        ) ORDER BY i.created_at DESC
      )
      FROM public.group_invitations i
      JOIN public.groups g ON g.id = i.group_id
      JOIN public.users u_from ON u_from.id = i.invited_by_user_id
      WHERE i.invitee_user_id = v_actor.id AND i.status = 'pending'
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_respond_group_invitation(
  p_token TEXT,
  p_invitation_id UUID,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_inv public.group_invitations;
BEGIN
  IF v_actor.role = 'admin' THEN
    RAISE EXCEPTION 'Operazione non consentita.';
  END IF;

  SELECT * INTO v_inv
  FROM public.group_invitations
  WHERE id = p_invitation_id AND invitee_user_id = v_actor.id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invito non trovato o già gestito.';
  END IF;

  IF p_decision = 'accept' THEN
    UPDATE public.group_invitations SET status = 'accepted' WHERE id = v_inv.id;
    INSERT INTO public.group_members (group_id, user_id)
    VALUES (v_inv.group_id, v_actor.id)
    ON CONFLICT DO NOTHING;

    RETURN jsonb_build_object(
      'group',
      (
        SELECT elem
        FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
        WHERE elem->>'id' = v_inv.group_id::text
        LIMIT 1
      )
    );
  ELSIF p_decision = 'decline' THEN
    UPDATE public.group_invitations SET status = 'declined' WHERE id = v_inv.id;
    RETURN jsonb_build_object('group', NULL);
  ELSE
    RAISE EXCEPTION 'Decisione invito non valida.';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_remove_group_member(
  p_token TEXT,
  p_group_id UUID,
  p_target_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può rimuovere partecipanti.';
  END IF;

  IF p_target_user_id = v_actor.id THEN
    RAISE EXCEPTION 'Non puoi rimuovere te stesso da qui: usa il pulsante "Abbandona gruppo".';
  END IF;

  IF p_target_user_id = v_group.created_by THEN
    RAISE EXCEPTION 'Non è possibile rimuovere il fondatore del gruppo.';
  END IF;

  DELETE FROM public.group_members
  WHERE group_id = p_group_id AND user_id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Questo utente non fa parte del gruppo.';
  END IF;

  DELETE FROM public.scores WHERE group_id = p_group_id AND user_id = p_target_user_id;
  DELETE FROM public.daily_first_places WHERE group_id = p_group_id AND user_id = p_target_user_id;
  DELETE FROM public.daily_sweep_bonuses WHERE group_id = p_group_id AND user_id = p_target_user_id;
  DELETE FROM public.group_score_grants WHERE group_id = p_group_id AND user_id = p_target_user_id;

  UPDATE public.chat_messages
  SET request_status = 'revoked'
  WHERE group_id = p_group_id
    AND user_id = p_target_user_id
    AND kind = 'score_request'
    AND request_status IN ('pending', 'approved');

  RETURN (
    SELECT elem
    FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
    WHERE elem->>'id' = p_group_id::text
    LIMIT 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_leave_group(p_token TEXT, p_group_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_next_owner UUID;
BEGIN
  DELETE FROM public.group_members
  WHERE group_id = p_group_id AND user_id = v_actor.id;

  DELETE FROM public.group_score_grants
  WHERE group_id = p_group_id AND user_id = v_actor.id;

  SELECT user_id INTO v_next_owner
  FROM public.group_members
  WHERE group_id = p_group_id
  ORDER BY is_admin DESC, joined_at ASC
  LIMIT 1;

  IF v_next_owner IS NULL THEN
    DELETE FROM public.groups WHERE id = p_group_id;
  ELSE
    -- Se non è rimasto alcun admin, promuove il membro più anziano
    IF NOT EXISTS (
      SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND is_admin = TRUE
    ) THEN
      UPDATE public.group_members
      SET is_admin = TRUE
      WHERE group_id = p_group_id AND user_id = v_next_owner;
    END IF;

    IF v_group.created_by = v_actor.id THEN
      UPDATE public.groups SET created_by = v_next_owner WHERE id = p_group_id;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_compute_days_first_by_scope(
  p_group_id UUID,
  p_season_number INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_season public.seasons;
  v_start_day DATE;
  v_end_day DATE;
  v_is_active BOOLEAN;
  v_result JSONB;
BEGIN
  SELECT * INTO v_season FROM public.seasons WHERE number = p_season_number;

  SELECT MIN(day_val) INTO v_start_day
  FROM (
    SELECT MIN(puzzle_day) AS day_val
    FROM public.daily_score_snapshots
    WHERE group_id = p_group_id AND season_number = p_season_number
    UNION ALL
    SELECT MIN(day_date) AS day_val
    FROM public.daily_sweep_bonuses
    WHERE group_id = p_group_id AND season_number = p_season_number
    UNION ALL
    SELECT MIN(public._ls_puzzle_day(updated_at)) AS day_val
    FROM public.scores
    WHERE group_id = p_group_id AND season_number = p_season_number AND points > 0
  ) t;

  IF v_start_day IS NULL THEN
    RETURN '{}'::jsonb;
  END IF;

  v_is_active := (v_season.status IS NULL OR v_season.status = 'active');
  v_end_day := CASE
    WHEN NOT v_is_active AND v_season.ended_at IS NOT NULL THEN
      GREATEST(v_start_day, public._ls_puzzle_day(v_season.ended_at))
    ELSE
      GREATEST(v_start_day, public._ls_puzzle_day(NOW()))
  END;

  WITH days AS (
    SELECT gs::date AS day
    FROM generate_series(v_start_day, v_end_day, '1 day'::interval) gs
  ),
  playable AS (
    SELECT gm.user_id
    FROM public.group_members gm
    JOIN public.users u ON u.id = gm.user_id
    WHERE gm.group_id = p_group_id AND u.role <> 'admin'
  ),
  game_daily AS (
    SELECT
      d.day,
      g.id AS game_id,
      p.user_id,
      CASE
        WHEN v_is_active AND d.day = v_end_day THEN
          COALESCE(
            (
              SELECT s.points
              FROM public.scores s
              WHERE s.group_id = p_group_id
                AND s.season_number = p_season_number
                AND s.game_id = g.id
                AND s.user_id = p.user_id
              LIMIT 1
            ),
            COALESCE(
              (
                SELECT ds.points
                FROM public.daily_score_snapshots ds
                WHERE ds.group_id = p_group_id
                  AND ds.season_number = p_season_number
                  AND ds.game_id = g.id
                  AND ds.user_id = p.user_id
                  AND ds.puzzle_day <= d.day
                ORDER BY ds.puzzle_day DESC
                LIMIT 1
              ),
              0
            )
          )
        ELSE
          COALESCE(
            (
              SELECT ds.points
              FROM public.daily_score_snapshots ds
              WHERE ds.group_id = p_group_id
                AND ds.season_number = p_season_number
                AND ds.game_id = g.id
                AND ds.user_id = p.user_id
                AND ds.puzzle_day <= d.day
              ORDER BY ds.puzzle_day DESC
              LIMIT 1
            ),
            0
          )
      END AS pts
    FROM days d
    CROSS JOIN public.games g
    CROSS JOIN playable p
  ),
  game_ranked AS (
    SELECT
      day,
      game_id,
      user_id,
      pts,
      RANK() OVER (PARTITION BY day, game_id ORDER BY pts DESC) AS rk
    FROM game_daily
  ),
  game_counts AS (
    SELECT game_id::text AS scope, user_id, COUNT(*)::integer AS cnt
    FROM game_ranked
    WHERE pts > 0 AND rk = 1
    GROUP BY game_id, user_id
  ),
  overall_daily AS (
    SELECT
      gd.day,
      gd.user_id,
      (
        SUM(gd.pts) + COALESCE(
          (
            SELECT SUM(b.points)
            FROM public.daily_sweep_bonuses b
            WHERE b.group_id = p_group_id
              AND b.season_number = p_season_number
              AND b.user_id = gd.user_id
              AND b.day_date <= gd.day
          ),
          0
        )
      )::integer AS total_pts
    FROM game_daily gd
    GROUP BY gd.day, gd.user_id
  ),
  overall_ranked AS (
    SELECT
      day,
      user_id,
      total_pts,
      RANK() OVER (PARTITION BY day ORDER BY total_pts DESC) AS rk
    FROM overall_daily
  ),
  overall_counts AS (
    SELECT 'overall'::text AS scope, user_id, COUNT(*)::integer AS cnt
    FROM overall_ranked
    WHERE total_pts > 0 AND rk = 1
    GROUP BY user_id
  ),
  all_counts AS (
    SELECT * FROM game_counts
    UNION ALL
    SELECT * FROM overall_counts
  ),
  scope_objs AS (
    SELECT scope, jsonb_object_agg(user_id::text, cnt) AS user_map
    FROM all_counts
    GROUP BY scope
  )
  SELECT COALESCE(jsonb_object_agg(scope, user_map), '{}'::jsonb)
  INTO v_result
  FROM scope_objs;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public._ls_compute_player_medals(
  p_group_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.seasons WHERE status = 'completed') THEN
    RETURN '{}'::jsonb;
  END IF;

  WITH completed_seasons AS (
    SELECT number AS season_number
    FROM public.seasons
    WHERE status = 'completed'
  ),
  playable AS (
    SELECT gm.user_id
    FROM public.group_members gm
    JOIN public.users u ON u.id = gm.user_id
    WHERE gm.group_id = p_group_id AND u.role <> 'admin'
  ),
  overall_totals AS (
    SELECT
      cs.season_number,
      p.user_id,
      (
        COALESCE(
          (
            SELECT SUM(GREATEST(s.points, 0))
            FROM public.scores s
            JOIN public.games g ON g.id = s.game_id
            WHERE s.group_id = p_group_id
              AND s.season_number = cs.season_number
              AND s.user_id = p.user_id
          ),
          0
        ) + COALESCE(
          (
            SELECT SUM(GREATEST(b.points, 0))
            FROM public.daily_sweep_bonuses b
            WHERE b.group_id = p_group_id
              AND b.season_number = cs.season_number
              AND b.user_id = p.user_id
          ),
          0
        )
      )::integer AS pts,
      COALESCE(
        (
          SELECT SUM(GREATEST(s.wins, 0))
          FROM public.scores s
          JOIN public.games g ON g.id = s.game_id
          WHERE s.group_id = p_group_id
            AND s.season_number = cs.season_number
            AND s.user_id = p.user_id
        ),
        0
      )::integer AS wins,
      COALESCE(
        (
          SELECT SUM(GREATEST(s.seconds, 0))
          FROM public.scores s
          JOIN public.games g ON g.id = s.game_id
          WHERE s.group_id = p_group_id
            AND s.season_number = cs.season_number
            AND s.user_id = p.user_id
        ),
        0
      )::integer AS seconds,
      COALESCE(
        (
          SELECT SUM(GREATEST(s.thirds, 0))
          FROM public.scores s
          JOIN public.games g ON g.id = s.game_id
          WHERE s.group_id = p_group_id
            AND s.season_number = cs.season_number
            AND s.user_id = p.user_id
        ),
        0
      )::integer AS thirds
    FROM completed_seasons cs
    CROSS JOIN playable p
  ),
  daily_game_deltas AS (
    SELECT
      ds.season_number,
      ds.game_id,
      ds.user_id,
      ds.puzzle_day,
      GREATEST(
        0,
        ds.points - COALESCE(
          LAG(ds.points) OVER (
            PARTITION BY ds.season_number, ds.game_id, ds.user_id
            ORDER BY ds.puzzle_day ASC
          ),
          0
        )
      )::integer AS delta
    FROM public.daily_score_snapshots ds
    JOIN completed_seasons cs ON cs.season_number = ds.season_number
    WHERE ds.group_id = p_group_id
  ),
  daily_overall_gains AS (
    SELECT
      season_number,
      user_id,
      puzzle_day,
      SUM(delta)::integer AS gain
    FROM (
      SELECT season_number, user_id, puzzle_day, delta FROM daily_game_deltas
      UNION ALL
      SELECT b.season_number, b.user_id, b.day_date AS puzzle_day, GREATEST(b.points, 0)::integer AS delta
      FROM public.daily_sweep_bonuses b
      JOIN completed_seasons cs ON cs.season_number = b.season_number
      WHERE b.group_id = p_group_id
    ) combined
    GROUP BY season_number, user_id, puzzle_day
  ),
  overall_h2h AS (
    SELECT
      a.season_number,
      a.user_id,
      COUNT(*)::integer AS h2h_wins
    FROM overall_totals a
    JOIN overall_totals b
      ON b.season_number = a.season_number
     AND b.pts = a.pts
     AND b.user_id <> a.user_id
    JOIN daily_overall_gains ga
      ON ga.season_number = a.season_number
     AND ga.user_id = a.user_id
    LEFT JOIN daily_overall_gains gb
      ON gb.season_number = b.season_number
     AND gb.user_id = b.user_id
     AND gb.puzzle_day = ga.puzzle_day
    WHERE a.pts > 0 AND ga.gain > COALESCE(gb.gain, 0)
    GROUP BY a.season_number, a.user_id
  ),
  overall_ranked AS (
    SELECT
      ot.season_number,
      ot.user_id,
      ot.pts,
      DENSE_RANK() OVER (
        PARTITION BY ot.season_number
        ORDER BY ot.pts DESC, COALESCE(oh.h2h_wins, 0) DESC, ot.wins DESC, ot.seconds DESC, ot.thirds DESC
      )::integer AS place
    FROM overall_totals ot
    LEFT JOIN overall_h2h oh
      ON oh.season_number = ot.season_number AND oh.user_id = ot.user_id
    WHERE ot.pts > 0
  ),
  overall_medals AS (
    SELECT
      user_id,
      0 AS sort_kind,
      place AS sort_place,
      season_number AS sort_season,
      0 AS sort_game,
      jsonb_build_object(
        'kind', 'overall',
        'place', place,
        'seasonNumber', season_number,
        'points', pts
      ) AS medal_json
    FROM overall_ranked
    WHERE place IN (1, 2, 3)
  ),
  days_first_per_season AS (
    SELECT
      cs.season_number,
      COALESCE(
        public._ls_compute_days_first_by_scope(p_group_id, cs.season_number)->'overall',
        '{}'::jsonb
      ) AS overall_map
    FROM completed_seasons cs
  ),
  days_first_totals AS (
    SELECT
      dfs.season_number,
      p.user_id,
      COALESCE((dfs.overall_map->>(p.user_id::text))::integer, 0) AS days_cnt
    FROM days_first_per_season dfs
    CROSS JOIN playable p
  ),
  days_first_ranked AS (
    SELECT
      season_number,
      user_id,
      days_cnt,
      DENSE_RANK() OVER (PARTITION BY season_number ORDER BY days_cnt DESC)::integer AS rk
    FROM days_first_totals
    WHERE days_cnt > 0
  ),
  most_days_medals AS (
    SELECT
      user_id,
      1 AS sort_kind,
      1 AS sort_place,
      season_number AS sort_season,
      0 AS sort_game,
      jsonb_build_object(
        'kind', 'most_days_first',
        'place', 1,
        'seasonNumber', season_number,
        'points', days_cnt,
        'daysFirst', days_cnt
      ) AS medal_json
    FROM days_first_ranked
    WHERE rk = 1
  ),
  game_totals AS (
    SELECT
      cs.season_number,
      g.id AS game_id,
      g.slug AS game_slug,
      g.name AS game_name,
      g.sort_order,
      p.user_id,
      s.points::integer AS pts,
      GREATEST(s.wins, 0)::integer AS wins,
      GREATEST(s.seconds, 0)::integer AS seconds,
      GREATEST(s.thirds, 0)::integer AS thirds
    FROM completed_seasons cs
    CROSS JOIN public.games g
    JOIN public.scores s
      ON s.group_id = p_group_id
     AND s.season_number = cs.season_number
     AND s.game_id = g.id
    JOIN playable p ON p.user_id = s.user_id
    WHERE s.points > 0
  ),
  game_h2h AS (
    SELECT
      a.season_number,
      a.game_id,
      a.user_id,
      COUNT(*)::integer AS h2h_wins
    FROM game_totals a
    JOIN game_totals b
      ON b.season_number = a.season_number
     AND b.game_id = a.game_id
     AND b.pts = a.pts
     AND b.user_id <> a.user_id
    JOIN daily_game_deltas ga
      ON ga.season_number = a.season_number
     AND ga.game_id = a.game_id
     AND ga.user_id = a.user_id
    LEFT JOIN daily_game_deltas gb
      ON gb.season_number = b.season_number
     AND gb.game_id = b.game_id
     AND gb.user_id = b.user_id
     AND gb.puzzle_day = ga.puzzle_day
    WHERE ga.delta > COALESCE(gb.delta, 0)
    GROUP BY a.season_number, a.game_id, a.user_id
  ),
  game_ranked AS (
    SELECT
      gt.season_number,
      gt.game_id,
      gt.game_slug,
      gt.game_name,
      gt.sort_order,
      gt.user_id,
      gt.pts,
      DENSE_RANK() OVER (
        PARTITION BY gt.season_number, gt.game_id
        ORDER BY gt.pts DESC, COALESCE(gh.h2h_wins, 0) DESC, gt.wins DESC, gt.seconds DESC, gt.thirds DESC
      )::integer AS place
    FROM game_totals gt
    LEFT JOIN game_h2h gh
      ON gh.season_number = gt.season_number
     AND gh.game_id = gt.game_id
     AND gh.user_id = gt.user_id
  ),
  game_medals AS (
    SELECT
      user_id,
      2 AS sort_kind,
      1 AS sort_place,
      season_number AS sort_season,
      sort_order AS sort_game,
      jsonb_build_object(
        'kind', 'game',
        'place', 1,
        'seasonNumber', season_number,
        'points', pts,
        'gameId', game_id,
        'gameSlug', game_slug,
        'gameName', game_name
      ) AS medal_json
    FROM game_ranked
    WHERE place = 1
  ),
  all_medals AS (
    SELECT * FROM overall_medals
    UNION ALL
    SELECT * FROM most_days_medals
    UNION ALL
    SELECT * FROM game_medals
  ),
  per_user AS (
    SELECT
      user_id,
      jsonb_agg(
        medal_json
        ORDER BY sort_kind ASC, sort_place ASC, sort_season ASC, sort_game ASC
      ) AS medals_arr
    FROM all_medals
    GROUP BY user_id
  )
  SELECT COALESCE(jsonb_object_agg(user_id::text, medals_arr), '{}'::jsonb)
  INTO v_result
  FROM per_user;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$$;

DROP FUNCTION IF EXISTS public.ls_get_group_snapshot(TEXT, UUID);

CREATE OR REPLACE FUNCTION public.ls_get_group_snapshot(
  p_token TEXT,
  p_group_id UUID,
  p_season_number INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_current_season INTEGER := public._ls_current_season_number();
  v_target_season INTEGER;
  v_group_json JSONB;
BEGIN
  IF p_season_number IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.seasons WHERE number = p_season_number
  ) THEN
    v_target_season := p_season_number;
  ELSE
    v_target_season := v_current_season;
  END IF;

  SELECT elem INTO v_group_json
  FROM jsonb_array_elements(public.ls_list_groups(p_token)) elem
  WHERE elem->>'id' = p_group_id::text
  LIMIT 1;

  RETURN jsonb_build_object(
    'group', v_group_json,
    'seasonNumber', v_target_season,
    'currentSeasonNumber', v_current_season,
    'scores', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', s.id,
            'groupId', s.group_id,
            'seasonNumber', s.season_number,
            'gameId', s.game_id,
            'userId', s.user_id,
            'wins', s.wins,
            'seconds', s.seconds,
            'thirds', s.thirds,
            'points', s.points,
            'updatedAt', s.updated_at
          )
        )
        FROM public.scores s
        WHERE s.group_id = p_group_id AND s.season_number = v_target_season
      ),
      '[]'::jsonb
    ),
    'bonusScores', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'groupId', b.group_id,
            'seasonNumber', b.season_number,
            'userId', b.user_id,
            'sweepsCount', b.sweeps_count,
            'bonusPoints', b.bonus_points
          )
        )
        FROM (
          SELECT
            group_id,
            season_number,
            user_id,
            COUNT(*)::INTEGER AS sweeps_count,
            SUM(points)::INTEGER AS bonus_points
          FROM public.daily_sweep_bonuses
          WHERE group_id = p_group_id AND season_number = v_target_season
          GROUP BY group_id, season_number, user_id
        ) b
      ),
      '[]'::jsonb
    ),
    'reactions', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'groupId', r.group_id,
            'seasonNumber', r.season_number,
            'gameId', r.game_id,
            'targetUserId', r.target_user_id,
            'userId', r.user_id,
            'userFullName', trim(u.first_name || ' ' || u.last_name),
            'emoji', r.emoji,
            'createdAt', r.created_at
          ) ORDER BY r.created_at ASC
        )
        FROM public.score_reactions r
        JOIN public.users u ON u.id = r.user_id
        WHERE r.group_id = p_group_id AND r.season_number = v_target_season
      ),
      '[]'::jsonb
    ),
    'comments', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'groupId', c.group_id,
            'seasonNumber', c.season_number,
            'gameId', c.game_id,
            'targetUserId', c.target_user_id,
            'userId', c.user_id,
            'userFullName', trim(u.first_name || ' ' || u.last_name),
            'message', c.message,
            'createdAt', c.created_at
          ) ORDER BY c.created_at ASC
        )
        FROM public.score_comments c
        JOIN public.users u ON u.id = c.user_id
        WHERE c.group_id = p_group_id AND c.season_number = v_target_season
      ),
      '[]'::jsonb
    ),
    'messages', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', m.id,
            'groupId', m.group_id,
            'userId', m.user_id,
            'username', u.username,
            'userFullName', trim(u.first_name || ' ' || u.last_name),
            'message', m.message,
            'kind', m.kind,
            'requestStatus', m.request_status,
            'approvedUntil', m.approved_until,
            'editedAt', m.edited_at,
            'createdAt', m.created_at
          ) ORDER BY m.created_at ASC
        )
        FROM public.chat_messages m
        JOIN public.users u ON u.id = m.user_id
        WHERE m.group_id = p_group_id
      ),
      '[]'::jsonb
    ),
    'scoreGrants', CASE
      WHEN v_target_season = v_current_season THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'groupId', sg.group_id,
              'userId', sg.user_id,
              'grantedBy', sg.granted_by,
              'expiresAt', sg.expires_at
            )
          )
          FROM public.group_score_grants sg
          WHERE sg.group_id = p_group_id AND sg.expires_at > NOW()
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END,
    'pendingGroupInvitations', CASE
      WHEN public._ls_is_group_admin(p_group_id, v_actor.id) THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'groupId', i.group_id,
              'groupName', v_group.name,
              'invitedByUserId', i.invited_by_user_id,
              'invitedByFullName', trim(u_from.first_name || ' ' || u_from.last_name),
              'invitedByUsername', u_from.username,
              'inviteeUserId', i.invitee_user_id,
              'inviteeFullName', trim(u_to.first_name || ' ' || u_to.last_name),
              'inviteeUsername', u_to.username,
              'status', i.status,
              'createdAt', i.created_at
            ) ORDER BY i.created_at DESC
          )
          FROM public.group_invitations i
          JOIN public.users u_from ON u_from.id = i.invited_by_user_id
          JOIN public.users u_to ON u_to.id = i.invitee_user_id
          WHERE i.group_id = p_group_id AND i.status = 'pending'
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END,
    'daysFirstByScope', public._ls_compute_days_first_by_scope(p_group_id, v_target_season),
    'playerMedals', public._ls_compute_player_medals(p_group_id),
    'dailySnapshots', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'gameId', ds.game_id,
            'userId', ds.user_id,
            'puzzleDay', to_char(ds.puzzle_day, 'YYYY-MM-DD'),
            'points', ds.points
          ) ORDER BY ds.puzzle_day ASC
        )
        FROM public.daily_score_snapshots ds
        WHERE ds.group_id = p_group_id AND ds.season_number = v_target_season
      ),
      '[]'::jsonb
    ),
    'dailyBonusDates', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'userId', b.user_id,
            'puzzleDay', to_char(b.day_date, 'YYYY-MM-DD'),
            'points', b.points
          ) ORDER BY b.day_date ASC
        )
        FROM public.daily_sweep_bonuses b
        WHERE b.group_id = p_group_id AND b.season_number = v_target_season
      ),
      '[]'::jsonb
    ),
    'timeEntries', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', t.id,
            'groupId', t.group_id,
            'seasonNumber', t.season_number,
            'gameId', t.game_id,
            'userId', t.user_id,
            'puzzleDay', to_char(t.puzzle_day, 'YYYY-MM-DD'),
            'timeSeconds', t.time_seconds,
            'effectiveRank', t.effective_rank,
            'pointsAwarded', t.points_awarded,
            'createdAt', t.created_at
          ) ORDER BY t.created_at ASC
        )
        FROM public.game_time_entries t
        WHERE t.group_id = p_group_id AND t.season_number = v_target_season
      ),
      '[]'::jsonb
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_request_score_edit(
  p_token TEXT,
  p_group_id UUID,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_text TEXT := 'Richiedo il permesso temporaneo di aggiornare i punteggi del gruppo.';
  v_row public.chat_messages;
BEGIN
  IF public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Sei già amministratore del gruppo: puoi modificare i punteggi direttamente.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_score_grants
    WHERE group_id = p_group_id AND user_id = v_actor.id AND expires_at > NOW()
  ) THEN
    RAISE EXCEPTION 'Hai già il permesso temporaneo attivo per aggiornare i punteggi.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.chat_messages
    WHERE group_id = p_group_id
      AND user_id = v_actor.id
      AND kind = 'score_request'
      AND request_status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Hai già una richiesta in attesa di approvazione dall''amministratore del gruppo.';
  END IF;

  IF trim(COALESCE(p_note, '')) <> '' THEN
    v_text := public._ls_sanitize_text(p_note, 240);
  END IF;

  INSERT INTO public.chat_messages (group_id, user_id, message, kind, request_status)
  VALUES (p_group_id, v_actor.id, v_text, 'score_request', 'pending')
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'groupId', v_row.group_id,
    'userId', v_row.user_id,
    'username', v_actor.username,
    'userFullName', trim(v_actor.first_name || ' ' || v_actor.last_name),
    'message', v_row.message,
    'kind', v_row.kind,
    'requestStatus', v_row.request_status,
    'approvedUntil', v_row.approved_until,
    'editedAt', v_row.edited_at,
    'createdAt', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_respond_score_request(
  p_token TEXT,
  p_group_id UUID,
  p_message_id UUID,
  p_decision TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_msg public.chat_messages;
  v_expires TIMESTAMPTZ;
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può gestire i permessi.';
  END IF;

  SELECT * INTO v_msg
  FROM public.chat_messages
  WHERE id = p_message_id AND group_id = p_group_id AND kind = 'score_request';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Richiesta non trovata nella chat del gruppo.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = v_msg.user_id
  ) THEN
    RAISE EXCEPTION 'L''utente che ha inviato la richiesta non fa più parte del gruppo.';
  END IF;

  IF p_decision = 'approve' THEN
    IF v_msg.request_status <> 'pending' THEN
      RAISE EXCEPTION 'Questa richiesta è già stata gestita.';
    END IF;
    v_expires := NOW() + INTERVAL '15 minutes';

    UPDATE public.chat_messages
    SET request_status = 'approved', approved_until = v_expires
    WHERE id = v_msg.id
    RETURNING * INTO v_msg;

    INSERT INTO public.group_score_grants (group_id, user_id, granted_by, expires_at)
    VALUES (p_group_id, v_msg.user_id, v_actor.id, v_expires)
    ON CONFLICT (group_id, user_id)
    DO UPDATE SET granted_by = EXCLUDED.granted_by, expires_at = EXCLUDED.expires_at;

  ELSIF p_decision = 'reject' THEN
    IF v_msg.request_status <> 'pending' THEN
      RAISE EXCEPTION 'Questa richiesta è già stata gestita.';
    END IF;
    UPDATE public.chat_messages
    SET request_status = 'rejected'
    WHERE id = v_msg.id
    RETURNING * INTO v_msg;

  ELSIF p_decision = 'revoke' THEN
    UPDATE public.chat_messages
    SET request_status = 'revoked'
    WHERE id = v_msg.id
    RETURNING * INTO v_msg;

    DELETE FROM public.group_score_grants
    WHERE group_id = p_group_id AND user_id = v_msg.user_id;
  ELSE
    RAISE EXCEPTION 'Decisione non valida.';
  END IF;

  RETURN jsonb_build_object('ok', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_award_placement(
  p_token TEXT,
  p_group_id UUID,
  p_game_id UUID,
  p_target_user_id UUID,
  p_place INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_score_editor(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_game public.games;
  v_target public.users;
  v_score public.scores;
  v_old_points INTEGER := 0;
  v_earned INTEGER;
  v_add_w INTEGER := 0;
  v_add_s INTEGER := 0;
  v_add_t INTEGER := 0;
BEGIN
  IF p_place NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Piazzamento non valido (scegli 1°, 2° o 3° posto).';
  END IF;

  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Gioco non trovato.'; END IF;

  SELECT u.* INTO v_target
  FROM public.group_members gm
  JOIN public.users u ON u.id = gm.user_id
  WHERE gm.group_id = p_group_id AND gm.user_id = p_target_user_id AND u.role <> 'admin';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Giocatore non presente nel gruppo selezionato.';
  END IF;

  SELECT COALESCE(points, 0) INTO v_old_points
  FROM public.scores
  WHERE group_id = p_group_id
    AND season_number = v_season
    AND game_id = p_game_id
    AND user_id = p_target_user_id;
  IF NOT FOUND THEN v_old_points := 0; END IF;

  IF p_place = 1 THEN
    v_earned := 3 * v_game.points_per_win;
    v_add_w := 1;
  ELSIF p_place = 2 THEN
    v_earned := 2 * v_game.points_per_win;
    v_add_s := 1;
  ELSE
    v_earned := 1 * v_game.points_per_win;
    v_add_t := 1;
  END IF;

  INSERT INTO public.scores (group_id, season_number, game_id, user_id, wins, seconds, thirds, points, updated_at)
  VALUES (p_group_id, v_season, p_game_id, p_target_user_id, v_add_w, v_add_s, v_add_t, v_earned, NOW())
  ON CONFLICT (group_id, season_number, game_id, user_id)
  DO UPDATE SET
    wins = public.scores.wins + v_add_w,
    seconds = public.scores.seconds + v_add_s,
    thirds = public.scores.thirds + v_add_t,
    points = public.scores.points + v_earned,
    updated_at = NOW()
  RETURNING * INTO v_score;

  IF v_old_points <> v_score.points THEN
    INSERT INTO public.chat_messages (group_id, user_id, message, kind)
    VALUES (
      p_group_id,
      v_actor.id,
      '@' || v_actor.username || ' ha modificato il punteggio di ' ||
        trim(v_target.first_name || ' ' || v_target.last_name) ||
        ' (' || v_game.name || ') da ' || v_old_points || ' a ' || v_score.points,
      'score_notice'
    );

    DELETE FROM public.score_reactions
    WHERE group_id = p_group_id
      AND season_number = v_season
      AND target_user_id = p_target_user_id
      AND game_id IN (p_game_id::text, 'overall');
  END IF;

  INSERT INTO public.daily_score_snapshots (group_id, season_number, game_id, user_id, puzzle_day, points, updated_at)
  VALUES (p_group_id, v_season, p_game_id, p_target_user_id, public._ls_puzzle_day(NOW()), v_score.points, NOW())
  ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
  DO UPDATE SET points = EXCLUDED.points, updated_at = NOW();

  IF p_place = 1 THEN
    PERFORM public._ls_check_and_award_daily_sweep(v_actor, p_group_id, v_season, v_target, p_game_id);
  END IF;

  RETURN jsonb_build_object(
    'id', v_score.id,
    'groupId', v_score.group_id,
    'seasonNumber', v_score.season_number,
    'gameId', v_score.game_id,
    'userId', v_score.user_id,
    'wins', v_score.wins,
    'seconds', v_score.seconds,
    'thirds', v_score.thirds,
    'points', v_score.points,
    'updatedAt', v_score.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_award_batch_placements(
  p_token TEXT,
  p_group_id UUID,
  p_game_id UUID,
  p_placements JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_score_editor(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_game public.games;
  v_target public.users;
  v_score public.scores;
  v_old_points INTEGER;
  v_rec RECORD;
  v_effective_rank INTEGER;
  v_earned INTEGER;
  v_add_w INTEGER;
  v_add_s INTEGER;
  v_add_t INTEGER;
BEGIN
  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Gioco non trovato.'; END IF;

  IF p_placements IS NULL OR jsonb_typeof(p_placements) <> 'array' OR jsonb_array_length(p_placements) = 0 THEN
    RAISE EXCEPTION 'Seleziona almeno un piazzamento sul podio.';
  END IF;

  FOR v_rec IN
    WITH dedup AS (
      SELECT DISTINCT ON ((elem->>'userId')::UUID)
        (elem->>'userId')::UUID AS user_id,
        (elem->>'place')::INTEGER AS chosen_place
      FROM jsonb_array_elements(p_placements) elem
      WHERE (elem->>'place')::INTEGER IN (1, 2, 3)
    )
    SELECT
      d.user_id,
      d.chosen_place,
      CASE
        WHEN EXISTS (SELECT 1 FROM dedup WHERE chosen_place = 1)
          THEN DENSE_RANK() OVER (ORDER BY d.chosen_place ASC)::INTEGER
        ELSE d.chosen_place
      END AS effective_rank
    FROM dedup d
  LOOP
    SELECT u.* INTO v_target
    FROM public.group_members gm
    JOIN public.users u ON u.id = gm.user_id
    WHERE gm.group_id = p_group_id AND gm.user_id = v_rec.user_id AND u.role <> 'admin';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Uno dei giocatori selezionati non fa parte del gruppo.';
    END IF;

    v_effective_rank := v_rec.effective_rank;
    IF v_effective_rank = 1 THEN
      v_earned := 3 * v_game.points_per_win;
      v_add_w := 1; v_add_s := 0; v_add_t := 0;
    ELSIF v_effective_rank = 2 THEN
      v_earned := 2 * v_game.points_per_win;
      v_add_w := 0; v_add_s := 1; v_add_t := 0;
    ELSIF v_effective_rank = 3 THEN
      v_earned := 1 * v_game.points_per_win;
      v_add_w := 0; v_add_s := 0; v_add_t := 1;
    ELSE
      v_earned := 0;
    END IF;

    IF v_earned > 0 THEN
      SELECT COALESCE(points, 0) INTO v_old_points
      FROM public.scores
      WHERE group_id = p_group_id
        AND season_number = v_season
        AND game_id = p_game_id
        AND user_id = v_rec.user_id;
      IF NOT FOUND THEN v_old_points := 0; END IF;

      INSERT INTO public.scores (group_id, season_number, game_id, user_id, wins, seconds, thirds, points, updated_at)
      VALUES (p_group_id, v_season, p_game_id, v_rec.user_id, v_add_w, v_add_s, v_add_t, v_earned, NOW())
      ON CONFLICT (group_id, season_number, game_id, user_id)
      DO UPDATE SET
        wins = public.scores.wins + v_add_w,
        seconds = public.scores.seconds + v_add_s,
        thirds = public.scores.thirds + v_add_t,
        points = public.scores.points + v_earned,
        updated_at = NOW()
      RETURNING * INTO v_score;

      IF v_old_points <> v_score.points THEN
        INSERT INTO public.chat_messages (group_id, user_id, message, kind)
        VALUES (
          p_group_id,
          v_actor.id,
          '@' || v_actor.username || ' ha modificato il punteggio di ' ||
            trim(v_target.first_name || ' ' || v_target.last_name) ||
            ' (' || v_game.name || ') da ' || v_old_points || ' a ' || v_score.points,
          'score_notice'
        );

        DELETE FROM public.score_reactions
        WHERE group_id = p_group_id
          AND season_number = v_season
          AND target_user_id = v_rec.user_id
          AND game_id IN (p_game_id::text, 'overall');
      END IF;

      INSERT INTO public.daily_score_snapshots (group_id, season_number, game_id, user_id, puzzle_day, points, updated_at)
      VALUES (p_group_id, v_season, p_game_id, v_rec.user_id, public._ls_puzzle_day(NOW()), v_score.points, NOW())
      ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
      DO UPDATE SET points = EXCLUDED.points, updated_at = NOW();

      IF v_effective_rank = 1 THEN
        PERFORM public._ls_check_and_award_daily_sweep(v_actor, p_group_id, v_season, v_target, p_game_id);
      END IF;
    END IF;
  END LOOP;

  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'groupId', s.group_id,
          'seasonNumber', s.season_number,
          'gameId', s.game_id,
          'userId', s.user_id,
          'wins', s.wins,
          'seconds', s.seconds,
          'thirds', s.thirds,
          'points', s.points,
          'updatedAt', s.updated_at
        )
      ),
      '[]'::jsonb
    )
    FROM public.scores s
    WHERE s.group_id = p_group_id AND s.season_number = v_season AND s.game_id = p_game_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_award_batch_times(
  p_token TEXT,
  p_group_id UUID,
  p_game_id UUID,
  p_entries JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_score_editor(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_today DATE := public._ls_puzzle_day(NOW());
  v_game public.games;
  v_target public.users;
  v_score public.scores;
  v_old_points INTEGER;
  v_rec RECORD;
  v_earned INTEGER;
  v_add_w INTEGER;
  v_add_s INTEGER;
  v_add_t INTEGER;
  v_summary TEXT := '';
  v_time_label TEXT;
BEGIN
  IF v_season < 2 THEN
    RAISE EXCEPTION 'L''assegnazione tramite tempi è attiva dalla Stagione 2 in poi.';
  END IF;

  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Gioco non trovato.'; END IF;

  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' OR jsonb_array_length(p_entries) = 0 THEN
    RAISE EXCEPTION 'Inserisci almeno un tempo valido.';
  END IF;

  FOR v_rec IN
    WITH raw_items AS (
      SELECT
        (elem->>'userId')::uuid AS user_id,
        (elem->>'timeSeconds')::integer AS time_seconds,
        ord
      FROM jsonb_array_elements(p_entries) WITH ORDINALITY AS t(elem, ord)
    ),
    dedup AS (
      SELECT DISTINCT ON (user_id)
        user_id,
        time_seconds
      FROM raw_items
      ORDER BY user_id, ord DESC
    ),
    ranked AS (
      SELECT
        user_id,
        time_seconds,
        DENSE_RANK() OVER (ORDER BY time_seconds ASC)::integer AS effective_rank
      FROM dedup
    )
    SELECT * FROM ranked ORDER BY time_seconds ASC, user_id ASC
  LOOP
    IF v_rec.time_seconds IS NULL OR v_rec.time_seconds < 1 OR v_rec.time_seconds > 35999 THEN
      RAISE EXCEPTION 'Ogni tempo deve essere un valore valido in minuti e secondi (almeno 0:01).';
    END IF;

    SELECT u.* INTO v_target
    FROM public.group_members gm
    JOIN public.users u ON u.id = gm.user_id
    WHERE gm.group_id = p_group_id AND gm.user_id = v_rec.user_id AND u.role <> 'admin';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Uno dei giocatori selezionati non fa parte del gruppo.';
    END IF;

    IF v_rec.effective_rank = 1 THEN
      v_earned := 3 * v_game.points_per_win;
      v_add_w := 1; v_add_s := 0; v_add_t := 0;
    ELSIF v_rec.effective_rank = 2 THEN
      v_earned := 2 * v_game.points_per_win;
      v_add_w := 0; v_add_s := 1; v_add_t := 0;
    ELSIF v_rec.effective_rank = 3 THEN
      v_earned := 1 * v_game.points_per_win;
      v_add_w := 0; v_add_s := 0; v_add_t := 1;
    ELSE
      v_earned := 0;
      v_add_w := 0; v_add_s := 0; v_add_t := 0;
    END IF;

    INSERT INTO public.game_time_entries (
      group_id, season_number, game_id, user_id, puzzle_day, time_seconds, effective_rank, points_awarded, created_at
    )
    VALUES (
      p_group_id, v_season, p_game_id, v_rec.user_id, v_today, v_rec.time_seconds, v_rec.effective_rank, v_earned, NOW()
    )
    ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
    DO UPDATE SET
      time_seconds = EXCLUDED.time_seconds,
      effective_rank = EXCLUDED.effective_rank,
      points_awarded = EXCLUDED.points_awarded,
      created_at = NOW();

    v_time_label := (v_rec.time_seconds / 60)::text || ':' || lpad((v_rec.time_seconds % 60)::text, 2, '0');
    IF v_summary <> '' THEN
      v_summary := v_summary || ', ';
    END IF;
    v_summary := v_summary || trim(v_target.first_name || ' ' || v_target.last_name) || ' ' || v_time_label ||
      ' (' || v_rec.effective_rank || '°' || CASE WHEN v_earned > 0 THEN ' · +' || v_earned || ' pt' ELSE '' END || ')';

    IF v_earned > 0 THEN
      SELECT COALESCE(points, 0) INTO v_old_points
      FROM public.scores
      WHERE group_id = p_group_id
        AND season_number = v_season
        AND game_id = p_game_id
        AND user_id = v_rec.user_id;
      IF NOT FOUND THEN v_old_points := 0; END IF;

      INSERT INTO public.scores (group_id, season_number, game_id, user_id, wins, seconds, thirds, points, updated_at)
      VALUES (p_group_id, v_season, p_game_id, v_rec.user_id, v_add_w, v_add_s, v_add_t, v_earned, NOW())
      ON CONFLICT (group_id, season_number, game_id, user_id)
      DO UPDATE SET
        wins = public.scores.wins + v_add_w,
        seconds = public.scores.seconds + v_add_s,
        thirds = public.scores.thirds + v_add_t,
        points = public.scores.points + v_earned,
        updated_at = NOW()
      RETURNING * INTO v_score;

      IF v_old_points <> v_score.points THEN
        INSERT INTO public.chat_messages (group_id, user_id, message, kind)
        VALUES (
          p_group_id,
          v_actor.id,
          '@' || v_actor.username || ' ha modificato il punteggio di ' ||
            trim(v_target.first_name || ' ' || v_target.last_name) ||
            ' (' || v_game.name || ') da ' || v_old_points || ' a ' || v_score.points,
          'score_notice'
        );

        DELETE FROM public.score_reactions
        WHERE group_id = p_group_id
          AND season_number = v_season
          AND target_user_id = v_rec.user_id
          AND game_id IN (p_game_id::text, 'overall');
      END IF;

      INSERT INTO public.daily_score_snapshots (group_id, season_number, game_id, user_id, puzzle_day, points, updated_at)
      VALUES (p_group_id, v_season, p_game_id, v_rec.user_id, v_today, v_score.points, NOW())
      ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
      DO UPDATE SET points = EXCLUDED.points, updated_at = NOW();

      IF v_rec.effective_rank = 1 THEN
        PERFORM public._ls_check_and_award_daily_sweep(v_actor, p_group_id, v_season, v_target, p_game_id);
      END IF;
    END IF;
  END LOOP;

  IF v_summary <> '' THEN
    INSERT INTO public.chat_messages (group_id, user_id, message, kind)
    VALUES (
      p_group_id,
      v_actor.id,
      '⏱️ @' || v_actor.username || ' ha registrato i tempi di ' || v_game.name || ': ' || v_summary,
      'score_notice'
    );
  END IF;

  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'groupId', s.group_id,
          'seasonNumber', s.season_number,
          'gameId', s.game_id,
          'userId', s.user_id,
          'wins', s.wins,
          'seconds', s.seconds,
          'thirds', s.thirds,
          'points', s.points,
          'updatedAt', s.updated_at
        )
      ),
      '[]'::jsonb
    )
    FROM public.scores s
    WHERE s.group_id = p_group_id AND s.season_number = v_season AND s.game_id = p_game_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_set_score_manual(
  p_token TEXT,
  p_group_id UUID,
  p_game_id UUID,
  p_target_user_id UUID,
  p_points INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_score_editor(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_today DATE := public._ls_puzzle_day(NOW());
  v_game public.games;
  v_target public.users;
  v_score public.scores;
  v_old_points INTEGER := 0;
BEGIN
  IF p_points IS NULL OR p_points < 0 OR p_points > 1000000 THEN
    RAISE EXCEPTION 'Il punteggio deve essere un numero intero maggiore o uguale a 0.';
  END IF;

  SELECT u.* INTO v_target
  FROM public.group_members gm
  JOIN public.users u ON u.id = gm.user_id
  WHERE gm.group_id = p_group_id AND gm.user_id = p_target_user_id AND u.role <> 'admin';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Giocatore non presente nel gruppo selezionato.';
  END IF;

  SELECT * INTO v_game FROM public.games WHERE id = p_game_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Gioco non trovato.'; END IF;

  SELECT COALESCE(points, 0) INTO v_old_points
  FROM public.scores
  WHERE group_id = p_group_id
    AND season_number = v_season
    AND game_id = p_game_id
    AND user_id = p_target_user_id;
  IF NOT FOUND THEN v_old_points := 0; END IF;

  INSERT INTO public.scores (group_id, season_number, game_id, user_id, wins, seconds, thirds, points, updated_at)
  VALUES (p_group_id, v_season, p_game_id, p_target_user_id, 0, 0, 0, p_points, NOW())
  ON CONFLICT (group_id, season_number, game_id, user_id)
  DO UPDATE SET
    wins = CASE WHEN p_points = 0 THEN 0 ELSE public.scores.wins END,
    seconds = CASE WHEN p_points = 0 THEN 0 ELSE public.scores.seconds END,
    thirds = CASE WHEN p_points = 0 THEN 0 ELSE public.scores.thirds END,
    points = p_points,
    updated_at = NOW()
  RETURNING * INTO v_score;

  IF p_points = 0 THEN
    DELETE FROM public.daily_first_places
    WHERE group_id = p_group_id
      AND season_number = v_season
      AND day_date = v_today
      AND game_id = p_game_id
      AND user_id = p_target_user_id;
  END IF;

  IF v_old_points <> v_score.points THEN
    INSERT INTO public.chat_messages (group_id, user_id, message, kind)
    VALUES (
      p_group_id,
      v_actor.id,
      '@' || v_actor.username || ' ha modificato il punteggio di ' ||
        trim(v_target.first_name || ' ' || v_target.last_name) ||
        ' (' || v_game.name || ') da ' || v_old_points || ' a ' || v_score.points,
      'score_notice'
    );

    DELETE FROM public.score_reactions
    WHERE group_id = p_group_id
      AND season_number = v_season
      AND target_user_id = p_target_user_id
      AND game_id IN (p_game_id::text, 'overall');
  END IF;

  INSERT INTO public.daily_score_snapshots (group_id, season_number, game_id, user_id, puzzle_day, points, updated_at)
  VALUES (p_group_id, v_season, p_game_id, p_target_user_id, v_today, v_score.points, NOW())
  ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
  DO UPDATE SET points = EXCLUDED.points, updated_at = NOW();

  RETURN jsonb_build_object(
    'id', v_score.id,
    'groupId', v_score.group_id,
    'seasonNumber', v_score.season_number,
    'gameId', v_score.game_id,
    'userId', v_score.user_id,
    'wins', v_score.wins,
    'seconds', v_score.seconds,
    'thirds', v_score.thirds,
    'points', v_score.points,
    'updatedAt', v_score.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_toggle_reaction(
  p_token TEXT,
  p_group_id UUID,
  p_game_id TEXT,
  p_target_user_id UUID,
  p_emoji TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_emoji TEXT := trim(COALESCE(p_emoji, ''));
  v_existing UUID;
  v_added BOOLEAN := FALSE;
BEGIN
  IF v_emoji = '' OR char_length(v_emoji) > 8 THEN
    RAISE EXCEPTION 'Reazione emoji non valida.';
  END IF;

  SELECT id INTO v_existing
  FROM public.score_reactions
  WHERE group_id = p_group_id
    AND season_number = v_season
    AND game_id = p_game_id
    AND target_user_id = p_target_user_id
    AND user_id = v_actor.id
    AND emoji = v_emoji;

  IF FOUND THEN
    DELETE FROM public.score_reactions WHERE id = v_existing;
  ELSE
    INSERT INTO public.score_reactions (group_id, season_number, game_id, target_user_id, user_id, emoji)
    VALUES (p_group_id, v_season, p_game_id, p_target_user_id, v_actor.id, v_emoji);
    v_added := TRUE;
  END IF;

  RETURN jsonb_build_object('added', v_added);
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_add_comment(
  p_token TEXT,
  p_group_id UUID,
  p_game_id TEXT,
  p_target_user_id UUID,
  p_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_season INTEGER := public._ls_current_season_number();
  v_msg TEXT := public._ls_sanitize_text(p_message, 400);
  v_comment public.score_comments;
BEGIN
  INSERT INTO public.score_comments (group_id, season_number, game_id, target_user_id, user_id, message)
  VALUES (p_group_id, v_season, p_game_id, p_target_user_id, v_actor.id, v_msg)
  RETURNING * INTO v_comment;

  RETURN jsonb_build_object(
    'id', v_comment.id,
    'groupId', v_comment.group_id,
    'seasonNumber', v_comment.season_number,
    'gameId', v_comment.game_id,
    'targetUserId', v_comment.target_user_id,
    'userId', v_comment.user_id,
    'userFullName', trim(v_actor.first_name || ' ' || v_actor.last_name),
    'message', v_comment.message,
    'createdAt', v_comment.created_at
  );
END;
$$;

DROP FUNCTION IF EXISTS public.ls_send_chat_message(TEXT, UUID, TEXT);

CREATE OR REPLACE FUNCTION public.ls_send_chat_message(
  p_token TEXT,
  p_group_id UUID,
  p_message TEXT,
  p_as_notice BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_msg TEXT := public._ls_sanitize_text(p_message, 1000);
  v_row public.chat_messages;
BEGIN
  IF COALESCE(p_as_notice, FALSE) = TRUE AND v_group.created_by <> v_actor.id THEN
    RAISE EXCEPTION 'Solo il creatore del gruppo può inviare messaggi di avviso in chat.';
  END IF;

  INSERT INTO public.chat_messages (group_id, user_id, message, kind)
  VALUES (
    p_group_id,
    v_actor.id,
    v_msg,
    CASE WHEN COALESCE(p_as_notice, FALSE) = TRUE THEN 'group_notice' ELSE 'text' END
  )
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'groupId', v_row.group_id,
    'userId', v_row.user_id,
    'username', v_actor.username,
    'userFullName', trim(v_actor.first_name || ' ' || v_actor.last_name),
    'message', v_row.message,
    'kind', v_row.kind,
    'editedAt', v_row.edited_at,
    'createdAt', v_row.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_edit_chat_message(
  p_token TEXT,
  p_group_id UUID,
  p_message_id UUID,
  p_new_message TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
  v_msg public.chat_messages;
  v_clean TEXT := public._ls_sanitize_text(p_new_message, 1000);
BEGIN
  SELECT * INTO v_msg
  FROM public.chat_messages
  WHERE id = p_message_id AND group_id = p_group_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Messaggio non trovato.';
  END IF;

  IF v_msg.user_id <> v_actor.id THEN
    RAISE EXCEPTION 'Puoi modificare solo i messaggi inviati da te.';
  END IF;

  IF v_msg.kind <> 'text' THEN
    RAISE EXCEPTION 'Questo messaggio non è modificabile.';
  END IF;

  IF NOW() - v_msg.created_at > INTERVAL '15 minutes' THEN
    RAISE EXCEPTION 'Tempo scaduto: puoi modificare un messaggio solo entro 15 minuti dall''invio.';
  END IF;

  UPDATE public.chat_messages
  SET message = v_clean, edited_at = NOW()
  WHERE id = v_msg.id
  RETURNING * INTO v_msg;

  RETURN jsonb_build_object(
    'id', v_msg.id,
    'groupId', v_msg.group_id,
    'userId', v_msg.user_id,
    'username', v_actor.username,
    'userFullName', trim(v_actor.first_name || ' ' || v_actor.last_name),
    'message', v_msg.message,
    'kind', v_msg.kind,
    'editedAt', v_msg.edited_at,
    'createdAt', v_msg.created_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.ls_delete_chat_message(
  p_token TEXT,
  p_group_id UUID,
  p_message_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.users := public._ls_resolve_session(p_token);
  v_group public.groups := public._ls_require_group_member(v_actor, p_group_id);
BEGIN
  IF NOT public._ls_is_group_admin(p_group_id, v_actor.id) THEN
    RAISE EXCEPTION 'Azione non consentita: solo un amministratore del gruppo può eliminare i messaggi.';
  END IF;

  DELETE FROM public.chat_messages
  WHERE id = p_message_id AND group_id = p_group_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Messaggio non trovato.';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ls_register(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_logout(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_me(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_update_profile(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_change_own_password(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_request_password_reset(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_admin_create_user(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_admin_list_users(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_admin_reset_user_password(TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_admin_list_password_reset_requests(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_admin_resolve_password_reset_request(TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_lookup_user(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_search_users(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_list_seasons(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_end_season(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_set_season_deadline(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_list_games(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_create_game(TEXT, TEXT, INTEGER, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_list_groups(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_create_group(TEXT, TEXT, TEXT[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_rename_group(TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_promote_group_admin(TEXT, UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_invite_group_members(TEXT, UUID, TEXT[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_cancel_group_invitation(TEXT, UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_list_my_invitations(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_respond_group_invitation(TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_remove_group_member(TEXT, UUID, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_leave_group(TEXT, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_get_group_snapshot(TEXT, UUID, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_request_score_edit(TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_respond_score_request(TEXT, UUID, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_award_placement(TEXT, UUID, UUID, UUID, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_award_batch_placements(TEXT, UUID, UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_award_batch_times(TEXT, UUID, UUID, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_set_score_manual(TEXT, UUID, UUID, UUID, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_toggle_reaction(TEXT, UUID, TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_add_comment(TEXT, UUID, TEXT, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_send_chat_message(TEXT, UUID, TEXT, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_edit_chat_message(TEXT, UUID, UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ls_delete_chat_message(TEXT, UUID, UUID) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. SUPABASE REALTIME
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.seasons; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.games; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.groups; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.scores; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.game_time_entries; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_sweep_bonuses; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.score_reactions; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.score_comments; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.group_members; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.group_invitations; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.group_score_grants; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. SEED AUTOMATICO: ACCOUNT ADMIN + GIOCHI DI DEFAULT
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_admin_id UUID;
BEGIN
  SELECT id INTO v_admin_id FROM public.users WHERE LOWER(username) = 'admin';
  IF v_admin_id IS NULL THEN
    INSERT INTO public.users (first_name, last_name, username, role)
    VALUES ('Admin', '', 'Admin', 'admin')
    RETURNING id INTO v_admin_id;

    INSERT INTO public.user_credentials (user_id, password_hash)
    VALUES (v_admin_id, crypt('689951', gen_salt('bf', 10)));
  END IF;
END $$;

INSERT INTO public.games (slug, name, points_per_win, icon_url, accent_color, sort_order)
VALUES
  ('sumbreak', 'SumBreak', 1, '/assets/games/sumbreak.jpg', '#9CBCF8', 1),
  ('wend',     'Wend',     1, '/assets/games/wend.png',     '#E8F094', 2),
  ('queens',   'Queens',   2, '/assets/games/queens.jpg',   '#B4A4DC', 3),
  ('patches',  'Patches',  2, '/assets/games/patches.jpg',  '#BCDCA4', 4),
  ('zip',      'Zip',      2, '/assets/games/zip.png',      '#F4CC98', 5)
ON CONFLICT (slug) DO NOTHING;

-- Backfill completo e idempotente della Stagione 1 (e stagioni successive) dagli avvisi attività in chat_messages e dai punteggi attuali:
-- garantisce che al deploy online Curva Stagione, Wrapped, Testa a Testa, Record, Giorni da 1° e Medaglie abbiano già tutto lo storico reale!
DO $$
DECLARE
  v_msg RECORD;
  v_match TEXT[];
  v_user_id UUID;
  v_game_id UUID;
  v_game_weight INTEGER;
  v_season_num INTEGER;
  v_day DATE;
  v_from_pts INTEGER;
  v_pts INTEGER;
BEGIN
  FOR v_msg IN
    SELECT cm.group_id, cm.message, cm.created_at
    FROM public.chat_messages cm
    WHERE cm.kind = 'score_notice'
    ORDER BY cm.created_at ASC
  LOOP
    v_day := public._ls_puzzle_day(v_msg.created_at);
    SELECT COALESCE(
      (
        SELECT s.number
        FROM public.seasons s
        WHERE s.started_at <= v_msg.created_at + INTERVAL '1 minute'
          AND (s.ended_at IS NULL OR v_msg.created_at <= s.ended_at + INTERVAL '1 minute')
        ORDER BY s.number DESC
        LIMIT 1
      ),
      1
    ) INTO v_season_num;

    v_match := regexp_match(
      v_msg.message,
      '^@\S+\s+ha modificato il punteggio di\s+(.+?)\s+\((.+?)\)\s+da\s+(\d+)\s+a\s+(\d+)$'
    );

    IF v_match IS NOT NULL THEN
      v_from_pts := v_match[3]::INTEGER;
      v_pts := v_match[4]::INTEGER;

      SELECT gm.user_id INTO v_user_id
      FROM public.group_members gm
      JOIN public.users u ON u.id = gm.user_id
      WHERE gm.group_id = v_msg.group_id
        AND u.role <> 'admin'
        AND regexp_replace(LOWER(btrim(u.first_name || ' ' || u.last_name)), '\s+', ' ', 'g')
            = regexp_replace(LOWER(btrim(v_match[1])), '\s+', ' ', 'g')
      LIMIT 1;

      SELECT g.id, g.points_per_win INTO v_game_id, v_game_weight
      FROM public.games g
      WHERE regexp_replace(LOWER(btrim(g.name)), '\s+', ' ', 'g')
            = regexp_replace(LOWER(btrim(v_match[2])), '\s+', ' ', 'g')
      LIMIT 1;

      IF v_user_id IS NOT NULL AND v_game_id IS NOT NULL THEN
        -- Se il primissimo avviso per questo utente/gioco partiva già da un punteggio > 0 (punti pre-avvisi),
        -- inserisce lo snapshot baseline sul giorno precedente per non gonfiare il delta del primo giorno!
        IF v_from_pts > 0 AND NOT EXISTS (
          SELECT 1 FROM public.daily_score_snapshots d0
          WHERE d0.group_id = v_msg.group_id
            AND d0.season_number = v_season_num
            AND d0.game_id = v_game_id
            AND d0.user_id = v_user_id
            AND d0.puzzle_day <= v_day
        ) THEN
          INSERT INTO public.daily_score_snapshots (
            group_id, season_number, game_id, user_id, puzzle_day, points, updated_at
          )
          VALUES (
            v_msg.group_id, v_season_num, v_game_id, v_user_id, (v_day - 1), v_from_pts, v_msg.created_at - INTERVAL '1 day'
          )
          ON CONFLICT DO NOTHING;
        END IF;

        INSERT INTO public.daily_score_snapshots (
          group_id, season_number, game_id, user_id, puzzle_day, points, updated_at
        )
        VALUES (
          v_msg.group_id, v_season_num, v_game_id, v_user_id, v_day, v_pts, v_msg.created_at
        )
        ON CONFLICT (group_id, season_number, game_id, user_id, puzzle_day)
        DO UPDATE SET
          points = EXCLUDED.points,
          updated_at = GREATEST(public.daily_score_snapshots.updated_at, EXCLUDED.updated_at)
        WHERE EXCLUDED.updated_at >= public.daily_score_snapshots.updated_at;

        -- Ricostruisce anche i 1° posti giornalieri (+3 pt su scala 1, +6 pt su scala 2)
        IF (v_pts - v_from_pts) = (3 * v_game_weight) THEN
          INSERT INTO public.daily_first_places (
            group_id, season_number, day_date, game_id, user_id, created_at
          )
          VALUES (
            v_msg.group_id, v_season_num, v_day, v_game_id, v_user_id, v_msg.created_at
          )
          ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    ELSE
      v_match := regexp_match(
        v_msg.message,
        '^🌟 Bonus En Plein!\s+(.+?)\s+è arrivato 1° in tutti i giochi di oggi e riceve \+(\d+) punti bonus!$'
      );
      IF v_match IS NOT NULL THEN
        v_pts := v_match[2]::INTEGER;
        SELECT gm.user_id INTO v_user_id
        FROM public.group_members gm
        JOIN public.users u ON u.id = gm.user_id
        WHERE gm.group_id = v_msg.group_id
          AND u.role <> 'admin'
          AND regexp_replace(LOWER(btrim(u.first_name || ' ' || u.last_name)), '\s+', ' ', 'g')
              = regexp_replace(LOWER(btrim(v_match[1])), '\s+', ' ', 'g')
        LIMIT 1;

        IF v_user_id IS NOT NULL THEN
          INSERT INTO public.daily_sweep_bonuses (group_id, season_number, day_date, user_id, points, created_at)
          VALUES (v_msg.group_id, v_season_num, v_day, v_user_id, v_pts, v_msg.created_at)
          ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- Fallback e riallineamento finale coi punteggi attuali in public.scores (es. se un avviso è stato eliminato)
  INSERT INTO public.daily_score_snapshots (
    group_id, season_number, game_id, user_id, puzzle_day, points, updated_at
  )
  SELECT
    s.group_id,
    s.season_number,
    s.game_id,
    s.user_id,
    public._ls_puzzle_day(s.updated_at),
    s.points,
    s.updated_at
  FROM public.scores s
  WHERE s.points > 0
    AND NOT EXISTS (
      SELECT 1 FROM public.daily_score_snapshots d
      WHERE d.group_id = s.group_id
        AND d.season_number = s.season_number
        AND d.game_id = s.game_id
        AND d.user_id = s.user_id
    )
  ON CONFLICT DO NOTHING;
END $$;

-- Ricarica immediata della schema cache di PostgREST
NOTIFY pgrst, 'reload schema';
