-- Phase 1 Task 5: Hub-backed student / admin / overview RPCs

DROP FUNCTION IF EXISTS public.get_student_assignments_unified(uuid);

CREATE OR REPLACE FUNCTION public.get_student_assignments_unified(target_user_id uuid)
RETURNS TABLE (
  assignment_id uuid,
  assignment_type text,
  title text,
  assigned_at timestamptz,
  assigned_by_username text,
  due_date timestamptz,
  completed boolean,
  completed_at timestamptz,
  is_overdue boolean,
  content_data jsonb,
  assignment_level integer,
  source text,
  status text,
  score numeric,
  assigned_class text,
  exercise_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  target_reading_rearranging_level integer;
  target_reading_proofreading_level integer;
BEGIN
  SELECT
    COALESCE(u2.reading_rearranging_level, 1),
    COALESCE(u2.reading_proofreading_level, 1)
  INTO
    target_reading_rearranging_level,
    target_reading_proofreading_level
  FROM public.users u2
  WHERE u2.id = target_user_id;

  RETURN QUERY
  WITH hub AS (
    SELECT
      a.id AS assignment_id,
      CASE
        WHEN a.exercise_type = 'srs' THEN 'spaced_repetition'
        ELSE a.exercise_type
      END AS assignment_type,
      a.title,
      a.created_at AS assigned_at,
      u.username AS assigned_by_username,
      a.due_date,
      (a.status = 'completed') AS completed,
      a.completed_at,
      (
        a.status = 'pending'
        AND a.due_date IS NOT NULL
        AND a.due_date < now()
      ) AS is_overdue,
      CASE a.exercise_type
        WHEN 'spelling' THEN jsonb_build_object(
          'practice_id', sp.id,
          'words', sp.words,
          'hub_type', a.exercise_type
        )
        WHEN 'memorization' THEN jsonb_build_object(
          'content_id', sc.id,
          'original_text', sc.original_text,
          'selected_word_indices', sc.selected_word_indices,
          'practice_mode', COALESCE(sc.practice_mode, 'memorization'),
          'hub_type', a.exercise_type
        )
        WHEN 'proofreading' THEN jsonb_build_object(
          'practice_id', pp.id,
          'sentences', pp.sentences,
          'answers', pp.answers,
          'hub_type', a.exercise_type
        )
        WHEN 'reading' THEN jsonb_build_object(
          'practice_id', rp.id,
          'passage_image_url', rp.passage_image_url,
          'interaction_type', (
            SELECT rq.interaction_type FROM public.reading_questions rq
            WHERE rq.practice_id = rp.id LIMIT 1
          ),
          'hub_type', a.exercise_type
        )
        WHEN 'srs' THEN jsonb_build_object(
          'set_id', srs.id,
          'description', srs.description,
          'hub_type', 'srs'
        )
        WHEN 'learning_system' THEN jsonb_build_object(
          'grade_key', a.metadata->>'grade_key',
          'notes', a.metadata->>'notes',
          'reward_coins', COALESCE(a.reward_coins, 5),
          'hub_type', a.exercise_type
        )
        WHEN 'study_plan' THEN jsonb_build_object(
          'plan_id', a.exercise_id,
          'is_active', a.metadata->'is_active',
          'hub_type', a.exercise_type
        )
        WHEN 'offline_manual' THEN a.metadata || jsonb_build_object('hub_type', a.exercise_type)
        ELSE COALESCE(a.metadata, '{}'::jsonb) || jsonb_build_object('hub_type', a.exercise_type)
      END AS content_data,
      COALESCE(
        (a.metadata->>'level')::integer,
        pa.level,
        pp.level,
        rp.level,
        sc.level,
        1
      ) AS assignment_level,
      a.source,
      a.status,
      a.score,
      a.assigned_class,
      a.exercise_id
    FROM public.assignments a
    LEFT JOIN public.users u ON u.id = a.created_by
    LEFT JOIN public.spelling_practices sp
      ON a.exercise_type = 'spelling' AND sp.id = a.exercise_id
    LEFT JOIN public.practice_assignments pa
      ON a.legacy_table = 'practice_assignments' AND pa.id = a.legacy_id
    LEFT JOIN public.saved_contents sc
      ON a.exercise_type = 'memorization' AND sc.id = a.exercise_id
    LEFT JOIN public.proofreading_practices pp
      ON a.exercise_type = 'proofreading' AND pp.id = a.exercise_id
    LEFT JOIN public.reading_practices rp
      ON a.exercise_type = 'reading' AND rp.id = a.exercise_id
    LEFT JOIN public.spaced_repetition_sets srs
      ON a.exercise_type = 'srs' AND srs.id = a.exercise_id
    WHERE a.assigned_to_user_id = target_user_id
      AND a.source IN ('teacher', 'offline_manual')
  ),
  reading_recommend AS (
    SELECT
      rp.id AS assignment_id,
      'reading'::text AS assignment_type,
      rp.title,
      rp.created_at AS assigned_at,
      u.username AS assigned_by_username,
      NULL::timestamptz AS due_date,
      false AS completed,
      NULL::timestamptz AS completed_at,
      false AS is_overdue,
      jsonb_build_object(
        'practice_id', rp.id,
        'passage_image_url', rp.passage_image_url,
        'interaction_type', q.interaction_type,
        'hub_type', 'reading'
      ) AS content_data,
      rp.level AS assignment_level,
      'auto_recommend'::text AS source,
      'pending'::text AS status,
      NULL::numeric AS score,
      NULL::text AS assigned_class,
      rp.id AS exercise_id
    FROM public.reading_practices rp
    LEFT JOIN public.users u ON rp.created_by = u.id
    LEFT JOIN LATERAL (
      SELECT rq.interaction_type
      FROM public.reading_questions rq
      WHERE rq.practice_id = rp.id
      LIMIT 1
    ) q ON true
    WHERE COALESCE(rp.is_deleted, false) = false
      AND NOT EXISTS (
        SELECT 1 FROM public.assignments a
        WHERE a.assigned_to_user_id = target_user_id
          AND a.exercise_type = 'reading'
          AND a.exercise_id = rp.id
          AND a.source = 'teacher'
      )
      AND (
        (q.interaction_type = 'rearrange' AND (
          (target_reading_rearranging_level = 1)
          OR (target_reading_rearranging_level >= 2 AND COALESCE(rp.level, 1) >= target_reading_rearranging_level)
        ))
        OR (q.interaction_type = 'proofreading' AND (
          (target_reading_proofreading_level = 1)
          OR (target_reading_proofreading_level >= 2 AND COALESCE(rp.level, 1) >= target_reading_proofreading_level)
        ))
        OR (q.interaction_type IS NULL AND (target_reading_rearranging_level = 1))
      )
  )
  combined AS (
    SELECT * FROM hub
    UNION ALL
    SELECT * FROM reading_recommend
  )
  SELECT
    c.assignment_id,
    c.assignment_type,
    c.title,
    c.assigned_at,
    c.assigned_by_username,
    c.due_date,
    c.completed,
    c.completed_at,
    c.is_overdue,
    c.content_data,
    c.assignment_level,
    c.source,
    c.status,
    c.score,
    c.assigned_class,
    c.exercise_id
  FROM combined c
  ORDER BY
    CASE WHEN c.completed THEN 1 ELSE 0 END,
    c.due_date NULLS LAST,
    c.assigned_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_assignments_unified(uuid) TO authenticated, service_role;

-- Admin list (hub-backed; includes reading + learning_system + more)
DROP FUNCTION IF EXISTS public.get_all_assignments_admin_view(text, text, uuid, text, text);

CREATE OR REPLACE FUNCTION public.get_all_assignments_admin_view(
  filter_type text DEFAULT NULL,
  filter_status text DEFAULT NULL,
  filter_student_id uuid DEFAULT NULL,
  sort_by text DEFAULT 'assigned_at',
  sort_order text DEFAULT 'desc'
)
RETURNS TABLE (
  assignment_id uuid,
  assignment_type text,
  student_id uuid,
  student_username text,
  student_display_name text,
  title text,
  assigned_at timestamptz,
  assigned_by_username text,
  due_date timestamptz,
  completed boolean,
  completed_at timestamptz,
  is_overdue boolean,
  assignment_level integer,
  assigned_class text,
  status text,
  score numeric,
  source text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_type text;
BEGIN
  -- Authenticated callers must be admin; SQL console / no-uid service allowed.
  IF auth.uid() IS NOT NULL
     AND coalesce(auth.jwt() ->> 'role', '') IS DISTINCT FROM 'service_role'
     AND NOT (
       EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'admin')
       OR public.is_admin(auth.uid())
     ) THEN
    RAISE EXCEPTION 'not authorized' USING ERRCODE = '42501';
  END IF;

  v_type := CASE
    WHEN filter_type = 'spaced_repetition' THEN 'srs'
    ELSE filter_type
  END;

  RETURN QUERY
  WITH all_assignments AS (
    SELECT
      a.id AS assignment_id,
      CASE WHEN a.exercise_type = 'srs' THEN 'spaced_repetition' ELSE a.exercise_type END AS assignment_type,
      a.assigned_to_user_id AS student_id,
      u.username AS student_username,
      COALESCE(u.display_name, u.username) AS student_display_name,
      a.title,
      a.created_at AS assigned_at,
      au.username AS assigned_by_username,
      a.due_date,
      (a.status = 'completed') AS completed,
      a.completed_at,
      (a.status = 'pending' AND a.due_date IS NOT NULL AND a.due_date < now()) AS is_overdue,
      COALESCE((a.metadata->>'level')::integer, NULL::integer) AS assignment_level,
      a.assigned_class,
      a.status,
      a.score,
      a.source
    FROM public.assignments a
    JOIN public.users u ON u.id = a.assigned_to_user_id
    LEFT JOIN public.users au ON au.id = a.created_by
    WHERE a.source IN ('teacher', 'offline_manual')
  )
  SELECT
    aa.assignment_id,
    aa.assignment_type,
    aa.student_id,
    aa.student_username,
    aa.student_display_name,
    aa.title,
    aa.assigned_at,
    aa.assigned_by_username,
    aa.due_date,
    aa.completed,
    aa.completed_at,
    aa.is_overdue,
    aa.assignment_level,
    aa.assigned_class,
    aa.status,
    aa.score,
    aa.source
  FROM all_assignments aa
  WHERE
    (v_type IS NULL OR (
      CASE WHEN aa.assignment_type = 'spaced_repetition' THEN 'srs' ELSE aa.assignment_type END
    ) = v_type)
    AND (
      filter_status IS NULL OR
      (filter_status = 'completed' AND aa.completed = true) OR
      (filter_status = 'in_progress' AND aa.completed = false AND aa.status <> 'ongoing'
        AND (aa.due_date IS NULL OR aa.due_date >= now())) OR
      (filter_status = 'overdue' AND aa.completed = false AND aa.due_date IS NOT NULL AND aa.due_date < now()) OR
      (filter_status = 'ongoing' AND aa.status = 'ongoing') OR
      (filter_status = 'pending' AND aa.status = 'pending')
    )
    AND (filter_student_id IS NULL OR aa.student_id = filter_student_id)
  ORDER BY
    CASE WHEN sort_by = 'assigned_at' AND sort_order = 'asc' THEN aa.assigned_at END ASC,
    CASE WHEN sort_by = 'assigned_at' AND sort_order = 'desc' THEN aa.assigned_at END DESC,
    CASE WHEN sort_by = 'due_date' AND sort_order = 'asc' THEN aa.due_date END ASC NULLS LAST,
    CASE WHEN sort_by = 'due_date' AND sort_order = 'desc' THEN aa.due_date END DESC NULLS LAST,
    CASE WHEN sort_by = 'student_name' AND sort_order = 'asc' THEN aa.student_display_name END ASC,
    CASE WHEN sort_by = 'student_name' AND sort_order = 'desc' THEN aa.student_display_name END DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_all_assignments_admin_view(text, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_all_assignments_admin_view(text, text, uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_all_assignments_overview()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  result json;
BEGIN
  WITH typed AS (
    SELECT
      a.exercise_type,
      a.status,
      a.due_date,
      a.score
    FROM public.assignments a
    WHERE a.source IN ('teacher', 'offline_manual')
  ),
  per_type AS (
    SELECT
      exercise_type,
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS in_progress,
      COUNT(*) FILTER (WHERE status = 'ongoing')::int AS ongoing,
      COUNT(*) FILTER (
        WHERE status = 'pending' AND due_date IS NOT NULL AND due_date < now()
      )::int AS overdue,
      ROUND(
        CASE WHEN COUNT(*) FILTER (WHERE status <> 'ongoing') > 0
          THEN (COUNT(*) FILTER (WHERE status = 'completed')::numeric
            / COUNT(*) FILTER (WHERE status <> 'ongoing')::numeric) * 100
          ELSE 0
        END
      , 1) AS completion_rate,
      ROUND(AVG(score) FILTER (WHERE score IS NOT NULL), 1) AS avg_score
    FROM typed
    GROUP BY exercise_type
  ),
  stats AS (
    SELECT jsonb_object_agg(
      CASE WHEN exercise_type = 'srs' THEN 'spaced_repetition' ELSE exercise_type END,
      jsonb_build_object(
        'total', total,
        'completed', completed,
        'in_progress', in_progress + ongoing,
        'ongoing', ongoing,
        'overdue', overdue,
        'completion_rate', completion_rate,
        'avg_score', avg_score
      )
    ) AS by_type
    FROM per_type
  )
  SELECT json_build_object(
    'memorization', COALESCE(s.by_type->'memorization', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'spelling', COALESCE(s.by_type->'spelling', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'proofreading', COALESCE(s.by_type->'proofreading', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'spaced_repetition', COALESCE(s.by_type->'spaced_repetition', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'reading', COALESCE(s.by_type->'reading', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'learning_system', COALESCE(s.by_type->'learning_system', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'study_plan', COALESCE(s.by_type->'study_plan', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'offline_manual', COALESCE(s.by_type->'offline_manual', '{"total":0,"completed":0,"in_progress":0,"overdue":0,"completion_rate":0}'::jsonb),
    'total_across_all_types', jsonb_build_object(
      'total', (SELECT COUNT(*) FROM public.assignments WHERE source IN ('teacher', 'offline_manual')),
      'completed', (SELECT COUNT(*) FROM public.assignments WHERE source IN ('teacher', 'offline_manual') AND status = 'completed'),
      'in_progress', (SELECT COUNT(*) FROM public.assignments WHERE source IN ('teacher', 'offline_manual') AND status IN ('pending', 'ongoing')),
      'overdue', (SELECT COUNT(*) FROM public.assignments WHERE source IN ('teacher', 'offline_manual') AND status = 'pending' AND due_date IS NOT NULL AND due_date < now())
    )
  )
  INTO result
  FROM stats s;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_all_assignments_overview() TO authenticated, service_role;
