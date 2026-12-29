# Voxelize Learning Community — Acceptance Checklist (VX-01–VX-16)

> **PLAN 5.5 / C5.5.** Route B acceptance for embedding voxelize (`016e4e74a3d73f7bd5dc007010c2da963f083ea7`, `three@0.187.0`) on `LearningCommunityPage`.  
> Specs: `docs/superpowers/plans/2026-12-09-voxelize-embed.md`, `docs/voxel/phase2-auth-security.md`, `docs/voxel/phase4-world-rules.md`.  
> Status date: **2026-12-11**. Re-run the verification commands below after material changes and update Pass/Fail + evidence.

**Overall:** Automated gates for auth, unit/world rules, security, E2E harness, bundle/load budgets, and deploy/restore drills are in repo and CI-wired where noted. VX-16 cutover prep (Compose/Caddy/Edge/Cloud Build alignment + operator runbook) is ready; live production VM evidence (public TLS, Edge secrets applied, live backup/restore on persistent volumes) remains an ops sign-off step and is not claimed as fully exercised against a public host in this document.

## How to verify (commands)

| Suite | Command | Covers |
|-------|---------|--------|
| Frontend voxel unit | `npx vitest run src/voxel` | Client session, zones HUD, dispose, denied toast, blocks |
| Page gate unit | `npx vitest run src/test/pages/LearningCommunityPage.test.tsx` | Access gate copy + roles |
| Ticket service unit | `npx vitest run src/test/services/voxelTicketService.test.ts` | Edge invoke / error mapping |
| Server unit/integration | `cd voxel-server && cargo test --locked -- --test-threads=1` | Auth, guard, ownership, chat, commands, audit, backup |
| Security (PLAN 5.2) | `npm run test:voxel-security` | Live missing/forged/expired/reuse ticket, Origin, client_id, transport, log redaction |
| E2E (PLAN 5.1) | `npm run test:voxel-e2e` | Playwright Chromium + SwiftShader harness |
| Perf / bundle (PLAN 5.3) | `npx vite build` then `npm run test:voxel-perf` | Multi-client load + voxel-* gzip ≤ 3 MB |
| Deploy / restore (PLAN 5.4) | `npm run test:voxel-deploy` | Compose/Caddy/env invariants + temp-dir backup→restore drill |
| SPA build | `npx vite build` | Lazy voxel chunk; Hub Dockerfile path |
| Luanti guard | `node scripts/check-no-luanti.mjs` | No new Luanti/Minetest outside archive whitelist |

CI: `.github/workflows/voxelize-ci.yml` runs no-luanti, voxel-server (fmt/clippy/test + deploy check), voxel-security, and frontend (`npx vite build` + vitest + scoped `src/voxel` tsc).

---

## Checklist

### Auth / ticket security

#### VX-01 — Missing ticket rejected
| | |
|--|--|
| **Criteria** | WebSocket upgrade without `ticket` is rejected (`missing_ticket`). Release builds never fall back to `permissive_session_auth`. |
| **Verify** | `npm run test:voxel-security` (check “missing ticket”); `cargo test` auth unit tests in `voxel-server`. |
| **Status** | **Pass** |
| **Evidence** | Security script asserts missing ticket → reject. Release Compose does not inject `VOXEL_DEV_ALLOW_ANON` (`scripts/voxel-deploy-check.mjs` / `voxel/docker-compose.yml`). Phase 2 S1–S9 enforced in server startup. |

#### VX-02 — Forged, wrong-claim, or expired ticket rejected
| | |
|--|--|
| **Criteria** | Tickets with bad signature, wrong `aud`/`iss`/`world`/`role`, unknown `kid`, or `exp` beyond ±30s leeway are rejected (`invalid_ticket` / `expired_ticket` / `unknown_key` / `malformed_ticket`). |
| **Verify** | `npm run test:voxel-security` (forged/wrong aud/world + expired); `cargo test` authenticator cases. |
| **Status** | **Pass** |
| **Evidence** | PLAN 5.2 script checks 2–3 cover forged/wrong aud/world and expired tickets against a spawned release binary. |

#### VX-03 — Ticket `jti` single-use (replay rejected)
| | |
|--|--|
| **Criteria** | First use of a valid `jti` accepts; immediate reuse rejects (`ticket_reused`). Cache fail-closed when full (`server_busy`). |
| **Verify** | `npm run test:voxel-security` (reuse check); `cargo test` jti cache tests. |
| **Status** | **Pass** |
| **Evidence** | Security check “reused jti”; server unit coverage including fail-closed-when-full. |

#### VX-04 — Wrong Origin blocked; ticket not logged
| | |
|--|--|
| **Criteria** | Disallowed Origin cannot complete join (Caddy 403 and/or server Origin policy). Access logs must not retain raw `ticket=` query values. |
| **Verify** | `npm run test:voxel-security` (Origin + Caddy ticket redaction); review `voxel/Caddyfile` (`delete ticket`). |
| **Status** | **Pass** |
| **Evidence** | Full `--local --spawn-server` security run includes Origin 403 and Caddy log redaction PASS. Deploy check asserts Caddy redacts ticket. |

#### VX-05 — Forged `client_id` ignored; identity from ticket
| | |
|--|--|
| **Criteria** | Session identity is `u_<sub>` / ticket `name` / claims from the verified ticket. Query `client_id` must not impersonate another user. |
| **Verify** | `npm run test:voxel-security` (forged client_id + valid ticket → accepted as `u_<sub>`); auth unit tests. |
| **Status** | **Pass** |
| **Evidence** | Security check 6; Phase 2 §2.2 Accept path documented and implemented in `voxel-server` authenticator. |

#### VX-06 — Transport secret required; anon only in explicit debug
| | |
|--|--|
| **Criteria** | Connections without a valid `transport_secret` are rejected. `VOXEL_DEV_ALLOW_ANON` is debug-only; release refuses it. Join secret is treated as public. |
| **Verify** | `npm run test:voxel-security` (transport check); release binary refuse-anon; deploy check `compose-no-anon-default`. |
| **Status** | **Pass** |
| **Evidence** | Security check 7; Dockerfile `cargo build --release --locked`; Compose omits anon env. |

### Learning Community access gating

#### VX-07 — Page + ticket gate: signed in AND (`can_access_learning_hub` OR `admin` OR `class_staff`)
| | |
|--|--|
| **Criteria** | UI blocks signed-out and no-access students; allows students with flag, `admin`, and `class_staff`. Edge Function `voxelize-ticket` enforces the same gate (401/403). English copy only. |
| **Verify** | `npx vitest run src/test/pages/LearningCommunityPage.test.tsx`; `npm run test:voxel-e2e` (`e2e/voxel/access-gate.spec.ts`); Deno/Edge tests for ticket if available. |
| **Status** | **Pass** |
| **Evidence** | `LearningCommunityPage.tsx` `canAccess` logic; page unit tests; Playwright access-gate suite for signed-out / no-access / student / staff / admin → `ready`. |

### World / zone / ownership / chat / command / audit / backup

#### VX-08 — Zones enforced (build / spawn / protected)
| | |
|--|--|
| **Criteria** | Students may place only inside `kind=build` AABBs (inclusive), subject to height limits. Spawn/protected/default → deny with `outside_zone` / `protected`. Zones reload validates non-overlap. |
| **Verify** | `cd voxel-server && cargo test` (`zones`, `guard`); E2E deny toast path; client `src/voxel/zones.test.ts`. |
| **Status** | **Pass** |
| **Evidence** | `voxel-server` zones + guard tests; Phase 4 §2; E2E `peers-blocks.spec.ts` exercises outside-zone deny toast. |

#### VX-09 — Ownership + block whitelist
| | |
|--|--|
| **Criteria** | Student place on air in build zone records owner; break/replace only own blocks; worldgen/unowned → `protected`; other player → `not_owner`; admin/staff override (barrier admin-only). Rate limit ≤20 writes/s. Ownership persists under `owners/`. |
| **Verify** | `cargo test` (`guard`, `ownership`); shared `blocks.json` consistency tests; E2E peer/block suite. |
| **Status** | **Pass** |
| **Evidence** | PLAN 4.7-style guard tests in `guard.rs` / `ownership.rs`; `blocks.test.ts`; E2E ownership deny toast path. |

#### VX-10 — Chat guard
| | |
|--|--|
| **Criteria** | Only authenticated sessions; length ≤200; filter file rules; student rate limit; blocked messages use English notices. |
| **Verify** | `cargo test` in `voxel-server/src/chat.rs`. |
| **Status** | **Pass** |
| **Evidence** | Chat unit tests cover filter, length, rate, unauthenticated drop. |

#### VX-11 — Admin / staff commands
| | |
|--|--|
| **Criteria** | `/kick`, `/tp`, `/zones reload`, `/save` respect role matrix (Phase 4 §4). Students get `Unknown command.` without leaking command list. Kick uses close code 4002. |
| **Verify** | `cargo test` in `voxel-server/src/commands.rs`; E2E replaced/kick UI paths where applicable. |
| **Status** | **Pass** |
| **Evidence** | Commands module tests; Phase 2 close-code UI (`replaced` / `kicked`) covered in client session tests and E2E reconnect suite. |

#### VX-12 — Audit logging (no secrets)
| | |
|--|--|
| **Criteria** | Server emits JSON audit events (`admin_command`, overrides, zones reload, chat_blocked ids, ownership failures) without ticket/JWT/secret material. Edge writes `admin_audit_log` on ticket issue (`voxel_ticket_issued`) and `voxel_sessions` rows. |
| **Verify** | `cargo test` (`audit.rs`); review Edge Function + migration `20261210000000_voxel_sessions.sql`; security log-redaction check. |
| **Status** | **Pass** |
| **Evidence** | Audit unit tests; ticket function + migration present (deploy check); Caddy/security redaction PASSes. |

#### VX-13 — Backup retention + restore safety
| | |
|--|--|
| **Criteria** | Daily backup of world + `owners/` with retention policy; backup failure must not delete old snapshots to free space. Restore requires pre-restore safety backup; atomic replace; rollback on failure (`scripts/voxel-restore.sh` / `--restore`). |
| **Verify** | `npm run test:voxel-deploy` (temp-dir drill); `cargo test` backup / `backup_workflow_tests`. |
| **Status** | **Pass** |
| **Evidence** | Deploy check runs backup-now → mutate → restore with mandatory pre-restore safety and verifies world + `owners/`. Backup retention pure-function tests in `backup.rs`. |

### E2E

#### VX-14 — Playwright Learning Community E2E
| | |
|--|--|
| **Criteria** | Headless Chromium with SwiftShader/ANGLE flags. Cover: access gate + `ready`; two peers visible; zone/ownership deny toasts; reconnect / session replace; leave page disposes WS/WebGL/workers cleanly. |
| **Verify** | `npm run test:voxel-e2e` (`playwright.voxel.config.ts`, `e2e/voxel/*`). |
| **Status** | **Pass** (suite implemented and runnable; re-run after UI/auth changes) |
| **Evidence** | `access-gate.spec.ts`, `peers-blocks.spec.ts`, `reconnect-dispose.spec.ts` + `scripts/voxel-e2e-serve.mjs` ephemeral ticket/server stack. Script: `test:voxel-e2e` in `package.json`. |

### Performance / bundle budgets

#### VX-15 — Bundle budget, load health, classroom capacity targets
| | |
|--|--|
| **Criteria** | Lazy `dist/assets/voxel-*` total ≤ **3 MB gzip**; main entry must not contain `@voxelize` / `three`. Headless load: configurable N clients (CI ~24, classroom 30) connect without unexpected disconnects/panics; tick age healthy via `/health`; server RSS **&lt; 1.5 GB**. Product targets (manual/device): spawn ≥45 FPS on mid-tier laptop iGPU; ticket→`ready` ≤8s — record when measured on real hardware. |
| **Verify** | `npx vite build` then `npm run test:voxel-perf` (`scripts/voxel-load-test.mjs --ci` includes spawn + bundle). |
| **Status** | **Pass** (automated bundle + load gate); **Partial** for human FPS / cold-start on school hardware |
| **Evidence** | C5.3 run recorded ~627 KiB gzip voxel-* and clean main entry; CI-friendly load (e.g. 24 clients) with tick age ms-scale and RSS far under 1.5 GB. Re-run `test:voxel-perf` to refresh numbers after dependency bumps. |

### Deployment / restore readiness

#### VX-16 — Compose / Caddy / secrets / Edge / restore drill
| | |
|--|--|
| **Criteria** | `voxel/docker-compose.yml` exposes 4000 only internally; mounts `voxel-data` + `voxel-backups`; wires ticket public keys, transport secret, origins; Caddy strips `/vx`, long-lived WS, redacts ticket. Hub `.env.example` documents `VITE_VOXEL_*` and keeps private key in Edge secrets. Hub `Dockerfile` / `cloudbuild.yaml` accept `VITE_VOXEL_*` via `_VITE_VOXEL_*` substitutions. `voxelize-ticket` reads `VOXEL_TICKET_PRIVATE_KEY`, `VOXEL_TICKET_KID`, `VOXEL_WS_URL`, `HUB_ALLOWED_ORIGINS`. `voxel_sessions` migration present. Image seeds `/data` and `/backups` for non-root named-volume writes. Non-destructive backup/restore drill succeeds. Ops still applies real TLS, Supabase secrets, Edge deploy, Cloud Build substitutions, and a live backup/restore on the VM per `voxel/README.md`. |
| **Verify** | `npm run test:voxel-deploy`; follow `voxel/README.md` VM + Edge + Cloud Build cutover steps; `npx vite build` / Cloud Build for Hub SPA artifact. |
| **Status** | **Pass** (config + automated drill + cutover prep alignment 2026-12-11); **Partial** until live public-host `/health`, WSS TLS, Edge secrets, and volume backup/restore evidence are recorded |
| **Evidence** | Inspected `voxel/docker-compose.yml`, `voxel/Caddyfile`, `voxel/caddy-entrypoint.sh`, `voxel/.env.example`, `voxel/README.md`, `supabase/functions/voxelize-ticket/index.ts`, `cloudbuild.yaml`. Fixed image seed for `/backups` ownership; wired Hub `VITE_VOXEL_*` build-args/substitutions; documented Edge `HUB_ALLOWED_ORIGINS`. `scripts/voxel-deploy-check.mjs` asserts Compose/Caddy/env/Edge + `/backups` seed. Live sign-off still requires operator run of the README VX-16 checklist on the VM. |

---

## Summary matrix

| ID | Area | Status |
|----|------|--------|
| VX-01 | Missing ticket | Pass |
| VX-02 | Forged / expired ticket | Pass |
| VX-03 | jti replay | Pass |
| VX-04 | Origin + log redaction | Pass |
| VX-05 | client_id ignore | Pass |
| VX-06 | Transport / no anon release | Pass |
| VX-07 | LearningCommunity access gate | Pass |
| VX-08 | Zones | Pass |
| VX-09 | Ownership / blocks | Pass |
| VX-10 | Chat | Pass |
| VX-11 | Commands | Pass |
| VX-12 | Audit | Pass |
| VX-13 | Backup / restore safety | Pass |
| VX-14 | Playwright E2E | Pass |
| VX-15 | Perf / bundle | Pass (auto) / Partial (device FPS) |
| VX-16 | Deploy readiness | Pass (auto + cutover prep) / Partial (live VM evidence) |

## C5.5 verification log

Recorded **2026-12-11** when this acceptance file was written (PLAN 5.5 / C5.5):

| Command | Result |
|---------|--------|
| `npx vitest run src/voxel` | **Pass** — 8 files, 41 tests, exit 0 (~2.8s) |
| `npm run test:voxel-security` | **Pass** — all 8 checks (missing/forged/expired/replay ticket, Origin 403, forged `client_id` → `u_<sub>`, transport secret, Caddy ticket redaction), exit 0 |
| `npm run test:voxel-deploy` | **Pass** — config asserts + temp-dir backup→restore with pre-restore safety; exit 0 (after ensuring `--build` uses the fresh debug binary for offline CLI) |
| `npx vite build` (alternate SPA gate) | **Pass** — exit 0; lazy `voxel-*.js` ~2.58 MB raw / **645.37 kB gzip** (under 3 MB budget) |

Also fixed in this pass: `scripts/voxel-deploy-check.mjs` so `--build` selects `target/debug/lc-voxel-server` (the profile `cargo build --locked` just produced) instead of an older `target/release` binary that lacked `--backup-now` and fell through into release `Config::from_env`.

### VX-16 cutover prep log (2026-12-11)

Step 2 live-deployment cutover preparation (config alignment only; no public-host evidence claimed):

| Check | Result |
|-------|--------|
| `node scripts/voxel-deploy-check.mjs --config-only` | **Pass** — includes new `dockerfile-backups-owned` assert |
| Compose / Caddy / ticket pairing | Aligned: internal `:4000`, `/vx` strip + WS timeouts + ticket log redaction, Hub origin allowlist via `VOXEL_ALLOWED_ORIGINS`, Edge private key + `HUB_ALLOWED_ORIGINS` / `VOXEL_WS_URL` |
| Hub Cloud Build `VITE_VOXEL_*` | **Fixed** — root `Dockerfile` ARG/ENV + `cloudbuild.yaml` substitutions `_VITE_VOXEL_SERVER_URL` / `_VITE_VOXEL_JOIN_SECRET` |
| Volume seed | **Fixed** — `voxel/Dockerfile` pre-creates `/data/worlds` and `/backups/daily` owned by `voxel` (uid 10001) so fresh named volumes inherit write access |
| Live VM `/health` + backup/restore | **Pending operator** — follow `voxel/README.md` VX-16 checklist; keep VX-16 Partial until recorded |
