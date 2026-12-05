/*
  # Restore spelling/proofreading ranking RPCs after users.class → users.classes[]

  Progress page calls:
    - get_spelling_rankings
    - get_proofreading_rankings

  Those functions disappeared from production (404 on /rest/v1/rpc/...) after the
  single `users.class` text column was replaced by `users.classes text[]`.
  Recreate them using classes[], keeping a text `class` column for API compatibility
  (primary / joined class labels).
*/

DROP FUNCTION IF EXISTS public.get_spelling_rankings();
DROP FUNCTION IF EXISTS public.get_proofreading_rankings();

CREATE OR REPLACE FUNCTION public.get_spelling_rankings()
RETURNS TABLE (
  user_id uuid,
  username text,
  total_practices bigint,
  average_accuracy numeric,
  rank bigint,
  class text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  SELECT
    u.id AS user_id,
    u.username,
    COUNT(spr.id) AS total_practices,
    ROUND(AVG(spr.accuracy_percentage), 1) AS average_accuracy,
    RANK() OVER (
      ORDER BY AVG(spr.accuracy_percentage) DESC, COUNT(spr.id) DESC
    ) AS rank,
    NULLIF(array_to_string(COALESCE(u.classes, '{}'::text[]), ', '), '') AS class
  FROM public.users u
  INNER JOIN public.spelling_practice_results spr ON u.id = spr.user_id
  WHERE u.role = 'user'
  GROUP BY u.id, u.username, u.classes
  HAVING COUNT(spr.id) >= 3
  ORDER BY rank;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_proofreading_rankings()
RETURNS TABLE (
  user_id uuid,
  username text,
  total_practices bigint,
  average_accuracy numeric,
  rank bigint,
  class text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN QUERY
  SELECT
    u.id AS user_id,
    u.username,
    COUNT(ppr.id) AS total_practices,
    ROUND(AVG(ppr.accuracy_percentage), 1) AS average_accuracy,
    RANK() OVER (
      ORDER BY AVG(ppr.accuracy_percentage) DESC, COUNT(ppr.id) DESC
    ) AS rank,
    NULLIF(array_to_string(COALESCE(u.classes, '{}'::text[]), ', '), '') AS class
  FROM public.users u
  INNER JOIN public.proofreading_practice_results ppr ON u.id = ppr.user_id
  WHERE u.role = 'user'
  GROUP BY u.id, u.username, u.classes
  HAVING COUNT(ppr.id) >= 3
  ORDER BY rank;
END;
$$;

GRANT ALL ON FUNCTION public.get_spelling_rankings() TO anon;
GRANT ALL ON FUNCTION public.get_spelling_rankings() TO authenticated;
GRANT ALL ON FUNCTION public.get_spelling_rankings() TO service_role;

GRANT ALL ON FUNCTION public.get_proofreading_rankings() TO anon;
GRANT ALL ON FUNCTION public.get_proofreading_rankings() TO authenticated;
GRANT ALL ON FUNCTION public.get_proofreading_rankings() TO service_role;
