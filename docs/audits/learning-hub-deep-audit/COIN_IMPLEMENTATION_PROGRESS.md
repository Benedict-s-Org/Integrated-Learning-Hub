# Coin implementation progress

**Updated:** 2026-12-26 20:12 HKT
**Current phase:** Production release in progress — 10 coin migrations & `weekly-coin-transfer` deployed; committing approved coin files to `main`  
**Production:** 10 coin migrations applied and verified (374/374 matched); `weekly-coin-transfer` deployed (unauth 401 verified). Frontend push to `main` pending.

Historical records, not rewritten:

- `17_COIN_IMPLEMENTATION_PLAN.md`
- `18_P0_COIN_PRECHECKS.md`
- `19_P1_COIN_CONTAINMENT.md`

---

## Phase status

| Phase | Status |
|---|---|
| P0 Local pre-checks and snapshot procedure | Complete |
| P1 Containment | Accepted locally with documented limitations |
| P2 Additive schema | Implemented and verified locally. PASS. |
| P3 Kernel + award / penalty / reversal | Implemented and verified locally. PASS. |
| P4 Toilet allowance + 180-second cooldown | Implemented and verified locally. PASS. |
| P5 Weekly settlement | Implemented and verified locally. PASS. |
| P6 Retrospective holiday correction | Implemented and verified locally. PASS. |
| P7 Progress Log Option A | Implemented and verified locally. PASS. |
| P8 Historical review | Implemented and verified locally. PASS. |
| P9 Verifier / cleanup hygiene | Implemented and verified locally. PASS. |

Confirmed settlement decision: keep Sunday 00:00 Hong Kong; keep cron `0 16 * * 6`; settle the immediately preceding Monday–Friday school week. Implemented in P5.

---

## Owner decisions (2026-12-25)

1. **Assignment completion coin rewards:** ON HOLD. No further investigation.
2. **Guest Dashboard:** planned for future removal. No additional development or investigation.
3. **Sync Users:** unresolved, unrelated to P1, deferred. Not fixed.

---

## Local Supabase

Windows reserved TCP range `54272-54371` remains unchanged. Local stack stays on remapped ports `55320-55329`, API `http://127.0.0.1:55321`, DB `55322`. P5 and P6 migrations were applied only to this local stack.

---

## Completed changes

**P0**

- Local uniqueness and week-window checks.
- Production snapshot procedure written, not executed.

**P1**

- Hid Class Dashboard **Sync Coin Balances** and Admin Progress **Sync All Balances**.
- Left **Sync Users** in place.
- Stopped Progress Log mount cleanup. Revert actions kept.
- Local migration revokes public EXECUTE on rebuild, cleanup, and weekly transfer.
- `weekly-coin-transfer` requires cron secret or service-role bearer.
- Award, toilet, revert, holiday formula, and cron schedule unchanged.

**P2**

- Added nullable journal, Progress Log, cooldown, and settlement columns.
- Added partial unique indexes for `operation_id` and `idempotency_key` when present.
- Inserted `system_config.holiday_start_date` with empty value.
- Left existing functions, grants, RLS, balances, and application code unchanged.
- Did not backfill legacy rows.
- Did not install the P3 kernel.

**P3**

- Installed internal `apply_coin_operation` kernel. Not granted to `anon` or `authenticated`.
- Rewrote public award / revert / homework-revert wrappers to lock the pupil spendable row, record requested vs applied amounts, and keep journal + Progress Log in one transaction.
- Ordinary teacher penalties clamp. Award reversals may make `coins` negative. Morning-duty downward deltas reverse the previously applied duty amount.
- Duplicate `operation_id` replay does not apply twice. Second reversal is rejected. Concurrent homework awards and concurrent reverts apply once.
- Homework overwrite now reverses through the kernel and keeps the original Progress Log row.
- Neutralized `on_student_record_deleted` so hard delete no longer changes coins.
- Client award/revert calls send a per-click `operation_id`. Student History delete now reverts through `coinService`.
- Existing pupil balances were not bulk-rewritten.

**P4**

- Lesson-time toilet visits now go through the kernel as `toilet_allowance`.
- Visits reduce `toilet_coins` by 20 only. `user_room_data.coins` stays unchanged.
- Progress Log spendable `coin_amount` is `0`. Requested amount is stored as `-20`.
- Remaining allowance `< 20` is rejected on the server.
- A strict 180-second per-pupil cooldown is enforced with server time for teachers and admins. There is no override.
- Same `operation_id` retry does not deduct twice. Concurrent visits serialize on the pupil row lock.
- Free-time / recess logging stays a zero-amount Progress Log record and does not reduce `toilet_coins`.
- Toilet reversal restores allowance and does not change spendable coins.
- Weekly settlement logic was not changed.
- Existing pupil balances were not bulk-rewritten.

**P5**

- Weekly settlement now goes through the kernel as `weekly_bonus`.
- Cron remains `0 16 * * 6` / Sunday 00:00 Hong Kong.
- Sunday settlement uses the immediately preceding Monday–Friday school week.
- The existing holiday proportional formula is unchanged: `holiday_mode = true` counts 5 holidays; otherwise manual holiday dates in that week are counted. `holiday_start_date` is not used yet.
- Remaining allowance is credited to `user_room_data.coins`, then `toilet_coins` is reset to 100.
- Each pupil is settled at most once per week with key `weekly_bonus:{hk_week_start}:{student_id}`.
- Positive credits write journal and Progress Log rows. Zero-credit settlements still persist journal inputs and do not write a Progress Log bonus row.
- Journal rows store `week_start`, `allowance_at_settlement`, `holiday_count_used`, and `credited_amount`.
- Pupil rows are locked before settlement. Concurrent or repeated settlement credits once.
- Retrospective holiday correction was not implemented.

**P6**

- Admin can save a retrospective `holiday_start_date`, including a past date, through `correct_weekly_holiday_settlement`.
- Direct client writes of `holiday_start_date` are blocked. Class staff holiday toggle still writes `holiday_mode` only and does not correct settled weeks.
- Holiday count now uses the existing formula with the start date: if `holiday_mode = true` and no start date, count is 5; otherwise Monday–Friday dates in `manual_holiday_dates` or on/after the start date are counted.
- Verified settled weeks are recalculated with that formula. Only `target_credit - effective_credit` is applied.
- Overpayment deducts the full excess and may make `coins` negative. Underpayment credits the missing amount.
- Corrections write a new `coin_transactions` row and a Progress Log row. Original weekly settlement rows stay unchanged.
- Repeated save of the same start date writes nothing when the week is already at the target credit. A later start-date change corrects from the current effective week credit.
- Historical weekly rows without verified settlement inputs are skipped.
- The in-progress unsettled week is not corrected. The next normal settlement uses the new holiday count.
- Existing pupil balances without verified weekly settlement inputs were not rewritten.

**P7**

- Progress Log layout is unchanged except Option A additions.
- Table headers and Excel now show each pupil’s current spendable balance from `user_room_data.coins`.
- Brought Forward, daily change, drawer total, and Excel figures use spendable amounts.
- Virtual rows stay visible and are excluded from spendable totals.
- Current and historical toilet allowance events contribute `0` to spendable totals. Historical toilet rows keep their stored `coin_amount`.
- Clamped and zero-applied penalties show the applied amount, and the requested amount when it differs.
- Reverted original rows stay out of ordinary totals. No second spendable reversal row is counted.
- Brought Forward and cumulative figures are labelled as period change, not live balance.
- Existing class, month, year, search, revert, and Excel export paths remain.
- Google Sheets code was not changed. Option B was not started.
- Existing balances and historical records were not rewritten.

---

## Modified files

P1:

- `src/pages/ClassDashboardPage.tsx`
- `src/pages/AdminProgressPage.tsx`
- `src/components/admin/ProgressLog.tsx`
- `supabase/functions/weekly-coin-transfer/index.ts`
- `supabase/functions/weekly-coin-transfer/auth.ts`
- `supabase/migrations/20261224181632_p1_coin_containment.sql`
- `src/test/coins/p1Containment.test.ts`

P2:

- `supabase/migrations/20261225085746_p2_coin_additive_schema.sql`
- `src/test/coins/p2AdditiveSchema.test.ts`

P3:

- `supabase/migrations/20261225090724_p3_coin_kernel_award_reversal.sql`
- `supabase/migrations/20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql`
- `supabase/migrations/20261225091354_p3_virtual_reversal_applied_amount.sql`
- `src/services/coinService.ts`
- `src/pages/ClassDashboardPage.tsx`
- `src/pages/AdminProgressPage.tsx`
- `src/components/admin/tabs/StudentHistory.tsx`
- `src/test/coins/p3Kernel.test.ts`

P4:

- `supabase/migrations/20261225093258_p4_toilet_allowance_cooldown.sql`
- `src/services/coinService.ts`
- `src/test/coins/p4Toilet.test.ts`

P5:

- `supabase/migrations/20261225094208_p5_weekly_settlement.sql`
- `supabase/migrations/20261225094300_p5_weekly_helper_grants.sql`
- `src/test/coins/p5Weekly.test.ts`

P6:

- `supabase/migrations/20261225094751_p6_holiday_correction.sql`
- `src/services/holidayService.ts`
- `src/pages/ClassDashboardPage.tsx`
- `src/test/coins/p6Holiday.test.ts`

P7:

- `src/lib/progressLogSpendable.ts`
- `src/components/admin/ProgressLog.tsx`
- `src/test/coins/p7ProgressLog.test.ts`

P8:

- `src/lib/coinDiscrepancyReport.ts`
- `scripts/coin-discrepancy-report.mjs`
- `src/test/coins/p8Discrepancy.test.ts`

P9:

- `supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql`
- `src/test/coins/p9Verifier.test.ts`

Local startup only:

- `supabase/config.toml`
- `supabase/migrations/20261129180100_backfill_assignments_hub.sql`
- `supabase/migrations/20261129180200_assignments_legacy_sync_triggers.sql`
- `supabase/migrations/20261129180300_create_assignments_unified_rpc.sql`
- `supabase/migrations/20261129180400_hub_backed_assignment_read_rpcs.sql`

This file: `docs/audits/learning-hub-deep-audit/COIN_IMPLEMENTATION_PROGRESS.md`

---

## P2 schema changes

`coin_transactions` added nullable:

- `operation_id`, `idempotency_key`, `operation_class`
- `requested_amount`, `applied_amount`, `balance_before`, `balance_after`
- `student_record_id` referencing `student_records(id)` `ON DELETE SET NULL`
- `reverses_operation_id`
- `week_start`, `allowance_at_settlement`, `holiday_count_used`, `credited_amount`

`student_records` added nullable:

- `operation_id`
- `requested_amount`

`user_room_data` added nullable:

- `last_lesson_toilet_at`

`system_config`:

- inserted `holiday_start_date = ''`
- kept `holiday_mode` and `manual_holiday_dates`

Indexes:

- `coin_transactions_operation_id_uidx` unique where `operation_id IS NOT NULL`
- `coin_transactions_idempotency_key_uidx` unique where `idempotency_key IS NOT NULL`
- `student_records_operation_id_uidx` unique where `operation_id IS NOT NULL`

Optional allowance before/after columns were not added. Design marks them optional; settlement audit uses the required weekly fields.

New operation fields stay nullable so current writers can keep inserting without P3 kernel changes, and so legacy rows remain readable.

---

## P2 migration test results

Local only. `npx supabase migration up` targeted `127.0.0.1:55322`. Production was not contacted.

Pre-migration local snapshot:

- `user_room_data`: 17 rows; coins sum 4476; virtual sum 8; toilet sum 1700
- balance fingerprint `5b316fa29c2867d933abaa7437da880a`
- `student_records`: 88 rows; fingerprint `1c27ea845b148d4a6a0b127c2be9afcc`
- `coin_transactions`: 88 rows; fingerprint `b96179e52743fbb0682d608cb54e1a17`

Post-migration snapshot matched exactly. Existing balances and history amounts were unchanged.

After migration:

- 16 new columns exist and are nullable
- 3 partial unique indexes exist
- all 88 legacy journal rows and 88 Progress Log rows have null operation fields
- all 17 room rows have null `last_lesson_toilet_at`
- `holiday_mode=false`, `manual_holiday_dates=[]`, `holiday_start_date=''`
- duplicate non-null `operation_id` inserts were rejected, then rolled back with no leftover probe rows
- existing coin functions remained present

---

## P3 kernel changes

Public RPC names stay the same. Optional `p_operation_id` may be omitted; the kernel then generates one.

Functions:

- `apply_coin_operation(...)` internal kernel
- `increment_room_coins(...)` award / penalty / morning-duty correction wrapper
- `revert_student_record(...)` applied-amount reversal
- `revert_homework_record(...)` reverse, no hard delete
- `handle_student_record_deletion()` no longer mutates coins
- `upsert_morning_duty_log(...)` locks the pupil row and keeps the existing `coins_awarded` delta
- `mark_assignment_complete(...)` keeps the existing completion path and sets an internal award flag so wrapper auth does not newly block it

Accounting:

- Award adds the requested amount, including from a negative balance
- Ordinary penalty clamps at 0 and does not make an already negative balance more negative
- Zero-applied penalties are recorded
- Award reversal uses the original applied amount and may go negative
- Virtual award/revert changes `virtual_coins` only
- Toilet reversal restores allowance only

Local D12 uniqueness remains 1 spendable row per pupil. Production uniqueness is still unverified.

---

## P3 migration and runtime test results

Local only. Production was not contacted.

Pre-P3 local snapshot of the existing 20 room rows:

- rooms 20; coins sum 6495
- balance fingerprint `4554956790c9c47e32cb4d30784c99fc`

After P3 migrations, those same 20 original room rows still match that fingerprint. Later synthetic test users were added only for local tests.

P3 runtime, synthetic local users only: 26 passed, 0 failed.

A first local P3 apply left morning duty unable to resolve `increment_room_coins` because extra overloads collided with the new defaulted signature. That was fixed before P3 acceptance. A virtual revert that used journal spendable `applied_amount = 0` was also fixed before acceptance.

---

## P4 toilet changes

`deduct_toilet_coins(p_user_id, p_amount, p_operation_id default null)` is now a thin wrapper. Existing two-argument callers still work.

Kernel `toilet_allowance`:

- locks the pupil `user_room_data` row
- rejects remaining allowance below the requested amount
- rejects a second lesson-time visit within 180 seconds
- reduces `toilet_coins` only
- writes Progress Log `coin_amount = 0`
- writes journal `applied_amount = 0`
- stores `last_lesson_toilet_at`

`coinService.deductToiletCoins` sends a per-click `operation_id`. Class Dashboard still uses the `< 20` UI gate and the existing free-time path. Server cooldown errors surface through the existing failure alert.

Anon EXECUTE on `deduct_toilet_coins` is revoked. Authenticated staff and `service_role` remain allowed.

---

## P4 migration and runtime test results

Local only. Production was not contacted.

Pre-P4 / post-P4 original 20 room rows, after the P4 migration and after the P4/P3 runtime tests:

- rooms 20; coins sum 6495; toilet sum 2000
- balance fingerprint `4554956790c9c47e32cb4d30784c99fc`

P4 runtime, synthetic local users only: 19 passed, 0 failed.

| Check | Result |
|---|---|
| Lesson-time visit reduces `toilet_coins` by 20, leaves `coins` unchanged, Progress Log `coin_amount = 0`, journal `applied_amount = 0` | Passed |
| Teacher and admin second visit within 180 seconds rejected | Passed |
| Cooldown uses stored server time and expires after 180 seconds | Passed |
| Same `operation_id` retry does not deduct twice | Passed |
| Concurrent lesson-time visits: one succeeds, the other is rejected | Passed |
| Remaining allowance `< 20` blocks the visit | Passed |
| Free-time / recess log does not reduce `toilet_coins` | Passed |
| Progress Log toilet row is neutral with spendable `coin_amount = 0` | Passed |
| Toilet reversal restores allowance and does not change spendable coins | Passed |
| Two-argument and `service_role` toilet callers still work | Passed |
| Pupil JWT cannot deduct toilet coins | Passed |
| Award / penalty / reversal still work | Passed |
| Homework / handbook / morning duty still work | Passed |
| QR scanner award still works | Passed |
| Virtual coins still work | Passed |
| P1 rebuild / cleanup / weekly denies still hold | Passed |
| Local `weekly-coin-transfer` unauthenticated | 401 |

P3 runtime re-run after P4: 26 passed, 0 failed. New toilet rows now store `coin_amount = 0`, and toilet reversal still restores allowance.

Live `transfer_toilet_coins_weekly()` body still matches the existing holiday-formula function. P4 did not change weekly settlement logic or cron.

---

## Existing functionality regression results

Synthetic local users only. Deferred assignment, Guest Dashboard, and Sync Users paths were not re-investigated.

| Check | Result |
|---|---|
| `src/test/coins/p1Containment.test.ts` | Passed, 6 tests |
| `src/test/coins/p2AdditiveSchema.test.ts` | Passed, 3 tests |
| `src/test/coins/p3Kernel.test.ts` | Passed, 3 tests |
| `src/test/coins/p4Toilet.test.ts` | Passed, 2 tests |
| P3 runtime regression | Passed, 26 tests |
| P4 runtime | Passed, 19 tests |
| Progress Log sheet classify / grid tests | Passed, 4 tests |
| Teacher award / penalty / reversal | Passed |
| Homework / handbook / morning duty | Passed |
| QR scanner award | Passed |
| Toilet deduction and free-time log | Passed |
| Virtual coins | Passed |
| Original 20 local room rows after P4 migration and P4/P3 runtime | Unchanged |

A later close-out re-run of the old P1 runtime script called local `weekly-coin-transfer` with the service-role bearer. That executed the existing weekly settlement on the local stack only. The original 20 local rows then had coins sum `8495` and toilet sum `2000`. Production was not contacted. No restore was attempted.

The same P1 runtime script still reports the previously documented failures: assignment completion (`audit_logs.actor_user_id` null; ON HOLD), Guest Dashboard `outside_hours`, and Sync Users. Those were not treated as P4 regressions.

UI click-through remains unverified because the workspace browser tool is banned. Remaining cooldown is enforced on the server. The Class Dashboard still shows the existing failure alert if the RPC rejects a visit. Remaining-cooldown display was not added; the design marks that display as optional.

---

## P5 migration and runtime test results

Local only. Production was not contacted. Weekly settlement was invoked only for isolated synthetic `p5-*` pupils through the kernel. The school-wide `transfer_toilet_coins_weekly()` wrapper was not executed.

Pre-P5 / post-P5 baseline local room rows:

- rooms 114; coins sum 18369; toilet sum 11400
- balance fingerprint `31942277d895d03bb2447127285cc51c`

P5 runtime, synthetic local users only: 17 passed, 0 failed.

| Check | Result |
|---|---|
| Sunday 00:00 Hong Kong and Monday morning settle 2026-12-21 to 2026-12-25 | Passed |
| Start `coins = 40`, no visits, zero-holiday settlement → `140`, allowance `100` | Passed |
| One visit → allowance 80, visit did not change `coins`, settlement credit 80, final `120` | Passed |
| Zero allowance settlement credits 0, resets allowance to 100, persists journal inputs, writes no Progress Log bonus | Passed |
| `holiday_mode = true` credits 0 with holiday count 5 | Passed |
| One manual holiday reduces credit by 20 | Passed |
| Repeated settlement credits once | Passed |
| Concurrent settlement credits once | Passed |
| Toilet visit during settlement does not charge the same 20 twice | Passed |
| Pupil and teacher cannot execute weekly transfer | Passed |
| Unauthenticated `weekly-coin-transfer` | 401 |
| Award / penalty / reversal / homework / handbook / morning duty / scanner / toilet / virtual coins | Passed |
| Baseline 114 room rows unchanged | Passed |

P3 runtime re-run after P5: 26 passed, 0 failed.  
P4 runtime re-run after P5: 19 passed, 0 failed.  
P1–P5 unit tests: 16 passed, 0 failed.  
Progress Log classify / grid tests: 4 passed, 0 failed.

The old P1 runtime script was not re-run, because it calls local weekly settlement with the service-role bearer.

---

## Deferred / on-hold issues

Unchanged from P1 acceptance:

- Assignment completion coin rewards: ON HOLD
- Guest Dashboard: planned for future removal
- Sync Users: unresolved, deferred
- UI click-through: unverified; browser tool is banned
- Production uniqueness, grants, live balances: unverified; snapshot not executed
- `revert_coin_batch` is still missing. No current UI caller was found.

P6 now uses `holiday_start_date` in the existing holiday formula. Post-settlement toilet reversal remains unspecified and was not invented.

Historical toilet rows keep their stored negative `coin_amount`. P7 treats those events as spendable `0` in totals. P8 reports those rows as weekly allowance events and does not rewrite them.

---

## P6 migration and runtime test results

Local only. Production was not contacted. Weekly settlement was not run school-wide. Isolated synthetic `p6-*` pupils were settled through the kernel. Historical unverifiable weekly rows were skipped.

P6 runtime, synthetic local users only: 13 passed, 0 failed.

| Check | Result |
|---|---|
| Overpayment recovers the full excess and may make `coins` negative | Passed (`110` settled, spent to `30`, correction `-100` → `-70`) |
| Original weekly settlement journal and Progress Log rows remain | Passed |
| Repeated save of the same start date does not duplicate the correction | Passed |
| Later start-date change corrects from the current effective week credit | Passed |
| Returning to an earlier start date applies a new verified difference | Passed |
| Underpayment credits the missing amount | Passed (`40` → `140`) |
| Unverifiable historical week is skipped | Passed |
| Class staff cannot set the start date or run correction | Passed |
| In-progress unsettled week waits for the next settlement | Passed (`0` credit, holiday count `5`) |
| Award / penalty / reversal / homework / handbook / morning duty / scanner / toilet / virtual coins | Passed |
| Baseline rooms without P5/P6 synthetics unchanged | Passed (`140` rooms, coins `18593`, fingerprint `c45526ae73afaed957f61241140b6a63`) |
| `holiday_start_date` restored empty after tests | Passed |

P1 rooms remain 20 / coins `7695` / toilet `2000`. P2 rooms remain 3 / coins `619` / toilet `300`. The original local `system_default` room remains coins `600`.

P3 runtime re-run after P6: 26 passed, 0 failed.  
P4 runtime re-run after P6: 19 passed, 0 failed.  
P5 runtime re-run after P6: 17 passed, 0 failed.  
P1–P6 unit tests: 18 passed, 0 failed.  
Progress Log classify / grid tests: 4 passed, 0 failed.

The old P1 runtime script was not re-run, because it calls local weekly settlement with the service-role bearer.

UI click-through remains unverified because the workspace browser tool is banned. The admin start-date controls were added in English on Class Dashboard.

---

## P7 reader and runtime test results

Local only. Production was not contacted. No balances were rewritten. Google Sheets code was not changed.

P7 runtime, synthetic local users only: 9 passed, 0 failed.

| Check | Result |
|---|---|
| Historical toilet row kept stored `-20` and counted as spendable `0` | Passed |
| Current toilet row stored `0` and did not change spendable total | Passed |
| Virtual rows excluded from spendable totals | Passed |
| Clamped penalty showed applied `-12` with requested `-20` | Passed |
| Zero-applied penalty remained visible and did not change spendable totals | Passed |
| Reverted original excluded; no second spendable reversal row | Passed |
| Ordinary spendable total skipped virtual, toilet, and reverted rows | Passed (`38` vs raw `28`) |
| Current balance matched `user_room_data.coins` | Passed |
| Award / penalty / reversal still work | Passed |
| Baseline rooms without P7 synthetics unchanged | Passed |

P1 rooms remain 20 / coins `7695` / toilet `2000`. P2 rooms remain 3 / coins `619` / toilet `300`. The original local `system_default` room remains coins `600`. The historical toilet test row still stores `coin_amount = -20`.

P3 runtime re-run after P7: 26 passed, 0 failed.  
P4 runtime re-run after P7: 19 passed, 0 failed.  
P5 runtime re-run after P7: 17 passed, 0 failed.  
P6 runtime re-run after P7: 13 passed, 0 failed.  
P1–P7 unit tests: 23 passed, 0 failed.  
Academic-year helper tests: 5 passed, 0 failed.  
Progress Log classify / grid tests: 4 passed, 0 failed.

Existing Progress Log filters and Excel export remain in the reader. UI click-through remains unverified because the workspace browser tool is banned.

The old P1 runtime script was not re-run, because it calls local weekly settlement with the service-role bearer.

---

## P8 historical discrepancy report and runtime test results

Local only. Production was not contacted. The report reuses `user_room_data`, `student_records`, and `coin_transactions`. It does not rebuild balances, rewrite historical toilet rows, or apply corrections.

P8 unit tests: 12 passed, 0 failed.

Synthetic local discrepancy examples:

| Check | Result |
|---|---|
| Aligned spendable history produced no H1 finding | Passed |
| Live `70` vs spendable Progress Log `50` reported as genuine H1 review item | Passed |
| Live `80` vs spendable `100` with historical toilet `-20` reported as expected H1 | Passed |
| Historical toilet `-20` reported as H2 weekly allowance event | Passed |
| Starter house/inventory produced no H3 finding | Passed |
| House level `2` plus extra inventory and no shop ledger reported as H3 | Passed |
| Award Progress Log row without a journal mate reported as genuine H4 | Passed |
| Zero weekly credit journal without a Progress Log bonus reported as expected H4 | Passed |
| Two reversal journals for one reverted award reported as H5 | Passed |
| Negative live coins reported as H6 and left unchanged | Passed |
| Duplicate room rows reported as H7 in the classifier snapshot | Passed |
| Virtual `5` vs virtual Progress Log `10` reported as H8; spendable H1 stayed clear | Passed |
| Report refused a production URL | Passed |
| Local fingerprints of rooms, Progress Log rows, and journal rows unchanged after the report | Passed |
| Historical toilet test row still stores `coin_amount = -20` | Passed |

H7 is covered by the classifier against a synthetic snapshot. The local `user_room_data_user_id_key` unique constraint prevents inserting a second room row, so the local restore currently has no H7 finding.

P3 runtime re-run after P8: 26 passed, 0 failed.  
P4 runtime re-run after P8: 19 passed, 0 failed.  
P5 runtime re-run after P8: 17 passed, 0 failed.  
P6 runtime re-run after P8: 13 passed, 0 failed.  
P7 runtime re-run after P8: 9 passed, 0 failed.  
P1–P8 unit tests: 35 passed, 0 failed.  
Academic-year helper tests: 5 passed, 0 failed.  
Progress Log classify / grid tests: 4 passed, 0 failed.

The old P1 runtime script was not re-run, because it calls local weekly settlement with the service-role bearer.

The production snapshot was not taken. Production discrepancy counts remain unverified.

---

## P9 rebuild retirement and cleanup hygiene results

Local only. Production was not contacted. The P9 migration was applied only to the local stack. Existing balances were not rebuilt or corrected. Progress Log mount cleanup stayed disabled, so historical records remained in place.

P9 unit tests: 5 passed, 0 failed.

| Check | Result |
|---|---|
| `rebuild_user_balances` no longer zeros or rewrites `coins` / `virtual_coins` | Passed |
| Pupil and school-wide rebuild calls raise the retired-write error | Passed |
| Live balances unchanged after rebuild attempts | Passed |
| Authenticated and anon cannot execute rebuild or cleanup | Passed |
| Cleanup deleted one synthetic reverted row older than 30 days | Passed |
| Cleanup left recent reverted rows and historical toilet `-20` intact | Passed |
| Cleanup did not change `coins` or `virtual_coins` | Passed (`55` / `7`) |
| Award then reversal restored spendable coins and kept the Progress Log row | Passed (`65` → `55`) |
| Delete trigger still returns `OLD` without changing coins | Passed |
| Sync Coin Balances / Sync All Balances remain hidden | Passed |
| P8 read-only report remains the review path and did not change fingerprints | Passed |

P3 runtime re-run after P9: 26 passed, 0 failed.  
P4 runtime re-run after P9: 19 passed, 0 failed.  
P5 runtime re-run after P9: 17 passed, 0 failed.  
P6 runtime re-run after P9: 13 passed, 0 failed.  
P7 runtime re-run after P9: 9 passed, 0 failed.  
P1–P9 unit tests: 40 passed, 0 failed.  
Academic-year helper tests: 5 passed, 0 failed.  
Progress Log classify / grid tests: 4 passed, 0 failed.

The old P1 runtime script was not re-run, because it calls local weekly settlement with the service-role bearer.

`scripts/run_abby_rebuild.ts` still names the retired RPC. It is not a Learning Hub UI path, and the local function now refuses the write.

---

## Genuine blockers

None for local P9.

Production P9 still needs owner approval and a separate deploy decision. No production balances were reviewed or corrected.

---

## P9 result

**PASS**

Local `rebuild_user_balances` can no longer rewrite student coin balances. Cleanup deletes only old reverted Progress Log rows and does not change `coins` or `virtual_coins`. Reversal, historical records, and the P8 read-only report remain in place.

---

## Final local validation

**Date:** 2026-12-25 18:41 HKT  
**Mode:** Local only. No production queries. No deploy, commit, or push. No application code changes.

Local P0–P9 coin repair remains intact. Fresh coin unit tests, a current-source unit suite, and read-only local checks ran in this pass. P3–P7 runtime suites were not re-executed because they passed during the P9 close-out at 18:31 HKT. The old P1 runtime script was not re-run because it calls local weekly settlement with the service-role bearer.

### Confirmed coin business rules

| Rule | Local result |
|---|---|
| 1. Coins are spendable currency | Passed. Live spendable balance remains `user_room_data.coins`. |
| 2–3. Progress Log and journal match spendable changes | Passed. P9 award `+10` and reversal `-10` match journal applied amounts; live coins stayed `55` after reversal. |
| 4. Toilet allowance, not spendable deduction | Passed. Current toilet rows store spendable `0` and requested `-20`. |
| 5 / 9. Shop and house | ON HOLD. `useInventory.buyItem` remains client-side. |
| 6–8. Negative balances only for award reversal or holiday overpayment; no debt table; no `CHECK (coins >= 0)` | Passed locally from P3/P6 runtime evidence and schema check. |
| 7 / 10. Clamp and applied vs requested amounts | Passed from P3 runtime and current toilet requested/applied storage. |
| 11. Traceable allowance-only toilet events | Passed. |
| 12–13. Duplicate and concurrent protection | Passed from last P3–P6 runtime runs. |
| 14. Preserve existing balances until historical review | Passed. Rebuild refuses writes. P8 report is read-only. |
| 15. Google Sheets is not the ledger | ON HOLD. Sheet grid still sums raw `coin_amount`. |
| 16. Retrospective holiday correction | Passed from last P6 runtime run. Local `holiday_start_date` is empty after tests. |
| Weekly settlement Sunday 00:00 HK, preceding Mon–Fri, cron unchanged | Passed. `coin_settled_school_week_start('2026-12-27 00:00:00+08')` = `2026-12-21`. Cron `0 16 * * 6`. |

### Tests

| Suite | Result |
|---|---|
| P1–P9 coin unit tests | 40 passed, 0 failed |
| Academic-year helper tests | 5 passed, 0 failed |
| Progress Log classify / grid tests | 4 passed, 0 failed |
| Current `src/test` excluding integration | 644 passed, 14 failed, 6 failed files |
| P3 runtime, last P9 close-out | 26 passed, 0 failed; not re-run |
| P4 runtime, last P9 close-out | 19 passed, 0 failed; not re-run |
| P5 runtime, last P9 close-out | 17 passed, 0 failed; not re-run |
| P6 runtime, last P9 close-out | 13 passed, 0 failed; not re-run |
| P7 runtime, last P9 close-out | 9 passed, 0 failed; not re-run |
| P8 read-only report | Re-run. `autoCorrected=false`. 226 local findings. Room and record fingerprints unchanged. |
| Auth integration tests | UNVERIFIED. Not run because `.env.local` points at the remote project. |
| UI click-through | UNVERIFIED. Browser tool is banned. |

The 14 current-source unit failures are outside the coin repair: missing `Navigation` import path, `useAuth` without `AuthProvider`, audio/text processor assertions, and one essay-marking session restore. Coin work did not modify those files. They are not treated as coin regressions.

### Other local checks

| Check | Result |
|---|---|
| Local `UNIQUE(user_id)` present; duplicate coin rows | 0 |
| Authenticated cannot execute kernel, rebuild, cleanup, or weekly transfer | Passed |
| Authenticated award, toilet, revert, and admin holiday-correction execute remain | Passed |
| Anon cannot execute those coin RPCs | Passed |
| Rebuild school-wide call refused; P9 pupil stayed `55` / `7` | Passed |
| Delete trigger returns `OLD` | Passed |
| Sync Coin Balances / Sync All Balances hidden; Sync Users remains | Passed |
| Progress Log mount cleanup absent; Current Balance / period-change labels present | Passed |
| Holiday start-date control present | Passed |
| Migration files P1 → P9 are timestamp-ordered | Passed |
| Local `schema_migrations` lists P1–P6 only | Recorded. P9 live body was applied directly. Production must apply `20261225183000_p9_retire_rebuild_cleanup.sql` through the normal migration path. |

ON HOLD / deferred items were left unchanged: assignment completion coin rewards, Guest Dashboard, Sync Users, shop and house, Google Sheets, archive redesign.

P3 already routes `mark_assignment_complete` through the kernel. Further assignment-reward investigation stayed ON HOLD.

---

## Genuine blockers

None for local P0–P9 coin validation.

Production release remains blocked until owner approval and these prerequisites:

1. Owner-approved production snapshot and freeze time `T0`
2. Production D12 uniqueness check; stop if duplicates exist or `UNIQUE(user_id)` is absent
3. Production grant, cron, and `WEEKLY_COIN_TRANSFER_SECRET` confirmation
4. Commit and `main` deploy of the approved coin repair, including `class-dash` and `weekly-coin-transfer`
5. Production P8 read-only report after writers ship; no auto-correct
6. Owner UI click-through after deploy

The unrelated current-source unit failures are not coin release blockers.

---

## Required deployment sequence and rollback checks

Only after owner approval, follow plan §6.2:

1. Snapshot `user_room_data`, `student_records`, and `coin_transactions`, including reverted rows. Record `T0`.
2. Re-run the production D12 uniqueness check. Stop if duplicates exist.
3. Deploy P1 containment.
4. Deploy P2 additive schema. Confirm balances unchanged.
5. Deploy P3–P6 writers in order.
6. Deploy P7 readers.
7. Run the P8 read-only report. Do not auto-correct.
8. Deploy P9 verifier / cleanup hygiene.

Frontend reaches the live site only through `main` / Cloud Run. Edge Functions deploy in the same approved pass.

Rollback checks:

- Do not roll back with `rebuild_user_balances`.
- Google Sheets is not a balance rollback source.
- Snapshot restore is the only whole-school balance rollback, and only with owner approval.
- P3–P6 committed awards, penalties, reversals, toilet events, weekly credits, and holiday corrections are not undone automatically.
- After go-live, live `coins` should equal the `T0` snapshot plus post-`T0` spendable applied amounts. A mismatch is an incident, not a rebuild trigger.

---

## Final validation result

**PARTIAL**

Local coin rules, Progress Log consistency, weekly settlement, holiday correction, rebuild retirement, and cleanup hygiene passed. Production deployment is not ready. UI click-through remains unverified.

---

## Pre-deployment readiness review

**Date:** 2026-12-25 19:07 HKT  
**Mode:** Local only. No production queries. No deploy, commit, or push. No application code changes. No new migrations.

### The 14 unrelated unit test failures

These 14 failures predate the coin repair. They were reproduced on pre-coin `HEAD` `e885d7e` from 2026-12-24 23:42 HKT, before the uncommitted P1–P9 work.

| Failure | Count | HEAD result | Coin-related regression |
|---|---|---|---|
| `SourceInspector.test.tsx` `useAuth` without `AuthProvider` | 4 | Same failure on `HEAD` | None. Test and component unchanged vs `HEAD`. |
| `AppContext.test.tsx` `useAuth` without `AuthProvider` | 4 | Same failure on `HEAD` | None. Test and `AppContext` unchanged vs `HEAD`. |
| `textProcessor.test.ts` assertion mismatches | 3 | Same failure on `HEAD` | None. Test and helper unchanged vs `HEAD`. |
| `audioPlayback.test.ts` assertion mismatches | 2 | Same failure on `HEAD` | None. Test and helper unchanged vs `HEAD`. |
| `sessionPersistenceAndErrorLog.test.tsx` IndexedDB restore | 1 | Same failure on `HEAD` | None. Test and essay-marking sources unchanged vs `HEAD`. |

`Navigation.test.tsx` also fails to import `src/components/Navigation/Navigation`. That missing path is already on `HEAD`; the live component is `src/_archive/components/Navigation/Navigation.tsx`. The suite failure is separate from the 14 tests and also predates the coin repair.

No coin-related regression was found in these failures. Coin unit tests remain 40 passed, 0 failed.

### Migration readiness

Local `schema_migrations` lists P1–P6 because those files were applied with `npx supabase migration up` against `127.0.0.1:55322`. That path records each version.

P9 functionality is active because `20261225183000_p9_retire_rebuild_cleanup.sql` was applied with `docker exec ... psql`. That updated the live rebuild, cleanup, and delete-trigger bodies, but it did not insert `20261225183000` into `schema_migrations`.

`npx supabase migration list --local` confirms P1–P6 are recorded and P9 is present as a file with an empty local applied column.

All P1–P9 SQL files are present and timestamp-ordered:

1. `20261224181632_p1_coin_containment.sql`
2. `20261225085746_p2_coin_additive_schema.sql`
3. `20261225090724_p3_coin_kernel_award_reversal.sql`
4. `20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql`
5. `20261225091354_p3_virtual_reversal_applied_amount.sql`
6. `20261225093258_p4_toilet_allowance_cooldown.sql`
7. `20261225094208_p5_weekly_settlement.sql`
8. `20261225094300_p5_weekly_helper_grants.sql`
9. `20261225094751_p6_holiday_correction.sql`
10. `20261225183000_p9_retire_rebuild_cleanup.sql`

P7 and P8 have no schema migration. They are reader and report changes only.

Live local P9 bodies still match the file: rebuild raises the retired-write error, cleanup is delete-only, and the delete trigger returns `OLD`.

The local P9 history gap is not a production migration-order defect. Production must apply the P9 file through the normal migration path after P6.

Confirmed migration deployment blocker: the P1–P9 migration files are untracked and are not on `main`. They cannot ship until the owner authorizes commit and deploy.

---

## Remaining release blockers

1. Owner deploy approval
2. Production snapshot and freeze time `T0`
3. Production D12 uniqueness check; stop if duplicates exist or `UNIQUE(user_id)` is absent
4. Production grant, cron, and `WEEKLY_COIN_TRANSFER_SECRET` confirmation
5. Commit and `main` deploy of the approved coin repair, including the untracked P1–P9 migrations, `class-dash`, and `weekly-coin-transfer`
6. Production P8 read-only report after writers ship; no auto-correct
7. Owner UI click-through after deploy

The 14 unrelated unit failures and the local P9 `schema_migrations` gap are not coin release blockers.

---

## Production deployment preparation

**Date:** 2026-12-25 19:16 HKT  
**Mode:** Preparation only. No production access. No deploy, commit, or push. No application code or migration changes.

This section is the owner runbook. It does not authorize deploy.

### 1. Release file inventory

Include only these coin-repair files.

**Database migrations, in this order**

1. `supabase/migrations/20261224181632_p1_coin_containment.sql`
2. `supabase/migrations/20261225085746_p2_coin_additive_schema.sql`
3. `supabase/migrations/20261225090724_p3_coin_kernel_award_reversal.sql`
4. `supabase/migrations/20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql`
5. `supabase/migrations/20261225091354_p3_virtual_reversal_applied_amount.sql`
6. `supabase/migrations/20261225093258_p4_toilet_allowance_cooldown.sql`
7. `supabase/migrations/20261225094208_p5_weekly_settlement.sql`
8. `supabase/migrations/20261225094300_p5_weekly_helper_grants.sql`
9. `supabase/migrations/20261225094751_p6_holiday_correction.sql`
10. `supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql`

P7 and P8 have no schema migration.

**Application and Edge Function files**

- `src/pages/ClassDashboardPage.tsx`
- `src/pages/AdminProgressPage.tsx`
- `src/components/admin/ProgressLog.tsx`
- `src/components/admin/tabs/StudentHistory.tsx`
- `src/services/coinService.ts`
- `src/services/holidayService.ts`
- `src/lib/progressLogSpendable.ts`
- `src/utils/academicYear.ts`
- `src/lib/coinDiscrepancyReport.ts`
- `scripts/coin-discrepancy-report.mjs`
- `supabase/functions/weekly-coin-transfer/index.ts`
- `supabase/functions/weekly-coin-transfer/auth.ts`

`src/utils/academicYear.ts` must ship with Progress Log. `ProgressLog.tsx` imports it. `src/lib/progressLogSheet/` also imports it, but that sheet code stays ON HOLD and is not part of this release.

**Tests to keep with the release**

- `src/test/coins/p1Containment.test.ts`
- `src/test/coins/p2AdditiveSchema.test.ts`
- `src/test/coins/p3Kernel.test.ts`
- `src/test/coins/p4Toilet.test.ts`
- `src/test/coins/p5Weekly.test.ts`
- `src/test/coins/p6Holiday.test.ts`
- `src/test/coins/p7ProgressLog.test.ts`
- `src/test/coins/p8Discrepancy.test.ts`
- `src/test/coins/p9Verifier.test.ts`
- `src/test/utils/academicYear.test.ts`

**Compatible unchanged caller**

- `supabase/functions/class-dash/index.ts` has no coin-repair diff. Current award and toilet calls omit `p_operation_id`. The new wrappers keep `p_operation_id UUID DEFAULT NULL`, so the existing guest path remains compatible. Guest Dashboard stays ON HOLD.

**Do not include**

- `supabase/config.toml` local port remap
- local startup edits to `20261129180100`–`20261129180400`
- `supabase/migrations/20261209110000_schedule_progress_log_sheet_sync.sql`
- `supabase/functions/progress-log-sheet-sync/`
- `src/lib/progressLogSheet/` and `src/test/lib/progressLogSheet/`
- voxel, cursive, Docker, Cloud Build, and other unrelated dirty files
- snapshot CSV files

Do not run `npm run db:push` or `npx supabase db push --include-all` on the current dirty tree. That path can apply the ON HOLD Google Sheets migration.

### 2. Production snapshot and read-only pre-deployment checks

Do not execute these until the owner explicitly approves a production snapshot. Do not run Sync, cleanup, archive, rebuild, or Google Sheet sync.

1. Record freeze time `T0` in UTC and Hong Kong time.
2. Read-only D12 uniqueness check:

```sql
SELECT user_id, COUNT(*) AS row_count
FROM public.user_room_data
GROUP BY user_id
HAVING COUNT(*) > 1;

SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.user_room_data'::regclass
  AND contype IN ('u', 'p');
```

Stop if any pupil has more than one `user_room_data` row, or if `UNIQUE(user_id)` is absent. Do not merge rows.

3. Export, including reverted rows:

```sql
COPY (
  SELECT user_id, room_id, coins, virtual_coins, toilet_coins,
         inventory, house_level, updated_at
  FROM public.user_room_data
  ORDER BY user_id
) TO STDOUT WITH CSV HEADER;

COPY (
  SELECT *
  FROM public.student_records
  ORDER BY created_at, id
) TO STDOUT WITH CSV HEADER;

COPY (
  SELECT *
  FROM public.coin_transactions
  ORDER BY created_at, id
) TO STDOUT WITH CSV HEADER;
```

4. Also export `system_config` keys `holiday_mode`, `manual_holiday_dates`, and `holiday_start_date` if present.
5. Record read-only grant, cron, and secret checks:

```sql
SELECT p.proname,
       pg_get_function_identity_arguments(p.oid) AS args,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'rebuild_user_balances',
    'cleanup_old_reverted_records',
    'transfer_toilet_coins_weekly',
    'increment_room_coins',
    'deduct_toilet_coins',
    'revert_student_record'
  )
ORDER BY 1, 2;

SELECT jobname, schedule, command
FROM cron.job
WHERE jobname = 'weekly-toilet-coin-transfer';
```

Confirm `WEEKLY_COIN_TRANSFER_SECRET` is set on the production `weekly-coin-transfer` function, and that the cron caller sends that secret or the service-role bearer. Confirm production cron remains `0 16 * * 6`.

6. Store the CSV files, `T0`, row counts, and coin totals in an owner-controlled location outside the web app. Do not commit them. Do not rewrite balances from those totals.
7. Keep the snapshot until the owner accepts the later writer deploy.

If uniqueness, grants, cron, or the weekly secret check fails, stop. Do not deploy writers.

### 3. Migration and deployment order

Only after owner approval, and only after the snapshot and uniqueness check pass:

1. Apply the ten coin migrations above, in timestamp order, through the normal Supabase migration path. Do not include the ON HOLD sheets migration.
2. After P2, confirm production `coins`, `virtual_coins`, and `toilet_coins` still match the `T0` snapshot except for ordinary live operations after freeze.
3. Confirm P1–P9 versions are recorded in production `schema_migrations`. Do not apply P9 by raw `psql` on production.
4. Deploy `weekly-coin-transfer` with `auth.ts`. An unauthenticated call must return 401.
5. Land the approved frontend and reader files on `main`. Cloud Build deploys the live site from `main`. A feature-branch push is not production completion.
6. Run the production P8 read-only report. Do not auto-correct.
7. Complete the post-deployment checklist below.

Database containment must land before relying on the hidden Sync buttons. Frontend P1 and P7 changes can ship together after the migrations.

`scripts/coin-discrepancy-report.mjs` is local-only and refuses production URLs. Production P8 must use an owner-approved read-only method that reads the snapshot tables and does not write balances.

### 4. Rollback instructions

Do not roll back with `rebuild_user_balances`. Google Sheets is not a balance rollback source. Snapshot restore is the only whole-school balance rollback, and only with owner approval.

| Phase | Rollback |
|---|---|
| P1 | Restore previous grants, Sync buttons, cleanup call, and weekly function auth only if the owner accepts the risk. |
| P2 | Additive columns may remain unused. |
| P3–P6 | Restore previous function bodies from the last pre-repair migrations. Already committed awards, clamped penalties, reversals, toilet events, weekly credits, and holiday corrections are not undone automatically. Reverse those with explicit reversing operations, or restore from the `T0` snapshot with owner approval. |
| P7 | Revert the Progress Log reader change. This does not rewrite balances. |
| P8 / P9 | Report and verifier are read-only or non-mutating. Rebuild must not be restored as a silent rewrite tool. |

Last pre-repair function sources on current `main`:

- `increment_room_coins`: `supabase/migrations/20261203060000_sync_increment_room_coins_classes_array.sql`
- `deduct_toilet_coins`: `supabase/migrations/20260330111000_update_toilet_deduction_log.sql`
- `transfer_toilet_coins_weekly`: `supabase/migrations/20260404010000_update_holiday_transfer_logic.sql`
- `revert_student_record`: `supabase/migrations/20260309040000_enhance_revert_logic_v2.sql`
- `revert_homework_record`: `supabase/migrations/20260421152000_update_revert_homework_rpc_selective.sql`
- `handle_student_record_deletion`: `supabase/migrations/20260210100000_record_deletion_reversal.sql`
- `cleanup_old_reverted_records`: `supabase/migrations/20260308000000_add_revert_support_to_records.sql`
- `rebuild_user_balances`: `supabase/migrations/20260330120000_maintenance_fix_sync_dependencies.sql`

Restoring the old rebuild or delete-trigger bodies would reintroduce balance writes. Do that only with explicit owner approval, and still do not run rebuild as a repair.

After go-live, live `coins` should equal the `T0` snapshot plus post-`T0` spendable applied amounts. A mismatch is an incident, not a rebuild trigger.

Frontend rollback is a `main` revert of the coin reader and containment files, followed by the normal Cloud Build deploy.

### 5. Post-deployment checklist

Owner click-through and read-only checks after deploy. Use ordinary live operations only. Do not run school-wide settlement, rebuild, cleanup, or historical correction as a test.

**Containment**

- Class Dashboard has no **Sync Coin Balances**. **Sync Users** remains.
- Admin Progress has no **Sync All Balances**. Manual adjustments remain.
- Progress Log mount does not delete records.
- Unauthenticated `weekly-coin-transfer` returns 401.
- Authenticated clients cannot execute rebuild, cleanup, or weekly transfer.

**Core coin operations**

- Teacher award increases spendable coins and writes matching Progress Log and journal rows.
- Teacher penalty clamps to the available non-negative balance and records requested and applied amounts.
- Award reversal subtracts the original applied amount and may make coins negative.
- Lesson-time toilet visit reduces allowance only. Progress Log spendable amount is `0`.
- Toilet visit is rejected when remaining allowance is below 20, and during the 180-second cooldown.
- Free-time / recess logging stays a zero-amount record and does not reduce allowance.
- Holiday Mode toggle still writes future settlement only. Admin holiday start-date save uses the correction RPC.

**Progress Log**

- Current Balance shows live `user_room_data.coins`.
- Brought Forward and cumulative figures are labelled as period change.
- Virtual rows stay visible and stay out of spendable totals.
- Current and historical toilet allowance events contribute `0` to spendable totals.
- Revert still works. Hard delete does not change coins.

**Existing Learning Hub paths**

- Admin award, QR scanner award, homework overwrite, handbook, and morning duty still complete.
- Guest Dashboard remains present. No extra guest work.
- Shop, house, Google Sheets, archive redesign, and assignment-reward investigation stay ON HOLD.

**Regression tests after deploy**

- `npx vitest run src/test/coins src/test/utils/academicYear.test.ts`
- Production P8 read-only report; no auto-correct
- Confirm production `schema_migrations` contains the ten coin versions, including `20261225183000`
- Confirm rebuild raises the retired-write error and does not change balances

---

## Remaining release blockers

1. Owner deploy approval
2. Production snapshot and freeze time `T0` not taken
3. Production D12 uniqueness check not run
4. Production grant, cron, and `WEEKLY_COIN_TRANSFER_SECRET` confirmation not run
5. Coin repair files and migrations are uncommitted and not on `main`
6. Production P8 read-only execution method is not yet approved; the current report script is local-only
7. Owner UI click-through after deploy

Do not treat `db push --include-all` on the dirty working tree as a safe release path.

---

## Production preflight

**Date:** 2026-12-25 19:25 HKT  
**Mode:** Read-only production verification and owner-approved snapshot. No mutations, migrations, Sync, commit, push, or deploy.  
**Target:** linked production project `lpyhtbvycxqjjqpwjxyh`  
**Method:** `npx supabase db query --remote --read-only` and `npx supabase secrets list`. Secret values and student rows were not recorded here.

### Safety checks

| Check | Result |
|---|---|
| `user_room_data_user_id_key` = `UNIQUE (user_id)` | Passed |
| Duplicate pupil coin-row groups | 0 |
| Production coin repair migrations already applied | No. P1–P9 are absent. |
| Coin balance guard trigger `trg_user_room_data_protect_coins` | Present and enabled |
| Delete trigger `on_student_record_deleted` | Present and enabled |
| Weekly cron `weekly-toilet-coin-transfer` | Active, `0 16 * * 6` |
| Cron command | Direct `transfer_toilet_coins_weekly()`; no HTTP or secret text |
| `WEEKLY_COIN_TRANSFER_SECRET` Edge secret name | Absent |
| Snapshot export row counts match live counts | Passed |
| Post-snapshot live counts and coin totals unchanged | Passed |

### Current production grants

These are the pre-repair grants. They are recorded, not changed.

| Function | anon execute | authenticated execute |
|---|---|---|
| `rebuild_user_balances(uuid)` | yes | yes |
| `cleanup_old_reverted_records()` | yes | yes |
| `transfer_toilet_coins_weekly()` | yes | yes |
| `increment_room_coins(...)` current overloads | yes | yes |
| `deduct_toilet_coins(uuid, integer)` | yes | yes |
| `revert_student_record(uuid)` | yes | yes |
| `revert_homework_record(uuid, text)` | yes | yes |

P1 is still required before writer deploy. Open rebuild, cleanup, and weekly execute are the current production state, not a snapshot failure.

### Snapshot

**Status:** Complete  
**T0 UTC:** 2026-12-25 11:23:49.002138  
**T0 HK:** 2026-12-25 19:23:49.002138  

| Export | Rows |
|---|---|
| `user_room_data` | 118 |
| `student_records` | 5551 |
| `student_records` reverted | 0 |
| `coin_transactions` | 5748 |
| holiday settings | 2 (`holiday_mode`, `manual_holiday_dates`) |

`holiday_start_date` is absent, as expected before P2. Aggregate spendable sum, virtual sum, and toilet sum were recorded in the owner snapshot manifest only.

Snapshot files are stored outside the web app and were not committed. Student rows are not copied into this progress file.

### Migration-history note

Production `schema_migrations` does not match the local repo one-for-one. Remote versions `20261204002323`, `20261204152044`, and `20261216001852` are absent from the local files. Several local versions after `20261201143000` are absent remotely, including the coin-repair files. A later deploy must not use `db push --include-all` until the owner reconciles that history.

### Preflight result

**PASS** for the authorized read-only checks and snapshot.  
Production deploy remains **BLOCKED**.

---

## Production migration-history mismatch

**Date:** 2026-12-25 19:55 HKT  
**Mode:** Read-only comparison of production `supabase_migrations.schema_migrations` and local `supabase/migrations/*.sql`. No history repair, migration apply, production data change, commit, push, or deploy.  
**Target:** linked production project `lpyhtbvycxqjjqpwjxyh`

### Counts

| Set | Count |
|---|---|
| Local timestamped migration files | 375 |
| Production history versions | 355 |
| Shared versions | 352 |
| Local-only versions | 23 |
| Production-only versions | 3 |

History matches from the first recorded version through `20261028030000`, then again from `20261103000100` through `20261201143000`. Shared version `20251010163213` has a null production `name`; the local file is `create_user_profiles_table`. That is a metadata gap, not a version mismatch.

### Local-only versions

| Version | Local file | Production schema evidence |
|---|---|---|
| `20261029120000` | `english_homework_checks` | Table `english_homework_checks` exists |
| `20261029120001` | `luanti_join_secret_unique_active` | Unique index `idx_luanti_join_secrets_one_active` exists |
| `20261102120000` | `homework_late_and_handbook` | Column `is_late` and 10-argument `set_english_homework_check` exist |
| `20261102120001` | `srs_assignments_ongoing_no_due` | 34 `set_assignments` rows, 0 remaining due dates |
| `20261203050000` | `restore_ranking_functions_for_classes` | Ranking RPCs exist and use `classes[]` |
| `20261203060000` | `sync_increment_room_coins_classes_array` | Live `increment_room_coins` uses `classes[]` |
| `20261203080000` | `protect_coin_balances` | Guard trigger `trg_user_room_data_protect_coins` is present |
| `20261204003000` | `create_spaced_repetition_topics` | Same change recorded remotely as `20261204002323` |
| `20261204150000` | `personalos_readonly_query_rpcs` | Same change recorded remotely as `20261204152044` |
| `20261209110000` | `schedule_progress_log_sheet_sync` | Untracked ON HOLD file |
| `20261210000000` | `voxel_sessions` | Table `voxel_sessions` is absent |
| `20261224150249` | `add_reading_practice_mode` | `reading_practices.practice_mode` exists |
| `20261224150725` | `reading_assignments_practice_mode` | Live `get_student_assignments_unified` already contains `practice_mode` |
| `20261224181632` … `20261225183000` | 10 coin-repair files | P1–P9 absent. P2 journal columns are absent |

### Production-only versions

| Version | Production name | Local counterpart |
|---|---|---|
| `20261204002323` | `create_spaced_repetition_topics` | `20261204003000_create_spaced_repetition_topics.sql` |
| `20261204152044` | `personalos_readonly_query_rpcs` | `20261204150000_personalos_readonly_query_rpcs.sql` |
| `20261216001852` | `fix_homework_revert_coins_awarded` | No file on `main`. Unmerged PR #78 used `20261216090000_fix_homework_revert_coins_awarded.sql` |

### Why the versions differ

1. Production applied several live schema changes without recording the later local version IDs. The Oct/Nov homework, Luanti, and SRS objects, the 3 Dec ranking / coin-RPC / guard changes, and the 24 Dec reading-practice changes are present on production. Those local files were committed after the live change, or applied outside `schema_migrations`.
2. Commit `75d954d` renamed the Luanti and SRS files from `20261029120000` / `20261102120000` to `...120001` after filename collisions. Production never recorded either the old or new IDs.
3. Topics and PersonalOS were applied remotely under CLI timestamps `20261204002323` and `20261204152044`. The repo later kept hand-named files `20261204003000` and `20261204150000`. Production statement text matches the local SQL, except the topics file comment.
4. Homework revert repair was applied to production on 2026-12-16 as `20261216001852`. PR #78 remains open, so `main` and the coin P3 files do not contain that SQL.
5. Voxel sessions, the ON HOLD Sheets schedule, and the 10 coin files have not been applied.

### Can the 10 coin migrations be applied in order?

**No. Not yet.**

P1 target functions exist with the signatures P1 revokes. P2 columns are still absent. After the blockers below are cleared, the 10 files themselves are timestamp-ordered and can be applied P1 then P9.

They cannot be applied safely now because:

1. `npm run db:push` uses `db push --include-all`. That path would also try the other 13 local-only files, including ON HOLD Sheets, missing `voxel_sessions`, and already-live Oct–Dec SQL. Re-running the topics file would rewrite current `spaced_repetition_sets.sort_order`.
2. Production `db push` also stops while remote versions `20261204002323`, `20261204152044`, and `20261216001852` have no local files.
3. Current P3 rewrites `revert_homework_record` and `upsert_morning_duty_log` from pre-PR-78 bodies. Live production `revert_homework_record` writes remaining homework awards back to `morning_duty_logs.coins_awarded`. Live `upsert_morning_duty_log` treats a stale `coins_awarded` claim as 0 when no homework Progress Log row exists today. P3 does neither. Applying current P3 would drop the live Class Dashboard overwrite coin repair. P3 also soft-reverts Progress Log rows, so a later repair must ignore `is_reverted` rows when deciding whether a duty-log claim is stale.

### Minimum reconciliation steps

Do not execute these until the owner approves.

1. Keep production history rows `20261204002323`, `20261204152044`, and `20261216001852`. Do not delete them.
2. Restore the production homework-revert SQL into the repo, then fold its `coins_awarded` sync into P3, adapted for soft-reverted rows.
3. Choose one ID strategy for the two timestamp-shifted applied files: keep the production IDs in the repo, or repair production history to the local IDs after confirming the SQL is already live.
4. Mark already-live unrecorded local versions as applied without re-running them: `20261029120000`, `20261029120001`, `20261102120000`, `20261102120001`, `20261203050000`, `20261203060000`, `20261203080000`, `20261224150249`, `20261224150725`.
5. Leave `20261209110000` and `20261210000000` unapplied and out of the coin release.
6. Apply only the 10 coin versions, in order, through the normal migration recorder. Do not use `db push --include-all`.

---

## P3 homework coins_awarded compatibility

**Date:** 2026-12-25 19:56 HKT  
**Mode:** Local only. Production was not contacted for writes. No migration-history repair, commit, push, or deploy.

### Cause

Production `revert_homework_record` and `upsert_morning_duty_log` already keep `morning_duty_logs.coins_awarded` aligned with today's homework awards. The previous P3 bodies soft-reverted Progress Log rows and left `coins_awarded` unchanged. A later Class Dashboard overwrite then computed `delta = target - coins_awarded = 0` and skipped the re-award.

### Local change

- `20261225090724_p3_coin_kernel_award_reversal.sql`: after kernel reversals, `revert_homework_record` sets `coins_awarded` to the sum of today's remaining active homework awards.
- `20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql`: `upsert_morning_duty_log` treats a positive `coins_awarded` claim as 0 when no active homework Progress Log row exists for that day.
- Both remaining-award checks ignore `is_reverted = true` rows, because P3 keeps those rows.

P3 still soft-reverts through `apply_coin_operation`. Production hard-delete behaviour was not restored.

The updated function bodies were applied only to the local stack so runtime tests could run. Production functions were not changed.

### Tests

| Check | Result |
|---|---|
| New P3 source assertion failed before the SQL change | Confirmed |
| `src/test/coins/p3Kernel.test.ts` | 4 passed |
| All `src/test/coins` files | 41 passed |
| Homework / handbook unit tests | 57 passed |
| Local runtime, synthetic users only | 9 passed |
| Submitted award writes 20 coins and `coins_awarded = 20` | Passed |
| Full homework revert restores coins, sets `coins_awarded = 0`, keeps the soft-reverted row | Passed |
| Overwrite after revert re-awards 20 | Passed |
| Missing homework awards 10 | Passed |
| Handbook award reaches 20 | Passed |
| Handbook revert leaves remaining missing-homework `coins_awarded = 10` | Passed |
| Stale `coins_awarded` heals when only soft-reverted homework rows remain | Passed |
| Morning duty submitted ↔ missing still applies the 10-coin delta | Passed |
| Local baseline rooms / coin sum unchanged after cleanup | Passed (`439` rooms, coins `30642`) |

---

## Production migration-history reconciliation procedure

**Date:** 2026-12-25 20:04 HKT  
**Mode:** Preparation only. Production history, schema, and data were not modified. No migrations applied. No commit, push, or deploy.  
**CLI:** Supabase CLI `3.8.0`. Repair updates `schema_migrations` only. `db push --dry-run` prints pending files and does not apply them. Default `db push` refuses remote-only versions and local files older than the latest remote version. `--include-all` would apply those older files.

P3 homework `coins_awarded` compatibility is accepted locally. That apply blocker is cleared. History is still unrepaired.

A read-only production check confirmed the three production-only versions are still present, and the local-only / coin versions listed below are still absent.

### Keep unchanged

Do not delete, rename, or repair these production history rows:

| Version | Name |
|---|---|
| `20261204002323` | `create_spaced_repetition_topics` |
| `20261204152044` | `personalos_readonly_query_rpcs` |
| `20261216001852` | `fix_homework_revert_coins_awarded` |

### Local file alignment required before any remote repair or push

These repo changes are proposed only. They were not made in this preparation pass.

1. Rename `20261204003000_create_spaced_repetition_topics.sql` to `20261204002323_create_spaced_repetition_topics.sql`.
2. Rename `20261204150000_personalos_readonly_query_rpcs.sql` to `20261204152044_personalos_readonly_query_rpcs.sql`.
3. Add `20261216001852_fix_homework_revert_coins_awarded.sql` with the already-applied production SQL. Do not re-run it.
4. Keep `20261209110000_schedule_progress_log_sheet_sync.sql` and `20261210000000_voxel_sessions.sql` in the repo, but move them out of `supabase/migrations` for the coin-release push. Do not mark them applied.

Without steps 1–3, `db push --remote` stops because the three production-only versions have no local files. Without step 4, default `db push` stops on the older Sheets and voxel files, and `--include-all` would apply them.

### Production history entries to mark applied

Mark these already-live versions as applied. Do not run their SQL.

| Version | Why it is safe to mark applied |
|---|---|
| `20261029120000` | `english_homework_checks` already exists |
| `20261029120001` | Luanti unique active-secret index already exists |
| `20261102120000` | Homework late / handbook objects already exist |
| `20261102120001` | SRS due dates already cleared |
| `20261203050000` | Ranking RPCs already use `classes[]` |
| `20261203060000` | Live `increment_room_coins` already uses `classes[]` |
| `20261203080000` | Coin guard trigger already present |
| `20261224150249` | `reading_practices.practice_mode` already exists |
| `20261224150725` | Live assignment RPC already contains `practice_mode` |

Do not mark the 10 coin versions applied until they actually run.

### Proposed CLI procedure

Do not execute until the owner approves.

1. Make the local file alignment above.
2. Move the Sheets and voxel files out of `supabase/migrations`.
3. Read-only preview:

```bash
npx supabase migration list --remote
```

4. Mark the nine already-live versions applied, without running SQL:

```bash
npx supabase migration repair --status applied --remote 20261029120000 20261029120001 20261102120000 20261102120001 20261203050000 20261203060000 20261203080000 20261224150249 20261224150725
```

5. Confirm history, still without applying:

```bash
npx supabase migration list --remote
npx supabase db push --remote --dry-run --skip-vault
```

6. Continue only if the dry-run lists exactly these 10 files, in this order:

```text
20261224181632_p1_coin_containment.sql
20261225085746_p2_coin_additive_schema.sql
20261225090724_p3_coin_kernel_award_reversal.sql
20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql
20261225091354_p3_virtual_reversal_applied_amount.sql
20261225093258_p4_toilet_allowance_cooldown.sql
20261225094208_p5_weekly_settlement.sql
20261225094300_p5_weekly_helper_grants.sql
20261225094751_p6_holiday_correction.sql
20261225183000_p9_retire_rebuild_cleanup.sql
```

7. Stop again for owner approval before any actual `db push`.
8. After the coin release, restore the Sheets and voxel files to `supabase/migrations`. Leave them unapplied.

Do not use `npm run db:push`, `db push --include-all`, `migration repair --status reverted` on the three production-only versions, or raw `psql` apply.

### Why only the 10 coin migrations would apply

After the proposed alignment and repair:

- The three production-only versions remain recorded and gain matching local files, so they are skipped.
- The nine already-live local-only versions are recorded without re-running SQL.
- Sheets and voxel are absent from the push directory, so they cannot be applied.
- Reading-practice files are recorded, so they are skipped.
- The remaining unapplied local files newer than `20261216001852` are exactly the 10 coin migrations.

This dry-run verification has not been executed, because history repair and local file alignment are still waiting for owner approval.

---

## Local migration file alignment

**Date:** 2026-12-25 20:16 HKT  
**Mode:** Local file alignment only. Production history was not repaired. No migrations applied. No commit, push, or deploy. Production student data was not changed.

### File changes

| Action | Path |
|---|---|
| Renamed | `supabase/migrations/20261204003000_create_spaced_repetition_topics.sql` → `supabase/migrations/20261204002323_create_spaced_repetition_topics.sql` |
| Renamed | `supabase/migrations/20261204150000_personalos_readonly_query_rpcs.sql` → `supabase/migrations/20261204152044_personalos_readonly_query_rpcs.sql` |
| Added | `supabase/migrations/20261216001852_fix_homework_revert_coins_awarded.sql` |
| Path note only | `.agent/codebase_manifest.md` PersonalOS migration filename |

The two renamed files are content-identical to the previous local files. The new homework file matches the live production `statements` for `20261216001852`.

ON HOLD Sheets `20261209110000_schedule_progress_log_sheet_sync.sql` and voxel `20261210000000_voxel_sessions.sql` were left in place and unchanged. They remain outside the coin release scope. They were not moved in this alignment pass because the coin-release push is not approved yet.

### Resulting local file list after `20261203080000`

```text
20261204002323_create_spaced_repetition_topics.sql
20261204152044_personalos_readonly_query_rpcs.sql
20261209110000_schedule_progress_log_sheet_sync.sql
20261210000000_voxel_sessions.sql
20261216001852_fix_homework_revert_coins_awarded.sql
20261224150249_add_reading_practice_mode.sql
20261224150725_reading_assignments_practice_mode.sql
20261224181632_p1_coin_containment.sql
20261225085746_p2_coin_additive_schema.sql
20261225090724_p3_coin_kernel_award_reversal.sql
20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql
20261225091354_p3_virtual_reversal_applied_amount.sql
20261225093258_p4_toilet_allowance_cooldown.sql
20261225094208_p5_weekly_settlement.sql
20261225094300_p5_weekly_helper_grants.sql
20261225094751_p6_holiday_correction.sql
20261225183000_p9_retire_rebuild_cleanup.sql
```

The old local IDs `20261204003000` and `20261204150000` are gone. Production still records `20261204002323`, `20261204152044`, and `20261216001852`.

Local `schema_migrations` still lists the pre-rename IDs `20261204003000` and `20261204150000`. That local history was not repaired in this pass.

---

## Remaining release blockers

1. Push approved coin-repair commit to `main` and wait for Cloud Build frontend deploy
2. Owner-approved read-only production P8 discrepancy review method (`scripts/coin-discrepancy-report.mjs` refuses production URLs)
3. Owner UI click-through after Cloud Build deploy
4. Verify tonight's Sunday 00:00 HKT (`0 16 * * 6`) weekly settlement run persists P5 settlement inputs

The 10 approved coin migrations (`20261224181632`–`20261225183000`) are live on production (`lpyhtbvycxqjjqpwjxyh`). `weekly-coin-transfer` is deployed and returns `401` on unauthenticated POST. `20261209110000_schedule_progress_log_sheet_sync.sql` and `20261210000000_voxel_sessions.sql` were restored to `supabase/migrations/` unapplied and excluded from the coin commit.

---

## Handover verification (Antigravity)

**Date:** 2026-12-26 19:41 HKT  
**Mode:** Read-only verification only. No production history changes, migrations applied, student data changes, commits, pushes, or deploys.  
**Repository:** `c:\AI\Antigravity\Learning_Hub\Integrated-Learning-Hub` (branch `main`, HEAD `e885d7e`, up to date with `origin/main`).

### Findings beyond the 2026-12-25 20:16 HKT note

1. **Excluded migrations already moved (`2026-12-25 20:27:27 HKT`):**
   - `supabase/migrations-excluded/20261209110000_schedule_progress_log_sheet_sync.sql` (untracked ON HOLD Sheets file)
   - `supabase/migrations-excluded/20261210000000_voxel_sessions.sql` (tracked file; currently shows `deleted: supabase/migrations/20261210000000_voxel_sessions.sql` in `git status`)
2. **Staged local alignment renames in Git:**
   - `20261204003000_create_spaced_repetition_topics.sql` → `20261204002323_create_spaced_repetition_topics.sql` (staged)
   - `20261204150000_personalos_readonly_query_rpcs.sql` → `20261204152044_personalos_readonly_query_rpcs.sql` (staged)
   - `20261216001852_fix_homework_revert_coins_awarded.sql` exists as an untracked file in `supabase/migrations/`
   - `.agent/codebase_manifest.md` updated to reference `20261204152044_personalos_readonly_query_rpcs.sql`
3. **Production migration-history repair already completed (verified via read-only `npx supabase migration list --remote`):**
   - Total entries: **374**
   - Matching local and remote: **364** (includes the 3 aligned IDs `20261204002323`, `20261204152044`, `20261216001852`, and all 9 previously local-only already-live versions: `20261029120000`, `20261029120001`, `20261102120000`, `20261102120001`, `20261203050000`, `20261203060000`, `20261203080000`, `20261224150249`, `20261224150725`)
   - Mismatches (local present, remote empty): **10** — exact P1–P9 coin-repair set only:
     - `20261224181632`
     - `20261225085746`
     - `20261225090724`
     - `20261225091208`
     - `20261225091354`
     - `20261225093258`
     - `20261225094208`
     - `20261225094300`
     - `20261225094751`
     - `20261225183000`
4. **Partially executed / left-in-progress state:**
   - Cursor stopped after moving the two excluded files and repairing the 9 production history rows, **before** updating `COIN_IMPLEMENTATION_PROGRESS.md` and **before** confirming/running `db push --remote --dry-run --skip-vault`.
   - No coin migration has been applied to production. No commit, push, or deploy has occurred.

---

## Production dry-run verification

**Date:** 2026-12-26 19:49 HKT  
**Command:** `npx supabase db push --remote --dry-run --skip-vault`  
**Target:** `lpyhtbvycxqjjqpwjxyh` (Memory Palace · production)  
**Result:** **PASS** (exit code 0, `dryRun: true`, `upToDate: false`, `seeds: []`, `roles: []`)

Skipped non-migration files: `README.md`, `tmp_standardize_rpc.sql`.

Exact 10 migrations listed, in order:

```text
20261224181632_p1_coin_containment.sql
20261225085746_p2_coin_additive_schema.sql
20261225090724_p3_coin_kernel_award_reversal.sql
20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql
20261225091354_p3_virtual_reversal_applied_amount.sql
20261225093258_p4_toilet_allowance_cooldown.sql
20261225094208_p5_weekly_settlement.sql
20261225094300_p5_weekly_helper_grants.sql
20261225094751_p6_holiday_correction.sql
20261225183000_p9_retire_rebuild_cleanup.sql
```

No unexpected migrations, seeds, or roles were listed. Production history, schema, and student data were not modified.

---

## Production release execution

**Date:** 2026-12-26 20:10–20:12 HKT  
**Target:** `lpyhtbvycxqjjqpwjxyh` (Memory Palace · production)

### Verified steps completed

1. **10 approved coin migrations applied** via `npx supabase db push --remote --skip-vault --yes` (`exit code 0`):
   - `20261224181632_p1_coin_containment.sql`
   - `20261225085746_p2_coin_additive_schema.sql`
   - `20261225090724_p3_coin_kernel_award_reversal.sql`
   - `20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql`
   - `20261225091354_p3_virtual_reversal_applied_amount.sql`
   - `20261225093258_p4_toilet_allowance_cooldown.sql`
   - `20261225094208_p5_weekly_settlement.sql`
   - `20261225094300_p5_weekly_helper_grants.sql`
   - `20261225094751_p6_holiday_correction.sql`
   - `20261225183000_p9_retire_rebuild_cleanup.sql`
2. **Production migration history verified** via `npx supabase migration list --remote`: **374 total, 0 mismatches**.
3. **Production DB state & grants verified (read-only):**
   - `rooms`: 118, `coins_sum`: 125500, `virtual_sum`: 0, `toilet_sum`: 11800, `records`: 5551, `txns`: 5748
   - `holiday_start_date`: `""` (empty default)
   - `cron_schedule`: `0 16 * * 6` (Sunday 00:00 HKT preserved)
   - `rebuild_retired`: `true`
   - `apply_coin_operation`: anon=`false`, authenticated=`false`
   - `cleanup_old_reverted_records`: anon=`false`, authenticated=`false`
   - `rebuild_user_balances`: anon=`false`, authenticated=`false`
   - `transfer_toilet_coins_weekly`: anon=`false`, authenticated=`false`
   - `increment_room_coins`, `deduct_toilet_coins`, `revert_student_record`, `correct_weekly_holiday_settlement`: anon=`false`, authenticated=`true`
   - `revert_homework_record`: anon=`true`, authenticated=`true` (internal `coin_caller_can_mutate()` guard verified in P3 SQL)
4. **`weekly-coin-transfer` Edge Function deployed** via `npx supabase functions deploy weekly-coin-transfer --no-verify-jwt --yes`:
   - Unauthenticated `POST https://lpyhtbvycxqjjqpwjxyh.supabase.co/functions/v1/weekly-coin-transfer` returned **HTTP 401**.
5. **Unit regression checks:** `npx vitest run src/test/coins src/test/utils/academicYear.test.ts` → **10 test files, 46 tests passed**.
6. **Excluded migrations restored (unapplied):** `20261209110000_schedule_progress_log_sheet_sync.sql` and `20261210000000_voxel_sessions.sql` moved back from `supabase/migrations-excluded/` to `supabase/migrations/`, kept out of the coin commit.

### Overall release status

**PASS** for production database migrations, grants, Edge Function deploy, and coin unit tests. Frontend Cloud Build deploy completes after the approved commit is pushed to `main`.

---

## Next approved action

Push the approved coin-repair commit to `main` (triggering Cloud Build), then complete owner UI click-through and the read-only production P8 discrepancy check.
