import type { ActionStripItem, LineState } from "../../lib/report/decisions/operatingCalls";
import { formatPointsToLine, resolveLineState, selectPauseCondition } from "../../lib/report/decisions/operatingCalls";
import { operatingLeverToDecisionArea } from "../../lib/report/decisions/businessAreaMap";
import { describeSideFromNow, inMetricOrder, type DecisionArea, type RuleCondition } from "../../lib/report/decisions/boundedDecisionRules";
import type { Route } from "../../lib/navigation/routeType";
import { findLeadAnswerForArea } from "../answers/decisionPages";

/**
 * The action strip as area rows, in the shape `AreaTable` draws.
 *
 * Built once here for both surfaces that tabulate the five areas — the plan
 * page's weekly plan and the guardrail tags on /share — so the rule, the pause
 * line and its distance, and the restart line and its distance are the same
 * strings on both, and the /share table can be handed to a client component
 * as plain text. The lines come from the rule's own condition data
 * (`pauseConditions` / `resumeConditions`), never re-parsed from the sentence;
 * a rule with no numeric line prints its sentence in the slot instead.
 *
 * Plain strings on purpose: a row is assignable to `AreaRowData` as it is, and
 * a client component takes the type alone — this module reads the answer
 * pages for the row links, which must not follow it into a client bundle.
 */
type AreaRowText = {
  area: DecisionArea;
  rule: string;
  pause?: { line: string; distance?: string; state?: LineState };
  resume?: { line: string; distance?: string; state?: LineState };
  href?: Route;
  /** What a hold leaves to the reader's own cash (`describeHoldLimit`). */
  holdLimit?: string;
};

/* The page a searcher lands on for this area's question. There is no per-area
   toolkit; the answer page is the surface that opens with the area's own
   reading. The same selector as the homepage's first-visit picker: this took
   the first page of any category whose primary area matched, so the order of
   `content/answers/pages.json` decided it, and raising money and expansion
   linked the climate reads here while the homepage linked the decision
   answers. */
const answerHrefForArea = (area: DecisionArea): Route | undefined => {
  const page = findLeadAnswerForArea(area);
  return page ? `/answers/${page.slug}` : undefined;
};

const joinConditions = (conditions: readonly RuleCondition[], join: "or" | "and", qualifier?: string) => {
  const parts = inMetricOrder(conditions).map((condition) => condition.label);
  if (qualifier) parts.push(qualifier);
  return parts.join(` ${join} `);
};

const distanceTo = (nearest: ActionStripItem["nearestPause"], kind: "pause" | "resume") =>
  nearest ? formatPointsToLine(nearest.pointsToLine, kind, nearest.satisfied) : undefined;

/* The badge's state, from the same distance the words above print. */
const stateOf = (nearest: ActionStripItem["nearestPause"], kind: "pause" | "resume") =>
  nearest ? resolveLineState(nearest.pointsToLine, kind, nearest.satisfied) : undefined;

/**
 * `scores`, where the caller has the reading the strip was measured from, judges the pause
 * by the line the brief's rows use (`selectPauseCondition`: one already crossed, else the
 * nearest). The strip's own `nearestPause` breaks a tie at zero points by the order the rule
 * stores its lines, so at funding pressure 90 and risk appetite 44 Fundraising and New bets,
 * whose risk-appetite line is stored first, read "at the line" with their funding-pressure
 * line crossed, while Hiring, stored the other way round, read "in effect" (2026-11-18).
 *
 * `fromNow` prints each line beside the score it waits on ("Funding pressure below 66
 * (now 90)", `describeSideFromNow`), for a page; a tag to paste keeps the rule's
 * own line, which holds after today's score is gone. No distance then: "24 pts away" beside two
 * scores never said which one, and the line itself now does.
 */
export const buildAreaRows = (
  items: readonly ActionStripItem[],
  scores?: { tightness: number; riskAppetite: number },
  { fromNow = false }: { fromNow?: boolean } = {},
): AreaRowText[] =>
  items.map((item) => {
    const lineFor = (conditions: readonly RuleCondition[], side: "pause" | "resume", qualifier?: string) =>
      fromNow && scores
        ? describeSideFromNow({ conditions, qualifier }, scores, side)
        : joinConditions(conditions, side === "pause" ? "or" : "and", qualifier);
    const area = operatingLeverToDecisionArea[item.lever];
    const pauseConditions = item.pauseConditions ?? [];
    const resumeConditions = item.resumeConditions ?? [];
    const pauseLine = scores && pauseConditions.length > 0 ? selectPauseCondition(pauseConditions, scores) : item.nearestPause;
    return {
      area,
      rule: item.areaActionNow,
      pause: {
        line: pauseConditions.length > 0 ? lineFor(pauseConditions, "pause", item.pauseQualifier) : item.triggerThreshold,
        distance: pauseConditions.length > 0 && !(fromNow && scores) ? distanceTo(pauseLine, "pause") : undefined,
        state: pauseConditions.length > 0 ? stateOf(pauseLine, "pause") : undefined,
      },
      resume: {
        line: resumeConditions.length > 0 ? lineFor(resumeConditions, "resume", item.resumeQualifier) : item.reversalCondition,
        distance: resumeConditions.length > 0 && !(fromNow && scores) ? distanceTo(item.bindingResume, "resume") : undefined,
        state: resumeConditions.length > 0 ? stateOf(item.bindingResume, "resume") : undefined,
      },
      href: answerHrefForArea(area),
      holdLimit: item.holdLimit,
    };
  });
