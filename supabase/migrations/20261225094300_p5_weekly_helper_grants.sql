-- P5 follow-up: keep weekly helper functions off public client roles.
-- Settlement still runs through postgres / service_role only.

REVOKE ALL ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) FROM anon;
REVOKE ALL ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) TO postgres;
GRANT EXECUTE ON FUNCTION public.coin_settled_school_week_start(TIMESTAMPTZ) TO service_role;

REVOKE ALL ON FUNCTION public.coin_weekly_holiday_count(DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.coin_weekly_holiday_count(DATE) FROM anon;
REVOKE ALL ON FUNCTION public.coin_weekly_holiday_count(DATE) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.coin_weekly_holiday_count(DATE) TO postgres;
GRANT EXECUTE ON FUNCTION public.coin_weekly_holiday_count(DATE) TO service_role;
