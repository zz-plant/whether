/**
 * Decision Shield logic for translating capital postures into operator-safe verdicts.
 * Produces shareable, plain-English guidance tied to sensor conditions.
 */
import type { RegimeAssessment } from "./regimeEngine";
import { REGIME_REVERSAL_DAYS } from "./regimeEngine";
import { clearOfLine } from "./regimeEngineCore";
import { BASE_RATE_SOURCE_LABELS } from "./report/wording/regimeDescription";
import { REGIME_LABELS } from "./regimePresentation";
import { formatSignalReading } from "./report/wording/signalTranslations";
import { anyPauseConditionMet, buildCanonicalBoundedDecisionRules, decisionAreaLabel, type DecisionArea } from "./report/decisions/boundedDecisionRules";
import {
  DECISION_ACTION_AREA,
  DECISION_ACTION_LABELS,
  DECISION_GUARDRAILS,
  DECISION_VERDICT_LABELS,
  DECISION_VERDICT_MATRIX,
  DECISION_WAY_IN,
} from "./decisionShieldConfig";
import { describeWhatWouldChange } from "./decisionChange";
import { bringsAYearOfCashIn, namesReplacement, readsAsReplacement, readsAsUndoable } from "./planTerms";
import {
  computeRunwayShare,
  formatCommitmentUsd,
  parsePlanClauses,
  sizeCommitment,
  type ClauseDirection,
  type CommitmentFigures,
  type ParsedCommitment,
  type ParsedPlanClause,
  type PlanDepartment,
} from "./planCommitment";
import { netMonthlyBurnUsd, resolveProfileRunwayMonths, type OperatorProfile } from "./operatorProfile";

export type LifecycleStage = "DISCOVERY" | "GROWTH" | "SCALE" | "MATURE";
export type DecisionCategory =
  | "HIRING"
  | "ROADMAP"
  | "PRICING"
  | "INFRASTRUCTURE"
  | "M_AND_A"
  | "GEOGRAPHIC_EXPANSION"
  | "RESTRUCTURING";
export type DecisionAction =
  | "HIRE"
  | "REWRITE"
  | "LAUNCH"
  | "DISCOUNT"
  | "EXPAND"
  | "ACQUIRE"
  | "DIVEST"
  | "INFRA_SPEND"
  | "REGIONAL_EXPANSION"
  | "RESTRUCTURE";
export type DecisionVerdict = "SAFE" | "RISKY" | "DANGEROUS";

const VERDICT_ORDER: DecisionVerdict[] = ["SAFE", "RISKY", "DANGEROUS"];

const VERDICT_COPY: Record<DecisionVerdict, string> = {
  SAFE: "a move that fits",
  RISKY: "a move to limit",
  DANGEROUS: "a move to hold",
};

const LIFECYCLE_COPY: Record<LifecycleStage, string> = {
  DISCOVERY: "discovery-stage",
  GROWTH: "growth-stage",
  SCALE: "scaling",
  MATURE: "mature",
};

export interface DecisionInput {
  lifecycle: LifecycleStage;
  category: DecisionCategory;
  action: DecisionAction;
  context?: string;
}

export interface DecisionOutput {
  verdict: DecisionVerdict;
  summary: string;
  bullets: string[];
  guardrail: string;
  reversalTrigger: string;
}

export const formatDecisionAction = (action: DecisionAction) =>
  DECISION_ACTION_LABELS[action];


const adjustVerdict = (verdict: DecisionVerdict, direction: "up" | "down"): DecisionVerdict => {
  const index = VERDICT_ORDER.indexOf(verdict);
  if (direction === "up") {
    return VERDICT_ORDER[Math.min(index + 1, VERDICT_ORDER.length - 1)] ?? verdict;
  }
  return VERDICT_ORDER[Math.max(index - 1, 0)] ?? verdict;
};

const applyContextualVerdict = (baseVerdict: DecisionVerdict, input: DecisionInput): DecisionVerdict => {
  const capitalIntensiveActions: DecisionAction[] = [
    "HIRE",
    "REWRITE",
    "INFRA_SPEND",
    "EXPAND",
    "ACQUIRE",
    "REGIONAL_EXPANSION",
  ];

  if (input.lifecycle === "DISCOVERY" && capitalIntensiveActions.includes(input.action)) {
    return adjustVerdict(baseVerdict, "up");
  }

  if (
    input.lifecycle === "MATURE" &&
    input.category === "RESTRUCTURING" &&
    (input.action === "DIVEST" || input.action === "RESTRUCTURE")
  ) {
    return adjustVerdict(baseVerdict, "down");
  }

  return baseVerdict;
};

const buildSensorBullets = (assessment: RegimeAssessment): string[] => {
  const bullets: string[] = [];
  const { baseRate, baseRateUsed, curveSlope, tightness, riskAppetite } = assessment.scores;
  const { baseRateTightness } = assessment.thresholds;

  /* This line said "The Fed rate is X%" for a reading that is the one-month
     bill, and `buildShareText` copies these bullets verbatim into the block
     operators paste into a thread — so the misnaming travelled further than the
     screen it was written on. */
  /* The plain name leads and the instrument follows as its source, the order
     every reader surface uses: the name says what the number does, the source
     says where it was read. */
  const rateLabel = `The short-term borrowing rate (${BASE_RATE_SOURCE_LABELS[baseRateUsed].replace(/^The /, "the ")})`;
  bullets.push(
    baseRate > baseRateTightness
      ? `${rateLabel} is ${baseRate.toFixed(2)}%, above the ${baseRateTightness}% line where capital gets expensive.`
      : `${rateLabel} is ${baseRate.toFixed(2)}%, below the ${baseRateTightness}% line where capital gets expensive.`
  );

  if (curveSlope === null) {
    bullets.push("There is no reading for the gap between long and short rates this week.");
  } else if (curveSlope < 0) {
    bullets.push(
      `The gap between long and short rates (10-year minus 2-year rate) is ${curveSlope.toFixed(2)}%: long-term rates are below short-term rates. That has historically come before recessions.`
    );
  } else {
    bullets.push(
      `The gap between long and short rates (10-year minus 2-year rate) is +${curveSlope.toFixed(2)}%: long-term rates are above short-term rates. That leaves room for risk-taking.`
    );
  }

  /* Each score with its scale and meaning, not "funding pressure at 72": these
     bullets are copied verbatim into the share text, where no chart sits beside
     the number to say which end of 0-100 is bad. */
  bullets.push(
    `${formatSignalReading("tightness", tightness)}. ${formatSignalReading("riskAppetite", riskAppetite)}. Together they put conditions at ${REGIME_LABELS[assessment.regime]}.`
  );

  return bullets;
};

/**
 * What this move waits on. A move the weekly guidance covers waits on that area's own
 * published lines, the ones the table on the same page prints (2026-12-22): a hire was told
 * to revisit at the lines where conditions change (70 and 50), for 30 days, two sections
 * under Hiring's restart at 66 and 54. A move no area covers (a discount, a divestiture, a
 * restructure) has no line of its own, so it waits on conditions.
 */
const buildReversalTrigger = (assessment: RegimeAssessment, action: DecisionAction) => {
  const rule = buildCanonicalBoundedDecisionRules(assessment).find((entry) => entry.area === DECISION_ACTION_AREA[action]);
  if (rule) {
    const { tightness, riskAppetite } = assessment.scores;
    const now = `Funding pressure is ${tightness} and risk appetite is ${riskAppetite} now.`;
    const held = anyPauseConditionMet(rule, assessment.scores);
    /* The rule's own sentence can end on the reading ("Funding pressure is 90 now."); the pair is printed once. */
    const line = (held ? rule.resumeTrigger : rule.pauseTrigger).replace(/\.\s.*$/, ".");
    return held ? `${line} ${now}` : `This area is running. ${line} ${now}`;
  }

  const { tightnessRegime, riskAppetiteRegime } = assessment.thresholds;
  const cash = `funding pressure (now ${assessment.scores.tightness})`;
  const risk = `risk appetite (now ${assessment.scores.riskAppetite})`;
  const hold = `for ${REGIME_REVERSAL_DAYS} straight days`;

  if (assessment.regime === "SCARCITY") {
    return `Revisit once ${cash} falls to ${clearOfLine(tightnessRegime, "fallToOrBelow")} or below and ${risk} rises to ${clearOfLine(riskAppetiteRegime, "riseAbove")} or above ${hold}.`;
  }

  if (assessment.regime === "DEFENSIVE") {
    return `Revisit once ${cash} falls to ${clearOfLine(tightnessRegime, "fallToOrBelow")} or below, or ${risk} falls to ${clearOfLine(riskAppetiteRegime, "fallToOrBelow")} or below ${hold}.`;
  }

  if (assessment.regime === "VOLATILE") {
    return `Revisit once ${cash} rises to ${clearOfLine(tightnessRegime, "riseAbove")} or above, or ${risk} rises to ${clearOfLine(riskAppetiteRegime, "riseAbove")} or above ${hold}.`;
  }

  return `Revisit once ${cash} rises to ${clearOfLine(tightnessRegime, "riseAbove")} or above, or ${risk} falls to ${clearOfLine(riskAppetiteRegime, "fallToOrBelow")} or below ${hold}.`;
};

export const evaluateDecision = (
  assessment: RegimeAssessment,
  input: DecisionInput
): DecisionOutput => {
  const baseVerdict = DECISION_VERDICT_MATRIX[input.action][assessment.regime];
  const verdict = applyContextualVerdict(baseVerdict, input);
  const actionLabel = formatDecisionAction(input.action);
  const bullets = buildSensorBullets(assessment);

  return {
    verdict,
    summary: `On this week's signals, ${actionLabel.toLowerCase()} is ${VERDICT_COPY[verdict]} for a ${LIFECYCLE_COPY[input.lifecycle]} company in ${REGIME_LABELS[assessment.regime]} conditions.`,
    bullets,
    guardrail: DECISION_GUARDRAILS[input.action],
    reversalTrigger: buildReversalTrigger(assessment, input.action),
  };
};

export interface CompanyFinancialProfile {
  runwayMonths?: number;
  cashBalanceUsd?: number;
  /** Net monthly cash burn. With `runwayMonths` this stands in for a cash
   *  balance, which is the figure a founder is likelier to know from memory.
   *  Zero or below when revenue covers spending, which sizes nothing. */
  monthlyBurnUsd?: number;
  /** The revenue net burn is spend less of, named beside it in the sizing line. */
  monthlyRevenueUsd?: number;
  businessModel?: "VC_BACKED" | "BOOTSTRAPPED";
  grossMarginPct?: number;
  /** No cash, or no months of runway, was given as the answer, and nothing shows revenue covering
   *  spending. A blank is not this: it means the figure wasn't given. */
  outOfCash?: "cash" | "runway";
}

/* A zero is an answer. It used to count as a blank (2026-12-30), so a company with nothing in the
   bank was told a hire fit and asked to add its cash. */
const outOfCashFor = (profile: OperatorProfile): CompanyFinancialProfile["outOfCash"] => {
  const netBurn = netMonthlyBurnUsd(profile);
  if ((netBurn !== undefined && netBurn <= 0) || resolveProfileRunwayMonths(profile) !== undefined) return undefined;
  if (profile.cashUsd === 0) return "cash";
  return profile.cashUsd === undefined && profile.runwayMonths === 0 ? "runway" : undefined;
};

/**
 * The stress test's reading of the operator's own figures: the cash balance
 * when one was entered (it always took one; nothing passed it), else net burn
 * × runway. Net, not spend — `monthlyBurnUsd` on the profile is spend, and
 * multiplying it by runway overstated the balance whenever revenue was coming
 * in. Revenue travels with it so the sizing line can show the subtraction (the
 * stress test's form has no revenue box), and a net burn at or below zero is
 * passed as it is, so the test can say revenue covers spending rather than ask
 * for figures already entered.
 */
export const companyFinancialProfileFor = (
  profile: OperatorProfile,
  businessModel: CompanyFinancialProfile["businessModel"],
): CompanyFinancialProfile => ({
  runwayMonths: resolveProfileRunwayMonths(profile),
  cashBalanceUsd: profile.cashUsd,
  monthlyBurnUsd: netMonthlyBurnUsd(profile),
  monthlyRevenueUsd: profile.monthlyRevenueUsd,
  grossMarginPct: profile.grossMarginPct,
  businessModel,
  outOfCash: outOfCashFor(profile),
});

/**
 * Runway below which a new commitment is treated as critical rather than merely
 * expensive, in months.
 *
 * Named because the prose used to quote a different number than the rule: the
 * check was `< 12` and the sentence beside it read "below the 15-month safe
 * threshold". An operator reading that could not reproduce the verdict from the
 * stated rule, which is the one thing every bounded rule here has to allow.
 */
const RUNWAY_CRITICAL_MONTHS = 12;

/**
 * Share of available cash a single first-year commitment can consume before the
 * verdict moves.
 *
 * Sizing only ever makes a call worse, never better. A small commitment in the
 * wrong regime is still a bet in the wrong direction, so there is no de-escalation
 * rung here — the regime matrix owns direction and this owns magnitude.
 */
const COMMITMENT_SHARE_ELEVATED = 0.25;
const COMMITMENT_SHARE_SEVERE = 0.5;

/**
 * The last rule to move the verdict, so the headline can name the real cause.
 *
 * Without this the headline read "considered DANGEROUS in Sunny conditions" for a
 * plan graded dangerous purely on size — crediting the week for a call the week
 * did not make, directly above a sizing line that said otherwise.
 */
export type VerdictDriver = "REGIME" | "HOLD" | "RUNWAY" | "REVERSIBILITY" | "REPLACEMENT" | "PAID_UP_FRONT" | "SIZE";

interface PlanStressTestRequest {
  planText: string;
  lifecycle?: LifecycleStage;
  category?: DecisionCategory;
  companyProfile?: CompanyFinancialProfile;
}

/** One commitment a plan names, with the decision row it reads as (null when there is none). */
interface ExtractedPlanCommitment extends ParsedPlanClause {
  category: DecisionCategory | null;
  action: DecisionAction | null;
}

/** One commitment a plan names, graded on its own. */
interface PlanCommitmentReading extends ExtractedPlanCommitment {
  /** Null for a clause that pauses, defers or cuts, and for one the test has no rules for. */
  verdict: DecisionVerdict | null;
  /** The clause's own verdict line, or why it carries none. */
  headline: string;
}

/** A plan the test could read as one of the decisions it has rules for. */
export interface GradedPlan {
  verdict: DecisionVerdict;
  headline: string;
  /** The row behind the verdict: in a plan of several commitments, the one graded harshest. */
  detectedCategory: DecisionCategory;
  detectedAction: DecisionAction;
  /**
   * What the plan said about size. In a plan of several commitments, the largest graded one; the
   * rest are in `commitments`. `annualUsd` is null when it said nothing.
   */
  commitment: ParsedCommitment;
  /** First-year cost across every graded commitment, the figure sized against cash. */
  totalAnnualUsd: number | null;
  /** Every commitment the plan names, in the order written. One entry for a one-commitment plan. */
  commitments: PlanCommitmentReading[];
  /** The plan's first-year cost against available cash, when the caller supplied enough to divide by. */
  runwayShare: { share: number; cashUsd: number; cashBasis: string } | null;
  /** One line naming what sizing did to the verdict, or why it could not size the plan. */
  sizingNote: string;
  /** Which rule produced the verdict above. */
  verdictDriver: VerdictDriver;
  fragileAssumptions: string[];
  boundedGuardrail: string;
  reversalTrigger: string;
  reversibleAlternative: string;
  /** The area whose pause line is met this week, when the plan falls under it. */
  heldArea: DecisionArea | null;
  /** What to hold a plan to that goes ahead because it can be undone. Null for every other plan. */
  limit: string | null;
  /** What would move the verdict: the plan's terms or size, or the week. Null where the plan already fits. */
  whatWouldChange: string | null;
  financialImpactSummary?: string;
}

/**
 * A plan the test has no rules for, and says so.
 *
 * Unmatched text used to classify as HIRE, because every table here is keyed by
 * `DecisionAction`: "Raise prices from $9 to $19" and "Take a $50k angel check"
 * came back "Hire is considered DANGEROUS", the second with $50k of incoming
 * money read as a first-year cost. A flag on the result said the category was
 * assumed, and no surface read it. No verdict is the honest answer to a decision
 * the matrix has no row for.
 */
interface UngradedPlan {
  verdict: null;
  headline: string;
  /** What to do instead: the decisions the test can grade. */
  nextStep: string;
  /** Words `matchDecisionPage` resolves to the answer that does cover this, when the plan named a topic. */
  answerTopic: string | null;
  /** Every commitment the plan names, none of them graded. */
  commitments: PlanCommitmentReading[];
}

export type PlanStressTestResult = GradedPlan | UngradedPlan;

type Detection = { category: DecisionCategory; action: DecisionAction } | { ungraded: Omit<UngradedPlan, "verdict" | "commitments"> };

const GRADABLE_DECISIONS =
  "It grades hiring, infrastructure, vendor deals and discounts, rewrites, acquisitions and geographic expansion.";

/* Checked before the hiring words, so "Raise a $2M seed to hire engineers" is not
   a hire whose first-year cost is $2M. Only the money's direction matters here. */
const RAISING_MONEY =
  /\b(?:raise|raising)\s+(?:an?\s+|our\s+|the\s+|some\s+)?(?:\$|\d|seed|pre-seed|series|bridge|round|capital|money|funding|venture)|\b(?:angel\s+(?:check|cheque|round|investor|investment)|seed\s+round|bridge\s+round|series\s+[a-d]\b|convertible\s+note|venture\s+debt|fundraise)\b/;

/* Before the pricing words, which grade a discount: a price rise is the opposite
   move, and "Discount is RISKY" answered "raise my price" with the wrong decision. */
const RAISING_PRICE =
  /\b(?:raise|raising|increase|increasing|hike|hiking|double|doubling)\s+(?:\S+\s+){0,3}?(?:price|prices|pricing)\b|\bpric(?:e|ing)\s+(?:increase|rise|hike)\b|\bcharge\s+more\b/;

/* "buy company" was the only spelling, so "buy a smaller competitor" was not an acquisition. */
const BUYING_A_COMPANY =
  /\b(?:buy|buying)\s+(?:(?:a|an|the|our|one|another)\s+)?(?:\S+\s+){0,2}?(?:competitor|rival|startup|(?:company|business)(?!\s+(?:car|cars|card|cards|class|laptop|laptops|phone|phones|insurance)\b))\b/;

const VENTURE_DEBT = /\bventure\s+(?:debt|loan)\b/;

/* "add 3 AWS GPU nodes", "open 2 new instances": a count of machines, the nearest noun after the number. */
const ADDED_MACHINES =
  /\b(?:add|adding|open)\s+\d{1,4}\s+(?:[a-z0-9][a-z0-9-]*\s+){0,3}?(?:gpus?|servers?|nodes?|instances?|clusters?|machines?|vms?|replicas?)\b/;

/* "open two senior backend roles", "adding 3 new reqs": a count of roles, in digits or in words, with
   what they are in between. Only beside a hiring verb, so "two people on the project" is not a hire. */
const OPENED_ROLES =
  /\b(?:add|adding|open|opening)\s+(?:\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:[a-z][a-z-]*\s+){0,3}?(?:roles?|reqs?|requisitions?|positions?|people|hires?|heads?)\b/;

/* A tender offer is also how a buyer acquires a company, which spends cash the test has a row for.
   The company has to be what the offer is for: "for employees at our startup" only mentions one. */
const TENDER_OFFER_FOR_A_COMPANY =
  /\btender\s+offer\s+(?:for|on)\s+(?:(?:a|an|the|our|one|another)\s+)?(?:\S+\s+)?(?:competitor|rival|startup)\b/;

const readsAsAcquisition = (lower: string) =>
  /\b(acquire|acquiring|acquisition|merger|m&a)\b/.test(lower) || BUYING_A_COMPANY.test(lower) || TENDER_OFFER_FOR_A_COMPANY.test(lower);

/* Shares changing hands between holders, not money the company spends or raises. */
const SECONDARY_SALE = /\b(?:secondary\s+(?:sale|sales|offering|transaction)|tender\s+offer)\b/;

const detectCategoryAndAction = (text: string, categoryOverride?: DecisionCategory): Detection => {
  if (categoryOverride) {
    /* The caller said which kind of decision this is, so there is nothing to infer. */
    if (categoryOverride === "HIRING") return { category: "HIRING", action: "HIRE" };
    if (categoryOverride === "INFRASTRUCTURE") return { category: "INFRASTRUCTURE", action: "INFRA_SPEND" };
    if (categoryOverride === "PRICING") return { category: "PRICING", action: "DISCOUNT" };
    if (categoryOverride === "ROADMAP") return { category: "ROADMAP", action: "REWRITE" };
    if (categoryOverride === "M_AND_A") return { category: "M_AND_A", action: "ACQUIRE" };
    if (categoryOverride === "GEOGRAPHIC_EXPANSION") return { category: "GEOGRAPHIC_EXPANSION", action: "REGIONAL_EXPANSION" };
    return { category: "RESTRUCTURING", action: "RESTRUCTURE" };
  }

  const lower = text.toLowerCase();
  if (VENTURE_DEBT.test(lower)) {
    return {
      ungraded: {
        headline: "Not graded: this brings money in, and the stress test grades commitments that spend it.",
        nextStep: `${GRADABLE_DECISIONS} The answer on venture debt covers this one.`,
        answerTopic: "should-startups-take-venture-debt-now",
      },
    };
  }
  if (SECONDARY_SALE.test(lower) && !readsAsAcquisition(lower)) {
    return {
      ungraded: {
        headline: "Not graded: this sells existing shares, and the stress test grades commitments that spend the company's cash.",
        nextStep: `${GRADABLE_DECISIONS} The answer on compensation is the nearest to this one.`,
        answerTopic: "should-startups-change-compensation-now",
      },
    };
  }
  if (RAISING_MONEY.test(lower)) {
    return {
      ungraded: {
        headline: "Not graded: this brings money in, and the stress test grades commitments that spend it.",
        nextStep: `${GRADABLE_DECISIONS} The answer on raising capital covers this one.`,
        answerTopic: "should-startups-raise-capital-now",
      },
    };
  }
  /* No bare "lead", "principal" or "architect": each is a role only beside a
     hiring verb, and that verb already matches here ("Hire 1 principal
     architect"). Alone they claimed "sales lead time" and "loan principal" as
     hires before the pricing or roadmap checks below could run. "recruit"
     joins the bare list; "add" and "open" are hiring only with a number
     ("add 3 engineers", "open 2 roles"), matching the parse layer's
     HEADCOUNT_AFTER_VERB, so "open a London office" still reads as an office.
     A number of machines is not a number of people: "add 3 AWS GPU nodes"
     was graded as a hire until 2026-11-25. */
  if (
    namesReplacement(lower)
    || /\b(hire|hires|hired|hiring|headcount|recruit|recruiting|poach|engineer|engineers|sdr|developer|contractor|contractors|freelancer|consultant|team member)\b/.test(lower)
    || (/\b(?:add|adding|open)\s+\d{1,4}\b/.test(lower) && !ADDED_MACHINES.test(lower))
    || /\b\d{1,4}\s+(?:new\s+)?(?:roles?|people)\b/.test(lower)
    || OPENED_ROLES.test(lower)
    /* Growing a team is hiring, not a new market: "expand our outbound sales team" graded as a
       regional expansion once a plan's clauses were read on their own. */
    || /\b(?:expand|expanding|grow|growing|scale|scaling|build|building)\s+(?:out\s+)?(?:\S+\s+){0,3}?team\b/.test(lower)
  ) {
    return { category: "HIRING", action: "HIRE" };
  }
  if (/\b(lease|office|rent|real estate|sq ft|square foot)\b/.test(lower)) {
    return { category: "INFRASTRUCTURE", action: "INFRA_SPEND" };
  }
  if (/\b(cloud|aws|gpus?|servers?|nodes|cluster|instances|infrastructure|database|hosting)\b/.test(lower)) {
    return { category: "INFRASTRUCTURE", action: "INFRA_SPEND" };
  }
  if (RAISING_PRICE.test(lower)) {
    return {
      ungraded: {
        headline: "Not graded: this raises a price, and the stress test grades discounts, the opposite move.",
        nextStep: `${GRADABLE_DECISIONS} The answer on raising prices covers this one.`,
        answerTopic: "should-startups-raise-prices-now",
      },
    };
  }
  if (
    /\b(discount|discounts|pricing|price|prices|deal|contract discount|payment term|prepay|vendor|annual commit|usage flex|usage-based|annual contracts?)\b/.test(lower)
    /* A named vendor sits between the words: "an annual Datadog commit", "a 2-year Snowflake contract". */
    || /\b(?:annual|yearly|multi-year|\d-year|(?:one|two|three)-year)\s+(?:\S+\s+){0,2}?(?:commit|commitment|contract|subscription|renewal)s?\b/.test(lower)
    || /\b(?:saas|software)\s+(?:vendor|contract|subscription|renewal|licen[cs]es?|seats?|commit)s?\b/.test(lower)
  ) {
    return { category: "PRICING", action: "DISCOUNT" };
  }
  if (readsAsAcquisition(lower)) {
    return { category: "M_AND_A", action: "ACQUIRE" };
  }
  if (/\b(rewrite|refactor|architecture|rebuild|v2 migration|tech debt)\b/.test(lower)) {
    return { category: "ROADMAP", action: "REWRITE" };
  }
  if (/\b(expand|international|europe|asia|new market|geo)\b/.test(lower)) {
    return { category: "GEOGRAPHIC_EXPANSION", action: "REGIONAL_EXPANSION" };
  }

  return {
    ungraded: {
      headline: "Not graded: this doesn't name a decision the stress test has rules for.",
      nextStep: `${GRADABLE_DECISIONS} Name one of those in the plan, or read this week's guidance for the area it touches.`,
      answerTopic: null,
    },
  };
};

/**
 * Where a piece of text would go without grading it: a decision the test has rules for, or the
 * answer that covers it, or neither. For a caller holding a question no answer page matched, which
 * has no reading loaded and should not need one to say where to look next.
 */
export const routePlanText = (
  text: string,
): { gradable: true; category: DecisionCategory } | { gradable: false; answerTopic: string | null } => {
  const detection = detectCategoryAndAction(text);
  return "ungraded" in detection
    ? { gradable: false, answerTopic: detection.ungraded.answerTopic }
    : { gradable: true, category: detection.category };
};

const isDiscount = (text: string) => /\bdiscounts?\b/i.test(text);

/* The pricing row is keyed DISCOUNT, and it also grades vendor deals and annual contracts. A headline
   calling those a discount answered a plan that never offered one. */
const headlineActionLabel = (action: DecisionAction, text: string) => {
  const lower = text.toLowerCase();
  if (action !== "DISCOUNT" || isDiscount(lower)) return formatDecisionAction(action);
  if (/\bannual\s+contracts?\b/.test(lower)) return "Annual contract";
  return /\bpric(?:e|es|ing)\b/.test(lower) ? "This pricing change" : "This deal";
};

/** Names the rule that decided, not the week, unless the week is what decided. */
const buildStressHeadline = ({
  actionLabel,
  verdict,
  verdictDriver,
  regimeLabel,
  runwayMonths,
  outOfCash,
  heldArea,
}: {
  actionLabel: string;
  verdict: DecisionVerdict;
  verdictDriver: VerdictDriver;
  regimeLabel: string;
  runwayMonths?: number;
  outOfCash: boolean;
  /** The area whose hold decided, on a `HOLD`. */
  heldArea?: DecisionArea | null;
}): string => {
  const call = DECISION_VERDICT_LABELS[verdict].toLowerCase();
  if (verdictDriver === "SIZE") {
    return `${actionLabel}: ${call} because of its size.`;
  }
  if (verdictDriver === "RUNWAY" && outOfCash) {
    return `${actionLabel}: ${call}, because there's no cash to pay for it.`;
  }
  if (verdictDriver === "RUNWAY") {
    return `${actionLabel}: ${call} on ${runwayMonths} months of runway in ${regimeLabel} conditions.`;
  }
  if (verdictDriver === "HOLD" && heldArea) {
    return `${actionLabel}: ${call}, because ${decisionAreaLabel(heldArea).toLowerCase()} is on hold.`;
  }
  if (verdictDriver === "REVERSIBILITY") {
    return `${actionLabel}: ${call}, because it can be undone.`;
  }
  if (verdictDriver === "REPLACEMENT") {
    return `${actionLabel}: ${call}, because it replaces someone who left.`;
  }
  if (verdictDriver === "PAID_UP_FRONT") {
    return `${actionLabel}: ${call}, because it brings in a year of cash.`;
  }
  return `${actionLabel}: ${call} in ${regimeLabel} conditions.`;
};

interface DecisionGradeInput {
  /** The words graded: the whole plan, or one of its clauses. */
  text: string;
  lifecycle: LifecycleStage;
  category: DecisionCategory;
  action: DecisionAction;
  /** Whether it can be undone. The caller's word when given; read out of the text when not. */
  reversible?: boolean;
  /** Whether it only replaces someone who left. The caller's word when given; read out of the text when not. */
  replacement?: boolean;
  profile?: CompanyFinancialProfile;
  /** Whether it adds a cost. "Pause hiring" is read as the hiring row and adds none. */
  direction: ClauseDirection;
  /** Returned as the result's `commitment`. */
  commitment: ParsedCommitment;
  /** The first-year figure sized against cash: the clause's own, or a plan's total. */
  sizedUsd: number | null;
  /** How many commitments `sizedUsd` adds up, so the sizing line can say so. */
  sizedCount: number;
  /** What the headline names when size decides, in place of the decision's own label. */
  sizeSubject?: string;
}

/** The area this move falls under, when one of that area's own pause lines is met this week. */
const heldAreaFor = (assessment: RegimeAssessment, action: DecisionAction): DecisionArea | null => {
  const area = DECISION_ACTION_AREA[action];
  const rule = area ? buildCanonicalBoundedDecisionRules(assessment).find((entry) => entry.area === area) : undefined;
  return rule && anyPauseConditionMet(rule, assessment.scores) ? rule.area : null;
};

const describeSpend = (usd: number, count: number) =>
  count > 1 ? `${formatCommitmentUsd(usd)} across ${count} commitments` : formatCommitmentUsd(usd);

/** Grades one decision row against the week and, when it can, against the company's cash. */
const gradeDecision = (
  assessment: RegimeAssessment,
  input: DecisionGradeInput,
): Omit<GradedPlan, "commitments" | "totalAnnualUsd"> => {
  const { text, lifecycle, category, action, profile, commitment, sizedUsd, sizedCount } = input;

  const baseEvaluation = evaluateDecision(assessment, {
    lifecycle,
    category,
    action,
    context: text,
  });

  const { tightness, riskAppetite, baseRate, curveSlope } = assessment.scores;
  const regimeLabel = REGIME_LABELS[assessment.regime];

  let verdict = baseEvaluation.verdict;
  let verdictDriver: VerdictDriver = "REGIME";
  const fragileAssumptions: string[] = [];
  let financialImpactSummary: string | undefined = undefined;

  /* Nothing in the bank and more going out than coming in: a new cost is a hold in any conditions,
     with or without an amount. Cuts, sales and a discount for a year paid up front bring cash in
     or save it, so they are graded as before. */
  const outOfCash = input.direction === "COMMIT" && action !== "DIVEST" && action !== "RESTRUCTURE" && !(action === "DISCOUNT" && isDiscount(text))
    ? profile?.outOfCash
    : undefined;
  const nothingLeft = outOfCash === "runway" ? "there's no runway left" : "there's no cash in the bank";

  if (outOfCash) {
    verdict = "DANGEROUS";
    verdictDriver = "RUNWAY";
    financialImpactSummary = profile?.monthlyBurnUsd === undefined
      ? `T${nothingLeft.slice(1)}.`
      : `T${nothingLeft.slice(1)}, and spending is more than revenue.`;
  } else if (profile) {
    if (
      profile.runwayMonths !== undefined &&
      profile.runwayMonths < RUNWAY_CRITICAL_MONTHS &&
      (assessment.regime === "DEFENSIVE" || assessment.regime === "SCARCITY")
    ) {
      verdict = "DANGEROUS";
      verdictDriver = "RUNWAY";
      fragileAssumptions.push(
        profile.businessModel === "BOOTSTRAPPED"
          ? `With under ${RUNWAY_CRITICAL_MONTHS} months of cash in reserve, ${regimeLabel} conditions leave little room for operating losses.`
          : `With under ${RUNWAY_CRITICAL_MONTHS} months of cash, raising in ${regimeLabel} conditions is hard.`
      );
      financialImpactSummary = `Runway of ${profile.runwayMonths} months is under the ${RUNWAY_CRITICAL_MONTHS}-month line this rule uses for ${regimeLabel} conditions.`;
    } else if (profile.businessModel === "BOOTSTRAPPED" && profile.grossMarginPct && profile.grossMarginPct >= 70) {
      if (verdict === "RISKY") {
        verdict = "SAFE";
      }
      financialImpactSummary = `Bootstrapped with ${profile.grossMarginPct}% gross margin, so tighter funding matters less.`;
    } else if (profile.runwayMonths !== undefined) {
      financialImpactSummary = `Runway of ${profile.runwayMonths} months, read against ${regimeLabel} conditions.`;
    }
  }

  /*
   * An area's own hold outranks the conditions (2026-12-23). The matrix grades a move by the
   * week's condition and the area pauses on its own lines, so in a Cloudy week a hire graded
   * "Go ahead with limits" here while every page said Hiring was on hold. One rule, in the one
   * place every surface grades from: the box on the brief and the plan page, the API, Slack and
   * the agent tool.
   *
   * What a held week still allows comes first. Hiring's own rule is "only replace people who
   * leave", so a replacement fits. A plan that can be undone goes ahead with limits: it fitted
   * outright in a Cloudy week and was refused in a Freezing one, on the terms this file suggests.
   * Neither talks past a runway under the line, or past the size below.
   */
  const heldArea = heldAreaFor(assessment, action);
  const undoable = input.reversible ?? readsAsUndoable(text, action);
  if (verdictDriver !== "RUNWAY" && (heldArea || verdict !== "SAFE")) {
    if (action === "HIRE" && (input.replacement ?? readsAsReplacement(text, commitment.headcount))) {
      verdict = "SAFE";
      verdictDriver = "REPLACEMENT";
    } else if (bringsAYearOfCashIn(text, action)) {
      verdict = "SAFE";
      verdictDriver = "PAID_UP_FRONT";
    } else if (undoable) {
      verdict = heldArea || verdict === "DANGEROUS" ? "RISKY" : "SAFE";
      verdictDriver = "REVERSIBILITY";
    } else if (heldArea && verdict !== "DANGEROUS") {
      verdict = "DANGEROUS";
      verdictDriver = "HOLD";
    }
  }
  const beforeSize = { verdict, verdictDriver };

  /*
   * Size last, and deliberately after the plan's own words above.
   *
   * Those read keywords out of the operator's own sentence, so running them
   * after this would let the word "reversible" talk a commitment worth half
   * the company's cash back down to SAFE. Structure can soften a posture call;
   * it cannot shrink a number. Ordering is the whole guarantee here, so leave it.
   */
  const runwayShare = computeRunwayShare({
    annualUsd: sizedUsd,
    cashBalanceUsd: profile?.cashBalanceUsd,
    monthlyBurnUsd: profile?.monthlyBurnUsd,
    monthlyRevenueUsd: profile?.monthlyRevenueUsd,
    runwayMonths: profile?.runwayMonths,
  });
  /* Revenue covers spending: runway × net burn is no balance at all, so only a
     cash figure sizes the plan. This read "sizing it needs your cash or monthly
     burn" with runway and spend both filled in. */
  const revenueCoversSpend = typeof profile?.monthlyBurnUsd === "number" && profile.monthlyBurnUsd <= 0;

  let sizingNote: string;
  if (runwayShare) {
    const pct = Math.round(runwayShare.share * 100);
    const spend = describeSpend(sizedUsd!, sizedCount);
    if (runwayShare.share >= COMMITMENT_SHARE_SEVERE) {
      verdict = "DANGEROUS";
      verdictDriver = "SIZE";
      sizingNote = `${spend} in the first year is ${pct}% of ${runwayShare.cashBasis}. Anything at or over ${Math.round(COMMITMENT_SHARE_SEVERE * 100)}% is a hold on size alone.`;
      fragileAssumptions.push(
        profile?.businessModel === "BOOTSTRAPPED"
          ? `Assumes customer revenue that refills ${pct}% of available cash arrives before this commitment ends.`
          : `Assumes the raise or revenue that refills ${pct}% of available cash arrives before this commitment ends.`
      );
    } else if (runwayShare.share >= COMMITMENT_SHARE_ELEVATED) {
      verdict = adjustVerdict(verdict, "up");
      verdictDriver = "SIZE";
      sizingNote = `${spend} in the first year is ${pct}% of ${runwayShare.cashBasis}. That is over the ${Math.round(COMMITMENT_SHARE_ELEVATED * 100)}% line and makes the verdict one step more cautious.`;
    } else {
      sizingNote = `${spend} in the first year is ${pct}% of ${runwayShare.cashBasis}, under the ${Math.round(COMMITMENT_SHARE_ELEVATED * 100)}% line that would move the verdict.`;
    }
  } else if (outOfCash) {
    sizingNote = sizedUsd === null
      ? `No amount in the plan, and ${nothingLeft} to pay for one.`
      : `${describeSpend(sizedUsd, sizedCount)} in the first year, and ${nothingLeft} to pay for it.`;
  } else if (sizedUsd !== null && revenueCoversSpend && profile?.cashBalanceUsd === 0) {
    sizingNote = `Read ${describeSpend(sizedUsd, sizedCount)} for the first year. Revenue covers your spending, but there's no cash in the bank to size it against. For now the verdict is based on conditions alone.`;
  } else if (sizedUsd !== null && revenueCoversSpend) {
    sizingNote = `Read ${describeSpend(sizedUsd, sizedCount)} for the first year. Revenue covers your spending, so there is no burn to size it against. Add your cash in the bank to size it. For now the verdict is based on conditions alone.`;
  } else if (sizedUsd !== null) {
    sizingNote = `Read ${describeSpend(sizedUsd, sizedCount)} for the first year. To size it, add your cash, or your runway and monthly spend. For now the verdict is based on conditions alone.`;
  } else {
    sizingNote = "No amount in the plan, so this is graded on conditions only. Add a figure to size it against your cash.";
  }

  if (tightness > 60 && profile?.businessModel !== "BOOTSTRAPPED") {
    fragileAssumptions.push(
      `Assumes you can still raise or refinance on good terms with funding pressure at ${tightness}/100.`
    );
  }
  if (curveSlope !== null && curveSlope < 0) {
    fragileAssumptions.push(
      `Assumes customers keep buying at the same pace with the yield curve inverted (${curveSlope.toFixed(2)}%). Past inversions have stretched sales cycles.`
    );
  }
  if (riskAppetite < 50 && profile?.businessModel !== "BOOTSTRAPPED") {
    fragileAssumptions.push(
      `Assumes investors will fund fast burn while risk appetite is low (${riskAppetite}/100).`
    );
  } else if (profile?.businessModel === "BOOTSTRAPPED" && profile.grossMarginPct !== undefined && profile.grossMarginPct < 50) {
    fragileAssumptions.push(
      `Gross margin (${profile.grossMarginPct}%) leaves little buffer if customer demand slows.`
    );
  }
  if (fragileAssumptions.length === 0) {
    /* Only a bootstrapped profile reaches this with funding tight: the two
       funding warnings above skip it, because it is not raising. Calling
       funding loose there contradicted the scores on the same screen. */
    const fundingLoose = tightness <= 60 && riskAppetite >= 50;
    fragileAssumptions.push(
      fundingLoose
        ? `Funding is loose now. Watch for the short-term borrowing rate moving above ${baseRate.toFixed(2)}%.`
        : "Assumes customer revenue keeps paying for this. Funding is tight now, and raising to cover a shortfall would be costly."
    );
  }

  let reversibleAlternative = "";
  if (category === "HIRING") {
    reversibleAlternative =
      "Hire for new roles on 6-month contract-to-hire terms that convert at a milestone. When hiring several, keep permanent offers to half the plan.";
  } else if (category === "INFRASTRUCTURE") {
    reversibleAlternative =
      "Skip multi-year upfront reservations. Use 6-to-12 month convertible commitments or monthly rolling tiers and keep the cash.";
  } else if (category === "PRICING" && !isDiscount(text)) {
    /* The row grades vendor deals too, and told someone signing one to discount a year paid up front. */
    reversibleAlternative = "Take it month to month, or get a break clause in writing before you sign for longer.";
  } else if (category === "PRICING") {
    reversibleAlternative =
      "Only discount a full year paid upfront. That's cash you don't have to raise.";
  } else if (category === "ROADMAP") {
    reversibleAlternative =
      "Split the refactor into 2-week vertical slices and leave yourself free to stop after any one of them.";
  } else {
    reversibleAlternative =
      "Write 90-day reviews into the agreement, with break clauses tied to quarterly revenue targets.";
  }

  const wayIn = DECISION_WAY_IN[action === "DISCOUNT" && !isDiscount(text) ? "VENDOR_DEAL" : action];

  return {
    verdict,
    headline: buildStressHeadline({
      actionLabel: verdictDriver === "SIZE" && input.sizeSubject ? input.sizeSubject : headlineActionLabel(action, text),
      verdict,
      verdictDriver,
      regimeLabel,
      runwayMonths: profile?.runwayMonths,
      outOfCash: outOfCash !== undefined,
      heldArea,
    }),
    detectedCategory: category,
    detectedAction: action,
    commitment,
    runwayShare,
    sizingNote,
    verdictDriver,
    fragileAssumptions,
    boundedGuardrail: baseEvaluation.guardrail,
    reversalTrigger: baseEvaluation.reversalTrigger,
    reversibleAlternative,
    heldArea,
    limit: verdict === "RISKY" && undoable ? wayIn?.limit ?? null : null,
    whatWouldChange: describeWhatWouldChange({
      ...beforeSize,
      sizeLimitUsd: verdictDriver === "SIZE" && runwayShare ? runwayShare.cashUsd * COMMITMENT_SHARE_ELEVATED : null,
      runwayLineMonths: RUNWAY_CRITICAL_MONTHS,
      /* The twelve-month line is a rule for these two conditions only. */
      outOfCashOnly: outOfCash !== undefined && assessment.regime !== "DEFENSIVE" && assessment.regime !== "SCARCITY",
      action,
      terms: wayIn?.terms ?? null,
      undoable,
      heldArea,
    }),
    financialImpactSummary,
  };
};

const NOT_GRADED_REDUCTION = "Not graded: this pauses, defers or cuts a commitment.";

const NOTHING_ADDED: Omit<UngradedPlan, "verdict" | "commitments"> = {
  headline: "Not graded: every part of this plan pauses, defers or cuts a commitment. The stress test grades new spending.",
  nextStep: `${GRADABLE_DECISIONS} Name one of those in the plan to grade it.`,
  answerTopic: null,
};

type ClauseReading = ParsedPlanClause & { detection: Detection; reversible?: boolean; replacement?: boolean };

/*
 * A plan's clauses, each placed on a decision row. A plan of one clause is detected as the whole
 * text with the caller's category, exactly as before clauses existed. In a plan of several, the
 * caller's category fills in only a commitment the wording names no row for: it does not overrule a
 * clause the wording places, or turn a pause into a commitment.
 */
const readPlanClauses = (planText: string, categoryOverride?: DecisionCategory): ClauseReading[] => {
  const clauses = parsePlanClauses(planText);
  const [only, ...others] = clauses;
  if (only !== undefined && others.length === 0) return [{ ...only, detection: detectCategoryAndAction(planText, categoryOverride) }];
  return clauses.map((clause) => {
    const detection = detectCategoryAndAction(clause.text);
    const unnamed = "ungraded" in detection && detection.ungraded.answerTopic === null;
    return {
      ...clause,
      detection: categoryOverride && unnamed && clause.direction === "COMMIT" ? detectCategoryAndAction(clause.text, categoryOverride) : detection,
    };
  });
};

const decisionRow = (detection: Detection) =>
  "ungraded" in detection ? { category: null, action: null } : { category: detection.category, action: detection.action };

/**
 * Every commitment a plan names, each with its figures and the decision row it reads as, without
 * grading any of them: no regime, no network, no model. `stressTestDecisionPlan` grades this list.
 */
export const extractPlanCommitments = (planText: string, categoryOverride?: DecisionCategory): ExtractedPlanCommitment[] =>
  readPlanClauses(planText, categoryOverride).map(({ detection, ...clause }) => ({ ...clause, ...decisionRow(detection) }));

/**
 * One commitment as a line, for the share text and the screen: the words, the call, and the figure
 * as `parsePlanCommitment` read it, so a misread clause is visible beside its verdict.
 */
export const describePlanCommitment = (
  reading: PlanCommitmentReading,
  formatVerdict: (verdict: DecisionVerdict) => string = (verdict) => verdict,
): string => {
  const call = reading.verdict !== null
    ? formatVerdict(reading.verdict)
    : reading.direction === "REDUCE" ? "paused or cut, not graded" : "not graded";
  return `${reading.text}: ${call}${reading.commitment.basis ? ` (${reading.commitment.basis})` : ""}`;
};

export const stressTestDecisionPlan = (
  assessment: RegimeAssessment,
  request: PlanStressTestRequest
): PlanStressTestResult => {
  const clauses = readPlanClauses(request.planText, request.category);
  return gradeClauses(assessment, clauses, { lifecycle: request.lifecycle, profile: request.companyProfile, wholeText: request.planText });
};

const COMMITMENT_NAMES: Record<DecisionCategory, string> = {
  HIRING: "Hiring",
  ROADMAP: "Rewrite or rebuild",
  PRICING: "Vendor deal",
  INFRASTRUCTURE: "Infrastructure",
  M_AND_A: "Acquisition",
  GEOGRAPHIC_EXPANSION: "New region",
  RESTRUCTURING: "Restructuring",
};

/** One commitment as figures: what it is, how much, how many people. No words of the plan's. */
export type PlanCommitmentInput = {
  category: DecisionCategory;
  direction: ClauseDirection;
  /** People added or, on a cut or a pause, taken off. A count, so never negative. */
  figures: CommitmentFigures;
  department: PlanDepartment | null;
  reversible: boolean;
  /** Hiring that only replaces someone who left. */
  replacement?: boolean;
};

const readCommitmentInput = (input: PlanCommitmentInput): ClauseReading => {
  const { headcount } = input.figures;
  const cut = input.direction === "REDUCE";
  const people = headcount === null ? null : `${headcount} ${headcount === 1 ? "person" : "people"}`;
  const text = [cut ? `Paused or cut: ${COMMITMENT_NAMES[input.category].toLowerCase()}` : COMMITMENT_NAMES[input.category], input.department, people]
    .filter((part) => part !== null)
    .join(", ");
  return {
    text,
    direction: input.direction,
    commitment: sizeCommitment(input.figures),
    headcountDelta: headcount === null ? null : cut ? -headcount : headcount,
    department: input.department,
    reversible: input.reversible,
    replacement: input.replacement ?? false,
    /* The category is given, so the detection reads no text. */
    detection: detectCategoryAndAction("", input.category),
  };
};

/**
 * The stress test for a plan already read somewhere else (#1778). A caller that runs its own model
 * over a private document sends what it found, as figures, and the document stays where it is. The
 * grading is `stressTestDecisionPlan`'s own: the same rows, holds, sizing and combined total.
 */
export const stressTestCommitments = (
  assessment: RegimeAssessment,
  request: { commitments: readonly PlanCommitmentInput[]; lifecycle?: LifecycleStage; companyProfile?: CompanyFinancialProfile },
): PlanStressTestResult =>
  gradeClauses(assessment, request.commitments.map(readCommitmentInput), { lifecycle: request.lifecycle, profile: request.companyProfile });

/** Grades what a plan names, however it was read: each commitment on its own, then all of them against the cash. */
const gradeClauses = (
  assessment: RegimeAssessment,
  clauses: readonly ClauseReading[],
  { lifecycle = "GROWTH", profile, wholeText }: { lifecycle?: LifecycleStage; profile?: CompanyFinancialProfile; wholeText?: string },
): PlanStressTestResult => {
  const [only, ...others] = clauses;
  /* A lone cut sent as figures says it is one. In a sentence it still grades as the row it names, kept for callers that rely on it. */
  if (only !== undefined && others.length === 0 && (wholeText !== undefined || only.direction === "COMMIT")) {
    const { detection, ...clause } = only;
    if ("ungraded" in detection) {
      const reading = { ...clause, category: null, action: null, verdict: null, headline: detection.ungraded.headline };
      return { verdict: null, ...detection.ungraded, commitments: [reading] };
    }
    const graded = gradeDecision(assessment, {
      text: wholeText ?? clause.text,
      lifecycle,
      category: detection.category,
      action: detection.action,
      reversible: clause.reversible,
      replacement: clause.replacement,
      profile,
      direction: clause.direction,
      commitment: clause.commitment,
      sizedUsd: clause.commitment.annualUsd,
      sizedCount: 1,
    });
    return {
      ...graded,
      totalAnnualUsd: clause.commitment.annualUsd,
      commitments: [{ ...clause, ...decisionRow(detection), verdict: graded.verdict, headline: graded.headline }],
    };
  }

  const gradable: (ParsedPlanClause & { reversible?: boolean; replacement?: boolean; category: DecisionCategory; action: DecisionAction })[] = [];
  const commitments: PlanCommitmentReading[] = clauses.map(({ detection, ...clause }) => {
    if (clause.direction === "REDUCE") {
      return { ...clause, ...decisionRow(detection), verdict: null, headline: NOT_GRADED_REDUCTION };
    }
    if ("ungraded" in detection) {
      return { ...clause, category: null, action: null, verdict: null, headline: detection.ungraded.headline };
    }
    gradable.push({ ...clause, category: detection.category, action: detection.action });
    const own = gradeDecision(assessment, {
      text: clause.text,
      lifecycle,
      category: detection.category,
      action: detection.action,
      reversible: clause.reversible,
      replacement: clause.replacement,
      profile,
      direction: clause.direction,
      commitment: clause.commitment,
      sizedUsd: clause.commitment.annualUsd,
      sizedCount: 1,
    });
    return { ...clause, category: detection.category, action: detection.action, verdict: own.verdict, headline: own.headline };
  });

  if (gradable.length === 0) {
    const firstUnplaced = clauses.find((clause) => clause.direction === "COMMIT" && "ungraded" in clause.detection);
    const ungraded = firstUnplaced && "ungraded" in firstUnplaced.detection ? firstUnplaced.detection.ungraded : NOTHING_ADDED;
    return { verdict: null, ...ungraded, commitments };
  }

  /*
   * The plan's verdict is its harshest commitment's on conditions, then sized on the first-year cost
   * of every graded commitment together: two commitments of 30% each spend 60% of the cash, which
   * neither shows alone. Ties go to the larger commitment, then to the one written first.
   */
  const amountOf = (clause: Pick<ParsedPlanClause, "commitment">) => clause.commitment.annualUsd ?? -1;
  const severityOf = (clause: (typeof gradable)[number]) =>
    VERDICT_ORDER.indexOf(
      gradeDecision(assessment, { text: clause.text, lifecycle, category: clause.category, action: clause.action, reversible: clause.reversible, replacement: clause.replacement, profile, direction: clause.direction, commitment: clause.commitment, sizedUsd: null, sizedCount: 0 }).verdict,
    );
  const driver = gradable
    .map((clause) => ({ clause, severity: severityOf(clause) }))
    .reduce((best, next) =>
      next.severity > best.severity || (next.severity === best.severity && amountOf(next.clause) > amountOf(best.clause)) ? next : best,
    ).clause;
  const largest = gradable.reduce((best, next) => (amountOf(next) > amountOf(best) ? next : best));
  const amounts = gradable.flatMap((clause) => (clause.commitment.annualUsd === null ? [] : [clause.commitment.annualUsd]));
  const totalAnnualUsd = amounts.length === 0 ? null : amounts.reduce((sum, amount) => sum + amount, 0);

  const plan = gradeDecision(assessment, {
    text: driver.text,
    lifecycle,
    category: driver.category,
    action: driver.action,
    reversible: driver.reversible,
    replacement: driver.replacement,
    profile,
    direction: driver.direction,
    commitment: largest.commitment,
    sizedUsd: totalAnnualUsd,
    sizedCount: amounts.length,
    sizeSubject: gradable.length > 1 ? "This plan" : undefined,
  });
  /* The line is about the commitment that decided, so in a plan of several it names which. */
  const whatWouldChange = plan.whatWouldChange && gradable.length > 1 && plan.verdictDriver !== "SIZE"
    ? `For “${driver.text}”: ${plan.whatWouldChange.charAt(0).toLowerCase()}${plan.whatWouldChange.slice(1)}`
    : plan.whatWouldChange;
  return { ...plan, whatWouldChange, totalAnnualUsd, commitments };
};
