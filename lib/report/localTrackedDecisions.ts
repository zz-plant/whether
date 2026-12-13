import type { DecisionAssumptionSnapshot } from "../decisionMemory";
import type { DecisionArea } from "./boundedDecisionRules";
import { assessDecisionStaleness, type CurrentStalenessConditions, type StalenessVerdict } from "./decisionStaleness";

export const LOCAL_TRACKED_DECISIONS_KEY = "whether.trackedDecisions.v1";
export const LOCAL_TRACKED_DECISIONS_EVENT = "whether:tracked-decisions-changed";

export type TrackedLocalDecision = {
  id: string;
  title: string;
  area: DecisionArea;
  recordedAt: string;
  recordDate: string;
  monthlyCostUsd?: number;
  assumptions: DecisionAssumptionSnapshot;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isAssumptions = (value: unknown): value is DecisionAssumptionSnapshot =>
  isRecord(value) &&
  typeof value.tightness === "number" &&
  typeof value.riskAppetite === "number" &&
  typeof value.tightnessThreshold === "number" &&
  typeof value.riskAppetiteThreshold === "number";

const isTrackedDecision = (value: unknown): value is TrackedLocalDecision =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.title === "string" &&
  typeof value.area === "string" &&
  typeof value.recordedAt === "string" &&
  typeof value.recordDate === "string" &&
  isAssumptions(value.assumptions);

export const parseTrackedDecisions = (raw: string | null): TrackedLocalDecision[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isTrackedDecision).slice(0, 25);
  } catch {
    return [];
  }
};

type EvaluatedTrackedDecision = {
  decision: TrackedLocalDecision;
  verdict: StalenessVerdict;
  why: string;
  details: string[];
};

const VERDICT_RANK: Record<StalenessVerdict, number> = {
  RECONSIDER: 0,
  WATCH: 1,
  STAND: 2,
};

export const evaluateTrackedDecisions = (
  decisions: readonly TrackedLocalDecision[],
  current: CurrentStalenessConditions,
): EvaluatedTrackedDecision[] =>
  decisions
    .map((decision) => {
      const staleness = assessDecisionStaleness(decision.assumptions, current);
      return {
        decision,
        verdict: staleness.verdict,
        why: staleness.why,
        details: staleness.moved.map((item) => item.detail),
      };
    })
    .sort((left, right) => VERDICT_RANK[left.verdict] - VERDICT_RANK[right.verdict]);

export const formatTrackedDecisionsMarkdown = (
  evaluated: readonly EvaluatedTrackedDecision[],
  recordDateLabel: string,
): string => {
  const needsAttention = evaluated.filter((item) => item.verdict !== "STAND");
  const standing = evaluated.filter((item) => item.verdict === "STAND");
  const header =
    needsAttention.length > 0
      ? `Whether decision check (${recordDateLabel}) — ${needsAttention.length} ${needsAttention.length === 1 ? "decision needs" : "decisions need"} attention`
      : `Whether decision check (${recordDateLabel}) — all ${evaluated.length} tracked ${evaluated.length === 1 ? "decision stands" : "decisions stand"}`;

  const lines: string[] = [header, ""];

  for (const item of needsAttention) {
    lines.push(`- ${item.decision.title}: ${item.verdict}`);
    lines.push(`  Why: ${item.details.length > 0 ? item.details.join(" ") : item.why}`);
  }

  if (standing.length > 0) {
    if (needsAttention.length > 0) lines.push("");
    lines.push(`No change: ${standing.map((item) => item.decision.title).join(" · ")}`);
  }

  return lines.join("\n");
};
