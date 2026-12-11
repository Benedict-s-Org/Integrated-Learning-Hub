# Phase 2 身份橋接與安全規格：`voxelize-ticket` 同 `session_authenticator`

> 對應 PLAN D3、Phase 2（2.1–2.7）同 Cursor C2.1–C2.4。只係規格，未改過任何程式碼。
> 依據上游 voxelize 3.0.0：`session_authenticator` 係**同步**嘅 `Fn(&HashMap<String,String>) -> SessionAuth`，喺 `/ws/` upgrade 時執行；客戶端 `getTicket()` 會喺每次（重）連線之前攞新 ticket，以 `?ticket=` 傳送。

---

## 1. Ticket 格式

JWS compact，`alg: EdDSA`（Ed25519），header 帶 `kid`（金鑰版本，例如 `"k2026-12"`）。

```json
{
  "iss": "lh-hub",
  "aud": "lc-voxel",
  "sub": "3b0f…-uuid",
  "name": "chan_tai_man",
  "role": "student",
  "world": "lc-mvp",
  "iat": 1765263845,
  "nbf": 1765263845,
  "exp": 1765263905,
  "jti": "9a6e…-uuid-v4"
}
```

- `role` 只可以係 `student`、`class_staff` 或者 `admin`。
- `name`：Hub `username` 經 `sanitizeName` 處理，規則係 `[A-Za-z0-9_]`、長度 ≤ 20；其他字元換成 `_`。處理完係空字串就用 `user_` 加 `sub` 前 8 位。
- 有效期**固定 60 秒**；ticket 入面唔放任何個人資料（email、真名）。

## 2. 執行次序

### 2.1 簽發（Edge Function `voxelize-ticket`）

1. CORS：`Origin` 只容許 Hub 嘅網域（`HUB_ALLOWED_ORIGINS`）；其他 → 403 `origin_not_allowed`。
2. `verify_jwt = true`：Supabase 先驗 JWT，失敗直接 401。
3. 用 `supabase.auth.getUser(jwt)` 攞 `user.id`，失敗 → 401 `invalid_session`。
4. 用 service role 讀 `users`：`role`、`username`、`can_access_learning_hub`、`status`（如果有）。
5. 權限閘 `canAccessVoxel(profile)`：`admin`、`class_staff`，或者 `can_access_learning_hub = true`；帳號停用 → 403 `account_suspended`；其他 → 403 `no_access`。
6. 速率限制：數 `voxel_sessions` 入面呢個 `user_id` 過去 60 秒有幾多條；≥ 10 → 429 `rate_limited`，加 header `Retry-After: <秒>`。
7. 產生 `jti`（`crypto.randomUUID()`），用 `jose` 以 `VOXEL_TICKET_PRIVATE_KEY` 簽名。
8. **先寫** `voxel_sessions(jti, user_id, role, world, issued_at, expires_at)`；寫唔到 → 503 `ticket_store_unavailable`，**唔回傳 ticket**。
9. 寫 `admin_audit_log`（`action = 'voxel_ticket_issued'`、`target = user_id`、`metadata = {role, world, jti}`）。呢步失敗只 log，唔阻止回傳 ticket（審計不可用唔應該令學生入唔到）。
10. 回傳 200 `{ ticket, wsUrl, world, expiresAt }`。

### 2.2 驗證（Rust `session_authenticator`，喺 `/ws/` upgrade 時執行）

1. Caddy 先擋 `Origin` 唔喺白名單嘅請求（403，request 根本去唔到 server）。
2. 攞 query 入面嘅 `ticket`；冇 → `Reject("missing_ticket")`（例外：只有 debug build 加 `VOXEL_DEV_ALLOW_ANON=1` 先容許匿名，見 §4）。
3. ticket 長度 > 2048 → `Reject("malformed_ticket")`。
4. 解析 header，按 `kid` 喺 `VOXEL_TICKET_PUBLIC_KEYS` 搵公鑰；搵唔到 → `Reject("unknown_key")`。
5. 驗證 EdDSA 簽名、`iss`、`aud`、`nbf`、`exp`（誤差容許 30 秒）、`world == 本伺服器世界`、`role` 喺容許值之內。任何一項失敗 → `Reject("invalid_ticket")`；**過期** → `Reject("expired_ticket")`。
6. **單次使用**：`JtiCache`（`DashMap<jti, exp>`，或者 `Mutex<HashMap>`）入面已經有 → `Reject("ticket_reused")`；冇就插入，記錄到 `exp + 30s` 先清走。另外有背景任務每 30 秒清一次。
   - 次序重要：**簽名同時間全部驗完先**登記 `jti`，咁攻擊者冇辦法用假 ticket 塞爆 cache。
   - cache 上限 100 000 條；滿咗就 `Reject("server_busy")`（fail closed）。
7. `Accept(SessionIdentity { id: Some("u_" + sub), username: Some(name), claims: {"role", "sub", "jti"} })`。客戶端傳嚟嘅 `client_id` **完全唔用**。

### 2.3 同一帳號重複連線（踢走舊 session）

1. Authenticator 只負責判斷「可以入」；踢人喺 world 線程做，避免喺同步 callback 入面改 world 狀態。
2. 註冊 session 時（喺 `SessionIdentities` 寫入之後嘅第一個 system tick），檢查 `client_id = u_<sub>` 係咪已經有一個舊連線。
   - 因為上游用同一個 client id 註冊，新 socket 可能會直接頂替舊 socket。C2.3 要先驗證上游實際行為，再揀以下其中一個做法：
   - **(a)** engine 自動頂替：確保舊 socket 收到 close code 4001（`replaced`），舊分頁顯示 `You opened the world in another tab.`，**唔會自動重連**。
   - **(b)** engine 拒絕重複 id：喺 authenticator 之前，先經 server 嘅 session 註冊表找出舊 socket，關閉後再 Accept。
3. 喺 stdout 寫 `session_replaced {sub, old_conn, new_conn}`。
4. 前端：收到 close code 4001 → 狀態變做 `replaced`，**停止** `getTicket` 自動重連，顯示 `Reconnect here` 按鈕（撳咗會拎新 ticket，反過來踢走另一個分頁）。

### 2.4 重連

- 網絡斷線（close code 1006 或者 1001）→ 前端狀態變 `reconnecting`；`getTicket()` 拎新 ticket → 重連。上游預設每 3 秒試一次。
- 前端額外限制：連續 5 次失敗之後改做指數退避（3s → 6s → 12s，上限 30s），同時顯示 `Still trying to reconnect…`。
- `getTicket` 收到 401／403 → 停止重連，轉做對應錯誤狀態（見下表）。

## 3. 錯誤情況總表

| 情況 | 喺邊度擋 | 回應 | 前端狀態 | 畫面文字（英文） | 會唔會自動重試 |
|------|----------|------|----------|------------------|:--:|
| 冇登入或者 JWT 過期 | Edge | 401 `invalid_session` | `error:signedOut` | `Your session has expired. Please sign in again.`（附「Sign in」按鈕） | ❌ |
| 帳號冇 Learning Community 權限 | Edge | 403 `no_access` | `error:denied` | `You don't have access to the Learning Community yet. Ask your teacher.` | ❌ |
| 帳號停用 | Edge | 403 `account_suspended` | `error:denied` | `Your account is suspended. Please contact your teacher.` | ❌ |
| 一分鐘內攞 ticket 超過 10 次 | Edge | 429 `rate_limited` + `Retry-After` | `error:rateLimited` | `Too many attempts. Please wait {n} seconds.`（倒數完自動試） | ✅ 跟 `Retry-After` |
| Ticket 儲存失敗 | Edge | 503 | `error:server` | `The world is temporarily unavailable. Retrying…` | ✅ 退避 |
| 角色唔喺容許值（資料錯） | Edge | 403 `no_access` + log `invalid_role` | `error:denied` | 同 `no_access` | ❌ |
| 冇 ticket | Server | `missing_ticket`（WS upgrade 被拒） | `error:server` | `Could not join the world. Please refresh the page.` | ✅ 1 次（重新攞 ticket），之後停 |
| Ticket 過期（例如分頁休眠） | Server | `expired_ticket` | `reconnecting` | `Reconnecting…` | ✅ 攞新 ticket |
| 簽名錯、`kid` 唔識或者格式錯 | Server | `invalid_ticket`／`unknown_key`／`malformed_ticket` | `error:server` | `Could not verify your session. Please refresh the page.` | ❌（server log `auth_reject` 留證） |
| Ticket 重用 | Server | `ticket_reused` | `reconnecting`（如果係前端 bug，最多重試 1 次） | `Reconnecting…`，再失敗就顯示同上 | ✅ 1 次 |
| 伺服器忙（`JtiCache` 滿） | Server | `server_busy` | `error:server` | `The world is busy. Retrying…` | ✅ 退避 |
| `Origin` 唔啱 | Caddy | 403 | `error:server` | `Could not join the world. Please refresh the page.` | ❌ |
| 喺另一個分頁開咗 | Server | close 4001 | `replaced` | `You opened the world in another tab.` + `Reconnect here` | ❌ |
| 被 `/kick` | Server | close 4002 + reason | `kicked` | `You were removed from the world by a teacher.` + reason | ❌（要撳 `Rejoin`） |

> 備註：WebSocket upgrade 被拒時，瀏覽器通常只見到 1006，睇唔到原因。C2.3 要確認上游有冇將 `Reject(reason)` 傳到客戶端。如果冇，就由前端先試 `GET /vx/lc/ticket-check?ticket=…`（只驗證、**唔登記 jti**），用嚟分辨錯誤原因；又或者統一顯示「Could not join」，靠 server log 診斷。

Server log（stdout JSON）：`{"event":"auth_reject","reason":"ticket_reused","sub":"<如果解碼得到>","ip_hash":"<sha256(ip+salt) 前 12 位>"}`。**唔記錄** ticket 原文。

## 4. 開發模式同正式環境嘅隔離檢查清單

| # | 檢查 | 點樣做到 | 驗證方法 |
|---|------|----------|----------|
| S1 | 匿名模式只存在於 debug build | `#[cfg(debug_assertions)]` 包住匿名分支；release build 只要見到 `VOXEL_DEV_ALLOW_ANON` 有設定（**任何值**）就 `panic!` 拒絕啟動 | `cargo build --release && VOXEL_DEV_ALLOW_ANON=1 ./lc-voxel-server` → 退出碼 ≠ 0 |
| S2 | 正式 Docker image 一定係 release build | Dockerfile 只用 `cargo build --release`；CI 用 `strings` 檢查 binary 冇 `DEV_ALLOW_ANON` 分支嘅標記字串 | CI job |
| S3 | 匿名模式唔會對外 | 匿名模式下 server 只 bind `127.0.0.1`；啟動 log 用紅色大字顯示 `ANONYMOUS DEV MODE — NOT FOR PRODUCTION` | 手測 |
| S4 | 前端沙盒唔會入 production | `VoxelSandbox` 只喺 `import.meta.env.DEV` 時 import | `grep -r VoxelSandbox dist` 冇結果 |
| S5 | 開發同正式用唔同金鑰 | 開發用 `gen-voxel-keys.mjs` 生成本機 key（`kid` 以 `dev-` 開頭）；正式 server 拒絕 `dev-` 開頭嘅 `kid` | 單元測試 |
| S6 | `aud`／`world` 分環境 | 正式 `world = "lc-mvp"`、staging `"lc-mvp-staging"`；staging ticket 用唔到喺正式環境 | 單元測試 |
| S7 | Secret 唔入 repo | `.env` 喺 `.gitignore`；CI 跑 `gitleaks`；私鑰只放 Supabase secret | CI |
| S8 | `transport_secret` 必填 | release build 冇 `VOXEL_TRANSPORT_SECRET`（或者長度 < 32）就拒絕啟動 | 手測 |
| S9 | 公鑰設定必填 | release build 冇 `VOXEL_TICKET_PUBLIC_KEYS` 就拒絕啟動，唔會退回匿名模式 | 手測 |
| S10 | Origin 白名單 | 正式環境 `VOXEL_ALLOWED_ORIGINS` 唔可以有 `localhost`，否則拒絕啟動 | 手測 |
| S11 | Log 唔洩漏 | Caddy log filter 刪走 `ticket`；Rust 冇任何地方 log ticket（code review 加 `grep`） | `scripts/voxel-security-check.mjs` 之後 `grep ticket= logs` 冇結果 |
| S12 | 前端 join secret 當公開值 | 文件註明 `VITE_VOXEL_JOIN_SECRET` 唔係保安手段；真正保護靠 ticket | 文件 |
| S13 | 金鑰輪換 | 輪換時先加新公鑰（server 同時接受兩把），再換 Edge 私鑰，等 2 分鐘之後先移除舊公鑰 | 演練一次 |
| S14 | 啟動時印出安全模式摘要 | 例如 `auth=ticket keys=[k2026-12] anon=off origins=1 transport_secret=set` | 部署檢查 |
