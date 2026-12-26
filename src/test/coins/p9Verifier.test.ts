import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P9 rebuild retirement and cleanup hygiene', () => {
  it('retires rebuild_user_balances as a balance-writing function', () => {
    const migration = readRepo('supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.rebuild_user_balances');
    expect(migration).toContain('rebuild_user_balances is retired as a balance write tool');
    expect(migration).toContain('read-only coin discrepancy report');
    expect(migration).not.toContain('SET coins = 0');
    expect(migration).not.toContain('SET virtual_coins = 0');
    expect(migration).not.toMatch(/UPDATE public\.user_room_data/);
  });

  it('keeps cleanup as Progress Log hygiene that cannot change coins or virtual_coins', () => {
    const migration = readRepo('supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.cleanup_old_reverted_records');
    expect(migration).toContain('DELETE FROM public.student_records');
    expect(migration).toContain('is_reverted = TRUE');
    expect(migration).not.toMatch(/UPDATE public\.user_room_data/);
    expect(migration).not.toContain('coins =');
    expect(migration).not.toContain('virtual_coins =');
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.handle_student_record_deletion');
    expect(migration).toContain('RETURN OLD;');
  });

  it('keeps rebuild and cleanup revoked from public callers', () => {
    const migration = readRepo('supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql');
    expect(migration).toContain('REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances');
    expect(migration).toContain('REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records');
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.rebuild_user_balances(UUID) TO service_role');
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.cleanup_old_reverted_records() TO service_role');
  });

  it('does not restore Sync buttons or Progress Log mount cleanup', () => {
    const dashboard = readRepo('src/pages/ClassDashboardPage.tsx');
    const admin = readRepo('src/pages/AdminProgressPage.tsx');
    const progress = readRepo('src/components/admin/ProgressLog.tsx');
    expect(dashboard).not.toContain('Sync Coin Balances');
    expect(dashboard).not.toContain("rpc('rebuild_user_balances')");
    expect(admin).not.toContain('Sync All Balances');
    expect(admin).not.toContain("rpc('rebuild_user_balances')");
    expect(progress).not.toContain('cleanupOldRecords');
    expect(progress).toContain('coinService.revertRecord');
    expect(progress).toContain('Reverted records are kept until a later cleanup is approved');
  });

  it('reuses the P8 read-only discrepancy report instead of a second review system', () => {
    const report = readRepo('src/lib/coinDiscrepancyReport.ts');
    const script = readRepo('scripts/coin-discrepancy-report.mjs');
    const migration = readRepo('supabase/migrations/20261225183000_p9_retire_rebuild_cleanup.sql');
    expect(report).toContain('buildCoinDiscrepancyReport');
    expect(script).toContain('read-only');
    expect(script).not.toContain('rebuild_user_balances');
    expect(migration).toContain('read-only coin discrepancy report');
    expect(migration).not.toContain('CREATE TABLE');
  });
});
