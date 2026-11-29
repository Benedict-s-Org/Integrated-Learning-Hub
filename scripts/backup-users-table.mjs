/**
 * Export public.users to .dev/backups/users-<timestamp>.json
 * Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (never commit the key).
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!url || !key) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running.');
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.dev', 'backups');
await mkdir(outDir, { recursive: true });

const select =
  'id,username,display_name,class,class_number,role,ecas,managed_by_id,spelling_level,reading_rearranging_level,reading_proofreading_level,memorization_level,proofreading_level,created_at,updated_at';

const pageSize = 1000;
let from = 0;
const rows = [];

while (true) {
  const to = from + pageSize - 1;
  const res = await fetch(`${url}/rest/v1/users?select=${select}&order=id&offset=${from}&limit=${pageSize}`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: 'count=exact',
      Range: `${from}-${to}`,
    },
  });
  if (!res.ok) {
    console.error('Export failed:', res.status, await res.text());
    process.exit(1);
  }
  const batch = await res.json();
  if (!Array.isArray(batch) || batch.length === 0) break;
  rows.push(...batch);
  if (batch.length < pageSize) break;
  from += pageSize;
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = path.join(outDir, `users-${stamp}.json`);
await writeFile(
  outPath,
  JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      project_ref: 'lpyhtbvycxqjjqpwjxyh',
      row_count: rows.length,
      rows,
    },
    null,
    2,
  ),
  'utf8',
);

console.log(`Wrote ${rows.length} users → ${outPath}`);
