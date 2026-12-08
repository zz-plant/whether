import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { describeAddedConsequence, describeHeroConfidence } from "../lib/report/home/heroConfidence";

/*
 * The call's caveats, in one line under it (2026-12-08): how current the sources
 * are, what the scores leave out and what counting it would add, and whether the
 * comparison is like for like. They sat in the trust strip's cells and under the
 * history chart, where a reader who stopped at the call met none of them.
 */
describe("the line under the call that says how far to trust it", () => {
  it("names only the areas counting the left-out inputs would add, not ones already on hold", () => {
    assert.equal(
      describeAddedConsequence("With them counted, Hiring, Roadmap, Fundraising and New bets would pause.", ["hiring", "capital-raising", "expansion-bets"]),
      "Counting them would also pause Roadmap.",
    );
    assert.equal(
      describeAddedConsequence("With them counted, Hiring and Fundraising would pause.", ["hiring", "capital-raising"]),
      "Counting them would not pause any area that isn't already on hold.",
    );
  });

  it("passes a change of conditions through", () => {
    assert.equal(describeAddedConsequence("With them counted, conditions would be Stormy.", []), "Counting them, conditions would be Stormy.");
  });

  it("joins every caveat in the order a reader weighs them", () => {
    const line = describeHeroConfidence({
      trust: {
        sourcesLive: false,
        sourcesLabel: "Partly current",
        basis: {
          warningShort: "Startup-market inputs left out",
          consequence: "With them counted, Hiring, Roadmap, Fundraising and New bets would pause.",
        },
      },
      heldAreas: ["hiring", "capital-raising", "expansion-bets"],
      comparisonCaveat: "The Nov 30 scores were built from interest rates alone.",
    });
    assert.equal(
      line?.text,
      "Sources are partly current. Startup-market inputs aren't counted. Counting them would also pause Roadmap. The Nov 30 scores were built from interest rates alone, so part of the change since then is the added inputs, not the market.",
    );
  });

  it("says nothing on a week with nothing to qualify", () => {
    assert.equal(
      describeHeroConfidence({ trust: { sourcesLive: true, sourcesLabel: "All sources live", basis: {} }, heldAreas: [], comparisonCaveat: null }),
      null,
    );
  });
});
