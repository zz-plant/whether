import type { RuleCondition } from "../../lib/report/decisions/boundedDecisionRules";
import { formatPointsToLine, resolveLineState, type RuleThresholdDistance } from "../../lib/report/decisions/operatingCalls";
import { LineStateBadge } from "./ui/conceptIcons";

/**
 * One side of a bounded rule as its numeric lines, with the distance to the
 * nearest one. The sentence prints only for a rule that carries no line, so a
 * table of rules reads as numbers and never as five paraphrases of one corridor.
 */
export const RuleLines = ({
  conditions,
  fallback,
  nearest,
  kind,
  qualifier,
}: {
  conditions: readonly RuleCondition[];
  fallback: string;
  nearest?: RuleThresholdDistance;
  kind: "pause" | "resume";
  /**
   * The rule's non-numeric condition, if it has one. It is part of the rule —
   * "or two consecutive weaker weekly reads print" is a second way the pause
   * fires — so a table that drops it states a weaker rule than the sentence.
   */
  qualifier?: string;
}) => {
  if (conditions.length === 0) {
    return <span className="text-slate-300">{fallback}</span>;
  }
  return (
    <span className="flex flex-col gap-0.5">
      {conditions.map((condition) => {
        const isNearest = nearest && nearest.metric === condition.metric && nearest.value === condition.value;
        /* The distance as the state badge where the line has a state — a pause
           line crossed, close or clear, a restart line met — and as muted text
           for a restart line still to reach. */
        const state = isNearest ? resolveLineState(nearest.pointsToLine, kind, nearest.satisfied) : undefined;
        const distance = isNearest ? formatPointsToLine(nearest.pointsToLine, kind, nearest.satisfied) : null;
        return (
          <span key={`${condition.metric}-${condition.operator}-${condition.value}`} className="tabular-nums">
            <span className={kind === "pause" ? "text-line-crossed-fg" : "text-line-clear-fg"}>{condition.label}</span>
            {/* A space, not a margin, before the badge: it wraps under the line in
                a narrow cell, and a margin would indent it there. */}
            {distance === null ? null : state ? (
              <>
                {" "}
                <LineStateBadge state={state} className="align-middle">
                  {distance}
                </LineStateBadge>
              </>
            ) : (
              <span className="ml-1.5 text-slate-500">{distance}</span>
            )}
          </span>
        );
      })}
      {/* After the conditions in the source as on screen (2026-11-10): it came first and
          was moved last by `order-last`, so a screen reader heard "or two weekly readings
          in a row come in weaker" before the line it qualifies. */}
      {qualifier ? (
        <span className="text-slate-400">
          {kind === "pause" ? "or " : "and "}
          {qualifier}
        </span>
      ) : null}
    </span>
  );
};
