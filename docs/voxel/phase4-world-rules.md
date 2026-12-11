# Phase 4 細化規格：方塊表、區域、權限與聊天／指令

> 對應 PLAN D4、D5、Phase 4（4.1–4.5）同 Cursor C4.1–C4.3。只係規格，未改過任何程式碼。
> 所有畀玩家睇嘅文字一律用英文。

---

## 1. 方塊對照表（`blocks.json` 嘅唯一來源）

ID `0` 保留畀 `air`，係 engine 嘅預設值，唔列入白名單。ID 一經發佈**就唔可以改**，因為世界存檔入面記低嘅係 ID；新方塊只可以加喺後面。

| id | name | 顯示名（英文） | 學生可放置 | 學生可破壞 | 管理員／老師 | 顏色／用途 |
|----|------|----------------|:--:|:--:|:--:|------|
| 1 | `dirt` | Dirt | ✅ | 只限自己放嘅 | ✅ 全部 | `#7a5230` 泥土、基礎填充 |
| 2 | `grass` | Grass | ✅ | 只限自己放嘅 | ✅ | `#5fa83a` 草地；同時係世界生成地表 |
| 3 | `stone` | Stone | ✅ | 只限自己放嘅 | ✅ | `#8a8a8a` 結構、地基 |
| 4 | `cobblestone` | Cobblestone | ✅ | 只限自己放嘅 | ✅ | `#6e6e6e` 牆、路 |
| 5 | `planks` | Wooden Planks | ✅ | 只限自己放嘅 | ✅ | `#b88a4a` 木屋、地板 |
| 6 | `glass` | Glass | ✅ | 只限自己放嘅 | ✅ | 透明（`isTransparent: true`）窗 |
| 7 | `brick` | Brick | ✅ | 只限自己放嘅 | ✅ | `#a0432b` 建築外牆 |
| 8 | `sand` | Sand | ✅ | 只限自己放嘅 | ✅ | `#e3d28f` 沙灘、裝飾（MVP 冇重力掉落） |
| 9 | `wool_red` | Red Wool | ✅ | 只限自己放嘅 | ✅ | `#d23c3c` 標誌、像素畫 |
| 10 | `wool_blue` | Blue Wool | ✅ | 只限自己放嘅 | ✅ | `#3c6ad2` 同上 |
| 11 | `wool_yellow` | Yellow Wool | ✅ | 只限自己放嘅 | ✅ | `#e6c832` 同上 |
| 12 | `wool_white` | White Wool | ✅ | 只限自己放嘅 | ✅ | `#f0f0f0` 同上 |
| 100 | `barrier` | Barrier | ❌ | ❌ | ✅ 只限 admin（`class_staff` ❌） | 半透明紅格（只喺 admin debug 模式顯示），世界邊界、封路 |

世界生成用、唔畀玩家放嘅方塊（ID 50–59，只喺 server 端 registry，**唔出喺**學生方塊欄）：

| id | name | 用途 | 學生 | 管理員 |
|----|------|------|------|------|
| 50 | `water` | 湖、河（不可固體碰撞） | ❌ 放／破 | ✅ |
| 51 | `log` | 樹幹 | ❌ | ✅ |
| 52 | `leaves` | 樹葉（透明） | ❌ | ✅ |
| 53 | `plaza_tile` | Spawn 廣場地磚 | ❌ | ✅ |
| 54–57 | `zone_floor_a`..`zone_floor_d` | 建造區 A–D 地面色（`#f4a261`、`#2a9d8f`、`#e9c46a`、`#8ab4f8`） | ❌ 破（可以喺上面放） | ✅ |
| 58 | `sign` | Spawn 告示牌 | ❌ | ✅ |

### `blocks.json` 格式

```json
{
  "schema": 1,
  "blocks": [
    { "id": 1, "name": "dirt", "label": "Dirt", "color": "#7a5230",
      "studentPlace": true, "studentBreak": "own", "adminOnly": false,
      "transparent": false, "hotbar": 1 },
    { "id": 100, "name": "barrier", "label": "Barrier", "color": "#ff000040",
      "studentPlace": false, "studentBreak": "never", "adminOnly": true, "staffAllowed": false,
      "transparent": true, "hotbar": null },
    { "id": 54, "name": "zone_floor_a", "label": "Build Zone A floor", "color": "#f4a261",
      "studentPlace": false, "studentBreak": "never", "adminOnly": false, "worldgen": true,
      "transparent": false, "hotbar": null }
  ]
}
```

- `studentBreak`：`"own"`（只可以拆自己放嘅）或者 `"never"`。
- `hotbar`：1–9 對應鍵盤數字鍵。第 10–12 個方塊用滑鼠滾輪喺方塊欄翻頁揀。
- **一致性檢查**：Rust `build.rs` 同前端 Vitest 都要讀同一份 `shared/voxel/blocks.json`。如果 ID 重複、名稱重複，或者 ID 1–12 唔係 `studentPlace: true`，build 就失敗。

---

## 2. 區域：`zones.json`

路徑：`voxel-server/config/zones.json`（server 權威）。前端用 `GET /vx/lc/zones`（唯讀 JSON，或者由 `lc:zones` method 推送）攞一份副本，**只用嚟顯示**。

```json
{
  "schema": 1,
  "world": "lc-mvp",
  "updatedAt": "2026-12-09T00:00:00+08:00",
  "defaultKind": "protected",
  "zones": [
    { "id": "spawn",   "kind": "spawn",     "label": "Spawn Plaza",  "min": [-24, 0, -24],  "max": [23, 63, 23] },
    { "id": "build-a", "kind": "build",     "label": "Build Zone A", "min": [40, 1, -24],   "max": [87, 48, 23],  "floor": "zone_floor_a", "maxHeight": 48 },
    { "id": "build-b", "kind": "build",     "label": "Build Zone B", "min": [-88, 1, -24],  "max": [-41, 48, 23], "floor": "zone_floor_b", "maxHeight": 48 },
    { "id": "build-c", "kind": "build",     "label": "Build Zone C", "min": [-24, 1, 40],   "max": [23, 48, 87],  "floor": "zone_floor_c", "maxHeight": 48 },
    { "id": "build-d", "kind": "build",     "label": "Build Zone D", "min": [-24, 1, -88],  "max": [23, 48, -41], "floor": "zone_floor_d", "maxHeight": 48 },
    { "id": "lake",    "kind": "protected", "label": "Lake",         "min": [100, -8, 100], "max": [160, 20, 160] }
  ]
}
```

**規則**
- `min`／`max` 都**包含**喺範圍內（inclusive），用世界方塊座標 `[x, y, z]`。
- 一粒方塊位置如果唔屬於任何 `build` 區，就當係 `protected`（`defaultKind`）。
- 載入時要驗證：`build` 區之間唔可以重疊；`build` 區唔可以同 `spawn` 重疊；`min ≤ max`；全部要喺世界邊界之內。驗證失敗就**保留舊版本**，同埋 log `zones_reload_failed`。
- 查詢方式：`zoneAt(x, y, z) -> Option<&Zone>`。區域少過 50 個就逐個 AABB 比對，夠快。

### 邊界與跨界處理

| 情況 | 處理 |
|------|------|
| 玩家**企喺**建造區邊界外，對準區內位置放方塊 | **以目標方塊位置判斷**，唔理玩家企喺邊。目標喺區內 → 容許（放置距離由 engine 限制，約 8 格） |
| 玩家企喺區內，對準區外位置放方塊 | 目標喺區外 → 拒絕，回 `Outside build zone` |
| 一個 `Update` 訊息入面有多粒方塊，部分喺區內、部分喺區外 | **逐粒判斷**：區內嘅照樣落地，區外嘅過濾走，每粒被拒嘅都發一個 `lc:denied`（同一個訊息只發一次 toast，用第一個原因） |
| 目標高過 `maxHeight` | 拒絕，回 `Build height limit reached` |
| 喺 `zone_floor_*` 地面上放方塊 | 容許（目標格係 air）；想拆地面 → 拒絕，回 `Protected` |
| 管理員改咗 `zones.json` 之後，有學生方塊變咗喺區外 | 方塊同擁有權照樣保留；學生**唔可以再改**（區外一律拒絕），由管理員清理 |
| 玩家行出世界邊界 | `barrier` 擋住；engine 有界世界本身唔會生成區外 chunk |

### `OwnershipStore` 寫入或者儲存失敗

| 失敗點 | 處理 | 玩家見到 |
|--------|------|----------|
| 記憶體寫入擁有權失敗（理論上唔會；例如 owner 索引用晒，上限 65 535 人） | **整粒方塊唔准落地**（guard 回傳時過濾走），log `ownership_write_failed` | `Could not save your block. Please try again.` |
| 寫入磁碟失敗（`owners/<cx>_<cz>.bin` I/O 錯誤） | 記憶體內資料保留；標記為 dirty，下次 flush 再試，最多重試 5 次，每次相隔 10 秒；仍然失敗就 log `ownership_flush_failed`（`level=error`），同埋將 `/health` 嘅 `ownership_ok` 設做 `false`。**chunk 照樣存**，但喺 restore 文件註明：擁有權檔可能落後 | 冇提示（server 問題由營運處理） |
| 持續失敗超過 5 分鐘 | 進入**唯讀保護模式**：學生所有方塊寫入都拒絕，直至 flush 成功 | `Building is paused for maintenance.` |
| 啟動時擁有權檔壞咗 | 嗰個 chunk 嘅擁有權當作「冇 owner」（即係學生唔可以拆，**fail-closed**），log `ownership_load_failed {chunk}`，等管理員由備份還原 | 拆方塊時見到 `Protected` |

### `lc:denied` 提示文字（英文，全部集中喺 `shared/voxel/messages.json`）

| reason code | 文字 |
|-------------|------|
| `protected` | `Protected` |
| `not_owner` | `Not your block` |
| `outside_zone` | `Outside build zone` |
| `height_limit` | `Build height limit reached` |
| `block_not_allowed` | `You can't use this block` |
| `rate_limited` | `Slow down a little` |
| `ownership_error` | `Could not save your block. Please try again.` |
| `maintenance` | `Building is paused for maintenance.` |

訊息格式：`{ "type": "lc:denied", "pos": [x, y, z], "code": "not_owner", "message": "Not your block" }`。前端收到之後做兩件事：還原 `pos` 嘅本地預測方塊；同一個 code 1 秒內只出一次 toast。

### 權限判斷次序（`raw_update_guard`，逐粒寫入）

1. 讀 `SessionIdentities[client_id].claims.role`；冇 claims → 拒絕（`protected`），連 log 都唔使寫。
2. 唯讀保護模式開咗，而角色唔係 admin／staff → `maintenance`。
3. 速率限制（每個 client 每秒最多 20 粒，令牌桶）→ `rate_limited`。
4. 新方塊 ID：唔喺 registry → 丟棄；`adminOnly` 而角色唔係 admin → `block_not_allowed`；學生而且 `studentPlace == false` → `block_not_allowed`。
5. 角色係 `admin`，或者係 `class_staff` 而方塊唔係 `barrier` → 容許；寫 audit。
6. 學生：`zoneAt(pos)` 唔係 `build` → `outside_zone`；`y > maxHeight` → `height_limit`。
7. 舊方塊係 air，新方塊唔係 air（**放置**）→ 容許，`OwnershipStore.set(pos, sub)`。
8. 舊方塊唔係 air（**破壞或者替換**）：owner 冇 → `protected`；owner ≠ sub → `not_owner`；owner == sub → 容許。破壞（新方塊係 air）就清走 owner；替換就保留 owner。

---

## 3. 聊天過濾

檔案：`voxel-server/config/chat-filter.txt`，UTF-8，一行一條規則，`#` 開頭係註解。

```text
# 完整字詞（大小寫唔分，按字詞邊界 match）
badword
# 子字串（前綴 ~）：只要出現就 match
~examplebadsubstring
# 正則表達式（前綴 re:）；只限管理員維護，啟動時 compile 失敗就成條略過並 log
re:(?i)\bf+u+c+k+\b
```

- 處理：match 到嘅部分換成同長度 `*`；**整句唔會丟棄**。如果 match 到嘅規則有 `!block` 後綴（例如 `slur!block`），整句丟棄，並私訊發送者 `Message not sent: please keep chat kind.`
- 其他限制：長度 ≤ 200 字（超出部分截斷）；同一個人每 2 秒最多 1 句，超出 → `You're sending messages too fast.`；冇驗證嘅 session 一律丟棄。
- 用 `/zones reload` 嘅同一個機制重新載入（`/chatfilter reload`，只限 admin），唔使重啟 server。
- 唔過濾 admin 嘅系統訊息。

## 4. 管理指令

指令經 voxelize 嘅指令處理器，以 `/` 開頭；**唔經** chat guard。

| 指令 | 權限 | 參數 | 效果 | 成功回覆 | 錯誤 |
|------|------|------|------|----------|------|
| `/kick <name> [reason…]` | `admin`、`class_staff` | `name`：玩家顯示名（ticket 嘅 `name`）；`reason` 可選，≤ 100 字 | 斷開該玩家連線，佢會見到 `You were removed from the world by a teacher.`（加 reason） | `Kicked <name>.` | `Player not found.`；唔可以 kick 自己；`class_staff` 唔可以 kick `admin` → `Not allowed.` |
| `/tp <name>` | `admin`、`class_staff` | 傳送自己去該玩家身邊 | — | `Teleported to <name>.` | `Player not found.` |
| `/tp <name> <x> <y> <z>` | `admin`、`class_staff` | 將該玩家傳送去座標（整數，要喺世界邊界之內） | — | `Teleported <name> to x y z.` | `Invalid coordinates.` |
| `/zones reload` | 只限 `admin` | — | 重新讀 `zones.json`，驗證通過先替換，然後推送 `lc:zones` 畀所有 client | `Zones reloaded (N zones).` | `Zones reload failed: <reason>. Keeping previous zones.` |
| `/save` | 只限 `admin`（亦可由 backup transport 用 `transport_secret` 觸發） | — | 即時 flush chunk 同 `OwnershipStore` | `World saved (chunks: N, owners: M).` | `Save failed: <reason>.` |

學生打任何管理指令 → `Unknown command.`（唔透露指令存在）。

### 審計 log（stdout，一行一個 JSON，由 Docker log driver 收集）

```json
{"ts":"2026-12-09T15:04:05.123+08:00","event":"admin_command","command":"kick","actor_sub":"6f1c…","actor_name":"ms_chan","actor_role":"class_staff","target_name":"stu_b","args":{"reason":"griefing"},"result":"ok","world":"lc-mvp"}
```

- `result`：`ok`、`denied`、`not_found` 或者 `error`；`error` 時另外加 `"error": "<message>"`。
- 同一個格式亦用喺：`block_admin_override`（管理員拆或者改學生方塊；每個 client 每 10 秒合併成一條，附 `count` 同 `positions` 前 20 個）、`zones_reload`、`ownership_flush_failed`、`chat_blocked`（只記 rule id，**唔記**原句）。
- **唔寫入 Supabase**（MVP 唔做 server → Supabase 回寫）；之後可以由 log 收集器轉入 `admin_audit_log`（見文件 4 對接位）。
- Log 入面唔可以出現 ticket、JWT 或者任何 secret。
