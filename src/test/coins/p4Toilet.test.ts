import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P4 toilet allowance writer', () => {
  it('routes lesson-time toilet visits through the kernel with cooldown and allowance gate', () => {
    const migration = readRepo('supabase/migrations/20261225093258_p4_toilet_allowance_cooldown.sql');
    expect(migration).toContain("p_operation_class = 'toilet_allowance'");
    expect(migration).toContain('Insufficient toilet allowance');
    expect(migration).toContain('Toilet/Break cooldown active');
    expect(migration).toContain("INTERVAL '180 seconds'");
    expect(migration).toContain('last_lesson_toilet_at');
    expect(migration).toContain('coin_amount');
    expect(migration).not.toContain('transfer_toilet_coins_weekly');
    expect(migration).not.toContain('CHECK (coins');
  });

  it('sends a per-click toilet operation id and keeps free-time logging', () => {
    const service = readRepo('src/services/coinService.ts');
    const dashboard = readRepo('src/pages/ClassDashboardPage.tsx');
    expect(service).toContain("rpc('deduct_toilet_coins'");
    expect(service).toContain('p_operation_id: crypto.randomUUID()');
    expect(dashboard).toContain('Toilet/Break (Recess/After School)');
    expect(dashboard).toContain("rpc('insert_audited_student_record'");
    expect(dashboard).toContain('currentToiletCoins < 20');
  });
});
