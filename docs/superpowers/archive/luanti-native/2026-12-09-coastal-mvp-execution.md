> **ARCHIVED — superseded by docs/superpowers/plans/2026-12-09-voxelize-embed.md**

# Coastal Map MVP 實作 PLAN（含 `luanti/worldgen` 體素化管線）

依據：`docs/superpowers/specs/2026-11-13-luanti-coastal-map-mvp-design.md`（凍結）、`docs/superpowers/plans/2026-11-13-luanti-coastal-map-mvp.md`（Phase 1–7）、`...-acceptance.md`（AT-01～AT-16）、`...-runbook.md`、`luanti/README.md`（Stage 1）。
本 PLAN 不改架構、範圍、擁有權模型、備份政策、mod 政策、認證模型；只將 Phase 1–7 拆成可按次序執行嘅技術步驟，並補上凍結規格冇寫明嘅「點樣做」。
Cursor 逐條任務指令見同資料夾 `Cursor 執行清單.md`。

## 0. 關鍵技術決定（ADR 摘要）
- D1: 地圖寫入方式 = Python 產生「地形 tile 檔」→ 最小 Lua mapgen mod `lh_worldgen`（`mapgen = singlenode`）→ 喺 staging container 用 `core.emerge_area` 預烘焙（pre-bake）成 `map.sqlite`。
  理由：MapBlock 序列化由 Luanti 引擎自己做，跨引擎版本最穩；Python 唔使理 `map.sqlite` 二進制格式／zstd／版本號；世界檔係標準 world，可直接 mount、備份、restore。
  被否決方案：① Python 直接寫 `map.sqlite`（要自己實作 MapBlock v29 序列化，引擎升級有破壞風險）② WorldEdit schematic 匯入（大範圍慢、難重現）③ 直接用 geo-mapgen（可作參考實作，但維護狀態唔穩、功能多過需要）。
- D2: Python 工具鏈 = Python 3.12 + `uv`（lockfile）+ `shapely>=2`、`pyproj`、`rasterio`、`numpy`、`scipy`、`requests`、`pydantic`（config schema）、`typer`（CLI）、`pytest`；可選 `osmium`（pyosmium，讀本地 `.osm.pbf`）。
  理由：全部有 manylinux wheel（`rasterio` 自帶 GDAL），唔使系統裝 GDAL；`uv.lock` 保證可重現。
  被否決方案：`osmnx`／`geopandas`（依賴重、對本管線無必要）；QGIS 手工流程（不可重現）。
- D3: 座標系 = `EPSG:2326`（HK1980 Grid，單位米）；比例 1 node = 1 m（水平、垂直都 1:1，config 可改）。
  理由：香港本地米制投影，冇緯度變形；1:1 令道路／學校／海岸最易認。
  被否決方案：Web Mercator（有變形）；2 m/node（建築物太細）。
- D4: 資料來源：OSM 用 Overpass API（固定 query、回應快取＋sha256），可切換本地 `.osm.pbf`；海岸線用 osmdata.openstreetmap.de 嘅 `land-polygons-split-4326`（成熟、已拼好嘅陸地多邊形）裁切；DEM 首選地政總署 5 m DTM（CSDI 開放數據），備選 Copernicus GLO-30。
  理由：OSM `natural=coastline` 自己拼多邊形易錯；DEM 用本地官方數據最準。
  被否決方案：直接用 coastline way 拼多邊形；SRTM 90 m（太粗）。
- D5: 保護／建造區／擁有權 = 單一最小自訂 mod `lh_build`，覆寫 `core.is_protected`，讀 worldgen 匯出嘅 `lh_zones.json`；擁有者存喺 node metadata `lh_owner`；管理員 bypass 用引擎內建 `protection_bypass` 權限。
  理由：規格三層規則（預設全拒、zone 內可建、per-node 擁有權）＋「無 owner = worldgen node = 不可變」冇成熟 mod 完整做到：`areas` 係 owner-based 區域、無「區外預設拒絕」+ per-node owner；`protector` 係方塊範圍保護。按 Design Principles「冇成熟 mod 滿足先自訂」，記錄評估結果於 `luanti/mods/lh_build/README.md`。
  被否決方案：`areas` + `lh_build` 疊用（兩套保護互相干擾，規格 Risks 已點名）；`protector`。
- D6: Live / release / staging / backup 分離：`LH_DATA_ROOT/{live,releases,staging}` 與 `LH_BACKUP_ROOT`（獨立 volume／磁碟）；所有腳本啟動時 `realpath` 檢查 backup root 唔可以喺 live world 之內。
  理由：對應「backups never solely inside live world」。
  被否決方案：備份放 world 子目錄。
- D7: Promote 新世界 = 走 full restore 流程（先 pre-restore backup → 全量替換），worldgen 本身永遠唔寫 live。
  理由：runbook「Only promote via full restore flow」；AT-15。
  被否決方案：worldgen 直接覆蓋 live。
- D8: 備份：停服務 → `tar --zstd` 整個 world dir → 校驗 → 開返（每日一次、數十秒停機，課後時段）；排程用 compose sidecar `lh-backup`（`python:3.12-slim` + `supercronic`）；retention 由純函數 `select_keep()` 決定，單元測試覆蓋。
  理由：停機快照最簡單、保證 sqlite 一致（`map.sqlite`、`auth.sqlite`、`players.sqlite`、`mod_storage.sqlite` 同一時間點）；sidecar 令部署只靠 compose。
  被否決方案：sqlite online backup（多個 DB 時間點唔一致）；host cron（部署多一個依賴）。
- D9: Lua 自動化測試 = 專用測試 mod `lh_test`，用 headless Luanti 起 server → 執行斷言 → 寫 `test_results.json` → `core.request_shutdown()`；由 `scripts/run_lua_tests.sh` 驅動。
  理由：唔使額外 Lua 測試框架；喺真引擎跑 `is_protected`。
  被否決方案：mineunit（要 mock 大量 API）。

全局安全設定（`minetest.conf`）：`creative_mode = false`（creative 只靠 priv 發）、`enable_tnt = false`、`disable_fire = true`、`enable_damage` 照現狀、`mg_name = singlenode`、`default_privs = `（空，由 `lh_auth` 發）、`secure.http_mods = lh_auth`（不變）。`bucket` 喺 creative 下會造水／岩漿流 → 由 `lh_build` 攔截 zone 外液體流動（見 Phase 5.6）。

## 1. 目標目錄結構
- `luanti/docker-compose.yml`（luanti + lh-backup sidecar）
- `luanti/minetest.conf.example`（加 lh_build / worldgen / 安全設定）
- `luanti/.env.example`（LH_DATA_ROOT, LH_BACKUP_ROOT, LH_BACKUP_TIME, LUANTI_IMAGE …）
- `luanti/README.md`（env、mount、操作指令、三份 MVP 文件連結）
- `luanti/docs/creative-revocation.md`（經濟階段點樣撤 creative，只文件）
- `luanti/data/`（`.gitignore`；`LH_DATA_ROOT` 預設：`data/live/world/`、`data/releases/<tag>/`、`data/staging/<tag>.partial/`）
- `luanti/mods/`（`lh_auth/`、`lh_build/`、`lh_worldgen/`、`lh_test/`）
- `luanti/scripts/`（`lhctl`、`backup.py`、`restore.py`、`retention.py`、`refresh_protection.py`、`paths.py`、`run_lua_tests.sh`）
- `luanti/backup/Dockerfile`（lh-backup sidecar，supercronic）
- `luanti/worldgen/`（`pyproject.toml`、`uv.lock`、`bbox.json`、`filters.yaml`、`zones.manual.json`、`lh_worldgen/`、`tests/`）

Container 內 mount：`./data/live/world → /var/lib/luanti/worlds/coastal`、`./mods → /var/lib/luanti/mods`（唯讀）、`${LH_BACKUP_ROOT} → /backups`（只 mount 入 `lh-backup`，唔 mount 入 luanti container）。

## 2. 按次序執行嘅技術步驟

### Phase 1 — 基建與 Docker（對應 Plan Phase 1）
- 1.1 盤點現況：讀現有 `luanti/docker-compose.yml`、`minetest.conf.example`、`mods/lh_auth/init.lua`、`.gitignore`；記低現用 image tag、game（需要 Minetest Game 提供 `default`／`creative`）、world 路徑。唔改 `lh_auth` 認證流程。
- 1.2 鎖 image 版本：`LUANTI_IMAGE` 寫入 `.env.example`（沿用現有 image，改為固定 tag，例如 `5.x.y`，唔用 `latest`）；Minetest Game 以 git submodule 或 Dockerfile `ADD` 指定 commit。
- 1.3 目錄分離：建立 `data/live/world/.keep`、`data/releases/.keep`、`data/staging/.keep`；`.gitignore` 忽略 `data/**` 除 `.keep`；`LH_BACKUP_ROOT` 預設 `../luanti-backups`（repo 外）。
- 1.4 `scripts/paths.py`：讀 env、`realpath` 解析、斷言 `LH_BACKUP_ROOT` 唔喺 `live/world` 之內亦唔等於佢，否則 exit 2。所有後續腳本 import 佢。
- 1.5 compose：`luanti` service 掛 live world、mods（`lh_auth`、`lh_build`、`lh_worldgen`）、conf；`lh-backup` service 先放 placeholder（Phase 6 完成）；`profiles: [test]` 下另一個 `luanti-test` service 掛 `lh_test` 同臨時 world。`world.mt` 只 `load_mod_lh_auth/lh_build/lh_worldgen = true`。
- 1.6 排除 mod 檢查：`scripts/check_modset.sh` 掃 `mods/` 同 `world.mt`，見到 `technic|mesecons|pipeworks|smartshop|travelnet` 等即 exit 1；加入 CI。
- 1.7 README：env 表（`LUANTI_SERVICE_SECRET`、`LUANTI_SERVER_HOST/PORT`、`LH_DATA_ROOT`、`LH_BACKUP_ROOT`、`LH_BACKUP_TIME`、`TZ=Asia/Hong_Kong`）＋ mount 圖。
驗證：`docker compose config` 通過；`docker compose up -d` 起到；`docker compose exec luanti ls /backups` 應失敗（未 mount）；`check_modset.sh` 通過。

### Phase 2 — 認證與權限同步（對應 Plan Phase 2；auth 合約不變）
- 2.1 讀 `supabase/functions/luanti-auth/index.ts` 現有 role→privileges 映射，抽成純函數 `privilegesForRole(role)`（同一檔或 `privileges.ts`），request／response 形狀一個字都唔改。
- 2.2 映射調整：學生（`can_access_learning_hub`）：`interact, shout, home` + `creative`（過渡）；`class_staff`：現有 + `protection_bypass`；`admin`：現有 + `protection_bypass`（確認已有 `server`／`privs` 等則保留）。
- 2.3 Deno 單元測試 `privileges.test.ts`：三種角色輸出；斷言學生冇 `protection_bypass`／`privs`／`server`；斷言 response schema snapshot 與改動前一致（合約守門）。
- 2.4 `lh_auth` fail-closed（只加防線，唔改流程）：`register_on_prejoinplayer` 如 `core.get_modpath("lh_build")` 為 nil 或 `lh_build.ready ~= true` → 拒絕登入 “Server is not ready. Please try again later.”；如該帳號喺本次登入前未有成功 `auth-sync` 記錄（或 sync 失敗／逾時）→ 拒絕 “Login sync failed. Please generate a new password in Learning Hub.”；`on_joinplayer` 以 sync 結果整套覆蓋 privileges（`core.set_player_privs`），唔保留舊 priv；sync 結果缺失即 kick。
- 2.5 （可選）`LearningCommunityPage.tsx` 加英文文案：“Map: Golden Beach to So Kwun Wat. Build only inside marked build zones. You can only edit blocks you placed.” 只改 JSX 文字。
- 2.6 `luanti/docs/creative-revocation.md`：經濟階段只需喺 `privilegesForRole` 移除 `creative`，`lh_build` 規則不變；列明今階段唔做商店。
驗證：Deno 測試綠；AT-01～AT-04 手測（AT-04：將 `lh_auth.sync_url` 指去錯 URL → 學生被拒，唔會入到 creative）。

### Phase 3 — Worldgen／體素化管線（對應 Plan Phase 3；核心）
管線階段（每階段輸出寫入 `staging/<tag>.partial/<stage>/`，失敗即 exit 非 0，唔掂 live）：
`config → fetch → filter → simplify → rasterize → voxelize(tiles) → zones → bake → validate → release(atomic rename)`
- 3.1 Scaffold：`uv init`、依賴（D2）、`typer` CLI：`lh-worldgen run|fetch|bake|validate|zones`；`pytest` + fixtures。
- 3.2 `bbox.json` + pydantic schema：含 `name`、`crs: "EPSG:2326"`、`bbox_wgs84`、`scale_m_per_node: 1`、`origin: "bbox_center"`、`sea_level_y: 0`、`y_clamp: [-32, 400]`、`locked: false`。數值由人喺 OSM 確認 Golden Beach → So Kwun Wat 海岸帶加短內陸帶後先填，再設 `"locked": true`；`locked` 時 CLI 拒絕 `--bbox` 覆寫。
- 3.3 `fetch.py`：Overpass 固定 query（`[out:json][timeout:180]`，bbox 內 `highway`、`amenity in (school,library,hospital,townhall,police,fire_station,community_centre)`、`leisure=park`、`office=government`、`waterway`、`natural=water|beach`、相關 `building`），重試 3 次指數退避，存 `cache/osm-<sha256>.json`，支援 `--offline` 同 `--pbf`；下載並快取 `land-polygons-split-4326`，只讀與 bbox 相交 shard；讀本地 DEM GeoTIFF（`inputs/dem/*.tif`），`rasterio.merge` + 重投影到 EPSG:2326、1 m、bilinear；每個輸入記 sha256 → `inputs.lock.json`。
- 3.4 `filter.py`（規則寫喺 `filters.yaml`）：保留學校、圖書館、政府、醫院、公園、主要道路（`motorway…tertiary`、`residential` 可設定）、海岸、河流；排除 `landuse=residential` 屋苑、大部分 `shop`／`commercial`／私人 `building`。輸出 GeoJSON（EPSG:2326），每 feature 帶 `class`。
- 3.5 `simplify.py`：`shapely.simplify(tolerance=0.5*scale)`、`make_valid`、裁切 bbox；道路按 `filters.yaml` 寬度表 `buffer`。
- 3.6 `raster.py`：建立對齊網格（`rasterio.transform.from_origin`）；`height[z,x]`（int16）；`land[z,x]` 與海底深度 `-(2 + min(6, dist_to_coast/20))`；`cls[z,x]`（uint8）按優先次序 rasterize（water > road_major > road_minor > public_building > park > beach > grass），道路用 `all_touched=True` 同 5×5 中位數高度平滑；`bld_h[z,x]`。
- 3.7 `voxelize.py → tiles.py`：切成 80×80 node tile，每 tile 輸出 `tiles/<tx>_<tz>.bin`（header magic `LHT1`、版本、尺寸 + int16 height + uint8 cls + uint8 bld_h，little-endian）及 `tiles/index.json`（含 `class→node` 對照表，Lua 側唔 hard-code）。
- 3.8 `mods/lh_worldgen`（Lua，≈150 行）：`singlenode` mapgen；`register_on_generated` 用 `VoxelManip` 讀 `<worldpath>/lh_tiles`（LRU 快取 16 tiles），填 stone、表層 cls、sea water、空心公共建築外殼、bbox 外 air、邊界外 1 格 `lh_worldgen:barrier`；註冊 `/mapversion` 讀 `lh_version.json`。
- 3.9 `bake.py`：建 `staging/<tag>.partial/world/`（寫 `world.mt`、複製 tiles 到 `world/lh_tiles/`）；`docker run --rm` 掛 staging world 跑 `emerge_area`，完成寫 `world/lh_bake_done.json` 並 `request_shutdown()`；逾時（預設 60 分鐘）或 exit≠0 視為失敗。
- 3.10 `validate.py`：檢查 `lh_bake_done.json`、`map.sqlite` blocks 行數 ≥ 預期 × 0.98、抽樣比較陸／海像素比例（±2%）、`zones.json` schema 與 build zone 對公共 feature／道路／水零重疊。
- 3.11 `version.py`：tag = `cm-<YYYYMMDD>-<git short sha>-<bbox sha256 前 8>`；輸出 `version.json` 與 `world/lh_version.json`。
- 3.12 `release`（原子）：`os.rename(staging/<tag>.partial, releases/<tag>)` + `releases/<tag>.tar.zst` + `.sha256`；失敗保留 `.partial` 與 `error.log`，按階段 exit 10/20/30/40/50/60；嚴禁任何寫入 `live/` 嘅程式碼，加 pytest 守門。
- 3.13 單一鎖：`flock data/.worldgen.lock`。
- 3.14 測試：500×500 m 合成 DEM + 手寫 Overpass JSON fixtures；filter、raster、tile round-trip、斷網 exit 10 且 live 未改（AT-15）。
- 3.15 首個 artifact：用鎖定 bbox 跑一次，喺 staging 測試 server 確認海岸與主要道路可認，記錄 tag。

### Phase 4 — 保護與建造區（對應 Plan Phase 4）
- 4.1 `zones.py`：候選 = 陸地 ∧ 非公共 feature ∧ 非道路／水（各向外 buffer 3 m）∧ 坡度 < 閾值（`filters.yaml`）；形態學 opening + 最大內接矩形貪心分解成 AABB（≥16×16、上限 N 塊），y = `[min_ground-5, max_ground+40]`，輸出 `zones.json`。
- 4.2 `zones.manual.json`：條目需 `"manual": true`、`id`、`note`；合併時 manual 優先、id 唯一；與 public 重疊則警告但保留。
- 4.3 `scripts/refresh_protection.py`：合併 generated + manual → 驗證 → 寫 `live/world/lh_zones.json.tmp` → `fsync` → 舊檔 rename 成 `lh_zones.json.prev` → 原子 rename 正式檔；失敗刪 tmp 並保留舊檔（AT-16）；唔碰 `map.sqlite`。
- 4.4 熱重載：`lh_build` 每 30 s 查 `lh_zones.json` mtime，壞 JSON 保留舊版＋log error；提供 `/lh_zones_reload`（需 `server` priv）。
- 4.5 區域查詢：64×64 2D bucket 索引，`in_build_zone(pos)` O(1)。
- 4.6 （可選）`/lh_zones_show` 管理員邊界顯示與學生 HUD “In build zone”。

### Phase 5 — 擁有權執行（對應 Plan Phase 5）
- 5.1 `mods/lh_build/README.md` 記錄 `areas`、`protector` 評估結果（D5）。
- 5.2 覆寫 `core.is_protected`（保留 `old_is_protected` 鏈）：`protection_bypass` 走舊鏈；zone 外拒 “Protected”；可放置 air/liquid 走舊鏈；無 owner（worldgen）拒 “Protected”；非物主拒 “Not your block”；`register_on_protection_violation` 每秒最多一次英文提示。
- 5.3 `register_on_placenode` 寫 `lh_owner`；nil／fake placer 拒絕並移除 node。
- 5.4 Zone 內無主 worldgen 地面不可挖，只可喺上面起。
- 5.5 隱藏 `group:falling_node` 於 creative 物品欄，並喺 `on_placenode` 拒絕學生放置 falling node。
- 5.6 攔截 `bucket` zone 外放置，並用 `register_on_liquid_transformed` 移除流出 zone 外嘅液體；`enable_tnt=false`。
- 5.7 僅於 zones 載入成功後設 `lh_build.ready = true`。
- 5.8 `lh_test` 自動化測試（D9）：覆蓋 AT-05～AT-10 及壞 JSON 保留舊版。

### Phase 6 — 備份與還原（對應 Plan Phase 6）
- 6.1 `scripts/backup.py --kind daily|pre-restore`：檢查可用空間 ≥ live world × 1.5 → 停 luanti（`docker stop -t 30`）→ `tar --zstd` → sha256 + `tar -t` 校驗 → 原子 rename 到 `/backups/<kind>/`（附 `.sha256`、`.json`）→ `finally` 必定重啟 luanti。
- 6.2 失敗寫 `/backups/ALERT-<ts>.txt`、可選 POST `LH_ALERT_WEBHOOK`，絕不刪舊備份（AT-11）。
- 6.3 `retention.py`：純函數 `select_keep(snapshots, today, frozen)` 保留最近 7 日 daily + 14/21/30 日（容忍 ±1 日） + `frozen/` + 最近 30 日 `pre-restore/`；`lhctl prune --dry-run` 預設只列，`--apply` 先刪；`lhctl freeze <file>` 移入 `frozen/`（AT-14）。
- 6.4 `backup/Dockerfile`（`python:3.12-slim` + `docker-cli` + `supercronic`），crontab `${LH_BACKUP_TIME}` 跑 `backup.py --kind daily && retention.py --apply`，`TZ=Asia/Hong_Kong`。
- 6.5 `scripts/restore.py <source>`：驗 sha256 → 必做 pre-restore backup（失敗即 abort，AT-12）→ 停 luanti → 解壓到 `live/world.restore-tmp/`（release 時一併寫 `lh_zones.json`）→ 原子 swap `live/world.old-<ts>` → 啟動並 healthcheck（失敗自動回滾，AT-13）→ 成功刪 `world.old-<ts>`。
- 6.6 `lhctl promote <tag>` = `restore.py release:<tag>`（D7）。
- 6.7 README 加入 backup／restore／prune／freeze 指令表。

### Phase 7 — 部署與驗收（對應 Plan Phase 7）
- 7.1 部署前檢查：`check_modset.sh`、`paths.py --check`、`docker compose config`、Deno／pytest／Lua 測試全綠。
- 7.2 `lhctl promote <首個 tag>` → `refresh-protection` → 起服務。
- 7.3 1 管理員 + 學生 A／B 跑 AT-01～AT-16，記錄到 `docs/superpowers/plans/2026-11-13-luanti-coastal-map-mvp-acceptance.md` 或 `luanti/acceptance-results/<date>.md`。
- 7.4 只修違反凍結規格嘅缺陷；README 連結三份文件；更新 `.agent/codebase_manifest.md` 階段順序。

## 3. 邊界守則（每個 Cursor 任務都要附上）
- 唔改 `mint-join`／`auth-sync`／`record-login` 嘅 request／response、路由、secret 驗證；只改 `auth-sync` 返回嘅 privilege 清單內容。
- 唔整瀏覽器 voxel client；Hub React 唔跑任何 worldgen。
- 唔整 Hub 商店、金幣扣減、inventory grant、`luanti_plots`、Supabase plot 表。
- 唔裝 Technic／Mesecons／Pipeworks／SmartShop／Travelnet 等。
- worldgen 唔寫 live world；restore 冇 pre-restore backup 唔准行。
- UI 文字只用英文；新 Python 依賴入 `uv.lock`；新 Lua 代碼保持最少。

## 4. 風險與緩解
- DEM 授權／下載方式變動：DEM 只作本地輸入檔，README 寫來源；備選 Copernicus GLO-30。
- Overpass 限流：快取 + `--offline` + pbf 備選。
- 1:1 比例世界太大導致 bake 慢：bbox 約 4×2 km 級別可接受；`scale_m_per_node` 可調；bake 可喺 cpu 機器跑。
- `is_protected` 被其他 mod 繞過：MVP mod 集極細（MTG + 3 個自訂 mod）；`lh_test` 覆蓋主要工具。
- 自動建造區位置唔理想：`zones.manual.json` + refresh（唔洗世界）。
- 停機備份影響上課：排程喺非上課時間；停機數十秒。

## 5. 假設（需要喺 Phase 1.1 確認）
1. 現有 Docker image 用 Minetest Game（有 `default`、`creative`、`bucket`）；如唔係，Phase 1.2 補上並鎖 commit。
2. Stage 1 `auth-sync` 已能返回逐用戶 privileges 陣列，`lh_auth` 會套用；如 privilege 係 `lh_auth` 本地決定，則改喺 `lh_auth` 嘅映射表，同樣唔改合約。
3. 「管理員／老師」= Hub `admin` 同 `class_staff`。
4. bbox 實數、DEM 來源檔由操作者喺 Phase 3.2／3.3 確認後提交。
