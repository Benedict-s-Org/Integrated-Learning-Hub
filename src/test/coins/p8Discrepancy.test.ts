import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCoinDiscrepancyReport,
  type CoinDiscrepancySnapshot,
} from '@/lib/coinDiscrepancyReport';

const root = resolve(__dirname, '../../..');

function readRepo(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

function findingsOf(
  snapshot: CoinDiscrepancySnapshot,
  pupilId: string,
  discrepancyClass: string,
) {
  return buildCoinDiscrepancyReport(snapshot).findings.filter(
    (finding) => finding.pupilId === pupilId && finding.class === discrepancyClass,
  );
}

const STARTER_INVENTORY = ['hk_stool', 'hk_table', 'hk_bed', 'basement_stairs'];

function emptySnapshot(): CoinDiscrepancySnapshot {
  return { rooms: [], records: [], transactions: [] };
}

describe('P8 historical coin discrepancy classifier', () => {
  it('does not treat Progress Log totals as live balances when they already agree after spendable filters', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-aligned', coins: 40, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [
        {
          id: 'rec-award',
          student_id: 'p8-aligned',
          message: 'P8 award (+40)',
          coin_amount: 40,
          operation_id: 'op-award',
        },
        {
          id: 'rec-virtual',
          student_id: 'p8-aligned',
          message: '回答問題 (+10)',
          coin_amount: 10,
          is_virtual: true,
        },
        {
          id: 'rec-toilet',
          student_id: 'p8-aligned',
          message: 'Toilet/Break (剩餘: 80)',
          coin_amount: -20,
        },
      ],
      transactions: [
        {
          id: 'tx-award',
          user_id: 'p8-aligned',
          amount: 40,
          reason: 'P8 award',
          operation_id: 'op-award',
          student_record_id: 'rec-award',
        },
      ],
    };

    const report = buildCoinDiscrepancyReport(snapshot);
    expect(report.readOnly).toBe(true);
    expect(report.autoCorrected).toBe(false);
    expect(findingsOf(snapshot, 'p8-aligned', 'H1')).toHaveLength(0);
  });

  it('reports H1 when live coins disagree with spendable Progress Log totals without assuming they must match', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h1', coins: 70, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-h1',
        student_id: 'p8-h1',
        message: 'P8 award (+50)',
        coin_amount: 50,
        operation_id: 'op-h1',
      }],
      transactions: [{
        id: 'tx-h1',
        user_id: 'p8-h1',
        amount: 50,
        reason: 'P8 award',
        operation_id: 'op-h1',
        student_record_id: 'rec-h1',
      }],
    };

    const [finding] = findingsOf(snapshot, 'p8-h1', 'H1');
    expect(finding).toBeTruthy();
    expect(finding.kind).toBe('genuine_discrepancy');
    expect(finding.liveCoins).toBe(70);
    expect(finding.spendableLogTotal).toBe(50);
    expect(finding.summary).toMatch(/review/i);
    expect(finding.summary).not.toMatch(/rebuild/i);
  });

  it('classifies an H1 gap caused only by historical toilet stored amounts as expected', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h1-toilet', coins: 80, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [
        {
          id: 'rec-award-toilet',
          student_id: 'p8-h1-toilet',
          message: 'P8 award (+100)',
          coin_amount: 100,
          operation_id: 'op-award-toilet',
        },
        {
          id: 'rec-hist-toilet',
          student_id: 'p8-h1-toilet',
          message: 'Toilet/Break (剩餘: 80)',
          coin_amount: -20,
        },
      ],
      transactions: [{
        id: 'tx-award-toilet',
        user_id: 'p8-h1-toilet',
        amount: 100,
        reason: 'P8 award',
        operation_id: 'op-award-toilet',
        student_record_id: 'rec-award-toilet',
      }],
    };

    const [finding] = findingsOf(snapshot, 'p8-h1-toilet', 'H1');
    expect(finding.kind).toBe('expected_historical');
    expect(finding.liveCoins).toBe(80);
    expect(finding.spendableLogTotal).toBe(100);
  });

  it('reports historical toilet rows as weekly allowance events, not missing spendable deductions', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h2', coins: 100, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-h2',
        student_id: 'p8-h2',
        message: 'Toilet/Break (剩餘: 60)',
        coin_amount: -20,
      }],
      transactions: [],
    };

    const [finding] = findingsOf(snapshot, 'p8-h2', 'H2');
    expect(finding.kind).toBe('expected_historical');
    expect(finding.storedToiletAmount).toBe(-20);
    expect(finding.summary).toMatch(/allowance/i);
    expect(finding.summary).toMatch(/Review the stored coin_amount as allowance history/i);
  });

  it('excludes virtual coins from spendable H1 and reports H8 when virtual totals disagree', () => {
    const aligned: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h8-ok', coins: 0, virtual_coins: 10, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-virtual-ok',
        student_id: 'p8-h8-ok',
        message: '回答問題 (+10)',
        coin_amount: 10,
        is_virtual: true,
        operation_id: 'op-virtual-ok',
      }],
      transactions: [{
        id: 'tx-virtual-ok',
        user_id: 'p8-h8-ok',
        amount: 10,
        reason: '回答問題 (Virtual)',
        operation_id: 'op-virtual-ok',
        student_record_id: 'rec-virtual-ok',
      }],
    };
    expect(findingsOf(aligned, 'p8-h8-ok', 'H1')).toHaveLength(0);
    expect(findingsOf(aligned, 'p8-h8-ok', 'H8')).toHaveLength(0);

    const drifted: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h8', coins: 25, virtual_coins: 5, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [
        {
          id: 'rec-spend',
          student_id: 'p8-h8',
          message: 'P8 award (+25)',
          coin_amount: 25,
          operation_id: 'op-spend',
        },
        {
          id: 'rec-virtual',
          student_id: 'p8-h8',
          message: '回答問題 (+10)',
          coin_amount: 10,
          is_virtual: true,
          operation_id: 'op-virtual',
        },
      ],
      transactions: [
        {
          id: 'tx-spend',
          user_id: 'p8-h8',
          amount: 25,
          reason: 'P8 award',
          operation_id: 'op-spend',
          student_record_id: 'rec-spend',
        },
        {
          id: 'tx-virtual',
          user_id: 'p8-h8',
          amount: 10,
          reason: '回答問題 (Virtual)',
          operation_id: 'op-virtual',
          student_record_id: 'rec-virtual',
        },
      ],
    };
    expect(findingsOf(drifted, 'p8-h8', 'H1')).toHaveLength(0);
    const [h8] = findingsOf(drifted, 'p8-h8', 'H8');
    expect(h8.kind).toBe('genuine_discrepancy');
    expect(h8.virtualCoins).toBe(5);
    expect(h8.virtualLogTotal).toBe(10);
  });

  it('reports unpaid shop or house state only when it exceeds the starter room and no shop ledger exists', () => {
    const starter = emptySnapshot();
    starter.rooms.push({
      user_id: 'p8-h3-starter',
      coins: 0,
      virtual_coins: 0,
      house_level: 1,
      inventory: STARTER_INVENTORY,
    });
    expect(findingsOf(starter, 'p8-h3-starter', 'H3')).toHaveLength(0);

    const purchased: CoinDiscrepancySnapshot = {
      rooms: [{
        user_id: 'p8-h3',
        coins: 200,
        virtual_coins: 0,
        house_level: 2,
        inventory: [...STARTER_INVENTORY, 'gold_lamp'],
      }],
      records: [],
      transactions: [],
    };
    const [finding] = findingsOf(purchased, 'p8-h3', 'H3');
    expect(finding.kind).toBe('genuine_discrepancy');
    expect(finding.summary).toMatch(/shop/i);
  });

  it('flags a missing journal mate as H4 and treats a zero weekly credit without a Progress Log bonus as expected', () => {
    const missingMate: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h4', coins: 15, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-h4',
        student_id: 'p8-h4',
        message: 'P8 award (+15)',
        coin_amount: 15,
      }],
      transactions: [],
    };
    const [h4] = findingsOf(missingMate, 'p8-h4', 'H4');
    expect(h4.kind).toBe('genuine_discrepancy');

    const zeroWeekly: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h4-zero', coins: 40, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [],
      transactions: [{
        id: 'tx-zero-weekly',
        user_id: 'p8-h4-zero',
        amount: 0,
        reason: 'Weekly Toilet/Break Transfer',
        operation_class: 'weekly_bonus',
        applied_amount: 0,
        credited_amount: 0,
      }],
    };
    const zeroFindings = findingsOf(zeroWeekly, 'p8-h4-zero', 'H4');
    expect(zeroFindings).toHaveLength(1);
    expect(zeroFindings[0].kind).toBe('expected_historical');
  });

  it('reports reverted rows reversed twice as H5 and ignores a single reversal', () => {
    const once: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h5-once', coins: 0, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-h5-once',
        student_id: 'p8-h5-once',
        message: 'P8 award (+10)',
        coin_amount: 10,
        is_reverted: true,
        operation_id: 'op-h5-once',
      }],
      transactions: [
        {
          id: 'tx-h5-award',
          user_id: 'p8-h5-once',
          amount: 10,
          reason: 'P8 award',
          operation_id: 'op-h5-once',
          student_record_id: 'rec-h5-once',
        },
        {
          id: 'tx-h5-rev',
          user_id: 'p8-h5-once',
          amount: -10,
          reason: 'Reversal: P8 award (+10)',
          operation_class: 'reversal',
          student_record_id: 'rec-h5-once',
          reverses_operation_id: 'op-h5-once',
        },
      ],
    };
    expect(findingsOf(once, 'p8-h5-once', 'H5')).toHaveLength(0);

    const twice: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h5', coins: -10, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [{
        id: 'rec-h5',
        student_id: 'p8-h5',
        message: 'P8 award (+10)',
        coin_amount: 10,
        is_reverted: true,
        operation_id: 'op-h5',
      }],
      transactions: [
        {
          id: 'tx-h5-award',
          user_id: 'p8-h5',
          amount: 10,
          reason: 'P8 award',
          operation_id: 'op-h5',
          student_record_id: 'rec-h5',
        },
        {
          id: 'tx-h5-rev-1',
          user_id: 'p8-h5',
          amount: -10,
          reason: 'Reversal: P8 award (+10)',
          operation_class: 'reversal',
          student_record_id: 'rec-h5',
          reverses_operation_id: 'op-h5',
        },
        {
          id: 'tx-h5-rev-2',
          user_id: 'p8-h5',
          amount: -10,
          reason: 'Reversal: P8 award (+10)',
          operation_class: 'reversal',
          student_record_id: 'rec-h5',
          reverses_operation_id: 'op-h5',
        },
      ],
    };
    const [h5] = findingsOf(twice, 'p8-h5', 'H5');
    expect(h5.kind).toBe('genuine_discrepancy');
  });

  it('reports negative live coins as H6 without correcting them', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [{ user_id: 'p8-h6', coins: -15, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY }],
      records: [],
      transactions: [],
    };
    const [finding] = findingsOf(snapshot, 'p8-h6', 'H6');
    expect(finding.kind).toBe('genuine_discrepancy');
    expect(finding.liveCoins).toBe(-15);
    expect(finding.summary).toMatch(/not corrected/i);
  });

  it('reports more than one room row for the same pupil as H7', () => {
    const snapshot: CoinDiscrepancySnapshot = {
      rooms: [
        { user_id: 'p8-h7', coins: 10, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY },
        { user_id: 'p8-h7', coins: 99, virtual_coins: 0, house_level: 1, inventory: STARTER_INVENTORY },
      ],
      records: [],
      transactions: [],
    };
    const [finding] = findingsOf(snapshot, 'p8-h7', 'H7');
    expect(finding.kind).toBe('genuine_discrepancy');
    expect(finding.summary).toMatch(/more than one/i);
  });
});

describe('P8 discrepancy report wiring', () => {
  it('keeps the local report read-only and refuses production URLs', () => {
    const script = readRepo('scripts/coin-discrepancy-report.mjs');
    expect(script).toContain('SELECT');
    expect(script).not.toMatch(/\b(UPDATE|INSERT|DELETE|TRUNCATE|DROP|ALTER)\b/);
    expect(script).not.toContain('rebuild_user_balances');
    expect(script).toContain('127.0.0.1');
    expect(script).toContain('supabase.co');
    expect(script).toContain('read-only');
  });

  it('does not change Progress Log, Google Sheets, shop, or start P9 rebuild replacement', () => {
    const progress = readRepo('src/components/admin/ProgressLog.tsx');
    const sheet = readRepo('src/lib/progressLogSheet/buildGrid.ts');
    const p1 = readRepo('supabase/migrations/20261224181632_p1_coin_containment.sql');
    expect(progress).toContain('Current Balance');
    expect(sheet).toContain('cell.homework += r.coin_amount || 0');
    expect(p1).toContain('REVOKE EXECUTE ON FUNCTION public.rebuild_user_balances');
  });
});
