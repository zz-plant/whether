import type { loadHomePageAssembly } from "../lib/report/homePageAssemblyLoader";
import type { BoundedDecisionRule, RuleConditionMetric } from "../lib/report/boundedDecisionRules";
import { buildAreaDecision } from "../lib/report/home/areaDecision";
import { buildScoreChecks } from "../lib/report/scoreCheck";
import type { PublishedBrief } from "../lib/report/publishedBriefs";
import { ENGINE_VERSION } from "../lib/regimeEngine";
import { formatDateUTC } from "../lib/formatters";
import type { DecisionPickerOption } from "./components/home/DecisionPicker";

type ReportData = Awaited<ReturnType<typeof loadHomePageAssembly>>["reportData"];

/* The weekly record is not edited, so when a figure for its day arrives after it was
   published the live score moves and the record does not. Said where the live score is,
   or a reader who opens both pages finds two numbers for one date. */
const describePublishedDifference = (
  metric: RuleConditionMetric,
  score: number,
  recordDate: string,
  published: Pick<PublishedBrief, "recordDate" | "publishedAt" | "scores"> | undefined,
) => {
  const then = published?.scores?.[metric];
  /* A record another engine scored differs for that reason, not for a late figure. */
  return published?.scores?.engineVersion === ENGINE_VERSION && then !== undefined && then !== score && published.recordDate.slice(0, 10) === recordDate.slice(0, 10)
    ? `The brief published ${formatDateUTC(published.publishedAt).replace(/, \d{4}$/, "")} says ${then}: a figure for that day came in or was revised after it.`
    : null;
};

/**
 * What the brief's rows open on and the sum under each score, out of the route so the page
 * stays under its line cap. Both read the reading the page is showing: its scores, its
 * rates and the date those rates were published for.
 */
export const buildHomeChecks = ({ reportData, scores, areaRows, rules, published }: {
  reportData: ReportData;
  scores: Record<RuleConditionMetric, number>;
  /** The rows on the page; none on a saved copy or an archived month, which have no strip. */
  areaRows: readonly DecisionPickerOption[];
  rules: readonly BoundedDecisionRule[];
  /** This week's published record, whose scores can be a point off a later reading of the same day. */
  published?: Pick<PublishedBrief, "recordDate" | "publishedAt" | "scores">;
}) => {
  const { yields, record_date: recordDate } = reportData.treasury;
  const baseRateLine = reportData.assessment.thresholds.baseRateTightness;
  return {
    scoreChecks: buildScoreChecks({ scores, yields, recordDate, baseRateLine }).map((check) => ({
      ...check,
      published: describePublishedDifference(check.metric, scores[check.metric], recordDate, published),
    })),
    areaDecisions: areaRows.flatMap((row) => {
      const rule = rules.find((candidate) => candidate.area === row.area);
      return rule
        ? [buildAreaDecision({ rule, action: row.rule, held: Boolean(row.pause?.met && row.resume), scores, yields, baseRateLine, answer: row.answer })]
        : [];
    }),
  };
};
