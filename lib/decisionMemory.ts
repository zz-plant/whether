import type { DecisionInput, DecisionOutput } from "./decisionShield";
import type { RegimeAssessment } from "./regimeEngine";

/**
 * "decision" entries come from the Decision Shield — a specific decision run through
 * the verdict engine. "posture-snapshot" entries come from the weekly brief, which
 * logs the standing operating call and has no decision triple or verdict to record.
 */
type DecisionMemoryEntryKind = "decision" | "posture-snapshot";

/**
 * The conditions that had to be true for a recorded decision to keep making
 * sense. Captured at write time so a later week can compare current conditions
 * against the decision's own assumptions instead of against today's posture.
 */
type CompanyAssumptionInputs = {
  /** Minimum runway (in months) the decision assumed. */
  runwayFloorMonths?: number;
  /** Assumed monthly net burn in USD when the decision was approved. */
  monthlyBurnUsd?: number;
  /** Maximum payback window (in months) the decision required. */
  paybackCapMonths?: number;
  /** Optional target fundraising quarter, e.g. "2027-Q2". */
  targetRaiseQuarter?: string;
  /** Monthly cost of the commitment being tracked, in USD. */
  decisionCostMonthlyUsd?: number;
};

export type DecisionAssumptionSnapshot = {
  /** Funding pressure reading when the decision was recorded. */
  tightness: number;
  /** Risk appetite reading when the decision was recorded. */
  riskAppetite: number;
  /** Tightness regime boundary in force at record time. */
  tightnessThreshold: number;
  /** Risk appetite regime boundary in force at record time. */
  riskAppetiteThreshold: number;
  /** Optional explicit assumption band labels, e.g. capital availability / demand. */
  assumptionLabels?: string[];
} & CompanyAssumptionInputs;

export type DecisionDepartment =
  | "Engineering"
  | "Sales"
  | "Product"
  | "Finance"
  | "Executive"
  | "Operations";

export type DecisionMemoryEntry = {
  id: string;
  createdAt: string;
  /** Absent on entries written before snapshots existed; treat as "decision". */
  kind?: DecisionMemoryEntryKind;
  department?: DecisionDepartment;
  owner?: string;
  context: {
    clientId: string;
    teamId?: string;
    recordDate: string;
  };
  /** Absent on posture snapshots. */
  decision?: DecisionInput;
  outcome: Pick<DecisionOutput, "summary" | "guardrail" | "reversalTrigger"> & {
    /** Absent on posture snapshots — nothing was run through the verdict engine. */
    verdict?: DecisionOutput["verdict"];
  };
  regime: {
    /** A `RegimeKey` on entries this build wrote; any string on older ones. */
    label: string;
    /** Snapshots carry only the scores the weekly brief actually holds. */
    scores: Partial<RegimeAssessment["scores"]> & { boldnessScore?: number };
    thresholds?: RegimeAssessment["thresholds"];
  };
  sources: string[];
  /** Conditions that had to hold for this decision to make sense. Absent on legacy entries. */
  assumptions?: DecisionAssumptionSnapshot;
  /** The idempotency key the write carried; a retry or replay is deduped on it. Absent on legacy entries. */
  writeId?: string;
};
