/**
 * Decision Shield configuration for verdicts, guardrails, and display labels.
 * Keeps data-driven policy separate from evaluation logic.
 */
import type { DecisionAction, DecisionVerdict } from "./decisionShield";
import type { RegimeKey } from "./regimeEngine";
import type { DecisionArea } from "./report/boundedDecisionRules";

export const DECISION_VERDICT_MATRIX: Record<
  DecisionAction,
  Record<RegimeKey, DecisionVerdict>
> = {
  HIRE: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  REWRITE: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "SAFE",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  LAUNCH: {
    SCARCITY: "RISKY",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  DISCOUNT: {
    SCARCITY: "RISKY",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  EXPAND: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  ACQUIRE: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  DIVEST: {
    SCARCITY: "SAFE",
    DEFENSIVE: "SAFE",
    VOLATILE: "RISKY",
    EXPANSION: "RISKY",
  },
  INFRA_SPEND: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  REGIONAL_EXPANSION: {
    SCARCITY: "DANGEROUS",
    DEFENSIVE: "RISKY",
    VOLATILE: "RISKY",
    EXPANSION: "SAFE",
  },
  RESTRUCTURE: {
    SCARCITY: "SAFE",
    DEFENSIVE: "SAFE",
    VOLATILE: "RISKY",
    EXPANSION: "RISKY",
  },
};

/**
 * What a verdict reads as on screen and in a paste (2026-12-22). The codes stay SAFE, RISKY
 * and DANGEROUS for the API, the CLI and stored decisions; a founder checking one hire read
 * "Dangerous · Category: HIRING", an alarm where the page above it said "On hold".
 */
export const DECISION_VERDICT_LABELS: Record<DecisionVerdict, string> = {
  SAFE: "Fits this week",
  RISKY: "Go ahead with limits",
  DANGEROUS: "Hold this week",
};

/** The area of the weekly guidance a move falls under, whose published lines it waits on. Null where no area covers it. */
export const DECISION_ACTION_AREA: Record<DecisionAction, DecisionArea | null> = {
  HIRE: "hiring",
  REWRITE: "product-tempo",
  LAUNCH: "expansion-bets",
  DISCOUNT: null,
  EXPAND: "expansion-bets",
  ACQUIRE: "expansion-bets",
  DIVEST: null,
  INFRA_SPEND: "burn-discipline",
  REGIONAL_EXPANSION: "expansion-bets",
  RESTRUCTURE: null,
};

export const DECISION_GUARDRAILS: Record<DecisionAction, string> = {
  HIRE: "Hire in 30-day tranches. Each cohort must start paying back within 120 days, in booked revenue or verified cost savings.",
  REWRITE: "Ship rewrite milestones every 45 days and continue only while release throughput trends at least 1.5x above baseline.",
  LAUNCH: "Launch behind staged rollouts (10%→50%→100%) and continue only while churn and revenue per account stay at or above pre-launch trend over the first 60 days.",
  DISCOUNT: "Use discount windows capped at 30 days and pair each concession with annual prepay, multi-year term, or measurable expansion rights.",
  EXPAND: "Expand in waves and hold each wave unless support response times, retention, and margin stay within 5% of baseline for two consecutive monthly reads.",
  ACQUIRE: "Advance only with an integration plan that shows a lift in the numbers that lead revenue inside 90 days and a clear payback inside 12 months at current burn.",
  DIVEST: "Name a signed-off owner for each handover and check service every 30 days until revenue retention holds steady.",
  INFRA_SPEND: "Release infrastructure spend in milestones and continue only when unit-cost or response-time gains are visible within the first 90 days.",
  REGIONAL_EXPANSION: "Open regions in pilot mode first; scale only after two consecutive monthly cohorts hit demand, activation, and support readiness thresholds.",
  RESTRUCTURE: "Restructure in phases, and continue only while runway grows by at least a quarter without missing delivery commitments.",
};

export const DECISION_ACTION_LABELS: Record<DecisionAction, string> = {
  HIRE: "Hire",
  REWRITE: "Rewrite",
  LAUNCH: "Launch",
  DISCOUNT: "Discount",
  EXPAND: "Expand",
  ACQUIRE: "Acquire",
  DIVEST: "Divest",
  INFRA_SPEND: "Infra spend",
  REGIONAL_EXPANSION: "Regional expansion",
  RESTRUCTURE: "Restructure",
};
