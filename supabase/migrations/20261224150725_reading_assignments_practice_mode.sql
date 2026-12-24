-- Reading Practice Mode Lock, Phase 2:
-- stop returning auto-recommended reading rows and include practice_mode
-- in teacher-assigned reading payloads.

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
BEGIN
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
          'practice_mode', COALESCE(rp.practice_mode, 'unscramble'),
          'interaction_type', (
            SELECT rq.interaction_type FROM public.reading_questions rq
            WHERE rq.practice_id = rp.id
            ORDER BY COALESCE(rq.order_index, 0) ASC, rq.created_at ASC NULLS LAST
            LIMIT 1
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
  )
  SELECT
    h.assignment_id,
    h.assignment_type,
    h.title,
    h.assigned_at,
    h.assigned_by_username,
    h.due_date,
    h.completed,
    h.completed_at,
    h.is_overdue,
    h.content_data,
    h.assignment_level,
    h.source,
    h.status,
    h.score,
    h.assigned_class,
    h.exercise_id
  FROM hub h
  ORDER BY
    CASE WHEN h.completed THEN 1 ELSE 0 END,
    h.due_date NULLS LAST,
    h.assigned_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_student_assignments_unified(uuid) TO authenticated, service_role;
