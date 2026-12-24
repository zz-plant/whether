import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { answerPages } from "../../../app/answers/decisionPages";
import { buildAnswerReading } from "../../../lib/answers/answerReading";
import { stageRunwayBand } from "../../../lib/report/company/runwayPlanner";
import type { TimeMachineRegimeEntry } from "../../../lib/timeMachine/timeMachineCache";

const month = (index: number, regime: TimeMachineRegimeEntry["regime"]): TimeMachineRegimeEntry => {
  const year = 2012 + Math.floor(index / 12);
  const monthOfYear = (index % 12) + 1;
  return {
    year,
    month: monthOfYear,
    recordDate: `${year}-${String(monthOfYear).padStart(2, "0")}-28`,
    regime,
    summary: "",
    tightness: 50,
    riskAppetite: 50,
  };
};

/* Freezing for 4 months, Cloudy 6, Freezing 8, Sunny 5, Freezing 2 (the stretch the record ends in). */
const series = [
  ...Array.from({ length: 4 }, () => "SCARCITY" as const),
  ...Array.from({ length: 6 }, () => "DEFENSIVE" as const),
  ...Array.from({ length: 8 }, () => "SCARCITY" as const),
  ...Array.from({ length: 5 }, () => "EXPANSION" as const),
  ...Array.from({ length: 2 }, () => "SCARCITY" as const),
].map((regime, index) => month(index, regime));

const assessment = (overrides: { twoYear?: number; tenYear?: number } = {}) => ({
  regime: "SCARCITY" as const,
  scores: { tightness: 88, riskAppetite: 41, baseRate: 4.31, baseRateUsed: "1M" as const, curveSlope: null },
  thresholds: { tightnessRegime: 70, riskAppetiteRegime: 50, baseRateTightness: 3.5 },
  inputs: [
    { id: "two-year" as const, value: overrides.twoYear ?? 4.1 },
    { id: "ten-year" as const, value: overrides.tenYear ?? 4.4 },
  ],
});

const adjustment = (mode: "seed" | "series-a", label: string) => ({
  mode,
  label,
  description: `${label} description.`,
  doNowAdjustments: [`${label} do one.`, `${label} do two.`, `${label} do three.`],
  avoidAdjustments: [`${label} avoid.`],
  watchAdjustments: [`${label} watch.`],
  thresholdEmphasis: "",
  reversalTriggerDiscipline: `${label} reverse.`,
});
const startupVariantPolicy = {
  adjustmentsByMode: { seed: adjustment("seed", "Seed"), "series-a": adjustment("series-a", "Series A") },
};

const build = (kind: Parameters<typeof buildAnswerReading>[0]["kind"], overrides?: { twoYear?: number; tenYear?: number }) =>
  buildAnswerReading({ kind, assessment: assessment(overrides), recordDateLabel: "Dec 14, 2026", series, startupVariantPolicy });

describe("the reading an answer page prints under its answer", () => {
  it("prints nothing for a page that names no reading", () => {
    assert.equal(build(undefined), null);
  });

  it("counts earlier stretches of the conditions and what followed them, and forecasts nothing", () => {
    const reading = build("conditions-run");
    assert.ok(reading);
    assert.equal(reading.heading, "How long Freezing conditions lasted before");
    assert.equal(reading.lines[0], "Conditions are Freezing as of Dec 14, 2026.");
    assert.ok(reading.lines.includes("Yes. Earlier Freezing stretches lasted 4 and 8 months. It's been Freezing for 2 months so far."), reading.lines.join(" | "));
    assert.ok(reading.lines.includes("After the 2 earlier Freezing stretches, conditions moved to Sunny once and Cloudy once."), reading.lines.join(" | "));
    assert.ok(reading.lines.some((line) => line.includes("a count, not a forecast")));
    assert.doesNotMatch(reading.lines.join(" "), /\bwill\b/);
  });

  it("reads the short rate and the gap between the 10-year and 2-year yields, and names the scores they feed", () => {
    const reading = build("rates");
    assert.ok(reading);
    assert.match(reading.lines[0] ?? "", /^The 1-month Treasury bill yields 4\.31% as of Dec 14, 2026\..*above 3\.50%\.$/);
    assert.match(reading.lines[1] ?? "", /the 10-year is 0\.30 percentage points above the 2-year/);
    assert.match(reading.lines[2] ?? "", /^Funding pressure is 88 of 100 \(conditions change at 70\) and risk appetite is 41 \(conditions change at 50\), which makes conditions Freezing\.$/);
    const inverted = build("rates", { twoYear: 4.6, tenYear: 4.2 });
    assert.match(inverted?.lines[1] ?? "", /0\.40 percentage points below the 2-year \(an inverted curve\)/);
  });

  it("prints a stage's guidance and the runway planner's band for that stage", () => {
    const seed = build("seed");
    assert.ok(seed);
    assert.equal(seed.lines[0], "Seed guidance in Freezing conditions: Seed description.");
    assert.ok(seed.lines.includes("Seed do two."));
    assert.ok(!seed.lines.includes("Seed do three."), "two do-now lines at most");
    const band = stageRunwayBand("SCARCITY", "seed");
    assert.equal(seed.lines.at(-1), `The runway planner's safe band for a Seed company in Freezing conditions is ${band.minMonths} to ${band.maxMonths} months, before any adjustment for your sector and growth rate.`);
    assert.deepEqual(stageRunwayBand("SCARCITY", "seed"), { minMonths: 21, maxMonths: 33 });
    assert.deepEqual(stageRunwayBand("EXPANSION", "series-a"), { minMonths: 11, maxMonths: 20 });
    assert.equal(build("series-a")?.heading, "What Freezing conditions mean at Series A");
  });

  it("is named by the four pages written for it, each a different reading", () => {
    const named = answerPages.filter((page) => page.liveSection).map((page) => [page.slug, page.liveSection]);
    assert.deepEqual(Object.fromEntries(named), {
      "when-will-the-startup-funding-market-recover": "conditions-run",
      "what-do-interest-rates-mean-for-startups": "rates",
      "is-now-a-good-time-to-start-a-company": "seed",
      "should-we-raise-a-series-a-now": "series-a",
    });
  });
});
