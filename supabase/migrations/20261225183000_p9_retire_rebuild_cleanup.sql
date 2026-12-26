-- P9: retire rebuild as a balance write tool and keep cleanup as Progress Log hygiene.
-- Does not rewrite existing balances, historical toilet rows, shop, house, archive, or Google Sheets.
-- Review remains the existing read-only coin discrepancy report.

CREATE OR REPLACE FUNCTION public.rebuild_user_balances(p_user_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'rebuild_user_balances is retired as a balance write tool. Use the read-only coin discrepancy report.';
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_old_reverted_records()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.student_records
  WHERE is_reverted = TRUE
    AND reverted_at < (NOW() - INTERVAL '30 days');

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_student_record_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN OLD;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) TO service_role;

REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM anon;
REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_old_reverted_records() TO service_role;
