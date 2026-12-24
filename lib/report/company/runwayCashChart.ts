import type { RegimeKey } from "../../regimeEngine";
import { getRegimePublicLabel } from "../../regimePresentation";
import { formatMonthAfter } from "../../timeMachine/monthFormatting";
import type { TimeMachineRegimeEntry } from "../../timeMachine/timeMachineCache";
import type { RaiseDate } from "./raiseDate";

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

/** "Past Freezing stretches lasted a median of 14 months. The longest was 36." */
export const describePastStretches = ({ regimeLabel, medianMonths, longestMonths, count }: PastStretches): string =>
  count === 1
    ? `The one past ${regimeLabel} stretch since 1990 lasted ${longestMonths} ${longestMonths === 1 ? "month" : "months"}.`
    : `Past ${regimeLabel} stretches lasted a median of ${medianMonths} ${medianMonths === 1 ? "month" : "months"}. The longest was ${longestMonths}.`;

export type RunwayCashChart = {
  /** Months across the plot. */
  domain: number;
  cashUsd: number;
  /** Where the cash line ends: the month it reaches zero, or the plot's edge with cash still left. */
  end: { month: number; cashUsd: number };
  /** The month cash runs out, and its name; null label until the browser's date is known. */
  runsOut: { month: number; label: string | null; onPlot: boolean };
  /** The month to start raising by, where it is on the plot. */
  raise: { month: number; label: string | null } | null;
  /** What stands at month 0: "now", or the day of a cash figure that is more than a month old. */
  start: string;
  hold: { from: number; to: number };
  ticks: number[];
};

const tickStep = (domain: number) => (domain <= 20 ? 3 : domain <= 48 ? 6 : 12);

/**
 * The planner's answer as one drawing: cash falling at today's net burn, the date to start
 * raising by marked on it, and the runway to hold on the same months.
 *
 * Every number is the plan's own (`buildRunwayPlan`), and the months are named by the function
 * the sentences under the chart use, so the drawing and the words agree. `asOf` is null on the
 * server, whose month can differ from the reader's: the chart draws, and names its months later.
 */
export const buildRunwayCashChart = ({
  cashUsd,
  runwayMonths,
  raise,
  hold,
  asOf,
  start = "now",
}: {
  cashUsd: number;
  runwayMonths: number;
  raise: Pick<RaiseDate, "month" | "headline"> | null;
  hold: { minMonths: number; maxMonths: number };
  /** The day the cash was true, which every month counts from. */
  asOf: Date | null;
  start?: string;
}): RunwayCashChart | null => {
  if (!(cashUsd > 0) || !(runwayMonths > 0)) return null;
  /* A runway far past the range to hold would squeeze the months that matter to a sliver, so the
     plot stops at twice the range and the line leaves it with cash still in the bank. */
  const domain = Math.ceil(Math.min(Math.max(runwayMonths, hold.maxMonths) * 1.08, hold.maxMonths * 2));
  const onPlot = runwayMonths <= domain;
  const month = (months: number) => (asOf ? formatMonthAfter(asOf, months) : null);
  const step = tickStep(domain);
  return {
    domain,
    cashUsd,
    end: onPlot ? { month: runwayMonths, cashUsd: 0 } : { month: domain, cashUsd: cashUsd * (1 - domain / runwayMonths) },
    runsOut: { month: runwayMonths, label: month(runwayMonths), onPlot },
    raise: raise && raise.month <= domain ? { month: raise.month, label: asOf ? raise.headline.replace(/\.$/, "") : null } : null,
    start,
    hold: { from: hold.minMonths, to: hold.maxMonths },
    ticks: Array.from({ length: Math.floor(domain / step) + 1 }, (_, index) => index * step),
  };
};
