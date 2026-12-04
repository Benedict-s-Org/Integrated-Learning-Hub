# Learning Hub — System Guide (Activity Logs registry slice)

> Living manual source of truth for the full bilingual registry remains PersonalOS `docs/SYSTEM_GUIDE.md` when that tree is available. This file records **Activity Logs / User Stats** `data-ui` codes added or confirmed in Integrated Learning Hub so cloud agents can sync without the PersonalOS path.

## Part 2 — Core files (User Stats → Activity Logs)

| Domain | Core files |
|---|---|
| User Stats / Student Analytics | `src/components/UserAnalytics/UserAnalytics.tsx` |
| Activity Logs shell | `src/components/UserAnalytics/StudentActivityDetail.tsx` |
| Homework diary tab | `src/components/UserAnalytics/ActivityHomeworkPanel.tsx` |
| Behavior tab | `src/components/UserAnalytics/ActivityBehaviorPanel.tsx` |
| Unified timeline helper | `src/components/UserAnalytics/activityTimeline.ts` |

**Layout:** Compact `<768` = full-screen Activity Logs (`h-[100dvh]`); Wide `≥768` = right slide-over `w-[min(80vw,72rem)] max-w-6xl`. Overlay click + Escape close.

## Registry — Activity Logs `data-ui`

| Code | English | 中文 | Notes |
|---|---|---|---|
| `DRAWER-STUDENT-ACTIVITY` | Activity Logs overlay | 學生活動紀錄遮罩層 | Full-screen overlay; click closes |
| `PANEL-STUDENT-ACTIVITY` | Activity Logs wide drawer | 學生活動紀錄寬抽屜 | Wide right drawer / Compact full screen |
| `TABS-STUDENT-ACTIVITY` | Activity Logs tab bar | 活動紀錄分頁列 | No horizontal scroll on Wide |
| `TAB-ACTIVITY-OVERVIEW` | Overview tab | 總覽分頁 | Dashboard + unified timeline |
| `TAB-ACTIVITY-HOMEWORK` | Homework tab | 功課分頁 | Daily homework diary |
| `TAB-ACTIVITY-BEHAVIOR` | Behavior tab | 行為紀錄分頁 | `student_records` including zero-coin |
| `TAB-ACTIVITY-SPELLING` | Spelling tab | 拼寫分頁 | |
| `TAB-ACTIVITY-PROOFREADING` | Proofreading tab | 校對分頁 | |
| `TAB-ACTIVITY-MEMORIZATION` | Memorization tab | 背誦分頁 | |
| `TAB-ACTIVITY-SR` | Spaced Repetition tab | 間隔重複分頁 | |
| `PANEL-ACTIVITY-BEHAVIOR` | Behavior panel | 行為紀錄面板 | Month filter + Load More (50) |
| `LIST-ACTIVITY-BEHAVIOR` | Behavior record list | 行為紀錄列表 | |
| `SELECT-ACTIVITY-BEHAVIOR-MONTH` | Behavior month filter | 行為紀錄月份篩選 | |
| `BTN-ACTIVITY-BEHAVIOR-LOAD-MORE` | Behavior Load More | 行為紀錄載入更多 | |
| `SECTION-ACTIVITY-OVERVIEW` | Overview dashboard | 總覽儀表板 | |
| `CARD-ACTIVITY-HOMEWORK-SUMMARY` | Homework summary card | 功課摘要卡 | Jumps to Homework tab |
| `CARD-ACTIVITY-BEHAVIOR-COINS` | Behavior & Coins card | 行為與金幣卡 | Jumps to Behavior tab |
| `SECTION-ACTIVITY-UNIFIED-TIMELINE` | Unified Timeline section | 綜合時間軸區 | |
| `LIST-ACTIVITY-UNIFIED-TIMELINE` | Unified Timeline list | 綜合時間軸列表 | Click row jumps to source tab |
| `BTN-ACTIVITY-TIMELINE-LOAD-MORE` | Timeline Load More | 時間軸載入更多 | Page size 30 |
| `LIST-HOMEWORK-DAILY` | Homework daily list | 每日功課列表 | Existing |

## Registry — Spaced Repetition Topics `data-ui`

| Code | English | 中文 | Notes |
|---|---|---|---|
| `BTN-SR-CREATE-TOPIC` | Create Topic | 新增主題 | Next to "Your Question Sets" |
| `SECTION-SR-UNCATEGORIZED` | Uncategorized sets grid | 未分類題庫區 | Hidden when empty; no topic header |
| `SECTION-SR-TOPIC` | Topic section | 主題區塊 | Collapsible Classwork-style block |
| `HEADER-SR-TOPIC` | Topic header row | 主題標題列 | Drag handle + title + count + menu |
| `BTN-SR-TOPIC-TOGGLE` | Expand/collapse topic | 展開／摺疊主題 | Collapse persisted in localStorage |
| `MENU-SR-TOPIC` | Topic actions menu | 主題操作選單 | Rename / Delete |
| `BTN-SR-TOPIC-RENAME` | Rename topic | 重新命名主題 | |
| `BTN-SR-TOPIC-DELETE` | Delete topic | 刪除主題 | Sets move to Uncategorized |
| `MODAL-SR-TOPIC` | Create/Rename topic modal | 主題建立／重新命名對話框 | |
| `CARD-SR-SET` | Question set card | 題庫卡片 | Drag between topics / reorder |
| `SELECT-SR-SET-TOPIC` | Topic dropdown on set form | 題庫主題下拉 | Create/Edit; default Uncategorized |

## Common workflow

1. Open **User Stats** → **Students**.
2. Click a student row → Activity Logs drawer opens.
3. **Overview** shows practice cards, Homework + Behavior & Coins summaries, and Unified Timeline.
4. **Behavior** lists all valid `student_records` (including `coin_amount = 0`); use month filter / Load More for older rows.
