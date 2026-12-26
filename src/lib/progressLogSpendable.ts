export interface ProgressLogSpendableRecord {
  message?: string | null;
  coin_amount?: number | null;
  is_virtual?: boolean | null;
  is_reverted?: boolean | null;
  is_deleted?: boolean | null;
  is_internal?: boolean | null;
}

export function isToiletAllowanceEvent(message?: string | null): boolean {
  const text = (message || '').trim();
  return text === 'Toilet/Break' || text.startsWith('Toilet/Break (');
}

export function spendableCoinAmount(record: ProgressLogSpendableRecord): number {
  if (record.is_reverted || record.is_deleted || record.is_internal || record.is_virtual) {
    return 0;
  }
  if (isToiletAllowanceEvent(record.message)) {
    return 0;
  }
  return record.coin_amount || 0;
}

export function sumSpendableCoins(records: ProgressLogSpendableRecord[]): number {
  return records.reduce((sum, record) => sum + spendableCoinAmount(record), 0);
}

export function formatAppliedProgressAmount(record: {
  coin_amount?: number | null;
  requested_amount?: number | null;
}): string {
  const applied = record.coin_amount ?? 0;
  const appliedText = `${applied > 0 ? '+' : ''}${applied}`;
  if (
    record.requested_amount != null
    && record.requested_amount !== applied
  ) {
    const requested = record.requested_amount;
    const requestedText = `${requested > 0 ? '+' : ''}${requested}`;
    return `${appliedText} (requested ${requestedText})`;
  }
  return appliedText;
}
