import type { RegimeKey } from "../regimeEngine";
import { getRegimePublicLabel } from "../regimePresentation";
import { formatMonthAfter } from "../timeMachine/monthFormatting";
import type { TimeMachineRegimeEntry } from "../timeMachine/timeMachineCache";

/** How long past stretches of the week's conditions lasted, on the month-end record. */
type PastStretches = { regimeLabel: string; medianMonths: number; longestMonths: number; count: number };

/** Null where the record holds no finished stretch of these conditions. */
export const pastStretches = (series: readonly TimeMachineRegimeEntry[], regime: RegimeKey): PastStretches | null => {
  const ordered = [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const spells: { regime: RegimeKey; months: number }[] = [];
  for (const entry of ordered) {
    const last = spells.at(-1);
    if (last?.regime === entry.regime) last.months += 1;
    else spells.push({ regime: entry.regime, months: 1 });
  }
  /* The last stretch is still running, so its length is not one yet. */
  const months = spells.slice(0, -1).flatMap((spell) => (spell.regime === regime ? [spell.months] : [])).sort((a, b) => a - b);
  const longest = months.at(-1);
  const upper = months[Math.floor(months.length / 2)];
  const lower = months[Math.ceil(months.length / 2) - 1];
  if (longest === undefined || upper === undefined || lower === undefined) return null;
  return { regimeLabel: getRegimePublicLabel(regime), medianMonths: Math.round((lower + upper) / 2), longestMonths: longest, count: months.length };
};

/** "Past Freezing stretches lasted 14 months at the median and 36 at the longest." */
export const describePastStretches = ({ regimeLabel, medianMonths, longestMonths, count }: PastStretches): string =>
  count === 1
    ? `The one past ${regimeLabel} stretch since 1990 lasted ${longestMonths} ${longestMonths === 1 ? "month" : "months"}.`
    : `Past ${regimeLabel} stretches lasted ${medianMonths} ${medianMonths === 1 ? "month" : "months"} at the median and ${longestMonths} at the longest.`;

export type RunwayCashChart = {
  /** Months across the plot. */
  domain: number;
  cashUsd: number;
  /** Where the cash line ends: the month it reaches zero, or the plot's edge with cash still left. */
  end: { month: number; cashUsd: number };
  /** The month cash runs out, and its name; null label until the browser's date is known. */
  runsOut: { month: number; label: string | null; onPlot: boolean };
  raise: { from: number; to: number; label: string | null } | null;
  hold: { from: number; to: number };
  ticks: number[];
};

const tickStep = (domain: number) => (domain <= 20 ? 3 : domain <= 48 ? 6 : 12);

/**
 * The planner's answer as one drawing: cash falling at today's net burn, the raise window
 * across it, and the runway to hold on the same months.
 *
 * Every number is the plan's own (`buildRunwayPlan`), and the months are named by the function
 * the sentences under the chart use, so the drawing and the words agree. `now` is null on the
 * server, whose month can differ from the reader's: the chart draws, and names its months later.
 */
export const buildRunwayCashChart = ({
  cashUsd,
  runwayMonths,
  raiseWindow,
  hold,
  now,
}: {
  cashUsd: number;
  runwayMonths: number;
  raiseWindow: { startMonth: number; endMonth: number } | null;
  hold: { minMonths: number; maxMonths: number };
  now: Date | null;
}): RunwayCashChart | null => {
  if (!(cashUsd > 0) || !(runwayMonths > 0)) return null;
  /* A runway far past the range to hold would squeeze the raise window to a hairline, so the
     plot stops at twice the range and the line leaves it with cash still in the bank. */
  const domain = Math.ceil(Math.min(Math.max(runwayMonths, hold.maxMonths) * 1.08, hold.maxMonths * 2));
  const onPlot = runwayMonths <= domain;
  const month = (months: number) => (now ? formatMonthAfter(now, months) : null);
  const step = tickStep(domain);
  const raiseLabel = () => {
    if (!raiseWindow || !now) return null;
    const until = formatMonthAfter(now, raiseWindow.endMonth);
    if (raiseWindow.startMonth <= 0) return `Raise now, by ${until}`;
    const from = formatMonthAfter(now, raiseWindow.startMonth);
    /* "Feb to May 2027": the year once, where both months share it. */
    return `Raise ${from.slice(-4) === until.slice(-4) ? from.slice(0, -5) : from} to ${until}`;
  };
  return {
    domain,
    cashUsd,
    end: onPlot ? { month: runwayMonths, cashUsd: 0 } : { month: domain, cashUsd: cashUsd * (1 - domain / runwayMonths) },
    runsOut: { month: runwayMonths, label: month(runwayMonths), onPlot },
    raise: raiseWindow ? { from: Math.max(0, raiseWindow.startMonth), to: Math.min(raiseWindow.endMonth, domain), label: raiseLabel() } : null,
    hold: { from: hold.minMonths, to: hold.maxMonths },
    ticks: Array.from({ length: Math.floor(domain / step) + 1 }, (_, index) => index * step),
  };
};
