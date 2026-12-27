#!/usr/bin/env node
/**
 * PLAN 5.4 — deployment configuration verification + backup/restore drill.
 *
 * Static checks (no secrets printed):
 *   - voxel/docker-compose.yml does not publish :4000; mounts data + backups
 *   - Dockerfile HEALTHCHECK, non-root user, release binary
 *   - Caddyfile strips /vx and redacts ticket from access logs
 *   - .env.example documents required vars without private-key material
 *   - scripts/voxel-restore.sh refuses skip flags and delegates to --restore
 *   - Hub .env.example documents VITE_VOXEL_* placeholders
 *
 * Drill (temp dirs only; never touches live volumes):
 *   seed world + owners/ → --backup-now → mutate save → --restore
 *   → assert world/owners restored and pre-restore safety backup exists
 *
 * Usage:
 *   node scripts/voxel-deploy-check.mjs
 *   node scripts/voxel-deploy-check.mjs --config-only
 *   node scripts/voxel-deploy-check.mjs --bin path/to/lc-voxel-server
 *   node scripts/voxel-deploy-check.mjs --build
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

/** @typedef {'PASS'|'FAIL'|'SKIP'} Status */

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  /** @type {Record<string, string|boolean>} */
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function usage() {
  console.error(`Usage: node scripts/voxel-deploy-check.mjs [options]

Options:
  --config-only   Skip the backup/restore drill
  --build         cargo build --locked the voxel-server binary before the drill
  --bin <path>    Path to lc-voxel-server (default: voxel-server/target/debug|release)
`);
}

/**
 * @param {Status} status
 * @param {string} id
 * @param {string} detail
 */
function line(status, id, detail) {
  console.log(`${status.padEnd(4)} ${id} — ${detail}`);
}

/**
 * @param {string} rel
 */
function readRepo(rel) {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

/**
 * @returns {{ ok: boolean, failures: number }}
 */
function checkConfig() {
  let failures = 0;

  /** @param {boolean} cond @param {string} id @param {string} okMsg @param {string} failMsg */
  const assert = (cond, id, okMsg, failMsg) => {
    if (cond) line('PASS', id, okMsg);
    else {
      failures += 1;
      line('FAIL', id, failMsg);
    }
  };

  const compose = readRepo('voxel/docker-compose.yml');
  assert(
    !/ports:\s*\n\s*-\s*["']?4000/.test(compose) && !/"4000:4000"/.test(compose),
    'compose-no-publish-4000',
    'voxel-server exposes 4000 internally only',
    'docker-compose must not publish host port 4000',
  );
  assert(
    /expose:\s*\n\s*-\s*"4000"/.test(compose),
    'compose-expose-4000',
    'voxel-server exposes 4000 to the compose network',
    'voxel-server should expose "4000" for Caddy',
  );
  assert(
    compose.includes('voxel-data:/data') && compose.includes('voxel-backups:/backups'),
    'compose-volumes',
    'voxel-server mounts voxel-data and voxel-backups',
    'voxel-server must mount voxel-data:/data and voxel-backups:/backups',
  );
  assert(
    /VOXEL_BACKUP_DIR:\s*"\$\{VOXEL_BACKUP_DIR:-\/backups\/daily\}"/.test(compose),
    'compose-backup-dir',
    'VOXEL_BACKUP_DIR defaults to /backups/daily',
    'VOXEL_BACKUP_DIR must default to /backups/daily on the backups volume',
  );
  assert(
    !/VOXEL_DEV_ALLOW_ANON:/.test(compose),
    'compose-no-anon-default',
    'release Compose stack does not inject VOXEL_DEV_ALLOW_ANON',
    'do not set VOXEL_DEV_ALLOW_ANON in docker-compose (release binary refuses it)',
  );
  assert(
    /VOXEL_TICKET_PUBLIC_KEYS:/.test(compose) && /VOXEL_TRANSPORT_SECRET:/.test(compose),
    'compose-ticket-env',
    'Compose wires ticket public keys and transport secret',
    'Compose must pass VOXEL_TICKET_PUBLIC_KEYS and VOXEL_TRANSPORT_SECRET',
  );
  assert(
    /condition:\s*service_healthy/.test(compose),
    'compose-caddy-waits-healthy',
    'Caddy waits for voxel-server healthcheck',
    'Caddy depends_on should use condition: service_healthy',
  );

  const dockerfile = readRepo('voxel/Dockerfile');
  assert(
    /HEALTHCHECK/.test(dockerfile) && /\/health/.test(dockerfile),
    'dockerfile-healthcheck',
    'Dockerfile HEALTHCHECK probes /health',
    'Dockerfile must HEALTHCHECK GET /health',
  );
  assert(
    /useradd[\s\S]*voxel/.test(dockerfile) && /USER voxel/.test(dockerfile),
    'dockerfile-nonroot',
    'runtime image runs as non-root user voxel',
    'Dockerfile must create and USER voxel',
  );
  assert(
    /mkdir[\s\S]*\/backups/.test(dockerfile) &&
      /chown[\s\S]*\/backups/.test(dockerfile),
    'dockerfile-backups-owned',
    'runtime image pre-creates /backups owned by voxel for named-volume seed',
    'Dockerfile must mkdir and chown /backups so voxel-backups inherits write access',
  );
  assert(
    /cargo build --release --locked/.test(dockerfile),
    'dockerfile-release-locked',
    'image builds lc-voxel-server --release --locked',
    'Dockerfile must cargo build --release --locked',
  );

  const caddy = readRepo('voxel/Caddyfile');
  assert(
    /uri strip_prefix \/vx/.test(caddy) && /handle \/vx\/\*/.test(caddy),
    'caddy-strip-vx',
    'Caddy strips /vx before proxying',
    'Caddyfile must strip_prefix /vx on /vx/*',
  );
  assert(
    /delete ticket/.test(caddy),
    'caddy-redact-ticket',
    'Caddy access logs delete the ticket query parameter',
    'Caddyfile must filter request>uri query delete ticket',
  );
  assert(
    /read_body 0s/.test(caddy) && /write 0s/.test(caddy),
    'caddy-long-lived',
    'Caddy disables body/write timeouts for WebSocket longevity',
    'Caddyfile should set read_body/write/idle timeouts to 0s',
  );

  const envExample = readRepo('voxel/.env.example');
  for (const key of [
    'VOXEL_TRANSPORT_SECRET',
    'VOXEL_TICKET_PUBLIC_KEYS',
    'VOXEL_ALLOWED_ORIGINS',
    'VOXEL_BACKUP_DIR',
    'VOXEL_BACKUP_RETENTION',
    'VOXEL_SITE_ADDRESS',
  ]) {
    assert(
      envExample.includes(key),
      `env-example-${key}`,
      `${key} documented in voxel/.env.example`,
      `voxel/.env.example must document ${key}`,
    );
  }
  assert(
    !/BEGIN PRIVATE KEY/.test(envExample) && !/VOXEL_TICKET_PRIVATE_KEY\s*=\s*\S+/.test(envExample),
    'env-example-no-private-key',
    'voxel/.env.example has no private key material',
    'voxel/.env.example must not contain private keys',
  );
  assert(
    /Do NOT set VOXEL_DEV_ALLOW_ANON/.test(envExample),
    'env-example-anon-warning',
    'anon mode warning present for release Compose',
    'voxel/.env.example should warn against VOXEL_DEV_ALLOW_ANON for Compose',
  );

  const hubEnv = readRepo('.env.example');
  assert(
    /VITE_VOXEL_SERVER_URL/.test(hubEnv) && /VITE_VOXEL_JOIN_SECRET/.test(hubEnv),
    'hub-env-voxel-placeholders',
    'Hub .env.example documents VITE_VOXEL_* placeholders',
    'root .env.example must document VITE_VOXEL_SERVER_URL and VITE_VOXEL_JOIN_SECRET',
  );
  assert(
    /never here|Edge secrets|private key stays/i.test(hubEnv),
    'hub-env-no-private-key-guidance',
    'Hub .env.example points ticket private key at Edge secrets',
    'root .env.example must say the ticket private key stays in Edge secrets',
  );

  const restoreSh = readRepo('scripts/voxel-restore.sh');
  assert(
    /refusing flag/.test(restoreSh) && /pre-restore/.test(restoreSh),
    'restore-script-no-skip',
    'voxel-restore.sh refuses skip flags and requires pre-restore backup',
    'scripts/voxel-restore.sh must refuse skip flags',
  );
  assert(
    /--restore/.test(restoreSh) && /VOXEL_RESTORE_BIN|lc-voxel-server/.test(restoreSh),
    'restore-script-delegates',
    'voxel-restore.sh delegates to lc-voxel-server --restore',
    'scripts/voxel-restore.sh must exec lc-voxel-server --restore',
  );

  const ticketFn = join(REPO_ROOT, 'supabase/functions/voxelize-ticket/index.ts');
  assert(
    existsSync(ticketFn),
    'edge-voxelize-ticket',
    'supabase/functions/voxelize-ticket is present',
    'missing supabase/functions/voxelize-ticket',
  );

  const migration = join(
    REPO_ROOT,
    'supabase/migrations/20261210000000_voxel_sessions.sql',
  );
  assert(
    existsSync(migration),
    'migration-voxel-sessions',
    'voxel_sessions migration is present',
    'missing supabase/migrations/20261210000000_voxel_sessions.sql',
  );

  // Scan deploy docs for accidental private PEM blobs (not public keys).
  // Build the needle at runtime so this source file does not contain a full PEM header.
  const privatePemNeedle = ['BEGIN', 'PRIVATE', 'KEY'].join(' ');
  const scanTargets = [
    'voxel/.env.example',
    'voxel/README.md',
    'voxel/docker-compose.yml',
    'scripts/voxel-restore.sh',
  ];
  let leaked = false;
  for (const rel of scanTargets) {
    const body = readRepo(rel);
    if (body.includes(privatePemNeedle) || body.includes('BEGIN RSA PRIVATE KEY')) {
      leaked = true;
      line('FAIL', 'no-committed-private-pem', `private PEM found in ${rel}`);
      failures += 1;
      break;
    }
  }
  if (!leaked) {
    line('PASS', 'no-committed-private-pem', 'deploy files contain no private PEM blobs');
  }

  return { ok: failures === 0, failures };
}

/**
 * @param {string} bin
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} env
 */
function runBin(bin, args, env) {
  const result = spawnSync(bin, args, {
    env: { ...process.env, ...env },
    encoding: 'utf8',
    windowsHide: true,
  });
  return result;
}

/**
 * @param {Record<string, string|boolean>} args
 */
function resolveBin(args) {
  if (typeof args.bin === 'string' && args.bin) {
    const abs = resolve(String(args.bin));
    if (!existsSync(abs)) {
      throw new Error(`--bin not found: ${abs}`);
    }
    return abs;
  }
  const release = join(REPO_ROOT, 'voxel-server/target/release/lc-voxel-server.exe');
  const releaseUnix = join(REPO_ROOT, 'voxel-server/target/release/lc-voxel-server');
  const debug = join(REPO_ROOT, 'voxel-server/target/debug/lc-voxel-server.exe');
  const debugUnix = join(REPO_ROOT, 'voxel-server/target/debug/lc-voxel-server');
  for (const candidate of [release, releaseUnix, debug, debugUnix]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * @param {Record<string, string|boolean>} args
 */
function ensureBin(args) {
  let bin = resolveBin(args);
  if (bin && !args.build) return bin;

  const shouldBuild = args.build || !bin;
  if (!shouldBuild) return bin;

  // Prefer a fresh debug build for the offline drill. An older release binary
  // (without --backup-now/--restore) would ignore CLI flags and fall through
  // into Config::from_env, which then fails on missing ticket keys.
  console.log('Building lc-voxel-server (cargo build --locked)…');
  const build = spawnSync(
    'cargo',
    ['build', '--locked'],
    {
      cwd: join(REPO_ROOT, 'voxel-server'),
      encoding: 'utf8',
      stdio: 'inherit',
      windowsHide: true,
      shell: process.platform === 'win32',
    },
  );
  if (build.status !== 0) {
    throw new Error('cargo build --locked failed');
  }
  const debugWin = join(REPO_ROOT, 'voxel-server/target/debug/lc-voxel-server.exe');
  const debugUnix = join(REPO_ROOT, 'voxel-server/target/debug/lc-voxel-server');
  for (const candidate of [debugWin, debugUnix]) {
    if (existsSync(candidate)) return candidate;
  }
  bin = resolveBin({ ...args, build: false });
  if (!bin) {
    throw new Error('lc-voxel-server binary missing after cargo build');
  }
  return bin;
}

/**
 * @param {string} bin
 */
function runDrill(bin) {
  const root = mkdtempSync(join(tmpdir(), 'lc-voxel-deploy-drill-'));
  const dataDir = join(root, 'worlds');
  const saveDir = join(dataDir, 'lc-mvp');
  const backupDir = join(root, 'backups', 'daily');
  const ownersDir = join(saveDir, 'owners');

  try {
    mkdirSync(ownersDir, { recursive: true });
    mkdirSync(backupDir, { recursive: true });
    writeFileSync(join(saveDir, 'terrain.bin'), 'terrain-v1');
    writeFileSync(join(ownersDir, '0_0.bin'), 'owner-v1');
    writeFileSync(join(saveDir, 'chunks-marker.txt'), 'chunk-meta');

    const env = {
      VOXEL_DATA_DIR: dataDir,
      VOXEL_BACKUP_DIR: backupDir,
      VOXEL_BACKUP_ENABLED: '1',
      VOXEL_BACKUP_RETENTION: '7',
    };

    const backup = runBin(bin, ['--backup-now'], env);
    if (backup.status !== 0) {
      line(
        'FAIL',
        'drill-backup-now',
        `backup-now exited ${backup.status}: ${(backup.stderr || backup.stdout || '').trim()}`,
      );
      return false;
    }
    const snapshots = readdirSync(backupDir).filter((name) => {
      const path = join(backupDir, name);
      try {
        return (
          !name.startsWith('.') &&
          existsSync(join(path, 'manifest.json')) &&
          existsSync(join(path, 'world'))
        );
      } catch {
        return false;
      }
    });
    if (snapshots.length !== 1) {
      line('FAIL', 'drill-backup-now', `expected 1 snapshot, found ${snapshots.length}`);
      return false;
    }
    const snapshotId = snapshots[0];
    const snapshotPath = join(backupDir, snapshotId);
    const worldBackup = join(snapshotPath, 'world');
    if (
      readFileSync(join(worldBackup, 'terrain.bin'), 'utf8') !== 'terrain-v1' ||
      readFileSync(join(worldBackup, 'owners', '0_0.bin'), 'utf8') !== 'owner-v1'
    ) {
      line('FAIL', 'drill-backup-now', 'snapshot world/owners content mismatch');
      return false;
    }
    line('PASS', 'drill-backup-now', `snapshot ${snapshotId} includes world and owners/`);

    writeFileSync(join(saveDir, 'terrain.bin'), 'terrain-v2-live');
    writeFileSync(join(ownersDir, '0_0.bin'), 'owner-v2-live');
    writeFileSync(join(saveDir, 'extra-live.bin'), 'only-on-live');

    const restore = runBin(bin, ['--restore', snapshotPath], env);
    if (restore.status !== 0) {
      line(
        'FAIL',
        'drill-restore',
        `restore exited ${restore.status}: ${(restore.stderr || restore.stdout || '').trim()}`,
      );
      return false;
    }

    const terrain = readFileSync(join(saveDir, 'terrain.bin'), 'utf8');
    const owner = readFileSync(join(ownersDir, '0_0.bin'), 'utf8');
    if (terrain !== 'terrain-v1' || owner !== 'owner-v1') {
      line(
        'FAIL',
        'drill-restore',
        `live world not restored (terrain=${JSON.stringify(terrain)}, owner=${JSON.stringify(owner)})`,
      );
      return false;
    }
    if (existsSync(join(saveDir, 'extra-live.bin'))) {
      line('FAIL', 'drill-restore', 'live-only file survived restore');
      return false;
    }

    const safety = readdirSync(backupDir).filter((name) => name.startsWith('pre-restore-'));
    if (safety.length < 1) {
      line('FAIL', 'drill-pre-restore', 'missing pre-restore safety backup');
      return false;
    }
    const safetyWorld = join(backupDir, safety[0], 'world');
    if (
      readFileSync(join(safetyWorld, 'terrain.bin'), 'utf8') !== 'terrain-v2-live' ||
      readFileSync(join(safetyWorld, 'owners', '0_0.bin'), 'utf8') !== 'owner-v2-live'
    ) {
      line('FAIL', 'drill-pre-restore', 'safety backup did not capture pre-restore live world');
      return false;
    }

    line(
      'PASS',
      'drill-restore',
      `restored world+owners from ${snapshotId}; safety ${safety[0]} preserved live copy`,
    );
    line('PASS', 'drill-pre-restore', 'mandatory pre-restore safety backup verified');
    return true;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || args.h) {
    usage();
    process.exit(0);
  }

  console.log('PLAN 5.4 voxel deploy check');
  console.log(`repo: ${REPO_ROOT}`);

  const config = checkConfig();
  let drillOk = true;

  if (args['config-only']) {
    line('SKIP', 'drill', 'skipped (--config-only)');
  } else {
    try {
      const bin = ensureBin(args);
      console.log(`binary: ${bin}`);
      drillOk = runDrill(bin);
    } catch (err) {
      drillOk = false;
      line('FAIL', 'drill', err instanceof Error ? err.message : String(err));
    }
  }

  const ok = config.ok && drillOk;
  console.log(ok ? '\nRESULT: PASS' : '\nRESULT: FAIL');
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
