import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatAppliedProgressAmount,
  isToiletAllowanceEvent,
  spendableCoinAmount,
  sumSpendableCoins,
} from '@/lib/progressLogSpendable';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('P7 Progress Log Option A spendable amounts', () => {
  it('counts real awards and applied penalties, and skips virtual rows', () => {
    expect(spendableCoinAmount({ message: 'P7 award (+10)', coin_amount: 10, is_virtual: false })).toBe(10);
    expect(spendableCoinAmount({ message: 'P7 penalty (-12)', coin_amount: -12, is_virtual: false })).toBe(-12);
    expect(spendableCoinAmount({ message: 'P7 zero penalty (0)', coin_amount: 0, is_virtual: false })).toBe(0);
    expect(spendableCoinAmount({ message: '回答問題 (+10)', coin_amount: 10, is_virtual: true })).toBe(0);
  });

  it('treats current and historical toilet allowance events as zero spendable change', () => {
    expect(isToiletAllowanceEvent('Toilet/Break (剩餘: 80)')).toBe(true);
    expect(isToiletAllowanceEvent('Toilet/Break')).toBe(true);
    expect(isToiletAllowanceEvent('Toilet/Break (Recess/After School)')).toBe(true);
    expect(isToiletAllowanceEvent('Weekly Toilet/Break Bonus (+100)')).toBe(false);
    expect(spendableCoinAmount({ message: 'Toilet/Break (剩餘: 80)', coin_amount: 0 })).toBe(0);
    expect(spendableCoinAmount({ message: 'Toilet/Break (剩餘: 60)', coin_amount: -20 })).toBe(0);
    expect(spendableCoinAmount({ message: 'Weekly Toilet/Break Bonus (+100)', coin_amount: 100 })).toBe(100);
  });

  it('excludes reverted originals so a reversal is not counted twice', () => {
    expect(spendableCoinAmount({
      message: 'P7 award (+10)',
      coin_amount: 10,
      is_reverted: true,
    })).toBe(0);
    expect(formatAppliedProgressAmount({ coin_amount: -12, requested_amount: -20 })).toBe('-12 (requested -20)');
    expect(formatAppliedProgressAmount({ coin_amount: 0, requested_amount: -20 })).toBe('0 (requested -20)');
    expect(sumSpendableCoins([
      { message: 'P7 award (+10)', coin_amount: 10, is_reverted: false },
      { message: 'P7 award (+10)', coin_amount: 10, is_reverted: true },
      { message: '回答問題 (+10)', coin_amount: 10, is_virtual: true },
      { message: 'Toilet/Break (剩餘: 80)', coin_amount: -20 },
    ])).toBe(10);
  });
});

describe('P7 Progress Log Option A reader wiring', () => {
  it('keeps the existing layout and uses spendable totals plus live coins', () => {
    const source = readRepo('src/components/admin/ProgressLog.tsx');
    expect(source).toContain('spendableCoinAmount');
    expect(source).toContain('Current Balance');
    expect(source).toContain('Brought Forward change');
    expect(source).toContain('Cumulative change');
    expect(source).toContain("from('user_room_data')");
    expect(source).toContain('Export Excel');
    expect(source).toContain('selectedClass');
    expect(source).toContain('selectedMonth');
    expect(source).toContain('selectedYear');
    expect(source).not.toContain('cleanupOldRecords');
    expect(source).toContain('coinService.revertRecord');
  });

  it('does not change Google Sheets or start Option B', () => {
    const sheet = readRepo('src/lib/progressLogSheet/buildGrid.ts');
    const progress = readRepo('src/components/admin/ProgressLog.tsx');
    expect(sheet).toContain('cell.homework += r.coin_amount || 0');
    expect(progress).not.toContain('running balance view');
    expect(progress).not.toContain('Option B');
  });
});
