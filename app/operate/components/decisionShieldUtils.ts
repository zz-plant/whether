import type { RegimeAssessment } from "../../../lib/regimeEngine";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { DECISION_VERDICT_LABELS } from "../../../lib/decisionShieldConfig";
import {
  describePlanCommitment,
  formatDecisionAction,
  type DecisionAction,
  type DecisionCategory,
  type DecisionOutput,
  type LifecycleStage,
  type PlanStressTestResult,
  type PlanComparisonResult,
} from "../../../lib/decisionShield";

export const lifecycleOptions: { value: LifecycleStage; label: string }[] = [
  { value: "DISCOVERY", label: "Discovery" },
  { value: "GROWTH", label: "Growth" },
  { value: "SCALE", label: "Scale" },
  { value: "MATURE", label: "Mature" },
];

export const categoryOptions: { value: DecisionCategory; label: string }[] = [
  { value: "HIRING", label: "Hiring" },
  { value: "ROADMAP", label: "Roadmap" },
  { value: "PRICING", label: "Pricing" },
  { value: "INFRASTRUCTURE", label: "Infrastructure" },
  { value: "M_AND_A", label: "M&A" },
  { value: "GEOGRAPHIC_EXPANSION", label: "Geographic expansion" },
  { value: "RESTRUCTURING", label: "Restructuring" },
];

export const actionOptions: { value: DecisionAction; label: string }[] = [
  { value: "HIRE", label: "Hire" },
  { value: "REWRITE", label: "Rewrite" },
  { value: "LAUNCH", label: "Launch" },
  { value: "DISCOUNT", label: "Discount" },
  { value: "EXPAND", label: "Expand" },
  { value: "ACQUIRE", label: "Acquire" },
  { value: "DIVEST", label: "Divest" },
  { value: "INFRA_SPEND", label: "Infra spend" },
  { value: "REGIONAL_EXPANSION", label: "Regional expansion" },
  { value: "RESTRUCTURE", label: "Restructure" },
];

export const verdictStyles: Record<DecisionOutput["verdict"], string> = {
  SAFE: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
  RISKY: "border-amber-400/40 bg-amber-500/10 text-amber-200",
  DANGEROUS: "border-rose-400/40 bg-rose-500/10 text-rose-200",
};

export const formatOptionLabel = <T extends string>(
  value: T,
  options: { value: T; label: string }[]
) => options.find((option) => option.value === value)?.label ?? value;


/** How to do the move if it goes ahead anyway. It was printed as "Pause if", which it is not. */
export const GUARDRAIL_LABEL = "If you go ahead";
/** The published lines the move waits on. */
export const WAITS_ON_LABEL = "What would change this";

type BuildShareTextOptions = {
  planMode?: "dropdown" | "natural_language" | "compare";
  planText?: string;
  planBText?: string;
  stressTestResult?: PlanStressTestResult;
  comparisonResult?: PlanComparisonResult;
  businessModel?: "VC_BACKED" | "BOOTSTRAPPED";
  grossMarginPct?: number;
};

const comparedPlanLines = (plan: PlanStressTestResult) =>
  plan.verdict === null
    ? ["- Decision verdict: Not graded", `- ${plan.headline}`]
    : [`- Decision verdict: ${DECISION_VERDICT_LABELS[plan.verdict]}`, `- ${GUARDRAIL_LABEL}: ${plan.boundedGuardrail}`];

export const buildShareText = (
  assessment: RegimeAssessment,
  lifecycle: LifecycleStage,
  category: DecisionCategory,
  action: DecisionAction,
  output: DecisionOutput,
  options?: BuildShareTextOptions
) => {
  if (options?.planMode === "natural_language" && options.planText?.trim() && options.stressTestResult) {
    const res = options.stressTestResult;
    const modelLine = options.businessModel === "BOOTSTRAPPED"
      ? `Model: Bootstrapped${options.grossMarginPct !== undefined ? ` (${options.grossMarginPct}% gross margin)` : ""}`
      : "Model: VC-Backed";

    const lines = [
      "Decision Shield — Plan Stress Test",
      `This week's conditions: ${getRegimePublicLabel(assessment.regime)}`,
      modelLine,
      `Lifecycle: ${formatOptionLabel(lifecycle, lifecycleOptions)}`,
      "",
      `Plan: "${options.planText.trim()}"`,
      `Decision verdict: ${res.verdict ? DECISION_VERDICT_LABELS[res.verdict] : "Not graded"}`,
      `Summary: ${res.headline}`,
      ...(res.commitments.length > 1
        ? ["", "Commitments in this plan:", ...res.commitments.map((commitment) => `- ${describePlanCommitment(commitment, (verdict) => DECISION_VERDICT_LABELS[verdict].toLowerCase())}`)]
        : []),
    ];
    if (res.verdict === null) return [...lines, ...(res.commitments.length > 1 ? [""] : []), res.nextStep].join("\n");

    lines.push(
      ...(res.sizingNote ? ["", `Sizing: ${res.sizingNote}`] : []),
      ...(res.fragileAssumptions.length > 0
        ? ["", "What this plan assumes:", ...res.fragileAssumptions.map((a) => `- ${a}`)]
        : []),
      "",
      `${GUARDRAIL_LABEL}: ${res.boundedGuardrail}`,
      ...(res.reversibleAlternative ? [`A more reversible version: ${res.reversibleAlternative}`] : []),
      `${WAITS_ON_LABEL}: ${res.reversalTrigger}`,
    );

    return lines.join("\n");
  }

  if (options?.planMode === "compare" && options.planText?.trim() && options.planBText?.trim() && options.comparisonResult) {
    const cmp = options.comparisonResult;
    const lines = [
      "Decision Shield — Plan Comparison",
      `This week's conditions: ${getRegimePublicLabel(assessment.regime)}`,
      `Recommendation: ${cmp.comparativeRecommendation}`,
      "",
      `Plan A: "${options.planText.trim()}"`,
      ...comparedPlanLines(cmp.planA),
      "",
      `Plan B: "${options.planBText.trim()}"`,
      ...comparedPlanLines(cmp.planB),
    ];

    return lines.join("\n");
  }

  const lines = [
    "Decision Shield — Whether Weekly Brief",
    `This week's conditions: ${getRegimePublicLabel(assessment.regime)}`,
    `Lifecycle: ${formatOptionLabel(lifecycle, lifecycleOptions)}`,
    `Category: ${formatOptionLabel(category, categoryOptions)}`,
    `Action: ${formatDecisionAction(action)}`,
    `Decision verdict: ${DECISION_VERDICT_LABELS[output.verdict]}`,
    "",
    `Summary: ${output.summary}`,
    "",
    "Evidence:",
    ...output.bullets.map((bullet) => `- ${bullet}`),
    "",
    `${GUARDRAIL_LABEL}: ${output.guardrail}`,
    `${WAITS_ON_LABEL}: ${output.reversalTrigger}`,
  ];

  return lines.join("\n");
};

export const parseParam = <T extends string>(
  value: string | null,
  options: { value: T; label: string }[]
): T | null => options.find((option) => option.value === value)?.value ?? null;
