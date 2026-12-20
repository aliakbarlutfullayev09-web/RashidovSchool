-- Fix PL/pgSQL bug: ROW(...) IS NOT NULL returns FALSE when any column (e.g. request_chat_id) is NULL.
-- Use `IF FOUND THEN` instead so existing friendships are properly updated/returned instead of raising 23505.

CREATE OR REPLACE FUNCTION public.send_friend_request(p_target_id BIGINT, p_requester_id BIGINT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid BIGINT := COALESCE(p_requester_id, public.current_telegram_id());
    v_existing public.friendships%ROWTYPE;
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

    IF FOUND THEN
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
