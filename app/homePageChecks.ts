import type { loadHomePageAssembly } from "../lib/report/home/homePageAssemblyLoader";
import type { BoundedDecisionRule, RuleConditionMetric } from "../lib/report/decisions/boundedDecisionRules";
import { buildAreaDecision } from "../lib/report/home/areaDecision";
import { RATE_SERIES, buildScoreChecks } from "../lib/report/scores/scoreCheck";
import { computeCurveSlope } from "../lib/regimeEngineCore";
import { formatShortRate } from "../lib/report/scores/fedSteps";
import type { FigureFacts, FigureInput } from "../lib/report/home/figureSources";
import type { PublishedBrief } from "../lib/report/brief/publishedBriefs";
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

const LINE_NAMES = { pause: "pause line", resume: "restart line" } as const;

/* What the page says about a figure a reader points at (`resolveFigure`): this reading's own
   scores, lines and rates, each with its source and day. */
const buildFigureFacts = ({ reportData, scores, rules, published, previous, checks }: {
  reportData: ReportData;
  scores: Record<RuleConditionMetric, number>;
  rules: readonly BoundedDecisionRule[];
  published?: Pick<PublishedBrief, "recordDate" | "publishedAt" | "scores">;
  previous?: { scores: Record<RuleConditionMetric, number> | null; when: string };
  checks: ReturnType<typeof buildScoreChecks>;
}): FigureFacts => {
  const { treasury, macroSeries, scoringBasis, assessment } = reportData;
  const asOf = formatDateUTC(treasury.record_date);
  const rate = (key: keyof typeof RATE_SERIES): FigureInput[] => {
    const value = treasury.yields[key];
    return typeof value === "number"
      ? [{ key: key === "oneMonth" ? "baseRate" : key, name: RATE_SERIES[key].label, value: formatShortRate(value), source: "FRED, U.S. Treasury rates", href: RATE_SERIES[key].href, when: asOf }]
      : [];
  };
  const slope = computeCurveSlope(treasury.yields);
  const change = { tightness: assessment.thresholds.tightnessRegime, riskAppetite: assessment.thresholds.riskAppetiteRegime };
  const metric = (name: RuleConditionMetric): FigureFacts["metrics"][RuleConditionMetric] => {
    const lines = (["pause", "resume"] as const).flatMap((side) =>
      rules.flatMap((rule) => rule[side].conditions.filter((condition) => condition.metric === name).map((condition) => ({ value: condition.value, name: LINE_NAMES[side] }))));
    const check = checks.find((entry) => entry.metric === name);
    const then = published?.scores?.[name];
    return {
      score: scores[name],
      basis: name === "tightness" ? "the US 1-month rate" : "the US 10-year and 2-year rates",
      previous: previous?.scores ? { value: previous.scores[name], when: previous.when } : null,
      published: published && typeof then === "number" ? { value: then, when: formatDateUTC(published.publishedAt) } : null,
      counted: scoringBasis.notCounted.find((entry) => entry.metric === name)?.score ?? null,
      lines: [...new Map([...lines, { value: change[name], name: "change line" }].map((line) => [line.value, line])).values()],
      steps: check?.steps.map((step) => step.figure) ?? [],
    };
  };
  return {
    asOf,
    metrics: { tightness: metric("tightness"), riskAppetite: metric("riskAppetite") },
    inputs: [
      ...rate("oneMonth"), ...rate("threeMonth"), ...rate("twoYear"), ...rate("tenYear"),
      ...(slope === null ? [] : [{ key: "curveSlope", name: "10-year rate less the 2-year", value: slope.toFixed(2), source: "FRED, U.S. Treasury rates", href: RATE_SERIES.tenYear.href, when: asOf }]),
      ...macroSeries.flatMap((series) => (typeof series.value === "number"
        ? [{ key: series.id, name: series.label, value: String(series.value), source: series.sourceLabel, href: series.sourceUrl ?? null, when: formatDateUTC(series.record_date) }]
        : [])),
    ],
  };
};

/**
 * What the brief's rows open on and the sum under each score, out of the route so the page
 * stays under its line cap. Both read the reading the page is showing: its scores, its
 * rates and the date those rates were published for.
 */
export const buildHomeChecks = ({ reportData, scores, areaRows, rules, published, previous }: {
  reportData: ReportData;
  scores: Record<RuleConditionMetric, number>;
  /** The rows on the page; none on a saved copy or an archived month, which have no strip. */
  areaRows: readonly DecisionPickerOption[];
  rules: readonly BoundedDecisionRule[];
  /** This week's published record, whose scores can be a point off a later reading of the same day. */
  published?: Pick<PublishedBrief, "recordDate" | "publishedAt" | "scores">;
  /** The earlier reading the page compares with, and its day. */
  previous?: { scores: Record<RuleConditionMetric, number> | null; when: string };
}) => {
  const { yields, record_date: recordDate } = reportData.treasury;
  const baseRateLine = reportData.assessment.thresholds.baseRateTightness;
  const checks = buildScoreChecks({ scores, yields, recordDate, baseRateLine });
  return {
    figureFacts: buildFigureFacts({ reportData, scores, rules, published, previous, checks }),
    scoreChecks: checks.map((check) => ({
      ...check,
      published: describePublishedDifference(check.metric, scores[check.metric], recordDate, published),
    })),
    areaDecisions: areaRows.flatMap((row) => {
      const rule = rules.find((candidate) => candidate.area === row.area);
      return rule
        ? [buildAreaDecision({ rule, action: row.rule, held: Boolean(row.pause?.met && row.resume), scores, yields, baseRateLine, answer: row.answer, holdLimit: row.holdLimit })]
        : [];
    }),
  };
};
