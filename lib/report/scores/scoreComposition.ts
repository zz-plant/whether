import {
  BASE_RATE_TIGHTNESS_MULTIPLIER,
  BASE_RATE_VELOCITY_LOOKBACK_DAYS,
  BASE_RATE_VELOCITY_MULTIPLIER,
  BASE_RATE_VELOCITY_POINTS,
  BASE_RATE_VELOCITY_THRESHOLD,
  CURVE_INVERSION_TIGHTNESS_MULTIPLIER,
  RISK_APPETITE_MAX_SLOPE,
  RISK_APPETITE_MIN_SLOPE,
  RISK_APPETITE_REGIME_THRESHOLD,
  TIGHTNESS_BASE_RATE_POINTS,
  TIGHTNESS_INVERSION_POINTS,
  computeTightnessScore,
  type RegimeAssessment,
} from "../../regimeEngineCore";
import { MACRO_ADJUSTMENT_CONSTANTS } from "../../regimeEngineDiagnostics";
import type { RegimeEvaluationContext, evaluateRegime } from "../../regimeEngine";
import type { MacroSeriesId, MacroSeriesReading, TreasuryData } from "../../types";
import { ruleMetricLabel, type RuleConditionMetric } from "../decisions/boundedDecisionRules";
import { BASE_RATE_SOURCE_LABELS } from "../wording/regimeDescription";
import { scoreSourceLabel } from "../changes/scoreMovement";
import { RATE_SERIES, type RateSeriesKey } from "./scoreCheck";
import { regimeSignalLabel } from "../wording/signalTranslations";
import { describeNotCountedScore, type ScoringBasis } from "./scoringBasis";

/**
 * How this week's two scores are built, input by input.
 *
 * `/trust` printed the formulas with their constants and never this week's
 * numbers, so "Rates are the biggest single input to funding pressure" (the
 * note on `/signals`) was a claim a reader could not check against the week.
 * This splits each published score into the points each input gave it, in the
 * engine's order, so the parts add up to the published score exactly; the
 * sentence a reader copies and the bars drawn beside it both read this object.
 *
 * The parts are the inputs scored in stages by the engine itself, as
 * `explainScoreMovement` does: rates alone (the rate ramp, then the curve's
 * inversion on top of it), then with the rate-speed history, then as
 * published, which adds the market reads the record scores. Each stage is a
 * whole number, so the differences are whole and sum to the score. When the
 * stages do not rebuild the published scores (a stored reading an earlier
 * engine scored), there is no split to trust and this returns null, and the
 * page prints neither the sentence nor the bars.
 *
 * The inputs the published score leaves out are not part of the sum. What they
 * would add is the scoring basis's own entry (`ScoringBasis.notCounted`), the
 * object the "Not counted: …" sentence is printed from, drawn apart from the
 * counted parts.
 */

export type CompositionSource =
  | "rateLevel"
  | "inversion"
  | "rateSpeed"
  | "financialConditions"
  | "curve"
  | "marketStress"
  | "credit"
  | "startupMarket";

type CompositionMetric = RuleConditionMetric;

export type CompositionPart = {
  source: CompositionSource;
  /** The input as a heading: "Short-term borrowing rate". */
  name: string;
  /** The input inside a sentence: "the short-term borrowing rate". */
  clause: string;
  /** The points it gave the score, signed. */
  points: number;
  /** Where it sits on the score's 0–100 scale, lower end first: the running total before it and after it. */
  from: number;
  to: number;
  /** This reading of the input: "1-month Treasury bill 4.10%". */
  reading: string;
  /** How the score weighs it: "180 points for each percentage point above 3.5%, at most 90". */
  weight: string;
  /** Where to read the input at its source. */
  sources: Array<{ label: string; url: string }>;
  /** False for the inputs the published score leaves out. */
  counted: boolean;
};

export type ScoreComposition = {
  metric: CompositionMetric;
  /** "Funding pressure". */
  label: string;
  published: number;
  /** The counted inputs in the engine's order; their points sum to `published`. */
  parts: CompositionPart[];
  /** What the inputs left out would add, from the scoring basis; null when they would add nothing. */
  notCounted: CompositionPart | null;
  /** The counted input with the most points either way, null when every part is zero: "the biggest single input". */
  largest: CompositionSource | null;
  /** The arithmetic as one copyable sentence: "Funding pressure 90 = 90 from the short-term borrowing rate + 0 from …". */
  sentence: string;
  /** "Not counted: startup-market inputs, which would take it down 11 points.", the line `/signals` prints under the score; null when nothing is left out. */
  notCountedSentence: string | null;
};

type Evaluate = typeof evaluateRegime;

const upperFirst = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
const withoutArticle = (value: string) => value.replace(/^the /, "");

const PERCENT = (value: number) => `${value.toFixed(2)}%`;
const POINTS_FORMAT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const formatNumber = (value: number) => POINTS_FORMAT.format(value).replace("-", "−");
const pointsWord = (value: number) => `${formatNumber(value)} ${value === 1 ? "point" : "points"}`;

/* The curve, in words a reader without the desk shorthand can follow: where the
   10-year sits against the 2-year, in percentage points. */
const describeCurve = (slope: number | null) => {
  if (slope === null) return "We're missing the 10-year or 2-year rate, so this is scored as fully inverted";
  const gap = Math.abs(slope).toFixed(2);
  if (Number(gap) === 0) return "10-year rate level with the 2-year";
  return `10-year rate ${gap} points ${slope > 0 ? "above" : "below"} the 2-year`;
};

const macroReading = (macroSeries: readonly MacroSeriesReading[], id: MacroSeriesId) =>
  macroSeries.find((entry) => entry.id === id);

const macroSources = (macroSeries: readonly MacroSeriesReading[], ids: readonly MacroSeriesId[]) =>
  ids.flatMap((id) => {
    const reading = macroReading(macroSeries, id);
    return reading?.sourceUrl ? [{ label: reading.sourceLabel || reading.label, url: reading.sourceUrl }] : [];
  });

const describeMacro = (
  macroSeries: readonly MacroSeriesReading[],
  id: MacroSeriesId,
  name: string,
  format: (value: number) => string,
) => {
  const value = macroReading(macroSeries, id)?.value;
  return typeof value === "number" ? `${name} ${format(value)}` : `${name}: no figure`;
};

const adj = MACRO_ADJUSTMENT_CONSTANTS;

/** The curve's name as every reader surface prints it (`regimeSignalLabel.curveSlope`). */
const RECESSION_GAUGE_NAME = regimeSignalLabel.curveSlope;

/* Funding pressure stops at 100, and the terms can add up past it, so a term
   that lands on the ceiling gives only the points below it. */
const TIGHTNESS_CEILING = 100;
const ceilingNote = (stageTotal: number, weight: string) =>
  stageTotal >= TIGHTNESS_CEILING ? `${weight}. The score stops at ${TIGHTNESS_CEILING}, and anything over that doesn't count` : weight;

/** Lays the parts end to end on the 0–100 scale: a part that adds runs up from the total before it, one that subtracts runs back down. */
const placeParts = (parts: ReadonlyArray<Omit<CompositionPart, "from" | "to">>): CompositionPart[] => {
  let running = 0;
  return parts.map((part) => {
    const before = running;
    running += part.points;
    return { ...part, from: Math.min(before, running), to: Math.max(before, running) };
  });
};

const signedTerm = (points: number, index: number) => {
  if (index === 0) return formatNumber(points);
  return points < 0 ? `− ${formatNumber(Math.abs(points))}` : `+ ${formatNumber(points)}`;
};

const describeComposition = (label: string, published: number, parts: readonly CompositionPart[]) =>
  `${label} ${published} = ${parts.map((part, index) => `${signedTerm(part.points, index)} from ${part.clause}`).join(" ")}.`;

const largestSource = (parts: readonly CompositionPart[]): CompositionSource | null => {
  const largest = parts.reduce<CompositionPart | null>(
    (best, part) => (part.points !== 0 && (!best || Math.abs(part.points) > Math.abs(best.points)) ? part : best),
    null,
  );
  return largest?.source ?? null;
};

/*
 * The inputs a score leaves out, drawn apart from the sum: the basis's entry
 * for that score, its points the gap between the score with them counted and
 * the published one.
 */
const notCountedPart = (
  metric: CompositionMetric,
  basis: Pick<ScoringBasis, "notCounted"> | undefined,
  macroSeries: readonly MacroSeriesReading[],
): CompositionPart | null => {
  const entry = basis?.notCounted.find((candidate) => candidate.metric === metric);
  if (!entry) return null;
  const points = entry.score - entry.published;
  const isStartupMarket = entry.source === "startupMarket";
  return {
    source: isStartupMarket ? "startupMarket" : "credit",
    name: upperFirst(withoutArticle(entry.label)),
    clause: entry.label,
    points,
    from: Math.min(entry.published, entry.score),
    to: Math.max(entry.published, entry.score),
    reading: isStartupMarket
      ? `${describeMacro(macroSeries, "VC_FUNDING_VELOCITY", "Venture funding pace", (value) => `${formatNumber(value)}% on the quarter`)}; ${describeMacro(
          macroSeries,
          "TECH_LAYOFF_TREND",
          "tech-layoff index",
          formatNumber,
        )}`
      : describeMacro(macroSeries, "HY_CREDIT_SPREAD", "High-yield credit spread", PERCENT),
    weight: isStartupMarket
      ? `A funding pace of ${formatNumber(adj.vcVelocitySlowdownThreshold)}% or worse would subtract up to ${adj.vcVelocityRiskAppetiteCap}, and a layoff index of ${adj.layoffPressureThreshold} or more up to ${adj.layoffRiskAppetiteCap}. We leave them out because the data doesn't go back far enough to check against past months`
      : `At ${adj.hySpreadStressThreshold}% or more it would add up to ${adj.hySpreadTightnessCap}. We leave it out because the data doesn't go back far enough to check against past months`,
    sources: macroSources(macroSeries, isStartupMarket ? ["VC_FUNDING_VELOCITY", "TECH_LAYOFF_TREND"] : ["HY_CREDIT_SPREAD"]),
    counted: false,
  };
};

/** The inputs the published scores count, in the engine's order: funding pressure's four, then risk appetite's two. */
export type CountedCompositionSource = "rateLevel" | "inversion" | "rateSpeed" | "financialConditions" | "curve" | "marketStress";

/** Each counted input as a heading, the one name it has on a bar, in a key and in a sentence's subject. */
export const COMPOSITION_SOURCE_NAMES: Record<CountedCompositionSource, string> = {
  rateLevel: "Short-term borrowing rate",
  inversion: "Long-term rates below short-term",
  rateSpeed: upperFirst(withoutArticle(scoreSourceLabel("tightness", "rateSpeed"))),
  financialConditions: upperFirst(withoutArticle(scoreSourceLabel("tightness", "financialConditions"))),
  curve: RECESSION_GAUGE_NAME,
  marketStress: upperFirst(withoutArticle(scoreSourceLabel("riskAppetite", "marketStress"))),
};

/** Each counted input inside a sentence: "the short-term borrowing rate". */
export const COMPOSITION_SOURCE_CLAUSES: Record<CountedCompositionSource, string> = {
  rateLevel: "the short-term borrowing rate",
  inversion: "long-term rates below short-term",
  rateSpeed: scoreSourceLabel("tightness", "rateSpeed"),
  financialConditions: scoreSourceLabel("tightness", "financialConditions"),
  curve: "the gap between long and short rates",
  marketStress: scoreSourceLabel("riskAppetite", "marketStress"),
};

/**
 * The points each counted input gave one reading's two scores, from the engine scoring
 * it in stages: rates alone, then with the rate-speed history, then with the market
 * reads. Null when the stages do not rebuild the scores as published. This week's bars
 * (`buildScoreComposition`) and the month-end record's (`scoreCompositionHistory.ts`)
 * both read it, so a month and a week are split by one piece of arithmetic.
 */
export const splitScoreStages = ({
  published,
  thresholds,
  treasury,
  macroSeries,
  context,
  evaluate,
}: {
  published: Pick<RegimeAssessment["scores"], "tightness" | "riskAppetite">;
  thresholds: RegimeAssessment["thresholds"];
  treasury: TreasuryData;
  macroSeries: readonly MacroSeriesReading[];
  context: RegimeEvaluationContext;
  evaluate: Evaluate;
}) => {
  const ratesOnly = evaluate(treasury, thresholds).scores;
  const withRateSpeed = evaluate(treasury, thresholds, [], null, context).scores;
  const rebuilt = evaluate(treasury, thresholds, [...macroSeries], null, context).scores;
  if (rebuilt.tightness !== published.tightness || rebuilt.riskAppetite !== published.riskAppetite) return null;

  /* The rate ramp alone: the same scorer with a curve that is not inverted, so the inversion term reads 0. */
  const baseRateForScore = ratesOnly.baseRateUsed === "MISSING" ? thresholds.baseRateTightness : ratesOnly.baseRate;
  const rateLevel = computeTightnessScore(baseRateForScore, 0, thresholds.baseRateTightness);
  const points: Record<CountedCompositionSource, number> = {
    rateLevel,
    inversion: ratesOnly.tightness - rateLevel,
    rateSpeed: withRateSpeed.tightness - ratesOnly.tightness,
    financialConditions: published.tightness - withRateSpeed.tightness,
    curve: ratesOnly.riskAppetite,
    marketStress: published.riskAppetite - withRateSpeed.riskAppetite,
  };
  return { ratesOnly, withRateSpeed, points };
};

/**
 * Both scores of a reading, split into what each input gave them, or null when
 * the engine's stages cannot rebuild the published scores from the inputs in
 * hand. `evaluate` is the loader's own `evaluateRegime`, so every part comes
 * from the engine's arithmetic and not from a second copy of it.
 */
export const buildScoreComposition = ({
  assessment,
  treasury,
  macroSeries,
  treasurySource,
  scoringBasis,
  evaluate,
}: {
  assessment: Pick<RegimeAssessment, "scores" | "thresholds">;
  treasury: TreasuryData;
  macroSeries: readonly MacroSeriesReading[];
  /** Where the Treasury rates are read: the source board's own link and label. */
  treasurySource: { label: string; url: string | undefined };
  scoringBasis?: Pick<ScoringBasis, "notCounted">;
  evaluate: Evaluate;
}): { tightness: ScoreComposition; riskAppetite: ScoreComposition } | null => {
  const { thresholds, scores: published } = assessment;
  const stages = splitScoreStages({
    published,
    thresholds,
    treasury,
    macroSeries,
    context: { baseRateHistory: treasury.oneMonthHistory },
    evaluate,
  });
  if (!stages) return null;
  const { ratesOnly, withRateSpeed, points } = stages;
  /* Each part links the series its own reading is published in (2026-12-22). All of them
     linked the reading's one address, the 1-month bill, so the recession warning gauge's
     source opened a rate that is not in it. */
  const seriesSources = (ids: readonly RateSeriesKey[]) =>
    treasurySource.url ? ids.map((id) => ({ label: `${upperFirst(RATE_SERIES[id].label)}, ${treasurySource.label}`, url: RATE_SERIES[id].href })) : [];
  const shortRateSources = seriesSources([ratesOnly.baseRateUsed === "3M" ? "threeMonth" : "oneMonth"]);
  const curveSources = seriesSources(["tenYear", "twoYear"]);
  const saturationRate = thresholds.baseRateTightness + TIGHTNESS_BASE_RATE_POINTS / BASE_RATE_TIGHTNESS_MULTIPLIER;
  const rateLabel = BASE_RATE_SOURCE_LABELS[ratesOnly.baseRateUsed].replace(/^The /, "");

  const tightnessParts = placeParts([
    {
      source: "rateLevel",
      name: COMPOSITION_SOURCE_NAMES.rateLevel,
      clause: COMPOSITION_SOURCE_CLAUSES.rateLevel,
      points: points.rateLevel,
      reading:
        ratesOnly.baseRateUsed === "MISSING"
          ? `We're missing the short-term rate, so it's scored at ${thresholds.baseRateTightness}%`
          : `${upperFirst(rateLabel)} ${PERCENT(ratesOnly.baseRate)}`,
      weight: `${BASE_RATE_TIGHTNESS_MULTIPLIER} points for each percentage point above ${thresholds.baseRateTightness}%, up to ${TIGHTNESS_BASE_RATE_POINTS} at ${saturationRate.toFixed(1)}%`,
      sources: shortRateSources,
      counted: true,
    },
    {
      source: "inversion",
      name: COMPOSITION_SOURCE_NAMES.inversion,
      clause: COMPOSITION_SOURCE_CLAUSES.inversion,
      points: points.inversion,
      reading: describeCurve(ratesOnly.curveSlope),
      weight: ceilingNote(
        ratesOnly.tightness,
        `${CURVE_INVERSION_TIGHTNESS_MULTIPLIER} points for each percentage point the 10-year rate is below the 2-year, up to ${TIGHTNESS_INVERSION_POINTS}. Nothing while it's above`,
      ),
      sources: curveSources,
      counted: true,
    },
    {
      source: "rateSpeed",
      name: COMPOSITION_SOURCE_NAMES.rateSpeed,
      clause: COMPOSITION_SOURCE_CLAUSES.rateSpeed,
      points: points.rateSpeed,
      reading:
        typeof withRateSpeed.baseRateVelocityDelta === "number"
          ? `Short-term rate ${withRateSpeed.baseRateVelocityDelta >= 0 ? "up" : "down"} ${Math.abs(withRateSpeed.baseRateVelocityDelta).toFixed(2)} points over ${BASE_RATE_VELOCITY_LOOKBACK_DAYS} days`
          : `Not enough rate history to look back ${BASE_RATE_VELOCITY_LOOKBACK_DAYS} days`,
      weight: ceilingNote(
        withRateSpeed.tightness,
        `${BASE_RATE_VELOCITY_MULTIPLIER} points for each percentage point the rate rose over ${BASE_RATE_VELOCITY_LOOKBACK_DAYS} days, after the first ${BASE_RATE_VELOCITY_THRESHOLD}, up to ${BASE_RATE_VELOCITY_POINTS}`,
      ),
      sources: shortRateSources,
      counted: true,
    },
    {
      source: "financialConditions",
      name: COMPOSITION_SOURCE_NAMES.financialConditions,
      clause: COMPOSITION_SOURCE_CLAUSES.financialConditions,
      points: points.financialConditions,
      reading: describeMacro(macroSeries, "CHICAGO_FCI", "Chicago Fed index", formatNumber),
      weight: ceilingNote(published.tightness, `At ${adj.chicagoFciTighteningThreshold} or above, it adds up to ${adj.chicagoFciTightnessCap}`),
      sources: macroSources(macroSeries, ["CHICAGO_FCI"]),
      counted: true,
    },
  ]);

  const riskAppetiteParts = placeParts([
    {
      source: "curve",
      /* The site's name for the 10-year rate less the 2-year (2026-11-18; "Yield curve" until
         then, the desk's name): its reading under the bar names the two rates once. */
      name: COMPOSITION_SOURCE_NAMES.curve,
      clause: COMPOSITION_SOURCE_CLAUSES.curve,
      points: points.curve,
      reading: describeCurve(ratesOnly.curveSlope),
      weight: `The score is 0 when the 10-year rate is ${pointsWord(Math.abs(RISK_APPETITE_MIN_SLOPE))} below the 2-year and 100 when it's ${pointsWord(RISK_APPETITE_MAX_SLOPE)} above, with a straight line between`,
      sources: curveSources,
      counted: true,
    },
    {
      source: "marketStress",
      name: COMPOSITION_SOURCE_NAMES.marketStress,
      clause: COMPOSITION_SOURCE_CLAUSES.marketStress,
      points: points.marketStress,
      reading: describeMacro(macroSeries, "VIX_INDEX", "The VIX", formatNumber),
      weight: `At ${adj.vixShockThreshold} or above it takes off up to ${adj.vixRiskAppetiteCap}. If the last ${adj.vixVetoMeanWindow} average ${adj.vixMarketStressVetoMean} or more, the score can't go above ${RISK_APPETITE_REGIME_THRESHOLD}`,
      sources: macroSources(macroSeries, ["VIX_INDEX"]),
      counted: true,
    },
  ]);

  const compose = (metric: CompositionMetric, parts: CompositionPart[]): ScoreComposition => {
    const label = ruleMetricLabel[metric];
    return {
      metric,
      label,
      published: published[metric],
      parts,
      notCounted: notCountedPart(metric, scoringBasis, macroSeries),
      largest: largestSource(parts),
      sentence: describeComposition(label, published[metric], parts),
      notCountedSentence: describeNotCountedScore(metric, scoringBasis),
    };
  };

  return { tightness: compose("tightness", tightnessParts), riskAppetite: compose("riskAppetite", riskAppetiteParts) };
};
