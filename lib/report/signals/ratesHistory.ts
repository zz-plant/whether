import type { TreasuryData } from "../../types";
import { formatMonthYearShortFromValue } from "../../formatters";
import type { TimeMachineYieldCurveEntry } from "../../timeMachine/timeMachineCache";

/**
 * The 10-year and 2-year rates and the gap between them, every month-end since 1990 and then
 * the page's own reading, for /signals/yield-curve-flip-watch (2026-12-23).
 *
 * The page printed this week's gap, its distance from zero and nothing to set either beside, and
 * "Why this guidance?" sends readers here for rates since its own charts went. The month-ends are
 * the record's (`getTimeMachineYieldCurveSeries`); the last point is the figure the page prints.
 */
type RatesMonth = { date: string; tenYear: number; twoYear: number; gap: number };

export type RatesHistory = {
  /** Oldest first, this reading last. */
  points: RatesMonth[];
  /** The scale of the two rates, in percent: whole numbers, from zero or below it. */
  rates: { low: number; high: number; ticks: number[] };
  /** The scale of the gap, in percentage points: its own range with a little room, zero always inside it. */
  gap: { low: number; high: number; ticks: number[] };
  /** The years named under the plot, each at its first month; the newest is set flush right. */
  years: { year: number; index: number; /** Too near the newest year's label on a phone. */ wideOnly: boolean }[];
  /** The month-ends drawn: "Jan 1990 – Nov 2026". */
  rangeLabel: string;
  /** How often the gap has been below zero, and when it last was. */
  summary: string;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => from + index * step);

/** The last unbroken run of months with the gap below zero, as indexes; null where there was none. */
const lastBelowZero = (points: readonly RatesMonth[]): { from: number; to: number } | null => {
  const to = points.findLastIndex((point) => point.gap < 0);
  if (to < 0) return null;
  let from = to;
  while ((points[from - 1]?.gap ?? 0) < 0) from -= 1;
  return { from, to };
};

const describe = (points: readonly RatesMonth[]): string => {
  const run = lastBelowZero(points);
  const since = points[0]?.date.slice(0, 4);
  if (!run) return `The gap hasn't been below zero at the end of a month since ${since}.`;
  const name = (index: number) => formatMonthYearShortFromValue(points[index]?.date ?? "");
  if (run.to === points.length - 1) return `The gap has been below zero since ${name(run.from)}.`;
  const months = run.to - run.from + 1;
  return months === 1
    ? `The gap was last below zero at the end of ${name(run.to)}, for one month.`
    : `The gap was last below zero from ${name(run.from)} to ${name(run.to)}, ${months} months in a row.`;
};

/** Null where this week's rates did not come through, or the record is too short to draw. */
export const buildRatesHistory = (
  monthEnds: readonly TimeMachineYieldCurveEntry[],
  reading: Pick<TreasuryData, "record_date" | "yields">,
): RatesHistory | null => {
  const { tenYear, twoYear } = reading.yields;
  if (typeof tenYear !== "number" || typeof twoYear !== "number") return null;
  const readingDate = reading.record_date.slice(0, 10);
  const points = [
    ...monthEnds.flatMap((entry) =>
      typeof entry.tenYear === "number" && typeof entry.twoYear === "number" && entry.recordDate.slice(0, 10) < readingDate
        ? [{ date: entry.recordDate.slice(0, 10), tenYear: entry.tenYear, twoYear: entry.twoYear, gap: round2(entry.tenYear - entry.twoYear) }]
        : [],
    ),
    { date: readingDate, tenYear, twoYear, gap: round2(tenYear - twoYear) },
  ];
  const first = points[0];
  if (!first || points.length < 24) return null;

  const allRates = points.flatMap((point) => [point.tenYear, point.twoYear]);
  const gaps = points.map((point) => point.gap);
  const rateLow = Math.min(0, Math.floor(Math.min(...allRates)));
  const rateHigh = Math.ceil(Math.max(...allRates));
  const gapLow = Math.min(-0.5, Math.min(...gaps) - 0.15);
  const gapHigh = Math.max(1, Math.max(...gaps) + 0.15);
  /* Every fifth year has room for its label on a 320px phone, but for one near the right end, which
     would run into the newest year's. */
  const yearOf = (point: RatesMonth | undefined) => Number(point?.date.slice(0, 4));
  const newest = yearOf(points.at(-1));
  const step = points.length > 480 ? 10 : 5;
  const years = points.flatMap((point, index) => {
    const year = yearOf(point);
    const opens = index === 0 || yearOf(points[index - 1]) !== year;
    const along = index / points.length;
    return opens && (year === newest || (year % step === 0 && along < 0.9)) ? [{ year, index, wideOnly: year !== newest && along > 0.76 }] : [];
  });
  return {
    points,
    rates: { low: rateLow, high: rateHigh, ticks: range(rateLow, rateHigh, rateHigh - rateLow > 6 ? 3 : 2) },
    gap: { low: gapLow, high: gapHigh, ticks: range(Math.ceil(gapLow), gapHigh, 1).map((tick) => tick + 0) },
    years,
    rangeLabel: `${formatMonthYearShortFromValue(first.date)} – ${formatMonthYearShortFromValue(points.at(-2)?.date ?? readingDate)}`,
    summary: describe(points),
  };
};
