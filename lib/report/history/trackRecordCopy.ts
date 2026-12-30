import { CLEAR_OF_LINE_POINTS, DEFAULT_THRESHOLDS } from "../../regimeEngineCore";
import { OPERATING_LATITUDE_RISK_WEIGHT } from "../homeBrief/weeklyLeadershipBrief";
import { formatMonthYearShortFromValue } from "../../formatters";
import { OPERATING_LATITUDE_LABEL } from "../wording/reportCopy";
import type { TrackRecord } from "./trackRecord";

/**
 * The one sentence that says how the call changes, for every surface that
 * grades the record.
 *
 * `/history` and `/trust` used to explain the same rule three different ways —
 * "hysteresis in the scoring", "the confirmation gate publishes a dwelt
 * crossing", "classification line" — each a name for the mechanism rather than
 * a statement of what it does. A reader met three undefined terms for one fact.
 * The fact is stated here once, in the reader's terms, and imported.
 *
 * It said a second reading past the line was enough until 2026-12-30, and a score a point
 * or two past it can wait there for months without changing anything.
 */
export const CALL_CHANGE_RULE =
  `Conditions change when a score is at least ${CLEAR_OF_LINE_POINTS} points past its line at a second reading.`;

/**
 * How often the record has given anyone a reason to act, said where the product
 * says what it is for. The weekly cadence is how the guidance is delivered, not
 * how often it moves, and a reader choosing whether to rely on it should see
 * the second number before the first sets their expectation.
 */
export const describeRecordCadence = (
  record: Pick<TrackRecord, "firstRecordDate" | "monthsCovered" | "regimeChanges" | "lineCrossingMonths">,
): string =>
  `Since ${formatMonthYearShortFromValue(record.firstRecordDate)}, conditions have changed ${record.regimeChanges} ` +
  `${record.regimeChanges === 1 ? "time" : "times"} in ${record.monthsCovered} months, and an area paused or restarted ` +
  `in ${record.lineCrossingMonths} of them. Most Mondays, nothing has moved.`;

/**
 * The record in one line, for the slide a board reads (2026-11-03).
 *
 * A director weighing a weekly call against their own judgement asks how often it
 * has moved before; the slide answered with this week alone. The hold is named only
 * when the last month-end shows the conditions the week does: a Stormy week over a
 * record that ends Cloudy would print "Cloudy since Mar 2026" under a Stormy badge,
 * so that week gets the count alone. Null without a record, so nothing prints.
 */
export const describeSlideRecord = (
  regime: string,
  record: Pick<TrackRecord, "firstRecordDate" | "monthsCovered" | "regimeChanges" | "currentRegime" | "currentRegimeLabel" | "currentHoldStartDate"> | null,
): string | null => {
  if (!record) return null;
  const count =
    `Conditions have changed ${record.regimeChanges} ${record.regimeChanges === 1 ? "time" : "times"} ` +
    `in the ${record.monthsCovered} months since ${formatMonthYearShortFromValue(record.firstRecordDate)}.`;
  return record.currentRegime === regime
    ? `${record.currentRegimeLabel} since ${formatMonthYearShortFromValue(record.currentHoldStartDate)}. ${count}`
    : count;
};

/*
 * What a period's page is about, in the words someone looking for that quarter types.
 * The scores read interest rates and credit markets, and the only test against startup fundraising
 * covers 2012 to 2024 (docs/research/premise-test-results.md). Before that the name would be wrong:
 * 1999 and 2000 score Freezing because rates were high, and startups raised more than ever.
 */
const FUNDING_TESTED_FROM = 2012;
export const historySubject = (year: number) =>
  year >= FUNDING_TESTED_FROM ? "Startup funding conditions" : "Interest rate and credit conditions";

/**
 * What a past period's page is, said at its top (2026-10-09). The year and quarter
 * pages led with "Standing guidance" and "By Kanav Jain" over a 2012 date, which read
 * as guidance written in 2012; the first weekly brief was published in 2026, and the
 * disclaimer that said so lived only on /history. `firstPublishedWeek` is the Monday
 * of the oldest published brief.
 */
export const describeReconstructedPeriod = (periodTitle: string, firstPublishedWeek: string): string =>
  `This is a reconstruction. We scored ${periodTitle}'s interest rates and credit markets with today's formula, and nobody was sent this guidance at the time. ` +
  `We started publishing weekly briefs in the week of ${firstPublishedWeek}.`;

/*
 * The record's figures as published before its last re-score, kept where the
 * record is discussed so a change of basis is visible rather than silent
 * (docs/decisions/feature-log/01-product-surfaces.md §1.1.67). Authored, because the engine that
 * produced them no longer runs: these are the numbers /history and /calibration
 * printed on the day, from the archive engine-2026-10-06 scored. While the
 * re-score leaves them unchanged the line points at the figures beside it
 * rather than printing them twice (§1.1.63); once they differ it prints them.
 */
const LAST_RESCORE = {
  dateLabel: "Oct 9, 2026",
  change: "after adding the Chicago Fed's financial conditions index, so past months use the same inputs as the guidance does now",
  before: { held: 169, comparisons: 176, changes: 7, signaled: 2, graded: 5 },
} as const;

const percent = (held: number, of: number) => `${Math.round((held / of) * 100)}%`;

const rescoreLead = () => `We re-scored the record on ${LAST_RESCORE.dateLabel}, ${LAST_RESCORE.change}.`;

/** /calibration's line on the last re-score: the study's count before it, where that differs from the count above. */
export const describeCalibrationRescore = (now: { held: number; comparisons: number }): string => {
  const { before } = LAST_RESCORE;
  return now.held === before.held && now.comparisons === before.comparisons
    ? `${rescoreLead()} No month's conditions changed, and the count above is the same as before.`
    : `${rescoreLead()} Before that, conditions stayed the same in ${before.held} of ${before.comparisons} comparisons (${percent(before.held, before.comparisons)}).`;
};

/** /history's line on the last re-score: the changes and the advance signals before it, where those differ from the tiles. */
export const describeTrackRecordRescore = (now: { changes: number; signaled: number; graded: number }): string => {
  const { before } = LAST_RESCORE;
  return now.changes === before.changes && now.signaled === before.signaled && now.graded === before.graded
    ? `${rescoreLead()} No month's conditions changed, and the counts above are the same as before.`
    : `${rescoreLead()} Before that, we counted ${before.changes} changes in conditions, and ${before.signaled} of the last ${before.graded} were signaled in advance.`;
};

/**
 * Where operating latitude sits against the four conditions (2026-10-14).
 * /history introduced it as a third score after the page had taught two, and
 * nothing said how it relates to the weather words. It is a blend of the same
 * two scores, so the two change lines fix one value of it that no reading in
 * Sunny's quadrant falls below and none in Freezing's rises above; Cloudy and
 * Stormy, each hard on one score, can land either side. On the record through
 * Sep 2026, Sunny months read 50-100, Freezing 0-42, Cloudy 42-49, Stormy 21-69.
 */
/**
 * The one value of operating latitude the two change lines fix (44 at today's lines):
 * the sentence below names it, and /history's chart of the score draws it, from here.
 */
export const latitudeConditionLine = (
  thresholds: { tightnessRegime: number; riskAppetiteRegime: number } = DEFAULT_THRESHOLDS,
) =>
  Math.round(
    OPERATING_LATITUDE_RISK_WEIGHT * thresholds.riskAppetiteRegime + (1 - OPERATING_LATITUDE_RISK_WEIGHT) * (100 - thresholds.tightnessRegime),
  );

export const describeLatitudeAgainstConditions = (
  thresholds: { tightnessRegime: number; riskAppetiteRegime: number } = DEFAULT_THRESHOLDS,
) => {
  const boundary = latitudeConditionLine(thresholds);
  /* Said of the quadrants, not the months: conditions change only after a second
     reading, so a month can carry its old word for one reading past a line. */
  return `When the scores are Sunny, ${OPERATING_LATITUDE_LABEL} is always ${boundary} or higher. When they're Freezing, it's ${boundary} or lower. Cloudy and Stormy can be on either side, because only one score is bad.`;
};
