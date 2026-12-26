import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P5 weekly toilet settlement', () => {
  it('settles the preceding school week through the kernel and keeps the Sunday cron', () => {
    const migration = readRepo('supabase/migrations/20261225094208_p5_weekly_settlement.sql');
    const cron = readRepo('supabase/migrations/20260310000003_schedule_weekly_transfer_cron.sql');
    expect(migration).toContain("p_operation_class = 'weekly_bonus'");
    expect(migration).toContain('coin_settled_school_week_start');
    expect(migration).toContain("weekly_bonus:' || to_char(v_week_start, 'YYYY-MM-DD')");
    expect(migration).toContain('allowance_at_settlement');
    expect(migration).toContain('holiday_count_used');
    expect(migration).toContain('credited_amount');
    expect(migration).toContain('GREATEST(0, v_allowance - (v_holiday_count * 20))');
    expect(migration).toContain('toilet_coins = 100');
    expect(migration).toContain('FOR UPDATE');
    expect(migration).not.toContain('correct_weekly_holiday_settlement');
    expect(migration).not.toContain('CHECK (coins');
    expect(cron).toContain("'0 16 * * 6'");
    expect(cron).toContain('weekly-toilet-coin-transfer');
    const grants = readRepo('supabase/migrations/20261225094300_p5_weekly_helper_grants.sql');
    expect(grants).toContain('REVOKE ALL ON FUNCTION public.coin_settled_school_week_start');
    expect(grants).toContain('REVOKE ALL ON FUNCTION public.coin_weekly_holiday_count');
  });

  it('does not add holiday retroactive correction or change deferred client paths', () => {
    const migration = readRepo('supabase/migrations/20261225094208_p5_weekly_settlement.sql');
    const dashboard = readRepo('src/pages/ClassDashboardPage.tsx');
    expect(migration).not.toContain('holiday_start_date');
    expect(dashboard).toContain('deductToiletGuestAware');
    expect(dashboard).toContain('Toilet/Break (Recess/After School)');
  });
});
