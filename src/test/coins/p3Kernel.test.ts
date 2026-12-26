import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P3 unified coin kernel', () => {
  it('installs the kernel, wrappers, and neutralized delete trigger', () => {
    const kernel = readRepo('supabase/migrations/20261225090724_p3_coin_kernel_award_reversal.sql');
    const fix = readRepo('supabase/migrations/20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql');
    expect(kernel).toContain('CREATE OR REPLACE FUNCTION public.apply_coin_operation');
    expect(kernel).toContain('FOR UPDATE');
    expect(kernel).toContain('CREATE OR REPLACE FUNCTION public.handle_student_record_deletion');
    expect(kernel).toContain('RETURN OLD;');
    expect(kernel).not.toContain('CHECK (coins');
    expect(fix).toContain('DROP FUNCTION IF EXISTS public.increment_room_coins(uuid, integer, text, uuid, uuid, boolean);');
    expect(fix).toContain("current_setting('app.coin_internal_award', TRUE) IS DISTINCT FROM 'morning_duty'");
    expect(fix).toContain('Record is already reverted');
  });

  it('sends per-operation ids from coinService and Admin Progress', () => {
    const service = readRepo('src/services/coinService.ts');
    const admin = readRepo('src/pages/AdminProgressPage.tsx');
    expect(service).toContain('p_operation_id: crypto.randomUUID()');
    expect(admin).toContain('p_operation_id: crypto.randomUUID()');
    expect(admin).toContain("rpc('increment_room_coins'");
  });

  it('keeps homework overwrite on revert and Student History on coin revert', () => {
    const dashboard = readRepo('src/pages/ClassDashboardPage.tsx');
    const history = readRepo('src/components/admin/tabs/StudentHistory.tsx');
    expect(dashboard).toContain(".eq('is_reverted', false)");
    expect(dashboard).toContain("rpc('revert_homework_record'");
    expect(history).toContain('coinService.revertRecord');
    expect(history).not.toContain(".from('student_records')\n                .delete()");
  });

  it('keeps homework coins_awarded in sync after P3 revert and ignores soft-reverted rows', () => {
    const kernel = readRepo('supabase/migrations/20261225090724_p3_coin_kernel_award_reversal.sql');
    const fix = readRepo('supabase/migrations/20261225091208_p3_coin_kernel_overload_and_reversal_fix.sql');
    expect(kernel).toContain('v_remaining_awarded');
    expect(kernel).toContain('coins_awarded = v_remaining_awarded');
    expect(kernel).toMatch(/SELECT COALESCE\(SUM\(coin_amount\), 0\)[\s\S]*COALESCE\(is_reverted, FALSE\) = FALSE/);
    expect(fix).toContain('v_has_homework_record');
    expect(fix).toContain('v_current_awarded := 0');
    expect(fix).toContain('COALESCE(sr.is_reverted, FALSE) = FALSE');
  });
});
