import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildV2HeroSignalData } from "../../app/viewModel";
import { countOf, textsOf } from "../fixtures/htmlQuery";
import { publishedArtifact, renderHome, type HomeReading } from "../fixtures/renderHome";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

describe("v2 hero signal data", () => {
  it("builds hero macro inputs from assembled report data", () => {
    const signalData = buildV2HeroSignalData({
      assessment: {
        scores: {
          baseRate: 4.91,
          baseRateUsed: "1M",
          curveSlope: -0.27,
        },
        thresholds: {
          tightnessRegime: 68,
        },
      },
      reportDynamics: {
        signalContributions: [
          { label: "Curve slope", normalizedPercentLabel: "42%" },
          { label: "Base rate", normalized: 0.31 },
          { label: "Missing signal", normalizedPercentLabel: "9%", unavailable: true },
        ],
      },
    });

    assert.deepEqual(signalData, {
      baseRate: 4.91,
      baseRateUsed: "1M",
      curveSlope: -0.27,
      macroContributors: ["Curve slope 42%", "Base rate 31%"],
      tightnessThreshold: 68,
    });
  });

  it("states the record date and the source once, in the strip under the call", async () => {
    /* The hero's metadata row became the trust strip on 2026-09-22: as-of,
       sources, confidence, whether the call could change. The rule is the same
       one this case has always held — each fact prints once, in one place. */
    for (const options of [{}, { savedCopy: true }]) {
      const page = await renderHome(options);
      const { recordDateLabel } = publishedArtifact(page);
      const strip = textsOf(page, "[data-trust-strip]").join(" ");
      const card = textsOf(page, "#share-ready-artifact").join(" ");
      assert.ok(strip.startsWith(`Data as of ${recordDateLabel}`), strip);
      assert.equal(countOf(page, "#share-ready-artifact [data-trust-strip]"), 1);
      /* A saved copy's banner says how old the reading is; the card itself says it once more, in the strip. */
      const restated = card.replace(/Live data is late, so this is from [^(]+\([^)]*\)\./, "").split(recordDateLabel).length - 1;
      assert.equal(restated, 1, "the hero does not restate the record date beside the strip");
      assert.equal(card.split("Saved copy").length - 1, options.savedCopy ? 1 : 0, "freshness is the strip's, not a second chip in the card");
    }
  });

  it("keeps the route from inventing macro values", async () => {
    const withRate = (baseRate: number) => (data: HomeReading): HomeReading => ({
      ...data,
      assessment: { ...data.assessment, scores: { ...data.assessment.scores, baseRate } },
    });
    /* What the page prints beside the rate is the reading's own, whatever the reading says. */
    for (const rate of [2.17, 5.83]) {
      const changed = textsOf(await renderHome({ reading: withRate(rate) }), "#what-changed").join(" ");
      assert.match(changed, new RegExp(`Short-term borrowing rate.*?${rate}`), `the changes table prints ${rate}`);
      assert.doesNotMatch(changed, /4\.33/, "and no rate typed into the route");
    }
  });
});
