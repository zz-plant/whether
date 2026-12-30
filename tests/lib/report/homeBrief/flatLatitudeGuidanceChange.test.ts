import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildHomeBriefModel } from "../../../../lib/report/homeBrief/homeBriefModel";
import { buildStandupLine } from "../../../../lib/report/changes/decisionMovement";
import { buildFlipThreshold } from "../../../../lib/report/data/reportEvidence";
import { buildWeeklyOperatorBriefPayload, buildWeeklyOperatorBriefPlainText } from "../../../../lib/export/weeklyOperatorBrief";
import { buildBriefDocument } from "../../../../lib/report/brief/briefDocument";
import { buildWeeklyCallContract } from "../../../../lib/report/brief/weeklyCallContract";
import { evaluateRegime } from "../../../../lib/regimeEngine";
import { snapshotData } from "../../../../lib/snapshot";

/*
 * The operating latitude is 0.7 × risk appetite + 0.3 × (100 − funding pressure), so it
 * stays flat whenever the two scores move against each other in that ratio. Funding
 * pressure 54 to 57 with risk appetite 53 to 54 leaves it at 51 on both readings, while
 * funding pressure crosses the pause line at 56. Every "nothing changed" line read the
 * latitude's move until 2026-10-07, so this week printed:
 *
 *   "This week's guidance is unchanged."            (the latitude's shorthand, in the paste)
 *   "Call unchanged, …; no pace change."             (the standup line on /share)
 *   "Conditions unchanged — …"                       (the quiet-day line on /)
 *
 * beside guidance that now pauses four areas. They read what the week did to the guidance
 * now (`describeGuidanceChange`), and the latitude's line speaks about the number.
 */
const sep29 = { recordDate: "2026-09-29", label: "Sep 29" };

const buildWeek = (overrides: { regimeChanged?: boolean; previousRegime?: "VOLATILE" | "DEFENSIVE" } = {}) =>
  buildHomeBriefModel({
    assessment: {
      regime: "DEFENSIVE",
      diagnostics: { transitionWatch: false },
      thresholds: { tightnessRegime: 50, riskAppetiteRegime: 50 },
      scores: { tightness: 57, riskAppetite: 54 },
    },
    regimeAlert: overrides.previousRegime ? { previousRegime: overrides.previousRegime } : null,
    stopItems: ["Guardrail"],
    reportDynamics: {
      directionLabel: "mixed",
      regimeChanged: overrides.regimeChanged ?? false,
      changedSignals: [
        { key: "tightness", delta: 3 },
        { key: "riskAppetite", delta: 1 },
      ],
      anomalySignals: [],
      comparedWith: sep29,
    },
  });

/* The week's reading and its "Conditions change if", as the weekly contract states them. */
const reading = {
  regime: "DEFENSIVE" as const,
  thresholds: { tightnessRegime: 50, riskAppetiteRegime: 50 },
  scores: { tightness: 57, riskAppetite: 54 },
};
const source = { weeklyCall: { policyOverrideActive: false, callChangesIf: buildFlipThreshold(reading) }, assessment: reading };

describe("a flat operating latitude over a week the guidance changed", () => {
  it("keeps the latitude's line about the number when a pause line was crossed", () => {
    const model = buildWeek();
    const summary = model.weeklyLeadershipSummary;

    assert.equal(summary.boldnessDelta, 0, "the latitude did not move");
    assert.ok((model.decisionMovement?.moved.length ?? 0) > 0, "a pause line was crossed");
    assert.equal(summary.guidanceChange, "lines");
    assert.equal(summary.shorthandLine, "Room to move unchanged since Sep 29.");

    assert.equal(
      buildStandupLine({ regime: "DEFENSIVE", change: summary.guidanceChange, ...source }),
      "An area paused or restarted. Review your pace. Conditions change if: Risk appetite falls 10 pts from 54 to 44. It takes two readings in a row.",
    );
  });

  it("says the conditions changed when they did, whatever the latitude did", () => {
    const model = buildWeek({ regimeChanged: true, previousRegime: "VOLATILE" });
    const summary = model.weeklyLeadershipSummary;

    assert.equal(summary.boldnessDelta, 0);
    assert.equal(summary.guidanceChange, "conditions");
    assert.equal(
      buildStandupLine({ regime: "DEFENSIVE", change: summary.guidanceChange, ...source }),
      "Conditions changed to Cloudy. Review your pace. Conditions change if: Risk appetite falls 10 pts from 54 to 44. It takes two readings in a row.",
    );
  });

  it("prints the number's move once in the paste, and nothing about the guidance holding", () => {
    const model = buildWeek();
    const assessment = evaluateRegime(snapshotData);
    const document = buildBriefDocument(
      { assessment, treasury: snapshotData, macroSeries: [], recordDateLabel: "Oct 5, 2026", sourceLabel: "Federal Reserve Economic Data (FRED)" },
      buildWeeklyCallContract({ assessment, homeBriefModel: model }),
    );
    const text = buildWeeklyOperatorBriefPlainText(
      buildWeeklyOperatorBriefPayload(document, { weeklyLeadershipSummary: model.weeklyLeadershipSummary }),
    );

    assert.match(text, /^Room to move: 51\/100 \(how much you can hire, spend and commit, blended from risk appetite and funding pressure, where higher means more room\) · vs Sep 29: no change$/m);
    assert.doesNotMatch(text, /guidance is (unchanged|holding)|guidance is holding where it was/i);
  });
});
