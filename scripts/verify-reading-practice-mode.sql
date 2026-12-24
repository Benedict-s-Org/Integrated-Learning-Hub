-- Phase 1 verification for reading_practices.practice_mode

-- 1) Backfilled distribution
SELECT
  practice_mode,
  COUNT(*) AS practice_count
FROM public.reading_practices
GROUP BY practice_mode
ORDER BY practice_mode;

-- 2) Mixed-question practices and the mode chosen from the first question
WITH mapped_questions AS (
  SELECT
    q.practice_id,
    q.interaction_type,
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
mixed AS (
  SELECT
    practice_id
  FROM mapped_questions
  GROUP BY practice_id
  HAVING COUNT(DISTINCT mapped_mode) > 1
),
first_questions AS (
  SELECT DISTINCT ON (practice_id)
    practice_id,
    interaction_type AS first_interaction_type,
    mapped_mode AS first_mapped_mode
  FROM mapped_questions
  ORDER BY practice_id, order_index ASC, created_at ASC NULLS LAST
)
SELECT
  rp.id,
  rp.title,
  rp.practice_mode,
  fq.first_interaction_type,
  fq.first_mapped_mode,
  ARRAY_AGG(DISTINCT mq.interaction_type ORDER BY mq.interaction_type) AS interaction_types
FROM mixed
JOIN public.reading_practices rp ON rp.id = mixed.practice_id
JOIN first_questions fq ON fq.practice_id = mixed.practice_id
JOIN mapped_questions mq ON mq.practice_id = mixed.practice_id
GROUP BY
  rp.id,
  rp.title,
  rp.practice_mode,
  fq.first_interaction_type,
  fq.first_mapped_mode
ORDER BY rp.title;

-- 3) Confirm reward_coins default for new rows, without rewriting old values
SELECT
  column_name,
  column_default,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'reading_practices'
  AND column_name IN ('practice_mode', 'reward_coins')
ORDER BY column_name;
