#!/usr/bin/env node
/**
 * PLAN 5.2 / Phase 2 C2.4 — fail-closed security checks against lc-voxel-server.
 *
 * Asserts:
 *   1. Missing ticket → rejected
 *   2. Forged / wrong aud / wrong world ticket → rejected
 *   3. Expired ticket (beyond 30s leeway) → rejected
 *   4. Reused jti → first OK, second rejected
 *   5. Wrong Origin (Caddy or origin-checked endpoint) → 403
 *   6. Forged client_id + valid ticket → accepted as u_<sub>
 *   7. Transport without valid transport_secret → rejected
 *
 * Ticket sources:
 *   --private-key / VOXEL_TEST_PRIVATE_KEY  mint locally (Ed25519 PEM)
 *   ephemeral key pair in --local mode (script can --spawn-server)
 *   --ticket-url + --jwt                     live voxelize-ticket Edge Function
 *
 * Usage examples:
 *   node scripts/voxel-security-check.mjs --local --spawn-server
 *   node scripts/voxel-security-check.mjs --ws-url ws://127.0.0.1:4000 \
 *     --private-key "$env:VOXEL_TEST_PRIVATE_KEY" --kid k-test
 *   node scripts/voxel-security-check.mjs --ws-url wss://localhost:8443/vx \
 *     --caddy-url https://localhost:8443 --private-key ... --kid ...
 */
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { importPKCS8, SignJWT } from 'jose';
import WebSocket from 'ws';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const EXPECTED_ISS = 'lh-hub';
const EXPECTED_AUD = 'lc-voxel';
const EXPECTED_WORLD = 'lc-mvp';
const LEEWAY_SECS = 30;
const DEFAULT_JOIN_SECRET = 'dev';
const DEFAULT_WS = 'ws://127.0.0.1:4000';
/** Non-localhost so release builds accept VOXEL_ALLOWED_ORIGINS. */
const DEFAULT_ALLOWED_ORIGIN = 'https://hub.seccheck.test';

/** @typedef {'PASS'|'FAIL'|'SKIP'} CheckStatus */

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

function envOr(args, flag, envName, fallback = undefined) {
  if (args[flag] !== undefined && args[flag] !== true) return String(args[flag]);
  if (process.env[envName]) return process.env[envName];
  return fallback;
}

function usageAndExit(code = 1) {
  console.error(`Usage: node scripts/voxel-security-check.mjs [options]

Options:
  --ws-url <url>              WebSocket base (default ${DEFAULT_WS} or VOXEL_WS_URL)
  --join-secret <s>           Join secret query param (default ${DEFAULT_JOIN_SECRET})
  --transport-secret <s>      Expected transport secret (for positive/negative transport checks)
  --private-key <pem|path>    Ed25519 PKCS8 PEM (or VOXEL_TEST_PRIVATE_KEY)
  --kid <kid>                 Ticket kid (or VOXEL_TEST_KID; default seccheck)
  --ticket-url <url>          voxelize-ticket Edge Function URL
  --jwt <token>               Hub Supabase JWT for --ticket-url
  --caddy-url <url>           Caddy public base (VOXEL_CADDY_URL); enables Origin + log redaction
  --allowed-origin <origin>   Origin allowlisted on server/Caddy (default ${DEFAULT_ALLOWED_ORIGIN})
  --local                     Generate ephemeral Ed25519 keys for minting
  --spawn-server              Start lc-voxel-server with matching public key (+ Caddy sidecar if Docker)
  --no-spawn-caddy            With --spawn-server, skip the temporary Caddy Origin proxy
  --caddy-port <n>            Host port for spawned Caddy (default 18088)
  --server-bin <path>         Override server binary path
  --server-port <n>           Port when spawning (default 4100)
  --help                      Show this help
`);
  process.exit(code);
}

/**
 * @param {string} label
 * @param {CheckStatus} status
 * @param {string} [detail]
 */
function report(label, status, detail = '') {
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`${status}  ${label}${suffix}`);
  return status === 'PASS' || status === 'SKIP';
}

function pemOneLine(pem) {
  return String(pem).trim().replace(/\r?\n/g, '\\n');
}

function normalizePem(raw) {
  let s = String(raw).trim();
  if (s.includes('\\n') && !s.includes('\n')) {
    s = s.replace(/\\n/g, '\n');
  }
  return s;
}

async function loadPrivateKeyPem(raw) {
  const text = normalizePem(raw);
  if (text.includes('BEGIN PRIVATE KEY')) return text;
  // Treat as path
  const { readFile } = await import('node:fs/promises');
  return normalizePem(await readFile(text, 'utf8'));
}

function generateEphemeralKeys(kid) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  return {
    kid,
    privatePem,
    publicPem,
    publicEnvEntry: `${kid}:${pemOneLine(publicPem)}`,
  };
}

/**
 * @param {object} opts
 * @param {import('jose').KeyLike|Uint8Array} opts.key
 * @param {string} opts.kid
 * @param {object} [opts.claims]
 * @param {number} [opts.expOffsetSec]
 * @param {string} [opts.aud]
 * @param {string} [opts.world]
 * @param {boolean} [opts.omitJti]
 * @param {boolean} [opts.wrongAlg]
 */
async function mintTicket({
  key,
  kid,
  claims = {},
  expOffsetSec = 60,
  aud = EXPECTED_AUD,
  world = EXPECTED_WORLD,
  jti = randomUUID(),
}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: claims.sub ?? '3b0f0000-0000-4000-8000-00000000sec1',
    name: claims.name ?? 'sec_check',
    role: claims.role ?? 'student',
    world,
  };
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: 'EdDSA', kid })
    .setIssuer(EXPECTED_ISS)
    .setAudience(aud)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + expOffsetSec)
    .setJti(jti);
  return {
    ticket: await jwt.sign(key),
    sub: payload.sub,
    jti,
    expectedClientId: `u_${payload.sub}`,
  };
}

/**
 * Mint a compact JWS with a different key (forged signature) but valid-looking payload.
 */
async function mintForgedSignatureTicket(kid) {
  const other = generateEphemeralKeys('other-key');
  const key = await importPKCS8(other.privatePem, 'EdDSA');
  // Keep kid matching the server key so rejection is on signature, not unknown_key.
  return mintTicket({ key, kid, jti: randomUUID() });
}

/**
 * Fetch a ticket from the Edge Function.
 * @param {string} ticketUrl
 * @param {string} jwt
 * @param {string} [origin]
 */
async function fetchLiveTicket(ticketUrl, jwt, origin) {
  const headers = {
    Authorization: `Bearer ${jwt}`,
    'Content-Type': 'application/json',
  };
  if (origin) headers.Origin = origin;
  const res = await fetch(ticketUrl, { method: 'POST', headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`ticket-url HTTP ${res.status}: ${JSON.stringify(body)}`);
  }
  if (!body.ticket) throw new Error('ticket-url response missing ticket');
  return body;
}

/**
 * Attempt a WebSocket upgrade; resolve with outcome (never throws).
 * @param {string} url
 * @param {object} [opts]
 * @param {Record<string,string>} [opts.headers]
 * @param {number} [opts.timeoutMs]
 */
function tryWs(url, { headers = {}, timeoutMs = 8000, keepOpen = false } = {}) {
  return new Promise((resolveOutcome) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      // Keep the socket only for successful open + keepOpen (caller closes it).
      if (!(result.ok && keepOpen)) {
        try {
          ws.terminate();
        } catch {
          /* ignore */
        }
      }
      resolveOutcome(result);
    };

    const ws = new WebSocket(url, {
      headers,
      rejectUnauthorized: false,
      handshakeTimeout: timeoutMs,
    });

    const timer = setTimeout(() => {
      finish({ ok: false, reason: 'timeout', statusCode: null, messages: [] });
    }, timeoutMs);

    /** @type {Buffer[]} */
    const messages = [];

    ws.on('open', () => {
      clearTimeout(timer);
      finish({ ok: true, reason: 'open', statusCode: 101, messages, ws });
    });

    ws.on('unexpected-response', (_req, res) => {
      clearTimeout(timer);
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        finish({
          ok: false,
          reason: 'http',
          statusCode: res.statusCode,
          body: Buffer.concat(chunks).toString('utf8').slice(0, 500),
          messages,
        });
      });
    });

    ws.on('error', (err) => {
      clearTimeout(timer);
      finish({
        ok: false,
        reason: 'error',
        statusCode: null,
        error: err?.message || String(err),
        messages,
      });
    });

    ws.on('message', (data) => {
      messages.push(Buffer.isBuffer(data) ? data : Buffer.from(data));
    });
  });
}

/**
 * Encode a minimal voxelize JOIN Message protobuf (type=JOIN, json=...).
 * @param {string} world
 * @param {string} username
 */
function encodeJoin(world, username) {
  const json = JSON.stringify({
    world,
    username,
    capabilities: ['motion.v1'],
    protocol: 1,
    preferences: {},
  });
  const jsonBytes = Buffer.from(json, 'utf8');
  // field 1 (type) = JOIN(1): tag 0x08, value 0x01
  // field 2 (json): tag 0x12, length-delimited
  const len = jsonBytes.length;
  const lenBuf = encodeVarint(len);
  return Buffer.concat([
    Buffer.from([0x08, 0x01]),
    Buffer.from([0x12]),
    lenBuf,
    jsonBytes,
  ]);
}

function encodeVarint(n) {
  const parts = [];
  let x = n >>> 0;
  while (x >= 0x80) {
    parts.push((x & 0x7f) | 0x80);
    x >>>= 7;
  }
  parts.push(x);
  return Buffer.from(parts);
}

/**
 * After a successful upgrade, JOIN and look for assigned id in INIT payload bytes.
 * @param {import('ws')} ws
 * @param {string} expectedClientId
 * @param {string} forgedClientId
 */
async function verifyAssignedClientId(ws, expectedClientId, forgedClientId) {
  const join = encodeJoin(EXPECTED_WORLD, 'sec_check');
  const collected = [];

  const wait = new Promise((resolveWait) => {
    const onMsg = (data) => {
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
      collected.push(buf);
      const hay = Buffer.concat(collected).toString('utf8');
      if (hay.includes(expectedClientId)) {
        cleanup();
        resolveWait({ foundExpected: true, foundForgedAsId: false, hay });
      }
    };
    const cleanup = () => {
      clearTimeout(timer);
      ws.off('message', onMsg);
    };
    const timer = setTimeout(() => {
      const hay = Buffer.concat(collected).toString('utf8');
      cleanup();
      resolveWait({
        foundExpected: hay.includes(expectedClientId),
        // INIT json uses "id":"<client_id>" — forged must not appear as that value.
        foundForgedAsId: hay.includes(`"id":"${forgedClientId}"`),
        hay,
      });
    }, 12000);
    ws.on('message', onMsg);
  });

  if (ws.readyState !== WebSocket.OPEN) {
    return { ok: false, detail: `socket not open (readyState=${ws.readyState})` };
  }
  ws.send(join);
  const result = await wait;
  try {
    ws.close();
  } catch {
    /* ignore */
  }

  if (!result.foundExpected) {
    return {
      ok: false,
      detail: `INIT did not contain expected client_id ${expectedClientId}`,
    };
  }
  if (result.foundForgedAsId) {
    return { ok: false, detail: `server used forged client_id ${forgedClientId}` };
  }
  return { ok: true, detail: `assigned ${expectedClientId}` };
}

function buildWsUrl(base, params) {
  const u = new URL(base.includes('://') ? base : `ws://${base}`);
  // Ensure path ends at /ws/ when caller passed host root.
  if (!u.pathname || u.pathname === '/') {
    u.pathname = '/ws/';
  } else if (!u.pathname.endsWith('/ws') && !u.pathname.endsWith('/ws/')) {
    // base like ws://host:4000/vx → /vx/ws/
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    if (!u.pathname.endsWith('ws/')) u.pathname += 'ws/';
  } else if (u.pathname.endsWith('/ws')) {
    u.pathname += '/';
  }
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    u.searchParams.set(k, String(v));
  }
  // Prefer ws/wss scheme
  if (u.protocol === 'http:') u.protocol = 'ws:';
  if (u.protocol === 'https:') u.protocol = 'wss:';
  return u.toString();
}

/**
 * Spawn lc-voxel-server with ticket auth + transport secret + allowed origins.
 */
async function spawnVoxelServer({
  bin,
  port,
  publicKeysEnv,
  joinSecret,
  transportSecret,
  allowedOrigin,
  dataDir,
  logPath,
}) {
  const logStream = createWriteStream(logPath, { flags: 'a' });
  let captured = '';
  const env = {
    ...process.env,
    RUST_LOG: process.env.RUST_LOG || 'info',
    VOXEL_PORT: String(port),
    VOXEL_BIND_ADDR: '127.0.0.1',
    VOXEL_DATA_DIR: dataDir,
    VOXEL_JOIN_SECRET: joinSecret,
    VOXEL_TRANSPORT_SECRET: transportSecret,
    VOXEL_TICKET_PUBLIC_KEYS: publicKeysEnv,
    VOXEL_ALLOWED_ORIGINS: allowedOrigin,
  };
  delete env.VOXEL_DEV_ALLOW_ANON;

  const child = spawn(bin, [], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const onChunk = (buf) => {
    const text = buf.toString();
    captured += text;
    logStream.write(buf);
  };
  child.stdout.on('data', onChunk);
  child.stderr.on('data', onChunk);

  const started = await waitForHealth(`http://127.0.0.1:${port}/health`, 45000);
  if (!started) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
    const tail = captured.trim().split(/\r?\n/).slice(-20).join('\n');
    throw new Error(
      `spawned server did not become healthy on :${port}` +
        (tail ? `\n--- server output ---\n${tail}` : ''),
    );
  }
  return {
    child,
    port,
    logPath,
    stop: async () => {
      if (child.exitCode !== null) {
        logStream.end();
        return;
      }
      child.kill('SIGTERM');
      await Promise.race([
        new Promise((r) => child.once('exit', r)),
        delay(5000).then(() => {
          try {
            child.kill('SIGKILL');
          } catch {
            /* ignore */
          }
        }),
      ]);
      logStream.end();
    },
  };
}

async function waitForHealth(url, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch {
      /* retry */
    }
    await delay(250);
  }
  return false;
}

function resolveServerBin(explicit) {
  if (explicit) return resolve(explicit);
  // Prefer release: local debug binaries may predate C2.3 ticket auth.
  // Release requires non-localhost VOXEL_ALLOWED_ORIGINS (see DEFAULT_ALLOWED_ORIGIN).
  const candidates = [
    join(REPO_ROOT, 'voxel-server', 'target', 'release', 'lc-voxel-server.exe'),
    join(REPO_ROOT, 'voxel-server', 'target', 'release', 'lc-voxel-server'),
    join(REPO_ROOT, 'voxel-server', 'target', 'debug', 'lc-voxel-server.exe'),
    join(REPO_ROOT, 'voxel-server', 'target', 'debug', 'lc-voxel-server'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  throw new Error(
    'lc-voxel-server binary not found. Build with cargo build --release in voxel-server/',
  );
}

/**
 * Escape a string for use inside a Caddy `header_regexp` double-quoted pattern.
 * @param {string} origin
 */
function caddyOriginRegexp(origin) {
  return `^${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
}

/**
 * Temporary Caddy reverse proxy (Origin allowlist + ticket log redaction) in front
 * of a host-bound voxel-server. Requires Docker.
 */
async function spawnCaddyProxy({
  serverPort,
  caddyPort,
  allowedOrigin,
  caddyDir,
}) {
  const caddyfile = `{
	admin off
	auto_https off
}
:${caddyPort} {
	log {
		output stdout
		format filter {
			request>uri query {
				delete ticket
			}
			wrap json
		}
	}
	@disallowed_origin {
		header Origin *
		not header_regexp Origin "${caddyOriginRegexp(allowedOrigin)}"
	}
	handle @disallowed_origin {
		header Content-Type text/plain
		respond "Origin not allowed" 403
	}
	handle {
		reverse_proxy host.docker.internal:${serverPort} {
			flush_interval -1
		}
	}
}
`;
  const caddyfilePath = join(caddyDir, 'Caddyfile');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(caddyfilePath, caddyfile, 'utf8');

  const name = 'lc-voxel-seccheck-caddy';
  await new Promise((resolveRm) => {
    const rm = spawn('docker', ['rm', '-f', name], {
      stdio: 'ignore',
      windowsHide: true,
    });
    rm.on('close', () => resolveRm());
    rm.on('error', () => resolveRm());
  });

  const mount = `${caddyDir}:/etc/caddy:ro`;
  const child = spawn(
    'docker',
    [
      'run',
      '--rm',
      '--name',
      name,
      '-p',
      `${caddyPort}:${caddyPort}`,
      '-v',
      mount,
      'caddy:2.11.9-alpine',
      'caddy',
      'run',
      '--config',
      '/etc/caddy/Caddyfile',
      '--adapter',
      'caddyfile',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  );

  let ready = false;
  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const res = await fetch(`http://127.0.0.1:${caddyPort}/health`, {
        headers: { Origin: allowedOrigin },
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok || res.status === 404) {
        ready = true;
        break;
      }
    } catch {
      /* retry */
    }
    if (child.exitCode !== null) break;
    await delay(300);
  }
  if (!ready) {
    try {
      spawn('docker', ['rm', '-f', name], { stdio: 'ignore', windowsHide: true });
    } catch {
      /* ignore */
    }
    throw new Error(`spawned Caddy did not become ready on :${caddyPort}`);
  }

  return {
    name,
    url: `http://127.0.0.1:${caddyPort}`,
    stop: async () => {
      await new Promise((resolveStop) => {
        const kill = spawn('docker', ['rm', '-f', name], {
          stdio: 'ignore',
          windowsHide: true,
        });
        kill.on('close', () => resolveStop());
        kill.on('error', () => resolveStop());
      });
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    },
  };
}

/**
 * @param {string} caddyUrl
 * @param {string} allowedOrigin
 * @param {string} [containerName]
 */
async function checkCaddyLogRedaction(caddyUrl, allowedOrigin, containerName) {
  const probe = `not-a-real-ticket-${randomUUID()}`;
  const healthUrl = new URL('/health', caddyUrl);
  // Also exercise /vx/health shape when Caddy strips /vx (compose). For the
  // seccheck sidecar there is no /vx prefix — probe /health?ticket=.
  healthUrl.searchParams.set('ticket', probe);
  try {
    await fetch(healthUrl.toString(), {
      headers: { Origin: allowedOrigin },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    /* still inspect logs */
  }
  // Compose stack uses /vx/health
  try {
    const vx = new URL('/vx/health', caddyUrl);
    vx.searchParams.set('ticket', probe);
    await fetch(vx.toString(), {
      headers: { Origin: allowedOrigin },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    /* optional */
  }

  const candidates = [containerName, 'lc-voxel-seccheck-caddy', 'lc-voxel-caddy-1'].filter(
    Boolean,
  );

  for (const name of candidates) {
    const out = await new Promise((resolveLogs) => {
      const child = spawn('docker', ['logs', '--tail', '120', name], {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d.toString();
      });
      child.stderr.on('data', (d) => {
        buf += d.toString();
      });
      child.on('close', (code) => resolveLogs(code === 0 ? buf : ''));
      child.on('error', () => resolveLogs(''));
    });
    if (!out.trim()) continue;
    if (out.includes(probe) || out.includes(`ticket=${probe}`)) {
      return { status: 'FAIL', detail: `ticket value present in ${name} logs` };
    }
    return { status: 'PASS', detail: `ticket query redacted in ${name} logs` };
  }
  return { status: 'SKIP', detail: 'no caddy container logs available' };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) usageAndExit(0);

  const localMode = Boolean(args.local) || Boolean(args['spawn-server']);
  const spawnServer = Boolean(args['spawn-server']);
  const joinSecret =
    envOr(args, 'join-secret', 'VOXEL_JOIN_SECRET', DEFAULT_JOIN_SECRET) ||
    DEFAULT_JOIN_SECRET;
  const transportSecret =
    envOr(args, 'transport-secret', 'VOXEL_TRANSPORT_SECRET') ||
    'transport-secret-for-seccheck-32b!!'; // >= 32 chars (release requirement)
  const allowedOrigin =
    envOr(args, 'allowed-origin', 'VOXEL_ALLOWED_ORIGIN', DEFAULT_ALLOWED_ORIGIN) ||
    DEFAULT_ALLOWED_ORIGIN;
  let caddyUrl = envOr(args, 'caddy-url', 'VOXEL_CADDY_URL');
  const ticketUrl = envOr(args, 'ticket-url', 'VOXEL_TICKET_URL');
  const hubJwt = envOr(args, 'jwt', 'VOXEL_TEST_JWT');
  const serverPort = Number(envOr(args, 'server-port', 'VOXEL_TEST_PORT', '4100'));
  const caddyPort = Number(envOr(args, 'caddy-port', 'VOXEL_TEST_CADDY_PORT', '18088'));
  const spawnCaddy = spawnServer && !args['no-spawn-caddy'] && !caddyUrl;

  let kid = envOr(args, 'kid', 'VOXEL_TEST_KID', 'seccheck') || 'seccheck';
  let privatePem = null;
  let publicKeysEnv = null;
  /** @type {null|{stop:()=>Promise<void>,logPath:string}} */
  let spawned = null;
  /** @type {null|{stop:()=>Promise<void>,url:string,name:string}} */
  let spawnedCaddy = null;
  let tempDir = null;

  try {
    if (localMode || args['private-key'] || process.env.VOXEL_TEST_PRIVATE_KEY) {
      if (localMode && !args['private-key'] && !process.env.VOXEL_TEST_PRIVATE_KEY) {
        // Release builds reject kid prefix "dev-"; use a non-dev kid for spawn.
        const localKid = kid.startsWith('dev-') ? 'seccheck' : kid;
        const ephemeral = generateEphemeralKeys(localKid);
        kid = ephemeral.kid;
        privatePem = ephemeral.privatePem;
        publicKeysEnv = ephemeral.publicEnvEntry;
        console.log(`local mode: ephemeral kid=${kid}`);
      } else {
        const raw = envOr(args, 'private-key', 'VOXEL_TEST_PRIVATE_KEY');
        if (!raw) {
          console.error('Missing --private-key / VOXEL_TEST_PRIVATE_KEY (or use --local)');
          usageAndExit(1);
        }
        privatePem = await loadPrivateKeyPem(raw);
      }
    }

    let wsBase = envOr(args, 'ws-url', 'VOXEL_WS_URL', DEFAULT_WS) || DEFAULT_WS;

    if (spawnServer) {
      if (!publicKeysEnv) {
        // Derive public from private for spawn.
        const { createPrivateKey, createPublicKey } = await import('node:crypto');
        const priv = createPrivateKey(privatePem);
        const pub = createPublicKey(priv);
        const publicPem = pub.export({ type: 'spki', format: 'pem' }).toString();
        publicKeysEnv = `${kid}:${pemOneLine(publicPem)}`;
      }
      tempDir = await mkdtemp(join(tmpdir(), 'voxel-seccheck-'));
      const dataDir = join(tempDir, 'worlds');
      const logPath = join(tempDir, 'server.log');
      const bin = resolveServerBin(envOr(args, 'server-bin', 'VOXEL_SERVER_BIN'));
      console.log(`spawning ${bin} on :${serverPort}`);
      spawned = await spawnVoxelServer({
        bin,
        port: serverPort,
        publicKeysEnv,
        joinSecret,
        transportSecret,
        allowedOrigin,
        dataDir,
        logPath,
      });
      wsBase = `ws://127.0.0.1:${serverPort}`;

      if (spawnCaddy) {
        try {
          console.log(`spawning Caddy Origin proxy on :${caddyPort} → :${serverPort}`);
          spawnedCaddy = await spawnCaddyProxy({
            serverPort,
            caddyPort,
            allowedOrigin,
            caddyDir: tempDir,
          });
          caddyUrl = spawnedCaddy.url;
        } catch (err) {
          console.warn(`Caddy sidecar unavailable (${err.message}); Origin check will SKIP`);
        }
      }
    }

    /** @type {(opts: Parameters<typeof mintTicket>[0]) => ReturnType<typeof mintTicket>} */
    let mint;
    /** Live ticket fetcher that burns a fresh ticket each call */
    let nextLiveTicket = null;

    if (ticketUrl) {
      if (!hubJwt) {
        console.error('--ticket-url requires --jwt / VOXEL_TEST_JWT');
        process.exit(1);
      }
      nextLiveTicket = async () => {
        const body = await fetchLiveTicket(ticketUrl, hubJwt, allowedOrigin);
        return {
          ticket: body.ticket,
          sub: null,
          jti: null,
          expectedClientId: null,
          wsUrl: body.wsUrl,
        };
      };
      mint = null;
    } else {
      if (!privatePem) {
        console.error('Need --local / --private-key, or --ticket-url + --jwt');
        usageAndExit(1);
      }
      const key = await importPKCS8(privatePem, 'EdDSA');
      mint = (opts) => mintTicket({ key, kid, ...opts });
    }

    const results = [];

    // ---- 1. Missing ticket ----
    {
      const url = buildWsUrl(wsBase, { secret: joinSecret });
      const r = await tryWs(url, { headers: { Origin: allowedOrigin } });
      const pass = !r.ok;
      results.push(
        report(
          '1 missing ticket rejected',
          pass ? 'PASS' : 'FAIL',
          pass ? `status=${r.statusCode ?? r.reason}` : 'connection unexpectedly opened',
        ),
      );
    }

    // ---- 2. Forged / wrong aud / wrong world ----
    {
      let pass = true;
      let detail = '';
      if (!mint) {
        results.push(report('2 forged/wrong aud/world rejected', 'SKIP', 'live ticket-url mode'));
      } else {
        const forged = await mintForgedSignatureTicket(kid);
        const wrongAud = await mint({ aud: 'wrong-aud', jti: randomUUID() });
        const wrongWorld = await mint({ world: 'lc-mvp-staging', jti: randomUUID() });
        for (const [label, ticket] of [
          ['bad-sig', forged.ticket],
          ['bad-aud', wrongAud.ticket],
          ['bad-world', wrongWorld.ticket],
        ]) {
          const url = buildWsUrl(wsBase, { secret: joinSecret, ticket });
          const r = await tryWs(url, { headers: { Origin: allowedOrigin } });
          if (r.ok) {
            pass = false;
            detail = `${label} was accepted`;
            try {
              r.ws?.close();
            } catch {
              /* ignore */
            }
            break;
          }
        }
        if (pass) detail = 'signature/aud/world all rejected';
        results.push(report('2 forged/wrong aud/world rejected', pass ? 'PASS' : 'FAIL', detail));
      }
    }

    // ---- 3. Expired ticket ----
    {
      if (!mint) {
        results.push(report('3 expired ticket rejected', 'SKIP', 'live ticket-url mode'));
      } else {
        // Beyond 30s leeway: exp 120s in the past.
        const expired = await mint({ expOffsetSec: -(LEEWAY_SECS + 90), jti: randomUUID() });
        const url = buildWsUrl(wsBase, { secret: joinSecret, ticket: expired.ticket });
        const r = await tryWs(url, { headers: { Origin: allowedOrigin } });
        const pass = !r.ok;
        results.push(
          report(
            '3 expired ticket rejected',
            pass ? 'PASS' : 'FAIL',
            pass ? `status=${r.statusCode ?? r.reason}` : 'expired ticket accepted',
          ),
        );
      }
    }

    // ---- 4. jti replay ----
    {
      let ticket;
      let closeFirst = async () => {};
      if (mint) {
        const minted = await mint({ jti: randomUUID() });
        ticket = minted.ticket;
      } else {
        const live = await nextLiveTicket();
        ticket = live.ticket;
      }
      const url = buildWsUrl(wsBase, { secret: joinSecret, ticket });
      const first = await tryWs(url, { headers: { Origin: allowedOrigin }, timeoutMs: 10000 });
      if (!first.ok) {
        results.push(
          report(
            '4 jti replay rejected',
            'FAIL',
            `first connection failed: ${first.statusCode ?? first.reason} ${first.body || first.error || ''}`,
          ),
        );
      } else {
        // Keep first socket briefly so jti is registered; auth runs at upgrade.
        closeFirst = async () => {
          try {
            first.ws?.close();
          } catch {
            /* ignore */
          }
        };
        const second = await tryWs(url, { headers: { Origin: allowedOrigin } });
        await closeFirst();
        const pass = !second.ok;
        results.push(
          report(
            '4 jti replay rejected',
            pass ? 'PASS' : 'FAIL',
            pass
              ? `second status=${second.statusCode ?? second.reason}`
              : 'identical ticket accepted twice',
          ),
        );
        if (second.ok) {
          try {
            second.ws?.close();
          } catch {
            /* ignore */
          }
        }
      }
    }

    // ---- 5. Wrong Origin (Caddy / origin-checked edge) ----
    {
      if (caddyUrl) {
        let pass = false;
        let detail = '';
        // Compose publishes /vx/*; the seccheck sidecar proxies / directly.
        const probePaths = spawnedCaddy ? ['/health'] : ['/vx/health', '/health'];
        for (const path of probePaths) {
          try {
            const probeUrl = new URL(path, caddyUrl);
            const res = await fetch(probeUrl.toString(), {
              headers: { Origin: 'https://evil.example' },
              signal: AbortSignal.timeout(5000),
            });
            if (res.status === 403) {
              pass = true;
              detail = `caddy ${path} Origin → 403`;
              break;
            }
            detail = `caddy ${path} Origin → ${res.status}`;
          } catch (err) {
            detail = `caddy fetch error: ${err.message}`;
          }
        }
        if (!pass) {
          const t = mint
            ? (await mint({ jti: randomUUID() })).ticket
            : (await nextLiveTicket()).ticket;
          const wsHttp = spawnedCaddy
            ? caddyUrl.replace(/^http/, 'ws')
            : caddyUrl.replace(/^http/, 'ws') +
              (String(caddyUrl).includes('/vx') ? '' : '/vx');
          const wsTarget = buildWsUrl(wsHttp, { secret: joinSecret, ticket: t });
          const r = await tryWs(wsTarget, { headers: { Origin: 'https://evil.example' } });
          pass = !r.ok && r.statusCode === 403;
          detail = `ws status=${r.statusCode ?? r.reason}`;
          if (r.ok) {
            try {
              r.ws?.close();
            } catch {
              /* ignore */
            }
          }
        }
        results.push(report('5 wrong Origin rejected', pass ? 'PASS' : 'FAIL', detail));
      } else {
        // Phase 2: Origin allowlist is enforced at Caddy. Direct voxel-server
        // CORS does not fail-closed WebSocket upgrades — SKIP without Caddy.
        const probeTicket = mint
          ? (await mint({ jti: randomUUID() })).ticket
          : (await nextLiveTicket()).ticket;
        const url = buildWsUrl(wsBase, { secret: joinSecret, ticket: probeTicket });
        const r = await tryWs(url, { headers: { Origin: 'https://evil.example' } });
        if (!r.ok && r.statusCode === 403) {
          results.push(report('5 wrong Origin rejected', 'PASS', 'status=403'));
        } else {
          if (r.ok) {
            try {
              r.ws?.close();
            } catch {
              /* ignore */
            }
          }
          results.push(
            report(
              '5 wrong Origin rejected',
              'SKIP',
              'no Caddy; Origin fail-closed is enforced at Caddy (Phase 2 §2.2)',
            ),
          );
        }
      }
    }

    // ---- 6. Forged client_id ignored ----
    {
      const forgedId = 'u_forged_attacker_id';
      let ticket;
      let expectedClientId;
      if (mint) {
        const minted = await mint({ jti: randomUUID() });
        ticket = minted.ticket;
        expectedClientId = minted.expectedClientId;
      } else {
        const live = await nextLiveTicket();
        ticket = live.ticket;
        // Decode payload (unverified) for sub
        const payloadPart = ticket.split('.')[1];
        const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
        expectedClientId = `u_${payload.sub}`;
      }
      const url = buildWsUrl(wsBase, {
        secret: joinSecret,
        ticket,
        client_id: forgedId,
      });
      const r = await tryWs(url, {
        headers: { Origin: allowedOrigin },
        timeoutMs: 10000,
        keepOpen: true,
      });
      if (!r.ok) {
        results.push(
          report(
            '6 forged client_id ignored (u_<sub>)',
            'FAIL',
            `valid ticket rejected: ${r.statusCode ?? r.reason} ${r.body || r.error || ''}`,
          ),
        );
      } else {
        const verified = await verifyAssignedClientId(r.ws, expectedClientId, forgedId);
        // Also scan server log if we spawned
        let logHint = '';
        if (spawned?.logPath && existsSync(spawned.logPath)) {
          const { readFile } = await import('node:fs/promises');
          const log = await readFile(spawned.logPath, 'utf8');
          if (log.includes(`"client_id":"${expectedClientId}"`)) {
            logHint = '; session_join log confirms';
          }
        }
        results.push(
          report(
            '6 forged client_id ignored (u_<sub>)',
            verified.ok ? 'PASS' : 'FAIL',
            (verified.detail || '') + logHint,
          ),
        );
      }
    }

    // ---- 7. Transport without valid secret ----
    {
      const urlMissing = buildWsUrl(wsBase, { is_transport: '1' });
      const urlWrong = buildWsUrl(wsBase, { is_transport: '1', secret: 'wrong-transport-secret' });
      const a = await tryWs(urlMissing, { headers: { Origin: allowedOrigin } });
      const b = await tryWs(urlWrong, { headers: { Origin: allowedOrigin } });
      const pass = !a.ok && !b.ok;
      results.push(
        report(
          '7 transport without valid secret rejected',
          pass ? 'PASS' : 'FAIL',
          pass
            ? `missing=${a.statusCode ?? a.reason}, wrong=${b.statusCode ?? b.reason}`
            : `missingOk=${a.ok}, wrongOk=${b.ok}`,
        ),
      );
    }

    // ---- Optional: Caddy ticket log redaction ----
    if (caddyUrl) {
      const redaction = await checkCaddyLogRedaction(
        caddyUrl,
        allowedOrigin,
        spawnedCaddy?.name,
      );
      results.push(report('Caddy log redacts ticket=', redaction.status, redaction.detail));
    }

    const failed = results.filter((ok) => !ok).length;
    if (failed > 0) {
      console.error(`\n${failed} check(s) failed`);
      process.exitCode = 1;
    } else {
      console.log('\nAll security checks passed.');
      process.exitCode = 0;
    }
  } finally {
    if (spawnedCaddy) {
      await spawnedCaddy.stop();
    }
    if (spawned) {
      await spawned.stop();
    }
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
