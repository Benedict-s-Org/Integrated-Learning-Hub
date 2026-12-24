-- Reading Practice Mode Lock, Phase 1:
-- store one mode on each practice and backfill existing rows.
-- reward_coins values on existing rows stay unchanged; new rows default to 0.

ALTER TABLE public.reading_practices
  ADD COLUMN IF NOT EXISTS practice_mode text NOT NULL DEFAULT 'unscramble';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'reading_practices_practice_mode_check'
      AND conrelid = 'public.reading_practices'::regclass
  ) THEN
    ALTER TABLE public.reading_practices
      ADD CONSTRAINT reading_practices_practice_mode_check
      CHECK (practice_mode IN ('unscramble', 'proofreading', 'advanced'));
  END IF;
END $$;

COMMENT ON COLUMN public.reading_practices.practice_mode IS
  'Locked practice mode: unscramble, proofreading, or advanced.';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'reading_practices'
      AND column_name = 'reward_coins'
  ) THEN
    ALTER TABLE public.reading_practices
      ALTER COLUMN reward_coins SET DEFAULT 0;
  END IF;
END $$;

WITH mapped_questions AS (
  SELECT
    q.practice_id,
    CASE
      WHEN q.interaction_type = 'proofreading' THEN 'proofreading'
      WHEN q.interaction_type = 'full-typing' THEN 'advanced'
      ELSE 'unscramble'
    END AS mapped_mode,
    COALESCE(q.order_index, 0) AS order_index,
    q.created_at
  FROM public.reading_questions q
  WHERE q.practice_id IS NOT NULL
),
mode_stats AS (
  SELECT
    practice_id,
    COUNT(DISTINCT mapped_mode) AS distinct_modes,
    MIN(mapped_mode) AS only_mode
  FROM mapped_questions
  GROUP BY practice_id
),
first_questions AS (
  SELECT DISTINCT ON (practice_id)
    practice_id,
    mapped_mode
  FROM mapped_questions
  ORDER BY practice_id, order_index ASC, created_at ASC NULLS LAST
),
resolved_modes AS (
  SELECT
    rp.id AS practice_id,
    CASE
      WHEN ms.practice_id IS NULL THEN 'unscramble'
      WHEN ms.distinct_modes = 1 THEN ms.only_mode
      ELSE fq.mapped_mode
    END AS practice_mode
  FROM public.reading_practices rp
  LEFT JOIN mode_stats ms ON ms.practice_id = rp.id
  LEFT JOIN first_questions fq ON fq.practice_id = rp.id
)
UPDATE public.reading_practices rp
SET practice_mode = rm.practice_mode
FROM resolved_modes rm
WHERE rp.id = rm.practice_id;
