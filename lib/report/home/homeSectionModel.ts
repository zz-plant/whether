import { DECISION_CONTRACT_LABELS } from "../reportCopy";
import { formatDecisionReversal, formatDecisionThreshold, formatRegimeSignalValue, type RegimeSignalKey } from "../reportFormatting";
import { classifyScoreBand, scoreBandScaleLabel } from "../signalTranslations";
import { describeInputMovement } from "../inputMovement";
import {
  AREA_STANDING_LABEL,
  NOTHING_TO_RESUME,
  formatPointsToLine,
  resolveLineState,
  selectPauseCondition,
  toThresholdDistance,
  type ActionStripItem,
  type LineState,
  type RuleThresholdDistance,
} from "../operatingCalls";
import { operatingLeverToDecisionArea } from "../businessAreaMap";
import { decisionAreaLabel, decisionAreaOrder, describeSideFromNow, formatStandingRuleTriplet, isDecisionArea, isRuleConditionMet, ruleMetricLabel, type BoundedDecisionRule, type DecisionArea, type RuleCondition, type RuleConditionMetric } from "../boundedDecisionRules";
import type { RegimeSignalIndicator } from "../homeBriefModel";
import { findSignalDelta, type SignalDynamicsSource } from "../evidenceReaderModel";
import { comparisonBasis, type ComparisonBasis } from "../comparisonBasis";
import { readCookieValue } from "../cookieValue";
import { describeScoreMovement } from "../scoreMovement";
import { describeScoreMoveBand, describeScoreMoveHistogram, type ScoreMoveHistogram } from "../marketMoveScale";
import { describePastHolds } from "../lastTimeCallChanged";
import type { TimeMachineRegimeEntry } from "../../timeMachine/timeMachineCache";
import { describeMovementCause, type AreaMovementKind, type DecisionMovement } from "../decisionMovement";
import { isRegimeKey, REGIME_WEATHER_LINES } from "../../regimePresentation";

/**
 * The homepage's sections in the reader's order (`HOME_SECTIONS` below). Each
 * section is a heading and an id here, and a component under
 * app/components/home that draws one of them; the route composes them and
 * nothing else on `/` restates a section's content inside another's.
 */
/**
 * The query parameter that carries the picker's choice (`/?decision=hiring`), so a
 * link to the brief can open on the answer its sender meant. Read on the server,
 * so the answer is in the first paint; written by the picker on every choice.
 */
export const HOME_DECISION_PARAM = "decision";

/*
 * The Monday email under the call. It was a link to the alert section's form (2026-11-04),
 * and since 2026-11-26 it is the form itself: one field, Monday delivery with alerts
 * (`SubscribeForm inline`). This anchor sits on it, so the shared-arrival greeting's
 * "Get it every Monday" and the alert section's link land on a form that sends Monday's
 * email, which #1661 found the greeting once did not.
 * A hash and not a query, so the press does not reload the page or lose the week shown.
 */
export const HOME_MONDAY_EMAIL_HASH = "email-monday";

/** The decision a `?decision=` value names, or undefined for anything that is not an area. */
export const parseHomeDecision = (value: string | undefined): DecisionArea | undefined =>
  value !== undefined && isDecisionArea(value) ? value : undefined;

/*
 * The last decision the reader picked, so the next visit opens on it (2026-11-03).
 * A reader arrives with one decision in flight, and the picker asked them to find it
 * again every Monday. One cookie holding the area's slug, like the stage and runway
 * cookies; a `?decision=` link still wins, since its sender meant that answer.
 */
const HOME_DECISION_COOKIE = "whether-home-decision";
const HOME_DECISION_COOKIE_MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

export const readHomeDecisionCookie = (cookieHeader: string | null | undefined): DecisionArea | null => {
  if (!cookieHeader) return null;
  return parseHomeDecision(readCookieValue(cookieHeader, HOME_DECISION_COOKIE) ?? undefined) ?? null;
};

/** The remembered decision; `null` forgets it, for a reader who closes the area they had open. */
export const buildHomeDecisionCookie = (area: DecisionArea | null): string =>
  `${HOME_DECISION_COOKIE}=${area ?? ""}; path=/; max-age=${area ? HOME_DECISION_COOKIE_MAX_AGE_SECONDS : 0}; SameSite=Lax`;

/**
 * The area open on `/`, which every section below the card follows (2026-11-18): the one
 * `?decision=` names, else the one the reader last picked (the cookie). The picker opens
 * on it, "What changed" marks the rows that move it, and a copied brief's link carries it.
 */
export const resolveHomeDecision = (
  query: Readonly<Record<string, string | undefined>> | undefined,
  remembered: DecisionArea | null | undefined,
): DecisionArea | undefined => parseHomeDecision(query?.[HOME_DECISION_PARAM]) ?? remembered ?? undefined;

/**
 * What a shared link to the brief carries of the sender's page: the area they had open,
 * so a teammate opens on the same answer. Never a view of something that did not happen,
 * such as the conditions chart's reading with the left-out inputs counted.
 */
export const buildSharedBriefQuery = (area: DecisionArea | undefined): Record<string, string> =>
  area ? { [HOME_DECISION_PARAM]: area } : {};

/**
 * A link to one view of `/`, keeping the rest of the page's query (its horizon, a month,
 * the area open) so the reader lands on the same brief with one thing changed. `null`
 * drops a key: the view's default carries none. `hash` is where a full load lands.
 */
export const buildHomeViewHref = (
  query: Readonly<Record<string, string | undefined>> | undefined,
  changes: Readonly<Record<string, string | null>>,
  hash?: string,
): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && !(key in changes)) params.set(key, value);
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value !== null) params.set(key, value);
  }
  const search = params.toString();
  return `/${search ? `?${search}` : ""}${hash ? `#${hash}` : ""}`;
};

/*
 * The homepage's sections, in the order they print (2026-10-22): the verdict, the
 * five areas, whose lines they are, what the conditions are made of, what changed,
 * what would change the guidance, how unusual this is, and
 * the alert. The order follows the four questions a reader arrives with — what is
 * happening, what do I do, what would change it, how far can I trust it — and keeps
 * the plan before the evidence. `areas` keeps the id the old "What that changes for
 * you" section had, so a link to it still lands on the areas. The diagnosis heading
 * carries the week's weather word, so it is passed by the route, not stored here.
 * Sharing is the action row under the card and the header's share panel; the page
 * has no share section or closing share line (2026-11-11).
 */
/*
 * Since 2026-11-18 each heading is the question a reader would ask out loud or in Slack
 * (docs/editorial-guardrails.md, "Questions and answers, as people say them"), and the
 * first sentence under it is the answer (`buildHomeQuestions` below). Where a week gives
 * a section no answer, it keeps its label (`fallback`): a question the page cannot answer
 * is not asked. The ids are link contracts and did not move.
 */
export const HOME_SECTIONS = {
  call: { id: "weekly-call" },
  areas: { id: "what-it-changes", heading: "What’s on hold?", fallback: "Your decisions this week" },
  calibration: { id: "company-calibration" },
  ask: { id: "ask-decision", heading: "Check a decision", lead: "Type it the way you’d say it. This week’s rules answer in your browser, and nothing is sent." },
  map: { id: "weather-map", heading: "This week on the map", lead: "Drag the point, or pull either score, to see what would pause and what would restart." },
  diagnosis: { id: "why-conditions" },
  changed: { id: "what-changed", heading: "What’s changed since last week?" },
  watch: {
    id: "what-would-change",
    heading: `${DECISION_CONTRACT_LABELS.watch.flipWatch}?`,
    fallback: DECISION_CONTRACT_LABELS.watch.flipWatch,
  },
  record: { id: "has-this-happened-before", heading: "Has this happened before?" },
  alert: { id: "subscribe", heading: "Can I get an email when conditions turn?" },
} as const;

/**
 * One of the page's questions and its answer, as the page prints them: the heading, and
 * the first sentence under it. The section renders these two strings and the page's
 * JSON-LD marks up the same two (`withHomeQuestions`), so the markup cannot say what the
 * page does not.
 */
export type HomeQuestion = { id: string; question: string; answer: string };

/** "What’s changed since Nov 9?": the heading names the reading the move is measured from. */
export const changedHeading = (basis: Pick<ComparisonBasis, "since">) => `What’s changed ${basis.since}?`;

/** "Why Freezing?", or, while a change is waiting on a second reading, where the scores land. */
export const diagnosisHeading = ({ regimeLabel, pending }: { regimeLabel: string; pending: boolean }) =>
  pending ? "Where do the scores land?" : `Why ${regimeLabel}?`;

/**
 * "What’s on hold?", answered with the held areas by name, in the page's order: "Hiring,
 * Fundraising, Spending and New bets." On a saved copy the count is the old reading's, said
 * in the past tense with its date, as `describePauseLineCount` says it. Null when no area
 * states a pause line, and the section keeps its label.
 */
export const describeHeldAreas = (
  rows: readonly Pick<HomeAreaRow, "area" | "pause">[],
  savedReadingDate?: string,
): string | null => {
  const ruled = rows.filter((row) => row.pause);
  if (ruled.length === 0) return null;
  const held = [...ruled]
    .filter((row) => row.pause?.met)
    .sort((left, right) => decisionAreaOrder.indexOf(left.area) - decisionAreaOrder.indexOf(right.area))
    .map((row) => decisionAreaLabel(row.area));
  const list = held.length <= 1 ? (held[0] ?? "") : `${held.slice(0, -1).join(", ")} and ${held.at(-1) ?? ""}`;
  if (savedReadingDate) {
    const on = `on the ${savedReadingDate} reading`;
    if (held.length === 0) return `Nothing was on hold ${on}.`;
    return `${list} ${held.length === 1 ? "was" : "were"} on hold ${on}.`;
  }
  return held.length === 0 ? "Nothing is on hold." : `${list}.`;
};

/**
 * "What’s changed since Nov 9?", answered with the two scores, the bigger move first and
 * where each stands now: "Risk appetite fell to 44, and funding pressure stayed at 90." The
 * earlier figures are the rows' ("Nov 9: 53"), so the answer does not print them again.
 * Rounded as the scores are published. Null without a comparison: the section then says
 * there is none.
 */
export const describeScoreChanges = (rows: readonly Pick<SignalChangeRow, "key" | "label" | "value" | "previous">[]): string | null => {
  const scores = rows.flatMap((row) =>
    (row.key === "tightness" || row.key === "riskAppetite") && typeof row.value === "number" && typeof row.previous === "number"
      ? [{ label: row.label, now: Math.round(row.value), before: Math.round(row.previous) }]
      : [],
  );
  if (scores.length === 0) return null;
  const ordered = [...scores].sort((left, right) => Math.abs(right.now - right.before) - Math.abs(left.now - left.before));
  const named = (label: string, index: number) => (index === 0 ? label : label.toLowerCase());
  if (ordered.every((score) => score.now === score.before)) {
    return `Neither score moved: ${ordered.map((score, index) => `${named(score.label, index + 1)} is ${score.now}`).join(" and ")}.`;
  }
  const clauses = ordered.map(
    (score, index) =>
      `${named(score.label, index)} ${score.now === score.before ? "stayed at" : score.now > score.before ? "rose to" : "fell to"} ${score.now}`,
  );
  return `${clauses.join(", and ")}.`;
};

/**
 * "Why Freezing?", answered with what the two scores mean together, then the numbers:
 * "Money is pricey, and investors won't go out in it. Funding pressure is 90, above 70, and
 * risk appetite is 44, at or below 50." While a change waits on a second reading, where the
 * scores land and what the published conditions still are.
 */
export const describeWhyConditions = ({
  regime,
  regimeLabel,
  pendingLabel,
  tightness,
  riskAppetite,
  changeLines,
}: {
  regime: string;
  regimeLabel: string;
  /** The conditions the scores land in while the published ones hold; absent otherwise. */
  pendingLabel?: string;
  tightness: number;
  riskAppetite: number;
  changeLines: { tightness: number; riskAppetite: number };
}): string => {
  const side = (score: number, line: number) => `${score > line ? "above" : "at or below"} ${line}`;
  const numbers = `Funding pressure is ${Math.round(tightness)}, ${side(tightness, changeLines.tightness)}, and risk appetite is ${Math.round(riskAppetite)}, ${side(riskAppetite, changeLines.riskAppetite)}.`;
  if (pendingLabel) return `In ${pendingLabel}. ${numbers} The published conditions remain ${regimeLabel}.`;
  return isRegimeKey(regime) ? `${REGIME_WEATHER_LINES[regime]} ${numbers}` : numbers;
};

/** "Can I get an email when conditions turn?", answered with what the alert sends. The form under it does not repeat it. */
export const ALERT_ANSWER = "Yes. We’ll email you the day the guidance changes, an area pauses or restarts, or a market input jumps.";

/**
 * The page's questions that have an answer this week, in page order, for the sections and
 * the JSON-LD. "What would change our mind?" is answered with the week's "Conditions change
 * if" sentence, the one every paste prints under that label (on a held week, the hold's own
 * condition), so the section prints it once, as its lead.
 */
export const buildHomeQuestions = (answers: {
  areas: string | null;
  changed: { question: string; answer: string | null };
  diagnosis: { question: string; answer: string };
  /** The week's "Conditions change if" sentence (`reversalTriggerLabel`); none on a read that published no line. */
  watch: string | null | undefined;
  record: string | null | undefined;
  alert: string;
}): Record<"areas" | "changed" | "diagnosis" | "watch" | "record" | "alert", HomeQuestion | null> => ({
  areas: answers.areas ? { id: HOME_SECTIONS.areas.id, question: HOME_SECTIONS.areas.heading, answer: answers.areas } : null,
  changed: answers.changed.answer ? { id: HOME_SECTIONS.changed.id, question: answers.changed.question, answer: answers.changed.answer } : null,
  diagnosis: { id: HOME_SECTIONS.diagnosis.id, question: answers.diagnosis.question, answer: answers.diagnosis.answer },
  watch: answers.watch ? { id: HOME_SECTIONS.watch.id, question: HOME_SECTIONS.watch.heading, answer: answers.watch } : null,
  record: answers.record ? { id: HOME_SECTIONS.record.id, question: HOME_SECTIONS.record.heading, answer: answers.record } : null,
  alert: { id: HOME_SECTIONS.alert.id, question: HOME_SECTIONS.alert.heading, answer: answers.alert },
});

/** `/share` opens on the version its hash names. */
export const ROLE_FORMAT_LINKS = [
  { href: "/share#investor-update", label: "Investor update" },
  { href: "/share#board-slide", label: "Board slide" },
  { href: "/share#portfolio-note", label: "Portfolio note" },
] as const;

/**
 * One move to test per area, for the link under its rule: a reader who has not worded a
 * plan still gets a verdict in one click. Each must be one the stress test grades;
 * `tests/homeDiscoverability.test.tsx` runs them through it. Fundraising has none: the
 * test has no rules for raising money and says "Not graded", so a link would open on a
 * refusal (#1740). Its area links to the answer that covers it.
 */
export const AREA_TEST_PLANS: Partial<Record<DecisionArea, string>> = {
  hiring: "Hire one engineer",
  "product-tempo": "Spend a sprint on tech debt",
  "burn-discipline": "Sign a 2-year cloud commitment",
  "expansion-bets": "Expand into a new region",
};

/** The three lines a score is drawn against, as the ladder primitive takes them. */
export type HomeLadderLine = { kind: "pause" | "resume" | "callChange"; value: number };

export type SignalChangeRow = {
  key: RegimeSignalKey;
  label: string;
  value: number | null;
  valueLabel: string;
  /** The earlier reading, or null when no comparison was made — never an invented flat one. */
  previous: number | null;
  previousLabel: string | null;
  delta: number | null;
  /** What the move is made of, in a sentence; absent for an input, and where the loader could not split the score. */
  movement?: string | null;
  /** Which way "up" counts: funding pressure and the base rate worsen as they rise. */
  increaseIsPositive: boolean;
  /** Where on its 0–100 scale a composite score sits, in the scale's words. */
  scaleLabel?: string;
  /** The lines a composite score is judged against; absent for the two market inputs. */
  lines?: HomeLadderLine[];
  /** The unclipped pressure behind a score pinned at the top of its scale. */
  saturatedPressure?: number;
};

const INCREASE_IS_POSITIVE: Record<RegimeSignalKey, boolean> = {
  tightness: false,
  baseRate: false,
  riskAppetite: true,
  curveSlope: true,
};

const SIGNAL_ORDER: readonly RegimeSignalKey[] = ["tightness", "riskAppetite", "baseRate", "curveSlope"];

type MetricLines = Partial<Record<"tightness" | "riskAppetite", { pause?: number; resume?: number; callChange: number }>>;

export const buildSignalChangeRows = ({
  indicators,
  lines,
  dynamics,
  tightnessPressure,
  tightnessSaturated,
}: {
  indicators: readonly RegimeSignalIndicator[];
  /** The week's comparison. Last week comes from here, not from the indicator's label. */
  dynamics: SignalDynamicsSource;
  lines: MetricLines;
  tightnessPressure?: number;
  tightnessSaturated?: boolean;
}): SignalChangeRow[] => {
  const byKey = new Map(indicators.map((indicator) => [indicator.key, indicator]));
  return SIGNAL_ORDER.flatMap((key) => {
    const indicator = byKey.get(key);
    if (!indicator) return [];
    const value = indicator.rawValue;
    /* Through the same `findSignalDelta` /signals and the exports read, so a
       signal that did not move reads as unmoved (not as "no comparison"), and
       a move past the weekly sanity limit is still drawn. The indicator's own
       label drops both: it only knows `changedSignals`. */
    const delta = typeof value === "number" ? findSignalDelta(dynamics, key) : null;
    const previous = typeof value === "number" && delta !== null ? Number((value - delta).toFixed(2)) : null;
    const isScore = key === "tightness" || key === "riskAppetite";
    const metricLines = isScore ? lines[key] : undefined;
    return [{
      key,
      label: indicator.label,
      value,
      valueLabel: indicator.valueLabel,
      previous,
      previousLabel: previous === null ? null : formatRegimeSignalValue(previous, key),
      delta,
      /* What moved it, and not what the score leaves out (2026-10-27): the brief's
         "What the headline reading leaves out" band says that in full beside the
         readings, and the strip on the card links it, so this row made it three. */
      movement: isScore
        ? describeScoreMovement(key, dynamics.movement?.[key], comparisonBasis(dynamics.comparedWith))
        : null,
      increaseIsPositive: INCREASE_IS_POSITIVE[key],
      scaleLabel: isScore && typeof value === "number" ? scoreBandScaleLabel(classifyScoreBand(value)) : undefined,
      lines: metricLines
        ? [
            ...(typeof metricLines.pause === "number" ? [{ kind: "pause" as const, value: metricLines.pause }] : []),
            ...(typeof metricLines.resume === "number" ? [{ kind: "resume" as const, value: metricLines.resume }] : []),
            { kind: "callChange" as const, value: metricLines.callChange },
          ]
        : undefined,
      saturatedPressure:
        key === "tightness" && tightnessSaturated && typeof tightnessPressure === "number" ? tightnessPressure : undefined,
    }];
  });
};

/**
 * The sentence over the table: how the two scores moved, from the same deltas
 * the rows print. A degraded read hands the page zero deltas, and saying
 * "neither score moved" on one would be the manufactured-stable claim
 * tests/noComparisonHonesty.test.ts exists to keep off the page.
 *
 * The move is measured against the earlier reading the week's dynamics name
 * (`comparisonBasis`), so it says "since Sep 29" where it used to say "this
 * week": the reading behind these deltas is last week's published brief, or
 * the last month-end where there is none. A caller with no date keeps "this
 * week".
 */
const NO_COMPARISON_SENTENCE = "No previous week to compare the scores against.";

/* A saved copy has no previous week because it is not a new reading, and
   that is the fact to state (2026-11-02). */
const describeSavedCopyComparison = (savedReadingDate: string) =>
  `Nothing new to compare: this is the saved ${savedReadingDate} reading.`;

const INPUT_MOVEMENT_SENTENCE: Record<ReturnType<typeof describeInputMovement>, (window: string) => string> = {
  "steady inputs": (window) => `Neither score moved much ${window}.`,
  "tightening inputs": (window) => `The scores moved toward tighter money ${window}.`,
  "easing inputs": (window) => `The scores moved toward easier money ${window}.`,
  "mixed inputs": (window) => `The two scores moved in opposite directions ${window}.`,
};

export const describeWeeklyMovement = ({
  tightnessDelta,
  riskAppetiteDelta,
  comparisonUnavailable,
  basis = comparisonBasis(),
  savedReadingDate,
}: {
  tightnessDelta: number;
  riskAppetiteDelta: number;
  comparisonUnavailable: boolean;
  basis?: ComparisonBasis;
  /** The reading's date when the page shows a saved copy. */
  savedReadingDate?: string;
}) =>
  comparisonUnavailable
    ? savedReadingDate ? describeSavedCopyComparison(savedReadingDate) : NO_COMPARISON_SENTENCE
    : INPUT_MOVEMENT_SENTENCE[describeInputMovement(tightnessDelta, riskAppetiteDelta)](
        basis.date ? basis.since : "this week",
      );

/** One side of an area's rule as a row prints it: the line, the distance in words, and the facts behind the words. */
export type HomeAreaLineSlot = {
  line: string;
  distance: string;
  points: number;
  met: boolean;
  metric: RuleConditionMetric;
  /** The line's number, and which side of it the condition holds on, for a sentence that names it. */
  value?: number;
  holdsAbove?: boolean;
};

export type HomeAreaRow = {
  area: DecisionArea;
  rule: string;
  /** Every required restart condition; the distance slot below selects one line for measurement. */
  resumeText?: string;
  /**
   * The line that can change this area, beside the score it waits on
   * (`describeSideFromNow`): the whole restart for an area on hold, the nearest pause line
   * for any other. Absent where the rule states no numbered line.
   */
  changesWhen?: string;
  /** Every pause condition, the rule's own sentence, for a paste: the pause slot measures only the nearest line. */
  pauseText?: string;
  pause?: HomeAreaLineSlot;
  resume?: HomeAreaLineSlot;
  /**
   * What the week's move did to this area's own lines ("Pause now applies:
   * funding pressure rose through 76."). Absent when nothing was compared, and
   * on a week no area's lines were crossed: that is said once over the table,
   * not once per row.
   */
  changed?: string;
  /** Which movement `changed` describes; "held" is the area that did not move while another did. */
  changedKind?: AreaMovementKind;
  /** Non-numeric conditions the rule states beside its lines. */
  pauseQualifier?: string;
  resumeQualifier?: string;
  /** What the pause stops, as the rule's own verb: "Pause long-payback bets". */
  pauseAction?: string;
};

const lineSlot =(distance: RuleThresholdDistance | undefined, kind: "pause" | "resume"): HomeAreaLineSlot | undefined =>
  distance
    ? {
        line: distance.label,
        metric: distance.metric,
        value: distance.value,
        holdsAbove: distance.operator === ">" || distance.operator === ">=",
        distance: formatPointsToLine(distance.pointsToLine, kind, distance.satisfied),
        points: distance.pointsToLine,
        met: distance.satisfied,
      }
    : undefined;

/**
 * A points count as the brief prints it: "1 pt", "11 pts", "10.5 pts". Shared by
 * the picker's area cards and the ladder under them, which print the same
 * distance for the same area.
 */
export const formatPoints = (points: number) =>
  `${points.toFixed(points % 1 === 0 ? 0 : 1)} ${points === 1 ? "pt" : "pts"}`;

/**
 * How far a slot's score is from its line, in words a reader can judge (2026-11-03):
 * "a rare move", from how often the month-end record moved that score that far in one
 * month (`describeScoreMoveBand`). "11 pts from pausing" was a distance in a unit no
 * reader has a feel for; the ladder under the picker keeps the points beside the band.
 * The points, where the record cannot say.
 */
const describeSlotDistance = (slot: Pick<HomeAreaLineSlot, "metric" | "points">): string =>
  describeScoreMoveBand(slot.metric, slot.points) ?? formatPoints(slot.points);

/** Points as a sentence says them: "1 point", "4 points", "10.5 points". */
const formatPointsInWords = (points: number) =>
  `${points.toFixed(points % 1 === 0 ? 0 : 1)} ${points === 1 ? "point" : "points"}`;

/**
 * How far a score is from a line, said plainly (2026-11-18): the points, then how big a
 * one-month move that is on the record ("4 points away, a common one-month move").
 * "A common move away" named neither what was measured nor over what time, and the
 * trend after it ("5 points closer since Nov 9") counted points the sentence never gave.
 * The points alone, where the record cannot size the move.
 */
const describeSlotGap = (slot: Pick<HomeAreaLineSlot, "metric" | "points">, move: ScoreMoveHistogram | null): string => {
  const band = describeScoreMoveBand(slot.metric, slot.points, { move });
  const away = `${formatPointsInWords(slot.points)} away`;
  return band ? `${away}, ${band.replace(/ move$/, " one-month move")}` : away;
};

/**
 * The exception band's sentence for an area close to its pause line, in what the reader
 * would do (2026-11-18): the area, the rule's own pause, the score that sets it off and
 * where that score is now ("Roadmap: pause long-payback bets if risk appetite falls below
 * 44. It is 48 now."). It read "A common risk-appetite move would pause Roadmap.", which
 * named a size of move but not what pausing Roadmap means for the company or the number
 * to watch; and before 2026-11-09, "Roadmap — a common move from pausing.". The size of
 * the move is in the area's group below (`describeSlotGap`).
 */
const describeNearPause = (row: Pick<HomeAreaRow, "area" | "pauseAction">, pause: HomeAreaLineSlot): string => {
  const area = decisionAreaLabel(row.area);
  const phrase = slotPhrase(pause);
  if (!phrase || pause.value === undefined) {
    return pause.points > 0 ? `${area} is ${formatPoints(pause.points)} from pausing.` : `${area} is on the edge of pausing.`;
  }
  const action = row.pauseAction
    ? `${area}: ${row.pauseAction.charAt(0).toLowerCase()}${row.pauseAction.slice(1)} if ${phrase}.`
    : `${area} pauses if ${phrase}.`;
  /* The score, from the line and the distance the slot carries, rounded as the groups print it. */
  const score = pause.holdsAbove ? pause.value - pause.points : pause.value + pause.points;
  return `${action} It is ${Math.round(score)} now.`;
};

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/**
 * Where an area stands against its pause line, short enough to sit under the
 * decision's name in the picker: the answer before the click. "On hold", or how
 * big a move would pause it ("An unusual move from pausing"). Undefined for an
 * area whose rule states no pause line.
 */
export const describeAreaPauseStatus = (
  row: Pick<HomeAreaRow, "pause">,
): { text: string; crossed: boolean; state: LineState } | undefined => {
  if (!row.pause) return undefined;
  /* The badge's state, from the same distance the words below describe. */
  const state = resolveLineState(row.pause.points, "pause", row.pause.met) ?? "clear";
  if (row.pause.met) return { text: "On hold", crossed: true, state };
  /* The verb, not the line (2026-11-03): "At its pause line" explained the mechanism. */
  if (row.pause.points === 0) return { text: "On the edge of pausing", crossed: false, state };
  return { text: `${capitalize(describeSlotDistance(row.pause))} from pausing`, crossed: false, state };
};

/**
 * How many areas' pause lines this reading has crossed, said once over the
 * picker: the count a reader would otherwise assemble by opening five answers.
 *
 * On a saved copy (`savedReadingDate`) the count is the old reading's, said in
 * the past tense with its date. "No area is on hold." printed under a banner
 * saying to hold new hires and spend until live data returns, so a reader could
 * not tell whether hiring was held (2026-11-02).
 */
export const describePauseLineCount = (
  rows: readonly Pick<HomeAreaRow, "pause">[],
  savedReadingDate?: string,
): string | null => {
  const ruled = rows.filter((row) => row.pause);
  if (ruled.length === 0) return null;
  const crossed = ruled.filter((row) => row.pause?.met).length;
  if (savedReadingDate) {
    const on = `on the ${savedReadingDate} reading`;
    if (crossed === 0) return `No area was on hold ${on}.`;
    return crossed === 1
      ? `1 of ${ruled.length} areas was on hold ${on}.`
      : `${crossed} of ${ruled.length} areas were on hold ${on}.`;
  }
  /* A standing state, said as one: "crossed ... this week" sat under "No score
     crossed a pause or restart line since Sep 30" and read as a contradiction. */
  if (crossed === 0) return "No area is on hold.";
  return crossed === 1
    ? `1 of ${ruled.length} areas is on hold.`
    : `${crossed} of ${ruled.length} areas are on hold.`;
};

/**
 * The one exception worth a band above the call (2026-10-31): where the binding
 * line sits, when an area is on hold or close to it.
 *
 * The crossed state was drawn in five places — the stamp, the ladder, the
 * picker's badges, the area table and the card's own "On hold:" line — and
 * loud in none, so a week with an area held looked like a week with none. The
 * band is the page's silhouette changing with the weather: it exists only when
 * there is an exception, and it says the one thing the card does not, how far
 * the binding line is. It names no state word of its own ("on hold" is the
 * card's line) and it repeats no distance the picker draws: it is the sentence
 * a reader would otherwise assemble from two places.
 *
 * Which area: the one closest to its binding line. On hold, that is the nearest
 * restart line, because lifting a hold is the action; close, the nearest pause
 * line. Ties go to the page's own order.
 */
export type LineStateBandModel = {
  state: Exclude<LineState, "clear">;
  area: DecisionArea;
  text: string;
};

export const describeLineStateBand = (
  rows: readonly Pick<HomeAreaRow, "area" | "pause" | "changedKind" | "pauseAction">[],
  basis: ComparisonBasis = comparisonBasis(),
  movement?: Pick<DecisionMovement, "groups" | "comparedWith"> | null,
): LineStateBandModel | null => {
  const ruled = rows.filter((row) => row.pause);
  if (ruled.length === 0) return null;

  const band = (state: LineStateBandModel["state"], row: Pick<HomeAreaRow, "area">, text: string) => ({
    state,
    area: row.area,
    text,
  });

  /* Only a hold that started since the earlier reading (2026-11-05). A hold can stand for
     years, and the last one at these lines took 39 months to lift; red every week of that
     is a band nobody reads. The card's area strip states a standing hold. Dated by the
     comparison, because the earlier reading can be a month-end weeks back: "this week"
     or "just" would repeat for as long as that reading stayed the comparison. */
  const paused = ruled.filter((row) => row.pause?.met && row.changedKind === "paused");
  const [firstPaused] = paused;
  if (firstPaused) {
    const names = paused.map((row) => decisionAreaLabel(row.area));
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
    const pauseGroups = movement?.groups.filter((group) => group.kind === "paused" && group.crossed.length > 0);
    if (pauseGroups?.length) {
      const cause = describeMovementCause({ groups: pauseGroups, comparedWith: basis.date });
      return band("crossed", firstPaused, `Since ${basis.reference}, ${list} paused after ${cause.charAt(0).toLowerCase()}${cause.slice(1)}`);
    }
    return band("crossed", firstPaused, `${list} paused ${basis.since}.`);
  }

  /* Close: the shared cutoff, through the same resolver the badges use, so the
     band cannot call a reading close that the picker calls clear. */
  const close = ruled.filter((row) => resolveLineState(row.pause?.points, "pause", row.pause?.met) === "near");
  if (close.length === 0) return null;
  const binding = close.reduce((best, row) => ((row.pause?.points ?? 0) < (best.pause?.points ?? 0) ? row : best));
  const pause = binding.pause;
  return band(
    "near",
    binding,
    pause ? describeNearPause(binding, pause) : `${decisionAreaLabel(binding.area)} is on the edge of pausing.`,
  );
};

/**
 * What a score's figure beside the guidance says (2026-11-18): where the score stands
 * against the lines the figure draws, which are one area's (the first rule's, hiring),
 * named as that area. "Paused above 76" and "Clear. Pauses below 44" did not say what
 * was paused or clear, so under "Freezing" a score reading "Clear" looked like a
 * contradiction: the clear was hiring's pause line, not the conditions. And each figure
 * gave its own restart line alone, though a restart needs every one of them (the rule
 * joins them with "and"), so 48 read as fine when it was still short of 54.
 *
 * Crossed: the area is paused, and the restart is said whole. Clear while another score
 * holds the area: clear of this pause, and what this score still owes the restart.
 * Clear and the area running: the pause line alone, as a restart line lifts nothing then.
 */
export type ScoreFigureStanding = { crossed: boolean; lead: string; rest: string };

export const describeScoreFigureStanding = ({
  area,
  metric,
  pause,
  resume,
  scores,
}: {
  area: DecisionArea;
  metric: RuleConditionMetric;
  pause: readonly RuleCondition[];
  resume: readonly RuleCondition[];
  scores: { tightness: number; riskAppetite: number };
}): ScoreFigureStanding | null => {
  const own = pause.find((condition) => condition.metric === metric);
  if (!own) return null;
  const name = decisionAreaLabel(area);
  const side = (condition: RuleCondition) => `${condition.operator.startsWith(">") ? "above" : "below"} ${condition.value}`;
  const restart = resume.find((condition) => condition.metric === metric);
  if (isRuleConditionMet(own, scores[metric])) {
    const others = resume
      .filter((condition) => condition.metric !== metric)
      .map((condition) => `${ruleMetricLabel[condition.metric].toLowerCase()} is ${side(condition)}`);
    const rest = !restart
      ? ""
      : others.length > 0
        ? `Restarts once ${ruleMetricLabel[metric].toLowerCase()} is ${side(restart)} and ${others.join(" and ")}.`
        : `Restarts ${side(restart)}.`;
    return { crossed: true, lead: `${name} paused ${side(own)}`, rest };
  }
  if (pause.some((condition) => isRuleConditionMet(condition, scores[condition.metric]))) {
    const rest = !restart
      ? ""
      : isRuleConditionMet(restart, scores[metric])
        ? `Restart needs ${side(restart)}, as now.`
        : `Restart also needs ${side(restart)}.`;
    return { crossed: false, lead: `Clear of ${name.toLowerCase()}’s pause at ${own.value}`, rest };
  }
  return { crossed: false, lead: `${name} clear`, rest: `Pauses ${side(own)}.` };
};

/**
 * The one line a row prints beside its action (2026-11-21, the one-page brief): the side
 * of the rule that can change the area's standing. A held area waits on its restart line;
 * every other area on its pause line. The label is the contract's own ("Pause if" /
 * "Restart when"), so the row reads as the same rule the sections below print.
 */
/** The five area rows under the sky, where its last line goes (`describeSkyNext`). */
export const AREA_ROWS_ID = "areas-this-week";

/** The sky's last line: how many areas are on hold, on the way to them. Null where the page draws no rows. */
export const describeSkyNext = (strip: { cells: readonly { state: LineState }[] } | null): { label: string; href: string } | null => {
  if (!strip || strip.cells.length === 0) return null;
  const held = strip.cells.filter((cell) => cell.state === "crossed").length;
  const total = strip.cells.length;
  const label = held === 0 ? "No area is on hold" : held === total ? `All ${total} areas are on hold` : `${held} of ${total} areas ${held === 1 ? "is" : "are"} on hold`;
  return { label, href: `#${AREA_ROWS_ID}` };
};

export type AreaStripModel = {
  cells: {
    area: DecisionArea;
    state: LineState;
    label: string;
    href: string;
    /** The area's action, as the brief prints it ("Keep the core roadmap on schedule…"). */
    action?: string;
    /** The canonical line the action is bounded by, visible in the row. */
    line?: {
      kind: "pause" | "resume";
      label: string;
      text: string;
    };
  }[];
  /** What the holds wait on, where every held area names the same restart line. */
  restart: string | null;
};

/* Where every held area waits on one line: the fact a reader of a held week asks next,
   and the size of the move it takes. "No restart until", because a rule can ask for a
   second score as well, and this names the one line it shows. */
const describeSharedRestart = (rows: readonly Pick<HomeAreaRow, "pause" | "resume">[]): string | null => {
  const slots = rows.filter((row) => row.pause?.met).map((row) => row.resume);
  const [first] = slots;
  if (!first || first.met) return null;
  const phrase = slotPhrase(first);
  if (!phrase || slots.some((slot) => !slot || slotPhrase(slot) !== phrase)) return null;
  const band = describeScoreMoveBand(first.metric, first.points);
  return `No restart until ${phrase}${band ? `, ${band}` : ""}.`;
};

/**
 * One side of an area's rule for a paste: the rule's own sentence, with the distance on the
 * line it measures. The slot names one line, and Hiring's restart needs two scores, so
 * "Restart when: Risk appetite > 54 (10 pts away)" read as the whole condition (to 2026-12-01).
 */
export const formatAreaLineForPaste = (slot: Pick<HomeAreaLineSlot, "line" | "distance">, complete: string | undefined): string =>
  complete && complete !== slot.line
    ? `${complete}${slot.distance ? ` (${slot.line}: ${slot.distance})` : ""}`
    : `${slot.line}${slot.distance ? ` (${slot.distance})` : ""}`;

/**
 * The card's five-area list: where each area stands against its pause line, the action
 * that goes with it, and the one canonical line that can change that standing (2026-11-21).
 * Null when no area states a line. The distance is the line under the columns: areas held
 * by one score would print one distance in every column.
 */
export const buildAreaStrip = (
  rows: readonly (Pick<HomeAreaRow, "area" | "pause" | "resume" | "pauseQualifier" | "resumeQualifier" | "resumeText" | "changesWhen"> & {
    rule?: string;
  })[],
): AreaStripModel | null => {
  const cells = rows.flatMap((row) => {
    const status = describeAreaPauseStatus(row);
    if (!status) return [];
    /* The side that can change the standing: a held area waits on its restart, any other
       area on its pause. The same choice `DecisionPicker` makes for its detail, so the
       row above and the card below cannot state two different conditions. */
    const held = Boolean(row.pause?.met);
    const slot = held && row.resume ? row.resume : row.pause;
    /* A pause fires on any one of its conditions, so the row names the nearest line, as the
       rows of two-line pauses always have; the qualifier ("two weekly readings in a row come
       in weaker") is another way it fires, printed in the area's detail, the chart's note and
       the pastes. A restart needs every condition, so its qualifier stays, joined as the rule
       joins it. Glued on after a full stop, the pause read "Pause if Risk appetite < 44. two
       weekly readings in a row come in weaker" (to 2026-12-01). */
    const qualifier = held && row.resume ? row.resumeQualifier : undefined;
    const completeText = held && row.resume ? row.resumeText : undefined;
    const line: NonNullable<AreaStripModel["cells"][number]["line"]> | undefined = slot?.line
      ? {
          kind: held && row.resume ? "resume" : "pause",
          label:
            held && row.resume
              ? DECISION_CONTRACT_LABELS.reversal.resumeWhen
              : DECISION_CONTRACT_LABELS.threshold.pauseIf,
          /* Beside today's score, so the row answers "how far off is that?" where it is asked:
             the scores sit three screens below the rows on a phone (2026-12-22). */
          text: row.changesWhen ?? completeText ?? (qualifier ? `${slot.line} and ${qualifier}` : slot.line),
        }
      : undefined;
    return [
      {
        area: row.area,
        state: status.state,
        label: AREA_STANDING_LABEL[status.state],
        /* The brief with this area open, for a reader without script or a new tab; with
           script the row opens in place (AreaStrip). */
        href: `/?${HOME_DECISION_PARAM}=${row.area}#area-${row.area}`,
        ...(row.rule ? { action: row.rule } : {}),
        ...(line ? { line } : {}),
      },
    ];
  });
  if (cells.length === 0) return null;
  return { cells, restart: describeSharedRestart(rows) };
};

/**
 * What conditions were at the earlier reading, for the card's stamp line on a
 * reading whose conditions differ from it: "Was Freezing on Sep 29". Dated by
 * the comparison's own basis, because the earlier reading is last week's brief
 * or, where there is none, a month-end snapshot, and "this week" would claim a
 * change the reading cannot date.
 */
export const describeEarlierConditions = ({
  previousLabel,
  basis = comparisonBasis(),
}: {
  previousLabel: string;
  basis?: ComparisonBasis;
}) => `Was ${previousLabel} ${basis.when}`;

const MONTH_SHORT = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * The domain of the conditions map's path, stated beside it (UI standards
 * §XV): which month-end readings the dots are, so the path is read as months,
 * not weeks. Null when there is no path to describe.
 */
export const describeConditionsTrail = (recordDates: readonly string[]): string | null => {
  const first = recordDates[0];
  const last = recordDates[recordDates.length - 1];
  if (!first || !last) return null;
  const firstDate = new Date(`${first.slice(0, 10)}T00:00:00Z`);
  const lastDate = new Date(`${last.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(firstDate.getTime()) || Number.isNaN(lastDate.getTime())) return null;
  if (recordDates.length === 1) return `Trail: the end of ${MONTH_YEAR.format(lastDate)}, then this week.`;
  const range =
    firstDate.getUTCFullYear() === lastDate.getUTCFullYear()
      ? `${MONTH_SHORT.format(firstDate)}–${MONTH_YEAR.format(lastDate)}`
      : `${MONTH_YEAR.format(firstDate)}–${MONTH_YEAR.format(lastDate)}`;
  return `Trail: month-ends, ${range}.`;
};

/*
 * The one line a row prints for each side, chosen by what explains the state.
 * A pause holds on any of its lines, so the line to show is one already crossed,
 * else the nearest — `selectPauseCondition`, shared with the ladder under these
 * cards so the two cannot describe one area differently. A resume needs all of
 * its lines, so the line to show is the furthest still unmet — the one actually
 * holding it back — else any.
 *
 * Both used to take the nearest. On the week of Sep 29, 2026 that printed
 * fundraising's pause as "Risk appetite < 44 · at the line" beside "Pause now
 * applies: funding pressure rose through 76", and hiring's resume as "Risk
 * appetite > 54 · 10 pts away" while funding pressure, 24 points from its own
 * restart line, was what kept hiring paused.
 */
const resumeLineToShow = (distances: RuleThresholdDistance[]) => {
  const unmet = distances.filter((distance) => !distance.satisfied);
  return unmet.length > 0
    ? [...unmet].sort((left, right) => right.pointsToLine - left.pointsToLine)[0]
    : distances[0];
};

const distancesFor = (conditions: readonly RuleCondition[] | undefined, scores: { tightness: number; riskAppetite: number }) =>
  (conditions ?? []).map((condition) => toThresholdDistance(condition, scores));

/*
 * A restart line lifts a hold, so it has a distance only on an area that is on
 * hold. Between the two lines an area that is not paused printed "Risk appetite
 * > 54 · 2 pts away", which reads as something to wait for when there is
 * nothing to wait for (2026-11-02). The row keeps the line and says so; `met`
 * and `points` stay the reading's facts.
 */
const withIdleRestart = (row: HomeAreaRow): HomeAreaRow =>
  row.pause && !row.pause.met && row.resume
    ? { ...row, resume: { ...row.resume, distance: NOTHING_TO_RESUME } }
    : row;

/* The one side of a rule that can change its area today, beside today's scores. A pause fires on
   any one of its lines, so the nearest stands for it; a restart needs every one. */
const describeChangesWhen = (
  rule: { pause: readonly RuleCondition[]; resume: readonly RuleCondition[]; resumeQualifier?: string },
  scores: { tightness: number; riskAppetite: number },
): string | undefined => {
  if (rule.pause.length === 0) return undefined;
  const held = rule.pause.some((condition) => isRuleConditionMet(condition, scores[condition.metric]));
  if (held) {
    return rule.resume.length > 0
      ? describeSideFromNow({ conditions: rule.resume, qualifier: rule.resumeQualifier }, scores, "resume")
      : undefined;
  }
  const nearest = selectPauseCondition(rule.pause, scores);
  return nearest ? describeSideFromNow({ conditions: [nearest] }, scores, "pause") : undefined;
};

/**
 * One row per area, whichever source the week carries. The action strip is
 * the stage-scoped rule set the brief prints; the canonical rules are what it
 * is built from, and stand in when the strip is absent. Both name the same
 * five areas, and the table sorts them into `decisionAreaOrder` itself.
 */
export const buildHomeAreaRows = ({
  actionStripItems,
  decisionRules,
  movement,
  scores,
}: {
  actionStripItems?: readonly ActionStripItem[];
  decisionRules: readonly BoundedDecisionRule[];
  /** What the week did to each area's lines; null when nothing was compared. */
  movement: Pick<DecisionMovement, "areas" | "moved"> | null;
  scores: { tightness: number; riskAppetite: number };
}): HomeAreaRow[] => {
  /* The column says what the week's move did to the area's own lines. It used to
     carry a fixed re-check sentence per area for whichever three the largest signal
     moves pointed at, whether or not the area's rule had anything to re-check; and on
     a week no line was crossed it says nothing, because the section's lead already
     says so once. */
  const changedFor = (area: DecisionArea): Pick<HomeAreaRow, "changed" | "changedKind"> => {
    if (!movement || movement.moved.length === 0) return {};
    const entry = movement.areas.find((candidate) => candidate.area === area);
    return entry ? { changed: entry.text, changedKind: entry.kind } : {};
  };

  if (actionStripItems && actionStripItems.length > 0) {
    return actionStripItems.map((item) => {
      const area = operatingLeverToDecisionArea[item.lever];
      return {
        area,
        rule: item.areaActionNow,
        resumeText: formatDecisionReversal(item.reversalCondition),
        pauseText: formatDecisionThreshold(item.triggerThreshold),
        pause: lineSlot(
          item.pauseConditions?.length ? selectPauseCondition(item.pauseConditions, scores) : item.nearestPause,
          "pause",
        ),
        resume: lineSlot(
          item.resumeConditions?.length ? resumeLineToShow(distancesFor(item.resumeConditions, scores)) : item.bindingResume,
          "resume",
        ),
        changesWhen: describeChangesWhen(
          { pause: item.pauseConditions ?? [], resume: item.resumeConditions ?? [], resumeQualifier: item.resumeQualifier },
          scores,
        ),
        ...changedFor(area),
        pauseQualifier: item.pauseQualifier,
        resumeQualifier: item.resumeQualifier,
        /* The strip carries the sentence, not the verb; the rule it was built from has it. */
        pauseAction: decisionRules.find((rule) => rule.area === area)?.pause.verb,
      };
    }).map(withIdleRestart);
  }

  return decisionRules.map((rule) => ({
    area: rule.area,
    rule: rule.doNow[0] ?? rule.recommendation,
    resumeText: formatStandingRuleTriplet(rule).reverse,
    pauseText: formatStandingRuleTriplet(rule).threshold,
    pause: lineSlot(selectPauseCondition(rule.pause.conditions, scores), "pause"),
    resume: lineSlot(resumeLineToShow(distancesFor(rule.resume.conditions, scores)), "resume"),
    changesWhen: describeChangesWhen(
      { pause: rule.pause.conditions, resume: rule.resume.conditions, resumeQualifier: rule.resume.qualifier },
      scores,
    ),
    ...changedFor(rule.area),
    pauseQualifier: rule.pause.qualifier,
    resumeQualifier: rule.resume.qualifier,
    pauseAction: rule.pause.verb,
  })).map(withIdleRestart);
};

/* A line as the condition it names: "funding pressure falls below 66". Null for a line that states no number. */
const slotPhrase = (slot: HomeAreaLineSlot): string | null =>
  slot.value === undefined || slot.holdsAbove === undefined
    ? null
    : `${ruleMetricLabel[slot.metric].toLowerCase()} ${slot.holdsAbove ? "rises above" : "falls below"} ${slot.value}`;

/*
 * The areas grouped by the condition that changes them (2026-11-03), the one idea the
 * forecast concept's critique kept: a warning service groups alerts with one cause
 * rather than listing each town, and four areas held by funding pressure above 76 are
 * one fact with four actions. Each group carries its condition, today's score and how
 * big a move that is, so the reader never has to hold a line in mind while finding the
 * number it is measured against. Held groups first; then the areas close to pausing;
 * then the rest.
 *
 * Then which way the score went since the comparison reading, against the condition
 * ("4 points closer since Oct 19"): a size with no direction says nothing about
 * whether to get ready. And a held group says when its hold began and how long the
 * earlier ones at the same lines took to lift (`describePastHolds`), because "restarts
 * when" names what lifts a hold and not when.
 */
export type AreaGroup = {
  state: LineState;
  /** "On hold", "Close to pausing" or "Clear". */
  status: string;
  /** "No restart until funding pressure falls below 66." */
  condition: string | null;
  /** How far the score is from the condition, how big a move that is, and which way it went: "It is 4 points away, a common one-month move, and 5 points closer since Nov 9." */
  distance: string | null;
  /** A held group's record: "It rose above 76 in Sep 2026. The last time, in Sep 2022, it took 39 months to fall below 66." */
  history: string | null;
  /**
   * The record the distance's band was read from (`describeScoreMoveHistogram`), for the
   * bars beside it: every one-month move of the score, and the move this one needs. Null
   * where the sentence sizes no move (at the line, or a record too short to count).
   */
  move: ScoreMoveHistogram | null;
  areas: { area: DecisionArea; label: string; rule: string; changed?: string }[];
};

/* Closer or farther from the condition, in the points the page prints. */
const describeTrend = (slot: HomeAreaLineSlot, today: number, earlier: number, since: string): string | null => {
  const { value, holdsAbove } = slot;
  if (value === undefined || holdsAbove === undefined) return null;
  const gap = (score: number) => (holdsAbove ? value - Math.round(score) : Math.round(score) - value);
  const closer = gap(earlier) - gap(today);
  if (closer === 0) return null;
  const points = Math.abs(closer) === 1 ? "1 point" : `${Math.abs(closer)} points`;
  return `${points} ${closer > 0 ? "closer" : "farther"} ${since}`;
};

/* A move this week stays with the area it moved. A restart condition that came or went
   on an area not on hold lifts nothing, so it is not news there ("Restart condition no
   longer holds" sat under "Not on hold: Roadmap"); the trend says how the score moved. */
const showsChange = (row: HomeAreaRow) =>
  Boolean(row.changed) &&
  (row.changedKind === "paused" || row.changedKind === "lifted" ||
    ((row.changedKind === "resumable" || row.changedKind === "resumeLost") && Boolean(row.pause?.met)));

const STATE_ORDER: readonly LineState[] = ["crossed", "near", "clear"];

export const buildAreaGroups = (
  rows: readonly HomeAreaRow[],
  scores: { tightness: number; riskAppetite: number },
  {
    comparison,
    record,
  }: {
    /** The earlier reading and how to name it ("since Oct 19"); none when nothing was compared. */
    comparison?: { scores: { tightness: number; riskAppetite: number }; since: string } | null;
    /** The month-end record, for a held group's history; none on an archived month. */
    record?: readonly TimeMachineRegimeEntry[];
  } = {},
): AreaGroup[] => {
  const groups = new Map<string, AreaGroup>();
  const ordered = [...rows].sort((left, right) => decisionAreaOrder.indexOf(left.area) - decisionAreaOrder.indexOf(right.area));
  for (const row of ordered) {
    if (!row.pause) continue;
    const held = row.pause.met;
    const slot = held ? row.resume : row.pause;
    const state: LineState = held ? "crossed" : resolveLineState(row.pause.points, "pause", false) === "near" ? "near" : "clear";
    const phrase = slot ? slotPhrase(slot) : null;
    const condition = phrase ? `${held ? "No restart until" : "Pauses if"} ${phrase}.` : null;
    /* The score the condition just named, so "it": the name twice in two sentences was
       the page's most repeated term. Its distance in points and as a one-month move
       (`describeSlotGap`), then which way it went in the same points. At the line there
       is no move to size. */
    const trend = slot && comparison ? describeTrend(slot, scores[slot.metric], comparison.scores[slot.metric], comparison.since) : null;
    /* One read of the record for the sentence's band and the bars drawn beside it. */
    const move = slot && phrase ? describeScoreMoveHistogram(slot.metric, slot.points) : null;
    const distance = slot && phrase
      ? slot.points > 0
        ? `It is ${describeSlotGap(slot, move)}${trend ? `, and ${trend}` : ""}.`
        : `It is ${Math.round(scores[slot.metric])} today${trend ? `, ${trend}` : ""}.`
      : null;
    /* The record reads the lines the group shows, so both must be on one score. */
    const history =
      held && record && row.resume && row.pause.metric === row.resume.metric &&
      row.pause.value !== undefined && row.pause.holdsAbove !== undefined &&
      row.resume.value !== undefined && row.resume.holdsAbove !== undefined
        ? describePastHolds({
            series: record,
            metric: row.pause.metric,
            pause: { value: row.pause.value, holdsAbove: row.pause.holdsAbove },
            restart: { value: row.resume.value, holdsAbove: row.resume.holdsAbove },
          })
        : null;
    /* A held group's history reads its pause line too, so areas held by different pause
       lines are different groups even when one restart lifts them. */
    const key = `${state}|${condition ?? ""}|${history ?? ""}`;
    const group = groups.get(key) ?? { state, status: AREA_STANDING_LABEL[state], condition, distance, history, move, areas: [] };
    group.areas.push({
      area: row.area,
      label: decisionAreaLabel(row.area),
      rule: row.rule,
      ...(showsChange(row) && row.changed ? { changed: row.changed } : {}),
    });
    groups.set(key, group);
  }
  return STATE_ORDER.flatMap((state) => [...groups.values()].filter((group) => group.state === state));
};
