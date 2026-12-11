# Voxelize 嵌入 Learning Community 實作 PLAN（路線 B）

> **路線 B**：將開源網頁方塊引擎 [`voxelize/voxelize`](https://github.com/voxelize/voxelize)（MIT；Rust 伺服器 crate `voxelize` + TypeScript/Three.js 客戶端 `@voxelize/core`）嵌入 Integrated-Learning-Hub 嘅 Learning Community 模組。學生喺瀏覽器打開 `learningHub` 頁面就玩到 3D 方塊世界。
> **取代**：之前嘅 Coastal Map MVP（原生 Luanti ＋ `luanti/worldgen`）。舊 PLAN 已移去同資料夾 `舊路線（已封存）/`，**唔好再跟**。
> **狀態**：只係計劃，未改動任何程式碼。

### 本 PLAN 根據嘅上游事實（2026-12-09 查閱 `voxelize/voxelize` main 分支，版本 3.0.0）

| 事實 | 位置 |
|------|------|
| Rust crate `voxelize` 3.0.0；HTTP／WebSocket 用 actix；Rust toolchain 要 stable ≥ 1.85（建議 ≥ 1.90） | `Cargo.toml`、`rust-toolchain.toml` |
| npm `@voxelize/core` 3.0.0（peer：`three@^0.187`），網格化用 WASM（`@voxelize/wasm-mesher`） | `packages/core/package.json` |
| WebSocket 路徑 `/ws/`，query 帶 `secret`、`client_id`、`ticket` | `packages/core/src/core/network/index.ts` |
| `ServerBuilder::secret()` 嘅 join secret **會打包入每個客戶端 bundle**，唔係保安手段；`transport_secret()` 分開保護 transport 連線 | `server/server/builder.rs` |
| `ServerBuilder::session_authenticator(Fn(&query) -> SessionAuth)`：每次 `/ws/` upgrade 都會跑；可以 `Accept(SessionIdentity{id, username, claims})` 或者 `Reject(reason)`；預設 `permissive_session_auth` 容許客戶端自稱任何 id | `server/server/session_auth.rs` |
| 客戶端 `network.connect(url, { secret, ticket, getTicket, reconnectTimeout, useWebRTC })`；`getTicket` 會喺每次（重）連線之前攞新 ticket | 同上 |
| `world.set_raw_update_guard(Fn(&mut World, client_id, Vec<(pos, voxel)>) -> Vec<…>)`：可以喺方塊寫入落地之前過濾 | `server/world/handles.rs` |
| `set_method_guard`、`set_chat_guard`、`SessionIdentities` resource（讀取已驗證 claims） | `server/world/method_guard.rs`、`sessions.rs` |
| `WorldConfig::new().min_chunk().max_chunk().saving(true).save_dir(..)`：有界世界加磁碟儲存；有 `/health`、`/info` | `examples/server/worlds/flat`、`server/server/health.rs` |

> 上游改得好密（main 幾乎日日有 commit）。所以 **一律鎖死 git commit SHA／npm 精確版本**（見 D1），升級要另開任務。

---

## 0. 架構邊界

```
Browser（Hub React SPA）
  learningHub → LearningCommunityPage
     ├─ 權限閘（沿用）：signed in ＋ (can_access_learning_hub | admin | class_staff)
     ├─ POST supabase/functions/voxelize-ticket  (Authorization: Bearer <Supabase JWT>)
     │      ← { ticket (短命、簽名), wsUrl, world }
     └─ <VoxelWorld/>（lazy chunk：@voxelize/core + three + wasm）
            └─ wss://<host>/vx/ws/?ticket=…   ──►  反向代理 (Caddy)  ──►  lc-voxel-server (Rust, :4000)
                                                                          ├─ session_authenticator：驗 ticket
                                                                          ├─ raw_update_guard：建造區＋擁有權＋角色
                                                                          └─ save_dir → volume（定時備份）
Supabase：users / roles / coins(coinService, user_room_data) / 任務獎勵 / admin_audit_log
```

| SoT | 擁有 |
|-----|------|
| Supabase | 帳號、角色、`can_access_learning_hub`、金幣、任務／獎勵紀錄、審計、新增 `voxel_sessions`（ticket 發出紀錄） |
| Voxelize server | 地形方塊、玩家位置／視角、多人同步、方塊放置／破壞、in-world 方塊擁有權 |

**今次唔做**：原生 Luanti 客戶端或者伺服器、Hub 商店／金幣扣減／物品發放、`luanti_plots`、交易、藍圖、語音（voice）、WebRTC。

---

## 1. 技術架構決定（ADR）

### D1　點樣引入 Voxelize（版本與套件）
- **前端**：`pnpm add @voxelize/core@3.0.0 three@0.187.x`，用精確版本（冇 `^`）。如果 npm 版本同鎖定嘅 server commit 嘅 `protocol-version.json` 唔對得上，就改用 git submodule `vendor/voxelize`（鎖 SHA），`pnpm build` 之後用 `file:` 依賴。C1.3 會檢查兩邊協定版本。
- **後端**：新建 Rust binary crate `voxel-server/`（喺 Hub repo 入面），`Cargo.toml` 寫 `voxelize = { git = "https://github.com/voxelize/voxelize", rev = "<SHA>" }`，再附 `Cargo.lock`。**唔 fork 上游**；遊戲規則全部用 adapter API（authenticator、guard、method）寫喺自己 crate 入面。
- **前端打包**：`@voxelize/core` 連同 Three.js 同 WASM 大約幾 MB。要用 `React.lazy(() => import('./voxel/VoxelWorld'))` 獨立切 chunk，非 Learning Community 頁面唔會載入。Vite 要加 `vite-plugin-wasm` 同 `vite-plugin-top-level-await`（或者跟上游 `examples/client/vite.config` 嘅設定），`optimizeDeps.exclude: ['@voxelize/wasm-mesher']`。
- **否決方案**：iframe 嵌上游 example client（兩個 app、驗證要經 postMessage、難維護）；直接 fork 改 engine（升級成本高）。

### D2　部署拓撲（Docker Compose）
- 新目錄 `voxel/`：
  - `voxel/docker-compose.yml`：`voxel-server`（multi-stage：`rust:1.9x-bookworm` build → `debian:bookworm-slim` run，非 root，`EXPOSE 4000`，healthcheck `GET /health`）、`caddy`（TLS 同反代）、`voxel-backup`（Phase 4）。
  - volume `voxel-data:/data`（`save_dir=/data/worlds/<world>`）、`voxel-backups:/backups`（另一個 volume）。
- **反代**（Caddy）：`https://play.<domain>/vx/*` → `voxel-server:4000`，要 strip prefix。Caddy 本身支援 WebSocket upgrade。設定 `read_timeout`／`write_timeout` 0（長連線），header 限制唔好太細（ticket 喺 query 入面），同埋**唔好記錄 query string**（`log` 用 `format filter` 刪走 `ticket`）。用 nginx 都得，但要明確寫 `proxy_set_header Upgrade/Connection`、`proxy_read_timeout 3600s`。
- **CORS／Origin**：server 只接受 Hub 自己嘅 origin（`VOXEL_ALLOWED_ORIGINS`）。喺 authenticator 之前加 actix 層 Origin 檢查；如果上游冇 hook，就由 Caddy 用 `@badOrigin` matcher 擋。
- **本機開發**：`docker compose -f voxel/docker-compose.yml up voxel-server`（或者 `cargo run -p lc-voxel-server`）。Vite `server.proxy['/vx'] = { target: 'http://localhost:4000', ws: true, rewrite: p => p.replace(/^\/vx/, '') }`，令前端永遠只連 `${origin}/vx`。
- **前端設定**：`VITE_VOXEL_SERVER_URL`（預設 `/vx`），由 `voxelize-ticket` 回傳嘅 `wsUrl` 優先。
- **Hosting 假設**：Hub SPA 照舊部署喺原本平台（例如 Vercel／Netlify）；Voxelize server 需要一部長時間運行嘅 VM（2 vCPU／4 GB 起步，30 人以內）。Serverless 唔適合用嚟行 WebSocket 遊戲伺服器。

### D3　身份驗證：Supabase JWT → 短命 Voxel Ticket
**原因**：authenticator 係**同步** `Fn(&query)`，入面唔可以 call Supabase；而且 JWT 放喺 URL query 會入 log，有效期又長（約 1 小時）。所以由 Edge Function 簽發一張**短命、單一用途、只對 voxel server 有效**嘅 ticket，server 只做無狀態簽名驗證。

1. **新 Edge Function `voxelize-ticket`**（`supabase/functions/voxelize-ticket/index.ts`；`verify_jwt = true`）。**唔改** `luanti-auth`。
   - 讀 `Authorization` JWT，`supabase.auth.getUser()`，讀 `users` 嘅 `role`、`can_access_learning_hub`、`username`，判斷權限閘（同前端一樣）。唔符合就 403。
   - 簽 **Ed25519（EdDSA）** JWT：`{ iss:"lh-hub", aud:"lc-voxel", sub:<user uuid>, name:<display/username ≤20 [A-Za-z0-9_]>, role:"student"|"class_staff"|"admin", world:"lc-mvp", iat, exp: iat+60, jti:<uuid> }`。私鑰放 Edge secret `VOXEL_TICKET_PRIVATE_KEY`；公鑰放 server env `VOXEL_TICKET_PUBLIC_KEY`。用非對稱鑰匙，server 被入侵都簽唔到 ticket。
   - 寫 `voxel_sessions(jti, user_id, role, issued_at, expires_at)` 同 `admin_audit_log`（`action='voxel_ticket_issued'`）。加 rate limit：每個用戶每分鐘最多 10 張。
   - 回傳 `{ ticket, wsUrl, world, expiresAt }`。
2. **Rust `session_authenticator`**（`voxel-server/src/auth.rs`）：
   - 冇 `ticket` → `Reject("missing ticket")`（**永遠唔用** `permissive_session_auth`；開發模式要明確設 `VOXEL_DEV_ALLOW_ANON=1`，而且 production build 會 `compile_error!`／啟動時拒絕）。
   - 用 `jsonwebtoken` crate（EdDSA）驗簽名、`aud`、`iss`、`exp`（容許 ±30 秒誤差）、`world`。
   - **`jti` 只用一次**：in-memory `DashMap<jti, exp>` 定期清走過期；重複出現即 `Reject`。60 秒有效期加單次使用，可以防重放。
   - `Accept(SessionIdentity { id: Some(format!("u_{sub}")), username: Some(name), claims: json!({ "role": role, "sub": sub }) })`。client id 由 server 根據 ticket 決定，**客戶端傳嚟嘅 `client_id` 一律忽略**，防冒名。
   - 同一個 `sub` 再連線：踢走舊 session（一個帳號一個連線）。
3. **join `secret`**：照設，但當成公開值處理（佢會入 bundle）。另外一定要設 `transport_secret`（隨機 32 bytes，只放 server env），防止有人扮 transport 連入。
4. **前端**：`network.connect(wsUrl, { secret: VITE_VOXEL_JOIN_SECRET, getTicket: () => voxelTicketService.fetchTicket(), useWebRTC: false, reconnectTimeout: 3000 })`。斷線重連時 `getTicket` 會自動攞新 ticket（舊 ticket 已過期或者已用）。
5. **改角色或者停用帳號**：MVP 唔即時同步，下次連線先生效（ticket 只有 60 秒）。admin 可以用 server 指令 `/kick <name>`（D5）。

### D4　初期世界設計（MVP）
- **用程序生成，唔用 OSM 預建**：用上游 `flat`／`terrain` 範例嘅 generator 改裝成**有界世界** `lc-mvp`：`min_chunk([-8,-8])`、`max_chunk([7,7])`（16×16 chunk；chunk 大小用上游預設，約 256×256 格）、`saving(true)`、`save_dir("/data/worlds/lc-mvp")`。
- **佈局**：中央 Spawn Plaza（石磚廣場加告示牌）；四邊各一個**建造區**（Build Zone A–D，每個 48×48，地面用唔同顏色方塊標示）；其餘係可以行嘅草地、小山、水同樹（用上游 terrain／trees 範例）。世界邊緣有一圈不可破壞嘅 barrier。
- **區域定義**：`voxel-server/config/zones.json`（AABB，`id`、`kind: "build"|"spawn"|"protected"`、`min`、`max`）。改區域唔使重生成世界，重啟或者 `/zones reload` 就生效。
- **方塊表**：MVP 只開放大約 12 種基本方塊（dirt、grass、stone、cobble、planks、glass、brick、sand、wool×4 色）加 `barrier`（只限 admin）。方塊 registry 喺 `voxel-server/src/blocks.rs` 同 `src/voxel/blocks.ts` 共用同一份 `blocks.json`，避免 id 對唔上。
- **之後點擴展**：要做真實地圖（例如舊路線嘅屯門海岸）就另外開「預建世界匯入器」任務，**唔喺 MVP 範圍**。

### D5　方塊權限規則（server 端強制）
`world.set_raw_update_guard` 裏面每一個寫入 `(pos, voxel)`：

| 角色（來自 ticket claims） | 規則 |
|------|------|
| `admin`、`class_staff` | 全部容許（清理用）；寫 audit 事件 |
| `student` | 只限 `kind=build` 區內；**放置**：目標原本係 air，而且方塊喺白名單內 → 容許，記錄 owner=`client sub`；**破壞／替換**：目標 owner 係自己 → 容許；冇 owner（世界生成）或者 owner 係其他人 → 過濾走 |
| 未驗證 | 全部過濾（理論上入唔到嚟） |

- **擁有權儲存**：`OwnershipStore` resource，`HashMap<(i32,i32,i32), OwnerIdx>` 按 chunk 分檔，存喺 `/data/worlds/lc-mvp/owners/<cx>_<cz>.bin`，跟 chunk 儲存一齊 flush。
- **被拒絕嘅寫入**：要通知客戶端還原。用自訂 method `lc:denied` 發 `{ pos, reason: "Protected" | "Not your block" | "Outside build zone" }`，前端顯示 toast 同埋還原本地預測嘅方塊；如果 server 已經會廣播權威狀態，就以 server 為準。
- **速率限制**：每個 client 每秒最多 20 個寫入，超出部分丟棄。
- **聊天**：`set_chat_guard` 只容許已驗證 session；長度 ≤ 200；簡單字詞過濾。admin 指令：`/kick`、`/tp`、`/zones reload`、`/save`。

### D6　世界保存與備份
- 上游 `saving(true)` 會定期寫 chunk 入 `save_dir`。sidecar `voxel-backup` 每日 03:00（`TZ=Asia/Hong_Kong`）做：發 `/save`（admin transport method）→ 等寫完 → `tar --zstd` 打包 `/data/worlds/lc-mvp` 到 `/backups/daily/` → sha256 → 保留最近 7 日，加上 14／21／30 日前各一份。**備份失敗唔會為咗騰空間刪舊檔**。
- `scripts/voxel-restore.sh <snapshot>`：還原前**強制**先做一次 pre-restore 備份 → 停 server → 解壓到臨時目錄 → 原子 rename → 開 server；任何一步失敗都會回滾。

### D7　前端嵌入
- `src/voxel/`：`VoxelWorld.tsx`（React 元件）、`createVoxelClient.ts`（純 TS：建立 `World`、`Network`、`RigidControls`、`Camera`、`Renderer`，回傳 `{ start, dispose }`）、`blocks.ts`、`hud/`（準星、方塊選擇欄、提示）。
- 生命週期：`useEffect` 掛載時建立 → `dispose` 嘅次序係：`network.disconnect()` → `controls.unlock()` → `cancelAnimationFrame` → 清 world meshes、`geometry/material/texture.dispose()` → `renderer.dispose()` + `renderer.forceContextLoss()` → 移除 canvas 同 event listener → terminate mesher worker。React StrictMode 會掛載兩次，所以 `dispose` 要 idempotent。
- 狀態機：`idle → fetchingTicket → connecting → loadingChunks → ready → (disconnected → reconnecting) | error(denied/unsupported)`。
- 介面（全英文）：「Enter World」按鈕（觸發 Pointer Lock，瀏覽器要用戶手勢）、`Esc` 釋放之後顯示 overlay「Click to resume」、全螢幕切換（`requestFullscreen`，按 `F`）、載入進度（chunk 數）、斷線 banner「Reconnecting…」、WebGL2 唔支援時顯示「Your browser does not support 3D (WebGL2).」。
- 唔需要 3D 嘅部分（帳號資訊、規則）照用現有 React UI。

---

## 2. 舊 Luanti 路線檔案：隔離與封存

目標：Cursor 搜尋或者 `@` 引用時唔會再撞到舊路線，但保留歷史。

| 舊項目 | 處理 |
|--------|------|
| `luanti/`（docker-compose、`minetest.conf.example`、`mods/lh_auth`、README） | `git mv luanti archive/luanti-native`；喺頂部加 `ARCHIVED.md`：「Superseded by Route B (voxelize web). Do not modify or run.」 |
| `luanti/worldgen` 計劃（未有程式碼） | 只喺 `ARCHIVED.md` 記錄，唔使建立 |
| `docs/superpowers/plans/2026-12-09-coastal-mvp-execution.md` 同 2026-11-13 coastal 四份（design／plan／acceptance／runbook） | `git mv` 去 `docs/superpowers/archive/luanti-native/`；每份第一行加 `> **ARCHIVED — superseded by docs/superpowers/plans/2026-12-09-voxelize-embed.md**` |
| `2026-10-28-luanti-learning-community-design.md` | 同樣封存；新設計文件 `docs/superpowers/specs/2026-12-09-voxelize-learning-community-design.md` 會引用佢嘅 SoT 原則 |
| `supabase/functions/luanti-auth` 同 migrations（`luanti_accounts`、`luanti_join_secrets`） | **唔刪、唔改**（migration 唔應該刪）。`src/services/luantiAuthService.ts` 喺 Phase 3 由 `voxelTicketService.ts` 取代之後，搬去 `archive/`；Edge Function 保留部署但前端唔再 call，等 Phase 5 驗收後先決定下架（另開任務，要人手確認） |
| `LearningCommunityPage.tsx` 入面嘅 mint／password UI | Phase 3 改為 Voxel 入口；舊 UI 唔保留 |
| Cursor 設定 | `.cursorignore` 加 `archive/`、`docs/superpowers/archive/`；`.cursor/rules/voxelize-route-b.mdc`（alwaysApply）寫明路線 B 同禁止事項；`.agent/codebase_manifest.md` 更新 Learning Community 段落 |

---

## 3. 分階段實作步驟

### Phase 1 — 封存舊路線、跑通官方最小伺服器

1.1 **盤點（唯讀）**：列出 `luanti`／`Luanti`／`lh_auth`／`mint-join` 喺 `src/`、`supabase/`、`docs/`、`.agent/` 嘅所有引用；記錄 Hub 用嘅 Node、pnpm／npm、Vite、React、TypeScript 版本；記錄 Hub 部署平台。
1.2 **封存**（§2）：`git mv`、`ARCHIVED.md`、`.cursorignore`、`.cursor/rules/voxelize-route-b.mdc`、manifest。完成後 build 要照樣過（如果有 import 指去被搬走嘅檔，暫時保留 `luantiAuthService.ts` 原位，Phase 3 先搬）。
1.3 **上游 smoke test（repo 外）**：`git clone voxelize` → checkout 鎖定 SHA → `pnpm install && pnpm build && pnpm demo`。打開範例 client，確認可以行、放方塊。記錄 SHA、`protocol-version.json`、`@voxelize/core` 版本係咪一致。
1.4 **`voxel-server/` crate**：參考 `examples/server/main.rs` 同 `worlds/flat`，寫最小 server：port 4000、一個有界 `lc-mvp` 世界（先用 flat）、`saving(true)`、`save_dir` 由 env 決定、`/health`。依賴用 git rev（D1）。
1.5 **Docker**：`voxel/Dockerfile`（multi-stage、cargo cache mount、非 root）、`voxel/docker-compose.yml`（server + caddy；本機 profile 唔使 TLS）、`voxel/.env.example`（`VOXEL_PORT`、`VOXEL_JOIN_SECRET`、`VOXEL_TRANSPORT_SECRET`、`VOXEL_TICKET_PUBLIC_KEY`、`VOXEL_ALLOWED_ORIGINS`、`VOXEL_DATA_DIR`、`VOXEL_DEV_ALLOW_ANON`）、`voxel/Caddyfile`、`voxel/README.md`。
1.6 **最小前端驗證頁**：`src/voxel/dev/VoxelSandbox.tsx`（只限 `import.meta.env.DEV`）＋ Vite proxy `/vx`，用 `VOXEL_DEV_ALLOW_ANON=1` 連本機 server，見到地形。
1.7 **CI**：`cargo fmt --check`、`cargo clippy -D warnings`、`cargo test`、`docker build`；前端 `tsc --noEmit`、build、`vitest`。另外加 `scripts/check-no-luanti.mjs`：如果 `archive/` 以外嘅新代碼出現 `minetest`、`luanti` 字樣（白名單：migrations、`supabase/functions/luanti-auth`），CI 就失敗。

### Phase 2 — 身份橋接與安全檢查

2.1 **Migration** `supabase/migrations/2026XXXX_voxel_sessions.sql`：`voxel_sessions(jti uuid pk, user_id uuid fk, role text, world text, issued_at, expires_at)`，加 RLS（只 service role 可寫；用戶可讀自己嘅紀錄），再加 index `(user_id, issued_at)`。
2.2 **Edge Function `voxelize-ticket`**（D3-1）：拆成純函數 `canAccessVoxel(profile)`、`sanitizeName()`、`buildClaims()`；用 `jose` 簽 EdDSA；寫 rate limit（查 `voxel_sessions` 過去 60 秒嘅數目）、audit。`supabase/config.toml` 加 `[functions.voxelize-ticket] verify_jwt = true`。
2.3 **金鑰**：`scripts/gen-voxel-keys.mjs` 生成 Ed25519 key pair（PEM）；README 寫明私鑰只放 Supabase secret，公鑰放 server env；講清楚點樣輪換（server 可以同時接受兩把公鑰：`VOXEL_TICKET_PUBLIC_KEYS` 用逗號分隔）。
2.4 **Rust authenticator**（D3-2）：`auth.rs` 加單元測試：正確 ticket、過期、錯 aud、錯簽名、重用 jti、冇 ticket、偽造 `client_id`。
2.5 **一個帳號一個連線**：同一個 `sub` 新連線時，踢走舊 session（上游有 session 註冊表，就喺 `SessionIdentities` 或者 client 列表搵，再發 disconnect）。
2.6 **Origin 檢查同 `transport_secret`**（D2、D3-3）。
2.7 **Deno 測試**：403（冇權限）、200（學生／staff／admin）、claims 正確、rate limit 429、冇 JWT 401。

### Phase 3 — 喺 `LearningCommunityPage` 嵌入 3D 畫布

3.1 **依賴同 Vite**：`@voxelize/core@3.0.0`、`three@0.187.x`（精確版本）、WASM plugin、`optimizeDeps`；確認 `vite build` 之後 voxel 相關嘅嘢喺獨立 chunk（`rollup-plugin-visualizer` 或者睇 build 輸出）。
3.2 **`src/services/voxelTicketService.ts`**：用 Supabase client `functions.invoke('voxelize-ticket')`，回傳 `{ticket, wsUrl, world}`；錯誤分 401／403／429／network。
3.3 **`src/voxel/createVoxelClient.ts`**：純 TS，跟上游 `examples/client/src/main.ts` 做最小組合（World、Network、Camera、RigidControls、Peers、VoxelInteract、Inputs）；`blocks.ts` 載入共用 `blocks.json`；回傳 `{ start(container), dispose(), on(event) }`。
3.4 **`src/voxel/VoxelWorld.tsx`**：狀態機（D7）、Pointer Lock、全螢幕、載入進度、重連 banner、WebGL2 偵測、`dispose`（idempotent，可以頂 StrictMode）、`visibilitychange` 時暫停 render。
3.5 **HUD**：準星、1–9 方塊欄、`lc:denied` toast、區域提示（「Build Zone B」／「Protected area」，由 client 讀 zones 嘅唯讀副本，只作顯示）。
3.6 **`LearningCommunityPage.tsx`**：保留現有權限閘邏輯同 nav，移除 Luanti mint／密碼 UI，換成 `<Suspense fallback="Loading 3D world…"><VoxelWorld/></Suspense>` 加英文規則卡（「Build only inside colored Build Zones. You can only remove blocks you placed. Press Esc to release the mouse.」）。
3.7 **搬走 `luantiAuthService.ts`** 去 `archive/`（§2），全 repo 冇剩引用。
3.8 **流動裝置**：MVP 唔支援觸控操作，顯示「Please use a computer with a keyboard and mouse.」。

### Phase 4 — MVP 玩法與邊界規則

4.1 **世界**：`lc-mvp` generator（D4）、`zones.json`、barrier 邊界、spawn 告示。
4.2 **`blocks.json`** 白名單同 registry（server 同 client 共用）。
4.3 **`raw_update_guard` 規則**（D5），加 `OwnershipStore` 持久化，再加 rate limit。
4.4 **`lc:denied` method**，同前端還原。
4.5 **聊天 guard 同 admin 指令**（D5）。
4.6 **備份 sidecar 同 restore 腳本**（D6），保留規則用純函數寫，再加單元測試。
4.7 **Rust 整合測試**：用 `World` 直接 call guard 模擬：學生 A 喺區內放置 ✓、區外 ✗、破壞世界方塊 ✗、B 破壞 A 嘅方塊 ✗、A 破壞自己方塊 ✓、admin 破壞任何方塊 ✓、超速率 ✗；重啟 server 之後 owner 仲喺度。

### Phase 5 — 整合測試、效能與部署驗收

5.1 **E2E（Playwright + Chromium，`--use-gl=swiftshader`）**：用兩個測試學生帳號加一個 admin。測試：登入 → 開 Learning Community → 見到 canvas → 狀態去到 `ready`；兩個 tab 互相見到對方；放置／破壞權限同 4.7 一致；斷開 server → 「Reconnecting…」→ 恢復；離開頁面之後冇 WebSocket，WebGL context 已釋放（`performance.memory` 或者 `WEBGL_lose_context` 檢查）。
5.2 **保安測試腳本** `scripts/voxel-security-check.mjs`：冇 ticket、偽造 ticket、重用 ticket、錯 Origin、偽造 `client_id`、transport 冇 secret，全部要被拒絕。
5.3 **效能**：目標係中階手提電腦（內顯）喺 spawn 位 ≥ 45 FPS；首次進入（拎 ticket 到 `ready`）≤ 8 秒；voxel chunk gzip 後 ≤ 3 MB，其他 Hub 頁面嘅 bundle 唔增加。server 用 `scripts/voxel-load-test.mjs`（N 個 headless 連線，每秒放置／破壞）測 30 人，tick 冇 stall（睇 `/health`），記憶體 < 1.5 GB。
5.4 **部署**：VM 跑 `docker compose up -d`、Caddy TLS、Hub env `VITE_VOXEL_SERVER_URL`、Supabase secrets、部署 Edge Function、migration；備份 cron 試跑一次加一次 restore 演練。
5.5 **驗收清單**：寫 `docs/superpowers/plans/2026-12-09-voxelize-acceptance.md`（VX-01 至 VX-16，見 Cursor 清單 C5.4），逐項記錄 Pass／Fail 同證據。

---

## 4. 風險與緩解

| 風險 | 緩解 |
|------|------|
| 上游 API 改得快（3.0.0 好新） | 鎖 SHA／精確版本；所有 engine 呼叫集中喺 `createVoxelClient.ts` 同 `voxel-server/src/` 入面；升級要另開任務，跑全套測試 |
| npm 版本同 server commit 嘅協定唔對得上 | C1.3 檢查 `protocol-version.json`；唔對就用 vendor 方式 build（D1） |
| 學校電腦 GPU 弱或者 WebGL2 被封 | 偵測後顯示提示；渲染距離可以調低（`renderRadius` 設定） |
| 校園網絡擋 WebSocket 或者非 443 port | 一律行 `wss://…:443/vx` |
| `raw_update_guard` 未覆蓋其他寫入路徑（例如 method、物理） | 4.7 測試加 5.2 保安腳本；只開放必要 method，其他用 `set_method_guard` 拒絕 |
| WASM／Three.js 增加 bundle 大小 | lazy chunk 加 5.3 預算檢查 |
| 世界損壞 | 每日備份、強制 pre-restore 備份、restore 演練 |

## 5. 假設（Phase 1.1 時確認）
1. Hub 用 Vite + React 18+ + TypeScript；Supabase JS v2。
2. `users` 表有 `role`（`admin`／`class_staff`／學生）同 `username`。
3. 有一部可以長時間運行 Docker 嘅 VM 同一個 domain 用嚟做 TLS。
4. 同時在線人數 ≤ 30（一班）；人數再多要另外做容量評估。
