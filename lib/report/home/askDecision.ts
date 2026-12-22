import {
  companyFinancialProfileFor,
  describePlanCommitment,
  stressTestDecisionPlan,
  type GradedPlan,
  type DecisionVerdict,
} from "../../decisionShield";
import { DECISION_ACTION_AREA, DECISION_VERDICT_LABELS } from "../../decisionShieldConfig";
import type { OperatorProfile } from "../../operatorProfile";
import type { RegimeAssessment } from "../../regimeEngine";
import { REGIME_LABELS } from "../../regimePresentation";
import { decisionAreaLabel, type DecisionArea } from "../boundedDecisionRules";
import type { LineState } from "../operatingCalls";
import { lifecycleStageForOperatorStage, type OperatorStage } from "../operatorStage";

/**
 * "What are you deciding?" on the brief (2026-12-22): a reader types the decision they came
 * with and gets the site's own rules back.
 *
 * Nothing here is new judgement. The words go through the same plan reader and the same
 * verdict table as the stress test on /operate and the `stress_test_plan` tool, and the area,
 * its action and its line are the ones already printed above the box. No model reads the
 * text, and it runs in the reader's browser, so the text goes nowhere.
 */
export type AskedDecision =
  | {
      kind: "graded";
      verdict: DecisionVerdict;
      /** "Hold this week", as every verdict on the site is printed. */
      call: string;
      state: LineState;
      /** What decided it: the conditions, the plan's size, the runway, or that it can be undone. */
      why: string;
      area: DecisionArea | null;
      /** How the figures were read, one line a commitment, so a misread is visible beside its call. */
      reads: string[];
      /** What the size did to the call. Null where the plan named no amount, or where `why` says it. */
      sizing: string | null;
      /** A version that can be undone. Null where the plan already fits. */
      instead: string | null;
    }
  | { kind: "answer"; area: DecisionArea | null; title: string; href: string; nearest: boolean }
  /** A plan that only cuts: the rules limit new commitments. */
  | { kind: "cuts"; area: DecisionArea | null }
  | { kind: "unplaced" };

/** The page a question matches (`matchDecisionPage`), passed in because the answers live with their route. */
type FindAnswer = (text: string) => { slug: string; title: string; mappedDecisionAreas: readonly DecisionArea[] } | undefined;

const VERDICT_STATE: Record<DecisionVerdict, LineState> = { SAFE: "clear", RISKY: "near", DANGEROUS: "crossed" };

const describeWhy = (plan: GradedPlan, regime: RegimeAssessment["regime"]): string => {
  if (plan.verdictDriver === "SIZE") return plan.sizingNote;
  if (plan.verdictDriver === "RUNWAY" && plan.financialImpactSummary) return plan.financialImpactSummary;
  if (plan.verdictDriver === "REVERSIBILITY") return "The plan can be undone, so it fits.";
  return `Conditions are ${REGIME_LABELS[regime]}.`;
};

export const answerAskedDecision = ({
  text,
  assessment,
  profile,
  stage,
  held,
  findAnswer,
}: {
  text: string;
  assessment: RegimeAssessment;
  /** The reader's own figures, kept in their browser: with cash in hand, size counts too. */
  profile: OperatorProfile;
  stage: OperatorStage | null;
  /** The areas on hold this week, as the rows above the box print them. */
  held: readonly DecisionArea[];
  findAnswer: FindAnswer;
}): AskedDecision => {
  const plan = stressTestDecisionPlan(assessment, {
    planText: text,
    lifecycle: stage ? lifecycleStageForOperatorStage(stage, profile.monthlyRevenueUsd) : undefined,
    companyProfile: companyFinancialProfileFor(profile, stage === "bootstrapped" ? "BOOTSTRAPPED" : "VC_BACKED"),
  });
  if (plan.verdict === null) {
    const page = findAnswer(plan.answerTopic ?? text);
    if (!page) return { kind: "unplaced" };
    return { kind: "answer", area: page.mappedDecisionAreas[0] ?? null, title: page.title, href: `/answers/${page.slug}`, nearest: plan.answerTopic !== null };
  }
  if (plan.commitments.every((commitment) => commitment.direction === "REDUCE")) {
    return { kind: "cuts", area: DECISION_ACTION_AREA[plan.detectedAction] };
  }
  const area = DECISION_ACTION_AREA[plan.detectedAction];
  /* The plan test grades a move by the conditions, and an area's hold is by its own lines: in a
     Cloudy week a hire can grade "go ahead with limits" while Hiring is on hold. The rows above
     the box say it is on hold, so the box does too, unless the plan can be undone. */
  const onHold = area !== null && held.includes(area) && plan.verdict !== "DANGEROUS" && plan.verdictDriver !== "REVERSIBILITY";
  const verdict = onHold ? "DANGEROUS" : plan.verdict;
  const several = plan.commitments.length > 1;
  return {
    kind: "graded",
    verdict,
    call: DECISION_VERDICT_LABELS[verdict],
    state: VERDICT_STATE[verdict],
    why: onHold ? `${decisionAreaLabel(area)} is on hold.` : describeWhy(plan, assessment.regime),
    area,
    reads: several
      ? plan.commitments.map((commitment) => describePlanCommitment(commitment, (verdict) => DECISION_VERDICT_LABELS[verdict].toLowerCase()))
      : plan.commitment.basis ? [plan.commitment.basis] : [],
    sizing: plan.totalAnnualUsd === null || plan.verdictDriver === "SIZE" ? null : plan.sizingNote,
    instead: verdict === "SAFE" ? null : plan.reversibleAlternative,
  };
};
