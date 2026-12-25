/**
 * Decision Shield configuration for verdicts, guardrails, and display labels.
 * Keeps data-driven policy separate from evaluation logic.
 */
import type { DecisionAction, DecisionVerdict } from "./decisionShield";
import type { RegimeKey } from "./regimeEngine";
import type { DecisionArea } from "./report/decisions/boundedDecisionRules";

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
  REWRITE: "Ship rewrite milestones every 45 days. Keep going only while release throughput trends at least 1.5x above baseline.",
  LAUNCH: "Roll out in stages (10%→50%→100%). Stop if churn or revenue per account gets worse than its pre-launch trend in the first 60 days.",
  DISCOUNT: "Cap discount windows at 30 days and get something back each time: annual prepay, a multi-year term or measurable expansion rights.",
  EXPAND: "Expand in waves. Hold the next one until support response times, retention and margin have stayed within 5% of baseline for two monthly reads in a row.",
  ACQUIRE: "Don't go ahead without an integration plan that shows a lift in the numbers that lead revenue inside 90 days and a clear payback inside 12 months at current burn.",
  DIVEST: "Name a signed-off owner for each handover and check service every 30 days until revenue retention holds steady.",
  INFRA_SPEND: "Release infrastructure spend in milestones. If neither unit cost nor response time has visibly improved within the first 90 days, stop.",
  REGIONAL_EXPANSION: "Pilot each region first. Scale it once two monthly cohorts in a row hit the demand, activation and support readiness thresholds.",
  RESTRUCTURE: "Restructure in phases. Move to the next one only if runway is growing by at least a quarter and you haven't missed delivery commitments.",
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

/**
 * The terms that let a plan through a week that holds or limits it, as they print in "What would
 * change this", and the limit on a plan already on them (2026-12-23). `lib/planTerms.ts` has to
 * read each of these in a plan, or the box would refuse its own suggestion.
 */
type WayIn = { terms: string; limit: string };

const BREAK_CLAUSE: WayIn = {
  terms: "a break clause after 90 days",
  limit: "Write down the result you need by day 90, and use the break clause if you don't have it.",
};

const MONTH_TO_MONTH: WayIn = {
  terms: "a month-to-month deal",
  limit: "Before you pay for another month, check it's still worth the money.",
};

export const DECISION_WAY_IN: Record<DecisionAction | "VENDOR_DEAL", WayIn | null> = {
  HIRE: {
    terms: "a contract that ends on a set date",
    limit: "Put the end date in the contract, and decide before then whether the role stays.",
  },
  REWRITE: {
    terms: "doing it in 2-week slices you can stop after",
    limit: "Ship something at the end of each slice. If one doesn't ship, stop there.",
  },
  INFRA_SPEND: MONTH_TO_MONTH,
  VENDOR_DEAL: MONTH_TO_MONTH,
  DISCOUNT: { terms: "a full year paid up front", limit: "Give the discount only once the year is paid." },
  LAUNCH: BREAK_CLAUSE,
  EXPAND: BREAK_CLAUSE,
  ACQUIRE: BREAK_CLAUSE,
  REGIONAL_EXPANSION: BREAK_CLAUSE,
  DIVEST: null,
  RESTRUCTURE: null,
};
