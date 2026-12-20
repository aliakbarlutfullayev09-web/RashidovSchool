-- Phase 12 Migration: Study Groups (Guruhim), Invite Links, and Group Weekly Pomodoro Rank

-- ============================================================================
-- PART A: Tables & Indexes
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.study_groups (
    id          BIGSERIAL PRIMARY KEY,
    name        TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    invite_code TEXT NOT NULL UNIQUE,
    created_by  BIGINT REFERENCES public.users(telegram_id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.study_group_members (
    id          BIGSERIAL PRIMARY KEY,
    group_id    BIGINT NOT NULL REFERENCES public.study_groups(id) ON DELETE CASCADE,
    telegram_id BIGINT NOT NULL UNIQUE REFERENCES public.users(telegram_id) ON DELETE CASCADE,
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_groups_invite_code
    ON public.study_groups (invite_code);

CREATE INDEX IF NOT EXISTS idx_study_group_members_group_id
    ON public.study_group_members (group_id);

ALTER TABLE public.study_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_group_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_groups_select_member ON public.study_groups;
CREATE POLICY study_groups_select_member ON public.study_groups
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.study_group_members m
            WHERE m.group_id = study_groups.id
              AND m.telegram_id = public.current_telegram_id()
        )
    );

DROP POLICY IF EXISTS study_group_members_select_same_group ON public.study_group_members;
CREATE POLICY study_group_members_select_same_group ON public.study_group_members
    FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.study_group_members me
            WHERE me.group_id = study_group_members.group_id
              AND me.telegram_id = public.current_telegram_id()
        )
    );

-- ============================================================================
-- PART B: Helper RPCs (Student)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_group_overview(p_telegram_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid        BIGINT := COALESCE(p_telegram_id, public.current_telegram_id());
    v_week_start TIMESTAMPTZ := date_trunc('week', NOW());
    v_today_start TIMESTAMPTZ := date_trunc('day', NOW());
    v_group      RECORD;
    v_members    JSONB := '[]'::jsonb;
    v_my_rank    INTEGER := NULL;
    v_my_weekly  INTEGER := 0;
    v_count      INTEGER := 0;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;

    SELECT g.id, g.name, g.created_at, m.joined_at
    INTO v_group
    FROM public.study_group_members m
    JOIN public.study_groups g ON g.id = m.group_id
    WHERE m.telegram_id = v_uid
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', TRUE, 'group', NULL);
    END IF;

    WITH member_stats AS (
        SELECT
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url,
            COALESCE(u.streak_days, 0) AS streak_days,
            (COALESCE(u.is_focusing, FALSE) AND (u.focus_ends_at IS NULL OR u.focus_ends_at > NOW())) AS is_focusing,
            u.focus_subject,
            u.focus_ends_at,
            m.joined_at,
            COALESCE(ps.today_minutes, 0) AS today_minutes,
            COALESCE(ps.weekly_minutes, 0) AS weekly_minutes,
            ps.last_focus_at
        FROM public.study_group_members m
        JOIN public.users u ON u.telegram_id = m.telegram_id
        LEFT JOIN LATERAL (
            SELECT
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_today_start), 0) AS today_minutes,
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_week_start), 0) AS weekly_minutes,
                MAX(completed_at) AS last_focus_at
            FROM public.pomodoro_sessions p
            WHERE p.telegram_id = u.telegram_id
              AND p.completed = TRUE
              AND p.session_type = 'focus'
        ) ps ON TRUE
        WHERE m.group_id = v_group.id
    ),
    ranked AS (
        SELECT
            ms.*,
            DENSE_RANK() OVER (ORDER BY ms.weekly_minutes DESC) AS rank
        FROM member_stats ms
    )
    SELECT
        COALESCE(
            jsonb_agg(
                row_to_json(r)
                ORDER BY r.weekly_minutes DESC, r.streak_days DESC, r.full_name ASC
            ),
            '[]'::jsonb
        ),
        COUNT(*)::INTEGER,
        MAX(r.rank) FILTER (WHERE r.telegram_id = v_uid),
        COALESCE(MAX(r.weekly_minutes) FILTER (WHERE r.telegram_id = v_uid), 0)
    INTO v_members, v_count, v_my_rank, v_my_weekly
    FROM ranked r;

    RETURN jsonb_build_object(
        'ok', TRUE,
        'group', jsonb_build_object(
            'id', v_group.id,
            'name', v_group.name,
            'joined_at', v_group.joined_at,
            'member_count', v_count,
            'my_rank', v_my_rank,
            'my_weekly_minutes', v_my_weekly,
            'members', v_members
        )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.join_group_by_code(
    p_invite_code    TEXT,
    p_telegram_id    BIGINT DEFAULT NULL,
    p_confirm_switch BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid     BIGINT := COALESCE(p_telegram_id, public.current_telegram_id());
    v_code    TEXT := btrim(COALESCE(p_invite_code, ''));
    v_target  RECORD;
    v_current RECORD;
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;
    IF v_code = '' THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_CODE', 'error', 'Invalid invite code');
    END IF;

    SELECT id, name
    INTO v_target
    FROM public.study_groups
    WHERE invite_code = v_code
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', FALSE, 'code', 'GROUP_NOT_FOUND', 'error', 'Group not found or link expired');
    END IF;

    SELECT g.id, g.name
    INTO v_current
    FROM public.study_group_members m
    JOIN public.study_groups g ON g.id = m.group_id
    WHERE m.telegram_id = v_uid
    LIMIT 1;

    IF FOUND THEN
        IF v_current.id = v_target.id THEN
            RETURN jsonb_build_object(
                'ok', TRUE,
                'already_member', TRUE,
                'group', jsonb_build_object('id', v_target.id, 'name', v_target.name)
            );
        END IF;

        IF NOT COALESCE(p_confirm_switch, FALSE) THEN
            RETURN jsonb_build_object(
                'ok', FALSE,
                'needs_confirm', TRUE,
                'current_group', jsonb_build_object('id', v_current.id, 'name', v_current.name),
                'target_group', jsonb_build_object('id', v_target.id, 'name', v_target.name)
            );
        END IF;

        UPDATE public.study_group_members
        SET group_id = v_target.id, joined_at = NOW()
        WHERE telegram_id = v_uid;

        RETURN jsonb_build_object(
            'ok', TRUE,
            'switched', TRUE,
            'group', jsonb_build_object('id', v_target.id, 'name', v_target.name)
        );
    END IF;

    INSERT INTO public.study_group_members (group_id, telegram_id)
    VALUES (v_target.id, v_uid)
    ON CONFLICT (telegram_id)
    DO UPDATE SET group_id = EXCLUDED.group_id, joined_at = NOW();

    RETURN jsonb_build_object(
        'ok', TRUE,
        'joined', TRUE,
        'group', jsonb_build_object('id', v_target.id, 'name', v_target.name)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_my_group(p_telegram_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_telegram_id, public.current_telegram_id());
BEGIN
    IF v_uid IS NULL THEN
        RETURN jsonb_build_object('ok', FALSE, 'error', 'Unauthorized');
    END IF;

    DELETE FROM public.study_group_members
    WHERE telegram_id = v_uid;

    RETURN jsonb_build_object('ok', TRUE);
END;
$$;

-- ============================================================================
-- PART C: Admin Overview RPC (called exclusively via service_role API)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_list_study_groups()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_week_start  TIMESTAMPTZ := date_trunc('week', NOW());
    v_today_start TIMESTAMPTZ := date_trunc('day', NOW());
    v_groups      JSONB := '[]'::jsonb;
BEGIN
    WITH member_stats AS (
        SELECT
            m.group_id,
            u.telegram_id,
            u.full_name,
            u.username,
            u.photo_url,
            COALESCE(u.streak_days, 0) AS streak_days,
            (COALESCE(u.is_focusing, FALSE) AND (u.focus_ends_at IS NULL OR u.focus_ends_at > NOW())) AS is_focusing,
            m.joined_at,
            COALESCE(ps.today_minutes, 0) AS today_minutes,
            COALESCE(ps.weekly_minutes, 0) AS weekly_minutes,
            ps.last_focus_at,
            DENSE_RANK() OVER (
                PARTITION BY m.group_id
                ORDER BY COALESCE(ps.weekly_minutes, 0) DESC
            ) AS rank
        FROM public.study_group_members m
        JOIN public.users u ON u.telegram_id = m.telegram_id
        LEFT JOIN LATERAL (
            SELECT
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_today_start), 0) AS today_minutes,
                COALESCE(SUM(duration_minutes) FILTER (WHERE completed_at >= v_week_start), 0) AS weekly_minutes,
                MAX(completed_at) AS last_focus_at
            FROM public.pomodoro_sessions p
            WHERE p.telegram_id = u.telegram_id
              AND p.completed = TRUE
              AND p.session_type = 'focus'
        ) ps ON TRUE
    ),
    grouped_members AS (
        SELECT
            group_id,
            COUNT(*)::INTEGER AS member_count,
            COALESCE(SUM(weekly_minutes), 0)::INTEGER AS total_weekly_minutes,
            jsonb_agg(
                row_to_json(ms)
                ORDER BY ms.weekly_minutes DESC, ms.streak_days DESC, ms.full_name ASC
            ) AS members
        FROM member_stats ms
        GROUP BY group_id
    )
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', g.id,
                'name', g.name,
                'invite_code', g.invite_code,
                'created_by', g.created_by,
                'created_at', g.created_at,
                'updated_at', g.updated_at,
                'member_count', COALESCE(gm.member_count, 0),
                'total_weekly_minutes', COALESCE(gm.total_weekly_minutes, 0),
                'members', COALESCE(gm.members, '[]'::jsonb)
            )
            ORDER BY g.created_at DESC
        ),
        '[]'::jsonb
    )
    INTO v_groups
    FROM public.study_groups g
    LEFT JOIN grouped_members gm ON gm.group_id = g.id;

    RETURN jsonb_build_object('ok', TRUE, 'groups', v_groups);
END;
$$;

-- Restrict admin RPC from anon/authenticated; only service_role may execute it
REVOKE ALL ON FUNCTION public.admin_list_study_groups() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_study_groups() FROM anon;
REVOKE ALL ON FUNCTION public.admin_list_study_groups() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_study_groups() TO service_role;

GRANT EXECUTE ON FUNCTION public.get_my_group_overview(BIGINT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(TEXT, BIGINT, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.leave_my_group(BIGINT) TO authenticated, service_role;
