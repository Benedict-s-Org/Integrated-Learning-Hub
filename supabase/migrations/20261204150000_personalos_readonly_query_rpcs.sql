-- PersonalOS bridge: read-only student lookup + today homework/missing.
-- No INSERT/UPDATE/DELETE. EXECUTE granted to service_role only.

CREATE OR REPLACE FUNCTION public.personalos_lookup_students(
  p_name text DEFAULT NULL,
  p_class text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  display_name text,
  username text,
  classes text[],
  class_number integer,
  role text,
  student_id character varying
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_class text := nullif(btrim(coalesce(p_class, '')), '');
BEGIN
  IF v_name IS NULL AND v_class IS NULL THEN
    RAISE EXCEPTION 'personalos_lookup_students requires p_name and/or p_class';
  END IF;

  RETURN QUERY
  SELECT
    u.id,
    u.display_name,
    u.username,
    COALESCE(u.classes, '{}'::text[]),
    u.class_number,
    u.role,
    u.student_id
  FROM public.users u
  WHERE u.role = 'user'
    AND (v_name IS NULL OR u.display_name ILIKE ('%' || v_name || '%') OR u.username ILIKE ('%' || v_name || '%'))
    AND (v_class IS NULL OR public.user_belongs_to_class(u.classes, v_class))
  ORDER BY u.class_number NULLS LAST, u.display_name NULLS LAST
  LIMIT 50;
END;
$$;

REVOKE ALL ON FUNCTION public.personalos_lookup_students(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.personalos_lookup_students(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.personalos_today_homework_missing(
  p_class text DEFAULT NULL,
  p_today date DEFAULT ((timezone('Asia/Hong_Kong', now()))::date)
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class text := nullif(btrim(coalesce(p_class, '')), '');
  v_assignments jsonb := '[]'::jsonb;
  v_missing jsonb := '[]'::jsonb;
  v_english jsonb := '[]'::jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(to_jsonb(row_data) ORDER BY row_data.class_name), '[]'::jsonb)
  INTO v_assignments
  FROM (
    SELECT dh.class_name, dh.date, dh.assignments
    FROM public.daily_homework dh
    WHERE dh.date = p_today
      AND (v_class IS NULL OR dh.class_name = v_class)
  ) AS row_data;

  SELECT COALESCE(jsonb_agg(to_jsonb(row_data) ORDER BY row_data.class_name, row_data.display_name), '[]'::jsonb)
  INTO v_missing
  FROM (
    SELECT
      l.id AS log_id,
      l.log_date,
      l.class AS class_name,
      l.student_id,
      l.status,
      l.missing_items,
      u.display_name,
      u.class_number,
      u.username
    FROM public.morning_duty_logs l
    JOIN public.users u ON u.id = l.student_id
    WHERE l.log_date = p_today
      AND lower(coalesce(l.status::text, '')) = 'missing'
      AND l.missing_items IS NOT NULL
      AND l.missing_items <> '{}'::jsonb
      AND (v_class IS NULL OR l.class = v_class)
  ) AS row_data;

  SELECT COALESCE(jsonb_agg(to_jsonb(row_data) ORDER BY row_data.class_name, row_data.item_name), '[]'::jsonb)
  INTO v_english
  FROM (
    SELECT
      e.record_date,
      e.class_name,
      e.subject,
      e.item_name,
      e.student_id,
      e.handed_in,
      e.needs_correction,
      e.is_complete,
      e.is_late,
      u.display_name,
      u.class_number,
      u.username
    FROM public.english_homework_checks e
    JOIN public.users u ON u.id = e.student_id
    WHERE e.record_date = p_today
      AND e.handed_in IS FALSE
      AND (v_class IS NULL OR e.class_name = v_class)
  ) AS row_data;

  RETURN jsonb_build_object(
    'date', p_today,
    'class_filter', v_class,
    'assignments', v_assignments,
    'missing_duty', v_missing,
    'english_not_handed_in', v_english
  );
END;
$$;

REVOKE ALL ON FUNCTION public.personalos_today_homework_missing(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.personalos_today_homework_missing(text, date) TO service_role;
