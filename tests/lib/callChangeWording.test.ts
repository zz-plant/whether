import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { CLEAR_OF_LINE_POINTS, DEFAULT_THRESHOLDS } from "../../lib/regimeEngineCore";
import { computeDiagnostics } from "../../lib/regimeEngineDiagnostics";
import { advanceRegimeState, classifyRegimeQuadrant, type RegimeMachineSnapshot } from "../../lib/regimeStateMachine";
import { buildCallChangeLines, buildFlipThreshold } from "../../lib/report/data/reportEvidence";
import { CALL_CHANGE_RULE } from "../../lib/report/history/trackRecordCopy";
import { buildTrustStripProps } from "../../lib/report/signals/evidenceReaderModel";
import { formatMarginReading, isOtherScoreAcross } from "../../lib/report/wording/reportFormatting";
import type { RegimeKey } from "../../lib/types";

/*
 * What every surface says would change the conditions, held to the machine that changes them
 * (2026-12-30). The site said a second reading past the line was enough; the machine also holds
 * a change while either score is within 6 points of its own line, so a reader at 52 was told to
 * expect Cloudy after one more reading and could have waited for months.
 */
type Scores = { tightness: number; riskAppetite: number };

const REGIMES: readonly RegimeKey[] = ["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"];
const thresholds = DEFAULT_THRESHOLDS;

/** The conditions after each reading in turn, from `regime` with nothing waiting. */
const readInTurn = (regime: RegimeKey, readings: readonly Scores[]) => {
  let snapshot: RegimeMachineSnapshot = { committedState: regime, pendingState: null, pendingCount: 0 };
  return readings.map((scores) => {
    const step = advanceRegimeState(snapshot, { ...scores, thresholds, diagnostics: computeDiagnostics(scores.tightness, scores.riskAppetite, thresholds) });
    snapshot = step.snapshot;
    return step.nextState;
  });
};

const everyPair = (check: (scores: Scores) => void) => {
  for (let tightness = 0; tightness <= 100; tightness += 1) {
    for (let riskAppetite = 0; riskAppetite <= 100; riskAppetite += 1) check({ tightness, riskAppetite });
  }
};

const NEEDS_BOTH = /Both scores also have to be at least 6 pts from their lines\.$/;

describe("what would change the conditions, as the machine does it", () => {
  it("names a score that changes them at a second reading, and one point short that never does", () => {
    everyPair((scores) => {
      const regime = classifyRegimeQuadrant({ ...scores, thresholds });
      const lines = buildCallChangeLines({ regime, scores, thresholds });
      for (const line of lines) {
        const other = lines.find((candidate) => candidate.metric !== line.metric);
        const there = { ...scores, [line.metric]: line.target };
        const short = { ...scores, [line.metric]: line.target + (line.direction === "riseAbove" ? -1 : 1) };
        const where = `${regime} at ${scores.tightness}/${scores.riskAppetite}: ${line.clause}`;
        assert.equal(readInTurn(regime, [there, there])[1] !== regime, !other?.near, where);
        assert.equal(readInTurn(regime, [there])[0], regime, `one reading there isn't enough: ${where}`);
        assert.ok(readInTurn(regime, Array(5).fill(short)).every((after) => after === regime), `one point short: ${where}`);
        const sentence = buildFlipThreshold({ regime, scores, thresholds }, line.metric);
        assert.ok(sentence.startsWith(`${line.clause}. It takes two readings in a row.`), sentence);
        assert.equal(NEEDS_BOTH.test(sentence), Boolean(other?.near), sentence);
      }
    });
  });

  it("says what is left once a change is waiting", () => {
    let waiting = 0;
    everyPair((scores) => {
      for (const regime of REGIMES) {
        if (classifyRegimeQuadrant({ ...scores, thresholds }) === regime) continue;
        // The published conditions would have changed already.
        if (readInTurn(regime, [scores])[0] !== regime) continue;
        waiting += 1;
        const sentence = buildFlipThreshold({ regime, scores, thresholds });
        const crossed = buildCallChangeLines({ regime, scores, thresholds }).filter((line) => line.tripped);
        const next = { ...scores };
        for (const line of crossed) if (!line.clear) next[line.metric] = line.target;
        const where = `${regime} published, ${scores.tightness}/${scores.riskAppetite}: ${sentence}`;
        assert.ok(crossed.length > 0, where);
        assert.doesNotMatch(sentence, /two readings/, where);
        assert.equal(readInTurn(regime, [scores, next])[1] !== regime, !NEEDS_BOTH.test(sentence), where);
        /* A score short of the mark can sit there: no sentence may promise a change for waiting alone. */
        const stays = readInTurn(regime, Array(5).fill(scores)).every((after) => after === regime);
        assert.equal(stays, crossed.some((line) => !line.clear) || NEEDS_BOTH.test(sentence), where);
      }
    });
    assert.ok(waiting > 1000, `${waiting} waiting readings checked`);
  });

  it("reads as one plain condition", () => {
    const at = (regime: RegimeKey, tightness: number, riskAppetite: number) => buildFlipThreshold({ regime, scores: { tightness, riskAppetite }, thresholds });
    assert.equal(at("SCARCITY", 90, 48), "Funding pressure falls 26 pts from 90 to 64, or risk appetite rises 8 pts from 48 to 56. Either takes two readings in a row.");
    assert.equal(at("SCARCITY", 90, 52), "Risk appetite rises 4 pts from 52 to 56.");
    assert.equal(at("SCARCITY", 90, 57), "Risk appetite is still 56 or above at the next reading. Risk appetite is 57 now.");
    assert.equal(at("SCARCITY", 68, 52), "Funding pressure falls 4 pts from 68 to 64, and risk appetite rises 4 pts from 52 to 56.");
    assert.equal(at("SCARCITY", 72, 57), "Risk appetite is still 56 or above at the next reading. Risk appetite is 57 now. Both scores also have to be at least 6 pts from their lines.");
  });

  it("gives the trust strip and the running head the same distance", () => {
    const strip = (points: number, belowLine: boolean) => formatMarginReading({ signal: "riskAppetite", points, belowLine }, "SCARCITY");
    assert.equal(strip(2, true), "Cloudy if risk appetite rises 8 pts");
    assert.equal(strip(0, false), "Cloudy if risk appetite rises 6 pts");
    assert.equal(strip(2, false), "Cloudy if risk appetite rises 4 pts");
    assert.equal(strip(7, false), "Cloudy if risk appetite holds");
  });

  it("names no conditions by one score where both have to move", () => {
    const scores = { tightness: 68, riskAppetite: 52 };
    assert.equal(isOtherScoreAcross("SCARCITY", "tightness", scores, thresholds), true);
    assert.equal(isOtherScoreAcross("SCARCITY", "riskAppetite", { ...scores, tightness: 90 }, thresholds), false);
    const props = buildTrustStripProps({
      recordDateLabel: "Jan 4, 2027",
      confidenceLabel: "LOW",
      isFallback: false,
      assessment: {
        regime: "SCARCITY",
        diagnostics: { transitionWatch: true },
        regimeTransition: { pending: true, candidateState: "EXPANSION", nextState: "SCARCITY" },
        scores,
        thresholds,
      },
    });
    assert.ok(props.margin);
    assert.equal(formatMarginReading(props.margin, "SCARCITY"), "Funding pressure 2 pts from its line");
    assert.equal(props.changeReason, "Sunny if funding pressure is 64 or below and risk appetite is 56 or above");
  });

  it("is the rule the site states", () => {
    assert.equal(CLEAR_OF_LINE_POINTS, 6);
    assert.equal(CALL_CHANGE_RULE, "Conditions change when a score is at least 6 points past its line at a second reading.");
  });
});
