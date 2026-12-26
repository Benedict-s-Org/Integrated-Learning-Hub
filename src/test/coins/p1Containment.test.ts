import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isWeeklyCoinTransferAuthorized } from '../../../supabase/functions/weekly-coin-transfer/auth';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P1 coin containment', () => {
  it('hides Sync Coin Balances on Class Dashboard and keeps Sync Users', () => {
    const source = readRepo('src/pages/ClassDashboardPage.tsx');
    expect(source).not.toContain('Sync Coin Balances');
    expect(source).not.toContain("rpc('rebuild_user_balances')");
    expect(source).toContain('Sync Users');
    expect(source).toContain('awardCoinsGuestAware');
    expect(source).toContain('deductToiletGuestAware');
  });

  it('hides Sync All Balances on Admin Progress and keeps manual coin adjustments', () => {
    const source = readRepo('src/pages/AdminProgressPage.tsx');
    expect(source).not.toContain('Sync All Balances');
    expect(source).not.toContain("rpc('rebuild_user_balances')");
    expect(source).toContain("rpc('increment_room_coins'");
    expect(source).toContain('Bulk Edit Coins');
  });

  it('does not run Progress Log cleanup on mount and still reverts records', () => {
    const source = readRepo('src/components/admin/ProgressLog.tsx');
    expect(source).not.toContain('cleanupOldRecords');
    expect(source).toContain('coinService.revertRecord');
    expect(source).toContain('coinService.bulkRevertRecords');
  });

  it('keeps award, toilet, and revert client paths', () => {
    const source = readRepo('src/services/coinService.ts');
    expect(source).toContain("rpc('increment_room_coins'");
    expect(source).toContain("rpc('deduct_toilet_coins'");
    expect(source).toContain("rpc('revert_student_record'");
  });

  it('rejects unauthenticated weekly-coin-transfer requests and accepts the cron secret', () => {
    const unauthenticated = new Request('https://example.test/weekly-coin-transfer', {
      method: 'POST',
    });
    expect(
      isWeeklyCoinTransferAuthorized(unauthenticated, {
        cronSecret: 'weekly-secret',
        serviceKey: 'service-role-key',
      }),
    ).toBe(false);

    const authorized = new Request('https://example.test/weekly-coin-transfer', {
      method: 'POST',
      headers: { 'x-cron-secret': 'weekly-secret' },
    });
    expect(
      isWeeklyCoinTransferAuthorized(authorized, {
        cronSecret: 'weekly-secret',
        serviceKey: 'service-role-key',
      }),
    ).toBe(true);

    const serviceRole = new Request('https://example.test/weekly-coin-transfer', {
      method: 'POST',
      headers: { Authorization: 'Bearer service-role-key' },
    });
    expect(
      isWeeklyCoinTransferAuthorized(serviceRole, {
        cronSecret: 'weekly-secret',
        serviceKey: 'service-role-key',
      }),
    ).toBe(true);
  });

  it('revokes public rebuild, cleanup, and weekly-transfer execute without changing award RPCs', () => {
    const migration = readRepo('supabase/migrations/20261224181632_p1_coin_containment.sql');
    expect(migration).toContain('REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances');
    expect(migration).toContain('REVOKE EXECUTE ON FUNCTION public.cleanup_old_reverted_records');
    expect(migration).toContain('REVOKE EXECUTE ON FUNCTION public.transfer_toilet_coins_weekly');
    expect(migration).not.toContain('increment_room_coins');
    expect(migration).not.toContain('deduct_toilet_coins');
    expect(migration).not.toContain('revert_student_record');
    expect(migration).not.toContain('CREATE OR REPLACE FUNCTION');
  });
});
