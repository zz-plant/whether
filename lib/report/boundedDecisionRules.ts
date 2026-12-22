import { Landmark, Route as RouteIcon, Sprout, Users, Wallet, type LucideIcon } from "lucide-react";
import { FALLBACK_PAUSE_THRESHOLD } from "./reportCopy";
import type { RegimeKey } from "../regimeEngine";
import { formatScoreValue, formatThresholdNumber } from "../formatters";
import { decisionLatencyByArea, type DecisionLatency } from "./decisionLatency";
import {
  extractCompactClause as extractCompactClauseFromFormatting,
  formatDecisionAction,
  formatDecisionReversal,
  formatDecisionThreshold,
  formatDecisionTriplet,
  formatReadingsNow,
} from "./reportFormatting";
import { resolveRunwayBand, runwayBandLabel, type RunwayBand } from "./operatorRunway";
import { regimeSignalLabel } from "./signalTranslations";

export type DecisionArea = "hiring" | "product-tempo" | "capital-raising" | "burn-discipline" | "expansion-bets";

export type RuleConditionMetric = "tightness" | "riskAppetite";
type RuleConditionOperator = ">" | ">=" | "<" | "<=";

/** One numeric line on one composite signal. */
export type RuleCondition = {
  metric: RuleConditionMetric;
  operator: RuleConditionOperator;
  value: number;
  /** Compact form for chips and exports, e.g. "Funding pressure < 66". */
  label: string;
};

/**
 * A bounded rule's pause or resume side, as data.
 *
 * The rule used to store these only as sentences, and three separate regex
 * parsers read the numbers back out of them to draw rails, grade lanes and
 * compute distances. The numbers now live here and the sentence is derived —
 * see `formatRuleClause` — so a rail can never state a line the sentence under
 * it does not, and no consumer has to parse prose.
 */
type BoundedRuleClause = {
  /** The imperative the conditions attach to, e.g. "Pause net-new hiring". */
  verb: string;
  /** Numeric lines. Empty when the clause is purely qualitative. */
  conditions: RuleCondition[];
  /** How the lines combine: a pause fires on any, a resume needs all. */
  join: "or" | "and";
  /** A non-numeric condition stated after the lines, e.g. "budget payback proof is intact". */
  qualifier?: string;
};

export type BoundedDecisionRule = {
  area: DecisionArea;
  recommendation: string;
  doNow: string[];
  avoidNow: string[];
  scope: string;
  /** The pause side of the rule, as data. `pauseTrigger` is derived from it. */
  pause: BoundedRuleClause;
  /** The resume side of the rule, as data. `resumeTrigger` and `flipConditions` are derived from it. */
  resume: BoundedRuleClause;
  /** Maps to UI label "Threshold" — the condition that triggers a pause */
  pauseTrigger: string;
  /** Maps to UI label "Reversal" — the condition that clears the pause */
  resumeTrigger: string;
  /** Additional conditions that would flip the regime/decision */
  flipConditions: RuleCondition[];
  /**
   * The clock this lever runs on: when the action is felt and what unwinding
   * costs. Set by the canonical builder; hand-built rules (tests, fixtures)
   * may omit it, and renderers must tolerate that.
   */
  latency?: DecisionLatency;
  rationale: string;
};

/** Read from the one signal-name table, so a rename lands here and in every rule label. */
export const ruleMetricLabel: Record<RuleConditionMetric, string> = {
  tightness: regimeSignalLabel.tightness,
  riskAppetite: regimeSignalLabel.riskAppetite,
};

export const buildRuleCondition = (
  metric: RuleConditionMetric,
  operator: RuleConditionOperator,
  value: number,
): RuleCondition => ({
  metric,
  operator,
  value,
  label: `${ruleMetricLabel[metric]} ${operator} ${formatThresholdNumber(value)}`,
});

/**
 * Points between the reading and the line, in the direction the line trips.
 * Zero once the condition holds.
 */
export const distanceToRuleCondition = (condition: RuleCondition, current: number): number => {
  switch (condition.operator) {
    case ">":
      return current > condition.value ? 0 : condition.value - current;
    case ">=":
      return current >= condition.value ? 0 : condition.value - current;
    case "<":
      return current < condition.value ? 0 : current - condition.value;
    case "<=":
      return current <= condition.value ? 0 : current - condition.value;
  }
};

/**
 * Evaluated from the operator, not from the distance: a strict line sits zero
 * points from a reading that equals it and is still not met.
 */
export const isRuleConditionMet = (condition: RuleCondition, current: number): boolean => {
  if (!Number.isFinite(current)) return false;
  switch (condition.operator) {
    case ">":
      return current > condition.value;
    case ">=":
      return current >= condition.value;
    case "<":
      return current < condition.value;
    case "<=":
      return current <= condition.value;
  }
};

/**
 * The one sentence form of a condition. A rising line reads "rises above", a
 * falling one "falls below"; a restart line on risk appetite reads "is above"
 * because that side of the rule is a state to hold, not a move to watch.
 *
 * A line the reading already meets says so: its clause states where the score
 * is ("is above 76", not "rises above 76"), and the rule's sentence is followed
 * by the reading ("Funding pressure is 90 now."). Until 2026-10-07 every line
 * read as a move still to come, so a week at 90 was told to pause "if funding
 * pressure rises above 76" on every surface that prints the rule, beside a
 * table marking the same line crossed. Until 2026-10-09 the reading sat inside
 * the clause as "(already true at 90)", a parenthesis that a template carrying
 * the clause mid-sentence then had to carry too.
 */
type DescribedCondition = {
  clause: string;
  met: boolean;
  /** Present whenever the score has a reading, met or not. */
  reading?: { label: string; value: string };
};

const describeRuleCondition = (
  condition: RuleCondition,
  side: "pause" | "resume",
  scores?: { tightness: number; riskAppetite: number },
): DescribedCondition => {
  const metric = ruleMetricLabel[condition.metric].toLowerCase();
  const value = formatThresholdNumber(condition.value);
  const current = scores?.[condition.metric];
  const reading = current === undefined ? undefined : { label: ruleMetricLabel[condition.metric], value: formatScoreValue(current) };
  if (current !== undefined && isRuleConditionMet(condition, current)) {
    const state =
      condition.operator === ">" ? "is above" : condition.operator === ">=" ? "is at or above" : condition.operator === "<" ? "is below" : "is at or below";
    return { clause: `${metric} ${state} ${value}`, met: true, reading };
  }
  switch (condition.operator) {
    case ">":
      return {
        clause: side === "resume" && condition.metric === "riskAppetite"
          ? `${metric} is above ${value}`
          : `${metric} rises above ${value}`,
        met: false,
        reading,
      };
    case ">=":
      return { clause: `${metric} is at or above ${value}`, met: false, reading };
    case "<":
      return { clause: `${metric} falls below ${value}`, met: false, reading };
    case "<=":
      return { clause: `${metric} is at or below ${value}`, met: false, reading };
  }
};

/**
 * A rule's sentence, then the readings once any line it names is met.
 *
 * An "or" rule prints the met readings: one is enough to fire it. An "and" rule
 * prints every reading, because a met half alone reads as nearly there. Until
 * 2026-10-21 a week at funding pressure 90 and risk appetite 55 was told to
 * "Restart when funding pressure falls below 66 and risk appetite is above 54.
 * Risk appetite is 55 now." — one point from the restart line by every number
 * the sentence gave, and 24 from it by the one it left out.
 */
const withReadingsNow = (sentence: string, join: BoundedRuleClause["join"], conditions: DescribedCondition[]): string => {
  if (!conditions.some((condition) => condition.met)) return sentence;
  const readings = conditions.flatMap((condition) =>
    condition.reading && (join === "and" || condition.met) ? [condition.reading] : [],
  );
  return readings.length === 0 ? sentence : `${sentence} ${formatReadingsNow(readings)}`;
};

/* Funding pressure first, then risk appetite, wherever a rule's lines are listed (2026-10-27
   on the tables, 2026-12-22 everywhere): the rules store them in either order, so two areas on
   the same lines read as two different conditions. */
const METRIC_ORDER: readonly RuleConditionMetric[] = ["tightness", "riskAppetite"];
export const inMetricOrder = <T extends { metric: RuleConditionMetric }>(conditions: readonly T[]): T[] =>
  [...conditions].sort((left, right) => METRIC_ORDER.indexOf(left.metric) - METRIC_ORDER.indexOf(right.metric));

/**
 * A line beside the score it waits on: "funding pressure below 66 (now 90)" (2026-12-22).
 *
 * The two scores run in opposite directions and each area has a pause and a restart line, so a
 * bare "Funding pressure < 66" left the reader to find today's score elsewhere on the page and
 * work out whether 66 is near. The pair says both in the length of the old line; "falls from 90
 * to below 66" said it too, a line longer in every row. A line already past says so.
 */
const describeConditionFromNow = (
  condition: Pick<RuleCondition, "metric" | "operator" | "value" | "label">,
  score: number,
): string => {
  const above = condition.operator.startsWith(">");
  const inclusive = condition.operator.endsWith("=");
  const line = `${above ? (inclusive ? "at least" : "above") : inclusive ? "at most" : "below"} ${formatThresholdNumber(condition.value)}`;
  return `${ruleMetricLabel[condition.metric].toLowerCase()} ${line} (${isRuleConditionMet(condition, score) ? "met, " : ""}now ${formatScoreValue(score)})`;
};

/** One side of a rule in those words, with the condition that has no number after its lines. */
export const describeSideFromNow = (
  { conditions, qualifier }: { conditions: readonly RuleCondition[]; qualifier?: string },
  scores: Record<RuleConditionMetric, number>,
  side: "pause" | "resume",
): string => {
  const parts = inMetricOrder(conditions).map((condition) => describeConditionFromNow(condition, scores[condition.metric]));
  if (qualifier) parts.push(qualifier);
  const text = parts.join(side === "pause" ? " or " : " and ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
};

/** The sentence every surface prints for a clause, derived from its data. */
const formatRuleClause = (
  clause: BoundedRuleClause,
  side: "pause" | "resume",
  scores?: { tightness: number; riskAppetite: number },
): string => {
  const described = clause.conditions.map((condition) => describeRuleCondition(condition, side, scores));
  const parts = [
    ...described.map((condition) => condition.clause),
    ...(clause.qualifier ? [clause.qualifier] : []),
  ];
  if (parts.length === 0) return `${clause.verb}.`;
  const connective = side === "pause" ? "if" : "when";
  return withReadingsNow(`${clause.verb} ${connective} ${parts.join(` ${clause.join} `)}.`, clause.join, described);
};

const withDerivedTriggers = (
  rule: Omit<BoundedDecisionRule, "pauseTrigger" | "resumeTrigger" | "flipConditions" | "latency">,
  scores: { tightness: number; riskAppetite: number },
): BoundedDecisionRule => ({
  ...rule,
  latency: decisionLatencyByArea[rule.area],
  pauseTrigger: formatRuleClause(rule.pause, "pause", scores),
  resumeTrigger: formatRuleClause(rule.resume, "resume", scores),
  flipConditions: rule.resume.conditions,
});

export type StartupVariantMode = "seed" | "series-a" | "series-b" | "growth" | "public" | "bootstrapped";

const VALID_STARTUP_VARIANT_MODES = new Set<string>([
  "seed",
  "series-a",
  "series-b",
  "growth",
  "public",
  "bootstrapped",
]);

export const isStartupVariantMode = (value: unknown): value is StartupVariantMode =>
  typeof value === "string" && VALID_STARTUP_VARIANT_MODES.has(value);

export const resolveStartupVariantMode = (
  value: string | null | undefined,
  fallback: StartupVariantMode = "series-a",
): StartupVariantMode => (isStartupVariantMode(value) ? value : fallback);

export type ScopedVariantDecisionAdjustment = {
  mode: StartupVariantMode;
  label: string;
  description: string;
  /**
   * Present only when a runway band other than the default reshaped the stage
   * rule. The balanced band is the corridor the stage rules already assume, so
   * it leaves the adjustment untouched and these unset.
   */
  runwayBand?: RunwayBand;
  runwayLabel?: string;
  doNowAdjustments: string[];
  avoidAdjustments: string[];
  watchAdjustments: string[];
  thresholdEmphasis: string;
  reversalTriggerDiscipline: string;
};

type RuleContext = {
  regime: RegimeKey;
  thresholds: {
    tightnessRegime: number;
    riskAppetiteRegime: number;
  };
  scores: {
    tightness: number;
    riskAppetite: number;
  };
};

/* The one order. Every surface that lists the five areas — the homepage table, the plan page's
   playbook, the guardrail tags on /share, the scenario routes — reads it, so a reader who checks
   Fundraising every Monday finds it in the same row on every page and in every paste. */
export const decisionAreaOrder: readonly DecisionArea[] = ["hiring", "product-tempo", "capital-raising", "burn-discipline", "expansion-bets"];
/** Whether a rule is on hold at these scores: a pause fires on any one of its lines. */
export const anyPauseConditionMet = (
  rule: Pick<BoundedDecisionRule, "pause">,
  scores: Record<RuleConditionMetric, number>,
): boolean => rule.pause.conditions.some((condition) => isRuleConditionMet(condition, scores[condition.metric]));

/**
 * The one side of a rule that can change its area today, whole and beside today's score: the
 * restart of an area on hold, the pause of any other (2026-12-22). For a page that states one
 * area's rule; a held area's pause line has already done its work.
 */
export const describeRuleChange = (
  rule: Pick<BoundedDecisionRule, "pause" | "resume">,
  scores: Record<RuleConditionMetric, number>,
): { side: "pause" | "resume"; text: string } | null => {
  const side = anyPauseConditionMet(rule, scores) ? "resume" : "pause";
  return rule[side].conditions.length > 0 ? { side, text: describeSideFromNow(rule[side], scores, side) } : null;
};

const areaOrder: DecisionArea[] = [...decisionAreaOrder];

const areaLabels: Record<DecisionArea, string> = {
  hiring: "Hiring",
  "product-tempo": "Roadmap",
  "capital-raising": "Fundraising",
  "burn-discipline": "Spending",
  "expansion-bets": "New bets",
};

export const decisionAreaLabel = (area: DecisionArea) => areaLabels[area];

/*
 * One glyph per area, beside the name and never in place of it (`AreaIcon`,
 * app/components/ui/conceptIcons.tsx). A sprout for New bets rather than a
 * flask: the rule is about starting something and letting it grow on proof, and
 * a flask reads as a lab experiment the rules never mention.
 */
export const DECISION_AREA_ICONS: Record<DecisionArea, LucideIcon> = {
  hiring: Users,
  "product-tempo": RouteIcon,
  "capital-raising": Landmark,
  "burn-discipline": Wallet,
  "expansion-bets": Sprout,
};

/*
 * The score each area's lines are usually drawn on, which the signal rows invert
 * ("Governs: Hiring, Fundraising, Spending").
 */
const usualMetrics: Record<DecisionArea, readonly RuleConditionMetric[]> = {
  hiring: ["tightness"],
  "burn-discipline": ["tightness"],
  "product-tempo": ["riskAppetite"],
  "expansion-bets": ["riskAppetite"],
  "capital-raising": ["tightness", "riskAppetite"],
};

/** The areas a score governs, in the one area order. */
export const areasGovernedBy = (metric: RuleConditionMetric): DecisionArea[] =>
  decisionAreaOrder.filter((area) => usualMetrics[area].includes(metric));
export const isDecisionArea = (value: string): value is DecisionArea =>
  Object.prototype.hasOwnProperty.call(areaLabels, value);
export const extractCompactClause = extractCompactClauseFromFormatting;

export const formatBoundedDecisionAction = (rule: Pick<BoundedDecisionRule, "doNow" | "recommendation">) =>
  formatDecisionAction(rule.doNow[0] ?? rule.recommendation, "Keep your current plan");

export const formatBoundedDecisionThreshold = (rule: Pick<BoundedDecisionRule, "pauseTrigger">) =>
  formatDecisionThreshold(rule.pauseTrigger, FALLBACK_PAUSE_THRESHOLD);

export const formatBoundedDecisionReverse = (rule: Pick<BoundedDecisionRule, "resumeTrigger">) =>
  formatDecisionReversal(rule.resumeTrigger, "Restart only after the reading recovers");

export const formatBoundedDecisionTriplet = (rule: Pick<BoundedDecisionRule, "doNow" | "recommendation" | "pauseTrigger" | "resumeTrigger">) => {
  const triplet = formatDecisionTriplet({
    action: rule.doNow[0] ?? rule.recommendation,
    threshold: rule.pauseTrigger,
    reversal: rule.resumeTrigger,
    fallbacks: {
      action: "Keep your current plan",
      threshold: FALLBACK_PAUSE_THRESHOLD,
      reversal: "Restart only after the reading recovers",
    },
  });

  return {
    action: triplet.action,
    threshold: triplet.threshold,
    reverse: triplet.reversal,
  };
};

/**
 * The same triplet as the rule itself, for a surface printing the rule apart from any reading.
 * The rule's own trigger sentences name the scores it was built with ("Funding pressure is 50
 * now"), which only a surface holding this week's scores can say.
 */
export const formatStandingRuleTriplet = (rule: Pick<BoundedDecisionRule, "doNow" | "recommendation" | "pause" | "resume">) =>
  formatBoundedDecisionTriplet({
    doNow: rule.doNow,
    recommendation: rule.recommendation,
    pauseTrigger: formatRuleClause(rule.pause, "pause"),
    resumeTrigger: formatRuleClause(rule.resume, "resume"),
  });

/**
 * Whether a printed guardrail sentence is this rule's pause clause.
 *
 * The homepage may print a stage-scoped or policy-override guardrail in the
 * rule's slot. Rails drawn from the rule's lines would then describe a rule the
 * reader is not being shown, so a surface asks this before drawing them.
 * A bare numeric threshold matches when it is the rule's funding-pressure line.
 */
export const guardrailMatchesRule = (
  guardrail: string | undefined,
  rule: Pick<BoundedDecisionRule, "pause" | "pauseTrigger">,
  numericThreshold?: number,
): boolean => {
  if (!guardrail) return false;
  if (guardrail === rule.pauseTrigger || guardrail === formatDecisionThreshold(rule.pauseTrigger)) return true;
  return (
    typeof numericThreshold === "number"
    && Number.isFinite(numericThreshold)
    && rule.pause.conditions.some(
      (condition) => condition.metric === "tightness" && condition.value === numericThreshold,
    )
  );
};

const fmt = formatThresholdNumber;

/**
 * The Spending rule's payback bar, in months, in every condition. One number so
 * the evidence line for the recession warning gauge states the same bar as the
 * rule printed above it (`reportEvidence.ts`).
 */
export const SPENDING_PAYBACK_BAR_MONTHS = 6;

/**
 * How macro conditions translate into corporate balance sheets and operations for
 * each area, giving non-economist founders intuitive mechanics and a shared
 * operating lexicon without requiring manual inputs.
 */
export type DecisionAreaCorporateTransmission = {
  /** How macroeconomic conditions transmit to this corporate decision area. */
  transmission: string;
  /** Why agreeing on this line ahead of time protects the business. */
  whyLineMatters: string;
  /** Shared rule of thumb for team rituals and Monday planning. */
  ruleOfThumb: string;
  /** Startup unit math grounding the macro condition in operating reality. */
  startupMath?: string;
};

export const decisionAreaCorporateTransmission: Record<DecisionArea, DecisionAreaCorporateTransmission> = {
  hiring: {
    transmission:
      "When capital is expensive, investors reward lean headcount and penalize payroll added ahead of revenue. Every hire is fixed spend that is hard to unwind if sales slow.",
    whyLineMatters:
      "Setting a pause line ahead of time protects existing commitments so a slow quarter never forces emergency cuts.",
    ruleOfThumb:
      "In Sunny weather, approve revenue and core delivery hires one by one. In Cloudy or Freezing, limit hiring to backfills and critical roles.",
    startupMath:
      "A $180k hire adds ~$15k/mo in fixed burn. In tight markets it takes $300k+ in new revenue to justify.",
  },
  "product-tempo": {
    transmission:
      "In cautious markets, buyers pay for reliability and clear savings they get this quarter. A 3-year vision is a harder sell.",
    whyLineMatters:
      "Shorter release cycles show whether there is demand before you sink months of engineering time.",
    ruleOfThumb:
      "In Sunny weather, ship for activation and retention. In Stormy or Freezing, back only work that pays back within 12 months.",
    startupMath:
      "A 3-month detour burns a full quarter of engineering capacity. Do the work that protects renewals first.",
  },
  "capital-raising": {
    transmission:
      "When risk appetite drops, investors back proven revenue and healthy runway. Wait until runway is tight and you lose your say on terms.",
    whyLineMatters:
      "Starting early keeps timing and terms in your hands.",
    ruleOfThumb:
      "In Sunny weather, raise opportunistically. In Freezing or Stormy, start early and protect terms over speed.",
    startupMath:
      "Diligence stretches from 4 weeks in Sunny weather to 12+ weeks in Cloudy or Freezing. Start 6 months before your runway floor.",
  },
  "burn-discipline": {
    transmission:
      "Under funding pressure, small recurring costs like unused seats and retainers drain runway and return nothing.",
    whyLineMatters:
      "A 6-month payback bar keeps cash in the bank as your best buffer when conditions shift.",
    ruleOfThumb:
      "In Sunny weather, fund growth tooling with clear payback. In Cloudy or Freezing, pause discretionary spend without fast payback.",
    startupMath:
      "Auditing unused seats and retainers every 90 days routinely adds 1–2 months of runway.",
  },
  "expansion-bets": {
    transmission:
      "In tight markets, big new product lines stall when follow-on capital slows. Prove demand with small experiments before committing full-time capacity.",
    whyLineMatters:
      "Staged experiments let you wind down a bet in a week without dragging down the core business.",
    ruleOfThumb:
      "In Sunny weather, stage new bets with written stop lines. In Stormy or Freezing, run only experiments you can pause on short notice.",
    startupMath:
      "Cap experiment spend under 5% of monthly burn until customer demand justifies dedicated engineering.",
  },
};

/**
 * The payback bar a tight runway (6–12 months of cash) puts in front of every
 * stage rule, hires and growth campaigns included. Derived from the Spending
 * bar so it can never be looser: it said "a nine-month payback" and "six to
 * nine months" on hires until 2026-10-07, which "tightened" a Spending rule
 * printed on the same page at six. A tight runway extends the Spending bar to
 * everything; it does not relax it anywhere.
 */
export const TIGHT_RUNWAY_PAYBACK_BAR_MONTHS = SPENDING_PAYBACK_BAR_MONTHS;

/**
 * The Product tempo rule's bar outside Sunny: it slows roadmap work "that pays
 * back in more than a year". The rule's sentences say "a year"; the runway
 * planner's project chart draws the same bar from this number, and
 * `tests/projectPayback.test.ts` holds the two together.
 */
export const ROADMAP_PAYBACK_BAR_MONTHS = 12;

/**
 * The four lines every area's pause and resume conditions are drawn from, set
 * apart from the change lines so a score must travel past a line, not touch it,
 * before a rule moves. One source for the rules below, the monthly summary's
 * bands and the track record's count of months a line was crossed.
 *
 * Every line is held to the 0-100 scale the scores are on. The tightness pause
 * line was the one that was not, so a regime line of 95 or more (the advanced
 * threshold controls go to 100) printed "Funding pressure > 101".
 */
export const sharedDecisionLines = (thresholds: RuleContext["thresholds"]) => ({
  tightnessPause: Math.min(thresholds.tightnessRegime + 6, 100),
  tightnessResume: Math.max(thresholds.tightnessRegime - 4, 0),
  riskPause: Math.max(thresholds.riskAppetiteRegime - 6, 0),
  riskResume: Math.min(thresholds.riskAppetiteRegime + 4, 100),
});

export const buildCanonicalBoundedDecisionRules = ({ regime, thresholds, scores }: RuleContext): BoundedDecisionRule[] => {
  const isExpansion = regime === "EXPANSION";
  const { tightnessPause, tightnessResume, riskPause, riskResume } = sharedDecisionLines(thresholds);

  // Every lever shares one corridor: these four lines, in different pairs.
  const tightnessPauseLine = buildRuleCondition("tightness", ">", tightnessPause);
  const riskPauseLine = buildRuleCondition("riskAppetite", "<", riskPause);
  const tightnessResumeLine = buildRuleCondition("tightness", "<", tightnessResume);
  const riskResumeLine = buildRuleCondition("riskAppetite", ">", riskResume);

  const rulesByArea: Record<DecisionArea, Omit<BoundedDecisionRule, "pauseTrigger" | "resumeTrigger" | "flipConditions" | "latency">> = {
    hiring: {
      area: "hiring",
      recommendation: isExpansion
        ? "Hire selectively, for roles tied to revenue or reliability."
        : "Only backfills and critical hires.",
      doNow: isExpansion
        ? ["Approve roles tied to revenue or reliability one at a time, and hold everything else."]
        : ["Only replace people who leave, and hire for roles you can't deliver without."],
      avoidNow: isExpansion
        ? ["Don't open roles that aren't tied to revenue or reliability."]
        : ["Don't add roles for capacity you might need, or for work that pays back in more than a year."],
      scope: `Applies to all net-new headcount; current funding pressure ${fmt(scores.tightness)} and risk appetite ${fmt(scores.riskAppetite)}.`,
      pause: { verb: "Pause net-new hiring", join: "or", conditions: [tightnessPauseLine, riskPauseLine] },
      resume: { verb: "Restart the held roles", join: "and", conditions: [tightnessResumeLine, riskResumeLine] },
      rationale: "Protect the work already under way, and don't add costs you can't cut later.",
    },
    "product-tempo": {
      area: "product-tempo",
      recommendation: isExpansion
        ? "Speed up product work tied to activation and retention goals."
        : "Keep the current roadmap moving. Slow anything that pays back in more than a year.",
      doNow: isExpansion
        ? ["Ship the product bets that move activation or retention first."]
        : ["Keep the core roadmap on schedule, and ship what customers can use this quarter first."],
      avoidNow: isExpansion
        ? ["Don't commit to scope you can't cut until a shipped milestone shows traction."]
        : ["Don't add roadmap work that pays back in more than a year on weak evidence."],
      scope: "What ships in what order, how big each release is, and how many experiments run at once.",
      pause: {
        verb: "Pause long-payback bets",
        join: "or",
        conditions: [riskPauseLine],
        qualifier: "two weekly readings in a row come in weaker",
      },
      resume: {
        verb: "Restart the paused bets",
        join: "and",
        conditions: [riskResumeLine],
        qualifier: "the weekly reading holds or improves",
      },
      rationale: "Move fast where the evidence is strong, and keep unproven work small enough to drop.",
    },
    "capital-raising": {
      area: "capital-raising",
      recommendation: isExpansion
        ? "If you plan to raise in the next 12 months, start now while terms are good."
        : "If you're raising, start early, and pick terms you can live with over a fast close.",
      doNow: isExpansion
        ? ["If a raise is in your plan, run the process now rather than waiting."]
        : ["If you're planning to raise, get your materials ready now so you decide when to go out."],
      avoidNow: isExpansion
        ? ["Don't wait until you need the money to talk to investors."]
        : ["Don't take worse terms just to close faster."],
      scope: "When to start a raise, how fast to run it, and where to walk away on terms.",
      pause: { verb: "Pause the raise", join: "or", conditions: [riskPauseLine, tightnessPauseLine] },
      resume: { verb: "Restart the full process", join: "and", conditions: [riskResumeLine, tightnessResumeLine] },
      rationale: "Start while conditions are good and you choose the terms; start late and the market does.",
    },
    "burn-discipline": {
      area: "burn-discipline",
      recommendation: `Approve spending only if it pays back inside ${SPENDING_PAYBACK_BAR_MONTHS} months.`,
      doNow: [`Before you approve any optional spend, work out how long it takes to pay back. ${SPENDING_PAYBACK_BAR_MONTHS} months is the bar.`],
      avoidNow: ["Don't sign a multi-quarter commitment without a payback figure."],
      scope: "Hiring, vendor and marketing spend that commits you for more than one quarter.",
      pause: { verb: "Pause new discretionary spend", join: "or", conditions: [tightnessPauseLine] },
      resume: {
        verb: "Restart new spend",
        join: "and",
        conditions: [tightnessResumeLine],
        qualifier: "the payback figures still hold",
      },
      rationale: "Money you don't spend now is money you still have if conditions get worse.",
    },
    "expansion-bets": {
      area: "expansion-bets",
      recommendation: isExpansion
        ? "Start new bets in stages, each with a written stop condition."
        : "Hold off on any new bet you can't undo, and only keep experiments you can stop within a week.",
      doNow: isExpansion
        ? ["Fund each new bet one stage at a time, and write down what would stop it."]
        : ["Keep only the experiments you can stop within a week, each with a review date."],
      avoidNow: isExpansion
        ? ["Don't sign a commitment you can't undo until the previous stage has paid off."]
        : ["Don't start a bet you can't undo until the scores improve."],
      scope: "New market launches, major platform rewrites, and long-cycle initiatives.",
      pause: { verb: "Pause new bets", join: "or", conditions: [riskPauseLine, tightnessPauseLine] },
      resume: { verb: "Restart one stage at a time", join: "and", conditions: [riskResumeLine, tightnessResumeLine] },
      rationale: "Grow new bets as the evidence grows, not ahead of it.",
    },
  };

  return areaOrder.map((area) => withDerivedTriggers(rulesByArea[area], scores));
};

/**
 * Every lever's flip conditions are built from the same `tightnessResume` /
 * `riskResume` pair, so a reader scanning three rows sees the same two numbers
 * three times and reads them as per-lever coincidence rather than one shared
 * corridor. Surface the corridor once, but only when the rules genuinely share
 * it: if the distinct conditions ever stop being fewer than the rules that use
 * them, this returns null rather than overstating the relationship.
 */
export const formatSharedFlipCorridor = (rules: BoundedDecisionRule[]): string | null => {
  const rulesWithConditions = rules.filter((rule) => rule.flipConditions.length > 0);
  if (rulesWithConditions.length < 2) return null;

  const distinct = new Map<string, string>();
  for (const rule of rulesWithConditions) {
    for (const condition of rule.flipConditions) {
      distinct.set(`${condition.metric}${condition.operator}${condition.value}`, condition.label);
    }
  }

  if (distinct.size >= rulesWithConditions.length) return null;

  return [...distinct.values()].join(" · ");
};

export const formatActionStripThresholdText = (rule: Pick<BoundedDecisionRule, "pauseTrigger">) =>
  formatBoundedDecisionThreshold(rule);

export const formatActionStripReversalText = (rule: Pick<BoundedDecisionRule, "resumeTrigger">) =>
  formatBoundedDecisionReverse(rule);

export const startupVariantModes: Array<{ mode: StartupVariantMode; label: string }> = [
  { mode: "seed", label: "Seed" },
  { mode: "series-a", label: "Series A" },
  { mode: "series-b", label: "Series B" },
  { mode: "growth", label: "Growth" },
  { mode: "public", label: "Public" },
  { mode: "bootstrapped", label: "Bootstrapped" },
];

export const buildScopedVariantDecisionAdjustment = ({
  mode,
  thresholds,
  scores,
  runwayMonths,
  runwayBand,
}: Pick<RuleContext, "thresholds" | "scores"> & {
  mode: StartupVariantMode;
  runwayMonths?: number;
  runwayBand?: RunwayBand;
}): ScopedVariantDecisionAdjustment => {
  const resolvedBand = resolveRunwayBand(runwayBand, runwayMonths);
  /*
   * The restart lines a stage's hold lifts on: the same two lines, with the same
   * numbers and wording, the area rules print (`sharedDecisionLines`,
   * `describeRuleCondition`). Series A read "Reverse the hold only after the
   * trigger clears", naming no line and no number, and Series B and Public named
   * "their restart lines" and "the line" without saying where either sat.
   */
  const { tightnessResume, riskResume, tightnessPause, riskPause } = sharedDecisionLines(thresholds);
  /*
   * The pause lines a stage watches, likewise the area rules' own. The stage
   * lines read "tighten if funding pressure moves within 20.0 points of the
   * line", where the 20.0 was today's distance from the change line, so the
   * condition held the moment it was printed, and on a crossed week "moving
   * within" it meant conditions easing. The first of these is the stage's
   * "Pause if" (`applyStageToWeeklyCall`).
   */
  const tightnessPauseLine = describeRuleCondition(buildRuleCondition("tightness", ">", tightnessPause), "pause", scores);
  const riskPauseLine = describeRuleCondition(buildRuleCondition("riskAppetite", "<", riskPause), "pause", scores);
  const tightnessResumeLine = describeRuleCondition(buildRuleCondition("tightness", "<", tightnessResume), "resume", scores);
  const riskResumeLine = describeRuleCondition(buildRuleCondition("riskAppetite", ">", riskResume), "resume", scores);

  const getBaseAdjustment = (): ScopedVariantDecisionAdjustment => {
    if (mode === "seed") {
      return {
        mode,
        label: "Seed",
        description: "Protect runway; keep proving demand in short cycles.",
        doNowAdjustments: [
          "Prioritize experiments that can prove customer pull inside one sprint.",
          "Hire only when a milestone lands or revenue already covers the role.",
        ],
        avoidAdjustments: [
          "Don't make several permanent hires before one milestone lands.",
        ],
        watchAdjustments: [
          withReadingsNow(`Runway: tighten if ${tightnessPauseLine.clause} for 2 readings in a row.`, "or", [tightnessPauseLine]),
        ],
        thresholdEmphasis: "Protect runway first, and fund one proof of demand at a time.",
        reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only after ${tightnessResumeLine.clause} for two readings in a row and one shipped milestone shows traction.`, "or", [tightnessResumeLine]),
      };
    }

    if (mode === "series-a") {
      return {
        mode,
        label: "Series A",
        description: "Grow only as fast as repeatable sales proof allows.",
        doNowAdjustments: [
          "Add sales or product spend only where the numbers you already track are improving.",
        ],
        avoidAdjustments: [
          "Don't run two expansion programs at once; you won't know which one paid back.",
        ],
        watchAdjustments: [
          withReadingsNow(`Payback trigger: revisit the plan if ${riskPauseLine.clause}.`, "or", [riskPauseLine]),
        ],
        /*
         * The Spending bar, not a stage bar of its own: this said "pay back inside
         * 12 months" until 2026-10-07, beside a Spending rule that approves new
         * spend only inside six. A stage adds emphasis; it never relaxes that bar.
         */
        thresholdEmphasis: `Payback first: fund the channels that convert repeatably and pay back inside ${SPENDING_PAYBACK_BAR_MONTHS} months.`,
        reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only after ${riskResumeLine.clause} and conversion holds for two weekly reviews.`, "or", [riskResumeLine]),
      };
    }

    if (mode === "series-b") {
      return {
        mode,
        label: "Series B",
        description: "Protect margin while scaling the few areas that are already efficient.",
        doNowAdjustments: [
          "Approve spend only in areas with a measurable margin or efficiency gain this quarter.",
        ],
        avoidAdjustments: [
          "Don't add fixed cost on the assumption that valuations recover.",
        ],
        watchAdjustments: [
          withReadingsNow(`Leverage trigger: hold expansion if ${tightnessPauseLine.clause}.`, "or", [tightnessPauseLine]),
        ],
        thresholdEmphasis: "Efficiency first: show the margin gain before adding headcount.",
        reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only when, in the same week, ${tightnessResumeLine.clause} and ${riskResumeLine.clause}.`, "and", [tightnessResumeLine, riskResumeLine]),
      };
    }

    if (mode === "growth") {
      return {
        mode,
        label: "Growth",
        description: "Scale the channels and platform work that hold their unit economics.",
        doNowAdjustments: [
          "Put growth spend only into channels whose customer acquisition cost pays back inside the planning window.",
        ],
        avoidAdjustments: [
          "Don't grow revenue faster than support and margin can carry it.",
        ],
        watchAdjustments: [
          withReadingsNow(`Growth trigger: re-sequence expansion if ${riskPauseLine.clause}.`, "or", [riskPauseLine]),
        ],
        thresholdEmphasis: "Prove customer acquisition cost payback, retention and support capacity before adding fixed cost.",
        reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only after ${riskResumeLine.clause} and conversion improves, both for two weekly readings.`, "or", [riskResumeLine]),
      };
    }

    if (mode === "public") {
      return {
        mode,
        label: "Public",
        description: "Protect earnings and deliver the guidance you gave.",
        doNowAdjustments: [
          "Put capital into the initiatives with margin and cash flow inside the year first.",
        ],
        avoidAdjustments: [
          "Don't fund programs that only meet guidance if the market re-rates.",
        ],
        watchAdjustments: [
          withReadingsNow(`Guidance trigger: tighten discretionary spend if ${tightnessPauseLine.clause}.`, "or", [tightnessPauseLine]),
        ],
        thresholdEmphasis: "Earnings durability first: cash conversion and hitting guidance before growth.",
        reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only when ${tightnessResumeLine.clause} and confidence in your earnings guidance improves with it.`, "or", [tightnessResumeLine]),
      };
    }

    return {
      mode,
      label: "Bootstrapped",
      description: "Keep cash in the bank and let customer value compound.",
      doNowAdjustments: [
        // The Spending bar again; "inside the year" read as a 12-month bar until 2026-10-07.
        `Fund growth from revenue, and only where the cash comes back inside ${SPENDING_PAYBACK_BAR_MONTHS} months.`,
        "Make investments in stages you can pause without breaking operations.",
      ],
      avoidAdjustments: [
        "Don't start anything that needs outside money to finish.",
      ],
      watchAdjustments: [
        withReadingsNow(`Cash trigger: tighten spend if ${tightnessPauseLine.clause} or ${riskPauseLine.clause}.`, "or", [tightnessPauseLine, riskPauseLine]),
      ],
      thresholdEmphasis: "Cash first: pick commitments you can reverse over growth that just looks good.",
      reversalTriggerDiscipline: withReadingsNow(`Reverse the hold only after ${tightnessResumeLine.clause}, ${riskResumeLine.clause}, and cash payback holds for two weekly readings in a row.`, "and", [tightnessResumeLine, riskResumeLine]),
    };
  };

  const base = getBaseAdjustment();
  return scaleAdjustmentToRunway(base, resolvedBand);
};

/*
 * Runway is the second axis. Stage says what kind of company is reading the
 * rule; runway says how long it can be wrong. The bands below 12 months put a
 * cash gate in front of every stage rule, because a company with four months
 * of cash does not get to act on an expansion call however clear the macro
 * read is. Above 24 months the corridor still binds, but the cushion buys a
 * counter-cyclical move the stage rule alone would not offer.
 *
 * Each slot keeps its sentence type: a do-now is an action, a watch line is
 * the condition that pauses it, and the reversal names the milestone that
 * lifts it — a cash figure, not a macro read, because cash is what put the
 * gate there.
 *
 * The under-six gate lifts at six months, the band's own boundary, where the
 * tight band's payback gate takes over. It said nine until 2026-11-04, but no
 * band holds a reader to that: at 6.5 months they were already in the tight band
 * with the hold gone, whatever this sentence had promised.
 *
 * A bootstrapped company has no round to sign. It was told the gate lifts when
 * "the round is signed" or "bridge financing is banked", in the same list as
 * "Don't start anything that needs outside money to finish", until 2026-11-04.
 */
const scaleAdjustmentToRunway = (
  base: ScopedVariantDecisionAdjustment,
  band: RunwayBand | null,
): ScopedVariantDecisionAdjustment => {
  if (!band || band === "balanced") {
    return base;
  }
  const runwayLabel = `${runwayBandLabel(band)} runway`;
  const selfFunded = base.mode === "bootstrapped";

  if (band === "critical") {
    return {
      ...base,
      runwayBand: band,
      runwayLabel,
      description: `${base.description} Under six months of cash, keeping cash overrides this week's guidance.`,
      doNowAdjustments: [
        "Freeze non-revenue hires, and write down the payback of every discretionary commitment before anyone signs it.",
        "Bring cash forward where you can: annual-upfront terms, earlier invoicing.",
        ...base.doNowAdjustments,
      ],
      avoidAdjustments: [
        "Avoid commitments or hires that need follow-on financing to finish.",
        ...base.avoidAdjustments,
      ],
      watchAdjustments: [
        "Cash gate: under six months of runway, hold every new commitment regardless of this week's guidance.",
        ...base.watchAdjustments,
      ],
      thresholdEmphasis: "Runway is what limits you this week, not the guidance. The pause and restart lines apply again once cash clears six months.",
      reversalTriggerDiscipline: selfFunded
        ? "Reverse the freeze only after runway extends past six months on cash the business has collected."
        : "Reverse the freeze only after runway extends past six months or bridge financing is banked.",
    };
  }

  if (band === "tight") {
    return {
      ...base,
      runwayBand: band,
      runwayLabel,
      doNowAdjustments: [
        `Require a cash payback case inside ${TIGHT_RUNWAY_PAYBACK_BAR_MONTHS} months on every new hire and growth campaign.`,
        selfFunded
          ? "Line up what customers can pay early, through annual-upfront terms and earlier invoicing, before you need it."
          : "If you plan to raise, start planning now; a year of cash leaves room for one process, not two.",
        ...base.doNowAdjustments,
      ],
      watchAdjustments: [
        "Cash gate: pause unbudgeted initiatives if net burn grows faster than gross margin.",
        ...base.watchAdjustments,
      ],
      thresholdEmphasis: `Tight runway: every stage rule below now needs a payback inside ${TIGHT_RUNWAY_PAYBACK_BAR_MONTHS} months first. ${base.thresholdEmphasis}`,
      reversalTriggerDiscipline: selfFunded
        ? "Lift the payback gate once runway clears twelve months; until then the stage rule's own resume condition still applies."
        : "Lift the payback gate once runway clears twelve months or the round is signed; until then the stage rule's own resume condition still applies.",
    };
  }

  return {
    ...base,
    runwayBand: band,
    runwayLabel,
    doNowAdjustments: [
      "Use the cushion: recruit senior talent and renegotiate vendor terms now.",
      ...base.doNowAdjustments,
    ],
    avoidAdjustments: [
      "Don't let the cushion lower the payback bar; a bet made against the cycle is still priced like any other.",
      ...base.avoidAdjustments,
    ],
    thresholdEmphasis: `Abundant runway: you can move against the cycle, at the same payback bar. ${base.thresholdEmphasis}`,
  };
};
