-- Phase 5 Migration: Per-subject exam_portal_configs with teacher RLS + Stars-triggered referrals with daily/monthly caps
-- Keep streak freeze price at 10000 (no changes to app_settings.streak_freeze_cost).

-- ============================================================================
-- PART A: exam_portal_configs (per-subject config, teacher-scoped via can_manage_subject + can_tests)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.exam_portal_configs (
    subject_id  BIGINT PRIMARY KEY REFERENCES public.subjects(id) ON DELETE CASCADE,
    subject_key TEXT UNIQUE NOT NULL,
    config      JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by  BIGINT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_portal_configs_key
    ON public.exam_portal_configs (subject_key);

ALTER TABLE public.exam_portal_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS exam_portal_configs_select_staff ON public.exam_portal_configs;
CREATE POLICY exam_portal_configs_select_staff ON public.exam_portal_configs
    FOR SELECT TO authenticated
    USING (public.is_staff());

DROP POLICY IF EXISTS exam_portal_configs_insert_authorized ON public.exam_portal_configs;
CREATE POLICY exam_portal_configs_insert_authorized ON public.exam_portal_configs
    FOR INSERT TO authenticated
    WITH CHECK (
        public.can_manage_subject(subject_id)
        AND public.teacher_has_permission('can_tests')
    );

DROP POLICY IF EXISTS exam_portal_configs_update_authorized ON public.exam_portal_configs;
CREATE POLICY exam_portal_configs_update_authorized ON public.exam_portal_configs
    FOR UPDATE TO authenticated
    USING (
        public.can_manage_subject(subject_id)
        AND public.teacher_has_permission('can_tests')
    )
    WITH CHECK (
        public.can_manage_subject(subject_id)
        AND public.teacher_has_permission('can_tests')
    );

DROP POLICY IF EXISTS exam_portal_configs_delete_superadmin ON public.exam_portal_configs;
CREATE POLICY exam_portal_configs_delete_superadmin ON public.exam_portal_configs
    FOR DELETE TO authenticated
    USING (public.is_superadmin());

-- Backfill per-subject bundles from legacy subjects.id = 1 description.exam_portal_data
DO $$
DECLARE
    v_desc_raw TEXT;
    v_portal   JSONB;
    v_key      TEXT;
    v_bundle   JSONB;
    v_sub_id   BIGINT;
BEGIN
    SELECT description INTO v_desc_raw
    FROM public.subjects
    WHERE id = 1;

    IF v_desc_raw IS NULL OR left(trim(v_desc_raw), 1) <> '{' THEN
        RETURN;
    END IF;

    BEGIN
        v_portal := (v_desc_raw::jsonb) -> 'exam_portal_data' -> 'subjects';
    EXCEPTION WHEN OTHERS THEN
        v_portal := NULL;
    END;

    IF v_portal IS NULL OR jsonb_typeof(v_portal) <> 'object' THEN
        RETURN;
    END IF;

    FOR v_key, v_bundle IN SELECT * FROM jsonb_each(v_portal) LOOP
        SELECT s.id INTO v_sub_id
        FROM public.subjects s
        WHERE (v_key = 'biologiya' AND (lower(s.name) LIKE '%bio%' OR lower(s.name) LIKE '%био%' OR s.id = 1))
           OR (v_key = 'kimyo' AND (lower(s.name) LIKE '%kim%' OR lower(s.name) LIKE '%хим%' OR s.id = 2))
           OR (v_key = 'matematika' AND (lower(s.name) LIKE '%mat%' OR lower(s.name) LIKE '%мат%' OR s.id = 3))
           OR replace(lower(s.name), ' ', '-') = lower(v_key)
           OR ('subject-' || s.id::text) = lower(v_key)
        ORDER BY s.id
        LIMIT 1;

        IF v_sub_id IS NOT NULL THEN
            INSERT INTO public.exam_portal_configs (subject_id, subject_key, config)
            VALUES (v_sub_id, v_key, COALESCE(v_bundle, '{}'::jsonb))
            ON CONFLICT (subject_id) DO NOTHING;
        END IF;
    END LOOP;
END $$;

-- Safe student-facing RPC: strips all answer keys before returning portal structure
CREATE OR REPLACE FUNCTION public._strip_exam_bundle_answers(p_bundle JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_mode      TEXT;
    v_variants  JSONB;
    v_new_vars  JSONB;
    v_var       JSONB;
    v_qs        JSONB;
    v_new_qs    JSONB;
    v_q         JSONB;
    v_out       JSONB := COALESCE(p_bundle, '{}'::jsonb);
BEGIN
    FOREACH v_mode IN ARRAY ARRAY['sertifikat', 'dtm'] LOOP
        v_variants := v_out -> v_mode;
        IF jsonb_typeof(v_variants) = 'array' THEN
            v_new_vars := '[]'::jsonb;
            FOR v_var IN SELECT value FROM jsonb_array_elements(v_variants) LOOP
                v_qs := v_var -> 'questions';
                IF jsonb_typeof(v_qs) = 'array' THEN
                    v_new_qs := '[]'::jsonb;
                    FOR v_q IN SELECT value FROM jsonb_array_elements(v_qs) LOOP
                        v_new_qs := v_new_qs || jsonb_build_array(
                            v_q - 'answer' - 'correct' - 'correctIndex' - 'correctOption' - 'correct_option_index' - 'answers'
                        );
                    END LOOP;
                    v_var := jsonb_set(v_var, '{questions}', v_new_qs);
                END IF;
                v_new_vars := v_new_vars || jsonb_build_array(v_var);
            END LOOP;
            v_out := jsonb_set(v_out, ARRAY[v_mode], v_new_vars);
        END IF;
    END LOOP;
    RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_exam_portal_public()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id  BIGINT := public.current_telegram_id();
    v_subjects JSONB := '{}'::jsonb;
    r          RECORD;
BEGIN
    IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin') AND v_user_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized';
    END IF;

    FOR r IN
        SELECT subject_key, config
        FROM public.exam_portal_configs
        ORDER BY subject_id
    LOOP
        v_subjects := jsonb_set(
            v_subjects,
            ARRAY[r.subject_key],
            public._strip_exam_bundle_answers(r.config)
        );
    END LOOP;

    RETURN jsonb_build_object('version', 1, 'subjects', v_subjects);
END;
$$;

REVOKE ALL ON FUNCTION public._strip_exam_bundle_answers(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._strip_exam_bundle_answers(JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.get_exam_portal_public() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_exam_portal_public() TO authenticated, service_role;

-- ============================================================================
-- PART B: Referrals — trigger on first Stars payment, max 5/day & 50/month per referrer
-- ============================================================================

INSERT INTO public.app_settings (key, value_json)
VALUES ('referral_bonus', '500'::jsonb)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.referrals
    ADD COLUMN IF NOT EXISTS reward_status TEXT,
    ADD COLUMN IF NOT EXISTS reward_amount INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rewarded_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reward_merchant_trans_id TEXT;

-- Mark pre-existing referrals as already handled under legacy /start flow so they don't double-credit
UPDATE public.referrals
SET reward_status = 'rewarded',
    rewarded_at = COALESCE(created_at, NOW())
WHERE reward_status IS NULL;

ALTER TABLE public.referrals
    ALTER COLUMN reward_status SET DEFAULT 'pending',
    ALTER COLUMN reward_status SET NOT NULL;

ALTER TABLE public.referrals DROP CONSTRAINT IF EXISTS referrals_reward_status_check;
ALTER TABLE public.referrals
    ADD CONSTRAINT referrals_reward_status_check
    CHECK (reward_status IN ('pending', 'rewarded', 'capped', 'cancelled'));

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_rewarded_at
    ON public.referrals (referrer_id, rewarded_at)
    WHERE reward_status = 'rewarded';

-- Replace complete_stars_payment: credit referral reward on user's FIRST completed Stars payment
CREATE OR REPLACE FUNCTION public.complete_stars_payment(
    p_merchant_trans_id  TEXT,
    p_user_id            BIGINT,
    p_total_stars        INTEGER,
    p_telegram_charge_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing          RECORD;
    v_payment           RECORD;
    v_balance           BIGINT;
    v_debt              BIGINT;
    v_credited          BIGINT;
    v_debt_repaid       BIGINT;
    v_balance_added     BIGINT;
    v_new_balance       BIGINT;
    v_new_debt          BIGINT;
    v_is_first_stars    BOOLEAN := FALSE;
    v_ref               RECORD;
    v_daily_rewards     INTEGER := 0;
    v_monthly_rewards   INTEGER := 0;
    v_ref_bonus         INTEGER := 500;
    v_referral_rewarded BOOLEAN := FALSE;
    v_referral_status   TEXT := NULL;
BEGIN
    IF p_telegram_charge_id IS NULL OR length(trim(p_telegram_charge_id)) = 0 THEN
        RAISE EXCEPTION 'Missing telegram_payment_charge_id';
    END IF;

    SELECT id, merchant_trans_id, user_id, xp_credited, status
    INTO v_existing
    FROM public.payments
    WHERE telegram_payment_charge_id = p_telegram_charge_id
    FOR UPDATE;

    IF FOUND THEN
        IF v_existing.merchant_trans_id <> p_merchant_trans_id OR v_existing.user_id <> p_user_id THEN
            RAISE EXCEPTION 'Duplicate telegram_payment_charge_id for mismatched order';
        END IF;
        SELECT COALESCE(balance, 0), COALESCE(debt, 0)
        INTO v_balance, v_debt
        FROM public.users
        WHERE telegram_id = p_user_id;

        RETURN jsonb_build_object(
            'ok', true,
            'already_paid', true,
            'xp_credited', COALESCE(v_existing.xp_credited, 0),
            'debt_repaid', 0,
            'balance_added', 0,
            'new_balance', COALESCE(v_balance, 0),
            'new_debt', COALESCE(v_debt, 0),
            'referral_rewarded', false
        );
    END IF;

    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE merchant_trans_id = p_merchant_trans_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment order not found';
    END IF;

    IF v_payment.provider <> 'stars' OR v_payment.currency <> 'XTR' THEN
        RAISE EXCEPTION 'Invalid payment provider or currency';
    END IF;

    IF v_payment.user_id <> p_user_id THEN
        RAISE EXCEPTION 'Payment order does not belong to user';
    END IF;

    IF COALESCE(v_payment.amount_minor, ROUND(COALESCE(v_payment.amount, 0))::bigint) <> p_total_stars THEN
        RAISE EXCEPTION 'Payment amount mismatch';
    END IF;

    IF v_payment.status = 'paid' THEN
        SELECT COALESCE(balance, 0), COALESCE(debt, 0)
        INTO v_balance, v_debt
        FROM public.users
        WHERE telegram_id = p_user_id;

        RETURN jsonb_build_object(
            'ok', true,
            'already_paid', true,
            'xp_credited', COALESCE(v_payment.xp_credited, 0),
            'debt_repaid', 0,
            'balance_added', 0,
            'new_balance', COALESCE(v_balance, 0),
            'new_debt', COALESCE(v_debt, 0),
            'referral_rewarded', false
        );
    END IF;

    IF v_payment.status <> 'pending' THEN
        RAISE EXCEPTION 'Invalid payment status: %', v_payment.status;
    END IF;

    SELECT COALESCE(balance, 0), COALESCE(debt, 0)
    INTO v_balance, v_debt
    FROM public.users
    WHERE telegram_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User not found';
    END IF;

    -- Check if this is the user's first completed Stars payment BEFORE updating status
    v_is_first_stars := NOT EXISTS (
        SELECT 1
        FROM public.payments p
        WHERE p.user_id = p_user_id
          AND p.provider = 'stars'
          AND p.status = 'paid'
          AND p.id <> v_payment.id
    );

    v_credited := GREATEST(0, COALESCE(v_payment.xp_credited, 0));
    v_debt_repaid := LEAST(v_debt, v_credited);
    v_balance_added := v_credited - v_debt_repaid;

    UPDATE public.payments
    SET status = 'paid',
        telegram_payment_charge_id = p_telegram_charge_id,
        updated_at = NOW()
    WHERE id = v_payment.id;

    UPDATE public.users
    SET debt = v_debt - v_debt_repaid,
        balance = v_balance + v_balance_added
    WHERE telegram_id = p_user_id
    RETURNING balance, debt INTO v_new_balance, v_new_debt;

    INSERT INTO public.transactions (user_id, amount, type, description)
    VALUES (
        p_user_id,
        v_credited::integer,
        'stars_topup',
        'Telegram Stars order ' || p_merchant_trans_id
            || CASE
                WHEN v_debt_repaid > 0
                    THEN ' (debt_repaid=' || v_debt_repaid || ', balance_added=' || v_balance_added || ')'
                ELSE ''
            END
    );

    -- Referral reward on first Stars payment (max 5/day and 50/month per referrer)
    IF v_is_first_stars THEN
        SELECT r.id, r.referrer_id, r.referred_id
        INTO v_ref
        FROM public.referrals r
        WHERE r.referred_id = p_user_id
          AND r.reward_status = 'pending'
        FOR UPDATE;

        IF FOUND AND v_ref.referrer_id IS NOT NULL AND v_ref.referrer_id <> p_user_id THEN
            -- Lock referrer row to serialize concurrent reward limit checks
            PERFORM 1
            FROM public.users u
            WHERE u.telegram_id = v_ref.referrer_id
            FOR UPDATE;

            IF FOUND THEN
                SELECT COUNT(*)::integer
                INTO v_daily_rewards
                FROM public.referrals r
                WHERE r.referrer_id = v_ref.referrer_id
                  AND r.reward_status = 'rewarded'
                  AND r.rewarded_at >= date_trunc('day', NOW());

                SELECT COUNT(*)::integer
                INTO v_monthly_rewards
                FROM public.referrals r
                WHERE r.referrer_id = v_ref.referrer_id
                  AND r.reward_status = 'rewarded'
                  AND r.rewarded_at >= date_trunc('month', NOW());

                SELECT COALESCE((value_json)::integer, 500)
                INTO v_ref_bonus
                FROM public.app_settings
                WHERE key = 'referral_bonus';

                v_ref_bonus := GREATEST(0, COALESCE(v_ref_bonus, 500));

                IF v_daily_rewards < 5 AND v_monthly_rewards < 50 THEN
                    UPDATE public.users
                    SET balance = COALESCE(balance, 0) + v_ref_bonus
                    WHERE telegram_id = v_ref.referrer_id;

                    UPDATE public.users
                    SET balance = COALESCE(balance, 0) + v_ref_bonus
                    WHERE telegram_id = p_user_id
                    RETURNING balance INTO v_new_balance;

                    INSERT INTO public.transactions (user_id, amount, type, description)
                    VALUES
                        (v_ref.referrer_id, v_ref_bonus, 'referral_bonus', 'Реферальный бонус'),
                        (p_user_id, v_ref_bonus, 'referral_bonus', 'Бонус за регистрацию по реферальной ссылке');

                    UPDATE public.referrals
                    SET reward_status = 'rewarded',
                        reward_amount = v_ref_bonus,
                        rewarded_at = NOW(),
                        reward_merchant_trans_id = p_merchant_trans_id
                    WHERE id = v_ref.id;

                    v_referral_rewarded := TRUE;
                    v_referral_status := 'rewarded';
                ELSE
                    UPDATE public.referrals
                    SET reward_status = 'capped',
                        reward_merchant_trans_id = p_merchant_trans_id
                    WHERE id = v_ref.id;

                    v_referral_status := 'capped';
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'already_paid', false,
        'xp_credited', v_credited,
        'debt_repaid', v_debt_repaid,
        'balance_added', v_balance_added,
        'new_balance', v_new_balance,
        'new_debt', v_new_debt,
        'referral_rewarded', v_referral_rewarded,
        'referral_status', v_referral_status
    );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_stars_payment(TEXT, BIGINT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_stars_payment(TEXT, BIGINT, INTEGER, TEXT) TO service_role;
