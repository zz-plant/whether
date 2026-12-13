import type { DecisionAssumptionSnapshot } from "../decisionMemory";

export type StalenessVerdict = "STAND" | "WATCH" | "RECONSIDER";

type StalenessDimension = "capital" | "risk" | "runway" | "burn" | "payback";

export type MovedAssumption = {
  dimension: StalenessDimension;
  label: string;
  detail: string;
};

type DecisionStaleness = {
  verdict: StalenessVerdict;
  moved: MovedAssumption[];
  why: string;
};

export type CurrentStalenessConditions = {
  tightness: number;
  riskAppetite: number;
  /** Current company runway in months, when known. */
  runwayMonths?: number;
  /** Current monthly net burn in USD, when known. */
  monthlyBurnUsd?: number;
  /** Current expected payback in months, when known. */
  paybackMonths?: number;
};

const CAPITAL_LABEL = "Capital conditions";
const RISK_LABEL = "Demand expectations";
const RUNWAY_LABEL = "Runway floor";
const BURN_LABEL = "Monthly burn";
const PAYBACK_LABEL = "Payback window";

/** Net burn drift above 10% over the recorded assumption counts as moved. */
const BURN_DRIFT_TOLERANCE = 1.1;

const formatUsdCompact = (value: number): string => {
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
};

/**
 * Whether a recorded supporting assumption has moved outside the range that
 * held when the decision was recorded.
 *
 * The recorded range is the interval the decision relied on:
 * - capital availability held while tightness stayed at or below the recorded
 *   reading or its regime boundary, whichever is looser;
 * - demand expectations held while risk appetite stayed at or above the
 *   recorded reading or its regime boundary, whichever is tighter;
 * - company assumptions (runway floor, monthly burn, payback cap) hold while
 *   current company figures stay inside the recorded bounds.
 *
 * A reading inside the range is untouched; a reading beyond it in the
 * unfavorable direction is a moved assumption. Improving conditions never
 * count as moved — a stale decision is one whose *support* eroded.
 */
const capitalMoved = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): boolean => current.tightness > Math.max(recorded.tightness, recorded.tightnessThreshold);

const riskMoved = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): boolean => current.riskAppetite < Math.min(recorded.riskAppetite, recorded.riskAppetiteThreshold);

const runwayMoved = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): boolean =>
  typeof recorded.runwayFloorMonths === "number" &&
  Number.isFinite(recorded.runwayFloorMonths) &&
  typeof current.runwayMonths === "number" &&
  Number.isFinite(current.runwayMonths) &&
  current.runwayMonths < recorded.runwayFloorMonths;

const burnMoved = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): boolean =>
  typeof recorded.monthlyBurnUsd === "number" &&
  Number.isFinite(recorded.monthlyBurnUsd) &&
  recorded.monthlyBurnUsd > 0 &&
  typeof current.monthlyBurnUsd === "number" &&
  Number.isFinite(current.monthlyBurnUsd) &&
  current.monthlyBurnUsd > recorded.monthlyBurnUsd * BURN_DRIFT_TOLERANCE;

const paybackMoved = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): boolean =>
  typeof recorded.paybackCapMonths === "number" &&
  Number.isFinite(recorded.paybackCapMonths) &&
  typeof current.paybackMonths === "number" &&
  Number.isFinite(current.paybackMonths) &&
  current.paybackMonths > recorded.paybackCapMonths;

const buildMovedAssumptions = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): MovedAssumption[] => {
  const moved: MovedAssumption[] = [];

  if (capitalMoved(recorded, current)) {
    moved.push({
      dimension: "capital",
      label: CAPITAL_LABEL,
      detail: `Funding pressure rose from ${recorded.tightness} to ${current.tightness} (conditions change at ${recorded.tightnessThreshold}).`,
    });
  }

  if (riskMoved(recorded, current)) {
    moved.push({
      dimension: "risk",
      label: RISK_LABEL,
      detail: `Risk appetite weakened from ${recorded.riskAppetite} to ${current.riskAppetite} (conditions change at ${recorded.riskAppetiteThreshold}).`,
    });
  }

  if (runwayMoved(recorded, current) && recorded.runwayFloorMonths !== undefined && current.runwayMonths !== undefined) {
    moved.push({
      dimension: "runway",
      label: RUNWAY_LABEL,
      detail: `Runway dropped to ${current.runwayMonths.toFixed(1)} mo, below your ${recorded.runwayFloorMonths} mo floor.`,
    });
  }

  if (burnMoved(recorded, current) && recorded.monthlyBurnUsd !== undefined && current.monthlyBurnUsd !== undefined) {
    moved.push({
      dimension: "burn",
      label: BURN_LABEL,
      detail: `Monthly net burn rose from ${formatUsdCompact(recorded.monthlyBurnUsd)} to ${formatUsdCompact(current.monthlyBurnUsd)} (>10% above plan).`,
    });
  }

  if (paybackMoved(recorded, current) && recorded.paybackCapMonths !== undefined && current.paybackMonths !== undefined) {
    moved.push({
      dimension: "payback",
      label: PAYBACK_LABEL,
      detail: `Expected payback stretched to ${current.paybackMonths} mo, past your ${recorded.paybackCapMonths} mo cap.`,
    });
  }

  return moved;
};

const composeWhy = (moved: MovedAssumption[]): string => {
  if (moved.length >= 2) {
    const labels = moved.map((item) => item.label);
    const joined =
      labels.length === 2
        ? `${labels[0]} and ${labels[1]}`
        : `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
    return `${joined} have moved outside the range recorded when this decision was made.`;
  }
  const first = moved[0];
  if (!first) return "A supporting assumption moved outside the range recorded when this decision was made.";
  return `${first.label} moved outside the range recorded when this decision was made.`;
};

/**
 * Verdict rules (bounded):
 *   RECONSIDER  — two or more supporting assumptions moved outside the recorded range
 *   WATCH       — one supporting assumption moved outside the recorded range
 *   STAND       — all supporting assumptions remain inside the recorded range
 */
export const assessDecisionStaleness = (
  recorded: DecisionAssumptionSnapshot,
  current: CurrentStalenessConditions,
): DecisionStaleness => {
  const moved = buildMovedAssumptions(recorded, current);

  const verdict: StalenessVerdict =
    moved.length >= 2 ? "RECONSIDER"
      : moved.length === 1 ? "WATCH"
        : "STAND";

  return {
    verdict,
    moved,
    why: moved.length > 0 ? composeWhy(moved) : "Conditions remain inside the range recorded when this decision was made.",
  };
};

export const stalenessVerdictLabel = (verdict: StalenessVerdict | "no-change"): string => {
  switch (verdict) {
    case "RECONSIDER":
      return "RECONSIDER";
    case "WATCH":
      return "WATCH";
    case "STAND":
    case "no-change":
      return "STAND";
    default:
      return "STAND";
  }
};