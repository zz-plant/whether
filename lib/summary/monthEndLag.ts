/**
 * How many completed month-ends the archive is missing, judged against the clock.
 *
 * Every other check on the archive compares its files with each other, and files that stopped
 * together still agree: the month rail sat at 2026-07-31 for a month without a failure. Two
 * readers ask this. The site asks it each week and tells its owner
 * (`lib/delivery/upkeepChecks.ts`), and the suite asks it on a workstation
 * (`tests/lib/summary/summaryDerivedHistory.test.ts`).
 */

/**
 * The day of the month from which last month must be on record. The rebuild runs daily, and a
 * month that ends on a weekend waits for the next Monday's print, which FRED posts a day later.
 */
const DUE_FROM_DAY_OF_MONTH = 9;

const monthIndex = (date: Date) => date.getUTCFullYear() * 12 + date.getUTCMonth();

/** `newestRecordDate` is the archive's last month-end, YYYY-MM-DD. Zero while last month may still be on its way. */
export const monthEndsMissing = (newestRecordDate: string, now: Date): number => {
  const newest = new Date(`${newestRecordDate}T00:00:00Z`);
  if (Number.isNaN(newest.valueOf())) throw new Error(`unparseable month-end record date: ${newestRecordDate}`);
  /* Before the due day, the month before last is the newest that must be there. */
  const lastDue = monthIndex(now) - (now.getUTCDate() >= DUE_FROM_DAY_OF_MONTH ? 1 : 2);
  return Math.max(0, lastDue - monthIndex(newest));
};
