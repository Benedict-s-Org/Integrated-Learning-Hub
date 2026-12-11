#!/usr/bin/env node
/**
 * PLAN 2.3 / Phase 2 §4: generate an Ed25519 (EdDSA) PEM key pair for voxel tickets.
 *
 * Prints keys to stdout only. Does not write secrets into the repo.
 *
 * Usage:
 *   node scripts/gen-voxel-keys.mjs
 *   node scripts/gen-voxel-keys.mjs --kid k2026-12
 *   node scripts/gen-voxel-keys.mjs --kid dev-
 *
 * --kid is optional. If omitted, a `dev-<hex>` kid is generated.
 * If the value ends with `-` (e.g. `dev-`), a short random suffix is appended.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';

function parseKidArg(argv) {
  const idx = argv.indexOf('--kid');
  if (idx === -1) return null;
  const value = argv[idx + 1];
  if (!value || value.startsWith('--')) {
    console.error('Usage: node scripts/gen-voxel-keys.mjs [--kid <kid-or-prefix>]');
    process.exit(1);
  }
  return value;
}

function resolveKid(raw) {
  if (!raw) {
    return `dev-${randomBytes(4).toString('hex')}`;
  }
  if (raw.endsWith('-')) {
    return `${raw}${randomBytes(4).toString('hex')}`;
  }
  return raw;
}

function pemOneLine(pem) {
  return String(pem).trim().replace(/\r?\n/g, '\\n');
}

const kid = resolveKid(parseKidArg(process.argv.slice(2)));
const { publicKey, privateKey } = generateKeyPairSync('ed25519');

const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

const isDevKid = kid.startsWith('dev-');

console.log('=== Voxel ticket Ed25519 key pair ===');
console.log(`kid: ${kid}`);
if (isDevKid) {
  console.log('note: kid starts with "dev-" — for local/dev only (production must reject these).');
}
console.log('');
console.log('--- Private key (Supabase Edge Function secret VOXEL_TICKET_PRIVATE_KEY) ---');
console.log('Store only as a Supabase secret. Never commit, never put in voxel/.env.');
console.log(privatePem.trimEnd());
console.log('');
console.log('--- Public key (voxel-server env VOXEL_TICKET_PUBLIC_KEYS) ---');
console.log('One entry is kid + one-line PEM. Multiple keys: comma-separated.');
console.log(`${kid}:${pemOneLine(publicPem)}`);
console.log('');
console.log('--- Public key PEM (raw) ---');
console.log(publicPem.trimEnd());
console.log('');
console.log('Rotation (S13): add the new public entry to VOXEL_TICKET_PUBLIC_KEYS first,');
console.log('switch VOXEL_TICKET_PRIVATE_KEY (+ kid) on the Edge Function, wait ~2 minutes,');
console.log('then remove the old public entry.');
console.log('');
console.log('This script does not write files. Copy values manually into secrets/env.');
