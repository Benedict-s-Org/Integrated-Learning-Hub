-- Phase 1 Task 2: Backfill hub from legacy assignment tables
-- Pre-backup: schema backup_20261129_assignments (created before apply)

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(sp.title, 'Untitled assignment'),
  'spelling',
  pa.practice_id,
  pa.user_id,
  u.class,
  pa.due_date,
  CASE WHEN COALESCE(pa.completed, false) THEN 'completed' ELSE 'pending' END,
  NULL::numeric,
  'teacher',
  CASE WHEN pa.level IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('level', pa.level) END,
  NULL::integer,
  pa.assigned_by,
  COALESCE(pa.assigned_at, now()),
  pa.completed_at,
  'practice_assignments',
  pa.id
FROM public.practice_assignments pa
JOIN public.users u ON u.id = pa.user_id
LEFT JOIN public.spelling_practices sp ON sp.id = pa.practice_id
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(sc.title, 'Untitled assignment'),
  'memorization',
  ma.content_id,
  ma.user_id,
  u.class,
  ma.due_date,
  CASE WHEN COALESCE(ma.completed, false) THEN 'completed' ELSE 'pending' END,
  NULL::numeric,
  'teacher',
  '{}'::jsonb,
  NULL::integer,
  ma.assigned_by,
  COALESCE(ma.assigned_at, ma.created_at, now()),
  ma.completed_at,
  'memorization_assignments',
  ma.id
FROM public.memorization_assignments ma
JOIN public.users u ON u.id = ma.user_id
LEFT JOIN public.saved_contents sc ON sc.id = ma.content_id
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(pp.title, 'Untitled assignment'),
  'proofreading',
  ppa.practice_id,
  ppa.user_id,
  u.class,
  ppa.due_date,
  CASE WHEN COALESCE(ppa.completed, false) THEN 'completed' ELSE 'pending' END,
  NULL::numeric,
  'teacher',
  '{}'::jsonb,
  NULL::integer,
  ppa.assigned_by,
  COALESCE(ppa.assigned_at, ppa.created_at, now()),
  ppa.completed_at,
  'proofreading_practice_assignments',
  ppa.id
FROM public.proofreading_practice_assignments ppa
JOIN public.users u ON u.id = ppa.user_id
LEFT JOIN public.proofreading_practices pp ON pp.id = ppa.practice_id
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(rp.title, 'Untitled assignment'),
  'reading',
  ra.practice_id,
  ra.user_id,
  u.class,
  ra.due_date,
  CASE WHEN COALESCE(ra.completed, false) THEN 'completed' ELSE 'pending' END,
  ra.score::numeric,
  'teacher',
  '{}'::jsonb,
  NULL::integer,
  ra.assigned_by,
  COALESCE(ra.assigned_at, now()),
  ra.completed_at,
  'reading_practice_assignments',
  ra.id
FROM public.reading_practice_assignments ra
JOIN public.users u ON u.id = ra.user_id
LEFT JOIN public.reading_practices rp ON rp.id = ra.practice_id
WHERE ra.user_id IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(srs.title, 'Untitled assignment'),
  'srs',
  sa.set_id,
  sa.user_id,
  u.class,
  sa.due_date,
  'ongoing',
  NULL::numeric,
  'teacher',
  '{}'::jsonb,
  NULL::integer,
  sa.assigned_by,
  COALESCE(sa.assigned_at, sa.created_at, now()),
  NULL::timestamptz,
  'set_assignments',
  sa.id
FROM public.set_assignments sa
JOIN public.users u ON u.id = sa.user_id
LEFT JOIN public.spaced_repetition_sets srs ON srs.id = sa.set_id
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(lsa.title, 'Learning System practice'),
  'learning_system',
  NULL::uuid,
  lsa.user_id,
  u.class,
  lsa.due_date,
  CASE WHEN lsa.completed THEN 'completed' ELSE 'pending' END,
  NULL::numeric,
  'teacher',
  jsonb_strip_nulls(jsonb_build_object(
    'grade_key', lsa.grade_key,
    'notes', lsa.notes
  )),
  lsa.reward_coins,
  lsa.assigned_by,
  COALESCE(lsa.assigned_at, lsa.created_at, now()),
  lsa.completed_at,
  'learning_system_assignments',
  lsa.id
FROM public.learning_system_assignments lsa
JOIN public.users u ON u.id = lsa.user_id
ON CONFLICT DO NOTHING;

INSERT INTO public.assignments (
  title, exercise_type, exercise_id, assigned_to_user_id, assigned_class,
  due_date, status, score, source, metadata, reward_coins, created_by,
  created_at, completed_at, legacy_table, legacy_id
)
SELECT
  COALESCE(sp.title, 'Study Plan'),
  'study_plan',
  spa.plan_id,
  spa.user_id,
  u.class,
  NULL::timestamptz,
  'ongoing',
  NULL::numeric,
  'teacher',
  jsonb_build_object('plan_id', spa.plan_id, 'is_active', spa.is_active),
  NULL::integer,
  spa.assigned_by,
  COALESCE(spa.created_at, now()),
  NULL::timestamptz,
  'study_plan_assignments',
  spa.id
FROM public.study_plan_assignments spa
JOIN public.users u ON u.id = spa.user_id
LEFT JOIN public.spaced_repetition_study_plans sp ON sp.id = spa.plan_id
ON CONFLICT DO NOTHING;

-- Verification notes (run manually after apply):
-- SELECT legacy_table, COUNT(*) FROM assignments GROUP BY 1 ORDER BY 1;
-- Expected totals ≈ practice 126, memorization 36, proofreading 36, reading 19, set 34, learning_system 9, study_plan 0
