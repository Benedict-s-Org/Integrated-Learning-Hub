import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  resolve(__dirname, '../../../supabase/migrations/20261225085746_p2_coin_additive_schema.sql'),
  'utf8',
);

describe('P2 additive coin schema', () => {
  it('adds only the approved journal, Progress Log, cooldown, and holiday-start fields', () => {
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS operation_id UUID');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS idempotency_key TEXT');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS operation_class TEXT');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS requested_amount INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS applied_amount INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS balance_before INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS balance_after INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS student_record_id UUID');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS reverses_operation_id UUID');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS week_start DATE');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS allowance_at_settlement INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS holiday_count_used INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS credited_amount INTEGER');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS last_lesson_toilet_at TIMESTAMPTZ');
    expect(migration).toContain("VALUES ('holiday_start_date', '')");
  });

  it('keeps uniqueness only when operation fields are present', () => {
    expect(migration).toContain('coin_transactions_operation_id_uidx');
    expect(migration).toContain('coin_transactions_idempotency_key_uidx');
    expect(migration).toContain('student_records_operation_id_uidx');
    expect(migration).toContain('WHERE operation_id IS NOT NULL');
    expect(migration).toContain('WHERE idempotency_key IS NOT NULL');
  });

  it('does not rewrite balances, replace functions, or change grants', () => {
    expect(migration).not.toMatch(/\bUPDATE\b/i);
    expect(migration).not.toMatch(/\bDELETE FROM\b/i);
    expect(migration).not.toContain('rebuild_user_balances');
    expect(migration).not.toContain('CREATE OR REPLACE FUNCTION');
    expect(migration).not.toContain('DROP FUNCTION');
    expect(migration).not.toContain('REVOKE ');
    expect(migration).not.toContain('GRANT ');
    expect(migration).not.toContain('CHECK (coins');
    expect(migration).not.toContain('apply_coin_operation');
  });
});
