import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import {
  buildCanonicalBoundedDecisionRules,
  buildScopedVariantDecisionAdjustment,
  SPENDING_PAYBACK_BAR_MONTHS,
  startupVariantModes,
  type StartupVariantMode,
} from "../../../../lib/report/decisions/boundedDecisionRules";
import { buildHomeBriefModel } from "../../../../lib/report/homeBrief/homeBriefModel";
import { buildWeeklyCallContract } from "../../../../lib/report/brief/weeklyCallContract";
import { evaluateRegime } from "../../../../lib/regimeEngine";
import type { MacroSeriesReading, TreasuryData } from "../../../../lib/types";

const thresholds = { tightnessRegime: 62, riskAppetiteRegime: 48 };
const scores = { tightness: 55, riskAppetite: 60 };

const adjustmentFor = (mode: StartupVariantMode, runway?: { runwayBand?: "critical" | "tight" | "balanced" | "abundant"; runwayMonths?: number }) =>
  buildScopedVariantDecisionAdjustment({ mode, thresholds, scores, ...runway });

const treasury: TreasuryData = {
  record_date: "2026-08-31",
  fetched_at: "2026-08-31T09:00:00Z",
  source: "US Treasury",
  isLive: true,
  yields: { oneMonth: 4.3, threeMonth: 4.3, twoYear: 4.0, tenYear: 4.4 },
};

// The policy layer refuses a read with imputed macro inputs, and a refusal
// overrides every stage and runway rule — so the contract half needs real ones.
const macroSeries: MacroSeriesReading[] = (
  [
    ["BBB_CREDIT_SPREAD", "BBB", 1.8],
    ["CPI_YOY", "CPI", 3.1],
    ["UNEMPLOYMENT_RATE", "Unemployment", 4.2],
  ] as const
).map(([id, label, value]) => ({
  id,
  label,
  value,
  unit: "%",
  explanation: "",
  sourceLabel: "FRED",
  sourceUrl: "https://fred.stlouisfed.org/",
  formulaUrl: "/signals#formula-reference",
  record_date: "2026-08-01",
  fetched_at: "2026-08-02T00:00:00Z",
  isLive: true,
}));

const buildContract = (runway: { runwayBand?: "critical" | "tight" | "balanced" | "abundant"; runwayMonths?: number; startupVariantMode?: StartupVariantMode }) => {
  const assessment = evaluateRegime(treasury, undefined, macroSeries);
  assert.equal(assessment.policyAssessment.refusal.refused, false);
  const homeBriefModel = buildHomeBriefModel(
    {
      assessment,
      treasury,
      sensors: [],
      macroSeries,
      reportDynamics: { directionLabel: "deteriorating", changedSignals: [] },
      actionNowShort: "Hold net-new hiring and require reversible commitments.",
      startItems: ["Audit cloud compute commitments"],
      stopItems: ["Hold net-new hiring"],
      regimeAlert: null,
    },
    { startupVariantMode: runway.startupVariantMode, runwayBand: runway.runwayBand, runwayMonths: runway.runwayMonths },
  );
  return buildWeeklyCallContract({ assessment, homeBriefModel, ...runway });
};

describe("runway-scaled decision rules", () => {
  it("leaves every stage rule untouched with no runway or the balanced band", () => {
    for (const { mode } of startupVariantModes) {
      const base = adjustmentFor(mode);
      assert.deepEqual(adjustmentFor(mode, { runwayBand: "balanced" }), base);
      assert.deepEqual(adjustmentFor(mode, { runwayMonths: 18 }), base);
      assert.equal(base.runwayBand, undefined);
      assert.equal(base.runwayLabel, undefined);
    }
  });

  it("puts a cash gate in front of every stage rule under six months of runway", () => {
    for (const { mode } of startupVariantModes) {
      const base = adjustmentFor(mode);
      const critical = adjustmentFor(mode, { runwayBand: "critical" });

      assert.equal(critical.runwayBand, "critical");
      assert.equal(critical.runwayLabel, "<6 mo runway");
      // The gate leads; the stage rule follows rather than being replaced.
      assert.match(critical.doNowAdjustments[0] ?? "", /freeze non-revenue hires/i);
      assert.match(critical.doNowAdjustments[0] ?? "", /write down the payback/i);
      assert.ok(base.doNowAdjustments.every((line) => critical.doNowAdjustments.includes(line)));
      assert.match(critical.avoidAdjustments[0] ?? "", /follow-on financing/i);
      assert.match(critical.watchAdjustments[0] ?? "", /under six months of runway/i);
      // The reversal is a cash milestone, not a macro read.
      assert.match(critical.reversalTriggerDiscipline, /past six months/i);
      assert.doesNotMatch(critical.reversalTriggerDiscipline, /risk appetite|funding pressure/i);
      // The binding constraint is named, and not with the pause sentence again.
      assert.match(critical.thresholdEmphasis, /runway is your limit/i);
      assert.notEqual(critical.thresholdEmphasis, critical.watchAdjustments[0]);
    }
  });

  /* It promised the lines back at nine months, but at 6.5 the reader is in the tight band with the hold gone. */
  it("lifts the under-six gate at the band's own boundary", () => {
    const critical = adjustmentFor("seed", { runwayBand: "critical" });
    assert.match(critical.thresholdEmphasis, /once you have more than six months of cash/);
    assert.doesNotMatch(`${critical.thresholdEmphasis} ${critical.reversalTriggerDiscipline}`, /nine/);
  });

  it("never asks a bootstrapped company to close a round", () => {
    for (const runwayBand of ["critical", "tight"] as const) {
      const adjustment = adjustmentFor("bootstrapped", { runwayBand });
      const copy = [adjustment.reversalTriggerDiscipline, ...adjustment.doNowAdjustments, adjustment.thresholdEmphasis].join(" ");
      assert.doesNotMatch(copy, /round is signed|bridge financing|plan to raise/i);
    }
    // A funded company keeps them.
    assert.match(adjustmentFor("seed", { runwayBand: "critical" }).reversalTriggerDiscipline, /bridge financing/);
    assert.match(adjustmentFor("seed", { runwayBand: "tight" }).reversalTriggerDiscipline, /round is signed/);
  });

  it("bands a month figure the same way as an explicit band", () => {
    assert.deepEqual(adjustmentFor("seed", { runwayMonths: 4 }), adjustmentFor("seed", { runwayBand: "critical" }));
    assert.deepEqual(adjustmentFor("seed", { runwayMonths: 9 }), adjustmentFor("seed", { runwayBand: "tight" }));
    assert.deepEqual(adjustmentFor("seed", { runwayMonths: 30 }), adjustmentFor("seed", { runwayBand: "abundant" }));
    // A band wins over a figure that disagrees with it.
    assert.equal(adjustmentFor("seed", { runwayBand: "abundant", runwayMonths: 4 }).runwayBand, "abundant");
  });

  it("requires a payback case and starts raise planning between six and twelve months", () => {
    const tight = adjustmentFor("series-a", { runwayBand: "tight" });
    assert.equal(tight.runwayLabel, "6–12 mo runway");
    assert.match(tight.doNowAdjustments[0] ?? "", /only if the cash comes back inside 6 months/i);
    assert.match(tight.doNowAdjustments[1] ?? "", /if you plan to raise/i);
    assert.match(tight.watchAdjustments[0] ?? "", /net burn/i);
    assert.match(tight.reversalTriggerDiscipline, /twelve months|round is signed/i);
    // The stage's own emphasis still follows the gate.
    assert.ok(tight.thresholdEmphasis.endsWith(adjustmentFor("series-a").thresholdEmphasis));
  });

  /*
   * A tight runway said "every stage rule below now needs a nine-month payback
   * first" and asked "six to nine months" of every hire, over a Spending rule
   * that approves new spend only inside six. Tightening printed a looser bar.
   */
  it("never prints a payback bar looser than the Spending rule's at a tight runway", () => {
    const spending = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds, scores }).find((rule) => rule.area === "burn-discipline");
    assert.match(spending?.recommendation ?? "", new RegExp(`inside ${SPENDING_PAYBACK_BAR_MONTHS} months`));
    for (const { mode } of startupVariantModes) {
      const tight = adjustmentFor(mode, { runwayBand: "tight" });
      // The runway's own sentences: the gate before the stage's emphasis, and the first do-now.
      const gate = tight.thresholdEmphasis.slice(0, -adjustmentFor(mode).thresholdEmphasis.length);
      const bars = [gate, tight.doNowAdjustments[0] ?? ""].flatMap((line) =>
        [...line.matchAll(/(\d+|six|nine|twelve)[- ]months?/gi)].map((match) => match[1]),
      );
      assert.deepEqual(bars, [String(SPENDING_PAYBACK_BAR_MONTHS), String(SPENDING_PAYBACK_BAR_MONTHS)], `${mode}: ${gate}`);
      assert.doesNotMatch(`${gate} ${tight.doNowAdjustments[0]}`, /nine|six to/i);
    }
  });

  /*
   * Series A in a Freezing week read "Reverse the hold only after the trigger
   * clears", naming no line; each stage now names the restart line or lines the
   * area rules print, with their numbers.
   */
  it("names the area rules' restart lines in every stage's restart line", () => {
    const freezing = { tightnessRegime: 70, riskAppetiteRegime: 50 };
    const live = { tightness: 90, riskAppetite: 48 };
    const resumeFor = (mode: StartupVariantMode) =>
      buildScopedVariantDecisionAdjustment({ mode, thresholds: freezing, scores: live }).reversalTriggerDiscipline;

    assert.equal(
      resumeFor("series-a"),
      "Lift the hold once risk appetite is above 54 and conversion stays up for two weekly reviews.",
    );
    assert.match(resumeFor("seed"), /funding pressure falls below 66/);
    assert.match(resumeFor("series-b"), /funding pressure falls below 66 and risk appetite is above 54/);
    assert.match(resumeFor("growth"), /risk appetite is above 54/);
    assert.match(resumeFor("public"), /funding pressure falls below 66/);
    assert.match(resumeFor("bootstrapped"), /funding pressure falls below 66, risk appetite is above 54/);
    for (const { mode } of startupVariantModes) {
      assert.doesNotMatch(resumeFor(mode), /the trigger|the line\b|their restart lines/, mode);
      assert.match(resumeFor(mode), /\b(66|54)\b/, mode);
    }
  });

  it("offers a counter-cyclical move above 24 months without dropping the payback bar", () => {
    const base = adjustmentFor("series-b");
    const abundant = adjustmentFor("series-b", { runwayBand: "abundant" });
    assert.equal(abundant.runwayLabel, "24+ mo runway");
    assert.match(abundant.doNowAdjustments[0] ?? "", /recruit senior talent/i);
    assert.match(abundant.avoidAdjustments[0] ?? "", /payback bar/i);
    // The corridor still binds: the pause line and reversal are the stage's own.
    assert.deepEqual(abundant.watchAdjustments, base.watchAdjustments);
    assert.equal(abundant.reversalTriggerDiscipline, base.reversalTriggerDiscipline);
  });

  it("carries the runway band through the weekly call contract", () => {
    const uncalibrated = buildContract({});
    assert.equal(uncalibrated.runwayBand, undefined);
    assert.equal(uncalibrated.runwayLabel, undefined);

    const critical = buildContract({ runwayBand: "critical" });
    assert.equal(critical.runwayBand, "critical");
    assert.equal(critical.runwayLabel, "<6 mo runway");
    // With no stage chosen the default stage's rule is what the band reshapes.
    assert.match(critical.actionNow, /freeze non-revenue hires/i);
    assert.match(critical.pauseIf, /under six months of runway/i);
    assert.match(critical.resumeWhen ?? "", /bridge financing/i);
    // The band reshapes when a hold lifts, not where the call changes.
    assert.equal(critical.callChangesIf, uncalibrated.callChangesIf);
    assert.equal(uncalibrated.resumeWhen, undefined);
    assert.ok(critical.doNowBullets.includes(critical.actionNow));
    // The regime call itself is company-agnostic.
    assert.equal(critical.currentCall, uncalibrated.currentCall);
    assert.equal(critical.regimeStage, uncalibrated.regimeStage);

    const fromMonths = buildContract({ runwayMonths: 4 });
    assert.equal(fromMonths.runwayBand, "critical");
    assert.equal(fromMonths.actionNow, critical.actionNow);

    const balanced = buildContract({ runwayBand: "balanced" });
    assert.equal(balanced.runwayBand, "balanced");
    assert.equal(balanced.runwayLabel, undefined);
    assert.equal(balanced.actionNow, buildContract({ startupVariantMode: "series-a" }).actionNow);
  });

  it("scales the chosen stage, not the default, when both axes are set", () => {
    const contract = buildContract({ startupVariantMode: "bootstrapped", runwayBand: "abundant" });
    assert.match(contract.actionNow, /recruit senior talent/i);
    assert.equal(contract.stageScopedAdjustments?.bootstrapped.runwayLabel, "24+ mo runway");
    assert.equal(contract.stageScopedAdjustments?.bootstrapped.thresholdEmphasis, adjustmentFor("bootstrapped", { runwayBand: "abundant" }).thresholdEmphasis);
  });
});
