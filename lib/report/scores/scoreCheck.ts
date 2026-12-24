import {
  BASE_RATE_TIGHTNESS_MULTIPLIER,
  RISK_APPETITE_MAX_SLOPE,
  RISK_APPETITE_MIN_SLOPE,
  TIGHTNESS_BASE_RATE_POINTS,
  computeCurveSlope,
  computeRiskAppetiteScore,
  computeTightnessScore,
  getBaseRate,
} from "../../regimeEngineCore";
import type { TreasuryYields } from "../../types";
import { isRuleConditionMet, ruleMetricLabel, type RuleCondition, type RuleConditionMetric } from "../decisions/boundedDecisionRules";
import { buildComparedWith } from "../changes/comparisonBasis";
import { describeFedSteps, formatShortRate } from "./fedSteps";

/**
 * Each score as a sum a reader can redo: the rate it starts from, on its date, with the
 * public series that rate is published in, and the arithmetic to the number on the page
 * (2026-12-22).
 *
 * The brief printed 90 and 47 and left the route to them to `/trust`, about five steps
 * away: the page, its scores section, a fold, a link, and for the 10-year less 2-year gap
 * the link opened the 1-month bill. The dated weekly record named no figure at all and
 * linked the Treasury's front door. Both print this one object now, so a week cannot be
 * worked two ways.
 *
 * The rate's own points come from the engine's functions, never a second copy of the
 * formula; whatever else moved the score is stated as the points left over. Nothing is
 * returned for a reading whose rates are not in hand.
 */
export type ScoreCheckPart = {
  text: string;
  /** The public series this figure is published in. */
  href?: string;
};

/** One figure on the way to a score, and what was just done to get it. */
type ScoreStep = { figure: string; note: string };

export type ScoreCheck = {
  metric: RuleConditionMetric;
  /** The same sum taken one step at a time, from the published rate to the score. */
  steps: ScoreStep[];
  /** "US 1-month rate 4.31% on Dec 18.", the rate linked to its series. */
  reading: ScoreCheckPart[];
  /** "(4.31 − 3.5) × 180 = 146, capped at 90." */
  sum: ScoreCheckPart[];
  /** Why the week's published record shows another number for the same day, where it does. */
  published?: string | null;
};

const fredSeries = (id: string) => `https://fred.stlouisfed.org/series/${id}`;

/** The series each rate the engine reads is published in, by the name the page gives the rate. */
export const RATE_SERIES = {
  oneMonth: { label: "1-month rate", href: fredSeries("DGS1MO") },
  threeMonth: { label: "3-month rate", href: fredSeries("DGS3MO") },
  twoYear: { label: "2-year rate", href: fredSeries("DGS2") },
  tenYear: { label: "10-year rate", href: fredSeries("DGS10") },
} as const;

export type RateSeriesKey = keyof typeof RATE_SERIES;

const SCORED_RATE = { "1M": RATE_SERIES.oneMonth, "3M": RATE_SERIES.threeMonth } as const;

const signed = (value: number) => (value < 0 ? `−${Math.abs(value).toFixed(2)}` : value.toFixed(2));
const round2 = (value: number) => Math.round(value * 100) / 100;

const ownPoints = (metric: RuleConditionMetric, input: number, baseRateLine: number) =>
  metric === "tightness" ? computeTightnessScore(input, 0, baseRateLine) : computeRiskAppetiteScore(input);

type CheckInputs = {
  scores: Record<RuleConditionMetric, number>;
  yields: TreasuryYields;
  /** The day the rates were published for. */
  recordDate: string;
  /** Where the short rate starts adding to funding pressure (`thresholds.baseRateTightness`). */
  baseRateLine: number;
};

/** The rate behind a score: its value, and the points the score has beyond it. Null when the rate is not in hand. */
const scoreInput = (metric: RuleConditionMetric, { scores, yields, baseRateLine }: Omit<CheckInputs, "recordDate">) => {
  if (metric === "tightness") {
    const { value, used } = getBaseRate(yields);
    if (used !== "1M" && used !== "3M") return null;
    return { value, rate: SCORED_RATE[used], rest: scores.tightness - ownPoints(metric, value, baseRateLine) };
  }
  const slope = computeCurveSlope(yields);
  if (slope === null) return null;
  const value = round2(slope);
  return { value, rate: RATE_SERIES.tenYear, rest: scores.riskAppetite - ownPoints(metric, value, baseRateLine) };
};

/* What else moved the score, as the end of its sum: ", less 1 for stock-market volatility." */
const describeRest = (metric: RuleConditionMetric, rest: number): ScoreCheckPart[] => {
  if (rest === 0) return [{ text: "." }];
  const lead = `, ${rest < 0 ? "less" : "plus"} ${Math.abs(rest)} for `;
  return metric === "tightness"
    ? [{ text: `${lead}the smaller inputs.` }]
    : [{ text: lead }, { text: "stock-market volatility", href: fredSeries("VIXCLS") }, { text: "." }];
};

/* The last step, where anything beyond the rate is in the score. */
const stepForRest = (metric: RuleConditionMetric, rest: number, score: number): ScoreStep[] =>
  rest === 0
    ? []
    : [{ figure: String(score), note: `${rest < 0 ? "less" : "plus"} ${Math.abs(rest)} for ${metric === "tightness" ? "the smaller inputs" : "stock-market volatility"}` }];

export const buildScoreCheck = (metric: RuleConditionMetric, inputs: CheckInputs): ScoreCheck | null => {
  const input = scoreInput(metric, inputs);
  if (!input) return null;
  const day = buildComparedWith(inputs.recordDate, inputs.recordDate)?.label;
  const on = day ? ` on ${day}` : "";
  const own = ownPoints(metric, input.value, inputs.baseRateLine);
  if (metric === "tightness") {
    const raw = Math.round((input.value - inputs.baseRateLine) * BASE_RATE_TIGHTNESS_MULTIPLIER);
    const bound = raw > TIGHTNESS_BASE_RATE_POINTS ? `, capped at ${own}` : raw < 0 ? `, so ${own}` : "";
    return {
      metric,
      steps: [
        { figure: formatShortRate(input.value), note: `US ${input.rate.label}${on}` },
        { figure: signed(round2(input.value - inputs.baseRateLine)), note: `less ${inputs.baseRateLine}%, where pressure starts` },
        { figure: String(raw).replace("-", "−"), note: `times ${BASE_RATE_TIGHTNESS_MULTIPLIER}` },
        ...(own === raw ? [] : [{ figure: String(own), note: raw < 0 ? "never below 0" : `capped at ${own}` }]),
        ...stepForRest(metric, input.rest, inputs.scores.tightness),
      ],
      reading: [
        { text: "US " },
        { text: input.rate.label, href: input.rate.href },
        { text: ` ${formatShortRate(input.value)}${on}.` },
      ],
      sum: [
        { text: `(${input.value.toFixed(2)} − ${inputs.baseRateLine}) × ${BASE_RATE_TIGHTNESS_MULTIPLIER} = ${String(raw).replace("-", "−")}${bound}` },
        ...describeRest(metric, input.rest),
      ],
    };
  }
  const range = RISK_APPETITE_MAX_SLOPE - RISK_APPETITE_MIN_SLOPE;
  const { tenYear, twoYear } = inputs.yields;
  return {
    metric,
    steps: [
      { figure: formatShortRate(tenYear ?? 0), note: `US 10-year rate${on}` },
      { figure: signed(input.value), note: `less the 2-year rate, ${formatShortRate(twoYear ?? 0)}` },
      { figure: signed(round2(input.value - RISK_APPETITE_MIN_SLOPE)), note: `plus ${Math.abs(RISK_APPETITE_MIN_SLOPE)}` },
      { figure: String(own), note: `as a percentage of ${range}` },
      ...stepForRest(metric, input.rest, inputs.scores.riskAppetite),
    ],
    reading: [
      { text: "US " },
      { text: RATE_SERIES.tenYear.label, href: RATE_SERIES.tenYear.href },
      { text: ` ${formatShortRate(tenYear ?? 0)} less ` },
      { text: "2-year", href: RATE_SERIES.twoYear.href },
      { text: ` ${formatShortRate(twoYear ?? 0)}${on}: ${signed(input.value)}.` },
    ],
    sum: [
      { text: `(${signed(input.value)} + ${Math.abs(RISK_APPETITE_MIN_SLOPE)}) ÷ ${range} × 100 = ${own}` },
      ...describeRest(metric, input.rest),
    ],
  };
};

/** Both scores' sums, for the surfaces that print the pair. A score with no rate in hand is left out. */
export const buildScoreChecks = (inputs: CheckInputs): ScoreCheck[] =>
  (["tightness", "riskAppetite"] as const).flatMap((metric) => buildScoreCheck(metric, inputs) ?? []);

const SCAN_LIMIT = 1000;

const describeGap = (gap: number) => `${Math.abs(gap).toFixed(2)} points ${gap < 0 ? "below" : "above"} the 2-year`;

/* A gap that has to widen above the 2-year is "at least"; one that has to close from below it is "at most". */
const boundOnGap = (gap: number, rising: boolean) => (rising === gap >= 0 ? "at least" : "at most");

/**
 * The market rate at which a line is met, with everything else as this week: "That is a US
 * 1-month rate below 3.87%. It is 4.31%, more than one quarter-point Fed cut away."
 *
 * Funding pressure sits at its ceiling through most of a tight year, so its distance to the
 * restart line does not move while the rate does. The rate is what a founder can follow in
 * the news and what a skeptic can look up. Null when something other than the rate is in the
 * score this week (one rate would not stand for the line), when the line is already met, or
 * when no rate reaches it.
 */
export const describeRateForLine = (condition: RuleCondition, inputs: Omit<CheckInputs, "recordDate">): string | null => {
  const { metric } = condition;
  const input = scoreInput(metric, inputs);
  if (!input || input.rest !== 0 || isRuleConditionMet(condition, inputs.scores[metric])) return null;
  const rising = condition.operator.startsWith(">");
  for (let step = 1; step <= SCAN_LIMIT; step += 1) {
    const at = round2(input.value + (rising ? step : -step) / 100);
    if (metric === "tightness" && at < 0) return null;
    if (!isRuleConditionMet(condition, ownPoints(metric, at, inputs.baseRateLine))) continue;
    if (metric === "riskAppetite") {
      return `That is a US 10-year rate ${boundOnGap(at, rising)} ${describeGap(at)}. It is ${describeGap(input.value).replace(/ the 2-year$/, "")} now.`;
    }
    /* The last rate that does not meet it, so "below 3.87%" agrees with the rate the conditions chart prints beside the line. */
    const edge = round2(at + (rising ? -0.01 : 0.01));
    return `That is a US ${input.rate.label} ${rising ? "above" : "below"} ${formatShortRate(edge)}. It is ${formatShortRate(input.value)}, ${describeFedSteps(at - input.value).phrase} away.`;
  }
  return null;
};

/**
 * One of an area's lines against this week's score: "Funding pressure is 90 and has to fall
 * below 66." for a restart, "Risk appetite is 47. Falling below 44 pauses it." for a pause.
 */
export const describeLineNow = (condition: RuleCondition, score: number, side: "pause" | "restart"): string => {
  const above = condition.operator.startsWith(">");
  const label = ruleMetricLabel[condition.metric];
  if (isRuleConditionMet(condition, score)) return `${label} is ${score}, already ${above ? "above" : "below"} ${condition.value}.`;
  return side === "pause"
    ? `${label} is ${score}. ${above ? "Rising above" : "Falling below"} ${condition.value} pauses it.`
    : `${label} is ${score} and has to ${above ? "rise above" : "fall below"} ${condition.value}.`;
};
