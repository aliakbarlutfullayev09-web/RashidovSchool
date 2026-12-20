-- Phase 8 Migration: Pomodoro Focus Sessions, Weekly Focus Rank, and Friends System

-- ============================================================================
-- PART A: Extend public.users with username, photo_url, and live focus status
-- ============================================================================

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_focusing BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS focus_subject TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS focus_started_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS focus_ends_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_username_lower
    ON public.users (LOWER(username))
    WHERE username IS NOT NULL;

-- ============================================================================
-- PART B: Pomodoro Sessions Table & RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pomodoro_sessions (
    id               BIGSERIAL PRIMARY KEY,
    telegram_id      BIGINT NOT NULL REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    subject_name     TEXT,
    task_title       TEXT,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 180),
    session_type     TEXT NOT NULL DEFAULT 'focus' CHECK (session_type IN ('focus', 'short_break', 'long_break')),
    completed        BOOLEAN NOT NULL DEFAULT TRUE,
    started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pomodoro_sessions_user_completed
    ON public.pomodoro_sessions (telegram_id, completed_at DESC);

CREATE INDEX IF NOT EXISTS idx_pomodoro_sessions_completed_at
    ON public.pomodoro_sessions (completed_at DESC)
    WHERE completed = TRUE AND session_type = 'focus';

ALTER TABLE public.pomodoro_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pomodoro_sessions_select_own ON public.pomodoro_sessions;
CREATE POLICY pomodoro_sessions_select_own ON public.pomodoro_sessions
    FOR SELECT TO authenticated
    USING (telegram_id = public.current_telegram_id());

DROP POLICY IF EXISTS pomodoro_sessions_insert_own ON public.pomodoro_sessions;
CREATE POLICY pomodoro_sessions_insert_own ON public.pomodoro_sessions
    FOR INSERT TO authenticated
    WITH CHECK (telegram_id = public.current_telegram_id());

-- ============================================================================
-- PART C: Friendships Table & RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.friendships (
    id           BIGSERIAL PRIMARY KEY,
    requester_id BIGINT NOT NULL REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    addressee_id BIGINT NOT NULL REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT friendships_no_self CHECK (requester_id <> addressee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_friendships_pair
    ON public.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON public.friendships (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON public.friendships (addressee_id, status);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS friendships_select_own ON public.friendships;
CREATE POLICY friendships_select_own ON public.friendships
    FOR SELECT TO authenticated
    USING (
        requester_id = public.current_telegram_id()
        OR addressee_id = public.current_telegram_id()
    );

-- ============================================================================
-- PART D: RPCs for Pomodoro Weekly Rank & Friends
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_weekly_focus_rank(p_telegram_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_telegram_id, public.current_telegram_id());
    v_week_start TIMESTAMPTZ := date_trunc('week', NOW());
    v_today_start TIMESTAMPTZ := date_trunc('day', NOW());
    v_weekly_minutes INTEGER := 0;
    v_today_minutes INTEGER := 0;
    v_rank INTEGER := NULL;
    v_total_users INTEGER := 0;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;

    SELECT
        COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_week_start), 0),
        COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_today_start), 0)
    INTO v_weekly_minutes, v_today_minutes
    FROM public.pomodoro_sessions
    WHERE telegram_id = v_uid
      AND completed = TRUE
      AND session_type = 'focus'
      AND completed_at >= v_week_start;

    WITH weekly_totals AS (
        SELECT
            telegram_id,
            SUM(duration_minutes) AS total_mins
        FROM public.pomodoro_sessions
        WHERE completed = TRUE
          AND session_type = 'focus'
          AND completed_at >= v_week_start
        GROUP BY telegram_id
        HAVING SUM(duration_minutes) > 0
    ),
    ranked AS (
        SELECT
            telegram_id,
            DENSE_RANK() OVER (ORDER BY total_mins DESC) AS rnk
        FROM weekly_totals
    )
    SELECT
        (SELECT rnk FROM ranked WHERE telegram_id = v_uid),
        (SELECT COUNT(*) FROM weekly_totals)
    INTO v_rank, v_total_users;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'rank', v_rank,
        'weekly_minutes', v_weekly_minutes,
        'today_minutes', v_today_minutes,
        'total_active_users', v_total_users
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_friends_overview(p_telegram_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_telegram_id, public.current_telegram_id());
    v_week_start TIMESTAMPTZ := date_trunc('week', NOW());
    v_today_start TIMESTAMPTZ := date_trunc('day', NOW());
    v_friends JSONB := '[]'::jsonb;
    v_incoming JSONB := '[]'::jsonb;
    v_outgoing JSONB := '[]'::jsonb;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;

    -- Accepted friends with today & weekly focus stats
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.weekly_minutes DESC, t.streak_days DESC), '[]'::jsonb)
    INTO v_friends
    FROM (
        SELECT
            f.id AS friendship_id,
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url,
            COALESCE(u.streak_days, 0) AS streak_days,
            COALESCE(u.is_focusing, FALSE) AND (u.focus_ends_at IS NULL OR u.focus_ends_at > NOW()) AS is_focusing,
            u.focus_subject,
            u.focus_ends_at,
            COALESCE(ps.today_minutes, 0) AS today_minutes,
            COALESCE(ps.weekly_minutes, 0) AS weekly_minutes
        FROM public.friendships f
        JOIN public.users u
          ON u.telegram_id = CASE WHEN f.requester_id = v_uid THEN f.addressee_id ELSE f.requester_id END
        LEFT JOIN LATERAL (
            SELECT
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_today_start), 0) AS today_minutes,
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_week_start), 0) AS weekly_minutes
            FROM public.pomodoro_sessions p
            WHERE p.telegram_id = u.telegram_id
              AND p.completed = TRUE
              AND p.session_type = 'focus'
              AND p.completed_at >= v_week_start
        ) ps ON TRUE
        WHERE f.status = 'accepted'
          AND (f.requester_id = v_uid OR f.addressee_id = v_uid)
    ) t;

    -- Incoming pending requests
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_incoming
    FROM (
        SELECT
            f.id AS friendship_id,
            f.created_at,
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url,
            COALESCE(u.streak_days, 0) AS streak_days
        FROM public.friendships f
        JOIN public.users u ON u.telegram_id = f.requester_id
        WHERE f.addressee_id = v_uid
          AND f.status = 'pending'
    ) t;

    -- Outgoing pending requests
    SELECT COALESCE(jsonb_agg(row_to_json(t) ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_outgoing
    FROM (
        SELECT
            f.id AS friendship_id,
            f.created_at,
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url
        FROM public.friendships f
        JOIN public.users u ON u.telegram_id = f.addressee_id
        WHERE f.requester_id = v_uid
          AND f.status = 'pending'
    ) t;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'friends', v_friends,
        'incoming', v_incoming,
        'outgoing', v_outgoing
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.search_users_for_friend(p_query TEXT, p_caller_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_caller_id, public.current_telegram_id());
    v_q TEXT := TRIM(BOTH '@' FROM TRIM(COALESCE(p_query, '')));
    v_results JSONB := '[]'::jsonb;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;
    IF LENGTH(v_q) < 2 THEN
        RETURN jsonb_build_object('ok', TRUE, 'users', '[]'::jsonb);
    END IF;

    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    INTO v_results
    FROM (
        SELECT
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url,
            COALESCE(u.streak_days, 0) AS streak_days,
            CASE
                WHEN f.id IS NULL THEN 'none'
                WHEN f.status = 'accepted' THEN 'accepted'
                WHEN f.status = 'pending' AND f.requester_id = v_uid THEN 'pending_sent'
                WHEN f.status = 'pending' AND f.addressee_id = v_uid THEN 'pending_received'
                ELSE 'none'
            END AS friendship_status,
            f.id AS friendship_id
        FROM public.users u
        LEFT JOIN public.friendships f
          ON (f.requester_id = v_uid AND f.addressee_id = u.telegram_id)
          OR (f.addressee_id = v_uid AND f.requester_id = u.telegram_id)
        WHERE u.telegram_id <> v_uid
          AND (
              (u.username IS NOT NULL AND LOWER(u.username) LIKE '%' || LOWER(v_q) || '%')
              OR (u.full_name IS NOT NULL AND LOWER(u.full_name) LIKE '%' || LOWER(v_q) || '%')
              OR (u.telegram_id::text = v_q)
          )
        ORDER BY
            CASE WHEN LOWER(COALESCE(u.username, '')) = LOWER(v_q) THEN 0 ELSE 1 END,
            u.streak_days DESC NULLS LAST
        LIMIT 20
    ) t;

    RETURN jsonb_build_object('ok', TRUE, 'users', v_results);
END;
$$;

CREATE OR REPLACE FUNCTION public.send_friend_request(p_target_id BIGINT, p_requester_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_requester_id, public.current_telegram_id());
    v_existing RECORD;
    v_id BIGINT;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;
    IF p_target_id IS NULL OR p_target_id = v_uid THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid target user');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.users WHERE telegram_id = p_target_id) THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'User not found');
    END IF;

    SELECT * INTO v_existing
    FROM public.friendships
    WHERE (requester_id = v_uid AND addressee_id = p_target_id)
       OR (requester_id = p_target_id AND addressee_id = v_uid)
    LIMIT 1;

    IF v_existing IS NOT NULL THEN
        IF v_existing.status = 'accepted' THEN
            RETURN jsonb_build_object('ok', TRUE, 'status', 'accepted', 'friendship_id', v_existing.id);
        ELSIF v_existing.status = 'pending' AND v_existing.addressee_id = v_uid THEN
            -- Mutual request: auto-accept!
            UPDATE public.friendships
            SET status = 'accepted', updated_at = NOW()
            WHERE id = v_existing.id;
            RETURN jsonb_build_object('ok', TRUE, 'status', 'accepted', 'friendship_id', v_existing.id);
        ELSIF v_existing.status = 'pending' AND v_existing.requester_id = v_uid THEN
            RETURN jsonb_build_object('ok', TRUE, 'status', 'pending_sent', 'already_pending', TRUE, 'friendship_id', v_existing.id);
        ELSE
            -- Re-open declined friendship
            UPDATE public.friendships
            SET requester_id = v_uid, addressee_id = p_target_id, status = 'pending', updated_at = NOW()
            WHERE id = v_existing.id;
            RETURN jsonb_build_object('ok', TRUE, 'status', 'pending_sent', 'friendship_id', v_existing.id);
        END IF;
    END IF;

    INSERT INTO public.friendships (requester_id, addressee_id, status)
    VALUES (v_uid, p_target_id, 'pending')
    RETURNING id INTO v_id;

    RETURN jsonb_build_object('ok', TRUE, 'status', 'pending_sent', 'friendship_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.respond_friend_request(p_friendship_id BIGINT, p_action TEXT, p_caller_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_caller_id, public.current_telegram_id());
    v_row RECORD;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;

    SELECT * INTO v_row FROM public.friendships WHERE id = p_friendship_id;
    IF v_row IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Request not found');
    END IF;

    IF p_action = 'accept' THEN
        IF v_row.addressee_id <> v_uid THEN
            RETURN jsonb_build_object('ok', FALSE, 'error', 'Forbidden');
        END IF;
        UPDATE public.friendships SET status = 'accepted', updated_at = NOW() WHERE id = p_friendship_id;
        RETURN jsonb_build_object('ok', TRUE, 'status', 'accepted');
    ELSIF p_action = 'decline' THEN
        IF v_row.addressee_id <> v_uid AND v_row.requester_id <> v_uid THEN
            RETURN jsonb_build_object('ok', FALSE, 'error', 'Forbidden');
        END IF;
        UPDATE public.friendships SET status = 'declined', updated_at = NOW() WHERE id = p_friendship_id;
        RETURN jsonb_build_object('ok', TRUE, 'status', 'declined');
    ELSIF p_action = 'remove' THEN
        IF v_row.addressee_id <> v_uid AND v_row.requester_id <> v_uid THEN
            RETURN jsonb_build_object('ok', FALSE, 'error', 'Forbidden');
        END IF;
        DELETE FROM public.friendships WHERE id = p_friendship_id;
        RETURN jsonb_build_object('ok', TRUE, 'status', 'removed');
    ELSE
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Invalid action');
    END IF;
END;
$$;
