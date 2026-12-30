import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildWeeklyLockCommitment, deriveDecisionKnobs } from "../../../../lib/report/decisions/decisionKnobs";

describe("deriveDecisionKnobs", () => {
  it("uses committed state labels and rationale", () => {
    const knobs = deriveDecisionKnobs({
      committedState: "EXPANSION",
      transition: {
        pending: false,
        committed: false,
        candidateState: "EXPANSION",
        transitionReason: "No threshold crossing changed the committed state.",
      },
      nearestThresholdGap: 4,
      weakSignalCount: 2,
      tightnessScore: 15,
      riskAppetiteScore: 85,
    });

    const approvalVelocity = knobs.find((item) => item.key === "approvalVelocity");
    const experimentTolerance = knobs.find((item) => item.key === "experimentTolerance");

    assert.ok(approvalVelocity);
    assert.ok(experimentTolerance);
    assert.equal(approvalVelocity.levelLabels[3], "3 · Fast");
    assert.equal(experimentTolerance.levelLabels[3], "3 · High");
    assert.equal(typeof approvalVelocity.rationale, "string");
    assert.notEqual(approvalVelocity.rationale.length, 0);
  });

  it("applies conservative pending bias before transition commitment", () => {
    const knobs = deriveDecisionKnobs({
      committedState: "EXPANSION",
      transition: {
        pending: true,
        committed: false,
        candidateState: "VOLATILE",
        transitionReason: "Risk appetite crossed below 50.",
      },
      nearestThresholdGap: 3,
      weakSignalCount: 1,
      tightnessScore: 60,
      riskAppetiteScore: 55,
    });

    const approvalVelocity = knobs.find((item) => item.key === "approvalVelocity");
    const reversibility = knobs.find((item) => item.key === "reversibility");

    // With continuous playbook: tightness=60/riskAppetite=55 pulls toward moderate knob values.
    // EXPANSION base (3) blended with continuous interpolation, then pending bias (-1) applied.
    assert.equal(approvalVelocity?.value, 1);
    assert.equal(approvalVelocity?.delta, -1);
    // Reversibility: EXPANSION base is 1, continuous raises it, pending bias (+1) adds conservatism
    assert.ok(typeof reversibility?.value === "number", "reversibility should have a numeric value");
    assert.equal(reversibility?.delta, 1);
  });
});

describe("buildWeeklyLockCommitment", () => {
  it("returns the edges of the reading's quadrant and owner cadence", () => {
    const commitment = buildWeeklyLockCommitment({
      regime: "DEFENSIVE",
      tightnessRegime: 70,
      riskAppetiteRegime: 45,
      confidenceDegraded: false,
      freshnessDegraded: false,
    });

    /* Cloudy sits above the funding-pressure line and above the risk-appetite
       line: it changes by falling six points past either. */
    assert.deepEqual(commitment.flipConditions, ["Funding pressure at 64 or below for two readings in a row", "Risk appetite at 39 or below for two readings in a row"]);
    assert.deepEqual(
      commitment.flipLines.map((lines) => lines.map(({ metric, operator, value }) => ({ metric, operator, value }))),
      [[{ metric: "tightness", operator: "<=", value: 64 }], [{ metric: "riskAppetite", operator: "<=", value: 39 }]],
    );
    assert.match(commitment.ownerCadence, /next weekly review/);
    assert.equal(commitment.trustMarkers.length, 0);
  });

  it("adds compact trust markers and tighter cadence when trust is degraded", () => {
    const commitment = buildWeeklyLockCommitment({
      regime: "VOLATILE",
      tightnessRegime: 62,
      riskAppetiteRegime: 52,
      confidenceDegraded: true,
      freshnessDegraded: true,
    });

    assert.deepEqual(commitment.trustMarkers, ["Room before a change: little", "Freshness: Stale"]);
    assert.deepEqual(commitment.flipConditions, ["Funding pressure at 68 or above for two readings in a row", "Risk appetite at 58 or above for two readings in a row"]);
    assert.match(commitment.ownerCadence, /daily until live data/);
  });
});

describe("buildWeeklyLockCommitment across the four conditions", () => {
  const exits = (regime: "SCARCITY" | "DEFENSIVE" | "VOLATILE" | "EXPANSION") =>
    buildWeeklyLockCommitment({ regime, tightnessRegime: 70, riskAppetiteRegime: 50, confidenceDegraded: false, freshnessDegraded: false })
      .flipConditions;

  it("names the lines each quadrant leaves by, six points past them, never a restart line", () => {
    const [pressureFalls, pressureRises] = ["Funding pressure at 64 or below for two readings in a row", "Funding pressure at 76 or above for two readings in a row"];
    const [appetiteFalls, appetiteRises] = ["Risk appetite at 44 or below for two readings in a row", "Risk appetite at 56 or above for two readings in a row"];
    assert.deepEqual(exits("SCARCITY"), [pressureFalls, appetiteRises]);
    assert.deepEqual(exits("DEFENSIVE"), [pressureFalls, appetiteFalls]);
    assert.deepEqual(exits("VOLATILE"), [pressureRises, appetiteRises]);
    assert.deepEqual(exits("EXPANSION"), [pressureRises, appetiteFalls]);
    for (const regime of ["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"] as const) {
      assert.ok(exits(regime).every((line) => !/tighten again|66|54/.test(line)), regime);
    }
  });
});
