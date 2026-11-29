-- Phase 1 Task 3: Legacy → hub sync triggers (skip when sync_origin = hub)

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
  SELECT u.class INTO v_assigned_class FROM public.users u WHERE u.id = v_user_id;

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

DROP TRIGGER IF EXISTS trg_sync_practice_assignments_hub ON public.practice_assignments;
CREATE TRIGGER trg_sync_practice_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.practice_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_memorization_assignments_hub ON public.memorization_assignments;
CREATE TRIGGER trg_sync_memorization_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.memorization_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_proofreading_assignments_hub ON public.proofreading_practice_assignments;
CREATE TRIGGER trg_sync_proofreading_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.proofreading_practice_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_reading_assignments_hub ON public.reading_practice_assignments;
CREATE TRIGGER trg_sync_reading_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.reading_practice_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_set_assignments_hub ON public.set_assignments;
CREATE TRIGGER trg_sync_set_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.set_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_learning_system_assignments_hub ON public.learning_system_assignments;
CREATE TRIGGER trg_sync_learning_system_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.learning_system_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();

DROP TRIGGER IF EXISTS trg_sync_study_plan_assignments_hub ON public.study_plan_assignments;
CREATE TRIGGER trg_sync_study_plan_assignments_hub
  AFTER INSERT OR UPDATE OR DELETE ON public.study_plan_assignments
  FOR EACH ROW EXECUTE FUNCTION public.sync_legacy_assignment_to_hub();
