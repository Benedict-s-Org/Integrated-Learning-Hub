-- Persist in-progress Learning System sets so students can continue after refresh.
ALTER TABLE public.learning_system_sets
  ADD COLUMN IF NOT EXISTS question_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS resume_state jsonb;

COMMENT ON COLUMN public.learning_system_sets.question_snapshot IS
  'Frozen questions for this set so an in_progress session can resume after reload.';
COMMENT ON COLUMN public.learning_system_sets.resume_state IS
  'UI progress within the set (index, draft answers, results) for auto-resume.';

CREATE INDEX IF NOT EXISTS idx_ls_sets_user_active
  ON public.learning_system_sets (user_id, started_at DESC)
  WHERE status = 'in_progress';
