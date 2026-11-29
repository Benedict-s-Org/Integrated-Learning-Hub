# Unified Assignment Management

**Date:** 2026-11-29  
**Status:** Approved (2026-11-29)  
**Also filed under:** `docs/superpowers/specs/2026-11-29-unified-assignment-management-design.md`  
**Phase 1–2 plan:** `docs/superpowers/plans/2026-11-29-unified-assignment-management-phase1-2.md`  
**Decision:** Approach C — hub table `public.assignments` + keep legacy `*_assignments` tables with dual-write / guarded sync during transition

## Problem

Digital homework is split across many per-module tables. The student To-Do aggregates them via `get_student_assignments_unified`, but the admin overview (`get_all_assignments_admin_view`) omits Reading and Learning System. Teachers assign from several module-specific UIs. There is no single place to assign every exercise type, no class snapshot on assignment rows, and no clear split between teacher-assigned Reading work and level-based auto recommendations. Future types (homework Quiz, Flashcards, Mindmaps) and currently disconnected flows (`study_plan_assignments`, `daily_homework`) need one assignment spine.

## Goals

1. Introduce a unified hub table and RPCs so create / list / complete / overview share one contract.
2. Ship a central teacher Assignment Management page: pick type → pick content → pick class(es) and/or students → set due date → assign; show completion, averages, and missing lists for all types including Reading and Learning System.
3. Point the student Unified Assignments To-Do at the hub (or hub-backed RPC), with correct deep-links by `exercise_type` + `exercise_id`, and separate Reading **Required** vs **Recommended** sections.
4. Keep legacy module Assign buttons working: legacy inserts sync into the hub; new Management writes hub first and mirrors into legacy tables so nothing is lost during the habit-shift period.
5. Snapshot `assigned_class` at assign time so later class transfers do not rewrite history.
6. Treat Quiz in this system as **asynchronous homework assessment** (due date + completion), not live classroom Interactive Quiz.
7. Style new Management and student section UI with low-glare warm off-white background, dark brown text, clear card borders, responsive layout, and `data-ui` tags on new components.

## Non-goals (this initiative)

- Replacing or deleting live `interactive_quiz_*` classroom sessions.
- Building a full Mindmaps content authoring product (hub type + assign stub only until a content table exists).
- Chinese UI copy (all new strings stay English).
- Immediately hiding every legacy Assign button (hide only after Management is stable in a later phase).
- Rewriting Essay Marking’s local `AssignmentConfig` naming (out of scope; not digital To-Do homework).

## Architecture overview

```text
Teacher (new Management UI)
  → create_assignments_unified RPC
  → INSERT public.assignments (hub)
  → mirror INSERT into matching legacy *_assignments (origin=hub)
  → student To-Do / admin overview read hub-backed RPCs

Teacher (legacy module Assign UI) — transition
  → INSERT legacy *_assignments (unchanged UX)
  → AFTER INSERT trigger / sync → upsert hub row (origin=legacy)
  → same student / admin reads

Student completes practice
  → mark_assignment_complete(hub_or_legacy_id, type)
  → update hub status (+ score when applicable)
  → sync legacy completed flags when a legacy row exists
  → increment_room_coins (existing behaviour)
```

Hub is the **read source of truth** for To-Do and Management overview as soon as backfill lands. Legacy tables remain **write mirrors** and keep existing result FKs (for example `spelling_practice_results.assignment_id` → `practice_assignments`) until a later deprecation phase.

## Hub table: `public.assignments`

### Columns

- `id` uuid PK default `gen_random_uuid()`
- `title` text NOT NULL — display title at assign time (copied from content; offline items use the homework item name)
- `exercise_type` text NOT NULL — see enum list below
- `exercise_id` uuid NULL — content row id when the type has a content table; NULL for Learning System (`grade_key` in metadata), offline manual items, and stubs without content yet
- `assigned_to_user_id` uuid NOT NULL → `users(id)` ON DELETE CASCADE
- `assigned_class` text NULL — **snapshot** of the student’s class (or the class context used when assigning) at insert time; never updated on user class change
- `due_date` timestamptz NULL
- `status` text NOT NULL DEFAULT `'pending'` — `pending` | `completed` | `ongoing`
- `score` numeric NULL — used when the module reports a score (Reading first; others optional)
- `source` text NOT NULL DEFAULT `'teacher'` — `teacher` | `auto_recommend` | `offline_manual`
- `metadata` jsonb NOT NULL DEFAULT `'{}'` — type-specific payload (examples below)
- `reward_coins` integer NULL — optional override; completion may still resolve coins from content defaults when null
- `created_by` uuid NULL → `users(id)` ON DELETE SET NULL
- `created_at` timestamptz NOT NULL DEFAULT now()
- `completed_at` timestamptz NULL
- `legacy_table` text NULL — e.g. `practice_assignments`
- `legacy_id` uuid NULL — id in that legacy table
- CHECK: `status IN ('pending','completed','ongoing')`
- CHECK: `source IN ('teacher','auto_recommend','offline_manual')`
- CHECK: `exercise_type` in allowed set (or use text + app validation with a documented allow-list)

### Unique / indexes

- Unique `(legacy_table, legacy_id)` WHERE both NOT NULL — prevents double hub rows from sync
- Index `(assigned_to_user_id, status, due_date)`
- Index `(exercise_type, created_at DESC)`
- Index `(assigned_class, created_at DESC)`
- Index `(source, exercise_type)` for Reading Required vs Recommended filters

### `exercise_type` allow-list

- `spelling` — legacy `practice_assignments` / `spelling_practices`
- `memorization` — `memorization_assignments` / `saved_contents`
- `proofreading` — `proofreading_practice_assignments` / `proofreading_practices`
- `reading` — `reading_practice_assignments` / `reading_practices`
- `srs` — `set_assignments` / `spaced_repetition_sets` (hub status always `ongoing` for teacher-assigned sets)
- `learning_system` — `learning_system_assignments`; `exercise_id` NULL; `metadata.grade_key`
- `study_plan` — `study_plan_assignments` / `spaced_repetition_study_plans`; status `ongoing`
- `offline_manual` — expanded from / aligned with `daily_homework` subject items; student can mark complete without deep-link
- `flashcards` — initially may reference the same SRS set/question catalog as flashcard review; assignable when content resolver exists
- `mindmap` — reserved; assign UI shows unavailable until a mindmap content table ships
- `quiz` — **homework Quiz** (not Interactive Quiz); own content catalog (new or thin wrapper table) with due date + completion

### `metadata` examples

- Learning System: `{ "grade_key": "P.3", "notes": "..." }`
- Offline manual: `{ "subject": "English", "detail": "WB p.12", "daily_homework_date": "2026-11-29", "class_name": "4A" }`
- SRS / study plan: `{ "plan_id": "...", "set_ids": [...] }`
- Spelling level: `{ "level": 2 }` when needed alongside legacy `practice_assignments.level`
- Sync bookkeeping: `{ "sync_origin": "hub" | "legacy" }` optional; prefer session GUC for trigger guards

## Dual-write and loop prevention

### Preferred write paths

1. **New Management / unified API:** RPC `create_assignments_unified(...)` inserts hub rows, then inserts matching legacy rows, setting `legacy_table` / `legacy_id` on the hub row. Before mirroring, set `SET LOCAL assignments.sync_origin = 'hub'` so legacy AFTER INSERT triggers **do not** create a second hub row.

2. **Legacy Assign UIs (unchanged for now):** continue inserting into legacy tables. AFTER INSERT trigger (or SECURITY DEFINER sync function) upserts a hub row with `legacy_*` filled, `assigned_class` snapshotted from `users.class` at sync time, title/type/exercise_id mapped per type. Skip if a hub row with that `(legacy_table, legacy_id)` already exists. Set `assignments.sync_origin = 'legacy'` so any hub→legacy mirror is not re-entered.

3. **Completion:** extend `mark_assignment_complete` to accept hub ids (and keep accepting legacy ids + type). Resolve hub ↔ legacy via `legacy_id` / reverse lookup. Update hub `status='completed'`, `completed_at`, optional `score`; update legacy `completed` / `completed_at` when present; then call `increment_room_coins` as today. SRS set and study_plan remain non-completing via this RPC (`ongoing` only) unless a future product decision changes that.

### Backfill

One migration after table create:

- Copy every row from each legacy assignment table into `assignments` with mapped columns, `legacy_table` / `legacy_id`, and `assigned_class` from **current** `users.class` (best-effort snapshot; historical class at original assign time is unavailable).
- Map boolean `completed` → hub `status` (`completed` / `pending`); map SRS and study_plan → `ongoing`.
- Reading auto-listed practices that are **not** rows in `reading_practice_assignments` are **not** backfilled as teacher assignments; they continue as `source='auto_recommend'` generated at read time (see Student UI).

## RPCs (hub-backed)

### `create_assignments_unified`

Input (conceptual): exercise_type, exercise_id (nullable), title override optional, due_date, created_by, target_user_ids[], and/or target_class_names[], metadata, reward_coins optional, source default `teacher`.

Behaviour:

- Expand classes → distinct student user ids (active students in those classes).
- For each target user, insert one hub row with `assigned_class` = that user’s `users.class` at insert time (if the teacher selected a specific class context for a multi-class batch, still store the **student’s** class snapshot, not a random pick).
- Mirror into the correct legacy table when a legacy mapping exists.
- For `offline_manual`, also keep `daily_homework` JSON in sync for the relevant date/class when the product still shows morning boards from that table (dual-write until boards read hub).
- Reject or no-op `mindmap` until content exists; `quiz` / `flashcards` only when resolvers + content rows exist.

### `get_student_assignments_unified` (replace body)

- Primary SELECT from `assignments` for `assigned_to_user_id = target`.
- Attach `content_data` jsonb via type-specific joins / resolvers (same shape the frontend deep-link already expects where possible).
- UNION or append Reading `auto_recommend` rows: unassigned practices matching student reading levels, with synthetic or persisted hub rows marked `source='auto_recommend'` (prefer generating in RPC with stable synthetic ids only if persistence is deferred; **preferred:** materialize recommend rows into hub with `source='auto_recommend'` when first shown, or keep virtual rows in RPC with `source` flag and `assignment_id` namespaced — implementation plan must pick one; default for this spec: **virtual recommend rows in RPC only**, never mixed into teacher completion stats).
- Include `offline_manual`, `study_plan`, `quiz`, `flashcards` when present.
- Return `source` and hub `status` so the UI can section Required vs Recommended.

### `get_all_assignments_admin_view` + overview aggregate

- Read from hub only (all types including reading, learning_system, study_plan, offline_manual, quiz, flashcards).
- Filters: type, status, student, class snapshot, date range, source.
- Overview stats: per-type totals, completed, pending/overdue, ongoing, completion rate; average `score` where not null; missing (pending + overdue) student lists.

### `mark_assignment_complete`

- As described under Dual-write; keep coin awarding; Learning System continues to use its reward_coins path already wired in later migrations — hub path must preserve that behaviour.

## Teacher UI: Unified Assignment Management

Replace / rebuild `AssignmentManagement.tsx` as the central page (nav entry already exists conceptually as Assignment Management).

### Assign flow

1. Choose `exercise_type` (only types with a working content picker enabled; others disabled with short English hint).
2. Search and select content for that type (reuse existing catalogs: spelling practices, saved contents, proofreading, reading practices, SRS sets, LS grade keys, study plans, homework quiz definitions when ready, flashcard sets when ready).
3. Choose one or more classes and/or individual students (keep existing All Classes / per-class / Unassigned filters). Multi-class expands to students; each hub row stores that student’s class snapshot.
4. Set due date (optional for `ongoing` types like SRS / study_plan — UI may hide or ignore due date for those).
5. Confirm → `create_assignments_unified`.

### Overview

- Cards / sections for every type’s progress (not only the old four).
- Filters and a detail list with student, type, title, class snapshot, due, status, score.
- Missing list: pending/overdue for selected filters.
- Average score where applicable (Reading first).

### Design (English UI only)

- Page background: low-glare warm off-white (e.g. near `#F7F3EB` / warm stone — avoid harsh pure white and avoid purple-gradient AI defaults).
- Text: dark brown (e.g. near `#3B2F2A` / `#4A3F35`) for body and headings; muted brown for secondary.
- Cards: clear visible borders (1px solid warm taupe/brown-grey), light surface, modest radius; no heavy multi-shadow stacks.
- Responsive: single column on small screens; assign wizard and overview stack; filters wrap.
- All new interactive roots tagged with `data-ui`, for example:
  - `PAGE-ASSIGNMENT-MANAGEMENT`
  - `PANEL-ASSIGN-WIZARD`
  - `FIELD-EXERCISE-TYPE`
  - `FIELD-CONTENT-SEARCH`
  - `FIELD-CLASS-MULTI`
  - `FIELD-STUDENT-MULTI`
  - `FIELD-DUE-DATE`
  - `BTN-ASSIGN-SUBMIT`
  - `PANEL-ASSIGNMENT-OVERVIEW`
  - `PANEL-ASSIGNMENT-MISSING`
  - `LIST-ASSIGNMENT-ROWS`

## Student UI: Unified Assignments

### Required vs Recommended

- **Required work:** hub rows with `source IN ('teacher','offline_manual')` (and study_plan / srs ongoing as required ongoing work).
- **Recommended practice:** Reading (and any future) rows with `source='auto_recommend'`.
- Render as two clearly labelled sections (English): e.g. “Required assignments” and “Recommended practice”. Do not rely on colour alone.

### Deep-link

- On click, branch on `exercise_type` (+ `content_data` / `exercise_id` / metadata) into existing App deep-link handlers for spelling, memorization, proofreading, reading, SRS, Learning System.
- `offline_manual`: inline mark-done control calling completion RPC (no module page).
- `quiz` / `flashcards` / `mindmap`: wire when pages exist; until then hide from student list or show disabled with message (prefer hide unfinished types).

### Design

- Same warm off-white / dark brown / bordered card language as Management for the refreshed sections.
- `data-ui` examples: `PAGE-UNIFIED-ASSIGNMENTS`, `SECTION-ASSIGNMENTS-REQUIRED`, `SECTION-ASSIGNMENTS-RECOMMENDED`, `CARD-ASSIGNMENT-ITEM`, `BTN-ASSIGNMENT-OPEN`, `BTN-OFFLINE-COMPLETE`.

## Special type policies

### Study plans

- Included in hub as `exercise_type='study_plan'`, `status='ongoing'`.
- Appear in teacher overview and student Required (ongoing).
- Do not award coins via `mark_assignment_complete`.
- Legacy `study_plan_assignments` remains mirrored; one-active-plan uniqueness stays enforced on legacy until product revisits that rule.

### Daily homework / offline manual

- Teachers can create offline checklist items from Management (`offline_manual`) and/or continue editing `daily_homework` boards; sync expands to per-student hub rows for the class on that date when using the unified assign path.
- Morning duty / Missing ledger flows remain authoritative for class-monitor offline tracking during transition; hub rows enable student To-Do visibility and Management stats.
- Completion on To-Do marks hub complete; coin policy for offline items: **default no automatic practice coins** unless explicitly configured in metadata (avoid double-paying with morning duty rewards). Document in implementation plan.

### Flashcards

- Assign entry in Management once a content resolver exists (initially SRS set or dedicated flashcard collection).
- Until resolver ships, type appears disabled in the wizard.

### Mindmaps

- Type reserved in allow-list and Management dropdown disabled (“Coming soon”).
- No content table in this initiative.

### Homework Quiz

- Distinct from Interactive Quiz / Class Dashboard live board.
- New or minimal `homework_quizzes` (or equivalent) content entity: title, questions payload or FK, optional reward_coins.
- Assignments use `exercise_type='quiz'`, support `due_date`, `status` pending/completed, optional `score`.
- Student deep-links to a homework quiz player page (to be planned in implementation; can be phased after hub + Management for existing types).

## Compatibility phases

**Phase 0 — Spec approval** (this document).

**Phase 1 — Database:** create `assignments`, indexes, RLS, backfill, sync triggers/functions, hub-backed RPCs, extended `mark_assignment_complete`.

**Phase 2 — Teacher Management UI:** assign wizard + full-type overview (existing six digital types + study_plan + offline_manual); quiz/flashcards/mindmap gated.

**Phase 3 — Student To-Do:** switch to hub RPC fields including `source`; Required vs Recommended; offline complete control.

**Phase 4 — Content stubs:** homework quiz catalog + player; flashcards resolver; keep mindmap disabled.

**Phase 5 — Soft-hide legacy Assign buttons** only after Management is trusted; keep triggers until legacy writes stop; later optional drop of legacy tables (separate decision).

## Security and RLS

- Students: SELECT own hub rows; UPDATE limited to completion fields on own pending rows (or completion only via SECURITY DEFINER RPC).
- Admin / class_staff: SELECT/INSERT/UPDATE per existing staff patterns; class_staff scoped by assigned classes where the app already scopes that way.
- All new SECURITY DEFINER RPCs: `SET search_path = public, pg_temp`, auth checks consistent with current assignment RPCs.

## Testing

- Backfill row counts match legacy tables.
- Legacy assign → hub row appears once; hub assign → legacy row appears once (no duplicates).
- Admin overview includes Reading and Learning System.
- Class transfer after assign does not change `assigned_class` on old rows.
- Student Required vs Recommended separation for Reading.
- Completion awards coins once for spelling/memorization/proofreading/reading/learning_system; SRS/study_plan/offline default do not double-award.
- Multi-class assign creates one row per student with correct snapshots.
- UI: `data-ui` present on new roots; English-only strings; responsive smoke on narrow viewport.

## Approved defaults (locked)

These are fixed unless the reviewer rejects them:

1. Auto-recommend Reading rows stay **virtual in the student RPC** (not stored as hub teacher stats).
2. Offline manual completion does **not** auto-call `increment_room_coins` by default.
3. Homework Quiz content table is added in Phase 4, not Phase 1.
4. Spec file may be committed when the user asks; implementation starts only after explicit approval of this spec and a written implementation plan.

## Out-of-scope reminders

- Do not use the browser automation tool for verification; manual UI check by the user.
- Do not present project data as markdown tables in chat replies (user preference); this spec uses lists and sections for readability in-repo.
