import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DecisionHero } from "../app/components/DecisionHero";
import { HomeSection } from "../app/components/home/HomeSection";
import { regimeAcrossLine, regimeAtCoordinates } from "../lib/regimePhaseSpace";
import { DEFAULT_THRESHOLDS } from "../lib/regimeEngineCore";
import { formatMarginReading, formatNearestChange } from "../lib/report/reportFormatting";
import type { RegimeKey } from "../lib/types";

/*
 * A screenshot people open is one that leaves them a small, specific question. The
 * week's is how near the reading is to changing, to what, and on which score:
 * "Freezing if risk appetite falls 2 pts" (2026-12-22; "2 pts from Freezing" before it).
 */
describe("the nearest change, by what it changes to", () => {
  const regimes: RegimeKey[] = ["EXPANSION", "VOLATILE", "DEFENSIVE", "SCARCITY"];
  const lines = { ...DEFAULT_THRESHOLDS, tightnessRegime: 70, riskAppetiteRegime: 50 };
  const at: Record<RegimeKey, [number, number]> = { EXPANSION: [40, 60], VOLATILE: [40, 40], DEFENSIVE: [80, 60], SCARCITY: [80, 40] };

  it("is what the quadrant rule gives one score across its line", () => {
    for (const regime of regimes) {
      const [tightness, riskAppetite] = at[regime];
      assert.equal(regimeAtCoordinates(tightness, riskAppetite, lines), regime);
      assert.equal(regimeAcrossLine(regime, "tightness"), regimeAtCoordinates(140 - tightness, riskAppetite, lines));
      assert.equal(regimeAcrossLine(regime, "riskAppetite"), regimeAtCoordinates(tightness, 100 - riskAppetite, lines));
    }
  });

  /* The move that uses the room up (2026-12-22): what conditions become, on which score, which
     way and by how much. It was "Freezing if risk appetite falls 2 pts" in the strip and
     "2 pts from Freezing" in the running head, neither of which said what to watch. */
  it("names the score, its direction and its points", () => {
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 2, belowLine: false }, "DEFENSIVE"), "Freezing if risk appetite falls 2 pts");
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 1, belowLine: true }, "SCARCITY"), "Cloudy if risk appetite rises 1 pt");
    assert.equal(formatMarginReading({ signal: "tightness", points: 20, belowLine: false }, "DEFENSIVE"), "Sunny if funding pressure falls 20 pts");
    assert.equal(formatMarginReading({ signal: "tightness", points: 5, belowLine: true }, "EXPANSION"), "Cloudy if funding pressure rises 5 pts");
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 0, belowLine: false }, "DEFENSIVE"), "Risk appetite on the edge of Freezing");
  });

  it("claims no direction it can't know: no side given, no conditions, or a score already over its line", () => {
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 2 }, "DEFENSIVE"), "Risk appetite 2 pts from Freezing");
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 1 }), "Risk appetite 1 pt from a change");
    // Freezing held for a second reading while risk appetite is already above the line.
    assert.equal(formatMarginReading({ signal: "riskAppetite", points: 4, belowLine: false }, "SCARCITY"), "Risk appetite 4 pts from Cloudy");
  });

  it("says the same in the running head, and nothing without a margin or a regime", () => {
    assert.equal(formatNearestChange({ signal: "riskAppetite", points: 1, belowLine: true }, "SCARCITY"), "Cloudy if risk appetite rises 1 pt");
    assert.equal(formatNearestChange({ signal: "tightness", points: 0 }, "VOLATILE"), "Funding pressure on the edge of Freezing");
    assert.equal(formatNearestChange(null, "DEFENSIVE"), null);
    assert.equal(formatNearestChange({ signal: "tightness", points: 3 }, "NEUTRAL"), null);
  });
});

describe("a brief frame worth opening", () => {
  it("draws the nearer score on the phone card, above the strip that states its margin", () => {
    const html = renderToStaticMarkup(
      <DecisionHero
        weeklyCall="Hold."
        regime="DEFENSIVE"
        phoneFigure={<p>the ladder</p>}
        trust={{
          recordDateLabel: "Oct 23, 2026",
          sourcesLive: true,
          sourcesLabel: "All sources live",
          confidenceLabel: "LOW",
          margin: { signal: "riskAppetite", points: 2, belowLine: false },
          couldChangeNextWeek: true,
          basis: { key: "record", value: "The record's inputs", warning: null },
        }}
      />,
    );
    assert.match(html, /<div class="md:hidden" data-hero-phone-figure="true"><p>the ladder<\/p><\/div>/);
    assert.ok(html.indexOf("data-hero-phone-figure") < html.indexOf("Freezing if risk appetite falls 2 pts"), "the drawing, then the sentence");
  });

  it("leads a section with its answer, before its evidence", () => {
    const html = renderToStaticMarkup(
      <HomeSection id="record" heading="Has this happened before?" lead="This spell has run 2 month-ends so far.">
        <figure>band</figure>
      </HomeSection>,
    );
    assert.match(html, /Has this happened before\?<\/h2>[\s\S]*data-section-lead[^>]*>This spell has run 2 month-ends so far\.<\/p>[\s\S]*<figure>/);
  });
});
