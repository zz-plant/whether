/**
 * Decision Shield unit tests for verdicts and guardrails.
 */
import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { companyFinancialProfileFor, evaluateDecision, stressTestDecisionPlan as runStressTest, type GradedPlan } from "../../lib/decisionShield";
import type { RegimeAssessment } from "../../lib/regimeEngine";
import { buildAssessmentFixture } from "../fixtures/reportFixtures";

type Scores = Partial<RegimeAssessment["scores"]>;

const stressTestDecisionPlan = (...args: Parameters<typeof runStressTest>): GradedPlan => {
  const plan = runStressTest(...args);
  if (plan.verdict === null) throw new Error(`Expected a verdict: ${plan.headline}`);
  return plan;
};

/** A reading sitting on its lines, with no transition on record: the regime and scores each case names are what it turns on. */
const readingIn = (regime: RegimeAssessment["regime"], scores: Scores) =>
  buildAssessmentFixture({
    regime,
    regimeTransition: null,
    scores,
    diagnostics: { tightnessVsThreshold: 0, riskAppetiteVsThreshold: 0, nearestThresholdDelta: 0, transitionWatch: false },
    constraints: [],
  });

const gradeGrowthHire = (assessment: RegimeAssessment) =>
  evaluateDecision(assessment, { lifecycle: "GROWTH", category: "HIRING", action: "HIRE" });

describe("decision shield verdicts", () => {
  it("flags hiring as dangerous in scarcity", () => {
    const output = gradeGrowthHire(readingIn("SCARCITY", { tightness: 100, riskAppetite: 20, baseRate: 5.5, curveSlope: -0.4 }));

    assert.equal(output.verdict, "DANGEROUS");
    assert.ok(output.guardrail.length > 0);
  });

  it("marks expansion hiring as safe with a guardrail", () => {
    const output = gradeGrowthHire(readingIn("EXPANSION", { tightness: 20, riskAppetite: 80, baseRate: 3.1, curveSlope: 1.1 }));

    assert.equal(output.verdict, "SAFE");
    assert.ok(output.guardrail.length > 0);
  });

  it("returns reversal triggers tied to thresholds", () => {
    const assessment = readingIn("DEFENSIVE", { tightness: 75, riskAppetite: 60, baseRate: 5.4, curveSlope: 0.3 });

    const output = evaluateDecision(assessment, {
      lifecycle: "SCALE",
      category: "PRICING",
      action: "DISCOUNT",
    });

    assert.match(output.reversalTrigger, /funding pressure \(now 75\) falls to 64 or below/);
    assert.match(output.reversalTrigger, /risk appetite \(now 60\) falls to 44 or below/);
  });

  /* A hire waits on Hiring's own lines, the ones the table on the same page prints (76/44 and
     66/54), not on the lines where conditions can change (2026-12-22). */
  it("waits on the move's own area, held or running", () => {
    const output = gradeGrowthHire(readingIn("EXPANSION", { tightness: 20, riskAppetite: 80, baseRate: 3.1, curveSlope: 1.1 }));

    assert.equal(
      output.reversalTrigger,
      "This area is running. Pause net-new hiring if funding pressure rises above 76 or risk appetite falls below 44. Funding pressure is 20 and risk appetite is 80 now.",
    );
    const held = gradeGrowthHire(readingIn("SCARCITY", { tightness: 90, riskAppetite: 47, baseRate: 4.31, curveSlope: 0.17 }));
    assert.equal(
      held.reversalTrigger,
      "Restart the held roles when funding pressure falls below 66 and risk appetite is above 54. Funding pressure is 90 and risk appetite is 47 now.",
    );
  });

  it("applies lifecycle context to tighten discovery-stage verdicts", () => {
    const assessment = readingIn("EXPANSION", { tightness: 20, riskAppetite: 80, baseRate: 3.1, curveSlope: 1.1 });

    const output = evaluateDecision(assessment, {
      lifecycle: "DISCOVERY",
      category: "HIRING",
      action: "HIRE",
    });

    assert.equal(output.verdict, "RISKY");
  });

});

/**
 * A benign regime, so anything that moves a verdict in these cases moved because
 * of the plan's size rather than the week's posture. EXPANSION grades HIRE as
 * SAFE, which leaves two clear rungs of escalation to observe.
 */
const buildExpansionAssessment = () =>
  buildAssessmentFixture({
    regime: "EXPANSION",
    regimeTransition: null,
    scores: { tightness: 40, riskAppetite: 70, baseRate: 3.2, curveSlope: 0.5 },
    diagnostics: {
      tightnessVsThreshold: 0,
      riskAppetiteVsThreshold: 0,
      nearestThresholdDelta: 20,
      confidence: "HIGH",
      transitionWatch: false,
      intensity: "STANDARD",
    },
    constraints: [],
    thresholds: { baseRateTightness: 3.5 },
    policyAssessment: { posture: "RISK_ON", governanceParameters: { hiringThreshold: "MODERATE" } },
  });

/** The benign reading under a harder week: the regime and scores move, everything else holds. */
const defensiveAt = (scores: Scores): RegimeAssessment => {
  const base = buildExpansionAssessment();
  return { ...base, regime: "DEFENSIVE", scores: { ...base.scores, ...scores } };
};

/** $150k a month against 18 months of runway — $2.7m of cash to divide into. */
const cashProfile = { runwayMonths: 18, monthlyBurnUsd: 150_000 };

/** A plan graded in the benign week; `request` carries what the case adds to the plan's words. */
const grade = (planText: string, request: Omit<Parameters<typeof runStressTest>[1], "planText"> = {}) =>
  stressTestDecisionPlan(buildExpansionAssessment(), { planText, ...request });

/** The same, for a plan the case expects to come back without a verdict. */
const gradeOrDecline = (planText: string) => runStressTest(buildExpansionAssessment(), { planText });

describe("stress test — sizing the plan against available cash", () => {
  it("no longer grades every commitment the same regardless of size", () => {
    const small = grade("hire 1 junior contractor at $60k", { companyProfile: cashProfile });
    const huge = grade("hire 40 senior engineers at $250k each", { companyProfile: cashProfile });

    assert.equal(small.verdict, "SAFE");
    assert.equal(huge.verdict, "DANGEROUS");
  });

  it("escalates exactly one rung between the elevated and severe lines", () => {
    // $700k of $2.7m is 26%: over the 25% line, under the 50% one.
    const elevated = grade("a $700k platform contract", { category: "INFRASTRUCTURE", companyProfile: cashProfile });
    assert.equal(elevated.verdict, "RISKY");
    assert.match(elevated.sizingNote, /one step more cautious/);
  });

  it("shows the arithmetic in the reader's own numbers", () => {
    const result = grade("Hiring 3 senior engineers @ $180k", { companyProfile: cashProfile });
    assert.equal(result.commitment.annualUsd, 540_000);
    assert.match(result.sizingNote, /\$540k in the first year is 20% of \$150k a month of net burn × 18 months of runway/);
  });

  it("refuses to size the plan when no cash figure was supplied, rather than guessing burn", () => {
    const result = grade("hire 40 senior engineers at $250k each", { companyProfile: { runwayMonths: 18 } });
    assert.equal(result.runwayShare, null);
    assert.equal(result.verdict, "SAFE");
    assert.match(result.sizingNote, /To size it, add your cash, or your runway and monthly spend/);
  });

  it("shows net burn as spend less revenue when the operator's revenue went into it", () => {
    // Runway 12, spend $200k, revenue $150k: this printed "90% of $50k a month × 12 months", and $50k was on no screen.
    const companyProfile = companyFinancialProfileFor(
      { version: 1, runwayMonths: 12, monthlyBurnUsd: 200_000, monthlyRevenueUsd: 150_000 },
      "VC_BACKED",
    );
    const result = grade("Hire 3 senior engineers @ $180k", { companyProfile });
    assert.match(result.sizingNote, /is 90% of \$50k a month of net burn \(\$200k spend less \$150k revenue\) × 12 months of runway/);
  });

  it("holds a new cost when the company gave zero cash, and doesn't ask for cash it was given", () => {
    const of = (figures: Partial<Parameters<typeof companyFinancialProfileFor>[0]>) => ({ companyProfile: companyFinancialProfileFor({ version: 1, ...figures }, "VC_BACKED") });
    const broke = of({ cashUsd: 0, monthlyBurnUsd: 90_000, monthlyRevenueUsd: 20_000 });

    const hire = grade("Hire 2 engineers at $180k each", broke);
    assert.equal(hire.verdict, "DANGEROUS");
    assert.equal(hire.headline, "Hire: hold this week, because there's no cash to pay for it.");
    assert.equal(hire.sizingNote, "$360k in the first year, and there's no cash in the bank to pay for it.");
    assert.equal(hire.financialImpactSummary, "There's no cash in the bank, and spending is more than revenue.");
    assert.equal(hire.whatWouldChange, "Cash in the bank to pay for it, or revenue that covers your spending.");

    /* An amount, spend and a trial period change nothing about having no cash. */
    for (const plan of ["Hire an engineer", "Hire a contractor month to month at $8k a month", "Hire a replacement for the engineer who left"]) {
      assert.equal(grade(plan, broke).verdict, "DANGEROUS", plan);
      assert.equal(grade(plan, of({ cashUsd: 0 })).verdict, "DANGEROUS", plan);
      assert.equal(grade(plan, of({ runwayMonths: 0, monthlyBurnUsd: 90_000 })).verdict, "DANGEROUS", plan);
    }
    const freezing = stressTestDecisionPlan(readingIn("SCARCITY", { tightness: 90, riskAppetite: 47 }), { planText: "Hire an engineer", ...broke });
    assert.match(freezing.whatWouldChange ?? "", /12 months of runway/);

    /* What brings cash in, saves it, or is paid from revenue is graded as it was. */
    for (const plan of ["Pause hiring", "Offer a 20% discount for a year paid up front"]) {
      assert.equal(grade(plan, broke).headline, grade(plan).headline, plan);
    }
    const covered = grade("Hire 2 engineers at $180k each", of({ cashUsd: 0, monthlyBurnUsd: 90_000, monthlyRevenueUsd: 95_000 }));
    assert.equal(covered.verdict, "SAFE");
    assert.match(covered.sizingNote, /Revenue covers your spending, but there's no cash in the bank to size it against/);
  });

  it("says revenue covers spending instead of asking for runway and spend already entered", () => {
    // Runway 14, spend $100k, revenue $120k: this said "sizing it needs your cash or monthly burn" with both filled.
    const typed = companyFinancialProfileFor({ version: 1, runwayMonths: 14, monthlyBurnUsd: 100_000, monthlyRevenueUsd: 120_000 }, "VC_BACKED");
    const result = grade("Hire 3 senior engineers @ $180k", { companyProfile: typed });
    assert.equal(result.runwayShare, null);
    assert.equal(
      result.sizingNote,
      "Read $540k for the first year. Revenue covers your spending, so there is no burn to size it against. Add your cash in the bank to size it. For now the verdict is based on conditions alone.",
    );

    // With the cash in, it is sized against the cash.
    const withCash = companyFinancialProfileFor({ version: 1, cashUsd: 1_400_000, monthlyBurnUsd: 100_000, monthlyRevenueUsd: 120_000 }, "VC_BACKED");
    const sized = grade("Hire 3 senior engineers @ $180k", { companyProfile: withCash });
    assert.match(sized.sizingNote, /is 39% of \$1\.4M cash on hand/);
  });

  it("says the plan carried no amount instead of treating it as free", () => {
    const result = grade("open a London office", { companyProfile: cashProfile });
    assert.equal(result.commitment.annualUsd, null);
    assert.match(result.sizingNote, /No amount in the plan/);
  });

  it("does not let the word 'reversible' talk a large commitment back down", () => {
    // The reversibility upgrade runs before sizing precisely so this holds.
    const result = grade("hire 40 senior engineers at $250k each, reversible", { companyProfile: cashProfile });
    assert.equal(result.verdict, "DANGEROUS");
  });
});

describe("stress test — detection confidence", () => {
  it("gives no verdict for a sentence that names no decision it has rules for", () => {
    for (const planText of [
      "asdf qwerty",
      "Spend $300 a month on Google ads for six weeks",
      "Quit my contract work to go full time on my SaaS",
      "Repay 20% of loan principal",
    ]) {
      const result = gradeOrDecline(planText);
      assert.equal(result.verdict, null, planText);
      assert.match(result.headline, /^Not graded/, planText);
    }
  });

  it("does not read money coming in as a cost, or a price rise as a discount", () => {
    for (const planText of ["Take a $50k angel check", "Raise a $2M seed round to hire 3 engineers", "Raise capital this quarter"]) {
      const result = gradeOrDecline(planText);
      assert.equal(result.verdict, null, planText);
      assert.ok(result.verdict === null && result.answerTopic === "should-startups-raise-capital-now", planText);
    }
    for (const planText of ["Raise prices from $9 to $19 a month", "Raise my price to $19", "Increase our annual pricing", "Ship a price increase"]) {
      const result = gradeOrDecline(planText);
      assert.equal(result.verdict, null, planText);
      assert.ok(result.verdict === null && result.answerTopic === "should-startups-raise-prices-now", planText);
    }
  });

  it("reads buying a company as an acquisition, and not every purchase with the word in it", () => {
    for (const planText of ["Buy a smaller competitor", "Buying our rival", "buy company", "Acquiring a startup in Berlin"]) {
      assert.equal(grade(planText).detectedCategory, "M_AND_A", planText);
    }
    for (const planText of ["Buy a company car", "Buy more laptops", "Buy business insurance"]) {
      assert.equal(gradeOrDecline(planText).verdict, null, planText);
    }
  });

  it("reads annual contracts in the plural as it does in the singular, and does not call them a discount", () => {
    for (const planText of ["Move customers to an annual contract", "Move customers to annual contracts"]) {
      const result = grade(planText);
      assert.equal(result.detectedCategory, "PRICING", planText);
      assert.match(result.headline, /^Annual contract: /, planText);
    }
    assert.match(grade("Sign a vendor deal").headline, /^This deal: /);
    assert.match(grade("Offer a 20% discount on annual contracts").headline, /^Discount: /);
  });

  it("sends venture debt and a secondary sale to the answers that cover them", () => {
    const debt = gradeOrDecline("Raise $2M of venture debt");
    assert.ok(debt.verdict === null && debt.answerTopic === "should-startups-take-venture-debt-now");
    for (const planText of [
      "Run a tender offer for employees",
      "Offer engineers a secondary sale",
      "Tender offer so early employees can sell shares",
      "Run a tender offer for employees at our startup",
      "Our startup will run a tender offer for employees",
      "Run a tender offer for employees before a competitor poaches them",
    ]) {
      const secondary = gradeOrDecline(planText);
      assert.ok(secondary.verdict === null && secondary.answerTopic === "should-startups-change-compensation-now", planText);
    }
  });

  it("grades a tender offer for a company as the acquisition it is", () => {
    for (const planText of ["Acquire a competitor through a tender offer", "Make a tender offer for a competitor", "Make a tender offer for a smaller competitor", "Launch a tender offer for our rival", "Launch a tender offer to buy a startup", "Buy a smaller competitor via tender offer", "Merger structured as a tender offer"]) {
      assert.equal(grade(planText).detectedCategory, "M_AND_A", planText);
    }
  });

  it("still grades the discount side of pricing, in the plural too", () => {
    const result = grade("Cut prices 20% with discounts for annual prepay");
    assert.equal(result.detectedAction, "DISCOUNT");
  });

  it("lets a caller who knows the kind of decision grade what the wording could not", () => {
    const result = grade("Raise prices from $9 to $19", { category: "PRICING" });
    assert.equal(result.detectedCategory, "PRICING");
  });

  it("reports a real keyword match as matched", () => {
    assert.equal(grade("signing a $50k annual cloud commit").detectedCategory, "INFRASTRUCTURE");
    assert.equal(grade("Prepay annual SaaS vendor for $60k to lock in a 25% discount").detectedCategory, "PRICING");
    assert.equal(grade("Allocate 40% sprint capacity to tech debt refactor").detectedCategory, "ROADMAP");
    assert.equal(grade("Poach 1 principal architect from competitor").detectedCategory, "HIRING");
    assert.equal(grade("Shift enterprise renewals from $60k ARR commit to usage flex").detectedCategory, "PRICING");
  });

  it("does not read a bare role noun as a hire", () => {
    // "lead" and "principal" claimed both of these as hires, ahead of the pricing check.
    assert.equal(grade("Reduce sales lead time with a pricing discount").detectedCategory, "PRICING");
    assert.equal(gradeOrDecline("Repay 20% of loan principal").verdict, null);
    assert.equal(grade("Hire 1 principal architect at $240k during competitor freeze").detectedCategory, "HIRING");
  });

  it("reads recruit and numbered add/open as hiring, without claiming a bare office", () => {
    // The role-noun removal dropped "recruit", which is unambiguous; "add"/"open"
    // need a number, so "open a London office" stays an office, not a hire.
    assert.equal(grade("Recruit 1 principal architect to rebuild our architecture").detectedCategory, "HIRING");
    assert.equal(grade("Add 3 engineers to the platform team").detectedCategory, "HIRING");
    assert.notEqual(grade("open a London office").detectedCategory, "HIRING");
  });

  it("reads a numbered add of machines as infrastructure, not a hire", () => {
    // `whether check "add 3 AWS GPU nodes"` came back "Hire is considered DANGEROUS".
    assert.equal(grade("add 3 AWS GPU nodes").detectedCategory, "INFRASTRUCTURE");
    assert.equal(grade("Add 4 Kubernetes nodes to the cluster").detectedCategory, "INFRASTRUCTURE");
    assert.equal(grade("Add 3 engineers to the GPU cluster team").detectedCategory, "HIRING");
  });

  it("treats an explicit category override as matched, not assumed", () => {
    const result = grade("asdf qwerty", { category: "PRICING" });
    assert.equal(result.detectedCategory, "PRICING");
  });
});

describe("stress test — runway prose matches the rule it applies", () => {
  it("quotes the same month count the check uses", () => {
    const result = stressTestDecisionPlan(defensiveAt({ tightness: 80, riskAppetite: 60 }), {
      planText: "hire 2 engineers",
      companyProfile: { runwayMonths: 9 },
    });

    assert.equal(result.verdict, "DANGEROUS");
    assert.match(result.financialImpactSummary ?? "", /Runway of 9 months is under the 12-month line/);
  });

  it("does not shrink a monthly commitment by a hyphenated runway aside", () => {
    // "9-month" here modifies runway, not the commitment: the $10k/mo runs a
    // full year, not 9 months.
    const result = grade("Pay $10k/mo while maintaining a 9-month runway", { category: "INFRASTRUCTURE", companyProfile: cashProfile });
    assert.equal(result.commitment.annualUsd, 120_000);
  });
});

describe("stress test — the headline names what actually decided", () => {
  it("does not credit the week for a call the week did not make", () => {
    const sizeDriven = grade("hire 40 senior engineers at $250k each", { companyProfile: cashProfile });
    assert.equal(sizeDriven.verdictDriver, "SIZE");
    assert.equal(
      sizeDriven.headline,
      "Hire: hold this week because of its size.",
    );
  });

  it("keeps the regime framing when the regime is what decided", () => {
    const regimeDriven = grade("hire 1 junior contractor at $60k", { companyProfile: cashProfile });
    assert.equal(regimeDriven.verdictDriver, "REGIME");
    assert.equal(regimeDriven.headline, "Hire: fits this week in Sunny conditions.");
  });
});

describe("stress test — bootstrapped mode calibration", () => {
  it("decouples VC fundraising assumptions and warns on operating reserves when runway is critical", () => {
    const defensive = defensiveAt({ tightness: 80, riskAppetite: 35, baseRate: 5.25, curveSlope: -0.2 });

    const vcResult = stressTestDecisionPlan(defensive, {
      planText: "hire 2 engineers",
      companyProfile: { runwayMonths: 6, businessModel: "VC_BACKED" },
    });
    assert.ok(vcResult.fragileAssumptions.some((a) => a.includes("raising in Cloudy conditions is hard")));
    assert.ok(vcResult.fragileAssumptions.some((a) => a.includes("Assumes investors will fund fast burn")));

    const bootstrappedResult = stressTestDecisionPlan(defensive, {
      planText: "hire 2 engineers",
      companyProfile: { runwayMonths: 6, businessModel: "BOOTSTRAPPED" },
    });
    assert.ok(bootstrappedResult.fragileAssumptions.some((a) => a.includes("Cloudy conditions leave little room for operating losses")));
    assert.ok(!bootstrappedResult.fragileAssumptions.some((a) => a.includes("raising in Cloudy conditions is hard")));
    assert.ok(!bootstrappedResult.fragileAssumptions.some((a) => a.includes("Assumes investors will fund fast burn")));
    assert.ok(!bootstrappedResult.fragileAssumptions.some((a) => a.includes("Assumes you can still raise or refinance on good terms")));
  });

  it("upgrades RISKY to SAFE when bootstrapped with strong gross margin (>= 70%)", () => {
    /* With New bets running: an area on hold holds a bootstrapped plan too. */
    const defensive = defensiveAt({ tightness: 75, riskAppetite: 60, baseRate: 5.25, curveSlope: 0.1 });

    const lowMargin = stressTestDecisionPlan(defensive, {
      planText: "expand product into new vertical",
      companyProfile: { runwayMonths: 18, businessModel: "BOOTSTRAPPED", grossMarginPct: 45 },
    });
    assert.ok(lowMargin.fragileAssumptions.some((a) => a.includes("Gross margin (45%) leaves little buffer")));

    const highMargin = stressTestDecisionPlan(defensive, {
      planText: "expand product into new vertical",
      companyProfile: { runwayMonths: 18, businessModel: "BOOTSTRAPPED", grossMarginPct: 80 },
    });
    assert.equal(highMargin.verdict, "SAFE");
    assert.match(highMargin.financialImpactSummary ?? "", /Bootstrapped with 80% gross margin/);
  });
});

describe("stress test — the fallback assumption matches the scores", () => {
  const tight = defensiveAt({ tightness: 80, riskAppetite: 35, baseRate: 5.25, curveSlope: 0.2 });

  it("does not call funding loose for a bootstrapped plan with no margin entered", () => {
    const result = stressTestDecisionPlan(tight, {
      planText: "hire 2 engineers",
      companyProfile: { runwayMonths: 18, businessModel: "BOOTSTRAPPED" },
    });
    assert.ok(!result.fragileAssumptions.some((a) => a.includes("Funding is loose")));
    assert.deepEqual(result.fragileAssumptions, [
      "Assumes customer revenue keeps paying for this. Funding is tight now, and raising to cover a shortfall would be costly.",
    ]);
  });

  it("keeps the loose-funding line when the scores are loose", () => {
    const result = grade("hire 2 engineers", { companyProfile: { runwayMonths: 18, businessModel: "BOOTSTRAPPED" } });
    assert.deepEqual(result.fragileAssumptions, [
      "Funding is loose now. Watch for the short-term borrowing rate moving above 3.20%.",
    ]);
  });
});

describe("a plan's structure and size", () => {
  it("grades a monthly rolling plan above an annual prepay when pricing starts RISKY", () => {
    const cloudy = defensiveAt({ tightness: 75, riskAppetite: 60, baseRate: 5.25, curveSlope: 0.2 });
    const verdict = (planText: string) => stressTestDecisionPlan(cloudy, { planText }).verdict;
    assert.equal(verdict("Prepay annual SaaS vendor for $60k upfront to lock in 25% discount"), "RISKY");
    assert.equal(verdict("Pay SaaS vendor $6k monthly on flexible rolling terms"), "SAFE");
  });

  it("sizes the hire at $400k and the contractor at $45k", () => {
    const companyProfile = { cashBalanceUsd: 500_000 };
    const hire = grade("Hire 2 full-time senior engineers at $200k each", { companyProfile });
    const contractor = grade("Engage 1 specialized contractor for 3 months at $15k/mo", { companyProfile });
    assert.equal(hire.commitment.annualUsd, 400_000);
    assert.equal(contractor.commitment.annualUsd, 45_000);
    assert.equal(hire.verdict, "DANGEROUS");
  });
});
