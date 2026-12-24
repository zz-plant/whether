import type { RegimeKey, RegimeThresholds } from "../../regimeEngine";

/**
 * The answer each instrument on `/signals` gives, for its closed summary.
 *
 * Where the panel computes something (the runs of conditions) the panel and the summary call the
 * same function here, so the line over a disclosure cannot disagree with what opens under it
 * (ui-ux-standards §XII, §XV). Five of the seven instruments went on 2026-12-23.
 */

/** The lines a reading is judged against, named: "rate 3.5% · funding pressure 70 · risk appetite 50". */
export const formatChangeLines = (
  thresholds: Pick<RegimeThresholds, "baseRateTightness" | "tightnessRegime" | "riskAppetiteRegime">,
) =>
  `rate ${thresholds.baseRateTightness}% · funding pressure ${thresholds.tightnessRegime} · risk appetite ${thresholds.riskAppetiteRegime}`;

type ConditionsEntry = { year: number; month: number; regime: RegimeKey };

/**
 * Consecutive months under one set of conditions, oldest first, with the
 * number of changes between them and the longest run. The month-by-month
 * timeline draws the runs and prints the two facts; the summary over it
 * quotes the count.
 */
export const summarizeConditionRuns = <Entry extends ConditionsEntry>(series: readonly Entry[]) => {
  const runs = series.reduce<{ regime: RegimeKey; count: number; start: Entry; end: Entry }[]>((acc, entry) => {
    const lastRun = acc.at(-1);
    if (!lastRun || lastRun.regime !== entry.regime) {
      acc.push({ regime: entry.regime, count: 1, start: entry, end: entry });
      return acc;
    }
    lastRun.count += 1;
    lastRun.end = entry;
    return acc;
  }, []);
  const longestRun = runs.reduce<(typeof runs)[number] | null>(
    (longest, run) => (!longest || run.count > longest.count ? run : longest),
    null,
  );
  return { runs, changeCount: Math.max(runs.length - 1, 0), longestRun, months: series.length };
};

/** "Conditions changed 3 times in the last 24 months", in the timeline's words. */
export const describeConditionChanges = ({ changeCount, months }: { changeCount: number; months: number }) =>
  changeCount === 0
    ? `Conditions haven't changed in the last ${months} months`
    : `Conditions changed ${changeCount === 1 ? "once" : `${changeCount} times`} in the last ${months} months`;
