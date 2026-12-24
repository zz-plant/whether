import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { describeConditionChanges, formatChangeLines, summarizeConditionRuns } from "../../../../lib/report/signals/evidenceInstrumentSummaries";

/*
 * The answers the two "Try it yourself" questions carry on /signals. The page-level agreement
 * with each panel is in tests/app/signals/signalsPageFold.test.tsx; these are the edges a week can land on.
 */
describe("lines and past months", () => {
  it("names each line", () => {
    assert.equal(
      formatChangeLines({ baseRateTightness: 3.5, tightnessRegime: 70, riskAppetiteRegime: 50 }),
      "rate 3.5% · funding pressure 70 · risk appetite 50",
    );
  });

  it("counts changes between runs of conditions", () => {
    const month = (index: number, regime: "SCARCITY" | "EXPANSION") => ({ year: 2026, month: index, regime });
    const runs = summarizeConditionRuns([month(1, "EXPANSION"), month(2, "EXPANSION"), month(3, "SCARCITY")]);
    assert.equal(runs.changeCount, 1);
    assert.equal(runs.longestRun?.regime, "EXPANSION");
    assert.equal(runs.longestRun?.count, 2);
    assert.equal(describeConditionChanges(runs), "Conditions changed once in the last 3 months");
    assert.equal(describeConditionChanges({ changeCount: 0, months: 24 }), "Conditions haven't changed in the last 24 months");
    assert.equal(describeConditionChanges({ changeCount: 3, months: 24 }), "Conditions changed 3 times in the last 24 months");
  });
});
