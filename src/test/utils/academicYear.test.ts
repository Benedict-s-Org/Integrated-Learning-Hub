import { describe, expect, it } from 'vitest';
import {
  getAcademicYearStartYear,
  isBeforeAcademicYearStart,
  isBroughtForwardRecord,
  sumBroughtForwardCoins,
} from '@/utils/academicYear';

describe('academic year helpers for Progress Log', () => {
  it('uses 1 Sep as academic year boundary', () => {
    expect(getAcademicYearStartYear(2026, 12)).toBe(2026);
    expect(getAcademicYearStartYear(2026, 9)).toBe(2026);
    expect(getAcademicYearStartYear(2027, 1)).toBe(2026);
    expect(getAcademicYearStartYear(2027, 8)).toBe(2026);
  });

  it('treats last academic year records as before start', () => {
    // Viewing Dec 2026 (AY 2026-27): anything before 2026-09-01 is prior year
    expect(isBeforeAcademicYearStart(2026, 8, 31, 2026, 12)).toBe(true);
    expect(isBeforeAcademicYearStart(2025, 12, 15, 2026, 12)).toBe(true);
    expect(isBeforeAcademicYearStart(2026, 9, 1, 2026, 12)).toBe(false);
    expect(isBeforeAcademicYearStart(2026, 11, 30, 2026, 12)).toBe(false);
  });

  it('does not bring forward prior-year 3A balances into the new year', () => {
    // Dec 2026 view: Sep–Nov this year count as BF; 2025-26 year must not
    expect(isBroughtForwardRecord(2025, 10, 5, 2026, 12)).toBe(false);
    expect(isBroughtForwardRecord(2026, 6, 1, 2026, 12)).toBe(false);
    expect(isBroughtForwardRecord(2026, 9, 15, 2026, 12)).toBe(true);
    expect(isBroughtForwardRecord(2026, 11, 30, 2026, 12)).toBe(true);
    expect(isBroughtForwardRecord(2026, 12, 1, 2026, 12)).toBe(false);
  });

  it('starts September with zero brought-forward from prior academic year', () => {
    expect(isBroughtForwardRecord(2026, 8, 31, 2026, 9)).toBe(false);
    expect(isBroughtForwardRecord(2025, 12, 1, 2026, 9)).toBe(false);
  });

  it('sums Sep–Nov this year into Dec brought forward and ignores prior year', () => {
    const totals = sumBroughtForwardCoins(
      [
        { student_id: 'abby', coin_amount: 2510, year: 2026, month: 6, day: 1 }, // prior AY
        { student_id: 'abby', coin_amount: 500, year: 2026, month: 9, day: 15 },
        { student_id: 'abby', coin_amount: 640, year: 2026, month: 11, day: 30 },
        { student_id: 'abby', coin_amount: 50, year: 2026, month: 12, day: 2 }, // current month
        { student_id: 'bernice', coin_amount: 950, year: 2026, month: 10, day: 1 },
      ],
      2026,
      12
    );
    expect(totals).toEqual({ abby: 1140, bernice: 950 });
  });
});
