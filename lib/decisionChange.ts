import type { DecisionAction, DecisionVerdict, VerdictDriver } from "./decisionShield";
import { formatCommitmentUsd } from "./planCommitment";
import type { DecisionArea } from "./report/decisions/boundedDecisionRules";

const AREA_RESTARTS: Record<DecisionArea, string> = {
  hiring: "hiring restarts",
  "product-tempo": "roadmap work restarts",
  "capital-raising": "fundraising restarts",
  "burn-discipline": "spending restarts",
  "expansion-bets": "new bets restart",
};

const upperFirst = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

/**
 * "What would change this": the plan's own terms first, because the reader can change those today,
 * then the week. A plan held on size is told the size that would pass, and then whatever would
 * still hold it at that size, so following the line never ends at the same answer.
 */
export const describeWhatWouldChange = ({
  verdict,
  verdictDriver,
  sizeLimitUsd,
  runwayLineMonths,
  outOfCashOnly,
  action,
  terms,
  undoable,
  heldArea,
}: {
  /** The verdict before the plan was sized, and what decided it. */
  verdict: DecisionVerdict;
  verdictDriver: VerdictDriver;
  /** The first-year cost that would pass, when the plan's size decided it. */
  sizeLimitUsd: number | null;
  runwayLineMonths: number;
  /** No cash decided it, in conditions where the runway line isn't a rule. */
  outOfCashOnly: boolean;
  action: DecisionAction;
  terms: string | null;
  undoable: boolean;
  heldArea: DecisionArea | null;
}): string | null => {
  const wait = `wait until ${heldArea ? AREA_RESTARTS[heldArea] : "conditions ease"}`;
  const size = sizeLimitUsd !== null
    ? `A first-year cost under ${formatCommitmentUsd(sizeLimitUsd)}, a quarter of your cash.`
    : null;
  const besides = (need: string) => `${size} You'd also need ${need}.`;

  if (verdict === "SAFE") return size;
  if (outOfCashOnly) return "Cash in the bank to pay for it, or revenue that covers your spending.";
  if (verdictDriver === "RUNWAY") {
    return size
      ? besides(`${runwayLineMonths} months of runway`)
      : `Getting to ${runwayLineMonths} months of runway. Under that, it's a hold on any terms.`;
  }
  if (undoable) return size ?? `${upperFirst(wait)} and it fits without limits.`;
  if (verdict === "RISKY") {
    if (!terms) return size;
    return size ? besides(terms) : `${upperFirst(terms)}. On those terms it fits this week.`;
  }
  if (size) return besides(terms ? `${terms}, or to ${wait}` : `to ${wait}`);
  const replacing = action === "HIRE" ? " Replacing someone who left is fine now." : "";
  return terms ? `${upperFirst(terms)}, or ${wait}.${replacing}` : `${upperFirst(wait)}.${replacing}`;
};
