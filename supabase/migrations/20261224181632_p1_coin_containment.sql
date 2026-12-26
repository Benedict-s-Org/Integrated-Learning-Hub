-- P1 containment: stop public rebuild, cleanup, and weekly-transfer RPC calls.
-- Does not change award, toilet, revert, or weekly settlement accounting.
-- pg_cron continues to call transfer_toilet_coins_weekly() as the database owner.
-- service_role remains able to run the weekly Edge Function after its own secret check.

REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM anon;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_reverted_records() TO service_role;

REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM anon;
REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly() TO service_role;
