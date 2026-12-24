/**
 * What a reading does to an area's rule: which side of it the scores meet, and which areas
 * another reading would move. Out of `ruleRegions.ts` (2026-12-22), so the homepage's weather
 * map can judge a point while a reader drags it with the predicates the server judged this
 * week's reading with, and without shipping the module that builds the regions.
 */
import {
  decisionAreaLabel,
  decisionAreaOrder,
  isRuleConditionMet,
  type DecisionArea,
  type RuleCondition,
} from "./boundedDecisionRules";

export type Scores = { tightness: number; riskAppetite: number };

/** One side of a rule, as the rule stores it (`BoundedDecisionRule.pause` is assignable). */
export type RuleClause = {
  conditions: readonly RuleCondition[];
  /** A pause fires on any line ("or"); a restart needs every line ("and"). */
  join: "or" | "and";
  /** A condition no score measures ("two weekly readings in a row come in weaker"). */
  qualifier?: string;
};

export type AreaRule = { area: DecisionArea; pause: RuleClause; resume: RuleClause };

/** Where a reading sits against one area's rule. */
export type RegionState = "pause" | "restart" | "between";

/* The pause by the predicate every area surface uses: any line met, as `anyPauseLineMet`
   (lib/report/data/reportEvidence.ts) reads it, through the same `isRuleConditionMet`. It is not
   imported from there, because client islands read this module and the evidence builder
   would bring the engine with it. A clause stored as "and" needs every
   line, as its sentence says. */
export const pauseMet = (rule: AreaRule, scores: Scores) =>
  rule.pause.conditions.length > 0 &&
  (rule.pause.join === "and"
    ? rule.pause.conditions.every((condition) => isRuleConditionMet(condition, scores[condition.metric]))
    : rule.pause.conditions.some((condition) => isRuleConditionMet(condition, scores[condition.metric])));

const restartMet = (rule: AreaRule, scores: Scores) =>
  rule.resume.conditions.length > 0 &&
  (rule.resume.join === "or"
    ? rule.resume.conditions.some((condition) => isRuleConditionMet(condition, scores[condition.metric]))
    : rule.resume.conditions.every((condition) => isRuleConditionMet(condition, scores[condition.metric])));

export const regionAt = (rule: AreaRule, scores: Scores): RegionState =>
  pauseMet(rule, scores) ? "pause" : restartMet(rule, scores) ? "restart" : "between";

const listFormat = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });
export const listAreas = (areas: readonly DecisionArea[]) => listFormat.format(areas.map(decisionAreaLabel));

type AreaChanges = { pauses: DecisionArea[]; restarts: DecisionArea[] };

/**
 * Which areas another reading would move, each by the one side that can change it
 * (2026-11-03): an area paused at this week's reading restarts once its restart
 * condition holds, and any other area pauses once a pause line is met. A paused area
 * that leaves its pause lines short of restarting stays on hold: between the two,
 * nothing changes. In the areas' own order.
 */
export const areaChangesAt = (rules: readonly AreaRule[], published: Scores, other: Scores): AreaChanges => {
  const ordered = decisionAreaOrder.flatMap((area) => rules.filter((rule) => rule.area === area));
  return {
    pauses: ordered.filter((rule) => !pauseMet(rule, published) && pauseMet(rule, other)).map((rule) => rule.area),
    restarts: ordered.filter((rule) => pauseMet(rule, published) && restartMet(rule, other)).map((rule) => rule.area),
  };
};

/**
 * The answer, first: "Hiring, Fundraising and New bets would restart", "Roadmap would
 * pause", "No area would pause or restart". Without the full stop, so a caller can end it.
 */
export const describeAreaChanges = ({ pauses, restarts }: AreaChanges): string => {
  const restart = restarts.length > 0 ? `${listAreas(restarts)} would restart` : null;
  const pause = pauses.length > 0 ? `${listAreas(pauses)} would pause` : null;
  if (restart && pause) return `${restart} and ${pause}`;
  return restart ?? pause ?? "No area would pause or restart";
};
