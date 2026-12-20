-- Add last_focus_at (latest completed focus session timestamp) to get_friends_overview RPC.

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

    -- Accepted friends with today & weekly focus stats + last completed focus timestamp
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
            COALESCE(ps.weekly_minutes, 0) AS weekly_minutes,
            ps.last_focus_at
        FROM public.friendships f
        JOIN public.users u
          ON u.telegram_id = CASE WHEN f.requester_id = v_uid THEN f.addressee_id ELSE f.requester_id END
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
