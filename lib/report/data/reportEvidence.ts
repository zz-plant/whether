import { DEFAULT_THRESHOLDS, evaluateRegime, type RegimeAssessment } from "../../regimeEngine";
import { buildSignalInfluence, describePolicyHold } from "../wording/regimeDescription";
import { getPlaybookGuidance } from "../../playbook";
import { buildCanonicalBoundedDecisionRules, isRuleConditionMet, SPENDING_PAYBACK_BAR_MONTHS } from "../decisions/boundedDecisionRules";
import { signalOrder } from "../wording/briefFormatting";
import { resolveLineDistanceLabel } from "../scores/confidence";
import { formatBoundaryDistance, formatConfidencePlainLabel, formatReadingsNow } from "../wording/reportFormatting";
import { DECISION_CONTRACT_LABELS } from "../wording/reportCopy";
import { REGIME_SEVERITY_RANK } from "../../regimePresentation";
import { formatScoreValue, formatThresholdNumber } from "../../formatters";
import { regimeSignalLabel } from "../wording/signalTranslations";
import { normalizeSignalContributions } from "../wording/signalFormatting";
import { buildActionStripItems, type ActionStripItem } from "../decisions/operatingCalls";
import type {
  ComparedWith,
  ReportDynamics,
  ReportEvidenceItem,
} from "./reportDataTypes";
import { observedBaseRate, type ComparisonReading } from "../changes/comparisonReading";
import { comparisonBasis } from "../changes/comparisonBasis";
import type { RegimeKey } from "../../regimeEngine";
import { CLEAR_OF_LINE_POINTS, clearOfLine } from "../../regimeEngineCore";

export type WeeklyTone = "tightening" | "easing" | "holding";

// The headline is the week's direction applied to the regime's posture. It used
// to ignore the regime, so a Sunny week that softened a little read "freeze new
// commitments" above a card that said scale proven bets — the two surfaces
// disagreed about the same call. Direction picks the row; regime picks the verb.
//
// Two sentences, not a fragment and a dash. "Conditions tightening — freeze…"
// is the page's h1 and the first line of every Slack post, and a noun phrase
// hinged on an em dash is the shape a reader has learned to recognise as
// machine copy. The first sentence says what happened, the second what to do.
const ACTION_NOW_BY_REGIME: Record<RegimeKey, Record<WeeklyTone, string>> = {
  EXPANSION: {
    tightening: "Conditions are tightening. Keep what is working, and don't start anything new this week.",
    easing: "Conditions are easing. Grow what is working, one milestone at a time.",
    holding: "Conditions are steady. Keep growing what is working at the current pace.",
  },
  VOLATILE: {
    tightening: "Conditions are tightening. Keep only the bets you can stop, and run fewer experiments at once.",
    easing: "Conditions are easing. Restart paused work one item at a time.",
    holding: "Conditions are steady. Only start things one person can stop.",
  },
  DEFENSIVE: {
    tightening: "Conditions are tightening. Freeze new commitments and keep spend flexible.",
    easing: "Conditions are easing. Restart paused work, with a milestone for each piece.",
    holding: "Conditions are steady. Continue at the current pace, with a number on each outcome.",
  },
  SCARCITY: {
    tightening: "Conditions are tightening. Freeze new commitments and protect runway.",
    easing: "Conditions are easing. Restart paused work, with a milestone for each piece.",
    holding: `Conditions are steady. Keep spend flat and require paybacks inside ${SPENDING_PAYBACK_BAR_MONTHS} months.`,
  },
};

/* What the week's direction reads as beside the regime word on the brief's card,
   where the call itself prints the action alone. Not "Holding this week" (2026-12-08):
   beside areas marked "On hold", "holding" read as a hold. "Conditions unchanged", not
   "No change" (2026-12-30): a week can pause four areas under the same conditions. */
export const WEEKLY_DIRECTION_LABEL: Record<WeeklyTone, string> = {
  tightening: "Tightening this week",
  easing: "Easing this week",
  holding: "Conditions unchanged this week",
};

/* A brief's reading is compared with the one a week or so before it; past this many days
   the earlier reading is a month-end, and the move is not this week's. */
const WEEK_COMPARISON_MAX_DAYS = 10;

/**
 * The direction label, dated by the reading it is measured from when that is not last
 * week's: "Tightening since Nov 30" (2026-12-22). With a week missing from the record the
 * comparison falls back to the month-end, and "Tightening this week" sat over a week in
 * which risk appetite had risen six points.
 */
export const dateDirectionLabel = (
  label: string | undefined,
  recordDate: string,
  comparedWith: ComparedWith | null | undefined,
): string | undefined => {
  if (!label || !comparedWith) return label;
  const days = (Date.parse(recordDate.slice(0, 10)) - Date.parse(comparedWith.recordDate.slice(0, 10))) / 86_400_000;
  return days > WEEK_COMPARISON_MAX_DAYS ? label.replace(/this week$/, comparisonBasis(comparedWith).since) : label;
};

/* "Steady" since 2026-12-23. The briefs published before then say "holding", so both are read. */
const WEEKLY_TONE_WORD: Record<WeeklyTone, string> = { tightening: "tightening", easing: "easing", holding: "steady" };
const DIRECTION_SENTENCE = /^Conditions are (tightening|easing|holding|steady)\.\s+/;
const weeklyToneOf = (word: string | undefined): WeeklyTone | null => {
  if (word === "steady") return "holding";
  return word === "tightening" || word === "easing" || word === "holding" ? word : null;
};

/**
 * The call as the card prints it: the action, with the week's direction as a
 * label for the stamp line. The composed call opens "Conditions are
 * tightening." under a stamp that already says Freezing and a line that says
 * money is expensive, so on the card the conditions were stated three times
 * before the action. Pastes and the sticky strip keep the composed call: they
 * carry no stamp. A call this table did not compose comes back whole.
 */
export const splitWeeklyCall = (call: string): { action: string; directionLabel?: string } => {
  const match = DIRECTION_SENTENCE.exec(call);
  const tone = weeklyToneOf(match?.[1]);
  if (!match || !tone) return { action: call };
  return { action: call.slice(match[0].length), directionLabel: WEEKLY_DIRECTION_LABEL[tone] };
};

/* The frozen briefs before 2026-09-29 stored the direction as a fragment hinged on
   a dash ("Conditions tightening — freeze…"); the tone is read from either shape. */
const LEGACY_DIRECTION = /^Conditions (tightening|easing|holding)\s+—\s+/;

/**
 * The week's headline action, from one source (2026-10-09).
 *
 * The contract carries two week-level sentences, and surfaces disagreed about
 * which led: the homepage h1 printed the action ("Freeze new commitments and
 * protect runway."), the frozen brief led with the call ("Approve only renewals,
 * work already promised to customers, and hires that bring in revenue.") and then
 * printed the action as its do-now line, so one week had two headlines. The call is
 * the headline now, everywhere, because it is the more concrete of the two: a
 * filter a reader can hold a request against, where "protect runway" names a goal.
 * It is also the same for every reader (a stage changes the action, never the
 * call) and already carries a held week's wording.
 *
 * The action's first sentence, the week's direction, rides along: the homepage
 * prints it as a label on the stamp line, and a paste, which has no stamp, opens
 * with it. The action's own instruction is no longer printed as a second headline;
 * the per-area do-now lines stay where they are, as area lines.
 */
export const weeklyHeadline = (call: { actionNow: string; currentCall: string; policyOverrideActive?: boolean }) => {
  /* A held week is the exception: its call explains the hold ("The two scores
     point in different directions, so the guidance is not changing this week.")
     and its action is the instruction ("Keep your current plan…"), so the action
     is the headline and the explanation follows it in a paste. */
  if (call.policyOverrideActive) {
    const action = call.actionNow.trim();
    return { action, composed: `${action} ${call.currentCall.trim()}`.trim() };
  }
  const tone = weeklyToneOf(DIRECTION_SENTENCE.exec(call.actionNow)?.[1] ?? LEGACY_DIRECTION.exec(call.actionNow)?.[1]);
  const action = call.currentCall.trim();
  if (!tone) return { action, composed: action };
  return {
    action,
    directionLabel: WEEKLY_DIRECTION_LABEL[tone],
    composed: `Conditions are ${WEEKLY_TONE_WORD[tone]}. ${action}`,
  };
};

/* Whether any area's pause line is met by this reading, from the rule data
   itself: the guidance bundle builds its strip items without scores, so their
   `nearestPause` is unset there. */
export const anyPauseLineMet = (
  items: readonly Pick<ActionStripItem, "pauseConditions">[],
  scores: { tightness: number; riskAppetite: number },
) => items.some((item) => (item.pauseConditions ?? []).some((condition) => isRuleConditionMet(condition, scores[condition.metric])));

type WeeklyToneInputs = Pick<ReportDynamics, "directionLabel" | "regimeChanged" | "previousRegime"> & {
  /**
   * True while any area's pause line is met (`anyPauseLineMet`). An improving
   * week under the same conditions then holds rather than eases: against last week's brief a four-point
   * rise in risk appetite made the Oct 5 Freezing headline "Conditions are
   * easing. Resume paused work with clear milestones." with funding pressure
   * fourteen points past the pause line for four areas.
   */
  pauseApplies?: boolean;
};

/**
 * Which way the week reads, as the headline says it. Every sentence that names
 * the week's direction beside the guidance goes through this one rule, so none
 * can say "loosened" over a headline that holds. Null when nothing was
 * compared: a reading with no earlier one has no direction to state, and
 * "Conditions are holding." on that week claimed a comparison nobody made,
 * beside "No previous reading to compare this week against."
 *
 * A change of conditions reads the way the conditions moved
 * (`REGIME_SEVERITY_RANK`): to harsher ones it tightens, to milder ones it eases,
 * whether or not an area is still paused. It held in that case until 2026-12-30, so
 * the first Cloudy week after Freezing, which starts with four areas paused, would
 * have opened "Conditions are steady." and "No change this week" beside "conditions
 * changed from Freezing to Cloudy". Every change of conditions read
 * "tightening" until 2026-10-07, so a week the machine confirmed Sunny over a
 * Stormy brief on the same scores headlined "Conditions are tightening. Keep what
 * is working, and don't start anything new this week.", and a month-end Freezing
 * to Cloudy did the same. Without the earlier conditions the old rule stands.
 */
export const resolveWeeklyTone = ({
  directionLabel,
  regimeChanged,
  previousRegime,
  regime,
  pauseApplies = false,
}: WeeklyToneInputs & { regime?: RegimeKey }): WeeklyTone | null => {
  if (directionLabel === "unavailable") return null;
  const severityMove = regimeChanged && previousRegime && regime
    ? REGIME_SEVERITY_RANK[regime] - REGIME_SEVERITY_RANK[previousRegime]
    : 0;
  if (severityMove > 0) return "tightening";
  if (severityMove < 0) return "easing";
  if (directionLabel === "improving") return pauseApplies ? "holding" : "easing";
  return regimeChanged || directionLabel === "deteriorating" ? "tightening" : "holding";
};

export const buildActionNowShort = ({
  regime = "DEFENSIVE",
  ...inputs
}: WeeklyToneInputs & { regime?: RegimeKey }): string => {
  const tone = resolveWeeklyTone({ ...inputs, regime });
  /* Milder conditions with an area still paused: the direction is said, and the
     instruction stays the holding one, since the easing row says to restart. */
  if (tone === "easing" && inputs.pauseApplies) {
    return `Conditions are easing. ${splitWeeklyCall(ACTION_NOW_BY_REGIME[regime].holding).action}`;
  }
  /* With no comparison the action stands alone: the holding row without the
     direction its first sentence states. */
  return tone ? ACTION_NOW_BY_REGIME[regime][tone] : splitWeeklyCall(ACTION_NOW_BY_REGIME[regime].holding).action;
};

/**
 * The week's action: the first sentence of the guidance on every surface
 * (docs/claims-ledger.md). The report loader and the operating snapshot both
 * build it here, so the page, every paste and the Monday send say one thing.
 *
 * A held week's is the hold's, in the words of the reason it is held
 * (`describePolicyHold`): the loader's copy ignored the hold, and the agent state
 * said "Conditions are easing. Grow what is working" beside a page and a paste
 * that said the guidance was not changing. An improving week holds while any
 * area's pause line is met, read from the rule data itself, since the guidance
 * bundle builds its strip items without scores.
 */
export const buildWeekActionNow = (
  {
    assessment,
    reportDynamics,
    actionStripItems,
  }: {
    assessment: Pick<RegimeAssessment, "regime" | "scores" | "policyAssessment">;
    reportDynamics: Pick<ReportDynamics, "directionLabel" | "regimeChanged" | "previousRegime">;
    actionStripItems: readonly Pick<ActionStripItem, "pauseConditions">[];
  },
  build: typeof buildActionNowShort = buildActionNowShort,
): string => {
  const { refusal } = assessment.policyAssessment;
  if (refusal.refused) return describePolicyHold(refusal).actionNow;
  return build({
    directionLabel: reportDynamics.directionLabel,
    regimeChanged: reportDynamics.regimeChanged,
    ...(reportDynamics.previousRegime ? { previousRegime: reportDynamics.previousRegime } : {}),
    regime: assessment.regime,
    pauseApplies: anyPauseLineMet(actionStripItems, assessment.scores),
  });
};

export const buildGuidanceBundleFromAssessment = (assessment: ReturnType<typeof evaluateRegime>) => {
  const { playbook, startItems, stopItems } = getPlaybookGuidance(assessment.regime);
  const actionStripItems = buildActionStripItems(
    buildCanonicalBoundedDecisionRules({
      regime: assessment.regime,
      thresholds: assessment.thresholds,
      scores: assessment.scores,
    }),
  );

  return {
    playbook,
    startItems,
    stopItems,
    actionStripItems,
  };
};

type CallChangeInputs = {
  regime: RegimeKey;
  thresholds: Pick<ReturnType<typeof evaluateRegime>["thresholds"], "tightnessRegime" | "riskAppetiteRegime">;
  scores: { tightness: number; riskAppetite: number };
};

/**
 * One of the two moves that would change the conditions, as `buildFlipThreshold`
 * states it: which score, which way, the line, how far past it, today's reading and
 * the distance. The surfaces with room for one clause, and the homepage's
 * interest-rate translation, reshape these rather than re-deriving a line of their own.
 */
type CallChangeLine = {
  metric: "tightness" | "riskAppetite";
  /** Which side of the line the conditions are different on: `riseAbove` is `now > threshold`, `fallToOrBelow` is `now <= threshold`. */
  direction: "riseAbove" | "fallToOrBelow";
  /** The line itself, 70 or 50. */
  threshold: number;
  /** The score that is far enough past the line for conditions to change (`clearOfLine`): 64 or 76, 44 or 56. */
  target: number;
  /** Whole points to `target`; 0 when the score is already there, null without a reading. */
  distance: number | null;
  /** Past the line, so a change is waiting; it may still be too close to the line to happen. */
  tripped: boolean;
  /** At `target` or beyond it. */
  clear: boolean;
  /** Within `CLEAR_OF_LINE_POINTS` of its line, which holds a change by either score. */
  near: boolean;
  /**
   * The clause as the sentence prints it, capitalized: "Risk appetite rises 15 pts
   * from 41 to 56". A score that is already there says what it has to do instead:
   * "Funding pressure is still 76 or above at the next reading".
   */
  clause: string;
  /** The reading behind that second form, which the sentence prints after its clauses. */
  reading?: { label: string; value: string };
};

/**
 * The two moves that would change the conditions, a crossed one first, then
 * funding pressure before risk appetite: the clauses of `buildFlipThreshold`,
 * as values.
 */
export const buildCallChangeLines = (
  assessment: CallChangeInputs,
  /** One score's half alone, for a page about the decisions that score rules. */
  only?: "tightness" | "riskAppetite",
): CallChangeLine[] => {
  const conditionLine = ({
    metric,
    now,
    threshold,
    direction,
  }: {
    metric: CallChangeLine["metric"];
    now: number;
    threshold: number;
    direction: CallChangeLine["direction"];
  }): CallChangeLine => {
    const label = regimeSignalLabel[metric];
    const target = clearOfLine(threshold, direction);
    const atTarget = `${formatThresholdNumber(target)} or ${direction === "riseAbove" ? "above" : "below"}`;

    if (typeof now !== "number" || !Number.isFinite(now)) {
      return { metric, direction, threshold, target, distance: null, tripped: false, clear: false, near: false, clause: `${label} is ${atTarget}` };
    }

    const tripped = direction === "riseAbove" ? now > threshold : now <= threshold;
    const near = Math.abs(Math.round(now - threshold)) < CLEAR_OF_LINE_POINTS;
    if (tripped && !near) {
      return {
        metric,
        direction,
        threshold,
        target,
        distance: 0,
        tripped,
        clear: true,
        near,
        clause: `${label} is still ${atTarget} at the next reading`,
        reading: { label, value: formatScoreValue(now) },
      };
    }

    // Whole points: the scores are published as integers, and a fraction here
    // would be precision the reader cannot act on. The move goes to the score
    // that changes conditions, not to the line: until 2026-12-30 this read
    // "rises 2 pts from 48 to clear 50", and a score at 52 changes nothing.
    const distance = Math.max(1, Math.round(Math.abs(target - now)));
    const clause = `${label} ${direction === "riseAbove" ? "rises" : "falls"} ${distance} ${distance === 1 ? "pt" : "pts"} from ${formatScoreValue(now)} to ${formatThresholdNumber(target)}`;
    return { metric, direction, threshold, target, distance, tripped, clear: false, near, clause };
  };

  const tightnessDirection: CallChangeLine["direction"] =
    assessment.regime === "SCARCITY" || assessment.regime === "DEFENSIVE" ? "fallToOrBelow" : "riseAbove";
  const riskDirection: CallChangeLine["direction"] =
    assessment.regime === "SCARCITY" || assessment.regime === "VOLATILE" ? "riseAbove" : "fallToOrBelow";

  const lines = [
    ...(only === "riskAppetite"
      ? []
      : [
          conditionLine({
            metric: "tightness",
            now: assessment.scores?.tightness,
            threshold: assessment.thresholds.tightnessRegime,
            direction: tightnessDirection,
          }),
        ]),
    ...(only === "tightness"
      ? []
      : [
          conditionLine({
            metric: "riskAppetite",
            now: assessment.scores?.riskAppetite,
            threshold: assessment.thresholds.riskAppetiteRegime,
            direction: riskDirection,
          }),
        ]),
  ];

  // Stable sort: a crossed boundary leads, otherwise the declared order holds.
  return [...lines].sort((a, b) => Number(b.tripped) - Number(a.tripped));
};

/** Said where the other score is too close to its own line for this one's move to be enough. */
const BOTH_CLEAR = `Both scores also have to be at least ${CLEAR_OF_LINE_POINTS} pts from their lines.`;

/**
 * What changes the conditions, for the lines given, in the order given.
 *
 * - No score past its line: each score's move to the point where conditions change,
 *   and that one reading there isn't enough. "Funding pressure falls 26 pts from 90 to 64,
 *   or risk appetite rises 8 pts from 48 to 56. Either takes two readings in a row."
 * - A score already past its line: its first reading is counted, so only what is left.
 *   "Risk appetite rises 4 pts from 52 to 56.", or, once it is there, "Risk appetite is
 *   still 56 or above at the next reading. Risk appetite is 57 now." The other score's
 *   line is left out: this change comes first.
 *
 * `lib/regimeStateMachine.ts` decides; `tests/lib/callChangeWording.test.ts` holds the
 * sentence to it at every pair of scores.
 */
const describeCallChange = (lines: readonly CallChangeLine[], blocked: boolean): string => {
  const waiting = lines.filter((line) => line.tripped);
  const said = waiting.length > 0 ? waiting : lines;
  // Signal names are capitalized as labels but sit mid-sentence after the first.
  const clauses = said
    .map((line, index) => (index === 0 ? line.clause : line.clause.charAt(0).toLowerCase() + line.clause.slice(1)))
    .join(waiting.length > 0 ? ", and " : ", or ");
  const readings = said.flatMap((line) => (line.reading ? [line.reading] : []));
  return [
    `${clauses}.`,
    ...(waiting.length > 0 ? [] : [`${said.length > 1 ? "Either" : "It"} takes two readings in a row.`]),
    ...(readings.length > 0 ? [formatReadingsNow(readings)] : []),
    ...(blocked ? [BOTH_CLEAR] : []),
  ].join(" ");
};

/** Whether the score that isn't moving is close enough to its own line to hold the change. */
const isBlockedByOther = (assessment: CallChangeInputs, line: CallChangeLine | undefined): boolean => {
  if (!line) return false;
  const other = buildCallChangeLines(assessment).find((candidate) => candidate.metric !== line.metric);
  return Boolean(other?.near && !(line.tripped && other.tripped));
};

/** Points to the change, a move with no reading last: the order "nearest" means. */
const byDistance = (left: CallChangeLine, right: CallChangeLine) =>
  (left.distance ?? Number.POSITIVE_INFINITY) - (right.distance ?? Number.POSITIVE_INFINITY);

/**
 * The conditions that would change the guidance, as one bounded condition.
 *
 * The distance leads. "Funding pressure at or below 70 (83 today)" handed the
 * reader a subtraction; the number that changes a plan is how far the score has
 * to go, in the units the rail beside it draws, the way a rain alert opens with
 * the minutes, not the radar. The compaction helpers cut a phrase at its first
 * period, so the whole condition is the first sentence.
 *
 * The clauses are `buildCallChangeLines`, joined, so a surface that prints one
 * of the two lines reads it from there rather than cutting this sentence.
 */
export const buildFlipThreshold = (
  assessment: CallChangeInputs,
  /** One score's half alone, for a page about the decisions that score rules. */
  only?: "tightness" | "riskAppetite",
): string => {
  const lines = buildCallChangeLines(assessment, only);
  const [first] = lines.some((line) => line.tripped) ? lines : [...lines].sort(byDistance);
  return describeCallChange(lines, isBlockedByOther(assessment, first));
};

/**
 * What would change the guidance this week (docs/claims-ledger.md): the two lines
 * that change the conditions, or, on a held week, what ends the hold, in the words
 * of the reason it is held (`describePolicyHold`). The weekly contract always said
 * the hold's; the report loader, the posture state and the home model said the
 * lines, so on a held week /api/decision's memo printed "Conditions change if:
 * Funding pressure rises 25 pts to clear 70 (45 today) or risk appetite falls 12 pts
 * to 50 or below (62 today)." beside a trigger that said "The two scores point the
 * same way for a second reading; until then the guidance is not changing."
 */
export const buildWeekCallChangesIf = <Assessment extends CallChangeInputs & Pick<RegimeAssessment, "policyAssessment">>(
  assessment: Assessment,
  build: (assessment: Assessment) => string = buildFlipThreshold,
): string => {
  const { refusal } = assessment.policyAssessment;
  return refusal.refused ? describePolicyHold(refusal).callChangesIf : build(assessment);
};

/**
 * What would change the guidance, as one labelled clause, for a line with room for
 * one: the /share standup and its work-item blocks (the homepage's quiet-day line
 * and lapsed-return panel carried it until 2026-10-09). On a held week it is the hold's own condition (the contract's
 * `callChangesIf`); on any other, the nearer of `buildCallChangeLines` in points, a
 * clause of the contract's sentence.
 *
 * These printed the nearest market move from `buildFlipProximity` until 2026-10-07:
 * "Conditions changed to Stormy, 0.22% from flip; review pace." and "Conditions
 * unchanged — If the 1-month Treasury bill rate rises 0.22%, conditions turn
 * Freezing." Nearest by the size of a move in two different rates, it named the
 * funding-pressure line 38 points away where every other surface's nearer line was
 * risk appetite's, 9 points away; and on a held week, "Guidance unchanged, 0.15% from
 * flip; no pace change." named a rate move as what would change guidance the hold
 * says is not changing.
 */
export const buildCallChangeLine = ({
  weeklyCall,
  assessment,
}: {
  weeklyCall: { policyOverrideActive: boolean; callChangesIf: string };
  assessment: CallChangeInputs;
}): string => {
  const lines = buildCallChangeLines(assessment);
  const waiting = lines.some((line) => line.tripped);
  const [nearest] = [...lines].sort(byDistance);
  const clause = weeklyCall.policyOverrideActive || waiting || !nearest
    ? weeklyCall.callChangesIf
    : describeCallChange([nearest], isBlockedByOther(assessment, nearest));
  return `${DECISION_CONTRACT_LABELS.watch.postureFlips}: ${clause}`;
};

const signalAnomalyThresholds: Record<ReportDynamics["changedSignals"][number]["key"], number> = {
  tightness: 90,
  riskAppetite: 50,
  baseRate: 1.5,
  curveSlope: 1,
};

const signalDeltaImprovesWhen: Record<ReportDynamics["changedSignals"][number]["key"], "positive" | "negative"> = {
  tightness: "negative",
  riskAppetite: "positive",
  baseRate: "negative",
  curveSlope: "positive",
};

export const isImprovingSignalDelta = (
  key: ReportDynamics["changedSignals"][number]["key"],
  delta: number,
): boolean => (signalDeltaImprovesWhen[key] === "positive" ? delta > 0 : delta < 0);

const resolveSignalInfluence = (assessment: ReturnType<typeof evaluateRegime>) =>
  normalizeSignalContributions(
    assessment.signalInfluence ??
      buildSignalInfluence({
        tightness: assessment.scores.tightness,
        riskAppetite: assessment.scores.riskAppetite,
        baseRate: assessment.scores.baseRate,
        curveSlope: assessment.scores.curveSlope,
        thresholds: (assessment as { thresholds?: typeof DEFAULT_THRESHOLDS }).thresholds ?? DEFAULT_THRESHOLDS,
      }),
  );

/* Evidence items are titled with the canonical signal names. Funding pressure
   used to be titled "Capital conditions", a name the site retired, on
   /api/cli/diagnostics and the capital-tightness watch pages; frozen briefs that
   stored it are translated at render (`publishedBriefs.ts`). */
const signalLabels: Record<ReportDynamics["changedSignals"][number]["key"], string> = regimeSignalLabel;

/* The line each signal's distance is read against. Base rate and the recession
   warning gauge have no line of their own (their bullet says so); they feed the
   guidance, so they read its nearest line. */
const evidenceLineBySignal: Record<ReportDynamics["changedSignals"][number]["key"], "tightness" | "riskAppetite" | "nearest"> = {
  tightness: "tightness",
  riskAppetite: "riskAppetite",
  baseRate: "nearest",
  curveSlope: "nearest",
};

/* The recession warning gauge's line, stated in the Spending rule's bar. It
   used to set a cap of its own — 12 months with the curve above zero, 9 below —
   beside a Spending rule that says 6 in every condition, and to attach
   conditions that could not hold: the 12-month branch said "reopen
   longer-payback work after the curve returns above 0.0%" when it was only
   chosen with the curve already above zero, and "funding pressure stays below
   70" printed in a week at 90. No rule lengthens the bar, so the line promises
   no reopening and states no condition; it says what the gap's move does to
   the bar, which is nothing. */
const curveSlopeImplication = (delta: number): string =>
  delta > 0
    ? `Keep the ${SPENDING_PAYBACK_BAR_MONTHS}-month payback bar on new spend, even with long-term rates gaining on short-term ones.`
    : `Keep the ${SPENDING_PAYBACK_BAR_MONTHS}-month payback bar on new spend. Don't stretch it while long-term rates lose ground.`;

/* For a rate the earlier reading did not record (`ReportDynamics.notCompared`). */
const NOT_COMPARED_BULLET = "We can't compare this one, because the earlier reading didn't include it.";
const NOT_COMPARED_IMPLICATION = "Nothing to go on this week, because the earlier reading didn't include it.";

const signalImmediateImplication = (
  key: ReportDynamics["changedSignals"][number]["key"],
  delta: number,
) => {
  if (delta === 0) {
    return "Nothing to change this week.";
  }

  if (key === "tightness") {
    return delta > 0
      ? "Be stricter about anything that adds fixed cost, and protect runway."
      : "Say yes to a few more things, as long as you can undo them.";
  }

  if (key === "riskAppetite") {
    return delta > 0
      ? "Run more experiments you can undo, where you can see the payback."
      : "Launch where you already have proof, and keep bets smaller.";
  }

  if (key === "baseRate") {
    return delta > 0
      ? "Ask for a faster payback before you approve new spend."
      : "You can test a few longer-payback ideas. Keep the rest of spending as it is.";
  }

  return curveSlopeImplication(delta);
};

export const buildReportEvidenceItems = ({
  reportDynamics,
  assessment,
  lastUpdated,
}: {
  reportDynamics: ReportDynamics;
  assessment: ReturnType<typeof evaluateRegime>;
  lastUpdated: string | null;
}): ReportEvidenceItem[] =>
  signalOrder.map((key) => {
    /* A move past its sanity threshold is recorded in `anomalySignals`; reading
       only `changedSignals` printed such a week as "Unchanged". */
    const delta =
      reportDynamics.changedSignals.find((item) => item.key === key)?.delta
      ?? reportDynamics.anomalySignals.find((item) => item.key === key)?.delta
      ?? 0;
    /* A rate the earlier reading did not record moved by an unknown amount, and
       "No measurable move" would be a comparison nobody made. */
    const compared = !reportDynamics.notCompared?.some((uncompared) => uncompared === key);
    /* Which way is worse depends on the signal. This read the delta's sign
       alone, so risk appetite falling 56 to 48 printed "Easing" and the
       recession warning gauge rising printed "Tightening" — the opposite of
       every other surface that judges the same move (`isImprovingSignalDelta`,
       the weekly direction, /api/cli/changes). */
    const directionLabel: ReportEvidenceItem["directionLabel"] = !compared
      ? "Not compared"
      : delta === 0 ? "Unchanged" : isImprovingSignalDelta(key, delta) ? "Easing" : "Tightening";

    const thresholdDistance =
      key === "tightness"
        ? Math.abs(assessment.scores.tightness - assessment.thresholds.tightnessRegime)
        : key === "riskAppetite"
          ? Math.abs(assessment.scores.riskAppetite - assessment.thresholds.riskAppetiteRegime)
          : null;

    const supportingBullets = [
      !compared
        ? NOT_COMPARED_BULLET
        : delta === 0
        ? "No measurable move since the earlier reading."
        : `Moved ${delta > 0 ? "+" : ""}${delta.toFixed(1)} since the earlier reading (${directionLabel.toLowerCase()}).`,
      thresholdDistance === null
        ? `${signalLabels[key]} counts toward this week's guidance, but has no line of its own.`
        : formatBoundaryDistance({
            label: signalLabels[key],
            points: thresholdDistance,
            threshold: key === "tightness" ? assessment.thresholds.tightnessRegime : assessment.thresholds.riskAppetiteRegime,
          }),
    ];

    return {
      key,
      title: signalLabels[key],
      lastUpdated,
      supportingBullets,
      /* The label's words are about distance from the line ("High (well clear
         of the line where conditions can change)"), and it used to be chosen by
         the size of the week's move instead: risk appetite falling 8 points
         printed "well clear" on a page that said it sat 2 points from its
         line. It reads the distance now, in the published confidence's bands. */
      confidenceLabel: formatConfidencePlainLabel(resolveLineDistanceLabel(assessment, evidenceLineBySignal[key])),
      directionLabel,
      immediateImplication: compared ? signalImmediateImplication(key, delta) : NOT_COMPARED_IMPLICATION,
    };
  });

type SignalMove = { key: ReportDynamics["changedSignals"][number]["key"]; label: string; delta: number };

export const buildReportDynamics = ({
  current,
  previous,
  comparedWith,
  movement,
}: {
  current: ReturnType<typeof evaluateRegime>;
  /**
   * The earlier reading, as much of it as the moves need: a month-end
   * assessment, or last week's published brief, whose records before
   * 2026-10-07 carry no short-term rate or recession warning gauge.
   */
  previous: Pick<ComparisonReading, "regime" | "scores"> | null;
  /** Which reading `previous` is, so the moves can be named against it. */
  comparedWith?: ComparedWith;
  /** What each score's move is made of, from `buildScoreMovement`. */
  movement?: ReportDynamics["movement"];
}): ReportDynamics => {
  if (!previous) {
    /* No previous reading is not a quiet week. Reporting "stable" here made the
       absence of a comparison indistinguishable from a comparison that found
       nothing, and every renderer downstream reads the second meaning. */
    return {
      changedSignals: [],
      anomalySignals: [],
      totalSignalChanges: 0,
      regimeChanged: false,
      directionLabel: "unavailable",
      signalContributions: resolveSignalInfluence(current),
    };
  }

  /* A rate missing from either reading has no move, not a zero one and not the
     whole of the other reading: the curve used to be read as 0 where it was
     missing, so a gauge at 0.47 against no reading moved "+0.47". The engine
     scores a missing short-term rate as 0 rather than null, so it is read
     through `observedBaseRate`, or a feed failure moved the rate to zero. */
  const currentRates = { baseRate: observedBaseRate(current.scores), curveSlope: current.scores.curveSlope };
  const notCompared = (["baseRate", "curveSlope"] as const).filter(
    (key) => currentRates[key] === null || previous.scores[key] === null,
  );
  const rateMoves = (["baseRate", "curveSlope"] as const).flatMap((key): SignalMove[] => {
    const now = currentRates[key];
    const before = previous.scores[key];
    return now === null || before === null ? [] : [{ key, label: signalLabels[key], delta: now - before }];
  });
  const moves: SignalMove[] = [
    {
      key: "tightness",
      label: signalLabels.tightness,
      delta: current.scores.tightness - previous.scores.tightness,
    },
    {
      key: "riskAppetite",
      label: signalLabels.riskAppetite,
      delta: current.scores.riskAppetite - previous.scores.riskAppetite,
    },
    ...rateMoves,
  ];
  const comparisons = moves.filter((item) => Math.abs(item.delta) >= 0.01);

  const { anomalies, changes } = comparisons.reduce(
    (accumulator, item) => {
      const maxExpectedDelta = signalAnomalyThresholds[item.key];
      if (Math.abs(item.delta) > maxExpectedDelta) {
        accumulator.anomalies.push({
          ...item,
          reason: `Moved more than ±${maxExpectedDelta} in a week, further than we'd expect.`,
        });
        return accumulator;
      }

      accumulator.changes.push(item);
      return accumulator;
    },
    {
      anomalies: [] as Array<{
        key: "tightness" | "riskAppetite" | "baseRate" | "curveSlope";
        label: string;
        delta: number;
        reason: string;
      }>,
      changes: [] as typeof comparisons,
    },
  );

  const sortedChanges = changes.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  /*
   * The direction is the scores' when either score moved. The base rate and the
   * curve slope are what the two scores are built from, and counting them as
   * votes beside the scores let an input outvote its own output: Oct 5 against
   * Aug 31 read "mixed" — funding pressure up 27 and risk appetite down 8, both
   * worse, beside a recession warning gauge up 0.06 — and /api/posture/current
   * told readers "vs Aug 31: mixed". The inputs still decide a week the scores
   * held.
   */
  const scoreChanges = sortedChanges.filter((item) => item.key === "tightness" || item.key === "riskAppetite");
  const directionVotes = scoreChanges.length > 0 ? scoreChanges : sortedChanges;
  const improvingMoves = directionVotes.filter((item) => isImprovingSignalDelta(item.key, item.delta)).length;
  const deterioratingMoves = directionVotes.filter((item) => !isImprovingSignalDelta(item.key, item.delta)).length;
  const directionLabel: ReportDynamics["directionLabel"] =
    sortedChanges.length === 0
      ? "stable"
      : improvingMoves > 0 && deterioratingMoves > 0
        ? "mixed"
        : improvingMoves > 0
          ? "improving"
          : "deteriorating";

  return {
    changedSignals: sortedChanges,
    anomalySignals: anomalies,
    totalSignalChanges: sortedChanges.length,
    regimeChanged: current.regime !== previous.regime,
    ...(current.regime !== previous.regime ? { previousRegime: previous.regime } : {}),
    directionLabel,
    ...(comparedWith ? { comparedWith } : {}),
    ...(notCompared.length > 0 ? { notCompared } : {}),
    ...(movement ? { movement } : {}),
    signalContributions: resolveSignalInfluence(current),
  };
};
