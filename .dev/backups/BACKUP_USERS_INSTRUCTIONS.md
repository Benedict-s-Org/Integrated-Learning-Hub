# Backup `public.users` before multi-class migration

Do this **before** applying `20261129100000_users_classes_array.sql`.

## Option A — Supabase Dashboard (fastest)

1. Open [Supabase Dashboard](https://supabase.com/dashboard/project/lpyhtbvycxqjjqpwjxyh) → **Table Editor** → `users`.
2. Use the table menu (**⋯**) → **Export** → CSV (or download from the rows view if shown).
3. Save as e.g. `users-backup-2026-11-29.csv` under `.dev/backups/` (gitignored locally if you prefer).

Optional full project backup: Dashboard → **Project Settings** → **Database** → **Backups** (plan-dependent). Prefer a snapshot if available.

## Option B — SQL Editor → CSV

1. Dashboard → **SQL** → New query.
2. Paste and run:

```sql
SELECT
  id,
  username,
  display_name,
  class,
  class_number,
  role,
  ecas,
  managed_by_id,
  spelling_level,
  reading_rearranging_level,
  reading_proofreading_level,
  memorization_level,
  proofreading_level,
  created_at,
  updated_at
FROM public.users
ORDER BY class NULLS LAST, class_number NULLS LAST, display_name NULLS LAST;
```

3. Download results as CSV from the results panel.

## Option C — Service role script (full JSON)

1. Put the service role key in the environment (do **not** commit it):

```powershell
$env:SUPABASE_URL = "https://lpyhtbvycxqjjqpwjxyh.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "<paste-service-role-key>"
node scripts/backup-users-table.mjs
```

2. Output lands in `.dev/backups/users-<timestamp>.json`.

Anon key alone cannot export all rows (RLS returns empty).
