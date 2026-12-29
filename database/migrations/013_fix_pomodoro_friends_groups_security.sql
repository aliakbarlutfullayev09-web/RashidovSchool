-- Phase 13 Security Migration: Harden Pomodoro, Friends, and Study Groups RPCs & fix recursive RLS
-- Fixes:
-- 1. Eliminates IDOR across SECURITY DEFINER RPCs from migrations 008, 010, 011, and 012
--    that accepted caller-supplied p_telegram_id / p_requester_id / p_caller_id.
--    All active callers (Vercel serverless APIs, backend/, RashidovApp/) execute via service_role.
-- 2. Pins search_path = public, pg_temp on all of those SECURITY DEFINER functions.
-- 3. Replaces recursive RLS policy study_group_members_select_same_group (which caused
--    PostgreSQL error 42P17: infinite recursion detected in policy) with a SECURITY DEFINER helper.

-- ============================================================================
-- PART A: Fix recursive RLS policies on study_groups & study_group_members
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id BIGINT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.study_group_members m
        WHERE m.group_id = p_group_id
          AND m.telegram_id = public.current_telegram_id()
    );
$$;

REVOKE ALL ON FUNCTION public.is_group_member(BIGINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(BIGINT) TO authenticated, service_role;

DROP POLICY IF EXISTS study_groups_select_member ON public.study_groups;
CREATE POLICY study_groups_select_member ON public.study_groups
    FOR SELECT TO authenticated
    USING (public.is_group_member(id));

DROP POLICY IF EXISTS study_group_members_select_same_group ON public.study_group_members;
CREATE POLICY study_group_members_select_same_group ON public.study_group_members
    FOR SELECT TO authenticated
    USING (public.is_group_member(group_id));

-- ============================================================================
-- PART B: Pin search_path & restrict EXECUTE to service_role only (zero IDOR)
-- ============================================================================

ALTER FUNCTION public.get_weekly_focus_rank(BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.get_weekly_focus_rank(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_weekly_focus_rank(BIGINT) TO service_role;

ALTER FUNCTION public.get_friends_overview(BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.get_friends_overview(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_friends_overview(BIGINT) TO service_role;

ALTER FUNCTION public.send_friend_request(BIGINT, BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.send_friend_request(BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_friend_request(BIGINT, BIGINT) TO service_role;

ALTER FUNCTION public.respond_friend_request(BIGINT, TEXT, BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.respond_friend_request(BIGINT, TEXT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.respond_friend_request(BIGINT, TEXT, BIGINT) TO service_role;

ALTER FUNCTION public.get_my_group_overview(BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.get_my_group_overview(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_group_overview(BIGINT) TO service_role;

ALTER FUNCTION public.join_group_by_code(TEXT, BIGINT, BOOLEAN) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.join_group_by_code(TEXT, BIGINT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(TEXT, BIGINT, BOOLEAN) TO service_role;

ALTER FUNCTION public.leave_my_group(BIGINT) SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.leave_my_group(BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leave_my_group(BIGINT) TO service_role;

ALTER FUNCTION public.admin_list_study_groups() SET search_path = public, pg_temp;
REVOKE ALL ON FUNCTION public.admin_list_study_groups() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_study_groups() TO service_role;
