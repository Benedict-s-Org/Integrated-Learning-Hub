import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P6 retrospective holiday correction', () => {
  it('adds an admin correction path that reuses verified P5 settlement inputs', () => {
    const migration = readRepo('supabase/migrations/20261225094751_p6_holiday_correction.sql');
    expect(migration).toContain('correct_weekly_holiday_settlement');
    expect(migration).toContain("p_operation_class = 'holiday_correction'");
    expect(migration).toContain('holiday_correction:');
    expect(migration).toContain('v_existing_corrections');
    expect(migration).toContain('unverifiable settlement inputs');
    expect(migration).toContain('Holiday start date must be saved through the admin correction path');
    expect(migration).toContain('Only an admin can correct holiday settlement');
    expect(migration).not.toContain('CHECK (coins');
  });

  it('saves the start date through the admin RPC and keeps the staff holiday toggle', () => {
    const service = readRepo('src/services/holidayService.ts');
    const dashboard = readRepo('src/pages/ClassDashboardPage.tsx');
    expect(service).toContain("rpc('correct_weekly_holiday_settlement'");
    expect(service).toContain('holiday_start_date');
    expect(dashboard).toContain('Save Holiday Start');
    expect(dashboard).toContain('handleToggleHoliday');
    expect(dashboard).toContain('toggleGlobalHoliday');
  });
});
