import {
  companyFinancialProfileFor,
  describePlanCommitment,
  stressTestDecisionPlan,
  type GradedPlan,
  type DecisionVerdict,
} from "../../decisionShield";
import { DECISION_ACTION_AREA, DECISION_VERDICT_LABELS } from "../../decisionShieldConfig";
import { netMonthlyBurnUsd, resolveProfileRunway, type OperatorProfile } from "../../operatorProfile";
import type { RegimeAssessment } from "../../regimeEngine";
import { REGIME_LABELS } from "../../regimePresentation";
import { decisionAreaLabel, type DecisionArea } from "../decisions/boundedDecisionRules";
import type { LineState } from "../decisions/operatingCalls";
import { lifecycleStageForOperatorStage, type OperatorStage } from "../company/operatorStage";
import { buildCommitmentImpact } from "../company/runwayConditionedNotes";

/**
 * "Check a decision": a reader types the decision they came with and gets the site's own
 * rules back. The brief and the plan page mount the one box (2026-12-23). There were three
 * tests: this one, a runway sum beside it on the brief, and a form of three modes on the plan
 * page, and in a Cloudy week they could answer the same hire differently.
 *
 * Nothing here is new judgement. The words go through the plan reader and the verdict table
 * the `stress_test_plan` tool uses, and the area, its action and its line are the ones the
 * page prints. No model reads the text, and it runs in the reader's browser.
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
      /** What to hold it to, on a plan that goes ahead with limits. Null for every other call. */
      instead: string | null;
      /** What would move the call: the plan's terms or size, or the week. Null where the plan already fits. */
      change: string | null;
      /** What the plan takes for granted, and how to do it if it goes ahead. */
      assumes: string[];
      guardrail: string;
      /** The plan's first-year cost as a monthly figure. Null where it named no amount. */
      monthlyCostUsd: number | null;
      /** What that cost does to the reader's runway. Null until their cash and spend are in. */
      runway: { summary: string; note: string | null; after: number | null } | null;
      /** The call rests on the reader's own figures, which a copied note leaves out. */
      fromFigures: boolean;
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
  if (plan.verdictDriver === "HOLD") {
    const area = DECISION_ACTION_AREA[plan.detectedAction];
    if (area) return `${decisionAreaLabel(area)} ${area === "expansion-bets" ? "are" : "is"} on hold.`;
  }
  if (plan.verdictDriver === "REPLACEMENT") return "It replaces someone who left, and this week’s rule allows that.";
  if (plan.verdictDriver === "PAID_UP_FRONT") return "It brings in a year of cash now, so it fits.";
  if (plan.verdictDriver === "REVERSIBILITY") {
    if (plan.verdict === "SAFE") return "The plan can be undone, so it fits.";
    return `${plan.heldArea ? `${decisionAreaLabel(plan.heldArea)} ${plan.heldArea === "expansion-bets" ? "are" : "is"} on hold` : `Conditions are ${REGIME_LABELS[regime]}`}, but this one can be undone.`;
  }
  return `Conditions are ${REGIME_LABELS[regime]}.`;
};

export const answerAskedDecision = ({
  text,
  assessment,
  profile,
  stage,
  findAnswer,
  now,
}: {
  text: string;
  assessment: RegimeAssessment;
  /** The reader's own figures, kept in their browser: with cash in hand, size counts too. */
  profile: OperatorProfile;
  stage: OperatorStage | null;
  findAnswer: FindAnswer;
  /** Today, for the month the cash runs out. */
  now?: Date;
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
  const { verdict } = plan;
  const monthlyCostUsd = plan.totalAnnualUsd === null ? null : plan.totalAnnualUsd / 12;
  const runway = resolveProfileRunway(profile);
  const impact = area && monthlyCostUsd !== null
    ? buildCommitmentImpact({
        regime: assessment.regime,
        area,
        runwayMonths: runway && runway.basis !== "cash-flow-positive" ? runway.months : undefined,
        netMonthlyBurnUsd: netMonthlyBurnUsd(profile),
        cashUsd: profile.cashUsd,
        newMonthlyCostUsd: monthlyCostUsd,
        selfFunded: stage === "bootstrapped",
        debtLimitsRunway: Boolean(runway?.debtLimitsRunway),
        now,
      })
    : null;
  const several = plan.commitments.length > 1;
  return {
    kind: "graded",
    verdict,
    call: DECISION_VERDICT_LABELS[verdict],
    state: VERDICT_STATE[verdict],
    why: describeWhy(plan, assessment.regime),
    area,
    reads: several
      ? plan.commitments.map((commitment) => describePlanCommitment(commitment, (verdict) => DECISION_VERDICT_LABELS[verdict].toLowerCase()))
      : plan.commitment.basis ? [plan.commitment.basis] : [],
    sizing: plan.totalAnnualUsd === null || plan.verdictDriver === "SIZE" ? null : plan.sizingNote,
    instead: verdict === "RISKY" ? plan.limit ?? plan.reversibleAlternative : null,
    change: plan.whatWouldChange,
    assumes: plan.fragileAssumptions,
    guardrail: plan.boundedGuardrail,
    monthlyCostUsd,
    runway: impact ? { summary: impact.summary, note: impact.noteAfter, after: impact.runwayAfter } : null,
    fromFigures: plan.verdictDriver === "SIZE" || plan.verdictDriver === "RUNWAY",
  };
};
