/**
 * "Are startups raising money right now?", answered from the filings the site keeps
 * (`lib/marketData/startupRaisesStore.ts`).
 *
 * It sits beside the guidance and changes none of it: the two scores are built from rates and
 * market data, and a new input to them would need its own test. The answer is a comparison with the
 * same quarter a year earlier, because raises rise and fall with the calendar and because most
 * rounds are never filed.
 */
import { formatDateUTC } from "../../formatters";
import { FORM_D_INDEX_URL, type RaiseSizeKey } from "../../marketData/secFormD";
import { lastFinishedQuarter, shiftQuarter, type StoredRaises } from "../../marketData/startupRaisesStore";

export const STARTUP_RAISES_QUESTION = "Are startups raising money right now?";

const MONTHS_BY_QUARTER: Record<string, { long: string; short: string }> = {
  "1": { long: "January to March", short: "Jan–Mar" },
  "2": { long: "April to June", short: "Apr–Jun" },
  "3": { long: "July to September", short: "Jul–Sep" },
  "4": { long: "October to December", short: "Oct–Dec" },
};
const quarterName = (quarter: string, form: "long" | "short") =>
  `${MONTHS_BY_QUARTER[quarter.slice(5)]?.[form] ?? quarter.slice(4)} ${quarter.slice(0, 4)}`;

const SIZE_LABELS: ReadonlyArray<{ key: RaiseSizeKey; label: string }> = [
  { key: "from1m", label: "$1M to $5M" },
  { key: "from5m", label: "$5M to $20M" },
  { key: "from20m", label: "$20M to $100M" },
  { key: "from100m", label: "$100M or more" },
];

const count = new Intl.NumberFormat("en-US");
const millions = (usd: number) => `$${(usd / 1_000_000).toFixed(1).replace(/\.0$/, "")} million`;

/** Below this, two quarters count as the same: a few companies filing a week later moves it that far. */
const SAME_WITHIN = 0.05;
/** A percentage of a handful of companies is noise, so a small row says how many more or fewer. */
const SMALLEST_BASE_FOR_PERCENT = 20;

const changeText = (now: number, before: number): string => {
  if (now === before) return "No change";
  if (before < SMALLEST_BASE_FOR_PERCENT) return now > before ? `${now - before} more` : `${before - now} fewer`;
  const percent = Math.round((now / before - 1) * 100);
  return percent === 0 ? "No change" : `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`;
};

const DAY_MS = 86_400_000;
/** The SEC posts a quarter's file within days of the quarter's end. Six weeks on, it is late. */
const LATE_AFTER_DAYS = 45;
const endOfQuarter = (quarter: string) => Date.UTC(Number(quarter.slice(0, 4)), Number(quarter.slice(5)) * 3, 0);

export type StartupRaisesView = {
  answer: string;
  /** How the middle raise moved. */
  median: string;
  columns: { before: string; now: string };
  rows: Array<{ label: string; before: string; now: string; change: string }>;
  /** Set once a newer quarter should have been here. */
  late: string | null;
  source: { label: string; url: string; readLabel: string };
};

/** Null until the newest quarter and the same quarter a year earlier are both stored. */
export const buildStartupRaisesView = (stored: StoredRaises | null, now: Date = new Date()): StartupRaisesView | null => {
  const latest = stored?.quarters[0];
  const yearEarlier = latest && stored.quarters.find((entry) => entry.quarter === shiftQuarter(latest.quarter, -4));
  if (!stored || !latest || !yearEarlier) return null;

  const change = latest.companies / yearEarlier.companies - 1;
  const lead = Math.abs(change) < SAME_WITHIN
    ? "Yes, about as many as a year ago."
    : change > 0
      ? "Yes, more than a year ago."
      : "Yes, but fewer than a year ago.";
  const when = quarterName(latest.quarter, "long");
  const middle = millions(latest.medianUsd);
  const middleBefore = millions(yearEarlier.medianUsd);
  const due = lastFinishedQuarter(now);
  const isLate = due > latest.quarter && now.getTime() - endOfQuarter(due) > LATE_AFTER_DAYS * DAY_MS;

  return {
    answer:
      `${lead} From ${when}, ${count.format(latest.companies)} young tech and biotech companies told the SEC they had raised `
      + `$1 million or more, against ${count.format(yearEarlier.companies)} in the same months of ${yearEarlier.quarter.slice(0, 4)}.`,
    median: middle === middleBefore
      ? `Half of them raised more than ${middle}, the same as a year earlier.`
      : `Half of them raised more than ${middle}. A year earlier that was ${middleBefore}.`,
    columns: { before: quarterName(yearEarlier.quarter, "short"), now: quarterName(latest.quarter, "short") },
    rows: SIZE_LABELS.map(({ key, label }) => ({
      label,
      before: count.format(yearEarlier.bySize[key]),
      now: count.format(latest.bySize[key]),
      change: changeText(latest.bySize[key], yearEarlier.bySize[key]),
    })),
    late: isLate ? `The filings for ${quarterName(due, "long")} should be out by now and we don't have them yet, so this is older than usual.` : null,
    source: { label: `SEC Form D filings, ${when}`, url: FORM_D_INDEX_URL, readLabel: formatDateUTC(stored.readAt.slice(0, 10)) },
  };
};
