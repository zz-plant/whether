import { RISK_APPETITE_MAX_SLOPE, RISK_APPETITE_MIN_SLOPE, type RegimeAssessment } from "../../regimeEngine";
import { getRegimePublicLabel } from "../../regimePresentation";
import { buildCallChangeLines } from "../data/reportEvidence";
import { regimeSignalLabel } from "../wording/signalTranslations";
import type { RegimeSignalKey } from "../wording/reportFormatting";
import { isOtherScoreAcross, regimeSignalLabelByKey } from "../wording/reportFormatting";
import type { ReportDynamics } from "../data/reportDataTypes";
import { describeSignalDirection, SIGNED_TWO, SIGNED_WHOLE } from "./signalClusterReading";
import { comparisonBasis } from "../changes/comparisonBasis";
import { DECISION_CONTRACT_LABELS } from "../wording/reportCopy";
import { describeScoreMovement } from "../changes/scoreMovement";
import { describeNotCountedScore, joinSentences, type ScoringBasis } from "../scores/scoringBasis";
import type { ScoreUnits } from "../../../app/components/ui/scoreCell";
import type { BaseRateMark, TrustStripProps } from "../../../app/components/trustStrip";
import { couldCallChangeNextWeek, resolveDataStatusLabel } from "../data/trustStatus";
import { anyPauseConditionMet, buildCanonicalBoundedDecisionRules, type DecisionArea } from "../decisions/boundedDecisionRules";
import { describeAddedConsequence } from "../home/heroConfidence";
import { resolveNearestLineMargin, type ConfidenceInputs } from "../scores/confidence";
import { calibrationForDistance, type CalibrationEntry } from "../scores/confidenceCalibration";
/* The month href alone, not the time-machine selection module: the picker, a client
   component, reaches this file through homeSectionModel, and that module loads the cache. */
import { buildMonthBriefHref, formatMonthLabel } from "../../timeMachine/monthFormatting";

/**
 * What the evidence page, the answer pages and the scenario pages draw, in the
 * reader's order: the four signals against their lines with the earlier reading
 * beside them, the two composite scores against the three lines that govern the
 * call, and the four trust facts. One derivation, so a ScoreCell on /signals, a
 * ladder on a scenario page and a paste from an answer page agree on the
 * previous value, the line and the distance.
 *
 * The earlier reading is last week's published brief, or the previous month-end
 * where there is none (`lib/report/changes/comparisonReading.ts`), and each row's move
 * names it by date (from `comparisonBasis`) instead of calling it last week.
 * A comparison is a fact only when one happened. `buildReportDynamics`
 * records a signal's move in `changedSignals` (or `anomalySignals` when it
 * moved past the sanity bound), and says `directionLabel: "unavailable"` when
 * there was no previous reading at all — so a signal absent from both lists
 * under a real comparison moved less than the 0.01 floor, and reads as
 * unmoved, unless the earlier reading did not record it (`notCompared`); under
 * no comparison it has no previous value. `previous` is null
 * only where nothing is known, which is what the primitives require
 * (`tests/lib/report/changes/noComparisonHonesty.test.ts`). The exports, the homepage and /trust
 * read last week through `findSignalDelta` too, so a signal that did not move
 * prints the same way on every surface.
 */


type DynamicsSource = Pick<ReportDynamics, "changedSignals" | "anomalySignals" | "directionLabel" | "comparedWith" | "movement" | "notCompared">;

/**
 * Just what a signal's recorded move needs. The homepage model is handed a looser
 * `reportDynamics` than the loader's (no labels), and its callers still have to read
 * the same moves — including the ones past the weekly sanity limit, which are only in
 * `anomalySignals` and are otherwise read as a week that did not move.
 */
type SignalDeltaSource = {
  directionLabel: ReportDynamics["directionLabel"];
  changedSignals: ReadonlyArray<{ key: RegimeSignalKey; delta: number }>;
  anomalySignals?: ReadonlyArray<{ key: RegimeSignalKey; delta: number }>;
  /** Signals the earlier reading did not record: no move, not a zero one. */
  notCompared?: ReadonlyArray<RegimeSignalKey>;
};

/** `SignalDeltaSource` plus the reading the moves are against and what they are made of, where the source has them. */
export type SignalDynamicsSource = SignalDeltaSource & Partial<Pick<ReportDynamics, "comparedWith" | "movement" | "regimeChanged">>;


export type SignalReferenceRow = {
  key: RegimeSignalKey;
  label: string;
  /** Null when the series did not resolve this week. */
  value: number | null;
  previous: number | null;
  /** The signed move, when one was recorded. */
  delta: number | null;
  line: { value: number; label: string };
  units: ScoreUnits;
  /** Which way is the comfortable one, for colouring the move. */
  betterWhen: "higher" | "lower";
  /** One sentence for the move, in the reader's terms. */
  direction: { label: string; tone: "easing" | "tightening" | "unchanged" };
  /** What a score's move is made of, in a sentence; null for an input, and for a score the loader could not split. */
  movement: string | null;
  /** The watch page for this signal, where one exists. */
  watchHref: string | null;
  /**
   * The scale its rail is drawn on (2026-11-18), stated at the rail's ends: 0–100 for a
   * score; for the rate, 0–6%, which holds every month-end of the one-month bill since
   * 2012 (0.01–5.60%); for the curve, the −1.00 to 1.50 spread risk appetite is scored
   * across, so its rail lines up with risk appetite's. A reading past an end sits at it.
   */
  scale: { min: number; max: number };
};

/** The line at which the call itself changes; the ladder's own label for that kind. */
const CALL_CHANGE_LINE_LABEL = DECISION_CONTRACT_LABELS.watch.changeLine;
const INVERSION_LINE_LABEL = "Inverted below";
const BASE_RATE_LINE_LABEL = "Counts against you above";

const WATCH_HREF_BY_KEY: Record<RegimeSignalKey, string | null> = {
  tightness: "/signals/capital-tightness-watch",
  riskAppetite: "/signals/risk-appetite-watch",
  baseRate: null,
  curveSlope: "/signals/yield-curve-flip-watch",
};

const BETTER_WHEN: Record<RegimeSignalKey, "higher" | "lower"> = {
  tightness: "lower",
  riskAppetite: "higher",
  baseRate: "lower",
  curveSlope: "higher",
};

const RAIL_SCALE: Record<RegimeSignalKey, { min: number; max: number }> = {
  tightness: { min: 0, max: 100 },
  riskAppetite: { min: 0, max: 100 },
  baseRate: { min: 0, max: 6 },
  curveSlope: { min: RISK_APPETITE_MIN_SLOPE, max: RISK_APPETITE_MAX_SLOPE },
};

const SCORE_UNITS: ScoreUnits = {};
/* Two places, as the rate is quoted and as the row's header prints it. */
const PERCENT_UNITS: ScoreUnits = { suffix: "%", scale: "", distance: "", decimals: 2 };
const SPREAD_UNITS: ScoreUnits = { suffix: "pp", scale: "", distance: "", decimals: 2 };

/**
 * The recorded move for a signal, from either list it can land in: null when
 * no comparison was made, or when the earlier reading did not record this
 * signal (last week's brief, before it stored the two rates); 0 when one was
 * and the signal moved under the floor.
 */
export const findSignalDelta = (dynamics: SignalDeltaSource, key: RegimeSignalKey): number | null => {
  if (dynamics.directionLabel === "unavailable") return null;
  if (dynamics.notCompared?.includes(key)) return null;
  return (
    dynamics.changedSignals.find((signal) => signal.key === key)?.delta
    ?? dynamics.anomalySignals?.find((signal) => signal.key === key)?.delta
    ?? 0
  );
};

/**
 * Which way conditions moved against the comparison reading, from the two
 * scores conditions are made of, each judged on its own better side: higher
 * funding pressure is worse, higher risk appetite is better. Null when nothing
 * was compared.
 *
 * Not `directionLabel`, which also counts the short-term rate and the
 * recession warning gauge as moves of their own. On Oct 5 both scores had
 * worsened since Aug 31 (funding pressure 63 to 90, risk appetite 56 to 48) and
 * the gauge had steepened 0.06pp, so `directionLabel` was "mixed" and the
 * answer pages printed "Conditions are Freezing and mixed".
 */
export const describeScoresMovement = (
  dynamics: SignalDeltaSource,
): "improving" | "worsening" | "mixed" | "holding" | null => {
  if (dynamics.directionLabel === "unavailable") return null;
  const sides = (["tightness", "riskAppetite"] as const).map((key) => {
    const delta = findSignalDelta(dynamics, key) ?? 0;
    if (delta === 0) return "flat";
    return (BETTER_WHEN[key] === "higher") === delta > 0 ? "better" : "worse";
  });
  if (sides.includes("better") && sides.includes("worse")) return "mixed";
  if (sides.includes("better")) return "improving";
  if (sides.includes("worse")) return "worsening";
  return "holding";
};

const previousFrom = (value: number | null, delta: number | null) =>
  value === null || delta === null ? null : value - delta;

const rowFor = (
  key: RegimeSignalKey,
  value: number | null,
  line: SignalReferenceRow["line"],
  units: ScoreUnits,
  dynamics: DynamicsSource,
  scoringBasis?: Pick<ScoringBasis, "notCounted">,
): SignalReferenceRow => {
  const delta = value === null ? null : findSignalDelta(dynamics, key);
  const isScore = key === "tightness" || key === "riskAppetite";
  const basis = comparisonBasis(dynamics.comparedWith);
  const direction = describeSignalDirection(
    delta,
    BETTER_WHEN[key],
    isScore ? " points" : key === "baseRate" ? "%" : "pp",
    isScore ? SIGNED_WHOLE : SIGNED_TWO,
    basis,
  );
  return {
    key,
    label: regimeSignalLabelByKey[key],
    value,
    previous: previousFrom(value, delta),
    delta,
    line,
    units,
    betterWhen: BETTER_WHEN[key],
    direction,
    movement: isScore ? joinSentences(describeScoreMovement(key, dynamics.movement?.[key], basis), describeNotCountedScore(key, scoringBasis)) : null,
    watchHref: WATCH_HREF_BY_KEY[key],
    scale: RAIL_SCALE[key],
  };
};

/* The areas on hold at these scores, by the published lines. */
const heldAreasAt = ({ regime, scores, thresholds }: TrustAssessment): DecisionArea[] =>
  regime && scores && thresholds
    ? buildCanonicalBoundedDecisionRules({ regime, scores, thresholds })
        .filter((rule) => anyPauseConditionMet(rule, scores))
        .map((rule) => rule.area)
    : [];

/** Every signal, each against the line that governs it. */
export const buildSignalReferenceRows = (
  assessment: Pick<RegimeAssessment, "scores" | "thresholds">,
  dynamics: DynamicsSource,
  /** What each score leaves out (`ReportData.scoringBasis`), said under its row after the move. */
  scoringBasis?: Pick<ScoringBasis, "notCounted">,
): SignalReferenceRow[] => {
  const { scores, thresholds } = assessment;
  return [
    rowFor("tightness", scores.tightness, { value: thresholds.tightnessRegime, label: CALL_CHANGE_LINE_LABEL }, SCORE_UNITS, dynamics, scoringBasis),
    rowFor("riskAppetite", scores.riskAppetite, { value: thresholds.riskAppetiteRegime, label: CALL_CHANGE_LINE_LABEL }, SCORE_UNITS, dynamics, scoringBasis),
    rowFor("baseRate", scores.baseRate, { value: thresholds.baseRateTightness, label: BASE_RATE_LINE_LABEL }, PERCENT_UNITS, dynamics),
    rowFor("curveSlope", scores.curveSlope, { value: 0, label: INVERSION_LINE_LABEL }, SPREAD_UNITS, dynamics),
  ];
};

type TrustAssessment = Parameters<typeof couldCallChangeNextWeek>[0] & {
  regime?: RegimeAssessment["regime"];
  regimeTransition?: Pick<NonNullable<RegimeAssessment["regimeTransition"]>, "pending"> &
    Partial<Pick<NonNullable<RegimeAssessment["regimeTransition"]>, "nextState" | "candidateState">>;
  scores?: ConfidenceInputs["scores"];
  thresholds?: { tightnessRegime: number; riskAppetiteRegime: number };
};

const describeChangeReason = ({ regimeTransition, scores, thresholds }: TrustAssessment): string | undefined => {
  if (!regimeTransition?.pending) return undefined;
  const { candidateState, nextState } = regimeTransition;
  if (!candidateState) return undefined;
  const crossed = nextState && scores && thresholds
    ? buildCallChangeLines({ regime: nextState, scores, thresholds })
        .filter((line) => line.tripped)
        .map((line) => `${regimeSignalLabel[line.metric].toLowerCase()} is ${line.target} or ${line.direction === "riseAbove" ? "above" : "below"}`)
    : [];
  return crossed.length > 0 ? `${getRegimePublicLabel(candidateState)} if ${crossed.join(" and ")}` : getRegimePublicLabel(candidateState);
};

/**
 * One month-end behind the base rate, as its square beside the count says it:
 * the month, its conditions and whether they held a month later, and the month
 * in the time machine. Read off the same band entries the count adds up, so the
 * squares and "held 7 of 10" are the same ten months.
 */
export const describeBaseRateMonth = (entry: CalibrationEntry): BaseRateMark => {
  const [year = Number.NaN, month = Number.NaN] = entry.asOf.split("-").map(Number);
  const held = entry.next === entry.regime;
  const conditions = getRegimePublicLabel(entry.regime);
  return {
    asOf: entry.asOf,
    held,
    label: `${formatMonthLabel(year, month)}: ${conditions}, ${held ? "no change the next month" : `changed to ${getRegimePublicLabel(entry.next)} the next month`}`,
    href: buildMonthBriefHref(entry.asOf),
  };
};

/**
 * The four trust facts, the one way every reading route states them.
 *
 * Each route used to fill the strip from what it happened to hold, so one
 * reading could say High on /signals and Medium on /trust, "could change: Yes"
 * on one and No on the next, and "Live" on an answer page serving the bundled
 * snapshot. Now:
 *
 * - sources: `resolveDataStatusLabel`, the phrase table /trust and the homepage
 *   banner already share (historical, cached snapshot, partly cached, live);
 * - confidence: the published label (`resolvePublishedConfidence`, which
 *   drops a step on a stale fallback), passed in by the caller that holds it;
 * - could change: `couldCallChangeNextWeek`, the rule /brief.md and every
 *   export read through the homepage model's `transitionWatch`, with the
 *   reason beside it (`changeReason`).
 */
export const buildTrustStripProps = ({
  recordDateLabel,
  isFallback,
  isHistorical = false,
  degradedSourceCount = 0,
  confidenceLabel,
  assessment,
  scoringBasis,
  basisNote,
}: {
  recordDateLabel: string;
  isFallback: boolean;
  isHistorical?: boolean;
  /** Sources answering from a fallback (`buildDegradedSourceRows(...).length`). */
  degradedSourceCount?: number;
  confidenceLabel: TrustStripProps["confidenceLabel"];
  /** Which inputs set the scores, and what the ones left out would do (`ReportData.scoringBasis`). */
  scoringBasis?: Pick<ScoringBasis, "key" | "value" | "warning" | "warningShort" | "consequence">;
  /** Why the published week's conditions differ, where the basis is why (`describePublishedWeekBasis`): the homepage's alone. */
  basisNote?: string | null;
  assessment: TrustAssessment;
}): Omit<TrustStripProps, "href" | "className"> => {
  const margin =
    assessment.scores && assessment.thresholds
      ? resolveNearestLineMargin({ scores: assessment.scores, thresholds: assessment.thresholds })
      : undefined;
  const calibration = margin ? calibrationForDistance(margin.points) : null;
  /* A saved copy is not this week's reading, so the cell keeps its distance and
     drops what reads it forward: "Could change next week" and the months held
     at this distance, both said of a Jun 17 reading on Oct 21 (2026-11-02). */
  const savedCopy = isFallback && !isHistorical;

  return {
    recordDateLabel,
    sourcesLive: !isHistorical && !isFallback && degradedSourceCount === 0,
    sourcesLabel: resolveDataStatusLabel({
      isHistoricalSelection: isHistorical,
      isFallbackSnapshot: isFallback,
      degradedSourceCount,
    }),
    confidenceLabel,
    ...(margin && assessment.scores && assessment.thresholds
      ? {
          margin: {
            ...margin,
            belowLine:
              margin.signal === "tightness"
                ? assessment.scores.tightness < assessment.thresholds.tightnessRegime
                : assessment.scores.riskAppetite < assessment.thresholds.riskAppetiteRegime,
            ...(isOtherScoreAcross(assessment.regime, margin.signal, assessment.scores, assessment.thresholds) ? { otherAcross: true } : {}),
          },
        }
      : {}),
    ...(calibration && calibration.months >= 5 && !savedCopy
      ? { baseRate: { held: calibration.held, months: calibration.months, marks: calibration.entries.map(describeBaseRateMonth) } }
      : {}),
    couldChangeNextWeek: couldCallChangeNextWeek(assessment),
    changeReason: couldCallChangeNextWeek(assessment) ? describeChangeReason(assessment) : undefined,
    ...(savedCopy ? { savedCopy } : {}),
    basis: {
      key: scoringBasis?.key ?? "record",
      value: scoringBasis?.value ?? "The record's inputs",
      warning: scoringBasis?.warning ?? null,
      warningShort: scoringBasis?.warningShort ?? null,
      /* Areas already on hold are left out (2026-12-22): /operate, /signals and the answer pages
         said counting the inputs "would pause Hiring, Roadmap, Fundraising and New bets" on a week
         three of them were paused, while the brief named Roadmap alone. */
      consequence: describeAddedConsequence(scoringBasis?.consequence, heldAreasAt(assessment)),
      note: basisNote ?? null,
    },
  };
};
