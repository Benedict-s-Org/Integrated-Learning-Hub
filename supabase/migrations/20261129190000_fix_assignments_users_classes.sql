-- Fix assignment hub RPCs/triggers after users.class → users.classes[].
-- assigned_class snapshot: prefer a targeted class name the student belongs to, else first classes[].

CREATE OR REPLACE FUNCTION public.assignment_class_snapshot(
  p_user_id uuid,
  p_target_class_names text[] DEFAULT NULL
)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT t
      FROM unnest(COALESCE(p_target_class_names, '{}'::text[])) AS t
      WHERE public.user_belongs_to_class(u.classes, t)
      LIMIT 1
    ),
    (
      SELECT c
      FROM unnest(COALESCE(u.classes, '{}'::text[])) AS c
      LIMIT 1
    )
  )
  FROM public.users u
  WHERE u.id = p_user_id;
$$;

-- Patch create_assignments_unified (10-arg): class membership via classes[]
CREATE OR REPLACE FUNCTION public.create_assignments_unified(
  p_exercise_type text,
  p_exercise_id uuid DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_due_date timestamptz DEFAULT NULL,
  p_target_user_ids uuid[] DEFAULT NULL,
  p_target_class_names text[] DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_reward_coins integer DEFAULT NULL,
  p_source text DEFAULT 'teacher',
  p_actor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor uuid := COALESCE(auth.uid(), p_actor_id);
  v_role text;
  v_user_ids uuid[] := ARRAY[]::uuid[];
  v_uid uuid;
  v_class text;
  v_title text;
  v_status text;
  v_source text := COALESCE(NULLIF(p_source, ''), 'teacher');
  v_meta jsonb := COALESCE(p_metadata, '{}'::jsonb);
  v_hub_id uuid;
  v_legacy_id uuid;
  v_legacy_table text;
  v_inserted int := 0;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_hw_date date;
  v_hw_class text;
  v_hw_subject text;
  v_hw_detail text;
  v_hw_name text;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT u.role INTO v_role FROM public.users u WHERE u.id = v_actor;
  IF v_role IS DISTINCT FROM 'admin' AND v_role IS DISTINCT FROM 'class_staff' THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  IF p_exercise_type = 'mindmap' THEN
    RAISE EXCEPTION 'Mindmap assignments are not available yet';
  END IF;
  IF p_exercise_type IN ('quiz', 'flashcards') THEN
    RAISE EXCEPTION 'Exercise type % is not available until Phase 4', p_exercise_type;
  END IF;
  IF p_exercise_type NOT IN (
    'spelling', 'memorization', 'proofreading', 'reading',
    'srs', 'learning_system', 'study_plan', 'offline_manual'
  ) THEN
    RAISE EXCEPTION 'Invalid exercise type: %', p_exercise_type;
  END IF;

  IF v_source NOT IN ('teacher', 'auto_recommend', 'offline_manual') THEN
    RAISE EXCEPTION 'Invalid source: %', v_source;
  END IF;

  IF p_exercise_type = 'learning_system' AND (v_meta->>'grade_key') IS NULL THEN
    RAISE EXCEPTION 'learning_system requires metadata.grade_key';
  END IF;

  IF p_target_user_ids IS NOT NULL THEN
    v_user_ids := v_user_ids || p_target_user_ids;
  END IF;

  IF p_target_class_names IS NOT NULL AND array_length(p_target_class_names, 1) IS NOT NULL THEN
    v_user_ids := v_user_ids || ARRAY(
      SELECT u.id
      FROM public.users u
      WHERE COALESCE(u.role, 'user') = 'user'
        AND u.classes && p_target_class_names
    );
  END IF;

  SELECT ARRAY(SELECT DISTINCT x FROM unnest(v_user_ids) AS x WHERE x IS NOT NULL)
  INTO v_user_ids;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one student or class';
  END IF;

  v_title := NULLIF(trim(COALESCE(p_title, '')), '');
  IF v_title IS NULL THEN
    IF p_exercise_type = 'spelling' THEN
      SELECT sp.title INTO v_title FROM public.spelling_practices sp WHERE sp.id = p_exercise_id;
    ELSIF p_exercise_type = 'memorization' THEN
      SELECT sc.title INTO v_title FROM public.saved_contents sc WHERE sc.id = p_exercise_id;
    ELSIF p_exercise_type = 'proofreading' THEN
      SELECT pp.title INTO v_title FROM public.proofreading_practices pp WHERE pp.id = p_exercise_id;
    ELSIF p_exercise_type = 'reading' THEN
      SELECT rp.title INTO v_title FROM public.reading_practices rp WHERE rp.id = p_exercise_id;
    ELSIF p_exercise_type = 'srs' THEN
      SELECT srs.title INTO v_title FROM public.spaced_repetition_sets srs WHERE srs.id = p_exercise_id;
    ELSIF p_exercise_type = 'study_plan' THEN
      SELECT sp.title INTO v_title FROM public.spaced_repetition_study_plans sp WHERE sp.id = p_exercise_id;
    ELSIF p_exercise_type = 'learning_system' THEN
      v_title := 'Learning System practice';
    ELSIF p_exercise_type = 'offline_manual' THEN
      v_title := COALESCE(v_meta->>'name', v_meta->>'title', 'Offline homework');
    END IF;
  END IF;
  v_title := COALESCE(v_title, 'Untitled assignment');

  v_status := CASE
    WHEN p_exercise_type IN ('srs', 'study_plan') THEN 'ongoing'
    ELSE 'pending'
  END;

  PERFORM public.assignments_set_sync_origin('hub');

  FOREACH v_uid IN ARRAY v_user_ids LOOP
    v_class := public.assignment_class_snapshot(v_uid, p_target_class_names);

    INSERT INTO public.assignments (
      title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
      due_date, status, source, metadata, reward_coins, created_by, created_at
    ) VALUES (
      v_title, p_exercise_type,
      CASE WHEN p_exercise_type = 'learning_system' THEN NULL ELSE p_exercise_id END,
      v_uid, v_class, p_due_date, v_status, v_source, v_meta, p_reward_coins, v_actor, now()
    )
    RETURNING id INTO v_hub_id;

    v_legacy_id := NULL;
    v_legacy_table := NULL;

    IF p_exercise_type = 'spelling' THEN
      v_legacy_table := 'practice_assignments';
      INSERT INTO public.practice_assignments (
        practice_id, user_id, assigned_by, assigned_at, due_date, completed, level
      ) VALUES (
        p_exercise_id, v_uid, v_actor, now(), p_due_date, false,
        NULLIF(v_meta->>'level', '')::integer
      )
      ON CONFLICT (practice_id, user_id) DO UPDATE
        SET due_date = EXCLUDED.due_date,
            assigned_by = EXCLUDED.assigned_by,
            assigned_at = EXCLUDED.assigned_at
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'memorization' THEN
      v_legacy_table := 'memorization_assignments';
      INSERT INTO public.memorization_assignments (
        content_id, user_id, assigned_by, assigned_at, due_date, completed
      ) VALUES (
        p_exercise_id, v_uid, v_actor, now(), p_due_date, false
      )
      ON CONFLICT (content_id, user_id) DO UPDATE
        SET due_date = EXCLUDED.due_date,
            assigned_by = EXCLUDED.assigned_by,
            assigned_at = EXCLUDED.assigned_at
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'proofreading' THEN
      v_legacy_table := 'proofreading_practice_assignments';
      INSERT INTO public.proofreading_practice_assignments (
        practice_id, user_id, assigned_by, assigned_at, due_date, completed
      ) VALUES (
        p_exercise_id, v_uid, v_actor, now(), p_due_date, false
      )
      ON CONFLICT (practice_id, user_id) DO UPDATE
        SET due_date = EXCLUDED.due_date,
            assigned_by = EXCLUDED.assigned_by,
            assigned_at = EXCLUDED.assigned_at
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'reading' THEN
      v_legacy_table := 'reading_practice_assignments';
      INSERT INTO public.reading_practice_assignments (
        practice_id, user_id, assigned_by, assigned_at, due_date, completed
      ) VALUES (
        p_exercise_id, v_uid, v_actor, now(), p_due_date, false
      )
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'srs' THEN
      v_legacy_table := 'set_assignments';
      INSERT INTO public.set_assignments (
        set_id, user_id, assigned_by, assigned_at, due_date
      ) VALUES (
        p_exercise_id, v_uid, v_actor, now(), NULL
      )
      ON CONFLICT (set_id, user_id) DO UPDATE
        SET assigned_by = EXCLUDED.assigned_by,
            assigned_at = EXCLUDED.assigned_at
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'learning_system' THEN
      v_legacy_table := 'learning_system_assignments';
      INSERT INTO public.learning_system_assignments (
        user_id, assigned_by, title, grade_key, due_date, completed, reward_coins, notes
      ) VALUES (
        v_uid, v_actor, v_title, v_meta->>'grade_key', p_due_date, false,
        COALESCE(p_reward_coins, 5), v_meta->>'notes'
      )
      RETURNING id INTO v_legacy_id;

    ELSIF p_exercise_type = 'study_plan' THEN
      v_legacy_table := 'study_plan_assignments';
      UPDATE public.study_plan_assignments
      SET is_active = false
      WHERE user_id = v_uid AND is_active = true;

      INSERT INTO public.study_plan_assignments (
        plan_id, user_id, assigned_by, is_active, created_at
      ) VALUES (
        p_exercise_id, v_uid, v_actor, true, now()
      )
      ON CONFLICT (plan_id, user_id) DO UPDATE
        SET is_active = true,
            assigned_by = EXCLUDED.assigned_by
      RETURNING id INTO v_legacy_id;
    END IF;

    IF v_legacy_id IS NOT NULL THEN
      UPDATE public.assignments
      SET legacy_table = v_legacy_table, legacy_id = v_legacy_id
      WHERE id = v_hub_id;
    END IF;

    v_inserted := v_inserted + 1;
    v_ids := array_append(v_ids, v_hub_id);
  END LOOP;

  IF p_exercise_type = 'offline_manual' THEN
    v_hw_date := COALESCE((v_meta->>'daily_homework_date')::date, (CURRENT_DATE AT TIME ZONE 'Asia/Hong_Kong'));
    v_hw_class := COALESCE(v_meta->>'class_name', p_target_class_names[1]);
    v_hw_subject := COALESCE(NULLIF(v_meta->>'subject', ''), 'General');
    v_hw_name := COALESCE(NULLIF(v_meta->>'name', ''), v_title);
    v_hw_detail := COALESCE(v_meta->>'detail', '');

    IF v_hw_class IS NOT NULL THEN
      INSERT INTO public.daily_homework AS dh (date, class_name, assignments)
      VALUES (v_hw_date, v_hw_class, jsonb_build_object(
        v_hw_subject, jsonb_build_array(jsonb_build_object('name', v_hw_name, 'detail', v_hw_detail))
      ))
      ON CONFLICT (date, class_name) DO UPDATE
      SET assignments = (
        SELECT CASE
          WHEN dh.assignments ? v_hw_subject THEN
            jsonb_set(
              dh.assignments,
              ARRAY[v_hw_subject],
              (
                SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
                FROM (
                  SELECT elem
                  FROM jsonb_array_elements(COALESCE(dh.assignments->v_hw_subject, '[]'::jsonb)) elem
                  WHERE elem->>'name' IS DISTINCT FROM v_hw_name
                  UNION ALL
                  SELECT jsonb_build_object('name', v_hw_name, 'detail', v_hw_detail)
                ) s
              )
            )
          ELSE
            dh.assignments || jsonb_build_object(
              v_hw_subject,
              jsonb_build_array(jsonb_build_object('name', v_hw_name, 'detail', v_hw_detail))
            )
        END
      ),
      updated_at = now();
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'inserted', v_inserted,
    'assignment_ids', to_jsonb(v_ids)
  );
END;
$$;

-- Patch legacy→hub sync trigger function
CREATE OR REPLACE FUNCTION public.sync_legacy_assignment_to_hub()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_origin text;
  v_title text;
  v_exercise_type text;
  v_exercise_id uuid;
  v_user_id uuid;
  v_assigned_class text;
  v_due timestamptz;
  v_status text;
  v_score numeric;
  v_metadata jsonb := '{}'::jsonb;
  v_reward integer;
  v_created_by uuid;
  v_created_at timestamptz;
  v_completed_at timestamptz;
  v_legacy_table text;
BEGIN
  v_origin := public.assignments_get_sync_origin();
  IF v_origin = 'hub' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.assignments
    WHERE legacy_table = TG_TABLE_NAME AND legacy_id = OLD.id;
    RETURN OLD;
  END IF;

  v_legacy_table := TG_TABLE_NAME;
  v_user_id := NEW.user_id;
  v_assigned_class := public.assignment_class_snapshot(v_user_id, NULL);

  IF TG_TABLE_NAME = 'practice_assignments' THEN
    v_exercise_type := 'spelling';
    v_exercise_id := NEW.practice_id;
    SELECT sp.title INTO v_title FROM public.spelling_practices sp WHERE sp.id = NEW.practice_id;
    v_due := NEW.due_date;
    v_status := CASE WHEN COALESCE(NEW.completed, false) THEN 'completed' ELSE 'pending' END;
    v_completed_at := NEW.completed_at;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, now());
    IF NEW.level IS NOT NULL THEN
      v_metadata := jsonb_build_object('level', NEW.level);
    END IF;

  ELSIF TG_TABLE_NAME = 'memorization_assignments' THEN
    v_exercise_type := 'memorization';
    v_exercise_id := NEW.content_id;
    SELECT sc.title INTO v_title FROM public.saved_contents sc WHERE sc.id = NEW.content_id;
    v_due := NEW.due_date;
    v_status := CASE WHEN COALESCE(NEW.completed, false) THEN 'completed' ELSE 'pending' END;
    v_completed_at := NEW.completed_at;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, NEW.created_at, now());

  ELSIF TG_TABLE_NAME = 'proofreading_practice_assignments' THEN
    v_exercise_type := 'proofreading';
    v_exercise_id := NEW.practice_id;
    SELECT pp.title INTO v_title FROM public.proofreading_practices pp WHERE pp.id = NEW.practice_id;
    v_due := NEW.due_date;
    v_status := CASE WHEN COALESCE(NEW.completed, false) THEN 'completed' ELSE 'pending' END;
    v_completed_at := NEW.completed_at;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, NEW.created_at, now());

  ELSIF TG_TABLE_NAME = 'reading_practice_assignments' THEN
    v_exercise_type := 'reading';
    v_exercise_id := NEW.practice_id;
    SELECT rp.title INTO v_title FROM public.reading_practices rp WHERE rp.id = NEW.practice_id;
    v_due := NEW.due_date;
    v_status := CASE WHEN COALESCE(NEW.completed, false) THEN 'completed' ELSE 'pending' END;
    v_score := NEW.score::numeric;
    v_completed_at := NEW.completed_at;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, now());

  ELSIF TG_TABLE_NAME = 'set_assignments' THEN
    v_exercise_type := 'srs';
    v_exercise_id := NEW.set_id;
    SELECT srs.title INTO v_title FROM public.spaced_repetition_sets srs WHERE srs.id = NEW.set_id;
    v_due := NEW.due_date;
    v_status := 'ongoing';
    v_completed_at := NULL;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, NEW.created_at, now());

  ELSIF TG_TABLE_NAME = 'learning_system_assignments' THEN
    v_exercise_type := 'learning_system';
    v_exercise_id := NULL;
    v_title := NEW.title;
    v_due := NEW.due_date;
    v_status := CASE WHEN NEW.completed THEN 'completed' ELSE 'pending' END;
    v_completed_at := NEW.completed_at;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.assigned_at, NEW.created_at, now());
    v_reward := NEW.reward_coins;
    v_metadata := jsonb_strip_nulls(jsonb_build_object(
      'grade_key', NEW.grade_key,
      'notes', NEW.notes
    ));

  ELSIF TG_TABLE_NAME = 'study_plan_assignments' THEN
    v_exercise_type := 'study_plan';
    v_exercise_id := NEW.plan_id;
    SELECT sp.title INTO v_title FROM public.spaced_repetition_study_plans sp WHERE sp.id = NEW.plan_id;
    v_due := NULL;
    v_status := 'ongoing';
    v_completed_at := NULL;
    v_created_by := NEW.assigned_by;
    v_created_at := COALESCE(NEW.created_at, now());
    v_metadata := jsonb_build_object('plan_id', NEW.plan_id, 'is_active', NEW.is_active);

  ELSE
    RAISE EXCEPTION 'Unsupported legacy assignment table: %', TG_TABLE_NAME;
  END IF;

  v_title := COALESCE(NULLIF(trim(v_title), ''), 'Untitled assignment');

  UPDATE public.assignments
  SET
    title = v_title,
    exercise_type = v_exercise_type,
    exercise_id = v_exercise_id,
    due_date = v_due,
    status = v_status,
    score = v_score,
    metadata = COALESCE(v_metadata, '{}'::jsonb),
    reward_coins = v_reward,
    completed_at = v_completed_at
    -- assigned_class intentionally NOT updated
  WHERE legacy_table = v_legacy_table AND legacy_id = NEW.id;

  IF NOT FOUND THEN
    INSERT INTO public.assignments (
      title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
      due_date, status, score, source, metadata, reward_coins, created_by,
      created_at, completed_at, legacy_table, legacy_id
    ) VALUES (
      v_title, v_exercise_type, v_exercise_id, v_user_id, v_assigned_class,
      v_due, v_status, v_score, 'teacher', COALESCE(v_metadata, '{}'::jsonb), v_reward, v_created_by,
      v_created_at, v_completed_at, v_legacy_table, NEW.id
    );
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
