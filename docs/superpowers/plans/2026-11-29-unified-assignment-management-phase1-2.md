# Unified Assignment Management — Phase 1 & 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立 `public.assignments` 總表、雙寫同步、hub-backed RPCs（含完成／coins），並重建老師端 Unified Assignment Management（派發精靈 + 全類型總覽）。

**Architecture:** Approach C。Hub 為讀取真相；舊 `*_assignments` 保留。新 Management 經 `create_assignments_unified` 先寫 hub 再 mirror 舊表；舊 Assign UI 寫舊表，trigger upsert hub。`assigned_class` 派發當下快照。Offline 完成唔發 practice coins。Phase 3+（學生 Required／Recommended UI、Quiz／Flashcards 內容）唔喺本 plan。

**Tech Stack:** Supabase Postgres migrations、SECURITY DEFINER RPCs、React + TypeScript、Vitest、現有 `supabase` client

**Spec:** `docs/spec-unified-assignment-management.md`（鏡像：`docs/superpowers/specs/2026-11-29-unified-assignment-management-design.md`）

## Global Constraints

- 所有新 UI 文案必須英文；agent 對用戶可用中文溝通。
- 唔用 browser 工具做驗證；UI 交由用戶手動確認。
- 聊天回覆唔用 markdown 表格列出資料（本 plan 檔內部可用分段／清單）。
- 新元件必須有 `data-ui`；背景暖米白 `#F7F3EB`、字深啡 `#3B2F2A`／次要 `#4A3F35`、卡片清晰邊框（如 `1px solid #D4C4B0`）。
- Sync 迴圈防護：session GUC `assignments.sync_origin` = `hub` | `legacy`。
- `exercise_type` 允許：`spelling`, `memorization`, `proofreading`, `reading`, `srs`, `learning_system`, `study_plan`, `offline_manual`, `flashcards`, `mindmap`, `quiz`。
- 前端／RPC 對外類型別名：hub 用 `srs`；舊 UI／舊 RPC 可能仍寫 `spaced_repetition` — mapping 必須雙向相容。
- Offline (`offline_manual`) 同 `study_plan`／`srs`：`mark_assignment_complete` 唔發 coins（offline 可標 completed；srs／study_plan 維持 ongoing、RPC 應拒絕 complete 或 no-op）。
- Phase 2 wizard：啟用 spelling／memorization／proofreading／reading／srs／learning_system／study_plan／offline_manual；`quiz`／`flashcards`／`mindmap` 顯示但 disabled + “Coming soon”。
- 未獲用戶確認本 plan 前，唔開始改業務程式／migration。

## 檔案地圖

**Phase 1 — Database**

- Create: `supabase/migrations/20261129180000_create_assignments_hub.sql` — 總表、indexes、RLS、GUC helpers
- Create: `supabase/migrations/20261129180100_backfill_assignments_hub.sql` — 由舊表 backfill
- Create: `supabase/migrations/20261129180200_assignments_legacy_sync_triggers.sql` — legacy → hub triggers
- Create: `supabase/migrations/20261129180300_create_assignments_unified_rpc.sql` — `create_assignments_unified`
- Create: `supabase/migrations/20261129180400_hub_backed_assignment_read_rpcs.sql` — student／admin／overview
- Create: `supabase/migrations/20261129180500_mark_assignment_complete_hub.sql` — 完成路徑支援 hub id
- Modify（若 codegen 流程需要）: `src/integrations/supabase/types.ts` — 補 `assignments` 與新 RPC 型別
- Create: `src/lib/assignments/types.ts` — 共用 TS 類型／allow-list
- Create: `src/lib/assignments/exerciseTypeMap.ts` — `srs` ↔ `spaced_repetition` 等
- Create: `src/test/assignments/exerciseTypeMap.test.ts`

**Phase 2 — Teacher UI**

- Create: `src/lib/assignments/createAssignments.ts` — 呼叫 `create_assignments_unified`
- Create: `src/lib/assignments/fetchAssignmentCatalog.ts` — 各類型內容搜尋
- Create: `src/lib/assignments/fetchAssignmentOverview.ts` — overview／list／missing
- Create: `src/components/AssignmentManagement/AssignWizard.tsx`
- Create: `src/components/AssignmentManagement/AssignmentOverviewPanel.tsx`
- Create: `src/components/AssignmentManagement/AssignmentMissingPanel.tsx`
- Create: `src/components/AssignmentManagement/AssignmentListPanel.tsx`
- Modify: `src/components/AssignmentManagement/AssignmentManagement.tsx` — 改為新 layout／組裝上述面板
- Create: `src/test/assignments/createAssignments.test.ts`（mock supabase）
- Create: `src/test/components/AssignmentManagement.wizard.test.tsx`（輕量 UI／data-ui）

**Out of this plan**

- Phase 3 `UnifiedAssignments.tsx` Required／Recommended
- Phase 4 homework quiz／flashcards content
- 隱藏舊模組 Assign 按鈕

---

## Phase 1 — Database & RPCs

### Task 1: Hub 表 + RLS + sync GUC helpers

**Files:**
- Create: `supabase/migrations/20261129180000_create_assignments_hub.sql`
- Create: `src/lib/assignments/types.ts`
- Create: `src/lib/assignments/exerciseTypeMap.ts`
- Create: `src/test/assignments/exerciseTypeMap.test.ts`

**Interfaces:**
- Produces DB: `public.assignments`（欄位見 spec）
- Produces TS:

```ts
export type ExerciseType =
  | 'spelling' | 'memorization' | 'proofreading' | 'reading'
  | 'srs' | 'learning_system' | 'study_plan' | 'offline_manual'
  | 'flashcards' | 'mindmap' | 'quiz';

export type AssignmentStatus = 'pending' | 'completed' | 'ongoing';
export type AssignmentSource = 'teacher' | 'auto_recommend' | 'offline_manual';

export function toHubExerciseType(legacyOrHub: string): ExerciseType;
export function toLegacyAssignmentType(hub: ExerciseType): string; // e.g. srs → spaced_repetition for old UI labels where needed
```

- [ ] **Step 1:** 寫 `exerciseTypeMap` 失敗測試（至少：`spaced_repetition`→`srs`、`srs`→`spaced_repetition`、未知 type throw／fallback 明確）

- [ ] **Step 2:** 跑 `npx vitest run src/test/assignments/exerciseTypeMap.test.ts` — 預期 FAIL

- [ ] **Step 3:** 實作 `types.ts` + `exerciseTypeMap.ts`；測試 PASS

- [ ] **Step 4:** 寫 migration：`CREATE TABLE public.assignments`（全部欄位、CHECKs、unique `(legacy_table, legacy_id)` WHERE both NOT NULL、四個 indexes）；`ENABLE ROW LEVEL SECURITY`；policies：學生 SELECT own；staff/admin SELECT/INSERT/UPDATE（跟現有 `is_admin`／role 模式）；學生唔直接 UPDATE status（完成只經 RPC）

- [ ] **Step 5:** 同 migration 加 helper：

```sql
CREATE OR REPLACE FUNCTION public.assignments_set_sync_origin(origin text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('assignments.sync_origin', origin, true); -- local to transaction
END;
$$;

CREATE OR REPLACE FUNCTION public.assignments_get_sync_origin()
RETURNS text LANGUAGE sql AS $$
  SELECT nullif(current_setting('assignments.sync_origin', true), '');
$$;
```

- [ ] **Step 6:** Commit（僅當用戶要求 commit；否則停喺 working tree 等確認）

---

### Task 2: Backfill 舊資料

**Files:**
- Create: `supabase/migrations/20261129180100_backfill_assignments_hub.sql`

**Interfaces:**
- Consumes: Task 1 表結構
- Produces: hub 列對應每張舊表；`assigned_class` = 當下 `users.class`；`legacy_table`／`legacy_id` 填妥

對應規則（每種一節 `INSERT ... SELECT`，`ON CONFLICT DO NOTHING` 靠 unique）：

- `practice_assignments` → type `spelling`，`exercise_id = practice_id`，status 由 `completed`
- `memorization_assignments` → `memorization`，`exercise_id = content_id`，title 由 join `saved_contents` 或 assignment 現有 title
- `proofreading_practice_assignments` → `proofreading`
- `reading_practice_assignments` → `reading`，可抄 `score` 若舊列有
- `set_assignments` → `srs`，status `ongoing`，`exercise_id = set_id`
- `learning_system_assignments` → `learning_system`，`exercise_id` NULL，`metadata = jsonb_build_object('grade_key', grade_key, 'notes', notes)`，`reward_coins` 抄入
- `study_plan_assignments` → `study_plan`，status `ongoing`，`exercise_id = plan_id`，`metadata.plan_id`

`source` 一律 `'teacher'`（backfill 唔產生 auto_recommend）。

- [ ] **Step 1:** 寫 SQL backfill；末段加註解驗證 query（可註解形式）：各 legacy count vs hub count by `legacy_table`

- [ ] **Step 2:** 本地／staging 套用後人手核對 count（記錄喺 PR／回覆）；唔喺 production 盲跑

- [ ] **Step 3:** 若缺 title／join 失敗列：用 fallback title `'Untitled assignment'`，唔中斷整批

---

### Task 3: Legacy → Hub sync triggers

**Files:**
- Create: `supabase/migrations/20261129180200_assignments_legacy_sync_triggers.sql`

**Interfaces:**
- Produces: 每張舊 assignment 表 `AFTER INSERT OR UPDATE OF completed, completed_at, due_date, ...` 呼叫共用 `sync_legacy_assignment_to_hub(...)`

行為：

1. 若 `assignments_get_sync_origin() = 'hub'` → RETURN（唔再插 hub）
2. `PERFORM assignments_set_sync_origin('legacy')`（可選，防再入）
3. Upsert hub by `(legacy_table, legacy_id)`：INSERT 或 UPDATE status／due／score／title
4. `assigned_class`：INSERT 時由 `users.class` snapshot；UPDATE 時**唔改** `assigned_class`
5. UPDATE completed on legacy → hub `status`／`completed_at` 對齊

亦建議 `AFTER DELETE`：刪對應 hub 列（或軟標記；預設 hard delete hub row with matching legacy）

- [ ] **Step 1:** 實作 `public.sync_legacy_row_to_assignments(...)` SECURITY DEFINER

- [ ] **Step 2:** 為七張舊表掛 trigger（含 `study_plan_assignments`）

- [ ] **Step 3:** 用 SQL smoke（staging）：直接 INSERT `practice_assignments` 一列 → hub 出現一列；再 `create` 路徑設 origin hub 後 INSERT legacy 唔應多一列 hub

---

### Task 4: `create_assignments_unified`

**Files:**
- Create: `supabase/migrations/20261129180300_create_assignments_unified_rpc.sql`

**Interfaces:**
- Produces RPC:

```sql
create_assignments_unified(
  p_exercise_type text,
  p_exercise_id uuid DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_due_date timestamptz DEFAULT NULL,
  p_target_user_ids uuid[] DEFAULT NULL,
  p_target_class_names text[] DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_reward_coins integer DEFAULT NULL,
  p_source text DEFAULT 'teacher'
) RETURNS jsonb
-- { "inserted": N, "assignment_ids": uuid[] }
```

規則：

1. Auth：admin 或 class_staff（跟現有 assign 權限）
2. 拒絕 `mindmap`；拒絕 `quiz`／`flashcards` 直至 Phase 4（`RAISE EXCEPTION` 清楚英文訊息）
3. 合併 `p_target_user_ids` + 各 class 內 `role='user'` 學生；去重；過濾 archived class（用現有 archive 慣例若有 SQL helper，否則 class 名 pattern 交前端過濾、RPC 仍插入非空 class）
4. 每學生一列 hub：`assigned_class = users.class`；`created_by = auth.uid()`；`status` = ongoing iff type in (`srs`,`study_plan`) else pending
5. `PERFORM assignments_set_sync_origin('hub')` 後 mirror INSERT 舊表；回寫 `legacy_table`／`legacy_id`
6. `offline_manual`：mirror 可跳過舊練習表；若 `metadata` 有 `daily_homework_date` + `class_name` + subject／detail，upsert `daily_homework.assignments` JSON（唔破壞現有科目結構；跟 `src/lib/homework/assignments.ts` 形狀對齊）
7. `learning_system`：要求 `metadata.grade_key`；mirror `learning_system_assignments`

- [ ] **Step 1:** 實作 RPC + GRANT authenticated

- [ ] **Step 2:** Staging smoke：多班別兩學生 → 兩 hub 列、正確 `assigned_class`、對應 legacy 各一列

---

### Task 5: Hub-backed read RPCs

**Files:**
- Create: `supabase/migrations/20261129180400_hub_backed_assignment_read_rpcs.sql`

**Interfaces:**
- Replace／擴充：

`get_student_assignments_unified(target_user_id uuid)`  
回傳欄位在舊有之上**加**：`source text`, `status text`, `score numeric`, `assigned_class text`, `exercise_id uuid`  
（維持舊欄 `assignment_id`, `assignment_type`, `title`, `assigned_at`, `assigned_by_username`, `due_date`, `completed`, `completed_at`, `is_overdue`, `content_data`, `assignment_level` 以免 Phase 3 前學生 UI 爆）

- `assignment_type` 對前端：可用 hub type，但 `srs` 列同時喺 `content_data` 標 `hub_type`；**過渡**：對外 `assignment_type` 繼續輸出 `spaced_repetition` 當 hub=`srs`，等 Phase 3 再統一（減少即時 break）。Plan 鎖定：**RPC 對外仍用 `spaced_repetition` 字串給學生／舊前端；admin 新 UI 用 hub `srs`。**

Reading **virtual** auto_recommend：UNION 現有 level 過濾邏輯（抄自現行 unified RPC），`source='auto_recommend'`，`completed=false`，唔寫入 hub。

`get_all_assignments_admin_view(...)`  
改讀 hub；加入 reading、learning_system、study_plan、offline_manual；可選 filter `filter_class text`、`filter_source text`。

`get_all_assignments_overview()`  
改為由 hub aggregate；每類型含 reading／learning_system／study_plan／offline_manual／srs；回傳 JSON 形狀擴充但保持舊 key（memorization／spelling／proofreading／spaced_repetition）+ 新 key，避免舊 UI 瞬斷；Phase 2 新 UI 讀新 key。

- [ ] **Step 1:** 實作三個 RPC

- [ ] **Step 2:** 確認 admin view 有 reading + learning_system 列（修而家漏報）

- [ ] **Step 3:** 學生 RPC 仍回傳舊欄位名；加 `source`（Phase 3 先用）

---

### Task 6: `mark_assignment_complete` hub 對接

**Files:**
- Create: `supabase/migrations/20261129180500_mark_assignment_complete_hub.sql`

**Interfaces:**
- 簽名維持 `mark_assignment_complete(p_assignment_id uuid, p_assignment_type text) RETURNS boolean`

邏輯：

1. 若 `p_assignment_id` 存在於 `assignments.id`：以 hub 列為準（`exercise_type` 可覆蓋／校驗 `p_assignment_type`）
2. 否則當舊 legacy id + type（現有分支）
3. Hub 路徑：`srs`／`study_plan` → RETURN false 或 RAISE『not completable』
4. `offline_manual` → 只更新 hub `status=completed`，**唔** `increment_room_coins`
5. 其他可完成類型：更新 hub + 若有 `legacy_id` 則 `SET sync_origin=hub` 後更新舊表 completed；coins 跟現行（spelling／memorization／proofreading／reading／learning_system）
6. 用 hub `reward_coins` 若 NOT NULL，否則跟 content／legacy 預設

- [ ] **Step 1:** 以現行 `20261103020000` 版為底重寫完整函數（避免漏 LS）

- [ ] **Step 2:** Staging：完成 spelling 一次 → hub+legacy completed、coins +1 次；offline complete → 無新 coin record

---

### Task 7: Phase 1 驗收清單（唔寫 UI）

- [ ] Backfill counts 對齊
- [ ] Legacy insert → 單一 hub 列
- [ ] `create_assignments_unified` → hub + legacy 各一、無雙重 hub
- [ ] Admin overview／view 含 reading + learning_system
- [ ] 改學生 `users.class` 後舊 hub `assigned_class` 不變
- [ ] mark complete coins 行為符合 Task 6
- [ ] 更新 `.agent/codebase_manifest.md` 一短段說明 hub（若 repo 慣例要求）

---

## Phase 2 — Teacher Assignment Management UI

### Task 8: Client helpers

**Files:**
- Create: `src/lib/assignments/createAssignments.ts`
- Create: `src/lib/assignments/fetchAssignmentCatalog.ts`
- Create: `src/lib/assignments/fetchAssignmentOverview.ts`
- Create: `src/test/assignments/createAssignments.test.ts`

**Interfaces:**

```ts
export async function createAssignmentsUnified(input: {
  exerciseType: ExerciseType;
  exerciseId?: string | null;
  title?: string | null;
  dueDate?: string | null;
  targetUserIds?: string[];
  targetClassNames?: string[];
  metadata?: Record<string, unknown>;
  rewardCoins?: number | null;
  source?: AssignmentSource;
}): Promise<{ inserted: number; assignmentIds: string[] }>;

export async function searchExerciseCatalog(
  type: ExerciseType,
  query: string,
): Promise<Array<{ id: string | null; title: string; subtitle?: string; meta?: Record<string, unknown> }>>;
// learning_system: id null, meta.grade_key; offline_manual: synthetic from form not catalog
```

- [ ] **Step 1:** 單測 mock `supabase.rpc` 參數形狀

- [ ] **Step 2:** 實作 helpers；catalog 分別 query：`spelling_practices`、`saved_contents`、`proofreading_practices`、`reading_practices`、`spaced_repetition_sets`、`spaced_repetition_study_plans`；LS 回傳固定 grade keys P.1–P.6

- [ ] **Step 3:** Vitest PASS

---

### Task 9: AssignWizard UI

**Files:**
- Create: `src/components/AssignmentManagement/AssignWizard.tsx`

**Interfaces:**
- Consumes: Task 8 helpers + `fetchStudentsForAssignment` 模式（可 reuse `assignmentService.fetchStudentsForAssignment` 或同等）
- Props: `onAssigned: () => void`

UI 流程（英文）：

1. Exercise type select（disabled types 顯示 Coming soon）
2. Content search／select（offline：title + subject + detail + homework date fields）
3. Multi class + multi student（All Classes／Unassigned 篩選沿用現有 assign modals 模式）
4. Due date（srs／study_plan 可隱藏或標 optional）
5. Submit → `createAssignmentsUnified` → toast／inline success → `onAssigned`

`data-ui`：`PANEL-ASSIGN-WIZARD`、`FIELD-EXERCISE-TYPE`、`FIELD-CONTENT-SEARCH`、`FIELD-CLASS-MULTI`、`FIELD-STUDENT-MULTI`、`FIELD-DUE-DATE`、`BTN-ASSIGN-SUBMIT`

樣式：暖米白底、深啡字、清晰 border cards、responsive stack。

- [ ] **Step 1:** 實作 wizard

- [ ] **Step 2:** 輕量 test：disabled quiz／mindmap／flashcards 存在；必填未填唔 call RPC

---

### Task 10: Overview + Missing + List panels

**Files:**
- Create: `src/components/AssignmentManagement/AssignmentOverviewPanel.tsx`
- Create: `src/components/AssignmentManagement/AssignmentMissingPanel.tsx`
- Create: `src/components/AssignmentManagement/AssignmentListPanel.tsx`

**Interfaces:**
- Overview：每類型 total／completed／pending／overdue／ongoing／completion_rate／avg_score（有 score 先顯示）
- Missing：pending+overdue 名單（學生、類型、title、class snapshot、due）
- List：filter type／status／student／class；顯示 `assigned_class` 欄

`data-ui`：`PANEL-ASSIGNMENT-OVERVIEW`、`PANEL-ASSIGNMENT-MISSING`、`LIST-ASSIGNMENT-ROWS`

- [ ] **Step 1:** 接 `get_all_assignments_overview` + `get_all_assignments_admin_view`

- [ ] **Step 2:** 確認 UI 有 Reading 同 Learning System 統計卡（修漏報）

---

### Task 11: 組裝 AssignmentManagement 頁

**Files:**
- Modify: `src/components/AssignmentManagement/AssignmentManagement.tsx`

**Interfaces:**
- Page root `data-ui="PAGE-ASSIGNMENT-MANAGEMENT"`
- Layout：上 wizard、下 overview + missing + list；細屏直向堆疊
- 保留 admin gate（`isAdmin`／若 class_staff 已有權則一併開 — 跟 nav `assignmentManagement` 可見性一致；若而家只 admin，Phase 2 維持只 admin，唔擅自擴大）

- [ ] **Step 1:** 重寫組裝；移除依賴「只有四類型」嘅硬編碼假設

- [ ] **Step 2:** 人手請用戶 hard refresh 檢查樣式同派發

---

### Task 12: Phase 2 驗收

- [ ] 從新頁派 spelling／reading／learning_system 成功；舊表有對應列；hub 有列
- [ ] 多班別派發 → 每人 `assigned_class` 正確
- [ ] Overview 顯示 reading + LS；missing 名單合理
- [ ] quiz／flashcards／mindmap 無法提交
- [ ] 舊模組 Assign 仍可用且 sync 入 hub（Phase 1 trigger）
- [ ] 英文文案；`data-ui` 齊；暖米白／深啡／邊框

---

## 建議施工順序

1. Tasks 1–7（可連續；每 task 完做 staging smoke）  
2. 用戶確認 Phase 1 驗收  
3. Tasks 8–12  
4. 用戶確認 Phase 2 後先開 Phase 3 plan（學生 To-Do）

## 明確唔做（本 plan）

- 改 `UnifiedAssignments.tsx` 分區（Phase 3）
- Homework quiz 表／播放器（Phase 4）
- 隱藏舊 Assign 按鈕（Phase 5）
- 刪除舊 `*_assignments` 表
