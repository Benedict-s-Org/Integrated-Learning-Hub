-- Phase 1 Task 1: Unified assignments hub table + sync origin helpers
-- Spec: docs/spec-unified-assignment-management.md

CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  exercise_type text NOT NULL,
  exercise_id uuid NULL,
  assigned_to_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_class text NULL,
  due_date timestamptz NULL,
  status text NOT NULL DEFAULT 'pending',
  score numeric NULL,
  source text NOT NULL DEFAULT 'teacher',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  reward_coins integer NULL,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  legacy_table text NULL,
  legacy_id uuid NULL,
  CONSTRAINT assignments_status_check
    CHECK (status IN ('pending', 'completed', 'ongoing')),
  CONSTRAINT assignments_source_check
    CHECK (source IN ('teacher', 'auto_recommend', 'offline_manual')),
  CONSTRAINT assignments_exercise_type_check
    CHECK (exercise_type IN (
      'spelling', 'memorization', 'proofreading', 'reading',
      'srs', 'learning_system', 'study_plan', 'offline_manual',
      'flashcards', 'mindmap', 'quiz'
    ))
);

CREATE UNIQUE INDEX IF NOT EXISTS assignments_legacy_unique
  ON public.assignments (legacy_table, legacy_id)
  WHERE legacy_table IS NOT NULL AND legacy_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assignments_user_status_due
  ON public.assignments (assigned_to_user_id, status, due_date);

CREATE INDEX IF NOT EXISTS idx_assignments_type_created
  ON public.assignments (exercise_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assignments_class_created
  ON public.assignments (assigned_class, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assignments_source_type
  ON public.assignments (source, exercise_type);

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "assignments_select_own_or_staff" ON public.assignments;
CREATE POLICY "assignments_select_own_or_staff" ON public.assignments
  FOR SELECT TO authenticated
  USING (
    assigned_to_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'class_staff')
    )
  );

DROP POLICY IF EXISTS "assignments_insert_staff" ON public.assignments;
CREATE POLICY "assignments_insert_staff" ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'class_staff')
    )
  );

DROP POLICY IF EXISTS "assignments_update_staff" ON public.assignments;
CREATE POLICY "assignments_update_staff" ON public.assignments
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'class_staff')
    )
  );

DROP POLICY IF EXISTS "assignments_delete_staff" ON public.assignments;
CREATE POLICY "assignments_delete_staff" ON public.assignments
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'class_staff')
    )
  );

CREATE OR REPLACE FUNCTION public.assignments_set_sync_origin(origin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF origin IS NULL OR origin NOT IN ('hub', 'legacy') THEN
    RAISE EXCEPTION 'assignments.sync_origin must be hub or legacy';
  END IF;
  PERFORM set_config('assignments.sync_origin', origin, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.assignments_get_sync_origin()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('assignments.sync_origin', true), '');
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT ALL ON public.assignments TO service_role;
GRANT EXECUTE ON FUNCTION public.assignments_set_sync_origin(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.assignments_get_sync_origin() TO authenticated, service_role;
