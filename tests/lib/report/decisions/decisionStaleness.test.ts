import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import {
  assessDecisionStaleness,
  stalenessVerdictLabel,
} from "../../../../lib/report/decisions/decisionStaleness";

const baseSnapshot = {
  tightness: 60,
  riskAppetite: 55,
  tightnessThreshold: 70,
  riskAppetiteThreshold: 50,
};

describe("decision staleness", () => {
  it("returns STAND when conditions remain inside the recorded range", () => {
    const result = assessDecisionStaleness(baseSnapshot, { tightness: 64, riskAppetite: 52 });
    assert.equal(result.verdict, "STAND");
    assert.equal(result.moved.length, 0);
    assert.equal(stalenessVerdictLabel(result.verdict), "STAND");
  });

  it("watches when one supporting assumption moves outside the recorded range", () => {
    const result = assessDecisionStaleness(baseSnapshot, { tightness: 60, riskAppetite: 42 });
    assert.equal(result.verdict, "WATCH");
    assert.equal(result.moved.length, 1);
    const [firstMove] = result.moved;
    assert.ok(firstMove);
    assert.equal(firstMove.dimension, "risk");
    assert.match(result.why, /Demand expectations/);
    assert.equal(stalenessVerdictLabel(result.verdict), "WATCH");
  });

  it("reconsiders when two supporting assumptions move outside the recorded range", () => {
    const result = assessDecisionStaleness(baseSnapshot, { tightness: 76, riskAppetite: 40 });
    assert.equal(result.verdict, "RECONSIDER");
    assert.equal(result.moved.length, 2);
    assert.match(result.why, /Capital conditions and Demand expectations/);
    assert.equal(stalenessVerdictLabel(result.verdict), "RECONSIDER");
  });

  it("counts tightening capital as a moved assumption when it crosses the watch line", () => {
    const result = assessDecisionStaleness(baseSnapshot, { tightness: 74, riskAppetite: 55 });
    assert.equal(result.verdict, "WATCH");
    const [firstMove] = result.moved;
    assert.ok(firstMove);
    assert.equal(firstMove.dimension, "capital");
  });

  it("does not treat improving conditions as moved", () => {
    const result = assessDecisionStaleness(baseSnapshot, { tightness: 52, riskAppetite: 70 });
    assert.equal(result.verdict, "STAND");
    assert.equal(result.moved.length, 0);
  });

  it("evaluates company runway floor, burn drift (>10%), and payback cap alongside macro scores", () => {
    const companySnapshot = {
      ...baseSnapshot,
      runwayFloorMonths: 18,
      monthlyBurnUsd: 100_000,
      paybackCapMonths: 12,
    };

    const withinBounds = assessDecisionStaleness(companySnapshot, {
      tightness: 64,
      riskAppetite: 52,
      runwayMonths: 19,
      monthlyBurnUsd: 108_000,
      paybackMonths: 11,
    });
    assert.equal(withinBounds.verdict, "STAND");
    assert.equal(withinBounds.moved.length, 0);

    const runwayBreach = assessDecisionStaleness(companySnapshot, {
      tightness: 64,
      riskAppetite: 52,
      runwayMonths: 14,
      monthlyBurnUsd: 100_000,
      paybackMonths: 10,
    });
    assert.equal(runwayBreach.verdict, "WATCH");
    assert.deepEqual(runwayBreach.moved.map((item) => item.dimension), ["runway"]);

    const combinedBreach = assessDecisionStaleness(companySnapshot, {
      tightness: 78,
      riskAppetite: 52,
      runwayMonths: 14,
      monthlyBurnUsd: 120_000,
      paybackMonths: 16,
    });
    assert.equal(combinedBreach.verdict, "RECONSIDER");
    assert.deepEqual(
      combinedBreach.moved.map((item) => item.dimension),
      ["capital", "runway", "burn", "payback"],
    );
  });
});
