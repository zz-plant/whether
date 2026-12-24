import assert from "node:assert/strict";
import { describe, it } from "bun:test";

import {
  CANDIDATE_ENGINE_VERSION,
  TRAILING_RATE_MONTHS,
  billRate,
  readCandidateParts,
  scoreCandidate,
  type CandidateInputs,
} from "../../../lib/research/candidateEngine";
import { ENGINE_VERSION } from "../../../lib/regimeEngineCore";

/*
 * The candidate engine (docs/research/candidate-engine-backtest.md) as
 * arithmetic. It scores beside the live engine and must never be mistaken for it.
 */

const inputs = (overrides: Partial<CandidateInputs> & { bill?: number } = {}): CandidateInputs => {
  const bill = overrides.bill ?? 3.25;
  return {
    treasury: { yields: { oneMonth: bill, threeMonth: bill, twoYear: 3.5, tenYear: 4.0 } } as CandidateInputs["treasury"],
    trailingBillRates: Array.from({ length: TRAILING_RATE_MONTHS }, () => bill),
    vixCloses: [22],
    nfci: 0,
    ...overrides,
  };
};

describe("candidate engine", () => {
  it("carries its own version, never the live engine's", () => {
    assert.notEqual(CANDIDATE_ENGINE_VERSION, ENGINE_VERSION);
  });

  it("reads the bill as the mean of the one- and three-month bills, or whichever exists", () => {
    assert.equal(billRate({ oneMonth: 4.0, threeMonth: 5.0, twoYear: null, tenYear: null } as never), 4.5);
    assert.equal(billRate({ oneMonth: null, threeMonth: 5.0, twoYear: null, tenYear: null } as never), 5.0);
    assert.equal(billRate({ oneMonth: null, threeMonth: null, twoYear: 4, tenYear: 4 } as never), null);
  });

  it("puts each part on 0-100 at its stated readings", () => {
    const parts = readCandidateParts(inputs())!;
    // 3.25% is halfway from 0.5% to 6.0%; flat five years is the midpoint; NFCI 0 is the midpoint;
    // a VIX of 22 is the midpoint; a +0.5 curve reads (0.5 + 1) / 2.5 = 60.
    assert.equal(parts.level, 50);
    assert.equal(parts.relative, 50);
    assert.equal(parts.conditions, 50);
    assert.equal(parts.fear, 50);
    assert.equal(parts.curve, 60);
  });

  it("does not pin funding pressure at a 4% bill: more rate still reads as more pressure", () => {
    const at4 = scoreCandidate(inputs({ bill: 4.0, trailingBillRates: Array(TRAILING_RATE_MONTHS).fill(3) }), null)!;
    const at45 = scoreCandidate(inputs({ bill: 4.5, trailingBillRates: Array(TRAILING_RATE_MONTHS).fill(3) }), null)!;
    assert.ok(at45.fundingPressure > at4.fundingPressure);
  });

  it("leaves out a part it cannot read rather than scoring it as zero", () => {
    const parts = readCandidateParts(inputs({ trailingBillRates: [1, 2, 3], vixCloses: [], nfci: null }))!;
    assert.equal(parts.relative, null);
    assert.equal(parts.fear, null);
    assert.equal(parts.conditions, null);
    const score = scoreCandidate(inputs({ trailingBillRates: [1, 2, 3], vixCloses: [], nfci: null }), null)!;
    assert.equal(score.fundingPressure, 50);
    assert.equal(score.riskAppetite, 60);
  });

  it("with the lower rule, a calm curve cannot offset market panic", () => {
    const panic = inputs({ vixCloses: [60] });
    assert.equal(scoreCandidate(panic, null)!.riskAppetite, 30);
    assert.equal(scoreCandidate(panic, null, "lower")!.riskAppetite, 0);
  });
});
