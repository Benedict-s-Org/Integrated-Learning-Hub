-- =============================================================================
-- users.class (text) → users.classes (text[]) — equal multi-class membership
-- Aligns with users.ecas[]. Drops legacy users.class after dependents are updated.
--
-- DO NOT APPLY to production until:
--   1) Git backup branch/tag exists (backup-single-class / backup-single-class-20261129)
--   2) public.users row backup is saved (see .dev/backups/BACKUP_USERS_INSTRUCTIONS.md)
--   3) App + edge code that reads users.class has been updated (or apply in same release)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Column + backfill + index
-- -----------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS classes text[] NOT NULL DEFAULT '{}';

UPDATE public.users
SET classes = ARRAY[btrim(class)]
WHERE class IS NOT NULL
  AND btrim(class) <> ''
  AND (classes = '{}' OR classes IS NULL);

UPDATE public.users
SET classes = COALESCE((
  SELECT array_agg(DISTINCT btrim(c) ORDER BY btrim(c))
  FROM unnest(COALESCE(classes, '{}'::text[])) AS c
  WHERE btrim(c) <> ''
), '{}'::text[]);

CREATE INDEX IF NOT EXISTS idx_users_classes_gin
  ON public.users USING GIN (classes);

-- -----------------------------------------------------------------------------
-- 2) Helpers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_belongs_to_class(p_classes text[], p_class text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p_class IS NOT NULL
    AND btrim(p_class) <> ''
    AND COALESCE(p_classes, '{}'::text[]) @> ARRAY[btrim(p_class)];
$$;

CREATE OR REPLACE FUNCTION public.user_classes_overlap_managed(p_classes text[], p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_staff_assignments a
    WHERE a.staff_user_id = p_user_id
      AND a.is_active = true
      AND public.user_belongs_to_class(p_classes, a.class_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.normalize_user_classes(p_classes text[])
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE((
    SELECT array_agg(DISTINCT btrim(c) ORDER BY btrim(c))
    FROM unnest(COALESCE(p_classes, '{}'::text[])) AS c
    WHERE btrim(c) <> ''
  ), '{}'::text[]);
$$;

-- Metadata → classes[] (supports legacy single "class" string or "classes" JSON array)
CREATE OR REPLACE FUNCTION public.classes_from_auth_metadata(p_meta jsonb)
RETURNS text[]
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_arr text[];
  v_legacy text;
BEGIN
  IF p_meta IS NULL THEN
    RETURN '{}'::text[];
  END IF;

  IF jsonb_typeof(p_meta->'classes') = 'array' THEN
    SELECT COALESCE(array_agg(DISTINCT btrim(x) ORDER BY btrim(x)), '{}'::text[])
      INTO v_arr
    FROM jsonb_array_elements_text(p_meta->'classes') AS t(x)
    WHERE btrim(x) <> '';
    RETURN COALESCE(v_arr, '{}'::text[]);
  END IF;

  v_legacy := btrim(COALESCE(p_meta->>'class', ''));
  IF v_legacy <> '' THEN
    RETURN ARRAY[v_legacy];
  END IF;

  RETURN '{}'::text[];
END;
$$;

-- -----------------------------------------------------------------------------
-- 3) RLS: class staff ↔ student classes overlap
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Class staff can view managed class students" ON public.users;
CREATE POLICY "Class staff can view managed class students"
ON public.users
FOR SELECT
TO authenticated
USING (
  public.is_class_staff(auth.uid())
  AND cardinality(COALESCE(classes, '{}'::text[])) > 0
  AND public.user_classes_overlap_managed(classes, auth.uid())
);

-- -----------------------------------------------------------------------------
-- 4) archive_class — remove class from arrays; coin reset only if unassigned
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.archive_class(TEXT, UUID, TEXT);
DROP FUNCTION IF EXISTS public.archive_class(TEXT, UUID, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.archive_class(
    p_class_name TEXT,
    p_archived_by UUID DEFAULT NULL,
    p_academic_year TEXT DEFAULT NULL,
    p_auto_recreate BOOLEAN DEFAULT TRUE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_operator_id UUID;
    v_user_count INT := 0;
    v_student RECORD;
    v_archive_time TIMESTAMPTZ := NOW();
    v_year_clean TEXT;
    v_base_name TEXT;
    v_archived_name TEXT;
    v_next_classes text[];
BEGIN
    v_operator_id := COALESCE(p_archived_by, auth.uid());
    v_year_clean := TRIM(COALESCE(
      NULLIF(p_academic_year, ''),
      TO_CHAR(v_archive_time, 'YYYY') || '-' || TO_CHAR(v_archive_time + INTERVAL '1 year', 'YYYY')
    ));
    v_base_name := TRIM(REGEXP_REPLACE(p_class_name, '\s*\(\d{2,4}(?:[-/]?\d{2,4})?[^)]*\)$', ''));
    IF v_base_name = '' THEN
        v_base_name := TRIM(p_class_name);
    END IF;
    v_archived_name := v_base_name || ' (' || v_year_clean || ')';

    IF v_operator_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.users
        WHERE id = v_operator_id
          AND role IN ('admin', 'super_admin')
    ) THEN
        RAISE EXCEPTION 'Unauthorized: Only administrators can archive a class';
    END IF;

    FOR v_student IN (
        SELECT
            u.id,
            u.display_name,
            u.classes,
            COALESCE(urd.coins, 0) AS current_coins,
            COALESCE(urd.virtual_coins, 0) AS current_virtual_coins
        FROM public.users u
        LEFT JOIN public.user_room_data urd ON urd.user_id = u.id
        WHERE public.user_belongs_to_class(u.classes, p_class_name)
           OR public.user_belongs_to_class(u.classes, v_archived_name)
    ) LOOP
        v_user_count := v_user_count + 1;

        v_next_classes := ARRAY(
          SELECT c FROM unnest(COALESCE(v_student.classes, '{}'::text[])) AS c
          WHERE btrim(c) <> ''
            AND btrim(c) <> btrim(p_class_name)
            AND btrim(c) <> btrim(v_archived_name)
        );

        IF cardinality(v_next_classes) = 0 THEN
            IF v_student.current_coins != 0 THEN
                INSERT INTO public.student_records (
                    student_id, type, message, coin_amount, created_by, is_virtual, created_at
                ) VALUES (
                    v_student.id, 'neutral',
                    '學年班別封存：金幣重設歸零 (' || v_year_clean || ')',
                    -v_student.current_coins, v_operator_id, FALSE, v_archive_time
                );
            END IF;

            IF v_student.current_virtual_coins != 0 THEN
                INSERT INTO public.student_records (
                    student_id, type, message, coin_amount, created_by, is_virtual, created_at
                ) VALUES (
                    v_student.id, 'neutral',
                    '學年班別封存：虛擬金幣重設歸零 (' || v_year_clean || ')',
                    -v_student.current_virtual_coins, v_operator_id, TRUE, v_archive_time
                );
            END IF;

            UPDATE public.user_room_data
            SET coins = 0,
                virtual_coins = 0,
                daily_counts = '{}'::jsonb,
                morning_status = 'todo',
                updated_at = v_archive_time
            WHERE user_id = v_student.id;

            UPDATE public.users
            SET classes = '{}'::text[],
                class_number = NULL
            WHERE id = v_student.id;
        ELSE
            UPDATE public.users
            SET classes = v_next_classes
            WHERE id = v_student.id;
        END IF;
    END LOOP;

    DELETE FROM public.classes WHERE name = v_archived_name;
    IF p_class_name <> v_base_name THEN
        DELETE FROM public.classes WHERE name = p_class_name;
    END IF;

    UPDATE public.classes
    SET name = v_archived_name,
        is_archived = TRUE,
        archived_at = v_archive_time,
        academic_year = v_year_clean
    WHERE name = p_class_name OR name = v_archived_name;

    IF NOT FOUND THEN
        INSERT INTO public.classes (name, is_archived, archived_at, academic_year)
        VALUES (v_archived_name, TRUE, v_archive_time, v_year_clean);
    END IF;

    IF p_auto_recreate THEN
        INSERT INTO public.classes (name, is_archived, academic_year)
        VALUES (v_base_name, FALSE, NULL)
        ON CONFLICT (name) DO UPDATE
        SET is_archived = FALSE, archived_at = NULL;
    END IF;

    NOTIFY pgrst, 'reload schema';

    RETURN jsonb_build_object(
        'success', TRUE,
        'base_class', v_base_name,
        'archived_class', v_archived_name,
        'academic_year', v_year_clean,
        'archived_students_count', v_user_count,
        'auto_recreated', p_auto_recreate,
        'archived_at', v_archive_time
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.archive_class(TEXT, UUID, TEXT, BOOLEAN) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5) Auth sync trigger → classes[]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  m_id uuid;
  v_classes text[];
BEGIN
  BEGIN
    IF (NEW.raw_user_meta_data->>'managed_by_id') IS NOT NULL AND (NEW.raw_user_meta_data->>'managed_by_id') <> '' THEN
      m_id := (NEW.raw_user_meta_data->>'managed_by_id')::uuid;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    m_id := NULL;
  END;

  v_classes := public.classes_from_auth_metadata(NEW.raw_user_meta_data);

  BEGIN
    INSERT INTO public.users (
      id,
      username,
      role,
      display_name,
      classes,
      managed_by_id,
      voice_preference,
      updated_at
    )
    VALUES (
      NEW.id,
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'role', 'user'),
      COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.email),
      v_classes,
      m_id,
      COALESCE(NEW.raw_user_meta_data->'voice_preference', '{}'::jsonb),
      now()
    )
    ON CONFLICT (id) DO UPDATE SET
      username = EXCLUDED.username,
      role = EXCLUDED.role,
      display_name = COALESCE(EXCLUDED.display_name, users.display_name),
      -- Only overwrite classes when metadata provided a non-empty list
      classes = CASE
        WHEN cardinality(EXCLUDED.classes) > 0 THEN EXCLUDED.classes
        ELSE users.classes
      END,
      managed_by_id = COALESCE(EXCLUDED.managed_by_id, users.managed_by_id),
      voice_preference = COALESCE(EXCLUDED.voice_preference, users.voice_preference),
      updated_at = now();
  EXCEPTION WHEN OTHERS THEN
    RAISE LOG '[handle_new_auth_user] Critical Error syncing user %: %', NEW.id, SQLERRM;
  END;

  BEGIN
    INSERT INTO public.user_room_data (
      user_id, placements, wall_placements, inventory, custom_catalog,
      custom_models, custom_walls, custom_floors, coins
    )
    VALUES (
      NEW.id, '[]'::jsonb, '[]'::jsonb,
      ARRAY['hk_stool', 'hk_table', 'hk_bed', 'basement_stairs'],
      '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, 0
    )
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.user_avatar_config (user_id, equipped_items, custom_offsets)
    VALUES (NEW.id, '{"outfit": "default", "skin": "default"}'::jsonb, '{}'::jsonb)
    ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE LOG '[handle_new_auth_user] Critical Error initializing peripheral tables for %: %', NEW.id, SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 6) get_student_prior_missing_homework — authorize via any overlapping class
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_student_prior_missing_homework(
  p_student_id uuid,
  p_today date DEFAULT (timezone('Asia/Hong_Kong', now()))::date
)
RETURNS TABLE (
  log_id uuid,
  log_date date,
  class text,
  student_id uuid,
  status text,
  missing_items jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_classes text[];
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT COALESCE(u.classes, '{}'::text[]) INTO v_classes
  FROM public.users u
  WHERE u.id = p_student_id;

  IF NOT public.is_admin(v_actor)
     AND NOT public.user_classes_overlap_managed(v_classes, v_actor)
     AND NOT EXISTS (
       SELECT 1
       FROM public.morning_duty_logs l
       WHERE l.student_id = p_student_id
         AND public.is_authorized_for_class(v_actor, l.class)
     ) THEN
    RAISE EXCEPTION 'Not authorized for student %', p_student_id;
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.log_date,
    l.class,
    l.student_id,
    l.status::text,
    l.missing_items
  FROM public.morning_duty_logs l
  WHERE l.student_id = p_student_id
    AND l.log_date < p_today
    AND lower(coalesce(l.status::text, '')) = 'missing'
    AND l.missing_items IS NOT NULL
    AND l.missing_items <> '{}'::jsonb
  ORDER BY l.log_date ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_prior_missing_homework(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_prior_missing_homework(uuid, date) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7) Morning duty: roster from classes @> ARRAY[p_class]
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.initialize_morning_duty_logs(
    p_class text, p_date date DEFAULT ((now() at time zone 'Asia/Hong_Kong')::date)
) RETURNS void AS $$
DECLARE v_actor_id uuid := auth.uid();
BEGIN
    IF NOT public.is_authorized_for_class(v_actor_id, p_class) THEN
        RAISE EXCEPTION 'Not authorized for class %', p_class;
    END IF;
    INSERT INTO public.morning_duty_logs (log_date, student_id, class, status, set_by)
    SELECT p_date, id, p_class, 'todo', 'system'
    FROM public.users
    WHERE public.user_belongs_to_class(classes, p_class) AND role = 'user'
    ON CONFLICT (log_date, student_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.capture_morning_duty_snapshot_0830(
    p_class text, p_date date DEFAULT ((now() at time zone 'Asia/Hong_Kong')::date)
) RETURNS void AS $$
DECLARE v_actor_id uuid := auth.uid();
BEGIN
    IF NOT public.is_authorized_for_class(v_actor_id, p_class) THEN
        RAISE EXCEPTION 'Not authorized for class %', p_class;
    END IF;
    INSERT INTO public.morning_duty_logs (log_date, student_id, class, status, set_by)
    SELECT p_date, id, p_class, 'todo', 'system'
    FROM public.users
    WHERE public.user_belongs_to_class(classes, p_class) AND role = 'user'
    ON CONFLICT (log_date, student_id) DO NOTHING;
    PERFORM set_config('app.morning_duty_event_type', 'snapshot_0830', true);
    UPDATE public.morning_duty_logs l SET snapshot_0830 = l.status, updated_at = now()
    WHERE l.class = p_class AND l.log_date = p_date AND l.snapshot_0830 IS NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.capture_morning_duty_snapshot_0835(
    p_class text, p_date date DEFAULT ((now() at time zone 'Asia/Hong_Kong')::date)
) RETURNS void AS $$
DECLARE v_actor_id uuid := auth.uid();
BEGIN
    IF NOT public.is_authorized_for_class(v_actor_id, p_class) THEN
        RAISE EXCEPTION 'Not authorized for class %', p_class;
    END IF;
    INSERT INTO public.morning_duty_logs (log_date, student_id, class, status, set_by)
    SELECT p_date, id, p_class, 'todo', 'system'
    FROM public.users
    WHERE public.user_belongs_to_class(classes, p_class) AND role = 'user'
    ON CONFLICT (log_date, student_id) DO NOTHING;
    PERFORM set_config('app.morning_duty_event_type', 'snapshot_0835', true);
    UPDATE public.morning_duty_logs l SET snapshot_0835 = l.status, updated_at = now()
    WHERE l.class = p_class AND l.log_date = p_date AND l.snapshot_0835 IS NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS public.get_morning_duty_stats(text, date, date);
CREATE OR REPLACE FUNCTION public.get_morning_duty_stats(
    p_class text, p_start date, p_end date
) RETURNS TABLE (
    student_id uuid, username text, display_name text,
    total_days bigint, submitted_days bigint, missing_days bigint, absent_days bigint,
    exempted_days bigint,
    needs_reminding_days bigint, ignored_after_reminding_days bigint,
    outstanding_days bigint, submission_rate numeric
) AS $$
DECLARE v_actor_id uuid := auth.uid();
BEGIN
    IF NOT public.is_authorized_for_class(v_actor_id, p_class) THEN
        RAISE EXCEPTION 'Not authorized to view stats for class %', p_class;
    END IF;
    RETURN QUERY
    SELECT
        u.id AS student_id, u.username, u.display_name,
        COALESCE(COUNT(l.id), 0)::bigint AS total_days,
        COALESCE(SUM(CASE WHEN l.status = 'submitted' THEN 1 ELSE 0 END), 0)::bigint AS submitted_days,
        COALESCE(SUM(CASE WHEN l.status = 'missing' THEN 1 ELSE 0 END), 0)::bigint AS missing_days,
        COALESCE(SUM(CASE WHEN l.status = 'absent' THEN 1 ELSE 0 END), 0)::bigint AS absent_days,
        COALESCE(SUM(CASE WHEN l.status = 'exempted' THEN 1 ELSE 0 END), 0)::bigint AS exempted_days,
        COALESCE(SUM(CASE WHEN l.snapshot_0830 = 'todo' AND l.status = 'submitted' THEN 1 ELSE 0 END), 0)::bigint AS needs_reminding_days,
        COALESCE(SUM(CASE WHEN l.snapshot_0835 IN ('todo', 'missing') THEN 1 ELSE 0 END), 0)::bigint AS ignored_after_reminding_days,
        COALESCE(SUM(CASE WHEN l.status = 'missing' AND l.made_up = false THEN 1 ELSE 0 END), 0)::bigint AS outstanding_days,
        CASE WHEN COUNT(l.id) > 0
            THEN ROUND((SUM(CASE WHEN l.status = 'submitted' THEN 1 ELSE 0 END)::numeric / COUNT(l.id)::numeric) * 100, 2)
            ELSE 0.00 END AS submission_rate
    FROM public.users u
    LEFT JOIN public.morning_duty_logs l ON u.id = l.student_id AND l.log_date BETWEEN p_start AND p_end
    WHERE public.user_belongs_to_class(u.classes, p_class) AND u.role = 'user'
    GROUP BY u.id, u.username, u.display_name;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.get_morning_duty_stats(text, date, date) TO authenticated;

-- -----------------------------------------------------------------------------
-- 8) Analytics — return classes[]; filter with @>; unnest for class summaries
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_all_students_performance();
DROP FUNCTION IF EXISTS public.get_all_students_performance(text);

CREATE OR REPLACE FUNCTION public.get_all_students_performance(p_class_name text DEFAULT NULL)
RETURNS TABLE (
  user_id uuid,
  username text,
  display_name text,
  classes text[],
  class_number int,
  spelling_practices bigint,
  spelling_avg_accuracy numeric,
  proofreading_practices bigint,
  proofreading_avg_accuracy numeric,
  memorization_sessions bigint,
  sr_attempts bigint,
  sr_avg_accuracy numeric,
  reading_attempts bigint,
  reading_perfect_count bigint,
  total_practices bigint,
  overall_avg_accuracy numeric,
  last_activity timestamptz,
  total_time_minutes bigint
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    u.id AS user_id,
    u.username,
    COALESCE(u.display_name, u.username) AS display_name,
    u.classes,
    u.class_number,
    COALESCE(spelling_stats.practice_count, 0) AS spelling_practices,
    COALESCE(spelling_stats.avg_accuracy, 0) AS spelling_avg_accuracy,
    COALESCE(proofreading_stats.practice_count, 0) AS proofreading_practices,
    COALESCE(proofreading_stats.avg_accuracy, 0) AS proofreading_avg_accuracy,
    COALESCE(memorization_stats.session_count, 0) AS memorization_sessions,
    COALESCE(sr_stats.attempt_count, 0) AS sr_attempts,
    COALESCE(sr_stats.avg_accuracy, 0) AS sr_avg_accuracy,
    COALESCE(reading_stats.response_count, 0) AS reading_attempts,
    COALESCE(reading_stats.perfect_count, 0) AS reading_perfect_count,
    COALESCE(spelling_stats.practice_count, 0) +
      COALESCE(proofreading_stats.practice_count, 0) +
      COALESCE(memorization_stats.session_count, 0) +
      COALESCE(sr_stats.attempt_count, 0) +
      COALESCE(reading_stats.response_count, 0) AS total_practices,
    COALESCE(
      ROUND(
        (COALESCE(spelling_stats.avg_accuracy, 0) * COALESCE(spelling_stats.practice_count, 0) +
         COALESCE(proofreading_stats.avg_accuracy, 0) * COALESCE(proofreading_stats.practice_count, 0) +
         COALESCE(sr_stats.avg_accuracy, 0) * COALESCE(sr_stats.attempt_count, 0) +
         COALESCE(reading_stats.avg_accuracy, 0) * COALESCE(reading_stats.response_count, 0)) /
        NULLIF(COALESCE(spelling_stats.practice_count, 0) +
               COALESCE(proofreading_stats.practice_count, 0) +
               COALESCE(sr_stats.attempt_count, 0) +
               COALESCE(reading_stats.response_count, 0), 0),
        1
      ),
      0
    ) AS overall_avg_accuracy,
    GREATEST(
      spelling_stats.last_practice,
      proofreading_stats.last_practice,
      memorization_stats.last_session,
      sr_stats.last_attempt,
      reading_stats.last_response
    ) AS last_activity,
    COALESCE(spelling_stats.total_time, 0) +
      COALESCE(proofreading_stats.total_time, 0) +
      COALESCE(memorization_stats.total_time, 0) +
      COALESCE(sr_stats.total_time, 0) AS total_time_minutes
  FROM users u
  LEFT JOIN (
    SELECT user_id, COUNT(*) AS practice_count,
      ROUND(AVG(accuracy_percentage), 1) AS avg_accuracy,
      MAX(completed_at) AS last_practice,
      ROUND(SUM(time_spent_seconds) / 60.0) AS total_time
    FROM spelling_practice_results GROUP BY user_id
  ) AS spelling_stats ON u.id = spelling_stats.user_id
  LEFT JOIN (
    SELECT user_id, COUNT(*) AS practice_count,
      ROUND(AVG(accuracy_percentage), 1) AS avg_accuracy,
      MAX(completed_at) AS last_practice,
      ROUND(SUM(time_spent_seconds) / 60.0) AS total_time
    FROM proofreading_practice_results GROUP BY user_id
  ) AS proofreading_stats ON u.id = proofreading_stats.user_id
  LEFT JOIN (
    SELECT user_id, COUNT(*) AS session_count,
      MAX(completed_at) AS last_session,
      ROUND(SUM(session_duration_seconds) / 60.0) AS total_time
    FROM memorization_practice_sessions GROUP BY user_id
  ) AS memorization_stats ON u.id = memorization_stats.user_id
  LEFT JOIN (
    SELECT user_id, COUNT(*) AS attempt_count,
      ROUND(AVG(CASE WHEN is_correct THEN 100 ELSE 0 END), 1) AS avg_accuracy,
      MAX(created_at) AS last_attempt,
      ROUND(SUM(response_time_ms) / 60000.0) AS total_time
    FROM spaced_repetition_attempts GROUP BY user_id
  ) AS sr_stats ON u.id = sr_stats.user_id
  LEFT JOIN (
    SELECT student_id, COUNT(*) AS response_count,
      COUNT(*) FILTER (WHERE answer_status = 'perfect') as perfect_count,
      ROUND(AVG(CASE WHEN answer_status = 'perfect' THEN 100 ELSE 0 END), 1) as avg_accuracy,
      MAX(created_at) AS last_response
    FROM reading_student_responses GROUP BY student_id
  ) AS reading_stats ON u.id = reading_stats.student_id
  WHERE u.role = 'user'
    AND (
      p_class_name IS NULL
      OR public.user_belongs_to_class(u.classes, p_class_name)
    )
  ORDER BY total_practices DESC, overall_avg_accuracy DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_class_analytics_summary(
  date_from timestamptz DEFAULT NULL,
  date_to timestamptz DEFAULT NULL
)
RETURNS SETOF jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH user_class_rows AS (
    SELECT
      u.id AS user_id,
      COALESCE(NULLIF(btrim(c), ''), 'Unassigned') AS class_name
    FROM users u
    LEFT JOIN LATERAL unnest(
      CASE
        WHEN cardinality(COALESCE(u.classes, '{}'::text[])) = 0 THEN ARRAY['Unassigned']
        ELSE u.classes
      END
    ) AS c ON true
    WHERE u.role = 'user'
  ),
  classes AS (
    SELECT DISTINCT class_name FROM user_class_rows
  ),
  spelling_stats AS (
    SELECT ucr.class_name,
      COUNT(*) as total_practices,
      ROUND(AVG(accuracy_percentage), 1) as average_accuracy,
      ROUND(SUM(time_spent_seconds) / 60.0, 1) as total_time_minutes
    FROM spelling_practice_results spr
    JOIN user_class_rows ucr ON spr.user_id = ucr.user_id
    WHERE (date_from IS NULL OR spr.completed_at >= date_from)
      AND (date_to IS NULL OR spr.completed_at <= date_to)
    GROUP BY ucr.class_name
  ),
  proofreading_stats AS (
    SELECT ucr.class_name,
      COUNT(*) as total_practices,
      ROUND(AVG(accuracy_percentage), 1) as average_accuracy,
      ROUND(SUM(time_spent_seconds) / 60.0, 1) as total_time_minutes
    FROM proofreading_practice_results ppr
    JOIN user_class_rows ucr ON ppr.user_id = ucr.user_id
    WHERE (date_from IS NULL OR ppr.completed_at >= date_from)
      AND (date_to IS NULL OR ppr.completed_at <= date_to)
    GROUP BY ucr.class_name
  ),
  memorization_stats AS (
    SELECT ucr.class_name,
      COUNT(*) as total_sessions,
      ROUND(SUM(session_duration_seconds) / 60.0, 1) as total_time_minutes
    FROM memorization_practice_sessions mps
    JOIN user_class_rows ucr ON mps.user_id = ucr.user_id
    WHERE (date_from IS NULL OR mps.completed_at >= date_from)
      AND (date_to IS NULL OR mps.completed_at <= date_to)
    GROUP BY ucr.class_name
  ),
  sr_stats AS (
    SELECT ucr.class_name,
      COUNT(*) as total_attempts,
      ROUND(AVG(CASE WHEN sra.is_correct THEN 100 ELSE 0 END), 1) as average_accuracy,
      ROUND(SUM(sra.response_time_ms) / 60000.0, 1) as total_time_minutes
    FROM spaced_repetition_attempts sra
    JOIN user_class_rows ucr ON sra.user_id = ucr.user_id
    WHERE (date_from IS NULL OR sra.created_at >= date_from)
      AND (date_to IS NULL OR sra.created_at <= date_to)
    GROUP BY ucr.class_name
  ),
  reading_stats AS (
    SELECT ucr.class_name,
      COUNT(*) as total_responses,
      COUNT(*) FILTER (WHERE rsr.answer_status = 'perfect') as perfect_responses,
      ROUND(AVG(CASE WHEN rsr.answer_status = 'perfect' THEN 100 ELSE 0 END), 1) as average_accuracy
    FROM reading_student_responses rsr
    JOIN user_class_rows ucr ON rsr.student_id = ucr.user_id
    WHERE (date_from IS NULL OR rsr.created_at >= date_from)
      AND (date_to IS NULL OR rsr.created_at <= date_to)
    GROUP BY ucr.class_name
  )
  SELECT
    jsonb_build_object(
      'class_name', c.class_name,
      'spelling', jsonb_build_object(
        'total_practices', COALESCE(s.total_practices, 0),
        'average_accuracy', COALESCE(s.average_accuracy, 0),
        'total_time_minutes', COALESCE(s.total_time_minutes, 0)
      ),
      'proofreading', jsonb_build_object(
        'total_practices', COALESCE(p.total_practices, 0),
        'average_accuracy', COALESCE(p.average_accuracy, 0),
        'total_time_minutes', COALESCE(p.total_time_minutes, 0)
      ),
      'memorization', jsonb_build_object(
        'total_sessions', COALESCE(m.total_sessions, 0),
        'total_time_minutes', COALESCE(m.total_time_minutes, 0)
      ),
      'spaced_repetition', jsonb_build_object(
        'total_attempts', COALESCE(sr.total_attempts, 0),
        'average_accuracy', COALESCE(sr.average_accuracy, 0),
        'total_time_minutes', COALESCE(sr.total_time_minutes, 0)
      ),
      'reading', jsonb_build_object(
        'total_responses', COALESCE(r.total_responses, 0),
        'perfect_responses', COALESCE(r.perfect_responses, 0),
        'average_accuracy', COALESCE(r.average_accuracy, 0)
      )
    )
  FROM classes c
  LEFT JOIN spelling_stats s ON c.class_name = s.class_name
  LEFT JOIN proofreading_stats p ON c.class_name = p.class_name
  LEFT JOIN memorization_stats m ON c.class_name = m.class_name
  LEFT JOIN sr_stats sr ON c.class_name = sr.class_name
  LEFT JOIN reading_stats r ON c.class_name = r.class_name
  ORDER BY c.class_name;
END;
$$;

DROP FUNCTION IF EXISTS public.get_class_coin_stats(text);
CREATE OR REPLACE FUNCTION public.get_class_coin_stats(p_class_name text)
RETURNS TABLE (
  display_name text,
  actual_user_id uuid,
  current_coins int,
  manual_record_total bigint,
  automated_potential bigint,
  total_historical_potential bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH student_manual AS (
    SELECT sr.student_id, SUM(sr.coin_amount) as total_manual
    FROM student_records sr
    GROUP BY sr.student_id
  ),
  student_practice AS (
    SELECT
      u.id as user_id,
      COALESCE(s.count * 5, 0) + COALESCE(p.count * 5, 0) + COALESCE(m.count * 5, 0) as total_practice_potential
    FROM users u
    LEFT JOIN (SELECT user_id, COUNT(*) as count FROM spelling_practice_results GROUP BY user_id) s ON u.id = s.user_id
    LEFT JOIN (SELECT user_id, COUNT(*) as count FROM proofreading_practice_results GROUP BY user_id) p ON u.id = p.user_id
    LEFT JOIN (SELECT user_id, COUNT(*) as count FROM memorization_practice_sessions GROUP BY user_id) m ON u.id = m.user_id
  )
  SELECT
    COALESCE(u.display_name, u.username) as display_name,
    u.id,
    COALESCE(urd.coins, 0) as current_coins,
    COALESCE(sm.total_manual, 0) as manual_record_total,
    COALESCE(sp.total_practice_potential, 0) as automated_potential,
    COALESCE(sm.total_manual, 0) + COALESCE(sp.total_practice_potential, 0) as total_historical_potential
  FROM users u
  LEFT JOIN user_room_data urd ON u.id = urd.user_id
  LEFT JOIN student_manual sm ON u.id = sm.student_id
  LEFT JOIN student_practice sp ON u.id = sp.user_id
  WHERE u.role = 'user'
    AND (
      p_class_name IS NULL
      OR public.user_belongs_to_class(u.classes, p_class_name)
    )
  ORDER BY current_coins DESC;
END;
$$;

-- -----------------------------------------------------------------------------
-- 9) Drop legacy column (after dependents updated above)
-- -----------------------------------------------------------------------------
ALTER TABLE public.users DROP COLUMN IF EXISTS class;

NOTIFY pgrst, 'reload schema';
