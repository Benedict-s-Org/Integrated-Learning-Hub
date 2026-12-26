#!/usr/bin/env node
/**
 * P8 read-only historical coin discrepancy report.
 * Local restore / synthetic data only. Does not correct balances.
 */
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const LOCAL_URL = process.env.LH_LOCAL_URL || 'http://127.0.0.1:55321';
const LOCAL_DB_CONTAINER = process.env.LH_LOCAL_DB_CONTAINER || 'supabase_db_lpyhtbvycxqjjqpwjxyh';

function assertLocalOnly(url) {
  const value = String(url || '');
  if (value.includes('supabase.co') || value.includes('learninghub.benedicttsang.uk')) {
    throw new Error('P8 report refuses production URLs.');
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(value.replace(/\/$/, ''))) {
    throw new Error('P8 report is local-only and requires a 127.0.0.1 or localhost URL.');
  }
}

function selectJson(sql) {
  const result = spawnSync(
    'docker',
    ['exec', '-i', LOCAL_DB_CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-t', '-A', '-c', sql],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(result.stderr || 'Local SELECT failed.');
  }
  const text = (result.stdout || '').trim();
  if (!text) return [];
  return JSON.parse(text);
}

assertLocalOnly(LOCAL_URL);

const rooms = selectJson(`
  SELECT COALESCE(json_agg(row_to_json(r)), '[]'::json)
  FROM (
    SELECT user_id, coins, virtual_coins, toilet_coins, house_level, inventory
    FROM public.user_room_data
  ) r
`);
const records = selectJson(`
  SELECT COALESCE(json_agg(row_to_json(r)), '[]'::json)
  FROM (
    SELECT id, student_id, message, coin_amount, is_reverted, is_virtual, is_deleted, is_internal, operation_id, created_at
    FROM public.student_records
  ) r
`);
const transactions = selectJson(`
  SELECT COALESCE(json_agg(row_to_json(r)), '[]'::json)
  FROM (
    SELECT id, user_id, amount, reason, operation_id, operation_class, applied_amount, student_record_id, reverses_operation_id, credited_amount, created_at
    FROM public.coin_transactions
  ) r
`);

const classifierPath = pathToFileURL(resolve('src/lib/coinDiscrepancyReport.ts')).href;
const { buildCoinDiscrepancyReport } = await import(classifierPath);
const report = buildCoinDiscrepancyReport({ rooms, records, transactions });

const pupilIds = (process.env.LH_P8_PUPIL_IDS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const findings = pupilIds.length
  ? report.findings.filter((finding) => pupilIds.includes(finding.pupilId))
  : report.findings;

const counts = {};
for (const finding of findings) {
  const key = `${finding.class}:${finding.kind}`;
  counts[key] = (counts[key] || 0) + 1;
}

console.log('P8 read-only historical coin discrepancy report');
console.log('autoCorrected=false');
console.log(`findings=${findings.length}`);
for (const [key, count] of Object.entries(counts).sort()) {
  console.log(`${key}=${count}`);
}
for (const finding of findings) {
  console.log([
    finding.class,
    finding.kind,
    finding.pupilId,
    finding.summary,
    finding.liveCoins == null ? '' : `live=${finding.liveCoins}`,
    finding.spendableLogTotal == null ? '' : `spendableLog=${finding.spendableLogTotal}`,
    finding.storedToiletAmount == null ? '' : `storedToilet=${finding.storedToiletAmount}`,
    finding.virtualCoins == null ? '' : `virtual=${finding.virtualCoins}`,
    finding.virtualLogTotal == null ? '' : `virtualLog=${finding.virtualLogTotal}`,
  ].filter(Boolean).join(' | '));
}
