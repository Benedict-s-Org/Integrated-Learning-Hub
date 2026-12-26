import {
  isToiletAllowanceEvent,
  spendableCoinAmount,
  type ProgressLogSpendableRecord,
} from './progressLogSpendable.ts';

export const STARTER_HOUSE_LEVEL = 1;
export const STARTER_INVENTORY = ['hk_stool', 'hk_table', 'hk_bed', 'basement_stairs'];

export type DiscrepancyClass = 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7' | 'H8';
export type DiscrepancyKind = 'expected_historical' | 'genuine_discrepancy';

export interface CoinDiscrepancyRoom {
  user_id: string;
  coins?: number | null;
  virtual_coins?: number | null;
  toilet_coins?: number | null;
  house_level?: number | null;
  inventory?: string[] | null;
}

export interface CoinDiscrepancyRecord extends ProgressLogSpendableRecord {
  id: string;
  student_id?: string | null;
  operation_id?: string | null;
  created_at?: string | null;
}

export interface CoinDiscrepancyTransaction {
  id: string;
  user_id: string;
  amount?: number | null;
  reason?: string | null;
  operation_id?: string | null;
  operation_class?: string | null;
  applied_amount?: number | null;
  student_record_id?: string | null;
  reverses_operation_id?: string | null;
  credited_amount?: number | null;
  created_at?: string | null;
}

export interface CoinDiscrepancySnapshot {
  rooms: CoinDiscrepancyRoom[];
  records: CoinDiscrepancyRecord[];
  transactions: CoinDiscrepancyTransaction[];
}

export interface CoinDiscrepancyFinding {
  class: DiscrepancyClass;
  pupilId: string;
  kind: DiscrepancyKind;
  summary: string;
  liveCoins?: number;
  spendableLogTotal?: number;
  rawLogTotal?: number;
  virtualCoins?: number;
  virtualLogTotal?: number;
  storedToiletAmount?: number;
}

export interface CoinDiscrepancyReport {
  readOnly: true;
  autoCorrected: false;
  findings: CoinDiscrepancyFinding[];
}

function asNumber(value?: number | null): number {
  return value ?? 0;
}

function isInactiveRecord(record: CoinDiscrepancyRecord): boolean {
  return Boolean(record.is_deleted || record.is_internal);
}

function isFreeTimeToilet(message?: string | null): boolean {
  return (message || '').includes('Recess/After School');
}

function isWeeklyBonusRecord(message?: string | null): boolean {
  return (message || '').startsWith('Weekly Toilet/Break Bonus');
}

function isReversalTransaction(tx: CoinDiscrepancyTransaction): boolean {
  return tx.operation_class === 'reversal' || (tx.reason || '').startsWith('Reversal:');
}

function isShopOrHouseTransaction(tx: CoinDiscrepancyTransaction): boolean {
  const reason = (tx.reason || '').toLowerCase();
  return tx.operation_class === 'shop'
    || tx.operation_class === 'house'
    || reason.includes('shop')
    || reason.includes('house upgrade');
}

function weeklyCredit(tx: CoinDiscrepancyTransaction): number {
  if (tx.credited_amount != null) return tx.credited_amount;
  if (tx.applied_amount != null) return tx.applied_amount;
  return asNumber(tx.amount);
}

function isZeroWeeklyCredit(tx: CoinDiscrepancyTransaction): boolean {
  const weekly = tx.operation_class === 'weekly_bonus'
    || (tx.reason || '') === 'Weekly Toilet/Break Transfer';
  return weekly && weeklyCredit(tx) === 0;
}

function timestampsClose(left?: string | null, right?: string | null): boolean {
  if (!left || !right) return false;
  const delta = Math.abs(new Date(left).getTime() - new Date(right).getTime());
  return Number.isFinite(delta) && delta <= 5000;
}

function extraInventory(inventory?: string[] | null): string[] {
  const starter = new Set(STARTER_INVENTORY);
  return (inventory || []).filter((item) => !starter.has(item));
}

function recordNeedsJournalMate(record: CoinDiscrepancyRecord): boolean {
  if (isInactiveRecord(record) || !record.student_id) return false;
  if (isFreeTimeToilet(record.message)) return false;
  if (isToiletAllowanceEvent(record.message)) return true;
  if (isWeeklyBonusRecord(record.message)) return true;
  return asNumber(record.coin_amount) !== 0;
}

function transactionNeedsProgressMate(tx: CoinDiscrepancyTransaction): boolean {
  if (isZeroWeeklyCredit(tx)) return false;
  if (isReversalTransaction(tx)) return true;
  if (tx.operation_class === 'toilet_allowance' || (tx.reason || '') === 'Toilet/Break') return true;
  return asNumber(tx.applied_amount ?? tx.amount) !== 0
    || tx.operation_class === 'weekly_bonus'
    || (tx.reason || '') === 'Weekly Toilet/Break Transfer';
}

function amountsCompatible(record: CoinDiscrepancyRecord, tx: CoinDiscrepancyTransaction): boolean {
  const recordAmount = asNumber(record.coin_amount);
  const txAmount = asNumber(tx.applied_amount ?? tx.amount);
  if (recordAmount === txAmount || recordAmount === asNumber(tx.amount)) return true;
  if (isToiletAllowanceEvent(record.message) && (tx.operation_class === 'toilet_allowance' || (tx.reason || '') === 'Toilet/Break')) {
    return txAmount === 0 || txAmount === recordAmount;
  }
  return false;
}

function pairHistories(
  records: CoinDiscrepancyRecord[],
  transactions: CoinDiscrepancyTransaction[],
): { unmatchedRecords: CoinDiscrepancyRecord[]; unmatchedTransactions: CoinDiscrepancyTransaction[] } {
  const remainingRecords = new Map(records.map((record) => [record.id, record]));
  const remainingTx = new Set(transactions.map((tx) => tx.id));

  const consume = (record: CoinDiscrepancyRecord | undefined, tx: CoinDiscrepancyTransaction) => {
    if (!record || !remainingRecords.has(record.id) || !remainingTx.has(tx.id)) return false;
    remainingRecords.delete(record.id);
    remainingTx.delete(tx.id);
    return true;
  };

  for (const tx of transactions) {
    if (tx.student_record_id && remainingRecords.has(tx.student_record_id)) {
      const record = remainingRecords.get(tx.student_record_id);
      if (record) {
        remainingRecords.delete(record.id);
        remainingTx.delete(tx.id);
      }
    }
  }

  for (const tx of transactions) {
    if (!remainingTx.has(tx.id) || !tx.operation_id) continue;
    const record = [...remainingRecords.values()].find((row) => row.operation_id === tx.operation_id);
    consume(record, tx);
  }

  for (const tx of transactions) {
    if (!remainingTx.has(tx.id)) continue;
    const record = [...remainingRecords.values()].find((row) => (
      row.student_id === tx.user_id
      && timestampsClose(row.created_at, tx.created_at)
      && amountsCompatible(row, tx)
    ));
    consume(record, tx);
  }

  // A reversal journal shares the original Progress Log row, which may already
  // have been paired with the original award journal.
  for (const tx of transactions) {
    if (!remainingTx.has(tx.id) || !isReversalTransaction(tx)) continue;
    if (tx.student_record_id && records.some((record) => record.id === tx.student_record_id)) {
      remainingTx.delete(tx.id);
    } else if (tx.reverses_operation_id && records.some((record) => record.operation_id === tx.reverses_operation_id)) {
      remainingTx.delete(tx.id);
    }
  }

  return {
    unmatchedRecords: [...remainingRecords.values()],
    unmatchedTransactions: transactions.filter((tx) => remainingTx.has(tx.id)),
  };
}

function pupilIds(snapshot: CoinDiscrepancySnapshot): string[] {
  const ids = new Set<string>();
  snapshot.rooms.forEach((room) => ids.add(room.user_id));
  snapshot.records.forEach((record) => {
    if (record.student_id) ids.add(record.student_id);
  });
  snapshot.transactions.forEach((tx) => ids.add(tx.user_id));
  return [...ids];
}

export function buildCoinDiscrepancyReport(snapshot: CoinDiscrepancySnapshot): CoinDiscrepancyReport {
  const findings: CoinDiscrepancyFinding[] = [];

  for (const pupilId of pupilIds(snapshot)) {
    const rooms = snapshot.rooms.filter((room) => room.user_id === pupilId);
    const records = snapshot.records.filter((record) => record.student_id === pupilId);
    const transactions = snapshot.transactions.filter((tx) => tx.user_id === pupilId);

    if (rooms.length > 1) {
      findings.push({
        class: 'H7',
        pupilId,
        kind: 'genuine_discrepancy',
        summary: 'More than one user_room_data row exists for this pupil. Review before any later correction.',
      });
    }

    const room = rooms.length === 1 ? rooms[0] : null;
    const liveCoins = room ? asNumber(room.coins) : undefined;
    const spendableLogTotal = records.reduce((sum, record) => sum + spendableCoinAmount(record), 0);
    const rawLogTotal = records.reduce((sum, record) => {
      if (record.is_reverted || record.is_deleted || record.is_internal || record.is_virtual) return sum;
      return sum + asNumber(record.coin_amount);
    }, 0);
    const historicalToiletRows = records.filter((record) => (
      !record.is_reverted
      && !isInactiveRecord(record)
      && isToiletAllowanceEvent(record.message)
      && asNumber(record.coin_amount) !== 0
    ));
    const storedToiletAmount = historicalToiletRows.reduce((sum, record) => sum + asNumber(record.coin_amount), 0);

    if (historicalToiletRows.length > 0) {
      findings.push({
        class: 'H2',
        pupilId,
        kind: 'expected_historical',
        summary: 'Historical toilet rows are weekly allowance events. Review the stored coin_amount as allowance history.',
        liveCoins,
        storedToiletAmount,
      });
    }

    if (room && liveCoins !== spendableLogTotal) {
      const explainedByHistoricalToilet = storedToiletAmount !== 0 && liveCoins === rawLogTotal;
      findings.push({
        class: 'H1',
        pupilId,
        kind: explainedByHistoricalToilet ? 'expected_historical' : 'genuine_discrepancy',
        summary: explainedByHistoricalToilet
          ? 'Live coins disagree with spendable Progress Log totals because historical toilet amounts were stored as spendable changes. Keep the live balance for review.'
          : 'Live coins and spendable Progress Log totals disagree. This is a review item, not a replacement balance.',
        liveCoins,
        spendableLogTotal,
        rawLogTotal,
      });
    }

    if (room) {
      const houseLevel = room.house_level ?? STARTER_HOUSE_LEVEL;
      const extras = extraInventory(room.inventory);
      const hasShopLedger = transactions.some(isShopOrHouseTransaction);
      if ((houseLevel > STARTER_HOUSE_LEVEL || extras.length > 0) && !hasShopLedger) {
        findings.push({
          class: 'H3',
          pupilId,
          kind: 'genuine_discrepancy',
          summary: 'Inventory or house_level is above the starter room, and no shop ledger rows exist. Shop repair is deferred; report only.',
          liveCoins,
        });
      }

      if (asNumber(room.coins) < 0) {
        findings.push({
          class: 'H6',
          pupilId,
          kind: 'genuine_discrepancy',
          summary: 'Live coins are negative. This is reported for owner review and is not corrected.',
          liveCoins: asNumber(room.coins),
        });
      }

      const virtualLogTotal = records.reduce((sum, record) => {
        if (!record.is_virtual || record.is_reverted || isInactiveRecord(record)) return sum;
        return sum + asNumber(record.coin_amount);
      }, 0);
      const virtualCoins = asNumber(room.virtual_coins);
      if (virtualCoins !== virtualLogTotal) {
        findings.push({
          class: 'H8',
          pupilId,
          kind: 'genuine_discrepancy',
          summary: 'Virtual coin totals disagree with non-reverted virtual Progress Log amounts. Virtual coins stay out of spendable calculations.',
          virtualCoins,
          virtualLogTotal,
        });
      }
    }

    const paired = pairHistories(records, transactions);
    const missingRecords = paired.unmatchedRecords.filter(recordNeedsJournalMate);
    const missingTransactions = paired.unmatchedTransactions.filter(transactionNeedsProgressMate);
    if (missingRecords.length > 0 || missingTransactions.length > 0) {
      findings.push({
        class: 'H4',
        pupilId,
        kind: 'genuine_discrepancy',
        summary: 'coin_transactions and student_records are missing a mate for one or more coin events.',
      });
    }

    const zeroWeekly = transactions.filter(isZeroWeeklyCredit);
    if (zeroWeekly.length > 0) {
      findings.push({
        class: 'H4',
        pupilId,
        kind: 'expected_historical',
        summary: 'A zero weekly settlement credit writes a journal row and omits the Progress Log bonus. This historical difference is expected.',
      });
    }

    const reversalCounts = new Map<string, number>();
    for (const tx of transactions.filter(isReversalTransaction)) {
      const key = tx.student_record_id || tx.reverses_operation_id || tx.id;
      reversalCounts.set(key, (reversalCounts.get(key) || 0) + 1);
    }
    for (const [key, count] of reversalCounts) {
      if (count > 1) {
        findings.push({
          class: 'H5',
          pupilId,
          kind: 'genuine_discrepancy',
          summary: `A reverted row may have been reversed twice (${key}). Report only; do not correct automatically.`,
        });
      }
    }
  }

  return {
    readOnly: true,
    autoCorrected: false,
    findings,
  };
}
