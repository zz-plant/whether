import type { DecisionAssumptionSnapshot } from "../../decisionMemory";
import { STORAGE_KEYS } from "../../storage/keys";
import type { DecisionArea } from "./boundedDecisionRules";
import { assessDecisionStaleness, type CurrentStalenessConditions, type StalenessVerdict } from "./decisionStaleness";

export const LOCAL_TRACKED_DECISIONS_KEY = STORAGE_KEYS.trackedDecisions;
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

/**
 * Browser-only storage, guarded so a server render (or a browser with storage
 * disabled) reads as no decisions rather than throwing.
 */
const trackedDecisionStorage = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
};

/** The decisions this browser is tracking, newest first. Empty off the client. */
export const readTrackedDecisions = (): TrackedLocalDecision[] => {
  const storage = trackedDecisionStorage();
  if (!storage) return [];
  try {
    return parseTrackedDecisions(storage.getItem(LOCAL_TRACKED_DECISIONS_KEY));
  } catch {
    return [];
  }
};

const writeTrackedDecisions = (decisions: readonly TrackedLocalDecision[]): void => {
  const storage = trackedDecisionStorage();
  if (!storage) return;
  try {
    storage.setItem(LOCAL_TRACKED_DECISIONS_KEY, JSON.stringify(decisions));
    window.dispatchEvent(new Event(LOCAL_TRACKED_DECISIONS_EVENT));
  } catch {
    // Storage unavailable; browser-only tracking skips silently.
  }
};

/** Saves one decision, replacing an entry with the same id and keeping the newest 25. */
export const saveTrackedLocalDecision = (decision: TrackedLocalDecision): void => {
  writeTrackedDecisions(
    [decision, ...readTrackedDecisions().filter((item) => item.id !== decision.id)].slice(0, 25),
  );
};

export const removeTrackedLocalDecision = (id: string): void => {
  writeTrackedDecisions(readTrackedDecisions().filter((item) => item.id !== id));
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

/**
 * Summarizes evaluated tracked decisions using the canonical verdict vocabulary
 * (`RECONSIDER`, `WATCH`, `No change`), avoiding invented synonyms like "needs attention".
 */
export const summarizeTrackedDecisions = (
  evaluated: readonly EvaluatedTrackedDecision[],
): string => {
  const reconsiderCount = evaluated.filter((item) => item.verdict === "RECONSIDER").length;
  const watchCount = evaluated.filter((item) => item.verdict === "WATCH").length;

  if (reconsiderCount > 0 && watchCount > 0) {
    return `${reconsiderCount} to reconsider, ${watchCount} to watch`;
  }
  if (reconsiderCount > 0) {
    return `${reconsiderCount} ${reconsiderCount === 1 ? "decision" : "decisions"} to reconsider`;
  }
  if (watchCount > 0) {
    return `${watchCount} ${watchCount === 1 ? "decision" : "decisions"} to watch`;
  }
  return evaluated.length === 1
    ? "1 tracked decision — no change"
    : `All ${evaluated.length} tracked decisions — no change`;
};

export const formatTrackedDecisionsMarkdown = (
  evaluated: readonly EvaluatedTrackedDecision[],
  recordDateLabel: string,
): string => {
  const needsAttention = evaluated.filter((item) => item.verdict !== "STAND");
  const standing = evaluated.filter((item) => item.verdict === "STAND");
  const header = `Whether decision check (${recordDateLabel}) — ${summarizeTrackedDecisions(evaluated)}`;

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
