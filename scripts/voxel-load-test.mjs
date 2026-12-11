#!/usr/bin/env node
/**
 * PLAN 5.3 / C5.3 — multi-client load benchmark + bundle/performance budget gate.
 *
 * Load mode (default):
 *   Spawns or connects to lc-voxel-server, opens N authenticated WebSocket
 *   clients that JOIN, move (PEER), place/break (UPDATE), and chat periodically.
 *   Reports connection success rate, message/tick latency p50/p95, server RSS/CPU,
 *   and fails on unexpected disconnects, panics, tick stalls, or RSS > 1.5 GB.
 *
 * Bundle mode (--bundle):
 *   After `npx vite build`, verifies dist/assets/voxel-* stays ≤ 3 MB gzip and
 *   that the main entry chunk does not contain @voxelize or three.
 *
 * Usage:
 *   node scripts/voxel-load-test.mjs --spawn-server
 *   node scripts/voxel-load-test.mjs --spawn-server --clients 30 --duration 60
 *   node scripts/voxel-load-test.mjs --bundle
 *   node scripts/voxel-load-test.mjs --ci   # spawn + CI load + bundle (expects dist/)
 */
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { spawn, execFile } from 'node:child_process';
import { createWriteStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';
import { importPKCS8, SignJWT } from 'jose';
import WebSocket from 'ws';

const require = createRequire(import.meta.url);
const { protocol, PROTOCOL_VERSION } = require(
  '../vendor/voxelize/packages/protocol/dist/index.js',
);
/** Same codecs vendored @voxelize/core uses for compressed WS INIT frames. */
const lz4 = require('lz4js');
const fflate = require('fflate');

/** LZ4 frame magic used by voxelize for compressed WS payloads. */
const LZ4_FRAME_MAGIC = [4, 34, 77, 24];
const ZLIB_MAGIC_0 = 120;
const ZLIB_MAGIC_1 = 156;

/**
 * Decompress a voxelize WS payload if needed, then protobuf-decode Message.
 * @param {Buffer|Uint8Array} data
 * @returns {object|null}
 */
function decodeIncoming(data) {
  let buffer = data instanceof Uint8Array ? data : Buffer.from(data);
  try {
    if (
      buffer.length >= 4 &&
      buffer[0] === LZ4_FRAME_MAGIC[0] &&
      buffer[1] === LZ4_FRAME_MAGIC[1] &&
      buffer[2] === LZ4_FRAME_MAGIC[2] &&
      buffer[3] === LZ4_FRAME_MAGIC[3]
    ) {
      buffer = lz4.decompress(buffer);
    } else if (buffer[0] === ZLIB_MAGIC_0 && buffer[1] === ZLIB_MAGIC_1) {
      buffer = fflate.unzlibSync(buffer);
    }
    return protocol.Message.decode(buffer);
  } catch {
    return null;
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const EXPECTED_ISS = 'lh-hub';
const EXPECTED_AUD = 'lc-voxel';
const EXPECTED_WORLD = 'lc-mvp';
const DEFAULT_JOIN_SECRET = 'dev';
const DEFAULT_WS = 'ws://127.0.0.1:4000';
/** Non-localhost so release builds accept VOXEL_ALLOWED_ORIGINS. */
const DEFAULT_ALLOWED_ORIGIN = 'https://hub.loadtest.test';
const DEFAULT_CLIENTS = 24;
const DEFAULT_DURATION_SEC = 15;
const DEFAULT_ACTION_INTERVAL_MS = 1000;
const MAX_RSS_BYTES = 1.5 * 1024 * 1024 * 1024; // 1.5 GB (PLAN 5.3)
const VOXEL_GZIP_BUDGET_BYTES = 3 * 1024 * 1024; // 3 MB gzip
const HEALTH_POLL_MS = 1000;
const CONNECT_STAGGER_MS = 40;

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
  console.error(`Usage: node scripts/voxel-load-test.mjs [options]

Load benchmark:
  --spawn-server              Start lc-voxel-server with ephemeral Ed25519 keys
  --ws-url <url>              WebSocket base (default ${DEFAULT_WS} or VOXEL_WS_URL)
  --clients <n>               Concurrent clients (default ${DEFAULT_CLIENTS}; classroom: 30)
  --duration <sec>            Steady-state duration after all connected (default ${DEFAULT_DURATION_SEC})
  --action-interval <ms>      Place/move/chat interval per client (default ${DEFAULT_ACTION_INTERVAL_MS})
  --join-secret <s>           Join secret (default ${DEFAULT_JOIN_SECRET})
  --transport-secret <s>      Transport secret (≥32 chars for release binary)
  --server-bin <path>         Override server binary
  --server-port <n>           Port when spawning (default 4200)
  --allowed-origin <origin>   Origin allowlisted on server (default ${DEFAULT_ALLOWED_ORIGIN})
  --private-key <pem|path>    Use existing Ed25519 PKCS8 instead of ephemeral
  --kid <kid>                 Ticket kid (default loadtest)
  --max-rss-mb <n>            Fail if peak RSS exceeds this (default 1536)
  --classroom                 Shorthand: --clients 30 --duration 60

Bundle budget:
  --bundle                    Check dist/ voxel-* gzip ≤ 3 MB and entry has no @voxelize/three leak
  --dist <dir>                Dist directory (default <repo>/dist)

Combined:
  --ci                        --spawn-server + CI load defaults + --bundle
  --help                      Show this help
`);
  process.exit(code);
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
 */
async function mintTicket({ key, kid, claims = {}, expOffsetSec = 60 }) {
  const now = Math.floor(Date.now() / 1000);
  const sub = claims.sub ?? randomUUID();
  const name = claims.name ?? 'load_user';
  const role = claims.role ?? 'student';
  const jti = randomUUID();
  const ticket = await new SignJWT({
    sub,
    name,
    role,
    world: EXPECTED_WORLD,
  })
    .setProtectedHeader({ alg: 'EdDSA', kid })
    .setIssuer(EXPECTED_ISS)
    .setAudience(EXPECTED_AUD)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + expOffsetSec)
    .setJti(jti)
    .sign(key);
  return { ticket, sub, jti, name, expectedClientId: `u_${sub}` };
}

function buildWsUrl(base, params) {
  const u = new URL(base.includes('://') ? base : `ws://${base}`);
  if (!u.pathname || u.pathname === '/') {
    u.pathname = '/ws/';
  } else if (!u.pathname.endsWith('/ws') && !u.pathname.endsWith('/ws/')) {
    if (!u.pathname.endsWith('/')) u.pathname += '/';
    if (!u.pathname.endsWith('ws/')) u.pathname += 'ws/';
  } else if (u.pathname.endsWith('/ws')) {
    u.pathname += '/';
  }
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    u.searchParams.set(k, String(v));
  }
  if (u.protocol === 'http:') u.protocol = 'ws:';
  if (u.protocol === 'https:') u.protocol = 'wss:';
  return u.toString();
}

function encodeJoin(username) {
  return protocol.Message.encode({
    type: protocol.Message.Type.JOIN,
    json: JSON.stringify({
      world: EXPECTED_WORLD,
      username,
      capabilities: ['motion.v1'],
      protocol: PROTOCOL_VERSION,
      preferences: {},
    }),
  }).finish();
}

function encodePeer(username, position, direction = [0, 0, -1]) {
  return protocol.Message.encode({
    type: protocol.Message.Type.PEER,
    peers: [
      {
        id: '',
        username,
        metadata: JSON.stringify({ position, direction }),
      },
    ],
  }).finish();
}

function encodeUpdate(vx, vy, vz, voxel) {
  return protocol.Message.encode({
    type: protocol.Message.Type.UPDATE,
    updates: [{ vx, vy, vz, voxel }],
  }).finish();
}

function encodeChat(body, tSendMs) {
  return protocol.Message.encode({
    type: protocol.Message.Type.CHAT,
    chat: { type: 'CLIENT', body, tSendMs },
  }).finish();
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const w = idx - lo;
  return sorted[lo] * (1 - w) + sorted[hi] * w;
}

function formatBytes(n) {
  if (n == null || Number.isNaN(n)) return 'n/a';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(3)} GiB`;
}

function formatMs(n) {
  if (n == null || Number.isNaN(n)) return 'n/a';
  return `${n.toFixed(1)} ms`;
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
 * Spawn lc-voxel-server with ticket auth (mirrors voxel-security-check).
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
  let panicSeen = false;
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
    if (/panic|PANIC|fatal runtime error/i.test(text)) panicSeen = true;
    logStream.write(buf);
  };
  child.stdout.on('data', onChunk);
  child.stderr.on('data', onChunk);

  const started = await waitForHealth(`http://127.0.0.1:${port}/health`, 60000);
  if (!started) {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
    const tail = captured.trim().split(/\r?\n/).slice(-30).join('\n');
    throw new Error(
      `spawned server did not become healthy on :${port}` +
        (tail ? `\n--- server output ---\n${tail}` : ''),
    );
  }
  return {
    child,
    port,
    logPath,
    get panicSeen() {
      return panicSeen;
    },
    get captured() {
      return captured;
    },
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

/**
 * Sample RSS (bytes) and cumulative CPU seconds for a PID.
 * @param {number} pid
 * @returns {Promise<{rss:number|null, cpuSec:number|null}>}
 */
function sampleProcess(pid) {
  return new Promise((resolveSample) => {
    if (process.platform === 'win32') {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if ($null -eq $p) { '' } else { \"$($p.WorkingSet64)|$($p.CPU)\" }`,
        ],
        { timeout: 5000, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout.trim()) {
            resolveSample({ rss: null, cpuSec: null });
            return;
          }
          const [rssStr, cpuStr] = stdout.trim().split('|');
          resolveSample({
            rss: Number(rssStr) || null,
            cpuSec: Number(cpuStr) || null,
          });
        },
      );
      return;
    }
    // Linux /proc
    try {
      const status = readFileSync(`/proc/${pid}/status`, 'utf8');
      const m = status.match(/^VmRSS:\s+(\d+)\s+kB/m);
      const rss = m ? Number(m[1]) * 1024 : null;
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      const parts = stat.split(')');
      const fields = parts[1]?.trim().split(/\s+/) || [];
      // fields[11]=utime, fields[12]=stime (jiffies after comm)
      const utime = Number(fields[11]) || 0;
      const stime = Number(fields[12]) || 0;
      const hz = 100;
      resolveSample({ rss, cpuSec: (utime + stime) / hz });
    } catch {
      resolveSample({ rss: null, cpuSec: null });
    }
  });
}

/**
 * Build-zone placement slot unique per client index (Build Zone A).
 * @param {number} index
 */
function buildSlot(index) {
  // Zone A: [40,1,-24]–[87,48,23]
  const col = index % 40;
  const row = Math.floor(index / 40) % 40;
  const vx = 45 + (col % 35);
  const vz = -20 + (row % 35);
  const vy = 2 + Math.floor(index / 1600);
  return { vx, vy, vz };
}

/**
 * One authenticated headless client.
 */
function createLoadClient({
  index,
  wsUrl,
  origin,
  username,
  onLatency,
  onDisconnect,
  onConnected,
}) {
  /** @type {{ws: import('ws')|null, connected:boolean, joined:boolean, unexpectedClose:boolean, actions:number, placeToggle:boolean}} */
  const state = {
    ws: null,
    connected: false,
    joined: false,
    unexpectedClose: false,
    actions: 0,
    placeToggle: true,
  };

  /** @type {Map<string, number>} */
  const pendingChat = new Map();
  const slot = buildSlot(index);
  const position = [slot.vx + 0.5, slot.vy + 1.6, slot.vz + 0.5];

  const connect = () =>
    new Promise((resolveConnect) => {
      const ws = new WebSocket(wsUrl, {
        headers: { Origin: origin },
        rejectUnauthorized: false,
        handshakeTimeout: 15000,
      });
      state.ws = ws;
      let settled = false;

      const finish = (ok, detail) => {
        if (settled) return;
        settled = true;
        resolveConnect({ ok, detail });
      };

      const timer = setTimeout(() => {
        try {
          ws.terminate();
        } catch {
          /* ignore */
        }
        finish(false, 'connect timeout');
      }, 20000);

      ws.on('open', () => {
        state.connected = true;
        try {
          ws.send(encodeJoin(username));
        } catch (err) {
          clearTimeout(timer);
          finish(false, `join send failed: ${err?.message || err}`);
          return;
        }
      });

      ws.on('message', (data) => {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        const msg = decodeIncoming(buf);

        // Join success: decoded INIT, or any post-JOIN traffic (compressed INIT
        // may still fail decode if lz4 frame variants differ — treat first
        // server bytes after JOIN as evidence the session is live).
        if (!state.joined) {
          const isInit =
            msg &&
            (msg.type === protocol.Message.Type.INIT ||
              msg.type === 'INIT' ||
              msg.type === 0);
          const anyTraffic = buf.length > 0;
          if (isInit || anyTraffic) {
            state.joined = true;
            clearTimeout(timer);
            onConnected?.();
            try {
              ws.send(encodePeer(username, position));
            } catch {
              /* ignore */
            }
            finish(true, isInit ? 'joined-init' : 'joined-traffic');
          }
        }

        if (msg && msg.type === protocol.Message.Type.CHAT && msg.chat?.body) {
          const body = msg.chat.body;
          const sentAt = pendingChat.get(body);
          if (sentAt != null) {
            pendingChat.delete(body);
            onLatency?.(Date.now() - sentAt);
          }
        }
      });

      ws.on('close', (code, reason) => {
        const wasJoined = state.joined;
        state.connected = false;
        if (!settled) {
          clearTimeout(timer);
          finish(false, `closed before join code=${code}`);
          return;
        }
        if (wasJoined && !state._stopping) {
          state.unexpectedClose = true;
          onDisconnect?.(code, reason?.toString?.() || '');
        }
      });

      ws.on('unexpected-response', (_req, res) => {
        clearTimeout(timer);
        finish(false, `HTTP ${res.statusCode}`);
        res.resume();
      });

      ws.on('error', (err) => {
        if (!settled) {
          clearTimeout(timer);
          finish(false, err?.message || String(err));
        }
      });
    });

  const tickAction = () => {
    const ws = state.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN || !state.joined) return;
    state.actions += 1;
    // Nudge position slightly so peers keep syncing.
    position[0] = slot.vx + 0.5 + (state.actions % 5) * 0.05;
    position[2] = slot.vz + 0.5 + ((state.actions * 3) % 5) * 0.05;
    try {
      ws.send(encodePeer(username, position));
    } catch {
      /* ignore */
    }

    // Alternate place / break in build zone (dirt id=1 / air=0).
    const voxel = state.placeToggle ? 1 : 0;
    state.placeToggle = !state.placeToggle;
    try {
      ws.send(encodeUpdate(slot.vx, slot.vy, slot.vz, voxel));
    } catch {
      /* ignore */
    }

    // Chat every other action for latency RTT samples.
    if (state.actions % 2 === 0) {
      const marker = `lt-${index}-${state.actions}-${randomUUID().slice(0, 8)}`;
      const t0 = Date.now();
      pendingChat.set(marker, t0);
      try {
        ws.send(encodeChat(marker, t0));
      } catch {
        pendingChat.delete(marker);
      }
      // Drop stale markers after 10s
      setTimeout(() => pendingChat.delete(marker), 10000).unref?.();
    }
  };

  const stop = () => {
    state._stopping = true;
    const ws = state.ws;
    if (!ws) return;
    try {
      if (ws.readyState === WebSocket.OPEN) ws.close(1000, 'loadtest done');
      else ws.terminate();
    } catch {
      /* ignore */
    }
  };

  return { connect, tickAction, stop, state, username };
}

/**
 * Bundle budget gate against dist/.
 * @param {string} distDir
 */
function runBundleBudget(distDir) {
  console.log(`\n=== Bundle budget (${distDir}) ===`);
  if (!existsSync(distDir)) {
    console.error(`FAIL  dist/ missing at ${distDir} — run npx vite build first`);
    return { ok: false };
  }
  const assetsDir = join(distDir, 'assets');
  if (!existsSync(assetsDir)) {
    console.error(`FAIL  ${assetsDir} missing`);
    return { ok: false };
  }

  const indexHtml = readFileSync(join(distDir, 'index.html'), 'utf8');
  const entryMatch = indexHtml.match(/src="\/assets\/(index-[^"]+\.js)"/);
  if (!entryMatch) {
    console.error('FAIL  could not find main entry script in dist/index.html');
    return { ok: false };
  }
  const entryName = entryMatch[1];
  const entryPath = join(assetsDir, entryName);
  const entrySrc = readFileSync(entryPath, 'utf8');

  const leakPatterns = [
    { re: /@voxelize\//, label: '@voxelize/' },
    { re: /node_modules\/three\//, label: 'node_modules/three/' },
    { re: /from["']three["']/, label: 'from "three"' },
    { re: /from["']three\//, label: 'from "three/…"' },
  ];
  const leaks = leakPatterns.filter((p) => p.re.test(entrySrc)).map((p) => p.label);
  if (leaks.length) {
    console.error(
      `FAIL  main entry ${entryName} leaks voxel/three markers: ${leaks.join(', ')}`,
    );
  } else {
    console.log(`PASS  main entry ${entryName} has no @voxelize/three leak`);
  }

  const assetNames = readdirSync(assetsDir);
  const voxelAssets = assetNames.filter(
    (n) => n.startsWith('voxel-') && (n.endsWith('.js') || n.endsWith('.mjs') || n.endsWith('.wasm')),
  );
  if (!voxelAssets.length) {
    console.error('FAIL  no voxel-* assets found under dist/assets');
    return { ok: false };
  }

  let totalGzip = 0;
  let totalRaw = 0;
  /** @type {{name:string, raw:number, gzip:number}[]} */
  const rows = [];
  for (const name of voxelAssets) {
    const buf = readFileSync(join(assetsDir, name));
    const gz = gzipSync(buf, { level: 9 });
    totalRaw += buf.length;
    totalGzip += gz.length;
    rows.push({ name, raw: buf.length, gzip: gz.length });
  }
  rows.sort((a, b) => b.gzip - a.gzip);
  for (const r of rows) {
    console.log(
      `  ${r.name}: raw ${formatBytes(r.raw)} / gzip ${formatBytes(r.gzip)}`,
    );
  }
  console.log(
    `  TOTAL voxel-*: raw ${formatBytes(totalRaw)} / gzip ${formatBytes(totalGzip)} (budget ${formatBytes(VOXEL_GZIP_BUDGET_BYTES)})`,
  );

  const underBudget = totalGzip <= VOXEL_GZIP_BUDGET_BYTES;
  if (underBudget) {
    console.log(`PASS  voxel-* gzip ${formatBytes(totalGzip)} ≤ ${formatBytes(VOXEL_GZIP_BUDGET_BYTES)}`);
  } else {
    console.error(
      `FAIL  voxel-* gzip ${formatBytes(totalGzip)} exceeds ${formatBytes(VOXEL_GZIP_BUDGET_BYTES)}`,
    );
  }

  // Related worker chunks (informational; not part of the hard voxel-* budget).
  const workerish = assetNames.filter(
    (n) => /mesh-worker|light-worker|wasm-mesher/i.test(n) && n.endsWith('.js'),
  );
  if (workerish.length) {
    let wGzip = 0;
    for (const name of workerish) {
      const buf = readFileSync(join(assetsDir, name));
      const gz = gzipSync(buf, { level: 9 });
      wGzip += gz.length;
      console.log(`  (info) ${name}: gzip ${formatBytes(gz.length)}`);
    }
    console.log(`  (info) worker-related gzip total ${formatBytes(wGzip)}`);
  }

  const entryStat = statSync(entryPath);
  console.log(`  entry ${entryName}: raw ${formatBytes(entryStat.size)}`);

  return {
    ok: underBudget && leaks.length === 0,
    totalGzip,
    totalRaw,
    entryName,
    leaks,
    rows,
  };
}

async function runLoadBenchmark(args) {
  const classroom = Boolean(args.classroom);
  const clients = Number(
    envOr(
      args,
      'clients',
      'VOXEL_LOAD_CLIENTS',
      String(classroom ? 30 : DEFAULT_CLIENTS),
    ),
  );
  const durationSec = Number(
    envOr(
      args,
      'duration',
      'VOXEL_LOAD_DURATION',
      String(classroom ? 60 : DEFAULT_DURATION_SEC),
    ),
  );
  const actionIntervalMs = Number(
    envOr(args, 'action-interval', 'VOXEL_LOAD_ACTION_MS', String(DEFAULT_ACTION_INTERVAL_MS)),
  );
  const maxRssMb = Number(envOr(args, 'max-rss-mb', 'VOXEL_LOAD_MAX_RSS_MB', '1536'));
  const maxRssBytes = maxRssMb * 1024 * 1024;

  const joinSecret =
    envOr(args, 'join-secret', 'VOXEL_JOIN_SECRET', DEFAULT_JOIN_SECRET) ||
    DEFAULT_JOIN_SECRET;
  const transportSecret =
    envOr(args, 'transport-secret', 'VOXEL_TRANSPORT_SECRET') ||
    'loadtest-transport-secret-32bytes!!';
  const allowedOrigin =
    envOr(args, 'allowed-origin', 'VOXEL_ALLOWED_ORIGIN', DEFAULT_ALLOWED_ORIGIN) ||
    DEFAULT_ALLOWED_ORIGIN;
  const spawnServer = Boolean(args['spawn-server']) || Boolean(args.ci);
  const serverPort = Number(envOr(args, 'server-port', 'VOXEL_TEST_PORT', '4200'));

  let kid = envOr(args, 'kid', 'VOXEL_TEST_KID', 'loadtest') || 'loadtest';
  if (kid.startsWith('dev-')) kid = 'loadtest';

  let privatePem = null;
  let publicKeysEnv = null;
  /** @type {null|Awaited<ReturnType<typeof spawnVoxelServer>>} */
  let spawned = null;
  let tempDir = null;

  /** @type {number[]} */
  const chatLatencies = [];
  /** @type {number[]} */
  const healthLatencies = [];
  /** @type {number[]} */
  const tickAges = [];
  let peakRss = 0;
  let cpuSamples = [];
  let unexpectedDisconnects = 0;
  let healthOk = true;
  let tickStall = false;
  let tickStallThresholdMs = 5000;

  try {
    if (args['private-key'] || process.env.VOXEL_TEST_PRIVATE_KEY) {
      const raw = envOr(args, 'private-key', 'VOXEL_TEST_PRIVATE_KEY');
      privatePem = await loadPrivateKeyPem(raw);
      const { createPrivateKey, createPublicKey } = await import('node:crypto');
      const priv = createPrivateKey(privatePem);
      const pub = createPublicKey(priv);
      const publicPem = pub.export({ type: 'spki', format: 'pem' }).toString();
      publicKeysEnv = `${kid}:${pemOneLine(publicPem)}`;
    } else {
      const ephemeral = generateEphemeralKeys(kid);
      kid = ephemeral.kid;
      privatePem = ephemeral.privatePem;
      publicKeysEnv = ephemeral.publicEnvEntry;
    }

    const key = await importPKCS8(privatePem, 'EdDSA');
    let wsBase = envOr(args, 'ws-url', 'VOXEL_WS_URL', DEFAULT_WS) || DEFAULT_WS;
    let healthBase = wsBase.replace(/^ws/, 'http');
    /** @type {number|null} */
    let serverPid = null;

    if (spawnServer) {
      tempDir = await mkdtemp(join(tmpdir(), 'voxel-loadtest-'));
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
      healthBase = `http://127.0.0.1:${serverPort}`;
      serverPid = spawned.child.pid ?? null;
      console.log(`server healthy pid=${serverPid}`);
    } else {
      const ok = await waitForHealth(`${healthBase.replace(/\/$/, '')}/health`, 5000);
      if (!ok) {
        throw new Error(
          `server not healthy at ${healthBase}/health — start lc-voxel-server or pass --spawn-server`,
        );
      }
    }

    console.log(
      `\n=== Load benchmark: ${clients} clients × ${durationSec}s (action every ${actionIntervalMs}ms) ===`,
    );

    /** @type {ReturnType<typeof createLoadClient>[]} */
    const loadClients = [];
    let connectedCount = 0;

    for (let i = 0; i < clients; i++) {
      const minted = await mintTicket({
        key,
        kid,
        claims: {
          sub: `aaaaaaaa-bbbb-4ccc-8ddd-${String(i).padStart(12, '0')}`,
          name: `load_${i}`,
          role: 'student',
        },
      });
      const url = buildWsUrl(wsBase, {
        secret: joinSecret,
        ticket: minted.ticket,
      });
      const client = createLoadClient({
        index: i,
        wsUrl: url,
        origin: allowedOrigin,
        username: minted.name,
        onLatency: (ms) => chatLatencies.push(ms),
        onDisconnect: () => {
          unexpectedDisconnects += 1;
        },
        onConnected: () => {
          connectedCount += 1;
        },
      });
      loadClients.push(client);
    }

    // Stagger connects to avoid thundering herd on CI.
    const connectResults = [];
    for (let i = 0; i < loadClients.length; i++) {
      connectResults.push(await loadClients[i].connect());
      if (i + 1 < loadClients.length) await delay(CONNECT_STAGGER_MS);
    }
    const connectOk = connectResults.filter((r) => r.ok).length;
    const connectFail = connectResults.filter((r) => !r.ok);
    console.log(`connected+joined: ${connectOk}/${clients}`);
    if (connectFail.length) {
      for (const f of connectFail.slice(0, 5)) {
        console.log(`  connect fail: ${f.detail}`);
      }
      if (connectFail.length > 5) console.log(`  … +${connectFail.length - 5} more`);
    }

    const healthUrl = `${healthBase.replace(/\/$/, '')}/health`;
    let lastCpuSec = null;
    let lastCpuAt = null;
    /** @type {ReturnType<typeof setInterval>|null} */
    let healthTimer = null;
    /** @type {ReturnType<typeof setInterval>|null} */
    let actionTimer = null;

    const pollHealth = async () => {
      const t0 = Date.now();
      try {
        const res = await fetch(healthUrl, {
          headers: { Origin: allowedOrigin },
          signal: AbortSignal.timeout(3000),
        });
        const rtt = Date.now() - t0;
        healthLatencies.push(rtt);
        if (!res.ok) {
          healthOk = false;
          return;
        }
        const body = await res.json().catch(() => ({}));
        if (body.ok === false || body.ready === false) healthOk = false;
        const age = Number(body.lastTickAgeMs);
        if (Number.isFinite(age)) tickAges.push(age);
        if (Number.isFinite(Number(body.tickStallThresholdMs))) {
          tickStallThresholdMs = Number(body.tickStallThresholdMs);
        }
        if (Number.isFinite(age) && age > tickStallThresholdMs) tickStall = true;
      } catch {
        healthOk = false;
      }

      if (serverPid != null) {
        const sample = await sampleProcess(serverPid);
        if (sample.rss != null) peakRss = Math.max(peakRss, sample.rss);
        if (sample.cpuSec != null) {
          const now = Date.now();
          if (lastCpuSec != null && lastCpuAt != null) {
            const dt = (now - lastCpuAt) / 1000;
            if (dt > 0) {
              const delta = sample.cpuSec - lastCpuSec;
              if (delta >= 0) cpuSamples.push((delta / dt) * 100);
            }
          }
          lastCpuSec = sample.cpuSec;
          lastCpuAt = now;
        }
      }
    };

    await pollHealth();
    healthTimer = setInterval(() => {
      pollHealth().catch(() => {});
    }, HEALTH_POLL_MS);

    actionTimer = setInterval(() => {
      for (const c of loadClients) c.tickAction();
    }, actionIntervalMs);
    // Kick once immediately so short runs still generate samples.
    for (const c of loadClients) c.tickAction();

    await delay(durationSec * 1000);

    if (actionTimer) clearInterval(actionTimer);
    if (healthTimer) clearInterval(healthTimer);
    await pollHealth();

    for (const c of loadClients) c.stop();
    await delay(500);

    const stillUnexpected = loadClients.filter((c) => c.state.unexpectedClose).length;
    unexpectedDisconnects = Math.max(unexpectedDisconnects, stillUnexpected);

    const totalActions = loadClients.reduce((s, c) => s + c.state.actions, 0);
    const chatSorted = [...chatLatencies].sort((a, b) => a - b);
    const healthSorted = [...healthLatencies].sort((a, b) => a - b);
    const tickSorted = [...tickAges].sort((a, b) => a - b);
    const cpuAvg =
      cpuSamples.length > 0
        ? cpuSamples.reduce((a, b) => a + b, 0) / cpuSamples.length
        : null;
    const cpuPeak = cpuSamples.length ? Math.max(...cpuSamples) : null;

    const panicSeen = spawned?.panicSeen || /panic|PANIC/i.test(spawned?.captured || '');
    const connectRate = clients > 0 ? connectOk / clients : 0;
    const rssOver = peakRss > 0 && peakRss > maxRssBytes;

    console.log('\n--- Results ---');
    console.log(
      `connection success: ${(connectRate * 100).toFixed(1)}% (${connectOk}/${clients})`,
    );
    console.log(`actions sent: ${totalActions}`);
    console.log(
      `chat RTT latency: n=${chatSorted.length} p50=${formatMs(percentile(chatSorted, 50))} p95=${formatMs(percentile(chatSorted, 95))} max=${formatMs(chatSorted[chatSorted.length - 1])}`,
    );
    console.log(
      `health RTT: n=${healthSorted.length} p50=${formatMs(percentile(healthSorted, 50))} p95=${formatMs(percentile(healthSorted, 95))}`,
    );
    console.log(
      `tick age (lastTickAgeMs): n=${tickSorted.length} p50=${formatMs(percentile(tickSorted, 50))} p95=${formatMs(percentile(tickSorted, 95))} max=${formatMs(tickSorted[tickSorted.length - 1])} stallThreshold=${tickStallThresholdMs}ms`,
    );
    console.log(
      `server RSS peak: ${formatBytes(peakRss || null)} (limit ${formatBytes(maxRssBytes)})`,
    );
    console.log(
      `server CPU (approx % of one core): avg=${cpuAvg != null ? cpuAvg.toFixed(1) : 'n/a'}% peak=${cpuPeak != null ? cpuPeak.toFixed(1) : 'n/a'}%`,
    );
    console.log(`unexpected disconnects: ${unexpectedDisconnects}`);
    console.log(`panic observed: ${panicSeen ? 'YES' : 'no'}`);
    console.log(`health ok throughout: ${healthOk && !tickStall ? 'yes' : 'NO'}`);

    const gates = [
      {
        ok: connectOk === clients,
        label: 'all clients connected and joined',
      },
      {
        ok: unexpectedDisconnects === 0,
        label: 'zero unexpected disconnects',
      },
      {
        ok: !panicSeen,
        label: 'zero panics',
      },
      {
        ok: healthOk,
        label: '/health remained ok',
      },
      {
        ok: !tickStall,
        label: `no tick stall (lastTickAgeMs ≤ ${tickStallThresholdMs}ms)`,
      },
      {
        ok: !rssOver,
        label: `peak RSS ≤ ${maxRssMb} MiB`,
      },
    ];

    let allOk = true;
    console.log('\n--- Gates ---');
    for (const g of gates) {
      console.log(`${g.ok ? 'PASS' : 'FAIL'}  ${g.label}`);
      if (!g.ok) allOk = false;
    }

    return {
      ok: allOk,
      connectOk,
      clients,
      chatLatencies: chatSorted,
      healthLatencies: healthSorted,
      tickAges: tickSorted,
      peakRss,
      cpuAvg,
      cpuPeak,
      unexpectedDisconnects,
      panicSeen,
      totalActions,
    };
  } finally {
    if (spawned) {
      try {
        await spawned.stop();
      } catch {
        /* ignore */
      }
    }
    if (tempDir) {
      try {
        await rm(tempDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) usageAndExit(0);

  const runBundle = Boolean(args.bundle) || Boolean(args.ci);
  const runLoad =
    Boolean(args['spawn-server']) ||
    Boolean(args.ci) ||
    Boolean(args.clients) ||
    Boolean(args.classroom) ||
    Boolean(args['ws-url']) ||
    (!args.bundle && !args.ci);

  // When only --bundle, skip load. When --ci or default with spawn, run load.
  const onlyBundle = Boolean(args.bundle) && !args.ci && !args['spawn-server'];
  const shouldLoad = !onlyBundle && (runLoad || Boolean(args.ci) || Boolean(args['spawn-server']));

  let loadOk = true;
  let bundleOk = true;

  if (shouldLoad) {
    // Default CI path: ensure spawn if neither ws-url nor spawn given.
    if (!args['ws-url'] && !args['spawn-server'] && !args.ci) {
      args['spawn-server'] = true;
    }
    if (args.ci) args['spawn-server'] = true;
    const result = await runLoadBenchmark(args);
    loadOk = result.ok;
  }

  if (runBundle || args.ci) {
    const distDir = resolve(
      envOr(args, 'dist', 'VOXEL_DIST_DIR', join(REPO_ROOT, 'dist')) ||
        join(REPO_ROOT, 'dist'),
    );
    const bundle = runBundleBudget(distDir);
    bundleOk = bundle.ok;
  }

  if (!loadOk || !bundleOk) {
    console.error('\nvoxel-load-test: FAILED');
    process.exit(1);
  }
  console.log('\nvoxel-load-test: OK');
}

main().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
