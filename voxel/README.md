# Learning Community voxel server

Docker Compose stack for `lc-voxel-server` (Route B) and a Caddy reverse proxy.

Caddy is the only process published on the host. It serves `/vx/*`, strips that prefix, and proxies HTTP and WebSocket to `voxel-server:4000`. The game server stores the `lc-mvp` world on the `voxel-data` volume and daily snapshots on the separate `voxel-backups` volume. Supabase remains the source of truth for accounts, roles, and coins. This stack does not run a shop, trades, or voice.

Upstream voxelize git revision: `016e4e74a3d73f7bd5dc007010c2da963f083ea7` (pinned in `voxel-server/Cargo.toml`).

Image pins: `rust:1.100-bookworm` build, `debian:bookworm-slim` runtime, `caddy:2.11.9-alpine`.

## Environment

Copy `voxel/.env.example` to `voxel/.env` to override the Compose defaults. Compose reads `voxel/.env` for interpolation. The file is gitignored.

| Variable | Who reads it | Purpose |
|---|---|---|
| `VOXEL_PORT` | voxel-server | Listen port inside the container. Default `4000`. |
| `VOXEL_BIND_ADDR` | voxel-server | Listen IP. Default in the image is `127.0.0.1`. Compose sets `0.0.0.0` so Caddy can connect. Do not publish this port on the host. |
| `VOXEL_JOIN_SECRET` | voxel-server | Public join secret. Default `dev`. This is not an authentication secret. |
| `VOXEL_TRANSPORT_SECRET` | voxel-server | Required for the release image (32+ random bytes). |
| `VOXEL_TICKET_PUBLIC_KEY` | voxel-server | Legacy single-key name. Prefer `VOXEL_TICKET_PUBLIC_KEYS`. Private key never belongs here. |
| `VOXEL_TICKET_PUBLIC_KEYS` | voxel-server | Comma-separated Ed25519 public keys keyed by `kid` (`kid:-----BEGIN PUBLIC KEY-----\\n…\\n-----END PUBLIC KEY-----`). Required for ticket auth. Generate with `node scripts/gen-voxel-keys.mjs`. |
| `VOXEL_ALLOWED_ORIGINS` | Caddy + voxel-server | Comma or space separated browser `Origin` values. A request that sends `Origin` and is not in this list gets `403`. `http://localhost` and `https://localhost` also match any port on that host (`http://localhost:5173`). Requests with no `Origin` (health checks) are allowed. |
| `VOXEL_DATA_DIR` | voxel-server | Directory under which the world is saved. Default `/data/worlds` (`/data/worlds/lc-mvp` on the `voxel-data` volume). |
| `VOXEL_BACKUP_DIR` | voxel-server | Snapshot root. Default `/backups/daily` on the `voxel-backups` volume. |
| `VOXEL_BACKUP_ENABLED` | voxel-server | `1` (default) or `0`. |
| `VOXEL_BACKUP_RETENTION` | voxel-server | Keep the newest N daily snapshots (default `7`) plus 14/21/30-day anchors. |
| `VOXEL_BACKUP_HOUR` | voxel-server | Daily clock hour in Asia/Hong_Kong (default `3`). |
| `VOXEL_BACKUP_INTERVAL_SECS` | voxel-server | Optional fixed interval that replaces the daily clock. |
| `VOXEL_SITE_ADDRESS` | Caddy | Site address. Default `localhost` (internal HTTPS certificate). Set a public hostname on the VM. `http://localhost` serves plain HTTP on container port 80. |
| `VOXEL_ACME_EMAIL` | Caddy | Let's Encrypt contact when `VOXEL_SITE_ADDRESS` is a public hostname. |
| `VOXEL_HTTPS_PORT` | Compose | Host port mapped to container `443`. Default `443`. |
| `VOXEL_HTTP_PORT` | Compose | Host port mapped to container `80`. Default `80`. |

The release Docker image refuses `VOXEL_DEV_ALLOW_ANON`. Do not set that variable in `voxel/.env` for Compose. Local `cargo run` debug builds may still use anonymous mode on loopback only.

## Ticket keys (Ed25519 / EdDSA)

Ticket auth (Phase 2) uses a short-lived JWS signed with Ed25519. Generate a pair locally:

```bash
node scripts/gen-voxel-keys.mjs
node scripts/gen-voxel-keys.mjs --kid k2026-12
node scripts/gen-voxel-keys.mjs --kid dev-
```

The script prints PEM material to stdout only. It does **not** write secrets into the repository.

| Material | Where it lives | Must not |
|---|---|---|
| Private key (`VOXEL_TICKET_PRIVATE_KEY`) | Supabase Edge Function secrets for `voxelize-ticket` only | Commit to git, put in `voxel/.env`, ship in the SPA, or mount into `voxel-server` |
| Signing kid (`VOXEL_TICKET_KID`) | Same Edge Function secrets | Ship in the SPA |
| Public websocket URL (`VOXEL_WS_URL`) | Edge Function secrets (returned as `wsUrl`) | Point at an origin outside Hub policy |
| Public key(s) (`VOXEL_TICKET_PUBLIC_KEYS`) | `voxel-server` / Compose env (and optionally `voxel/.env`, which is gitignored) | Include the private key |

Entry format for the server env (one or more, comma-separated):

```text
k2026-12:-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA…\n-----END PUBLIC KEY-----
```

Dev kids must start with `dev-`. Production builds reject those kids (Phase 2 S5).

### Key rotation (S13)

1. Generate a new pair (`--kid kYYYY-MM` for production).
2. **Add** the new public entry to `VOXEL_TICKET_PUBLIC_KEYS` (keep the old entry). Redeploy / restart `voxel-server` so both kids verify.
3. Switch the Edge Function secret `VOXEL_TICKET_PRIVATE_KEY` (and the signing `kid`) to the new private key. Deploy the function.
4. Wait at least **2 minutes** (ticket TTL is 60s; leave headroom for clock skew and in-flight reconnects).
5. Remove the old public entry from `VOXEL_TICKET_PUBLIC_KEYS` and restart the server.

Never remove the old public key before the private key on the Edge Function has been switched and the wait has elapsed.

## Hub SPA / Cloud Run

The Hub SPA stays on Cloud Run (`cloudbuild.yaml` / `npx vite build`). The Hub `Dockerfile` accepts public build-args `VITE_VOXEL_SERVER_URL` and `VITE_VOXEL_JOIN_SECRET`. `cloudbuild.yaml` maps them from trigger substitutions `_VITE_VOXEL_SERVER_URL` (default `/vx`) and `_VITE_VOXEL_JOIN_SECRET` (default `dev`).

For live cutover, set the trigger substitutions to the public Caddy base (for example `https://play.<domain>/vx`) and the same public join secret as `VOXEL_JOIN_SECRET` on the VM. Ticket `wsUrl` from `voxelize-ticket` still takes precedence at connect time. Deploy the Edge Function and apply `supabase/migrations/20261210000000_voxel_sessions.sql` before opening Learning Community to students.

### Supabase Edge Function secrets (`voxelize-ticket`)

Set these with `supabase secrets set` (values never belong in git or in `voxel/.env`):

- `VOXEL_TICKET_PRIVATE_KEY` — Ed25519 private PEM from `node scripts/gen-voxel-keys.mjs` (pair with server public keys).
- `VOXEL_TICKET_KID` — signing kid (must match a `kid:` entry in `VOXEL_TICKET_PUBLIC_KEYS`; production kids must not start with `dev-`).
- `VOXEL_WS_URL` — absolute browser WebSocket URL returned to clients, for example `wss://play.<domain>/vx/ws/`.
- `HUB_ALLOWED_ORIGINS` — Hub browser Origin allowlist for the Edge Function CORS gate, for example `https://learninghub.benedicttsang.uk`.

## Local

From the repository root:

```bash
# Put public keys + transport secret into voxel/.env first (see .env.example).
docker compose -f voxel/docker-compose.yml up -d --build
docker compose -f voxel/docker-compose.yml ps
curl -k https://localhost/vx/health
```

If `443` or `80` is already in use, set `VOXEL_HTTPS_PORT` and `VOXEL_HTTP_PORT` in `voxel/.env` and use that host port:

```bash
curl -k https://localhost:8443/vx/health
```

`https://localhost` uses Caddy's internal certificate. `curl -k` skips verification. A browser will warn until you trust Caddy's local CA (`caddy-data` volume).

Plain HTTP (no TLS), for a local profile that does not need certificates:

```bash
# voxel/.env
VOXEL_SITE_ADDRESS=http://localhost
```

Then `curl http://localhost/vx/health` (or `http://localhost:$VOXEL_HTTP_PORT/vx/health`).

Stop:

```bash
docker compose -f voxel/docker-compose.yml stop
```

`down` removes the containers and keeps the named volumes. `down -v` also deletes world data and backups.

## VM

Minimum size from the plan: 2 vCPU, 4 GB RAM, Docker Engine with the Compose plugin. The Hub SPA stays on its existing host. This VM only runs the voxel server.

1. Install Docker Engine and the Compose plugin. Open host ports 80 and 443 to the VM. Point a DNS name (for example `play.example.com`) at the VM.
2. Clone this repository on the VM.
3. Copy `voxel/.env.example` to `voxel/.env` and set:
   - `VOXEL_SITE_ADDRESS` to the public hostname (no scheme), so Caddy can request a certificate.
   - `VOXEL_ACME_EMAIL` to a real contact address.
   - `VOXEL_ALLOWED_ORIGINS` to the Hub origin only, for example `https://learninghub.benedicttsang.uk`. Do not include `localhost` on a public host.
   - `VOXEL_TRANSPORT_SECRET` to 32+ random bytes.
   - `VOXEL_TICKET_PUBLIC_KEYS` from `node scripts/gen-voxel-keys.mjs` (public half only).
   - `VOXEL_BIND_ADDR=0.0.0.0` and do **not** map container port 4000 onto the host.
   - Leave `VOXEL_DEV_ALLOW_ANON` unset.
4. Start and check:

```bash
docker compose -f voxel/docker-compose.yml up -d --build
docker compose -f voxel/docker-compose.yml ps
curl -fsS https://play.example.com/vx/health
```

World files live in the `voxel-data` volume at `/data` (`VOXEL_DATA_DIR=/data/worlds`). Snapshots live in `voxel-backups` at `/backups/daily`. Fresh named volumes inherit `/data` and `/backups` ownership from the image (uid `10001` / user `voxel`). `caddy-data` and `caddy-config` hold Caddy's certificate storage.

## Backup and restore

The server scheduler writes a timestamped directory under `VOXEL_BACKUP_DIR` (default daily at 03:00 Asia/Hong_Kong). Each snapshot includes the world tree and `<save_dir>/owners/`, plus a `manifest.json` with SHA-256 hashes. Retention keeps the newest `VOXEL_BACKUP_RETENTION` dailies plus one snapshot at least 14, 21, and 30 days old. A failed backup never deletes older snapshots. Pre-restore safety copies are never pruned.

Manual backup (server process stopped or idle is safest):

```bash
docker compose -f voxel/docker-compose.yml exec voxel-server \
  lc-voxel-server --backup-now
```

Restore always takes a pre-restore safety backup first. There is no skip flag.

```bash
# Stop writers first.
docker compose -f voxel/docker-compose.yml stop voxel-server

# From the host, with VOXEL_DATA_DIR / VOXEL_BACKUP_DIR matching the volumes,
# or exec inside the container after mounting the same paths:
scripts/voxel-restore.sh /backups/daily/<snapshot-id>

docker compose -f voxel/docker-compose.yml start voxel-server
```

Non-destructive verification (temp directories only; does not touch Compose volumes):

```bash
npm run test:voxel-deploy
# or: node scripts/voxel-deploy-check.mjs --build
```

That script also asserts Compose / Caddy / Dockerfile / `.env.example` / restore-script invariants without printing secrets.

## Deploy verification checklist (PLAN 5.4 / VX-16)

1. `node scripts/voxel-deploy-check.mjs --build` passes (config + backup/restore drill).
2. `docker compose -f voxel/docker-compose.yml ps` shows `voxel-server` and `caddy` healthy; host port 4000 is not published.
3. `curl -fsS https://<site>/vx/health` succeeds; a browser Origin of `https://learninghub.benedicttsang.uk` is allowed and other Origins are `403`.
4. Cloud Build trigger substitutions `_VITE_VOXEL_SERVER_URL` / `_VITE_VOXEL_JOIN_SECRET` match the public Caddy `/vx` base and VM `VOXEL_JOIN_SECRET`.
5. Edge secrets hold `VOXEL_TICKET_PRIVATE_KEY`, `VOXEL_TICKET_KID`, `VOXEL_WS_URL`, and `HUB_ALLOWED_ORIGINS`; public half is only on the VM as `VOXEL_TICKET_PUBLIC_KEYS`.
6. `voxel_sessions` migration applied; `supabase functions deploy voxelize-ticket` completed.
7. One live `--backup-now` on the `voxel-backups` volume and one restore drill (stop server → `scripts/voxel-restore.sh` → start) have been recorded.

## Logs

```bash
docker compose -f voxel/docker-compose.yml logs -f
docker compose -f voxel/docker-compose.yml logs -f voxel-server
docker compose -f voxel/docker-compose.yml logs -f caddy
```

Caddy access logs are JSON on stdout. The `ticket` query parameter is deleted before the line is written. Confirm with a throwaway value:

```bash
curl -k "https://localhost/vx/health?ticket=not-a-real-ticket"
docker compose -f voxel/docker-compose.yml logs --tail=20 caddy
```

The logged URI must not contain `not-a-real-ticket`.
