-- Rollback for Phase 5 migration (005_phase5_exam_portal_and_referrals.sql)
-- Note: restores complete_stars_payment from 004 manually if needed; drops Phase 5 objects.

DROP FUNCTION IF EXISTS public.get_exam_portal_public();
DROP FUNCTION IF EXISTS public._strip_exam_bundle_answers(JSONB);

DROP POLICY IF EXISTS exam_portal_configs_select_staff ON public.exam_portal_configs;
DROP POLICY IF EXISTS exam_portal_configs_insert_authorized ON public.exam_portal_configs;
DROP POLICY IF EXISTS exam_portal_configs_update_authorized ON public.exam_portal_configs;
DROP POLICY IF EXISTS exam_portal_configs_delete_superadmin ON public.exam_portal_configs;
DROP TABLE IF EXISTS public.exam_portal_configs;

DROP INDEX IF EXISTS public.idx_referrals_referrer_rewarded_at;
ALTER TABLE public.referrals DROP CONSTRAINT IF EXISTS referrals_reward_status_check;
ALTER TABLE public.referrals
    DROP COLUMN IF EXISTS reward_merchant_trans_id,
    DROP COLUMN IF EXISTS rewarded_at,
    DROP COLUMN IF EXISTS reward_amount,
    DROP COLUMN IF EXISTS reward_status;

DELETE FROM public.app_settings WHERE key = 'referral_bonus';
