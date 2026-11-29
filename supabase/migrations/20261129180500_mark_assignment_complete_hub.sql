-- Phase 1 Task 6: mark_assignment_complete supports hub ids + offline no-coins

CREATE OR REPLACE FUNCTION public.mark_assignment_complete(
  p_assignment_id uuid,
  p_assignment_type text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_reward_coins integer := 5;
  v_title text;
  v_hub public.assignments%ROWTYPE;
  v_type text;
  v_legacy_id uuid;
  v_legacy_table text;
  v_updated boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Prefer hub row when id matches
  SELECT * INTO v_hub
  FROM public.assignments a
  WHERE a.id = p_assignment_id
    AND a.assigned_to_user_id = v_user_id;

  IF FOUND THEN
    v_type := v_hub.exercise_type;
    v_legacy_id := v_hub.legacy_id;
    v_legacy_table := v_hub.legacy_table;
    v_title := v_hub.title;
    v_reward_coins := COALESCE(v_hub.reward_coins, 5);

    IF v_type IN ('srs', 'study_plan') THEN
      RETURN false;
    END IF;

    IF v_hub.status = 'completed' THEN
      RETURN false;
    END IF;

    IF v_type = 'offline_manual' THEN
      UPDATE public.assignments
      SET status = 'completed', completed_at = now()
      WHERE id = v_hub.id AND status = 'pending';
      RETURN FOUND;
    END IF;

    -- Resolve coins from content when hub override missing
    IF v_hub.reward_coins IS NULL THEN
      IF v_type = 'spelling' THEN
        SELECT COALESCE(p.reward_coins, 5), p.title
        INTO v_reward_coins, v_title
        FROM public.spelling_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'proofreading' THEN
        SELECT COALESCE(p.reward_coins, 5), p.title
        INTO v_reward_coins, v_title
        FROM public.proofreading_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'reading' THEN
        SELECT COALESCE(p.reward_coins, 10), p.title
        INTO v_reward_coins, v_title
        FROM public.reading_practices p WHERE p.id = v_hub.exercise_id;
      ELSIF v_type = 'memorization' THEN
        v_reward_coins := 5;
        SELECT sc.title INTO v_title FROM public.saved_contents sc WHERE sc.id = v_hub.exercise_id;
      ELSIF v_type = 'learning_system' THEN
        v_reward_coins := COALESCE(v_hub.reward_coins, 5);
      END IF;
    END IF;

    UPDATE public.assignments
    SET status = 'completed', completed_at = now()
    WHERE id = v_hub.id AND status = 'pending';
    IF NOT FOUND THEN
      RETURN false;
    END IF;

    PERFORM public.assignments_set_sync_origin('hub');

    IF v_legacy_table = 'practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'memorization_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.memorization_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'proofreading_practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.proofreading_practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'reading_practice_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.reading_practice_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    ELSIF v_legacy_table = 'learning_system_assignments' AND v_legacy_id IS NOT NULL THEN
      UPDATE public.learning_system_assignments
      SET completed = true, completed_at = now()
      WHERE id = v_legacy_id AND user_id = v_user_id AND completed = false;
    END IF;

    PERFORM public.increment_room_coins(
      v_user_id,
      COALESCE(v_reward_coins, 5),
      CASE
        WHEN v_type = 'learning_system' THEN
          'Completed Learning System: ' || COALESCE(v_title, 'practice')
        ELSE
          '完成' || v_type || ': ' || COALESCE(v_title, '')
      END,
      NULL,
      NULL,
      FALSE
    );
    RETURN true;
  END IF;

  -- Legacy id path (existing callers)
  v_type := CASE
    WHEN p_assignment_type = 'spaced_repetition' THEN 'srs'
    ELSE p_assignment_type
  END;

  IF v_type IN ('srs', 'study_plan') THEN
    RETURN false;
  END IF;

  IF v_type = 'spelling' THEN
    SELECT p.title, COALESCE(p.reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.practice_assignments a
    JOIN public.spelling_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'memorization' THEN
    SELECT COALESCE(sc.title, 'Untitled'), 5
    INTO v_title, v_reward_coins
    FROM public.memorization_assignments a
    LEFT JOIN public.saved_contents sc ON sc.id = a.content_id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.memorization_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'proofreading' THEN
    SELECT p.title, COALESCE(p.reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.proofreading_practice_assignments a
    JOIN public.proofreading_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.proofreading_practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'reading' THEN
    SELECT p.title, COALESCE(p.reward_coins, 10)
    INTO v_title, v_reward_coins
    FROM public.reading_practice_assignments a
    JOIN public.reading_practices p ON a.practice_id = p.id
    WHERE a.id = p_assignment_id AND a.user_id = v_user_id;

    UPDATE public.reading_practice_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND (completed = false OR completed IS NULL);
    v_updated := FOUND;

  ELSIF v_type = 'learning_system' THEN
    SELECT title, COALESCE(reward_coins, 5)
    INTO v_title, v_reward_coins
    FROM public.learning_system_assignments
    WHERE id = p_assignment_id AND user_id = v_user_id;

    UPDATE public.learning_system_assignments
    SET completed = true, completed_at = now()
    WHERE id = p_assignment_id AND user_id = v_user_id AND completed = false;
    v_updated := FOUND;

  ELSIF v_type = 'offline_manual' THEN
    -- Hub-only type should have matched above; no legacy table
    RETURN false;

  ELSE
    RAISE EXCEPTION 'Invalid assignment type: %', p_assignment_type;
  END IF;

  IF v_updated THEN
    -- Trigger syncs hub status from legacy UPDATE
    PERFORM public.increment_room_coins(
      v_user_id,
      COALESCE(v_reward_coins, 5),
      CASE
        WHEN v_type = 'learning_system' THEN
          'Completed Learning System: ' || COALESCE(v_title, 'practice')
        ELSE
          '完成' || v_type || ': ' || COALESCE(v_title, '')
      END,
      NULL,
      NULL,
      FALSE
    );
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_assignment_complete(uuid, text) TO authenticated;
