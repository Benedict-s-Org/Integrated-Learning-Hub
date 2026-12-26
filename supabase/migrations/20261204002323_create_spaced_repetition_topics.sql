-- Topics for Google Classroom-style Classwork grouping on Spaced Repetition My Sets

CREATE TABLE IF NOT EXISTS public.spaced_repetition_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.spaced_repetition_sets
  ADD COLUMN IF NOT EXISTS topic_id uuid
    REFERENCES public.spaced_repetition_topics(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_sr_topics_user_sort
  ON public.spaced_repetition_topics(user_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_sr_sets_topic_sort
  ON public.spaced_repetition_sets(topic_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_sr_sets_user_uncategorized_sort
  ON public.spaced_repetition_sets(user_id, sort_order)
  WHERE topic_id IS NULL AND deleted_at IS NULL;

WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at ASC) - 1 AS rn
  FROM public.spaced_repetition_sets
  WHERE deleted_at IS NULL
)
UPDATE public.spaced_repetition_sets s
SET sort_order = ordered.rn
FROM ordered
WHERE s.id = ordered.id;

ALTER TABLE public.spaced_repetition_topics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own topics" ON public.spaced_repetition_topics;
CREATE POLICY "Users can view own topics"
  ON public.spaced_repetition_topics FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can create own topics" ON public.spaced_repetition_topics;
CREATE POLICY "Users can create own topics"
  ON public.spaced_repetition_topics FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own topics" ON public.spaced_repetition_topics;
CREATE POLICY "Users can update own topics"
  ON public.spaced_repetition_topics FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users can delete own topics" ON public.spaced_repetition_topics;
CREATE POLICY "Users can delete own topics"
  ON public.spaced_repetition_topics FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
