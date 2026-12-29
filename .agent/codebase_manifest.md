# Codebase Manifest — Index
<!-- Agent: Read this index first. Use line ranges to jump to relevant sections for details. -->

## Global UI Registry (shared — do not duplicate)

Sole bilingual `data-ui` registry **and** living system manual (Part 1 human quick-start + Part 2 AI file map) for Learning Hub **and** PersonalOS:  
`C:\AI\PersonalOS\docs\SYSTEM_GUIDE.md` (repo-relative from PersonalOS: `docs/SYSTEM_GUIDE.md`).  
Waves 1–4 done (shell + Login/practice/Class Dashboard/admin modals + Essay Marking + remaining admin). Codes stay English in source; Chinese names live only in that guide. See INS-078…082 in PersonalOS ProjectMemory. Do not duplicate the name table here.

**Living Manual rules (must follow):**
1. Living manual：`docs/SYSTEM_GUIDE.md` Part 1／Part 2／Registry reflect *current state only*; overwrite matching rows in place — never append changelogs there.
2. Before work：read the Part 2 row for the domain; open those 2–3 core files first; do not scan the whole repo without need.
3. Update trigger：after any task that adds/removes a feature, changes user workflow, or changes a URL/port, update the matching Part 1／Part 2／Common Workflow rows as the final step. For `data-ui`, update the Registry only when adding a **new shared / registry-level** code — not for minor per-element tag tweaks.
4. Do **not** touch `SYSTEM_GUIDE.md` for pure CSS tweaks or internal bug fixes that leave user workflow, ports, and shared `data-ui` codes unchanged.
5. **Responsive (shared with PersonalOS):** maintain only **two layout tiers** — Compact `<768` (single column, tools drawer, detail Bottom Sheet) and Wide `≥768` (docked tools + multi-column; detail = right slide-over). Do **not** add a separate `768–1099` third page shell. Bottom nav may still use `<1100` pill / `≥1100` dock where applicable (see PersonalOS `SYSTEM_GUIDE` Layout section).

**Debug Overlay (default OFF):** `src/components/debug/DataUiOverlay.tsx` mounted from `App.tsx`. Toggle `Ctrl+Shift+U` or open any URL with `?debug=ui` (sessionStorage persists in-tab).

| Module | Summary | Lines |
|---|---|---|
| **Contexts & Auth** | `AuthContext`, `AppContext`, logic for roles, impersonation. | L33-L40 |
| **Routing & App Structure** | `App.tsx`, `UnifiedNavigation` - Navigation permissions & custom routing. | L41-L52 |
| **Teacher Admin** | `UnifiedNavigation` - New dedicated category for teaching-related tools. | L53-L57 |
| **Class Dashboard** | `ClassDashboardPage.tsx` - Main admin dashboard & dynamic announcement bar. | L58-L68 |
| **Broadcast System** | `BroadcastQuickBar.tsx` - Dynamic, sticky messaging & notification management. | L62-L72 |
| **Admin Users** | `AdminUsersPage.tsx` - User CRUD, QR codes, & homework records. | L73-L78 |
| **Admin Progress** | `AdminProgressPage.tsx` - Student analytics & tracking. | L67-L72 |
| **Homework Records** | `AdminHomeworkRecordPage.tsx` - Bulk assignment marking & coin awards. | L73-L77 |
| **Super Admin** | `SuperAdminPanel.tsx` - Granular roles & student re-assignment. | L78-L83 |
| **Unified Assignments** | `UnifiedAssignments.tsx` - Automated student To-Do lists. | L84-L88 |
| **Learning Community (Route B / Voxelize)** | `LearningCommunityPage.tsx` — embed `@voxelize/core` in-browser; ticket via `voxelize-ticket` (planned). Legacy Luanti native archived. | L89-L98 |
| **Memory Palace (legacy)** | `MemoryPalacePage.tsx` — Isometric room/city/region kept in repo for admin tooling until Stage 4 archive. | L99-L105 |
| **Phonics Ecosystem** | `PhonicsDashboard.tsx` - Unified tool for audio generation and Sound Wall management. | L96-L101 |
| **Memorization / Saved** | `SavedContent.tsx` - Difficulty-gated memorization texts. | L102-L108 |
| **Coin Service** | `coinService.ts` - Central coin reward & revert logic. | L109-L115 |
| **Quiz System** | `InteractiveScanQuizPage.tsx` - AR marker scanning group quizzes. | L116-L121 |
| **Spaced Repetition**| `SpacedRepetitionPage.tsx` - SM-2 adaptation & Notion AI elaboration. | L122-L128 |
| **Core Utilities** | `roomGeometry.ts`, `importParsers.ts` - Isometric math & data ingestion. | L129-L133 |
| **Error Logger** | `errorLogger.ts` - Development error logging system. | L134-L138 |
| **Timetable System** | `AdminTimetablePage.tsx` - Notion cycle sync & grid management. | L139-L147 |
| **Morning Duties** | `MorningDutiesBoard.tsx` - Daily checks & 2-step coin logic. | L148-L157 |
| **DB & RPCs** | Core tables and atomic Postgres RPCs. | L158-L164 |
| **Spelling Practice**| `SpellingPractice.tsx` - Level-based word practice & SRS. | L165-L177 |
| **Reading / Notion** | `ReadingPracticeCreator.tsx` - Passage bulk cropping & Notion sync. | L168-L189 |
| **Google TTS** | `google-tts/index.ts` - Drive proxy architecture for reliable audio. | L190-L201 |
| **iPad Interactive** | `IPadInteractiveZone.tsx` - Pressure-sensitive handwriting training. | L218-L229 |
| **Exam Formatter** | `ExamFormatterPage.tsx` - WYSIWYG editor with Top Toolbar, Notion sync, & AI assistants. | L231-L245 |
| **Vocab Image Picker** | `VocabImagePicker.tsx` - License-safe image scraper & bulk downloader. | L273-L281 |
| **Cognitive Anagram** | `AnagramApp.tsx` - Notion-synced experiment & logging layer. | L290-L305 |
| **Token Optimization** | AI Agent efficiency rules (Targeted Edit, Lean Artifacts). | L283-L288 |
| **Reliability** | Development standards to prevent infinite loops and stalls. | L36-L42 |
| **Dev Ports & Troubleshooting** | Port configurations and troubleshooting common launch errors. | L318-L325 |
| **Class Archiving** | `ArchiveClassModal.tsx`, `archiveClassExporter.ts` - Double-confirm class archiving, Excel backup & coin reset. | L344-L360 |
| **Essay Marking Workbench** | `EssayMarkingPage.tsx` - Production teacher essay marking frontend with 6-stage stepper, local scan intake, student matching, transcript verification, rubric review, and report export. | L370-L395 |

---

## Reliability & Loop Prevention (L33-L42)

To ensure development remains fast and avoids "infinite loops" or stalled progress, the following standards are enforced (detailed in `safe-development.md#25`):
- **Direct Edits Over Scripts**: Favor surgical code replacements over temporary data-fetching or infrastructure scripts.
- **Fail-Fast & Pivot**: If an automated tool chain is interrupted or fails twice, pivot to a manual verification or a simpler editing strategy immediately.
- **UI Data Priority**: Always follow the "Researcher First" rule (detailed in `safe-development.md#27`): `CMS Content > Props > Constants`.
- **Documentation First**: Manifest updates prioritize human-readable documentation of architecture over building automated sync tools.

---

## Detailed Sections

### Contexts & Auth (L24-L30)
- **Files**: `src/context/AuthContext.tsx`, `src/context/AppContext.tsx`
- **Auth Features**:
  - `user`: Holds current `UserProfile` (role, name, permissions, including `spelling_level`, `memorization_level`, `reading_rearranging_level`, `reading_proofreading_level`, `proofreading_level`).
  - **Impersonation**: `isImpersonating` state. When true, `impersonatedAdminId` holds the original admin's ID, and `user` holds the impersonated student profile.
  - **View Mode**: `toggleViewMode` flips an admin between 'admin' and 'student' view without logging out. Student view spoofs `ADMIN_USER_VIEW_TARGET` (`4atest@superleekam.edu.hk`); real login as that user does not get Switch to Admin. Target profile is prefetched on admin login; **re-fetched whenever User view is entered** (`refreshUserViewTarget`) so Navigation Management saves are not stale. `applyUserViewPermissions` patches the in-memory cache after a successful matrix save for 4atest. Entering user view navigates to Assignments; desktop nav shows Assignments when `isUserView || role !== 'admin'` and `isItemVisible('assignments')` (`data-ui=NAV-ASSIGNMENTS`). Student list fetches wait until the spoofed id is ready.
- **App Data**: `AppContext` globally fetches and caches lists of `savedContents`, `spellingLists`, and `proofreadingPractices`.

### Routing & App Structure (L40-L47)
- **Files**: `src/App.tsx`, `src/components/UnifiedNavigation/UnifiedNavigation.tsx`, `src/pages/admin/NavigationManagementPage.tsx`
- **Routing Mechanism**: Does NOT use standard React Router `BrowserRouter` for inner navigation. Instead, it uses a custom state machine: `appState` (`AppState` interface).
- **Navigation Logic**: 
  - Hash URL parsing is used for public access content (`#/public/...`).
  - Access control is enforced inside `handlePageChange` and `useEffect` hooks in `App.tsx`.
- **Navigation Permissions**: `NavigationSettingsContext.tsx` manages per-user permission overrides stored in `users.navigation_permissions`. `NavigationManagementPage.tsx` allows admins to toggle visibility of items for specific students; after Save it refreshes Switch-to-User cache for `4atest`. Matrix columns come from `DEFAULT_SETTINGS` and must stay in sync with gated `UnifiedNavigation` entries (`isItemVisible`). **Student Assignments** nav id is `assignments` (My Progress); **Assignment Management** is admin-only and hidden while Switch to User is on.
  - **Catalog sync (2026-11-30)**: Added toggle ids `vocabImagePicker`, `phonicsDashboard`, `audioRepository`, `habitTracker`, `navigationManagement`, `codebaseManifest`, `localMarkdownPipeline`. Removed duplicate `userProgress` (Admin “User Stats” uses `progress`). Labels match left-nav wording (e.g. Exam Paper Formatter, My Learning Community).
  - **Simplified Matrix View**: The `NavigationManagementPage` now features a **"Hide Unchecked"** toggle. When enabled, it dynamically hides columns (navigation items) that are completely inactive for the current set of filtered users. Cell-level checkboxes for unchecked items are also hidden until hover to provide a cleaner "labels-only" look for active permissions.
  - **New Category**: Added **"Teacher Administration Tool"** as a dedicated top-level section in `UnifiedNavigation` (visible to Staff/Admin), separating teaching resources from system-level admin tasks.
- **Admin Navigation Organization**: The "Admin" section in `UnifiedNavigation` is grouped into **User & System**, **Teaching & Records**, optional **Creative Studio** (Avatar Builder only), and **Tools & Utilities**. Studio/UI-builder/map/theme/database/timetable/legacy dashboard entries and broken AdminLayout links (`/design`, `/admin/errors`, `/admin/theme`) were removed in the 2026-11-29 nav cleanup. `AdminLayout` is the sidebar for `/admin/*` pages. It uses the `NavSubHeader` component for visual separation.
- **Global UI Wrappers**: `appState` conditionally renders pages inside the main `<main>` container, usually alongside `UnifiedNavigation` unless hidden.

### Teacher Administration (L53-L61)
- **Concept**: A dedicated navigation space for teachers to manage educational resources.
- **Components**: `NavSection` in `UnifiedNavigation.tsx`.
- **Tools**:
  - **Vocab Image Picker**: Scrapes license-safe images for vocab lists.
  - **Phonics Dashboard**: Unified tool (`PhonicsDashboard.tsx`) for generating phoneme sounds and managing the Sound Wall. Features a **Generator** tab (SSML/IPA synthesis) and a **Manager** tab (Auto-Link cache & Manual Link modal).
  - **Exam Paper Formatter**: WYSIWYG editor for creating structured exam papers.

### Class Dashboard (L51-L61)
- **Path**: `src/pages/ClassDashboardPage.tsx`
- **Key State**:
  - `groupedUsers`: Users grouped by class name.
  - `selectedStudentIds`: Current selection for bulk actions.
  - `showMorningDuties`: Toggled to show morning checklist (default on between 7-9 AM HK time).
- **Core Components**: `BroadcastQuickBar` (sticky top-of-content), `UserGrid`, `AdminActionToolbar`.
- **Integrated Logic**: `BroadcastQuickBar` is positioned at the top of the `max-w-7xl` container and is `sticky top-0`. It only renders when there are active messages or students selected.
- **Gotchas**: Uses `useDocumentPiP` for picture-in-picture. `UserWithCoins` extended type has non-standard fields (`daily_real_earned`, `virtual_coins`) loaded via user_room_data view/RPCs. **Default class is set to '3A'**.
- **Magic links (guest Class Dashboard)**:
  - Spec: `docs/superpowers/specs/2026-10-28-class-dashboard-magic-links-design.md`
  - Route: `/class-dash/<token>` (`ClassDashGuestPage`) — no login; Mon–Fri 07:30–15:30 HKT; locked to `target_class`
  - Table: `shared_links` (rebuilt); Edge Function: `class-dash` (`validate` / `manage` / `bootstrap` / `action`)
  - Admin UI: `ClassDashLinkPanel` on Class Dashboard (logged-in, class selected) — Generate / Copy / Regenerate / Disable
  - Writes proxied via Edge Function (no broad anon RLS); archive class auto-disables links

### Broadcast & Notifications (L62-L72)
- **Files**: `src/components/admin/notifications/BroadcastQuickBar.tsx`, `src/pages/admin/BroadcastManagementPage.tsx`
- **Concept**: Centralized messaging system for classes and individual students.
- **Dynamic Behavior**: `BroadcastQuickBar` uses `sticky` positioning to avoid blocking fixed navigation elements. It returns `null` when no messages are active and no context (selected students) is present.
- **Management**: `BroadcastManagementPage.tsx` handles template creation (`custom_broadcasts`) and publishing instances (`active_announcements`) to specific classes or students.
- **Data Flow**: Settings are stored in `system_config` under `broadcast_v2_settings`. Real-time updates are handled via Supabase channel subscriptions in `BroadcastBoard.tsx`.

### Admin Users (L49-L53)
- **Path**: `src/pages/AdminUsersPage.tsx`
- **Purpose**: Manage all student and admin accounts.
- **Key Logic**: Generates QR tokens upon user creation. Homework records log directly via modal logic. Supports bulk awarding and batch reverting. **UserEditModal.tsx** now handles centralized learning level management.
- **Gotchas**: Only Super Admins can manage other Admins. Relies heavily on Supabase `auth.users` combined with public `users` table logic implemented via Edge Functions. **Default class filter is '3A'**.

### Admin Progress (L55-L59)
- **Path**: `src/pages/AdminProgressPage.tsx`
- **Concept**: The ultimate analytics view for teachers to monitor student activities.
- **Data Fetched**: Interrogates `user_room_data` and computes tracking data (house_level, coins, virtual_coins, proofreading_avg_accuracy, etc.).
- **Features**: Filter by class, sort by specific metrics (like coins earned, total time, active periods).

### Default class
- Preferred default class for Class Dashboard, homework pages, and other class filters is `4A` (`src/constants/classDefaults.ts`).

### PersonalOS read-only bridge
- **Purpose**: Let PersonalOS **teacher** Bot query students / today's homework without write access.
- **RPCs** (service_role only): `personalos_lookup_students`, `personalos_today_homework_missing` — migration `supabase/migrations/20261204152044_personalos_readonly_query_rpcs.sql`.
- **Edge Function**: `supabase/functions/personalos-lh-query` (actions `lookup_students`｜`today_homework` only; bridge secret). PersonalOS currently calls RPCs directly via DatabaseOS (`LEARNING_HUB_QUERY_MODE=rpc`) until bridge secret can be set on the project.
- **No INSERT/UPDATE/DELETE** in these paths. Secrets live only in PersonalOS `C:\AI\Secret\personal-os.env`.

### Homework Management
- **Path**: `src/pages/admin/AdminHomeworkManagementPage.tsx` at `/admin/homework-record`
- **Sidebar**: One left-bar item, Homework Management. `/admin/english-homework` and `/admin/homework-summary` redirect into its tabs.
- **Tabs** (top bar): Missing Homework (`MissingHomeworkLedger`), English Homework Tracker (`EnglishHomeworkBoard`), Homework Record (embedded `AdminHomeworkRecordPage`), Edit Homework Item (`HomeworkItemsEditor`).
- **Edit Homework Item**: Catalog CRUD on `class_rewards.sub_options` (title `完成班務（欠功課）`) plus class daily/tomorrow settings on `daily_homework`. Shared by Class Dashboard setup and Homework Record subject pills.
- **Handed in**: 交齊功課, clicking a name on the missing list, and the English Handed in tick all write `english_homework_checks`. 交齊功課 marks every item on that day's list for that student and keeps an existing Correction or Complete tick. A Handed in tick also crosses that name on a morning-duty missing row.
- **Daily list**: `daily_homework.assignments` stores `{ name, detail }` and still accepts a plain name list. Today’s and tomorrow’s setup each show a pages, chapter, or range box under every item. Spec: `docs/superpowers/specs/2026-10-30-homework-management-nav-design.md`.

### Super Admin (L66-L70)
- **Path**: `src/pages/SuperAdminPanel.tsx`
- **Concept**: The root tool for managing cross-admin data. 
- **Roles & Permissions**: Bulk-updates `role` ('admin' or 'user'). Overrides granular app permissions for specific sub-modules (`can_access_proofreading`, `can_access_spelling`). Can also re-assign multiple students from one admin to another via `managed_by_id`.
- **Security**: Hard-locked by `useSuperAdmin()` hook.

### Unified Assignments (L72-L75)
- **Path**: `src/components/UnifiedAssignments/UnifiedAssignments.tsx`
- **Hub table (Phase 1, 2026-11-29)**: `public.assignments` is the read source of truth; legacy `*_assignments` tables remain write mirrors with sync triggers. Spec: `docs/spec-unified-assignment-management.md`. Backup schema: `backup_20261129_assignments`.
- **RPCs**: `create_assignments_unified`, hub-backed `get_student_assignments_unified` / `get_all_assignments_admin_view` / `get_all_assignments_overview`, and hub-aware `mark_assignment_complete` (offline_manual completes without coins; srs/study_plan not completable).
- **Concept**: Student To-Do reads hub rows only. Reading auto-recommend is not returned. Teacher **Assignment Management** (Phase 2) uses `AssignWizard` + overview/missing/list panels and calls `create_assignments_unified`. Design: warm `#F7F3EB` / brown text / 1px borders; `data-ui` registered in PersonalOS `SYSTEM_GUIDE.md`.
- **Mechanism**: Sorts by due date. Overdue items are flagged visually. If clicked, directly routes the `AppState` state machine into that specific module (Spelling, Proofreading, Memorization).
- **Assignment Distribution Filters**: All teacher assign interfaces (`MemorizationAssignment.tsx`, `ProofreadingAssignment.tsx`, `SavedPractices.tsx`, `PracticeAssignment.tsx`, `ReadingAssignmentModal.tsx`, `SetAssignmentModal.tsx`, `StudyPlanModal.tsx`) feature standardized class and search filters (supporting "All Classes", individual classes, and "Unassigned" users) with filtered selection controls. Legacy Assign buttons still write legacy tables and sync into the hub. Paragraph Memorization Assign Content (`MemorizationAssignment.tsx` v1.1.0) also edits existing `memorization_assignments` rows (status, due date, bulk due, unassign) so `trg_sync_memorization_assignments_hub` mirrors into `public.assignments`.

### Learning Community → Route B (Voxelize web embed)
- **Student entry**: Nav `learningHub` → `src/pages/LearningCommunityPage.tsx` (access gate unchanged: signed in + `can_access_learning_hub` | admin | class_staff).
- **Active plan**: `docs/superpowers/plans/2026-12-09-voxelize-embed.md`. Cursor rule: `.cursor/rules/voxelize-route-b.mdc`.
- **Architecture**: Browser embeds `@voxelize/core` 3.0.0 + Three.js; Rust `voxel-server/` (crate `voxelize`, pinned git rev) owns blocks/players/sync. Supabase remains SoT for accounts, roles, coins, tasks/rewards, audit.
- **Identity (planned)**: Supabase JWT → Edge Function `voxelize-ticket` → short-lived EdDSA ticket → voxelize `session_authenticator`. Never trust client `client_id`; no `permissive_session_auth` outside explicit dev mode.
- **Out of scope**: Hub shop / coin spend / item grants / plots / trading / voice / WebRTC; native Luanti/Minetest; OSM/DEM worldgen.
- **Legacy (do not modify or run)**: `archive/luanti-native/` (was `luanti/`, also holds archived `src/services/luantiAuthService.ts`); docs under `docs/superpowers/archive/luanti-native/`. `.cursorignore` excludes both archive trees.
- **Preserved legacy backend (do not delete or modify here)**: `supabase/functions/luanti-auth`, migrations `luanti_accounts` / `luanti_join_secrets` (`20261028000000_luanti_community_foundation.sql` also creates live `admin_audit_log`).
- **Deploy note**: Hub SPA via npm + `Dockerfile` / `cloudbuild.yaml` → Cloud Run; Voxelize server is a long-running VM (Compose), not Cloud Run.

### Memory Palace (legacy isometric)
- **Path**: `src/pages/MemoryPalacePage.tsx` (no longer routed from `learningHub`).
- **Concept**: Legacy isometric room/city/region. Provider may still wrap the app for admin creative tools until Stage 4 cleanup.
- **Key Hooks**: `useMemoryPalaceContext`, `useInventory`.
- **Related Pages**: `SpaceDesignCenter.tsx`, `AssetUploadCenter.tsx` for admin uploading of base furniture PNGs.

### Phonics Ecosystem (L127-L132)
- **Files**: `src/components/admin/PhonicsDashboard.tsx`, `src/components/phonics/PhonicsGameHub.tsx`
- **Concept**: A unified administrative dashboard and a student-facing gamified hub for learning English phonetics.
- **Admin Dashboard (`PhonicsDashboard.tsx`)**:
    - **Audio Generator**: Bulk synthesis of IPA-accurate sounds. Uses `PHONEME_TO_IPA` mapping for SSML.
    - **Unified Display**: Implements `displayPhoneme()` to ensure consistent `/phoneme/` notation across all views (Generator, Manager, Linking Modal).
    - **Sound Wall Manager**: Lists all `phonics_mappings`.
        - **Auto-Link**: Scans cache for missing audio based on phoneme text/SSML.
        - **Manual Link**: Modal for bulk-associating one audio file with multiple Sound Wall tiles.
    - **Storage Strategy**: Persistent storage of **Google Drive URLs** in the database. Optimizes DB performance compared to legacy Base64 embedding.
- **Audio Repository (`AudioManagementPage.tsx`)**:
    - **Central Hub**: Unified management of all Drive-stored audio for Phonics and Spelling.
    - **Repair Utility**: Logic to scan for legacy Base64 database entries and automatically reconnect them to physical Drive files by matching phoneme text.
    - **Manifest Export**: Capability to download a ZIP of all linked audio with a `manifest.json` and `index.csv`.
- **Student Hub (`PhonicsGameHub.tsx`)**:
    - **Components**: `SoundWall`, `BlendingBoard` (for dragging and combining phonetic sounds), and interactive quizzes (`PhonicsQuiz`).
- **Data & Security**:
    - **RLS Policy**: Fixed in `2026-04-02`. `phonics_mappings` now allows both `admin` and `class_staff` roles to manage records.
    - **Gamification**: Uses exact XP thresholds (`LEVEL_THRESHOLDS`) for levels and badges.

### Memorization / Saved (L90-L93)
- **Path**: `src/components/SavedContent/SavedContent.tsx`, `src/components/TextInput/TextInput.tsx`, `src/components/MemorizationView/MemorizationView.tsx`
- **Concept**: Allows Admins to create and manage text blocks for students to memorize.
- **Logic**: 
  - **Title / Topic Input**: `TextInput.tsx` allows entering an article/topic title for memorization paragraphs, persisting through memorization, dictation, and shuffled game modes.
  - **Editable Titles**: `SavedContent.tsx` supports inline editing of saved content titles with instant database sync and state update via `updateSavedContentTitle`.
  - **Progressive Word Reveal**: `MemorizationView.tsx` uses cover → hint → reveal per word (`WordRevealStage`): Cover all Words boxes every letter; first click shows first/last letters; second click fully reveals; click again re-covers. Difficulty level buttons stay hidden (legacy).
  - **Dictation Blanking**: `DictationView.tsx` blanks every content word — 3+ letters show the first letter only; 1–2 letter words show underscore blanks only (no letter hint). Word units use extra horizontal spacing so the first letter does not stick to the previous word.
  - **Multi-mode Save**: `WordSelection.tsx` keeps Classic / Game / Dictation as preview buttons; admins pick modes via checkboxes (`FORM-SAVE-MODES`) and save once with `BTN-SAVE-PRACTICE`, creating one saved content row per selected mode.
  - **Game Shuffle Ranges**: `ShuffledGameView.tsx` shuffles within sentence (`.?!`) or line ranges — never the whole paragraph. Drag is limited to the same range. Level comes from `reading_rearranging_level` (1 = sentence/line, 2 = line/paragraph).
  - **Multi-mode Practice Item**: One saved practice stores selected modes in `practice_mode` as a comma-separated list (`memorization,shuffledGame,dictation`). `SavedContent.tsx` shows one card with only the selected mode entry buttons; legacy duplicate rows with the same title/text/indices are grouped into one card.
  - **Student Assignment Modes**: `AssignedMemorizations.tsx` and `UnifiedAssignments.tsx` reuse `MemorizationModeButtons` so students can open Classic / Game / Dictation from the same assigned item (not only Classic).
  - **Switch to User levels**: `AuthContext` prefetches `4atest` memorization/spelling/proofreading/reading levels and applies them on Switch to User (no longer stuck on admin LV1). Memorization assignment badges show the student `memorization_level`. Prefetch must not select non-existent `users.reading_level`. Auth bootstrap has an 8s unblock timeout; login route skips theme/nav realtime; `pagehide` drops channels to avoid BFCache websocket console spam.
  - **Switch to User isolation**: While `isUserView`, effective `user.role` is always `user` (even before prefetch). `isItemVisible` must not admin-short-circuit in user view; Saved Content / MemorizationTopNav / Spelling·Proofreading save / SRS assign use `isAdmin` (not `user.role === 'admin'`).
  - **Public Links**: Can generate `public_id` which allow accessing the text without logging in. Uses `appState = { page: 'publicPractice' }` inside `App.tsx` to handle these.

### Coin Service (L95-L99)
- **Path**: `src/services/coinService.ts`
- **Mechanism**: The single source of truth for awarding points.
- **Virtual Coins**: Hard limit of 3 "Answering Questions" real rewards per day. Calls `increment_room_coins` RPC which handles the actual increment and auto-logs a transaction in `student_records`.
- **Toilet Coins**: `deductToiletCoins(userId)` specialized logic to deduct 20 `toilet_coins` via `deduct_toilet_coins` RPC.
- **Revert System**: Tracks `_lastBatchId`. When reverting, updates `is_reverted = true` in `student_records` and deducts points. Keeps reverted records for 30 days.
- **Progress Synchronization**: Added in `2026-03-24`. The `rebuild_user_balances` RPC now aggregates reward coins from `spelling_practice_results`, `proofreading_practice_results`, and `reading_student_responses` to ensure balances accurately reflect actual student work.
- **Automated Awarding**: Frontend hooks in `SpellingPractice.tsx`, `ReadingChallenge.tsx`, and `ProofreadingPractice.tsx` now automatically trigger coin awards (via `mark_assignment_complete` or manual `increment_room_coins`) upon completion.

### Quiz System (L101-L105)
- **Path**: `src/pages/InteractiveScanQuizPage.tsx`
- **Concept**: Uses a device camera to scan AR tags held by students.
- **Tech**: Custom injected dictionary `DICT_4X4_1000`. Analyzes marker rotation to determine the answer (A, B, C, D).
- **Gotchas**: Modifies `AR` global object. Performance sensitive in `processFrame`.

### Spaced Repetition (L171-L177)
- **Path**: `src/pages/SpacedRepetitionPage.tsx` & `src/utils/spacedRepetitionAlgorithm.ts`
- **Concept**: Uses a **Modified SuperMemo-2 (SM-2)** algorithm for long-term retention.
- **Mechanism**:
  - **Quality Rating (1-5)**: Automatically calculated from correctness and response time.
    - **5 (Easy)**: Correct + Fast (<5s).
    - **1 (Blackout)**: Incorrect.
  - **Interval Adjustment**:
    - **Incorrect**: Resets interval and repetitions to 0; re-queues card for immediate re-learning in current session.
    - **Correct**: Repetitions 1 (1 day), Repetitions 2 (3 days), Repetitions 3+ (`interval * ease_factor`).
    - **Mastery Boost**: 1.3x multiplier for "Good/Easy" cards with 3+ repetitions.
  - **Ease Factor**: Starts at 2.5. Adjusted by bonuses (+0.15 for Easy) or penalties (-0.2 for Hard, -0.3 for Incorrect). Minimum capped at 1.3.
- **Session Logic**: Uses a **Tiered Selection System** (typically 12 New : 6 Near-Due : 2 Far-Due) to balance novelty with retention.
- **Master Mode**: Practice mode that skips database recording of performance metrics.
- **Topics (Classwork-style)**: `spaced_repetition_topics` + set `topic_id`/`sort_order`; My Sets groups cards under collapsible topics with @dnd-kit reorder; collapse state in `localStorage` key `sr-topic-collapsed:{userId}`.
- **Notion AI Elaboration**: "Elaborate" button in `QuestionCard.tsx` writes a help prompt directly to the source Notion page's `Explanation` property, triggering Notion AI for the teacher.
- **Persistence**: Active session states (results and progress) are saved to `spaced_repetition_sessions` to allow cross-device resumption.

### Core Utilities (L113-L116)
- **Path**: `src/utils/roomGeometry.ts`, `src/utils/importParsers.ts`
- **Isometric Math**: `roomGeometry` handles conversion from 2D mouse coordinates to isometric grid tiles and calculates `zIndex` dynamically so avatars stand realistically behind or in front of furniture.
- **Data Ingestion**: `importParsers` processes bulk JSON formats for questions and memory data.

### Error Logger (L118-L121)
- **Path**: `src/services/errorLogger.ts`
- **Concept**: Development tool that parses exceptions and lint errors, sending them to the `dev_error_log` database table.
- **Security Check**: Strips patterns like API keys, Supabase tokens, passwords from error messages before saving.

### Timetable & Cycle System (L123-L128)
- **Path**: `src/pages/AdminTimetablePage.tsx`, `src/components/admin/TimetableBoard.tsx`
- **Concept**: Integrates school cycle data from Notion with customized class schedules.
- **Mechanism**:
  - **Notion Sync**: Edge Function `notion-api/get-cycle-day` fetches today's Cycle Day (1-6) and Cycle Number from a Notion database.
  - **Admin Table**: A comprehensive grid-based editor for Lessons 1-7 (Cycle-based) and Lessons 8-9 (Weekday-based).
  - **Dashboard Board**: Interactive board on the class dashboard that displays the current day's routine (English Reading, Recess, Lunch) and lesson subjects.
- **Database**: `class_timetables` stores subjects by `(class_name, lesson_number, day_index)`.

### Morning Duties System (L148-L157)
- **Files**: `src/components/admin/MorningDutiesBoard.tsx`, `fix_morning_duty_logic_v4.sql`
- **Concept**: A daily checklist system tracking students' morning routine (Missing Homework, Handbooks, Absent, Submitted).
- **Architecture**: 
  - Uses `morning_duty_logs` as the absolute source of truth for the daily status.
  - **Two-Step Coin Revert Mechanism**: Because `morning_duty_logs` is separate from `student_records`, the RPC `upsert_morning_duty_log` is designed to be self-healing. When a status changes, it first **reverts** the previous coin reward stored in `morning_duty_logs.coins_awarded` (pushing a negative `student_record`), and then **adds** the new coin reward.
- **Gotcha / Danger Zone**: The "Revert" button in the general Progress Log (`AdminUsersPage` / `AdminProgressPage`) ONLY deletes `student_records`. It does NOT update `morning_duty_logs`. Therefore, admins must ONLY change morning duty status via the Morning Duties Console. Reverting them via the Progress Log creates orphaned statuses and desyncs `daily_counts`.
- **Class PIN System**: `set_class_duty_pin` and `verify_class_duty_pin` use `pgcrypto` to allow students/prefects to independently mark their handbooks without admin override.

### Progress Log Sheet Sync
- **Edge Function**: `progress-log-sheet-sync` (`supabase/functions/progress-log-sheet-sync/`). Spec/plan: `docs/superpowers/specs/2026-12-09-progress-log-google-sheet-sync-design.md`.
- **Secrets**: `PROGRESS_LOG_SYNC_CRON_SECRET` (invoke via `x-cron-secret` or `Authorization: Bearer`); `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_DRIVE_FOLDER_ID`; optional `PROGRESS_LOG_DRIVE_FOLDER_ID`.
- **Drive layout**: School Shared Drive folder **Progress Log Record** (name lookup under `GOOGLE_DRIVE_FOLDER_ID` unless override id set). One file per active class: `Progress Log — {className}`; daily overwrite (version history in Google).
- **Schedule**: **17:00 Asia/Hong_Kong** = **`0 9 * * *` UTC**. **Primary:** Supabase Dashboard → Edge Functions → `progress-log-sheet-sync` → Schedules (cron + `x-cron-secret` header). **Optional:** `supabase/migrations/20261209110000_schedule_progress_log_sheet_sync.sql` registers `progress-log-sheet-sync-daily` via `pg_cron`/`pg_net` only when `app.settings.supabase_url` and `app.settings.progress_log_sync_cron_secret` are set on the database.
- **dryRun**: `?dryRun=1` on invoke — builds grids and returns preview rows; skips Google Drive/Sheets writes.

### DB & RPCs (L158-L164)
- **coin_transactions / student_records**: Unifies all point changes. 
- **`increment_room_coins(user_id, amount, reason, ...)`**: High-availability Postgres RPC that ensures atomicity when adding coins and logging. Overcomes concurrent request race conditions.
- **`rebuild_user_balances(p_user_id)`**: Completely reconstructs a user's balance by summing all manual records AND practice results (Spelling, Reading, Proofreading). Resolves desynchronization between display coins and progress.
- **`mark_assignment_complete(assignment_id, type)`**: Accepts hub or legacy ids. Updates hub + legacy completed flags and awards `reward_coins` (via `increment_room_coins`) for practice types; **no coins** for `offline_manual`; returns false for `srs` / `study_plan`.
- **`revert_student_record(record_id)`**: Backs out a previous transaction exactly. Supports bulk via `revert_student_records_batch`.
- **`award_dictation_bonus`**: Complex server-side logic assigning scale-based coins depending on dictation accuracy percentages.

#### Supabase & Postgres Gotchas (Critical)
- **PostgREST Schema Caching**: Supabase's API layer (PostgREST) caches database schemas. If you modify an RPC function's signature (e.g., adding a parameter) via the SQL Editor, the frontend will STILL hit the old cached signature and throw errors. **Always append `NOTIFY pgrst, 'reload schema';` at the end of RPC migration scripts** to force an instant cache refresh.
- **Postgres Function Overloading**: Postgres allows multiple functions with the same name but different parameters. If you run `CREATE OR REPLACE FUNCTION` with new parameters, it does NOT replace the old one; it creates a duplicate. This causes "ambiguous function call" errors on the frontend. **Always explicitly `DROP FUNCTION IF EXISTS func_name(exact, param, types)` before creating the new version.**
- **Extension Scoping (`pgcrypto`)**: Supabase installs extensions in the `extensions` schema, not `public`. If an RPC uses encryption (like `gen_salt` or `crypt`), it will throw a "function does not exist" error unless you explicitly set the search path: `SET search_path = public, extensions, pg_temp;`.

### Spelling Practice (L151-L161)
- **Path**: `src/components/SpellingPractice/SpellingPractice.tsx`
- **Concept**: A pronunciation-based spelling game with levels (Letter clicking vs Typing).
- **Features**:
  - **Centralized Difficulty**: Difficulty is enforced from the student's profile (`spelling_level`); selection buttons are hidden in `SavedPractices.tsx` and the practice session.
  - **Level Switching**: Updated to allow Level 1 students to toggle between "Letter Click" (Level 1) and "Typing" (Level 2) modes.
  - **Dynamic Word Counts**: Users choose 10, 20, 40, or All words before starting (via `SavedPractices.tsx` prep-modal).
  - **Shuffling**: Words are randomized before the limit is applied.
  - **SRS Integration**: Connects to SM-2 algorithm via `SpellingSrsContext` for daily reviews.
  - **Accent Management**: Admins can select accents/voices via `AccentSelector`; hidden from students to prevent distraction.
- **Components**: `SpellingInput` (Creation), `SpellingPreview` (Admin verify), `SavedPractices` (The Hub/Review center).
  - **Preview Functionality**: `SpellingPreview.tsx` implements robust "Play All" logic using `useRef` to avoid async state closure issues and supports immediate stopping.

### Reading Practice & Notion Sync (L160-L178)
- **Files**: `src/pages/admin/ReadingManagementPage.tsx`, `src/pages/student/ReadingLearningPage.tsx`, `src/components/reading/ReadingChallenge.tsx`, `src/components/admin/ReadingNotionImporter.tsx`, `src/components/admin/ReadingPracticeCreator.tsx`, `src/components/admin/PassageCropCreator.tsx`, `src/lib/reading/practiceMode.ts`, `src/lib/reading/practicePlay.ts`
- **Concept**: Each practice stores one locked mode on `reading_practices.practice_mode`: `unscramble`, `proofreading`, or `advanced`. Students only see teacher-assigned reading.
- **Mechanism**:
  - **Unified Creator**: `ReadingPracticeCreator.tsx` acts as the single entry point. It lists Notion database items (via `reading-api`) AND allows local PDF uploads.
  - **Mode lock**: Teacher chooses Unscramble, Proofreading, or Advanced on the PDF / Notion step. After that choice, and on edit, the mode cannot be switched. Saving writes `practice_mode` and the matching question `interaction_type`.
  - **Importer**: `ReadingNotionImporter.tsx` keeps the stored practice mode and imports only matching questions. Missing mode is backfilled first.
  - **Passage Bulk Cropper**: `PassageCropCreator.tsx` enables staging crops for multiple days from PDFs.
    - **Dynamic Scaling**: "Fit-to-Width" logic ensures the PDF is fully viewable.
    - **Notion Integration**: Fetches Day-Page mappings to automate navigation.
    - **PDF Selector**: Searchable dropdown in the header allows manual selection of any PDF fetched from Notion, overriding the default day-mapping.
    - **Staging Queue**: Allows saving all crops at once to `reading_questions`.
    - **Bulk Select & Action Bar**: Added in `ReadingManagementPage.tsx` for passage crops. Allows batch assigning categories and bulk deletion with a sticky selection bar and "Select All" functionality.
- **Interaction Logic**:
  - **Shared loader**: Student play and admin preview load only questions for the stored mode. There is no Unscramble / Advanced switcher.
    - **Unscramble**: `rearrange` or `aplus-coordinates`; draggable word tiles.
    - **Proofreading**: Identifying and correcting errors.
    - **Advanced**: `full-typing`; verbatim sentence typing only.
  - **Student list**: Reading Practice and Assignments show teacher-assigned reading only. Labels are Unscramble / Proofreading / Advanced.
  - **Completion**: Student finish calls `mark_assignment_complete` with the real assignment id. Admin preview never writes completion.
  - **Guardrail**: Student play without a valid `assignment_id` does not start.
- **Auth Protocol**: **CRITICAL**: All `supabase.functions.invoke` calls MUST pass explicit `Authorization` and `apikey` headers using the user's `session.access_token`.
- **Gotchas**: Uses `notion-api` and `reading-api` Edge Functions. `full-typing` requires exact string match (case-insensitive, normalized spaces). Edit save must not delete hidden leftover questions of other modes.

### Google TTS & Drive Caching
- **Path**: `supabase/functions/google-tts/index.ts`
- **Concept**: "Generate-once, cache forever" architecture using Google Drive as persistent storage.
- **Mechanism**:
  - **Cache Key**: 4-column uniqueness on `(text, accent, voice_name, speaking_rate)` in `tts_cache`.
  - **Drive Storage**: MP3s are stored in **Google Shared Drive** (standard Folders have 0 quota for Service Accounts).
  - **Shared Drive Setup**: The `GOOGLE_DRIVE_FOLDER_ID` must be inside a Shared Drive, and the Service Account email must be added as a **Contributor**.
  - **Proxy Strategy (Fixed Playback)**: To bypass organizational restrictions that block public Drive links (`NotSupportedError`), the Edge Function **proxies** the audio. 
    - **`proxy_download` Action**: Takes a `fileId`, downloads from Drive internally, and returns content as **Base64** (`audioContent`).
  - **SSML Pass-through**: Added in `2026-03-31`. Detects `<speak>` tags for raw IPA synthesis.
  - **Overwrite Support**: Added in `2026-03-31`.
- **Frontend Utilities (`voiceManager.ts`)**:
  - `fetchCloudAudio`: Returns Base64 for standard spelling/reading views.
  - `fetchCloudAudioRich`: Returns both `audioUrl` (Drive) and `audioContent` (Base64). 
  - **`resolveAudioUrl(url)`**: Multi-source playback resolver. If URL is Drive link, calls `proxy_download` and caches the resulting Base64 locally. Ensures reliable playback of persistent Drive files.
- **Gotchas**: Requires `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_DRIVE_FOLDER_ID`, and `GOOGLE_TTS_API_KEY` secrets. Ensures `supportsAllDrives=true` and `supportsTeamDrives=true` are set on all Drive API calls.

### iPad Interactive Zone (L218-L229)
- **Files**: `src/pages/IPadInteractiveZone.tsx`, `src/components/ipad/`
- **Concept**: Specialized handwriting and rhythm training for iPad/Apple Pencil users.
- **Features**:
  - **Pressure Sensitivity**: Uses `PointerEvent.pressure` for real-time feedback.
  - **Finger Training**: `FingerTraining.tsx` provides direct pressure control exercises with visual color-coded feedback (Blue/Green/Red).
  - **Cursive Rhythm Practice**: `CursivePlayer.tsx` and `RhythmEngine.ts` implement a gamified tracing system.
    - **Pressure Gate**: Guide mascot (Cat) pauses if the student's pressure is too light.
    - **Scoring**: Rhythm-based judgements (Perfect/Miss) and "Gentle Writer" bonuses.
  - **Admin Recorder**: `ExerciseRecorder.tsx` allows admins to demonstrate paths with "Magnetic Snapping" to template ink.
  - **Cursive MVP (local only)**: List card `MVP: letter c (66 BPM)` opens `CursiveMvpPlayer.tsx`. Uses four-line grid units, letter blueprint `letterBlueprints/c_lower.ts`, an `AudioContext` master clock with a 4-beat count-in, approach circles, a guide orb, and local Awesome/Great/Nice/Keep Going judgements. Single-pointer gate only. No Supabase write. Font underlay reserved for later.
- **Data**: Exercises stored in `cursive_exercises`; student attempts and "Gentle" stats in `cursive_attempts`.

### Exam Paper Formatter (L231-L245)
- **Path**: `src/modules/exam-formatter/`
...
- **Components**: `Canvas`, `Toolbar`, `Sidebar`, `Inspector`, `BlockRenderer`, `NotionImportModal`.

### Vocab Image Picker (L259-L270)
- **Path**: `src/components/admin/VocabImagePicker.tsx`
- **Concept**: A tool for teachers to scrape license-safe images (CC0/PD) for vocabulary lists.
- **Mechanism**: 
  - **Edge Function Proxy**: Uses `image-search` Edge Function to search Wikimedia Commons and Openverse.
  - **Strict Licensing**: Filters for only CC0 and Public Domain licenses.
  - **Download Proxy**: Proxies actual image bytes through the Edge Function to bypass CORS during ZIP generation.
  - **Bulk Download**: Uses `jszip` to package selected images with a `selections.json` manifest.
- **Workflow**: Paste vocab list -> Search -> Select -> Download ZIP.

### Token Optimization (L246-L257)
- **Problem**: High context/token usage due to large file reads and verbose artifacts.
- **Rules**:
  1. **Targeted Edit**: Use `grep_search` and `multi_replace_file_content` for surgical changes. Avoid full file reads when possible.
  2. **Lean Artifacts**: Skip `implementation_plan.md` for routine fixes. Only use for complex refactors.
  3. **Context Reset**: Start a **New Chat** if the context becomes sluggish; work is saved in migrations/files.

---

### Cognitive Anagram & Psychology Research (L290-L315)
- **Files**: `src/modules/anagram/AnagramApp.tsx`, `src/modules/anagram/services/notionLogger.ts`, `src/modules/anagram/components/`
- **Research Components & Necessity**: The module is structured as a complete psychological experiment pipeline measuring metacognitive calibration (e.g., Dunning-Kruger effect, Judgments of Learning):
  - **Demographics (`Demographics.tsx`)**: Collects participant background variables (age, gender, etc.) crucial for controlling confounding factors and analyzing population differences.
  - **Welcome & Consent (`Welcome.tsx`)**: Fulfills ethical requirements by providing informed consent, explaining the study's purpose, and giving standardized instructions.
  - **Prediction (`PredictionScreen.tsx`)**: Core metacognitive measure capturing *a priori* judgments. Measures how well participants think they (or others) will perform before attempting the cognitive task.
  - **Anagram Task (`AnagramTask.tsx`)**: The primary cognitive behavioral measure recording objective performance metrics (accuracy, reaction time, attempts).
  - **Difficulty Evaluation (`TrialDifficultyEvaluation.tsx`)**: Captures *a posteriori* metacognitive judgments. Evaluates perceived difficulty after the experience to contrast with initial predictions.
  - **Post Survey (`PostSurvey.tsx`)**: Gathers covariates, state/trait measures, or self-reported strategies that contextualize the performance and prediction data.
  - **Debrief (`Debrief.tsx`)**: Standard psychological research protocol to disclose the full intent of the study, debrief the participant, and provide researcher contact info.
- **UIReliability**: Enforces Section 1 (Task Identification) and Section 2 (Prediction Guidance) separation with explicit icon-based headers in `PredictionScreen.tsx`.
- **DataPriority**: UI prioritizes `cmsContent` to ensure researcher edits in the Admin Panel are never overridden by hardcoded defaults (Researcher First rule).
- **Logging**: Automated, structured data collection pushing experimental runs and trial-by-trial responses directly to Notion databases.

---

### Dev Server Ports & Troubleshooting (L318-L325)
- **Supabase Learning Hub (Vite)**: Runs on port `5180` (configured in `vite.config.ts`).
- **Writing Marking Tool (Next.js)**: Runs on default Next.js port `3000` (starts via `npm run dev` with Next CLI).
- **Troubleshooting Dynamic Imports**:
  - **Common Error**: `TypeError: Failed to fetch dynamically imported module: http://localhost:5180/src/components/UserAnalytics/UserAnalytics.tsx`.
  - **Root Cause**: The Vite dev server for `Supabase_Learning_Hub` is not running.
  - **Resolution**: Open a terminal in `/Users/mba/Documents/Antigravity/Supabase_Learning_Hub` and run `npm run dev` to start the server. Do not spend time debugging syntax or imports in `UserAnalytics.tsx` before confirming the dev server is active and listening on port `5180`.

---

### Class Archiving System (L344-L365)
- **Path**: `src/components/admin/ArchiveClassModal.tsx`, `src/utils/archiveClassExporter.ts`, `src/pages/AdminGroupsPage.tsx`
- **Migration**: `20260923000000_add_archive_class_feature.sql`
- **Concept**: End-of-year class lifecycle tool ensuring safe data preservation and coin reset.
- **Workflow**:
  - **Double Confirmation**: Step 1 previews student count, coin totals, and academic year filter. Step 2 requires typing the exact class name (`3A`) to execute.
  - **Dual-Sheet Excel Export**: `exportClassArchiveToExcel` generates a workbook with `學生名冊與結餘 (Summary)` and `學年獎懲與歷程明細 (Records)`. Automatically triggers download. An optional companion JSON backup is also provided.
  - **Ledger-Consistent Coin Reset**: `archive_class` RPC sets `is_archived = true` on `classes`, logs balancing offset transactions in `student_records` (ensuring `rebuild_user_balances` correctly sums to 0), and resets `user_room_data.coins` & `virtual_coins` to 0.
  - **Restoration (Un-archive)**: `unarchive_class` RPC reactivates the class from the "已封存班別" accordion without data loss.
  - **Global Archived Class Exclusion**: Archived classes (`is_archived = true`, names ending with `(2526)`, `(2025-2026)`, academic years, or containing `archive`/`已封存`) and their enrolled students are excluded globally from all user-facing views:
    - Analytics leaderboards, activity tables, and class drop-downs (`AdminAnalyticsPage`, `UserAnalytics`).
    - User management lists and available class filters (`AdminUsersPage`, `SuperAdminPanel`, `AdminPanel`, `NavigationManagementPage`, `UserEditModal`).
    - Academic level configuration (`AdminStudentLevelsPage`).
    - Homework tracking, habits, summaries, and makeup queues (`AdminHomeworkRecordPage`, `AdminHomeworkHabitPage`, `AdminHomeworkSummaryPage`, `AdminHomeworkMakeupPage`, `EnglishHomeworkPage`).
    - Live displays, broadcasts, and duty boards (`BroadcastManagementPage`, `BroadcastQuickBar`, `NotificationTemplateModal`, `MorningDutiesPage`).
    - Assignment distribution modals and management tools (`PracticeAssignment`, `ProofreadingAssignment`, `MemorizationAssignment`, `SavedPractices`, `AssignmentManagement`, `ReadingAssignmentModal`, `SetAssignmentModal`, `StudyPlanModal`).
    - Interactive scan quizzes, marker generators, progress logs, and ECA groups (`InteractiveScanQuizPage`, `AdminTimetablePage`, `MarkerGenerator`, `ProgressLog`, `GroupMemberModal`).
    - *Only exception*: The "Archived Classes" accordion in `AdminGroupsPage.tsx` retains access for Excel backup re-download and class restoration.

---

### Essay Marking Workbench (L370-L395)
- **Files**: `src/modules/essay-marking/EssayMarkingPage.tsx`, `src/modules/essay-marking/components/*`, `src/modules/essay-marking/services/*`, `src/modules/essay-marking/utils/*`
- **Navigation**: Integrated as the **first item** under **Teacher Administration Tool** in `src/components/UnifiedNavigation/UnifiedNavigation.tsx`. Active route: `/admin/essay-marking` (renders inside Learning Hub app shell).
- **Architecture & Workflow**:
  - **Stage 1 (Preparation)**:
    - **Assignment Title**: Initialized automatically from worksheet filename (without extension). Preserves manual customizations with confirmation before overwriting on file change.
    - **Word File Guard**: Prompts teacher to save as PDF ("請先另存為 PDF 再上載。") without faux document conversion.
    - **PDF Preview & Region Editor (`PdfTemplateRegionEditor.tsx`)**: Genuine multi-page canvas rendering via `pdfjs-dist` with page navigation, zoom in/out/fit. Interactive bounding box creation for 4 types (`Class`, `Student Name`, `Class Number`, `Student Writing Area`). Normalized $(0..1)$ coordinates, resize handles, coverage indicators, and localStorage persistence keyed by file fingerprint (`essay_template_regions_${fingerprint}`).
    - **Grade & Rubric**: Explicit P.1–P.6 selection or trusted class derivation, fixed dimension scoring (P.1–P.3: Content 60, Language 40; P.4–P.6: Content 40, Language 40, Organisation 20), overall grade display summary.
  - **Stage 2 (Add Scans)**: Genuine local file selection and drag-and-drop for images and multi-page PDFs. Uses local canvas extraction via `pdfjs-dist`. Preserves original scan order. Zero external uploads.
  - **Stage 3 (Match Students)**:
    - **Dual Matching Modes**: 1) Recognition-based matching (Local Qwen3-VL), 2) Sequential class number allocation.
    - **Identity Recognition Route**: Dedicated Bridge endpoint `POST /api/recognize-identity` calling local Qwen3-VL (`http://127.0.0.1:18088/v1`) with temperature 0.0 and JSON schema. Crops Class/Name/Number regions with labels (`scanRegionCropper.ts`). Zero Mathpix involvement, zero cloud fallback.
    - **3-Way Cross-Check Logic (`identityMatchingLogic.ts`)**: Cross-checks raw OCR against class roster. Status: `matched` (all 3 match), `needs_review` (2 match + 1 unreadable), `conflict` (conflicting roster matches; strictly no 2-out-of-1 majority voting), `unmatched` (unreadable or not on roster). Never inherits from previous pages; groups non-consecutive pages of same student preserving scan order.
    - **Per-Scan Alignment (`AdjustScanRegionsModal.tsx`)**: Allows manual bounding box adjustments for scans with margin/printer shifts.
    - **Stale Context Guard**: Invalidation on assignment, class, or scan change via context fingerprinting (`${title}_${fileName}_${class}_${pages}_${regions}`).
  - **Stage 4 (Verify Transcript)**: Original scan side-by-side with student transcript editor and sticky right student queue. Clear separation of OCR vs manual teacher transcription. Editing invalidates downstream marking approval.
  - **Stage 5 (Review Marking)**: Manual and future AI findings review (accept/edit/reject), rubric scoring, feedback commentary, and explicit teacher approval guard.
  - **Stage 6 (Report & Export)**: Draft vs approved status distinction, print-ready report layout, local `.txt` export, and disabled publishing guard.
- **Service Boundaries & Local Bridge**: Decoupled typed interfaces (`bridgeIdentityService`, `bridgeOcrService`) in `services/essayServiceRegistry.ts`. Dedicated **Essay Marking Bridge** (`bridges/essay-marking-bridge` on port `18089`) with teacher session auth (`requireTeacherAuth`), serial lock on local 32B model, and Mathpix `DRY_RUN=true` strictly preserved.



