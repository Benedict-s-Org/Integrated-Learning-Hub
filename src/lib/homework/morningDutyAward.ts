/**
 * Morning-duty homework statuses (交齊 / 欠) must award coins ONLY through
 * upsert_morning_duty_log. That RPC owns morning_duty_logs.coins_awarded and
 * applies the coin delta itself.
 *
 * Never call revert_homework_record before that upsert: an older bug wiped
 * student_records while leaving coins_awarded set, so the next upsert thought
 * coins were already paid and awarded nothing.
 */
export const MORNING_DUTY_COIN_SOURCE = 'upsert_morning_duty_log' as const;

export function isMorningDutyHomeworkReason(reason: string): boolean {
  return (
    reason === '完成班務（交齊功課）' ||
    reason === '完成班務（欠功課）' ||
    reason.startsWith('功課:')
  );
}

export function shouldConfirmMorningDutyOverwrite(input: {
  hasStatusRecords: boolean;
  dutyStatus?: string | null;
  coinsAwarded?: number | null;
}): boolean {
  const claimed =
    (input.coinsAwarded ?? 0) > 0 ||
    input.dutyStatus === 'submitted' ||
    input.dutyStatus === 'missing' ||
    input.dutyStatus === 'late';
  return input.hasStatusRecords || claimed;
}

/** Revert must never run ahead of morning-duty upsert (see module doc). */
export function shouldRevertBeforeMorningDutyUpsert(): boolean {
  return false;
}
