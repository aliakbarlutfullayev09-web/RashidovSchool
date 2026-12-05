-- Fix check_checkpoint_answer to support UUID video_checkpoints.id as well as integer questions.id

DROP FUNCTION IF EXISTS public.check_checkpoint_answer(BIGINT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.check_checkpoint_answer(
    p_checkpoint_id  TEXT,
    p_selected_index INTEGER,
    p_lesson_id      INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id      BIGINT := public.current_telegram_id();
    v_cp_id        TEXT := trim(COALESCE(p_checkpoint_id, ''));
    v_correct_idx  INTEGER;
    v_lesson_id    INTEGER;
    v_raw          JSONB;
    r              RECORD;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    IF length(v_cp_id) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'found', false, 'is_correct', false);
    END IF;

    BEGIN
        SELECT * INTO r
        FROM public.video_checkpoints
        WHERE id::text = v_cp_id
          AND (p_lesson_id IS NULL OR lesson_id = p_lesson_id);

        IF FOUND THEN
            v_raw := to_jsonb(r);
            v_lesson_id := (v_raw ->> 'lesson_id')::integer;
            v_correct_idx := COALESCE(
                NULLIF(v_raw ->> 'correct_option_index', '')::integer,
                NULLIF(v_raw ->> 'correct_option', '')::integer
            );
            RETURN jsonb_build_object(
                'ok', true,
                'found', true,
                'is_correct', (v_correct_idx IS NOT NULL AND p_selected_index = v_correct_idx)
            );
        END IF;
    EXCEPTION WHEN undefined_table THEN
        NULL;
    END;

    IF v_cp_id ~ '^[0-9]+$' THEN
        SELECT lesson_id, correct_option_index
        INTO v_lesson_id, v_correct_idx
        FROM public.questions
        WHERE id = v_cp_id::bigint
          AND (p_lesson_id IS NULL OR lesson_id = p_lesson_id);

        IF FOUND THEN
            RETURN jsonb_build_object(
                'ok', true,
                'found', true,
                'is_correct', (v_correct_idx IS NOT NULL AND p_selected_index = v_correct_idx)
            );
        END IF;
    END IF;

    RETURN jsonb_build_object('ok', false, 'found', false, 'is_correct', false);
END;
$$;

REVOKE ALL ON FUNCTION public.check_checkpoint_answer(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_checkpoint_answer(TEXT, INTEGER, INTEGER) TO authenticated, service_role;
