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
  /**
   * The owner, when the server could verify the request was made by the client
   * it claims. Only this field may become a `human` actor in an exported
   * record; `owner` above is the caller's unverified claim and is kept for
   * display only. See `lib/export/revisableDelegationRecord.ts`.
   */
  verifiedOwner?: string;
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

type DecisionMemoryPayload = {
  clientId?: string;
  teamId?: string;
  department?: DecisionDepartment;
  owner?: string;
  recordDate: string;
  decision: DecisionInput;
  outcome: Pick<DecisionOutput, "verdict" | "summary" | "guardrail" | "reversalTrigger">;
  assessment: Pick<RegimeAssessment, "regime" | "scores" | "thresholds" | "inputs">;
  /** Optional company-side operating assumptions captured alongside macro scores. */
  companyAssumptions?: CompanyAssumptionInputs;
  /**
   * A stable id for this one decision, so a retried or replayed write is
   * deduped instead of appending the same decision twice. Content-addressed by
   * the client; absent on entries written before it existed.
   */
  writeId?: string;
};

const newEntryId = () =>
  typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}`;

export const buildDecisionMemoryEntry = (payload: DecisionMemoryPayload): DecisionMemoryEntry => {
  const sourceSet = new Set(
    payload.assessment.inputs
      .map((input) => input.sourceUrl)
      .filter((sourceUrl): sourceUrl is string => Boolean(sourceUrl))
  );

  return {
    id: newEntryId(),
    createdAt: new Date().toISOString(),
    kind: "decision",
    department: payload.department,
    owner: payload.owner,
    context: {
      clientId: payload.clientId ?? "anonymous",
      teamId: payload.teamId,
      recordDate: payload.recordDate,
    },
    decision: payload.decision,
    outcome: payload.outcome,
    regime: {
      label: payload.assessment.regime,
      scores: payload.assessment.scores,
      thresholds: payload.assessment.thresholds,
    },
    sources: [...sourceSet],
    assumptions: buildAssumptionSnapshot({
      assessment: payload.assessment,
      companyAssumptions: payload.companyAssumptions,
    }),
    writeId: payload.writeId,
  };
};

const buildAssumptionSnapshot = ({
  assessment,
  companyAssumptions,
}: {
  assessment: Pick<RegimeAssessment, "scores" | "thresholds">;
  companyAssumptions?: CompanyAssumptionInputs;
}): DecisionAssumptionSnapshot => ({
  tightness: assessment.scores.tightness,
  riskAppetite: assessment.scores.riskAppetite,
  tightnessThreshold: assessment.thresholds.tightnessRegime,
  riskAppetiteThreshold: assessment.thresholds.riskAppetiteRegime,
  ...(companyAssumptions?.runwayFloorMonths !== undefined ? { runwayFloorMonths: companyAssumptions.runwayFloorMonths } : {}),
  ...(companyAssumptions?.monthlyBurnUsd !== undefined ? { monthlyBurnUsd: companyAssumptions.monthlyBurnUsd } : {}),
  ...(companyAssumptions?.paybackCapMonths !== undefined ? { paybackCapMonths: companyAssumptions.paybackCapMonths } : {}),
  ...(companyAssumptions?.targetRaiseQuarter !== undefined ? { targetRaiseQuarter: companyAssumptions.targetRaiseQuarter } : {}),
  ...(companyAssumptions?.decisionCostMonthlyUsd !== undefined ? { decisionCostMonthlyUsd: companyAssumptions.decisionCostMonthlyUsd } : {}),
});

const escapeCsvCell = (value: string) => `"${value.replaceAll('"', '""')}"`;

export const toDecisionMemoryCsv = (entries: DecisionMemoryEntry[]) => {
  const header = [
    "id",
    "createdAt",
    "kind",
    "clientId",
    "recordDate",
    "regime",
    "verdict",
    "lifecycle",
    "category",
    "action",
    "summary",
    "guardrail",
    "reversalTrigger",
    "sources",
  ];

  // Posture snapshots have no decision triple and no verdict; those cells stay empty
  // rather than being filled with a fabricated decision.
  const rows = entries.map((entry) => [
    entry.id,
    entry.createdAt,
    entry.kind ?? "decision",
    entry.context.clientId,
    entry.context.recordDate,
    entry.regime.label,
    entry.outcome.verdict ?? "",
    entry.decision?.lifecycle ?? "",
    entry.decision?.category ?? "",
    entry.decision?.action ?? "",
    entry.outcome.summary,
    entry.outcome.guardrail,
    entry.outcome.reversalTrigger,
    entry.sources.join(" | "),
  ]);

  return [header, ...rows].map((row) => row.map((value) => escapeCsvCell(String(value))).join(",")).join("\n");
};

import {
  assessDecisionStaleness,
  type MovedAssumption,
  type StalenessVerdict,
} from "./report/decisions/decisionStaleness";

type DecisionAssumptionVerdict = StalenessVerdict;

type DecisionAssumptionHealthResult = {
  verdict: DecisionAssumptionVerdict;
  reason: string;
  tightnessDelta: number;
  riskAppetiteDelta: number;
  moved?: MovedAssumption[];
};

export const evaluateDecisionAssumptionHealth = ({
  entry,
  currentTightness,
  currentRiskAppetite,
  currentRunwayMonths,
  currentMonthlyBurnUsd,
  currentPaybackMonths,
}: {
  entry: DecisionMemoryEntry;
  currentTightness: number;
  currentRiskAppetite: number;
  currentRunwayMonths?: number;
  currentMonthlyBurnUsd?: number;
  currentPaybackMonths?: number;
}): DecisionAssumptionHealthResult => {
  const assumptions: DecisionAssumptionSnapshot = entry.assumptions ?? {
    tightness: typeof entry.regime.scores.tightness === "number" ? entry.regime.scores.tightness : currentTightness,
    riskAppetite: typeof entry.regime.scores.riskAppetite === "number" ? entry.regime.scores.riskAppetite : currentRiskAppetite,
    tightnessThreshold: entry.regime.thresholds?.tightnessRegime ?? 70,
    riskAppetiteThreshold: entry.regime.thresholds?.riskAppetiteRegime ?? 50,
  };

  const tightnessDelta = currentTightness - assumptions.tightness;
  const riskAppetiteDelta = currentRiskAppetite - assumptions.riskAppetite;

  const staleness = assessDecisionStaleness(assumptions, {
    tightness: currentTightness,
    riskAppetite: currentRiskAppetite,
    runwayMonths: currentRunwayMonths,
    monthlyBurnUsd: currentMonthlyBurnUsd,
    paybackMonths: currentPaybackMonths,
  });

  return {
    verdict: staleness.verdict,
    reason: staleness.why,
    tightnessDelta,
    riskAppetiteDelta,
    moved: staleness.moved,
  };
};

type CohortDecisionAuditResult = {
  stand: DecisionMemoryEntry[];
  watch: Array<{ entry: DecisionMemoryEntry; health: DecisionAssumptionHealthResult }>;
  reconsider: Array<{ entry: DecisionMemoryEntry; health: DecisionAssumptionHealthResult }>;
  totalAudited: number;
};

export const auditCohortDecisions = (
  entries: DecisionMemoryEntry[],
  currentSignals: {
    tightness: number;
    riskAppetite: number;
    runwayMonths?: number;
    monthlyBurnUsd?: number;
    paybackMonths?: number;
  },
): CohortDecisionAuditResult => {
  const stand: DecisionMemoryEntry[] = [];
  const watch: Array<{ entry: DecisionMemoryEntry; health: DecisionAssumptionHealthResult }> = [];
  const reconsider: Array<{ entry: DecisionMemoryEntry; health: DecisionAssumptionHealthResult }> = [];

  for (const entry of entries) {
    const health = evaluateDecisionAssumptionHealth({
      entry,
      currentTightness: currentSignals.tightness,
      currentRiskAppetite: currentSignals.riskAppetite,
      currentRunwayMonths: currentSignals.runwayMonths,
      currentMonthlyBurnUsd: currentSignals.monthlyBurnUsd,
      currentPaybackMonths: currentSignals.paybackMonths,
    });

    if (health.verdict === "RECONSIDER") {
      reconsider.push({ entry, health });
    } else if (health.verdict === "WATCH") {
      watch.push({ entry, health });
    } else {
      stand.push(entry);
    }
  }

  return {
    stand,
    watch,
    reconsider,
    totalAudited: entries.length,
  };
};

/**
 * The payload the plan stress test on the brief sends when the reader clicks
 * "Track in Memory".
 *
 * It used to post `{ kind: "plan-evaluation", planText, verdict, … }`, a shape
 * this API has never accepted, and then reported "Tracked in Memory" without
 * reading the 400. This builds the same `decision` entry the Decision Shield
 * on Planning writes, so the entry lands in the same list with the same
 * assumption snapshot, and the sentence that was tested travels as `context`.
 */

