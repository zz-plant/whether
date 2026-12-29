import {
  decisionAreaLabel,
  isRuleConditionMet,
  type BoundedDecisionRule,
  type DecisionArea,
  type RuleCondition,
} from "../decisions/boundedDecisionRules";
import { asClause } from "../brief/briefArtifact";
import { describeLineNow, describeRateForLine } from "../scores/scoreCheck";
import { DECISION_CONTRACT_LABELS } from "../wording/reportCopy";
import type { TreasuryYields } from "../../types";
import { AREA_TEST_PLANS } from "./homeSectionModel";
import { buildPlanTestHref } from "../../navigation/planningNavigation";

/**
 * What opens inside an area's row on the brief (2026-12-22): the decision a founder came
 * with, answered where the row is. What not to say yes to, each line that would change the
 * area against this week's score, the market rate that line stands for, and one note to
 * take to a meeting.
 *
 * The row used to jump two screens down to a fold whose first lines were how long past
 * holds lasted, a rule of thumb and an uncited "startup math" figure. The lines themselves
 * were not there: they were in the row the reader had just left.
 *
 * Built on the server from the area's own rule, so the row, this and the note state the
 * same lines. The rates are a live reading's; a rule without them prints its lines alone.
 */
export type AreaDecision = {
  area: DecisionArea;
  /** The other half of the action: "Don't add roles for capacity you might need…". */
  notNow: string | null;
  /** "To restart, both of these:" or "What would pause it:". */
  heading: string;
  lines: { text: string; rate: string | null; met: boolean }[];
  /** A condition with no number, as a sentence: "And the payback figures still hold." */
  also: string | null;
  test: { label: string; href: string } | null;
  answer: { href: string; title: string } | null;
  /** The note a reader pastes into Slack or an agenda; `calibration` goes in after the area's name. */
  note: { title: string; rule: string; body: string };
};

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

const describeHeading = (held: boolean, count: number) => {
  if (held) return count > 1 ? "To restart, both of these:" : "To restart:";
  return count > 1 ? "What would pause it, either one:" : "What would pause it:";
};

export const buildAreaDecision = ({
  rule,
  action,
  held,
  scores,
  yields,
  baseRateLine,
  answer,
  holdLimit,
}: {
  rule: Pick<BoundedDecisionRule, "area" | "avoidNow" | "pause" | "resume">;
  /** The action the row prints. */
  action: string;
  held: boolean;
  scores: Record<RuleCondition["metric"], number>;
  yields: TreasuryYields;
  baseRateLine: number;
  answer?: { href: string; title: string };
  /** What the hold leaves to the reader's own cash, for the note; the row prints it on the page. */
  holdLimit?: string;
}): AreaDecision => {
  const side = held ? rule.resume : rule.pause;
  const lines = side.conditions.map((condition) => ({
    text: describeLineNow(condition, scores[condition.metric], held ? "restart" : "pause"),
    rate: describeRateForLine(condition, { scores, yields, baseRateLine }),
    met: isRuleConditionMet(condition, scores[condition.metric]),
  }));
  const heading = describeHeading(held, lines.length);
  const also = side.qualifier ? `${held ? "And" : "Or"} ${sentence(side.qualifier)}` : null;
  const notNow = rule.avoidNow[0] ?? null;
  const plan = AREA_TEST_PLANS[rule.area];
  const label = decisionAreaLabel(rule.area);
  const bullets = [
    ...(notNow ? [`• ${notNow}`] : []),
    ...lines.map((line) => `• *${held ? DECISION_CONTRACT_LABELS.reversal.resumeWhen : DECISION_CONTRACT_LABELS.threshold.pauseIf}:* ${[line.text, line.rate].filter(Boolean).join(" ")}`),
    ...(also ? [`• ${also}`] : []),
    ...(holdLimit ? [`• ${holdLimit}`] : []),
  ];
  return {
    area: rule.area,
    notNow,
    heading,
    lines,
    also,
    test: plan ? { label: `Check “${plan}” →`, href: buildPlanTestHref(plan) } : null,
    answer: answer ?? null,
    note: {
      title: `${label} this week`,
      rule: asClause(sentence(action)),
      body: `${bullets.join("\n")}\n\n*Full brief:* https://whether.work/?decision=${rule.area}`,
    },
  };
};

/** The note as pasted: "*Hiring this week (Series A · 12–24 months runway): only replace…*". */
export const formatAreaNote = (note: AreaDecision["note"], calibration: string) =>
  `*${note.title}${calibration}: ${note.rule}*\n${note.body}`;
