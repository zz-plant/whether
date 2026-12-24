import type { loadHomePageAssembly } from "../lib/report/home/homePageAssemblyLoader";
import type { getMonthlyRegimeHistory } from "../lib/summary/monthlyRegimeHistory";
import { formatDateUTC } from "../lib/formatters";
import { comparisonBasis } from "../lib/report/changes/comparisonBasis";
import { describeConditionsTrail } from "../lib/report/home/homeSectionModel";
import { describeScoreMovementCaveat } from "../lib/report/changes/scoreMovement";

type ReportData = Awaited<ReturnType<typeof loadHomePageAssembly>>["reportData"];

const CONDITIONS_TRAIL_MONTHS = 6;
/** The weather map draws the year that led here. */
const YEAR_PATH_MONTHS = 12;

/**
 * Raw inputs behind the scores: a plain name to read, and the market's own name on
 * hover (2026-12-08). "BBB spread" and "High-yield spread" were the market's names
 * alone, which a founder reading the brief had to look up.
 */
const INPUT_HISTORY_LABELS: Record<string, { label: string; term: string }> = {
  CPI_YOY: { label: "Inflation", term: "CPI, change over a year" },
  UNEMPLOYMENT_RATE: { label: "Unemployment", term: "U.S. unemployment rate" },
  HY_CREDIT_SPREAD: { label: "Risky-company borrowing cost", term: "High-yield credit spread over Treasuries" },
  BBB_CREDIT_SPREAD: { label: "Solid-company borrowing cost", term: "BBB credit spread over Treasuries" },
  VIX_INDEX: { label: "Stock market nerves", term: "VIX volatility index" },
  CHICAGO_FCI: { label: "Financial conditions", term: "Chicago Fed financial conditions index" },
};

/**
 * The two history series the brief draws: the month-end conditions path and the raw
 * inputs behind the scores. Both are pure projections of data the report already loaded;
 * they live here so the route does not carry their shaping rules.
 */
export function buildHomeHistoryModels({
  reportData,
  alignedRegimeHistory,
}: {
  reportData: ReportData;
  alignedRegimeHistory: ReturnType<typeof getMonthlyRegimeHistory>;
}) {
  /* The conditions map's path: the month-end readings before this reading's month,
     oldest first. The month in progress is left out, because the cron writes it from the
     same week the current point already draws. */
  const currentMonthKey = reportData.treasury.record_date.slice(0, 7);
  const earlierMonthEnds = alignedRegimeHistory
    .filter((entry) => entry.record_date.slice(0, 7) < currentMonthKey)
    .flatMap((entry) =>
      typeof entry.tightness === "number" && typeof entry.riskAppetite === "number"
        ? [{ recordDate: entry.record_date, tightness: entry.tightness, riskAppetite: entry.riskAppetite }]
        : [],
    );
  const conditionsTrailEntries = earlierMonthEnds.slice(-CONDITIONS_TRAIL_MONTHS);
  const toPoint = (entry: (typeof earlierMonthEnds)[number]) => ({
    tightness: entry.tightness,
    riskAppetite: entry.riskAppetite,
    label: formatDateUTC(entry.recordDate),
    /* "2026-05": the month the dot stands for, which the page's month cursor names. */
    month: entry.recordDate.slice(0, 7),
  });

  /* The path is month-ends whichever reading the week compares with, so its
     like-for-like note reads the month-end split and is dated by the month-end. */
  const conditionsTrail = {
    points: conditionsTrailEntries.map(toPoint),
    year: earlierMonthEnds.slice(-YEAR_PATH_MONTHS).map(toPoint),
    caption: describeConditionsTrail(conditionsTrailEntries.map((entry) => entry.recordDate)),
    caveat: describeScoreMovementCaveat(
      reportData.monthEndComparison?.movement,
      comparisonBasis(reportData.monthEndComparison?.comparedWith),
    ),
  };

  /* Trailing history of the raw inputs behind the scores, from the macro series the report
     already loaded (no extra read). Null values are dropped; series with fewer than three
     readings render nothing. */
  const inputHistory = reportData.macroSeries
    .flatMap((series) => {
      const labelInfo = INPUT_HISTORY_LABELS[series.id];
      if (labelInfo === undefined) return [];
      return [{
        key: series.id,
        label: labelInfo.label,
        term: labelInfo.term,
        points: (series.history ?? [])
          .filter((point): point is { date: string; value: number } =>
            typeof point.value === "number" && Number.isFinite(point.value))
          .map((point) => ({ label: formatDateUTC(point.date), value: point.value })),
      }];
    })
    .filter((series) => series.points.length >= 3);

  return { conditionsTrail, inputHistory };
}
