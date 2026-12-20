#!/usr/bin/env node
/**
 * CI guard (PLAN 1.7 / C1.7): fail if active tree still mentions Luanti/Minetest.
 *
 * Allowed permanently:
 *   - archive/
 *   - docs/superpowers/archive/
 *   - supabase/migrations/
 *   - supabase/functions/luanti-auth/
 *
 * Allowed temporarily:
 *   - docs/superpowers/plans/2026-12-09-voxelize-embed.md (documents superseded Route A)
 *
 * Phase 1 residuals (remove from this list as Phase 3/cleanup lands):
 *   - src/pages/LearningCommunityPage.tsx
 *   - supabase/config.toml ([functions.luanti-auth])
 *   - docs/superpowers/plans/2026-10-28-luanti-community-stage1.md
 *   - .agent/codebase_manifest.md / .cursor rules that name the ban
 *   - this script and CI workflow paths that invoke it
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Built without contiguous literals so this file does not trip the scan.
const FORBIDDEN = new RegExp(['lu', 'anti'].join('') + '|' + ['mine', 'test'].join(''), 'i');

const SKIP_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  'vendor',
  'target',
  'dist',
  'dist-ssr',
  'coverage',
  '.venv',
  'venv',
  'local-markdown-pipeline',
  '.backups',
  '.dev',
  '.superpowers',
  '.turbo',
  '.cache',
]);

const ALLOW_DIR_PREFIXES = [
  'archive/',
  'docs/superpowers/archive/',
  'supabase/migrations/',
  'supabase/functions/luanti-auth/',
];

const ALLOW_FILES = new Set([
  // Mentions superseded Route A by design
  'docs/superpowers/plans/2026-12-09-voxelize-embed.md',
  // Acceptance matrix documents the guard / CI job names (banned tokens by design)
  'docs/superpowers/plans/2026-12-09-voxelize-acceptance.md',
  // Self + CI entrypoints (script path / job names contain the banned tokens)
  'scripts/check-no-luanti.mjs',
  // Phase 1 residuals — drop when cleaned up
  'src/pages/LearningCommunityPage.tsx',
  'supabase/config.toml',
  'docs/superpowers/plans/2026-10-28-luanti-community-stage1.md',
  '.agent/codebase_manifest.md',
  '.cursor/rules/voxelize-route-b.mdc',
  '.cursorignore',
]);

const TEXT_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.mdc',
  '.txt',
  '.toml',
  '.yml',
  '.yaml',
  '.rs',
  '.lua',
  '.sql',
  '.css',
  '.html',
  '.svg',
  '.env',
  '.example',
  '.gitignore',
  '.dockerignore',
  '.cursorignore',
  '.npmrc',
  '.sh',
  '.ps1',
  '.Dockerfile',
]);

const TEXT_BASENAMES = new Set([
  'Dockerfile',
  'Caddyfile',
  'LICENSE',
  'Cargo.lock',
  'Cargo.toml',
  'Makefile',
]);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isAllowed(relPosix) {
  if (ALLOW_FILES.has(relPosix)) return true;
  if (ALLOW_DIR_PREFIXES.some((prefix) => relPosix === prefix.slice(0, -1) || relPosix.startsWith(prefix))) {
    return true;
  }
  // Workflows that run this check necessarily mention the script path.
  if (relPosix.startsWith('.github/workflows/')) return true;
  return false;
}

function shouldScanFile(relPosix, absPath) {
  if (isAllowed(relPosix)) return false;
  const base = path.basename(absPath);
  const ext = path.extname(base);
  if (TEXT_BASENAMES.has(base)) return true;
  if (ext && TEXT_EXT.has(ext)) return true;
  // Extensionless text-ish configs (e.g. .env.example already covered via ext)
  if (base.startsWith('.') && !base.includes('.', 1)) return true;
  return false;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIR_NAMES.has(entry.name)) continue;
      walk(abs, out);
      continue;
    }
    if (!entry.isFile()) continue;
    const rel = toPosix(path.relative(ROOT, abs));
    if (!shouldScanFile(rel, abs)) continue;
    out.push({ abs, rel });
  }
}

function main() {
  const files = [];
  walk(ROOT, files);

  const hits = [];
  for (const { abs, rel } of files) {
    let text;
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    // Skip obvious binaries mis-detected as text
    if (text.includes('\u0000')) continue;

    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (FORBIDDEN.test(lines[i])) {
        hits.push(`${rel}:${i + 1}: ${lines[i].trim()}`);
      }
    }
  }

  if (hits.length > 0) {
    console.error('check-no-luanti: forbidden tokens found outside allowlist:\n');
    for (const hit of hits) console.error(`  ${hit}`);
    console.error(`\n${hits.length} hit(s). Move legacy refs under archive/ or update the allowlist.`);
    process.exit(1);
  }

  console.log('check-no-luanti: ok (no forbidden tokens outside allowlist)');
  process.exit(0);
}

main();
