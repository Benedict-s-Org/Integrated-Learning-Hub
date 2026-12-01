-- Resolve a login local-part / username to a full email for Supabase Auth.
-- Callable by anon before sign-in (bypasses users RLS via SECURITY DEFINER).
-- Returns:
--   - full email when exactly one match
--   - 'MULTIPLE_MATCHES' when the local-part matches multiple accounts
--   - NULL when no match (caller should show generic auth failure)

CREATE OR REPLACE FUNCTION public.resolve_login_email(login_input text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_input text;
  v_emails text[];
BEGIN
  v_input := lower(btrim(COALESCE(login_input, '')));

  IF v_input = '' THEN
    RETURN NULL;
  END IF;

  -- Already a full email (or email-shaped input): pass through unchanged.
  IF position('@' IN v_input) > 0 THEN
    RETURN v_input;
  END IF;

  SELECT ARRAY_AGG(DISTINCT resolved_email ORDER BY resolved_email)
  INTO v_emails
  FROM (
    SELECT lower(
      COALESCE(
        NULLIF(btrim(au.email), ''),
        NULLIF(btrim(u.email), ''),
        NULLIF(btrim(u.username), '')
      )
    ) AS resolved_email
    FROM public.users u
    LEFT JOIN auth.users au ON au.id = u.id
    WHERE
      lower(COALESCE(u.username, '')) = v_input
      OR lower(COALESCE(u.email, '')) = v_input
      OR u.username ILIKE v_input || '@%'
      OR COALESCE(u.email, '') ILIKE v_input || '@%'
  ) matches
  WHERE resolved_email IS NOT NULL
    AND resolved_email <> '';

  IF v_emails IS NULL OR cardinality(v_emails) = 0 THEN
    RETURN NULL;
  ELSIF cardinality(v_emails) = 1 THEN
    RETURN v_emails[1];
  ELSE
    RETURN 'MULTIPLE_MATCHES';
  END IF;
END;
$$;

COMMENT ON FUNCTION public.resolve_login_email(text) IS
  'Maps a username or email local-part to a single auth email for login. Returns MULTIPLE_MATCHES when ambiguous.';

REVOKE ALL ON FUNCTION public.resolve_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO anon;
GRANT EXECUTE ON FUNCTION public.resolve_login_email(text) TO authenticated;
