-- Read-only preview of Phase 1 backfill, before the migration is applied.

SELECT
  column_name,
  column_default,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'reading_practices'
  AND column_name IN ('practice_mode', 'reward_coins')
ORDER BY column_name;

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
mode_stats AS (
  SELECT
    practice_id,
    COUNT(*) AS question_count,
    COUNT(DISTINCT mapped_mode) AS distinct_modes,
    MIN(mapped_mode) AS only_mode
  FROM mapped_questions
  GROUP BY practice_id
),
first_questions AS (
  SELECT DISTINCT ON (practice_id)
    practice_id,
    interaction_type AS first_interaction_type,
    mapped_mode AS first_mapped_mode
  FROM mapped_questions
  ORDER BY practice_id, order_index ASC, created_at ASC NULLS LAST
),
resolved AS (
  SELECT
    rp.id,
    rp.title,
    COALESCE(rp.is_deleted, false) AS is_deleted,
    rp.reward_coins,
    CASE
      WHEN ms.practice_id IS NULL THEN 'unscramble'
      WHEN ms.distinct_modes = 1 THEN ms.only_mode
      ELSE fq.first_mapped_mode
    END AS preview_practice_mode,
    COALESCE(ms.question_count, 0) AS question_count,
    COALESCE(ms.distinct_modes, 0) AS distinct_modes,
    fq.first_interaction_type
  FROM public.reading_practices rp
  LEFT JOIN mode_stats ms ON ms.practice_id = rp.id
  LEFT JOIN first_questions fq ON fq.practice_id = rp.id
)
SELECT
  preview_practice_mode,
  COUNT(*) AS practice_count
FROM resolved
GROUP BY preview_practice_mode
ORDER BY preview_practice_mode;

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
  SELECT practice_id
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
  fq.first_interaction_type,
  fq.first_mapped_mode,
  ARRAY_AGG(DISTINCT mq.interaction_type ORDER BY mq.interaction_type) AS interaction_types
FROM mixed
JOIN public.reading_practices rp ON rp.id = mixed.practice_id
JOIN first_questions fq ON fq.practice_id = mixed.practice_id
JOIN mapped_questions mq ON mq.practice_id = mixed.practice_id
GROUP BY rp.id, rp.title, fq.first_interaction_type, fq.first_mapped_mode
ORDER BY rp.title;

SELECT
  COALESCE(reward_coins::text, 'NULL') AS reward_coins,
  COUNT(*) AS practice_count
FROM public.reading_practices
GROUP BY reward_coins
ORDER BY reward_coins NULLS FIRST;
