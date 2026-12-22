import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";

const mockAny: any = mock;
let mockSearchParams = new URLSearchParams();
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/operate",
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({
    push: () => {},
    replace: () => {},
    prefetch: () => {},
  }),
}));

import { DecisionShieldPresetsSection } from "../app/operate/components/decisionShieldPresetsSection";
import { DecisionShieldPanel } from "../app/operate/components/decisionShieldPanel";
import { buildAssessmentFixture } from "./fixtures/reportFixtures";
import { Toast } from "@base-ui/react/toast";

const sampleAssessment = buildAssessmentFixture({
  regime: "DEFENSIVE",
  regimeTransition: null,
  scores: { tightness: 75, riskAppetite: 35, baseRate: 5.25, curveSlope: -0.15 },
  diagnostics: {
    tightnessVsThreshold: 5,
    riskAppetiteVsThreshold: -15,
    nearestThresholdDelta: 5,
    confidence: "HIGH",
    transitionWatch: false,
    intensity: "STANDARD",
  },
  description: "Defensive posture",
  constraints: [],
});

/** The panel as a page mounts it: the toast provider around it, for whatever the search params say. */
const renderPanel = () =>
  renderToStaticMarkup(
    createElement(
      Toast.Provider,
      null,
      createElement(DecisionShieldPanel, {
        assessment: sampleAssessment,
        recordDate: "2026-09-25",
      })
    )
  );

describe("DecisionShieldPresetsSection markup", () => {
  it("renders empty preset state when no presets are saved", () => {
    const markup = renderToStaticMarkup(
      createElement(DecisionShieldPresetsSection, {
        currentSelection: {
          lifecycle: "GROWTH",
          category: "HIRING",
          action: "HIRE",
        },
        onApplyPreset: () => {},
      })
    );

    assert.ok(markup.includes("Saved presets"));
    assert.ok(markup.includes("Keeps the 8 newest presets"));
    assert.ok(markup.includes("No presets yet. Save one to come back to this decision."));
    assert.ok(markup.includes("Or start from an example:"));
    assert.ok(markup.includes("Vendor discount for paying upfront"));
    assert.ok(markup.includes("Tech debt refactor"));
    assert.ok(markup.includes("Senior hire"));
    assert.ok(markup.includes("Restructure to cut spending"));
    assert.ok(markup.includes("Save preset"));
  });
});

import { PlanStressTestMode, ComparePlansMode } from "../app/operate/components/decisionShieldPlanModes";
import { companyFinancialProfileFor, stressTestDecisionPlan, compareDecisionPlans } from "../lib/decisionShield";
import { EMPTY_OPERATOR_PROFILE, type OperatorProfile } from "../lib/operatorProfile";

describe("DecisionShieldPlanModes markup", () => {
  /** The mode's markup for a plan and a profile; the setters stay inert, since markup is all these cases read. */
  const renderStressMode = ({
    planText,
    planReady,
    profile = EMPTY_OPERATOR_PROFILE,
    stressTestResult,
  }: {
    planText: string;
    planReady: boolean;
    profile?: OperatorProfile;
    stressTestResult: ReturnType<typeof stressTestDecisionPlan>;
  }) =>
    renderToStaticMarkup(
      createElement(PlanStressTestMode, {
        planText,
        setPlanText: () => {},
        planReady,
        profile,
        setProfileField: () => {},
        businessModel: "VC_BACKED",
        setBusinessModel: () => {},
        stressTestResult,
      })
    );

  /* Compact until used (2026-10-07): the step opened on runway, spend, model, a
     three-line box and a verdict panel announcing there was no verdict. Before a
     plan is typed it is one field and the examples; the figures and the verdict
     join once there is something to grade. This replaces a pin on the
     "Plan stress test" heading, which the mode switch above already names. */
  it("opens as one field and the examples, with no figures and no empty verdict", () => {
    const stressResult = stressTestDecisionPlan(sampleAssessment, { planText: "" });
    const markup = renderStressMode({ planText: "", planReady: false, stressTestResult: stressResult });

    assert.ok(markup.includes("id=\"decision-shield-plan-input\""));
    assert.ok(markup.includes("Try an example:"));
    assert.ok(markup.includes("Prepay a vendor for a discount"));
    assert.ok(markup.includes("Hire a senior person from a competitor"));
    assert.ok(markup.includes("Spend a sprint on tech debt"));
    assert.ok(markup.includes("Flexible contract terms"));
    // The examples are controls with the 44px floor, not 20px chips.
    assert.equal((markup.match(/class="weather-pill /g) ?? []).length, 4);
    assert.ok(!markup.includes("Runway (months)"), "the figures wait for a plan");
    assert.ok(!markup.includes("decision-shield-model"), "the model select waits for a plan");
    assert.ok(!markup.includes("Decision verdict"), "no verdict panel before there is a plan to grade");
    assert.ok(markup.includes("aria-live=\"polite\""), "the live region is mounted before the verdict arrives");
  });

  /* #1778: a plan of several commitments lists each with its call and figure; one commitment does not. */
  it("lists each commitment of a multi-clause plan, and no list for a single one", () => {
    const planText = "Hire 2 engineers at $15k a month each and sign a $120k annual AWS commit";
    const multi = renderStressMode({ planText, planReady: true, stressTestResult: stressTestDecisionPlan(sampleAssessment, { planText }) });
    assert.ok(multi.includes("Commitments in this plan"));
    assert.ok(multi.includes("Hire 2 engineers at $15k a month each: go ahead with limits (2 × $15k a month each → $360k in the first year)"));
    assert.ok(multi.includes("sign a $120k annual AWS commit: go ahead with limits ($120k a year)"));

    const single = renderStressMode({
      planText: "Hire 2 engineers",
      planReady: true,
      stressTestResult: stressTestDecisionPlan(sampleAssessment, { planText: "Hire 2 engineers" }),
    });
    assert.ok(!single.includes("Commitments in this plan"));
  });

  it("adds the figures and the verdict once a plan is typed", () => {
    const planText = "Hire 3 senior engineers @ $180k";
    const stressResult = stressTestDecisionPlan(sampleAssessment, { planText });
    const markup = renderStressMode({ planText, planReady: true, stressTestResult: stressResult });

    assert.ok(markup.includes("Runway (months)"));
    assert.ok(markup.includes("decision-shield-model"));
    assert.ok(markup.includes("Decision verdict"));
    // The sizing note names the spend box by its label, and says what revenue does to the sizing.
    assert.ok(markup.includes("Runway and monthly spend are optional"));
    assert.ok(!markup.includes("Runway and burn"));
    // The plan comes before the figures that size it.
    assert.ok(markup.indexOf("decision-shield-plan-input") < markup.indexOf("Runway (months)"));
  });

  it("says revenue covers spending, in the box and the sizing line, when runway and spend are both filled", () => {
    const profile = { version: 1 as const, runwayMonths: 14, monthlyBurnUsd: 100_000, monthlyRevenueUsd: 120_000 };
    const planText = "Hire 3 senior engineers @ $180k";
    const stressResult = stressTestDecisionPlan(sampleAssessment, {
      planText,
      companyProfile: companyFinancialProfileFor(profile, "VC_BACKED"),
    });
    const markup = renderStressMode({ planText, planReady: true, profile, stressTestResult: stressResult });
    assert.ok(markup.includes("Revenue covers your spending, so no runway is counting down."));
    assert.ok(markup.includes("Revenue covers your spending, so there is no burn to size it against"));
    assert.ok(!markup.includes("needs your cash or monthly burn"));
  });

  it("renders comparison templates in ComparePlansMode", () => {
    const cmpResult = compareDecisionPlans(sampleAssessment, "", "");
    const markup = renderToStaticMarkup(
      createElement(ComparePlansMode, {
        planText: "",
        setPlanText: () => {},
        planBText: "",
        setPlanBText: () => {},
        planReady: false,
        comparisonReady: false,
        comparisonResult: cmpResult,
      })
    );

    // No "Compare two plans" heading: the mode switch above it carries that name.
    assert.ok(markup.includes("Describe two plans to see which one fits this week"));
    assert.ok(markup.includes("Compare common tradeoffs:"));
    assert.ok(markup.includes("Vendor prepay vs. monthly flex"));
    assert.ok(markup.includes("Full-time hire vs. contractor"));
    assert.ok(markup.includes("Speculative feature vs. tech debt"));
    // Nothing typed, so no recommendation box asking for both plans.
    assert.ok(!markup.includes("Describe both plans to compare them."));
  });
});

describe("DecisionShieldPanel markup", () => {
  it("opens on the mode switch and one field, with nothing to copy yet", () => {
    const markup = renderPanel();

    assert.ok(markup.includes("id=\"decision-shield\""));
    // The step around it asks the question; the panel no longer asks it again.
    assert.ok(!markup.includes("Is this move safe right now?"));
    assert.ok(markup.includes("Describe a plan"));
    assert.ok(markup.includes("Compare two plans"));
    assert.ok(markup.includes("Pick from a list"));
    /* Before 2026-10-07 the row was always drawn, so Copy verdict on an empty box
       copied the list mode's default verdict, one the reader never saw. */
    assert.ok(!markup.includes("Decision verdict"));
    assert.ok(!markup.includes("Copy verdict"), "no verdict, so nothing to copy");
    assert.ok(!markup.includes("Copy link"));
    assert.ok(!markup.includes("Saved presets"), "dropdown presets section should not render in plan mode");
  });

  it("puts the copy and record actions after the verdict they act on", () => {
    mockSearchParams = new URLSearchParams({ planMode: "natural_language", plan: "Hire 2 staff engineers at $250k salary" });
    try {
      const markup = renderPanel();
      assert.ok(markup.includes("Copy verdict"));
      assert.ok(markup.includes("Copy link"));
      assert.ok(markup.indexOf("Decision verdict") < markup.indexOf("Copy verdict"), "the verdict comes before the copy action");
    } finally {
      mockSearchParams = new URLSearchParams();
    }
  });

  describe("opened from a copied plan link", () => {
    afterEach(() => {
      mockSearchParams = new URLSearchParams();
    });

    it("opens on the plan text and mode the link carries", () => {
      mockSearchParams = new URLSearchParams({
        planMode: "natural_language",
        plan: "Hire 2 staff engineers at $250k salary",
      });

      const markup = renderPanel();
      assert.ok(markup.includes("Hire 2 staff engineers at $250k salary"));
      assert.ok(markup.includes("Decision verdict"));
    });

    it("offers Copy verdict and Copy link for a comparison of two plans", () => {
      mockSearchParams = new URLSearchParams({
        planMode: "compare",
        plan: "Prepay annual SaaS vendor for $60k upfront to lock in 25% discount",
        planB: "Pay SaaS vendor $6k monthly on flexible rolling terms",
      });
      const compare = renderPanel();
      assert.ok(compare.includes("Copy verdict"), "the comparison is still copyable");
      assert.ok(compare.includes("Copy link"));
    });

    it("opens a dropdown link in dropdown mode rather than the plan box", () => {
      mockSearchParams = new URLSearchParams({ planMode: "dropdown" });

      const markup = renderPanel();
      assert.ok(markup.includes("Saved presets"), "dropdown presets render in dropdown mode");
    });
  });

  it("shows a plan with no rules as not graded, with no verdict badge or lines to follow", () => {
    const html = renderToStaticMarkup(
      <PlanStressTestMode
        planText="Raise prices from $9 to $19"
        setPlanText={() => {}}
        planReady
        profile={EMPTY_OPERATOR_PROFILE}
        setProfileField={() => {}}
        businessModel="BOOTSTRAPPED"
        setBusinessModel={() => {}}
        stressTestResult={{
          verdict: null,
          headline: "Not graded: this raises a price, and the stress test grades discounts, the opposite move.",
          nextStep: "It grades hiring.",
          answerTopic: "should-startups-raise-prices-now",
          commitments: [],
        }}
      />,
    );
    assert.match(html, /Not graded: this raises a price/);
    assert.match(html, /It grades hiring\./);
    assert.doesNotMatch(html, /Decision verdict/);
  });
});
