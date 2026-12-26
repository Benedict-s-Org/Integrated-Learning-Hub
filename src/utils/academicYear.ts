/**
 * Hong Kong school academic year helpers.
 * Academic year starts on 1 September and ends 31 August.
 */

/** Calendar year of the 1 Sep that opens the academic year for a given month view. */
export function getAcademicYearStartYear(calendarYear: number, calendarMonth: number): number {
  return calendarMonth >= 9 ? calendarYear : calendarYear - 1;
}

/**
 * True when a record date falls before the academic year that contains
 * the selected Progress Log month (i.e. prior-year balances must not carry).
 */
export function isBeforeAcademicYearStart(
  recordYear: number,
  recordMonth: number,
  _recordDay: number,
  selectedYear: number,
  selectedMonth: number
): boolean {
  const ayStartYear = getAcademicYearStartYear(selectedYear, selectedMonth);
  if (recordYear < ayStartYear) return true;
  if (recordYear === ayStartYear && recordMonth < 9) return true;
  return false;
}

/**
 * True when a record should count toward Progress Log "Brought Forward"
 * for the selected calendar month: on/after academic-year start, and
 * strictly before the selected month.
 */
export function isBroughtForwardRecord(
  recordYear: number,
  recordMonth: number,
  recordDay: number,
  selectedYear: number,
  selectedMonth: number
): boolean {
  if (isBeforeAcademicYearStart(recordYear, recordMonth, recordDay, selectedYear, selectedMonth)) {
    return false;
  }
  if (recordYear < selectedYear) return true;
  if (recordYear === selectedYear && recordMonth < selectedMonth) return true;
  return false;
}

/** ISO lower bound for fetching ledger rows for a Progress Log month view. */
export function getAcademicYearStartISO(selectedYear: number, selectedMonth: number): string {
  const ayStartYear = getAcademicYearStartYear(selectedYear, selectedMonth);
  // 1 Sep 00:00:00 Asia/Hong_Kong == 31 Aug 16:00:00 UTC
  return new Date(Date.UTC(ayStartYear, 7, 31, 16, 0, 0, 0)).toISOString();
}

/**
 * Sum coin amounts that belong in Brought Forward for a month view.
 * Pure helper so Progress Log aggregation can be unit-tested without Supabase.
 */
export function sumBroughtForwardCoins(
  records: Array<{
    student_id: string;
    coin_amount?: number | null;
    year: number;
    month: number;
    day: number;
  }>,
  selectedYear: number,
  selectedMonth: number
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const record of records) {
    if (!isBroughtForwardRecord(record.year, record.month, record.day, selectedYear, selectedMonth)) {
      continue;
    }
    totals[record.student_id] = (totals[record.student_id] || 0) + (record.coin_amount || 0);
  }
  return totals;
}
