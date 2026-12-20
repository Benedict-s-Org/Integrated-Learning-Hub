import { describe, expect, it } from 'vitest';
import {
  isMorningDutyHomeworkReason,
  shouldConfirmMorningDutyOverwrite,
  shouldRevertBeforeMorningDutyUpsert,
} from '@/lib/homework/morningDutyAward';

describe('morningDutyAward guards', () => {
  it('treats 交齊 / 欠 / 功課: as morning-duty reasons', () => {
    expect(isMorningDutyHomeworkReason('完成班務（交齊功課）')).toBe(true);
    expect(isMorningDutyHomeworkReason('完成班務（欠功課）')).toBe(true);
    expect(isMorningDutyHomeworkReason('功課: 英文 (Pen)')).toBe(true);
    expect(isMorningDutyHomeworkReason('完成班務（寫手冊）')).toBe(false);
    expect(isMorningDutyHomeworkReason('回答問題')).toBe(false);
  });

  it('asks to overwrite when a duty claim or status records already exist', () => {
    expect(
      shouldConfirmMorningDutyOverwrite({
        hasStatusRecords: false,
        dutyStatus: 'submitted',
        coinsAwarded: 20,
      }),
    ).toBe(true);
    expect(
      shouldConfirmMorningDutyOverwrite({
        hasStatusRecords: true,
        dutyStatus: null,
        coinsAwarded: 0,
      }),
    ).toBe(true);
    expect(
      shouldConfirmMorningDutyOverwrite({
        hasStatusRecords: false,
        dutyStatus: null,
        coinsAwarded: 0,
      }),
    ).toBe(false);
  });

  it('never reverts before upsert — that path caused silent under-awards', () => {
    expect(shouldRevertBeforeMorningDutyUpsert()).toBe(false);
  });
});
