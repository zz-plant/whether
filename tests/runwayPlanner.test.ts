import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import {
  buildRunwayPlan,
  describeRunwayAgainstBand,
  describeRunwayPlanInYourNumbers,
  formatRunwayPlanCompactBlock,
  plannerSafeBand,
} from "../lib/report/runwayPlanner";

describe("runway planner", () => {
  it("computes actionable financial outputs for expansion with short runway", () => {
    const output = buildRunwayPlan({
      runway: 7,
      burn: 900000,
      revenue: 500000,
      growthRate: 24,
      sector: "consumer",
      stage: "series-a",
      regime: "EXPANSION",
      posture: "RISK_ON",
    });

    assert.equal(output.runwayRisk.level, "low");
    assert.ok(output.runwayRisk.macroRiskDownsideFlip > output.runwayRisk.macroRiskBase);
    assert.equal(output.raiseTimingWindow.startMonth, 1);
    assert.equal(output.raiseTimingWindow.endMonth, 4);
    assert.ok(output.burnAdjustmentRange.recommendedDeltaPercent <= output.burnAdjustmentRange.ceilingPercent);
    assert.ok(output.burnAdjustmentRange.recommendedDeltaPercent >= output.burnAdjustmentRange.floorPercent);
  });

  it("handles regime changes from expansion to mixed to scarcity with tighter risk and earlier raise windows", () => {
    const expansion = buildRunwayPlan({
      runway: 14,
      burn: 760000,
      revenue: 620000,
      growthRate: 15,
      sector: "b2b-saas",
      stage: "growth",
      regime: "EXPANSION",
      posture: "TRANSITION",
    });

    const mixed = buildRunwayPlan({
      runway: 14,
      burn: 760000,
      revenue: 620000,
      growthRate: 15,
      sector: "b2b-saas",
      stage: "growth",
      regime: "VOLATILE",
      posture: "TRANSITION",
    });

    const scarcity = buildRunwayPlan({
      runway: 14,
      burn: 760000,
      revenue: 620000,
      growthRate: 15,
      sector: "b2b-saas",
      stage: "growth",
      regime: "SCARCITY",
      posture: "SAFETY_MODE",
    });

    assert.ok(expansion.safeRunwayBand.minMonths < mixed.safeRunwayBand.minMonths);
    assert.ok(mixed.safeRunwayBand.minMonths < scarcity.safeRunwayBand.minMonths);
    assert.ok(expansion.raiseTimingWindow.startMonth >= mixed.raiseTimingWindow.startMonth);
    assert.ok(mixed.raiseTimingWindow.startMonth >= scarcity.raiseTimingWindow.startMonth);
    assert.ok(scarcity.runwayRisk.score >= mixed.runwayRisk.score);
    assert.ok(mixed.runwayRisk.score >= expansion.runwayRisk.score);
  });

  it("reflects stage and sector sensitivity in safe runway bands", () => {
    const seedInfrastructure = buildRunwayPlan({
      runway: 16,
      burn: 650000,
      revenue: 500000,
      growthRate: 11,
      sector: "infrastructure",
      stage: "seed",
      regime: "VOLATILE",
      posture: "TRANSITION",
    });

    const publicConsumer = buildRunwayPlan({
      runway: 16,
      burn: 650000,
      revenue: 500000,
      growthRate: 11,
      sector: "consumer",
      stage: "public",
      regime: "VOLATILE",
      posture: "TRANSITION",
    });

    assert.ok(seedInfrastructure.safeRunwayBand.minMonths > publicConsumer.safeRunwayBand.minMonths);
    assert.ok(seedInfrastructure.safeRunwayBand.maxMonths > publicConsumer.safeRunwayBand.maxMonths);
  });

  it("pushes scarcity with aggressive burn toward deeper cuts", () => {
    const output = buildRunwayPlan({
      runway: 10,
      burn: 1200000,
      revenue: 350000,
      growthRate: 6,
      sector: "infrastructure",
      stage: "seed",
      regime: "SCARCITY",
      posture: "SAFETY_MODE",
    });

    assert.equal(output.runwayRisk.level, "critical");
    assert.ok(output.burnAdjustmentRange.floorPercent <= -35);
    assert.equal(output.raiseTimingWindow.startMonth, 0);
    assert.match(output.boundedRules.burnDiscipline, /Pause new discretionary spend/i);
  });
});

describe("runway planner burn multiple", () => {
  it("never scores a company with some revenue as riskier than the same company with none", () => {
    const plan = (revenue: number) =>
      buildRunwayPlan({ runway: 20, burn: 150_000, revenue, growthRate: 10, sector: "b2b-saas", stage: "series-a", regime: "EXPANSION", posture: "RISK_ON" });
    const none = plan(0).runwayRisk.score;
    for (const revenue of [1_000, 10_000, 20_000, 37_500]) {
      assert.ok(plan(revenue).runwayRisk.score <= none, `$${revenue} of revenue scored above $0`);
    }
    // The case that read "start the raise now" at 20 months of runway.
    assert.equal(plan(20_000).raiseTimingWindow.startMonth, 2);
  });
});

describe("runway planner in dates and dollars", () => {
  const now = new Date("2026-10-01T12:00:00Z");
  const request = {
    runway: 10,
    burn: 300_000,
    revenue: 100_000,
    growthRate: 2,
    sector: "b2b-saas" as const,
    stage: "seed" as const,
  };
  const plan = buildRunwayPlan({ ...request, regime: "DEFENSIVE", posture: "SAFETY_MODE" });
  const numbers = describeRunwayPlanInYourNumbers(plan, request, now);

  it("counts the raise window and the cash-out month forward from today", () => {
    assert.equal(numbers.runsOut, "Cash runs out around Aug 2027 at today's net burn.");
    assert.match(numbers.raiseWindow, /^Start the raise (now|between [A-Z][a-z]{2} \d{4} and [A-Z][a-z]{2} \d{4})/);
  });

  it("states the burn change as dollars of spend and the runway it buys, holding cash constant", () => {
    const pct = plan.burnAdjustmentRange.recommendedDeltaPercent;
    assert.ok(pct < 0, "a defensive plan at 10 months cuts");
    const cut = (300_000 * -pct) / 100;
    const runwayAfter = Math.round(((10 * 200_000) / (200_000 - cut)) * 10) / 10;
    assert.ok(numbers.burnChange?.startsWith("About $"));
    assert.ok(numbers.burnChange?.includes(`runway goes from 10 to ${runwayAfter} months`), numbers.burnChange ?? "");
  });

  it("prices the gap to the safe band's floor in cash and in net burn", () => {
    const floor = plan.safeRunwayBand.minMonths;
    assert.ok(floor > 10);
    assert.match(numbers.floorGap ?? "", new RegExp(`under the ${floor}-month floor`));
    assert.match(numbers.floorGap ?? "", /At today's net burn, about \$[\d.]+[kM] more cash would close the gap\. Or cut net burn to \$\d+k a month/);
  });

  it("splits the floor gap into where the runway stands and what closes it", () => {
    const floor = plan.safeRunwayBand.minMonths;
    assert.equal(numbers.floorGap, `${describeRunwayAgainstBand(10, plan.safeRunwayBand).text} ${numbers.floorClose}`);
    assert.equal(describeRunwayAgainstBand(floor - 1, plan.safeRunwayBand).text, `1 month under the ${floor}-month floor.`);
    assert.equal(describeRunwayAgainstBand(floor, plan.safeRunwayBand).standing, "inside", "the floor itself is held");
    assert.equal(describeRunwayAgainstBand(plan.safeRunwayBand.maxMonths + 0.1, plan.safeRunwayBand).standing, "over");
  });

  it("gives the range to hold before any money is entered, and the same one after", () => {
    const { summary, ...band } = plannerSafeBand({ regime: "DEFENSIVE", stage: request.stage, sector: request.sector, growthRate: request.growthRate });
    assert.deepEqual(band, { minMonths: plan.safeRunwayBand.minMonths, maxMonths: plan.safeRunwayBand.maxMonths });
    assert.equal(summary, plan.safeRunwayBand.summary);
  });

  it("opens the paste on the runway and its dates, before the engine's own units", () => {
    const paste = formatRunwayPlanCompactBlock(plan, numbers);
    assert.ok(paste.startsWith("Our runway: 10 months.\n• Cash runs out around Aug 2027"), paste.slice(0, 120));
    assert.ok(paste.indexOf("Start the raise") < paste.indexOf("Runway risk:"));
  });

  it("drops the floor gap at or above the floor, and the cash-out month when nothing is spent down", () => {
    const comfortable = { ...request, runway: 40 };
    const comfortablePlan = buildRunwayPlan({ ...comfortable, regime: "EXPANSION", posture: "RISK_ON" });
    assert.equal(describeRunwayPlanInYourNumbers(comfortablePlan, comfortable, now).floorGap, null);

    const covered = { ...request, revenue: 300_000 };
    const coveredPlan = buildRunwayPlan({ ...covered, regime: "DEFENSIVE", posture: "SAFETY_MODE" });
    const coveredNumbers = describeRunwayPlanInYourNumbers(coveredPlan, covered, now);
    assert.equal(coveredNumbers.runsOut, null);
    assert.equal(coveredNumbers.floorGap, null);
  });

  it("dates the company's own runway lines, and says when one is already here", () => {
    const own = describeRunwayPlanInYourNumbers(plan, request, now, { raiseAtRunwayMonths: 6, hiringPauseAtRunwayMonths: 12 });
    // 10 months now, falling a month a month: 6 months arrives 4 calendar months out.
    assert.deepEqual(own.ownLines, [
      "Start raising at 6 months of runway: around Feb 2027.",
      "Pause hiring at 12 months of runway: you're there now, with 10 months left.",
    ]);
    assert.deepEqual(numbers.ownLines, [], "no lines set, none printed");
    assert.match(formatRunwayPlanCompactBlock(plan, own), /Our own runway lines:\n• Start raising at 6 months of runway: around Feb 2027\./);

    const covered = { ...request, revenue: 300_000 };
    const coveredPlan = buildRunwayPlan({ ...covered, regime: "DEFENSIVE", posture: "SAFETY_MODE" });
    assert.deepEqual(
      describeRunwayPlanInYourNumbers(coveredPlan, covered, now, { raiseAtRunwayMonths: 6 }).ownLines,
      [],
      "with nothing spent down, a runway line never arrives",
    );
  });

  it("adds the dated lines to the copy block only when it has them", () => {
    assert.doesNotMatch(formatRunwayPlanCompactBlock(plan), /Our runway/);
    const block = formatRunwayPlanCompactBlock(plan, numbers);
    assert.match(block, /Our runway: 10 months\.\n• Cash runs out around Aug 2027/);
  });
});

describe("runway planner: one runway, and no window after the cash", () => {
  const now = new Date("2026-10-01T12:00:00Z");

  it("closes the raise window by the month cash runs out", () => {
    // Cash $150k, spend $200k, revenue $100k: 1.5 months. The window used to close around Dec 2026, a month
    // after "Cash runs out around Nov 2026".
    const request = { runway: 1.5, burn: 200_000, revenue: 100_000, growthRate: 0, sector: "b2b-saas" as const, stage: "seed" as const };
    const plan = buildRunwayPlan({ ...request, regime: "EXPANSION", posture: "RISK_ON" });
    assert.ok(plan.raiseTimingWindow.endMonth <= request.runway, JSON.stringify(plan.raiseTimingWindow));
    const numbers = describeRunwayPlanInYourNumbers(plan, request, now);
    assert.equal(numbers.raiseWindow, "Start the raise now. The window closes around Nov 2026.");
    assert.equal(numbers.runsOut, "Cash runs out around Nov 2026 at today's net burn.");
  });

  it("opens the window now when it would otherwise open after the cash", () => {
    for (const runway of [0.3, 1, 2.5, 4]) {
      for (const regime of ["EXPANSION", "VOLATILE", "DEFENSIVE", "SCARCITY"] as const) {
        const plan = buildRunwayPlan({ runway, burn: 300_000, revenue: 250_000, growthRate: 30, sector: "consumer", stage: "public", regime, posture: "RISK_ON" });
        const { startMonth, endMonth } = plan.raiseTimingWindow;
        assert.ok(endMonth <= runway, `${regime} at ${runway}: closes at ${endMonth}`);
        assert.ok(startMonth === 0 || startMonth < endMonth, `${regime} at ${runway}: opens at ${startMonth}, closes at ${endMonth}`);
      }
    }
  });

  it("scores the runway the dated lines print, not one floored to a month", () => {
    // 0.3 months was scored as 1 and printed as 0.3. A tenth of a month is the profile's own floor.
    const request = { runway: 0.3, burn: 300_000, revenue: 0, growthRate: 0, sector: "b2b-saas" as const, stage: "seed" as const };
    const plan = buildRunwayPlan({ ...request, regime: "SCARCITY", posture: "SAFETY_MODE" });
    assert.ok(plan.raiseTimingWindow.endMonth <= 0.3, JSON.stringify(plan.raiseTimingWindow));
    assert.equal(describeRunwayPlanInYourNumbers(plan, request, now).runsOut, "Cash runs out around Oct 2026 at today's net burn.");
  });

  it("never tells a company under the floor that safe runway is some months out", () => {
    // It read as a wait. Runway falls a month a month; cash raised or burn cut is what closes the gap.
    const request = { runway: 15, burn: 180_000, revenue: 40_000, growthRate: 0, sector: "b2b-saas" as const, stage: "series-a" as const };
    const plan = buildRunwayPlan({ ...request, regime: "SCARCITY", posture: "SAFETY_MODE" });
    const paste = formatRunwayPlanCompactBlock(plan, describeRunwayPlanInYourNumbers(plan, request, now));
    assert.doesNotMatch(`${paste}\n${plan.raiseTimingWindow.summary}`, /months out/);
    assert.match(paste, /• Raise window: month \d+(\.\d+)? to \d+(\.\d+)?\./);
    assert.match(paste, /more cash would close the gap/);
  });
});
