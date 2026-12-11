#!/usr/bin/env node
/**
 * PLAN 5.1 / C5.1 — self-contained Playwright E2E stack:
 *   1) ephemeral Ed25519 key pair
 *   2) lc-voxel-server (ticket auth, no anon)
 *   3) local mint HTTP (POST /mint → short-lived EdDSA ticket)
 *   4) Vite DEV server with VITE_VOXEL_E2E=1 + /voxel-e2e harness
 *
 * Playwright webServer command. Stays alive until SIGINT/SIGTERM.
 */
import { createServer } from 'node:http';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer as createNetServer } from 'node:net';
import { importPKCS8, SignJWT } from 'jose';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

const EXPECTED_ISS = 'lh-hub';
const EXPECTED_AUD = 'lc-voxel';
const EXPECTED_WORLD = 'lc-mvp';
const JOIN_SECRET = process.env.VITE_VOXEL_JOIN_SECRET || 'dev';
const E2E_HOST = process.env.VOXEL_E2E_HOST || 'hub.e2e.test';
const E2E_ORIGIN_PORT = Number(process.env.VOXEL_E2E_PORT || 5180);
const ALLOWED_ORIGIN = `http://${E2E_HOST}:${E2E_ORIGIN_PORT}`;
const KID = 'e2e-k1';
const TRANSPORT_SECRET =
  process.env.VOXEL_TRANSPORT_SECRET ||
  'e2e-transport-secret-32bytes-min!!';

function pemOneLine(pem) {
  return String(pem).replace(/\r?\n/g, '\\n');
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

function resolveServerBin() {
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
    'lc-voxel-server binary not found. Build with: cargo build --release (in voxel-server/)',
  );
}

function getFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createNetServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
    });
    srv.on('error', reject);
  });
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

async function mintTicket(privateKey, kid, claims) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sub: claims.sub,
    name: claims.name,
    role: claims.role,
    world: EXPECTED_WORLD,
  })
    .setProtectedHeader({ alg: 'EdDSA', kid })
    .setIssuer(EXPECTED_ISS)
    .setAudience(EXPECTED_AUD)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + 60)
    .setJti(randomUUID())
    .sign(privateKey);
}

function startMintServer({ port, privateKey, kid, publicWsUrl }) {
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (req.method === 'POST' && (url.pathname === '/mint' || url.pathname === '/')) {
      try {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        const role = ['student', 'class_staff', 'admin'].includes(body.role)
          ? body.role
          : 'student';
        const sub = String(body.sub || randomUUID());
        const name = String(body.name || 'e2e_user')
          .replace(/[^A-Za-z0-9_]/g, '_')
          .slice(0, 20);
        const ticket = await mintTicket(privateKey, kid, { sub, name, role });
        const expiresAt = new Date(Date.now() + 60_000).toISOString();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ticket,
            wsUrl: publicWsUrl,
            world: EXPECTED_WORLD,
            expiresAt,
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message || String(err) }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });

  return new Promise((resolveListen) => {
    server.listen(port, '127.0.0.1', () => resolveListen(server));
  });
}

async function spawnVoxelServer({ bin, port, publicKeysEnv, dataDir, logPath }) {
  const logStream = createWriteStream(logPath, { flags: 'a' });
  let captured = '';
  const env = {
    ...process.env,
    RUST_LOG: process.env.RUST_LOG || 'info',
    VOXEL_PORT: String(port),
    VOXEL_BIND_ADDR: '127.0.0.1',
    VOXEL_DATA_DIR: dataDir,
    VOXEL_JOIN_SECRET: JOIN_SECRET,
    VOXEL_TRANSPORT_SECRET: TRANSPORT_SECRET,
    VOXEL_TICKET_PUBLIC_KEYS: publicKeysEnv,
    VOXEL_ALLOWED_ORIGINS: ALLOWED_ORIGIN,
  };
  delete env.VOXEL_DEV_ALLOW_ANON;

  const child = spawn(bin, [], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    cwd: REPO_ROOT,
  });

  const onChunk = (buf) => {
    const text = buf.toString();
    captured += text;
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
      `voxel-server did not become healthy on :${port}` +
        (tail ? `\n--- server output ---\n${tail}` : ''),
    );
  }

  return {
    child,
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

function spawnVite({ serverPort, mintPort }) {
  const env = {
    ...process.env,
    VITE_VOXEL_E2E: '1',
    VITE_VOXEL_JOIN_SECRET: JOIN_SECRET,
    VITE_VOXEL_SERVER_URL: '/vx',
    VOXEL_E2E_SERVER_PORT: String(serverPort),
    VOXEL_E2E_MINT_PORT: String(mintPort),
    // Dummy Supabase env so accidental imports do not crash the harness graph.
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321',
    VITE_SUPABASE_ANON_KEY:
      process.env.VITE_SUPABASE_ANON_KEY ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e2e.dummy',
  };

  const child = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', '--host', '127.0.0.1', '--port', String(E2E_ORIGIN_PORT), '--strictPort'],
    {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell: process.platform === 'win32',
    },
  );

  child.stdout.on('data', (buf) => process.stdout.write(`[vite] ${buf}`));
  child.stderr.on('data', (buf) => process.stderr.write(`[vite] ${buf}`));

  return {
    child,
    stop: async () => {
      if (child.exitCode !== null) return;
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
    },
  };
}

async function main() {
  const keys = generateEphemeralKeys(KID);
  const privateKey = await importPKCS8(keys.privatePem, 'EdDSA');
  const bin = resolveServerBin();
  const serverPort = await getFreePort();
  const mintPort = await getFreePort();
  const dataDir = await mkdtemp(join(tmpdir(), 'lh-voxel-e2e-'));
  const logDir = join(REPO_ROOT, '.dev', 'voxel-e2e');
  mkdirSync(logDir, { recursive: true });
  const logPath = join(logDir, 'server.log');

  const statePath = join(logDir, 'runtime.json');
  writeFileSync(
    statePath,
    JSON.stringify(
      {
        host: E2E_HOST,
        origin: ALLOWED_ORIGIN,
        vitePort: E2E_ORIGIN_PORT,
        serverPort,
        mintPort,
        kid: KID,
        joinSecret: JOIN_SECRET,
      },
      null,
      2,
    ),
  );

  console.log(`[voxel-e2e] spawning lc-voxel-server on :${serverPort}`);
  const voxel = await spawnVoxelServer({
    bin,
    port: serverPort,
    publicKeysEnv: keys.publicEnvEntry,
    dataDir,
    logPath,
  });

  // Browser reaches voxel-server through Vite's /vx and /ws proxies.
  const publicWsUrl = `ws://${E2E_HOST}:${E2E_ORIGIN_PORT}/vx`;
  const mint = await startMintServer({
    port: mintPort,
    privateKey,
    kid: KID,
    publicWsUrl,
  });
  console.log(`[voxel-e2e] mint server on :${mintPort}`);

  const vite = spawnVite({ serverPort, mintPort });
  // Probe loopback only — hub.e2e.test is resolved inside Chromium via host-resolver-rules.
  const loopbackReady = await waitForHealth(
    `http://127.0.0.1:${E2E_ORIGIN_PORT}/voxel-e2e`,
    120000,
  );
  if (!loopbackReady) {
    await vite.stop();
    await voxel.stop();
    mint.close();
    throw new Error('Vite E2E harness did not become ready on loopback');
  }

  console.log(`[voxel-e2e] ready at ${ALLOWED_ORIGIN}/voxel-e2e`);
  console.log(`[voxel-e2e] loopback http://127.0.0.1:${E2E_ORIGIN_PORT}/voxel-e2e`);
  console.log(`[voxel-e2e] runtime ${statePath}`);

  const shutdown = async () => {
    console.log('[voxel-e2e] shutting down…');
    await vite.stop();
    await voxel.stop();
    await new Promise((r) => mint.close(r));
    try {
      await rm(dataDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  // Keep alive.
  await new Promise(() => undefined);
}

main().catch((err) => {
  console.error('[voxel-e2e] fatal:', err);
  process.exit(1);
});
