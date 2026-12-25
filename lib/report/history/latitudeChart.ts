import type { RegimeKey } from "../../types";
import { formatMonthYearShortFromValue } from "../../formatters";
import { buildTimeMachineHref } from "../../timeMachine/timeMachineSelection";
import { OPERATING_LATITUDE_LABEL } from "../wording/reportCopy";
import { latitudeConditionLine } from "./trackRecordCopy";
import type { TrackRecordRow } from "./trackRecord";

/**
 * Room to move across every month-end, for /history's "Monthly readings" (2026-11-18).
 *
 * The section defined the score in a paragraph and then folded 178 rows of it behind a
 * disclosure, so its shape over fourteen years (a long Sunny plateau, the 2022 drop,
 * the climb back) was something a reader had to assemble row by row. The chart reads
 * the rows the table prints (`TrackRecord.allRows`), so a point and its row cannot
 * disagree, and the line it draws across the scale is the one the paragraph names
 * (`latitudeConditionLine`).
 */
type LatitudePoint = {
  recordDate: string;
  value: number;
  regime: RegimeKey;
  /** The brief as it read that month (the time machine). */
  href: string;
  /** "Mar 2025 · Room to move 52 · Cloudy", the readout under the pointer. */
  readout: string;
};

/** What a drawing of the month-end record carries under its plot: the conditions strip and the years. */
export type MonthAxis = {
  /** Consecutive months under one condition, for the strip beneath the plot. */
  runs: { regime: RegimeKey; start: number; length: number }[];
  /** Where each year's first month-end sits, for the time axis. */
  years: { year: number; index: number }[];
};

/** The strip and the years for a run of month-ends, oldest first. */
export const buildMonthAxis = (months: readonly { recordDate: string; regime: RegimeKey }[]): MonthAxis => {
  const runs: MonthAxis["runs"] = [];
  const years: MonthAxis["years"] = [];
  months.forEach((month, index) => {
    const run = runs.at(-1);
    if (run && run.regime === month.regime) run.length += 1;
    else runs.push({ regime: month.regime, start: index, length: 1 });
    const year = Number(month.recordDate.slice(0, 4));
    if (years.at(-1)?.year !== year) years.push({ year, index });
  });
  return { runs, years };
};

/** The plot's narrowest width, in px, at each of the axis's three container widths: a 320px phone, 40rem and 64rem. */
const AXIS_WIDTHS = [256, 608, 992] as const;
/** The room a printed year takes with a gap after it, at the 12px floor. */
const YEAR_ROOM = 34;
const YEAR_STEPS = [1, 2, 5, 10, 20] as const;

type YearLabel = { year: number; index: number; shownAt: readonly [phone: boolean, wide: boolean, widest: boolean] };

/**
 * Which years print under the plot at each width: the closest round step (every year, every
 * second, every fifth) that leaves each label its own room, and the newest year always, flush
 * right. A year that would run into the newest is left out.
 *
 * Every year printed from 40rem, and every other one below it, until 2026-12-23. That was laid
 * out for a record from 2012; once it reached back to 1990, 37 years printed over each other.
 */
export const yearLabels = (years: MonthAxis["years"], months: number): YearLabel[] => {
  const newest = years.at(-1)?.year;
  const steps = AXIS_WIDTHS.map((width) => YEAR_STEPS.find((step) => ((step * 12) / months) * width >= YEAR_ROOM) ?? 20);
  return years.flatMap(({ year, index }) => {
    const shown = AXIS_WIDTHS.map(
      (width, tier) =>
        year === newest || (year % (steps[tier] ?? 1) === 0 && ((months - index) / months) * width >= 2 * YEAR_ROOM),
    );
    const shownAt = [shown[0] ?? false, shown[1] ?? false, shown[2] ?? false] as const;
    return shownAt.includes(true) ? [{ year, index, shownAt }] : [];
  });
};

export type LatitudeChart = MonthAxis & {
  /** Oldest first. */
  points: LatitudePoint[];
  /** The value the paragraph names: Sunny's quadrant never reads below it, Freezing's never above. */
  line: number;
  /** "Jan 2012 – Oct 2026". */
  rangeLabel: string;
};

export const buildLatitudeChart = (rows: readonly Pick<TrackRecordRow, "recordDate" | "regime" | "regimeLabel" | "boldness">[]): LatitudeChart | null => {
  const ordered = [...rows].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const first = ordered.at(0);
  const latest = ordered.at(-1);
  if (!first || !latest || ordered.length < 2) return null;

  const points = ordered.map((row) => {
    const monthLabel = formatMonthYearShortFromValue(row.recordDate);
    return {
      recordDate: row.recordDate,
      value: row.boldness,
      regime: row.regime,
      href: buildTimeMachineHref("/", { year: Number(row.recordDate.slice(0, 4)), month: Number(row.recordDate.slice(5, 7)) }),
      readout: `${monthLabel} · ${OPERATING_LATITUDE_LABEL} ${row.boldness} · ${row.regimeLabel}`,
    };
  });

  return {
    points,
    line: latitudeConditionLine(),
    ...buildMonthAxis(points),
    rangeLabel: `${formatMonthYearShortFromValue(first.recordDate)} – ${formatMonthYearShortFromValue(latest.recordDate)}`,
  };
};
