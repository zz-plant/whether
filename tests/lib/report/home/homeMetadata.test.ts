import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildHomeMetadata, describeHomeSearchAnswer } from "../../../../lib/report/home/homeMetadata";
import { buildHomeSharePath, notLiveReadingLabel, readerSourceLabel } from "../../../../lib/report/home/homeSharePreview";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

describe("buildHomeSharePath", () => {
  it("preserves defined home report search params in a stable query string", () => {
    assert.equal(
      buildHomeSharePath({ year: "2026", month: "3", stage: "seed", cadence: "monthly" }),
      "/?cadence=monthly&month=3&stage=seed&year=2026",
    );
  });

  it("returns the canonical home path when no params are provided", () => {
    assert.equal(buildHomeSharePath(), "/");
  });
});

/* Both share cards (`/api/og`, `/api/image/brief`) print these two answers. */
describe("card labels", () => {
  it("credits every input the scores are built from, not just the rates", () => {
    // The scores start from Treasury rates; credit spreads, volatility and financial
    // conditions (FRED) and the curated startup-market snapshot then adjust them. The
    // label said "US Treasury rates" alone, which reads as rates-only.
    const label = readerSourceLabel("Canonical ingestion (FRED)");

    assert.match(label, /Treasury/);
    assert.match(label, /\(FRED\)/);
    assert.match(label, /curated startup-market snapshot/);
    assert.equal(readerSourceLabel("Federal Reserve Economic Data (FRED)"), label);
  });

  it("names the Treasury feed alone when that is all there is, and passes any other source through", () => {
    assert.equal(readerSourceLabel("US Treasury yield curve"), "US Treasury daily yield curve");
    assert.equal(readerSourceLabel("A vendor feed"), "A vendor feed");
  });

  it("says why a card is not this week's live reading, in the order that matters", () => {
    const banner = "Historical mode active · March 2026";

    assert.equal(notLiveReadingLabel({ historicalBanner: banner, monthRequested: true, isFallback: true }), banner);
    assert.equal(
      notLiveReadingLabel({ historicalBanner: null, monthRequested: true, isFallback: true }),
      "We don't have that month",
    );
    assert.equal(
      notLiveReadingLabel({ historicalBanner: null, monthRequested: false, isFallback: true }),
      "Saved reading, not live",
    );
    assert.equal(notLiveReadingLabel({ historicalBanner: null, monthRequested: false, isFallback: false }), null);
  });
});

describe("buildHomeMetadata", () => {
  it("builds stable metadata without waiting on weekly snapshot data", async () => {
    const metadata = await buildHomeMetadata(
      Promise.resolve({ month: "3", year: "2026", view: "forecast" }),
    );
    const openGraphImages = Array.isArray(metadata.openGraph?.images)
      ? metadata.openGraph.images
      : metadata.openGraph?.images
        ? [metadata.openGraph.images]
        : [];
    const firstOpenGraphImage = openGraphImages[0];
    const twitterImages = Array.isArray(metadata.twitter?.images)
      ? metadata.twitter.images
      : metadata.twitter?.images
        ? [metadata.twitter.images]
        : [];

    assert.equal(metadata.alternates?.canonical, "/");
    assert.equal(metadata.openGraph?.url, "https://whether.work/?month=3&view=forecast&year=2026");
    const firstOpenGraphImageUrl = typeof firstOpenGraphImage === "string"
      ? firstOpenGraphImage
      : firstOpenGraphImage instanceof URL
        ? firstOpenGraphImage.toString()
        : firstOpenGraphImage?.url;
    const firstOpenGraphImageAlt = firstOpenGraphImage && typeof firstOpenGraphImage === "object" && !(firstOpenGraphImage instanceof URL) && "alt" in firstOpenGraphImage
      ? firstOpenGraphImage.alt
      : undefined;
    assert.equal(firstOpenGraphImageUrl, "https://whether.work/api/og?template=report&month=3&year=2026");
    assert.equal(firstOpenGraphImageAlt, "Whether: this week's guidance");
    assert.equal(twitterImages[0], "https://whether.work/api/og?template=report&month=3&year=2026");
    assert.deepEqual(metadata.robots, { index: false, follow: true });
  });

  it("keeps live weekly brief pages indexable when no time-machine params are present", async () => {
    const metadata = await buildHomeMetadata(undefined);

    assert.equal(metadata.openGraph?.url, "https://whether.work/");
    assert.equal(metadata.robots, undefined);
  });

  /* The description is the answer to "what should a startup do this week?" in two spoken
     sentences, with the two scores it rests on (2026-11-18). */
  it("answers the week, with the scores, in every description a search or a share reads", async () => {
    const week = {
      call: "Only say yes to things that bring in cash or that a customer is already counting on.",
      assessment: { regime: "SCARCITY", scores: { tightness: 90.2, riskAppetite: 44 } },
    };
    const answer = "This week: only say yes to things that bring in cash or that a customer is already counting on. Funding pressure is 90 and risk appetite is 44, so conditions are Freezing.";
    assert.equal(describeHomeSearchAnswer(week), answer);
    const metadata = await buildHomeMetadata(undefined, undefined, week);
    assert.equal(metadata.description, answer);
    assert.equal(metadata.openGraph?.description, answer);
    assert.equal(metadata.twitter?.description, answer);
    assert.equal(metadata.title, "When to Hire, Raise and Spend: Weekly Operating Guidance for Startup Leaders", "the title is unchanged");
    /* An archived month is not this week. */
    const archived = await buildHomeMetadata(Promise.resolve({ month: "3", year: "2026" }), undefined, week);
    assert.doesNotMatch(String(archived.description), /^This week/);
  });
});

/*
 * A link preview has 210 characters and the card's change box 140. The sentence that says which lines a
 * week crossed ran past both and was cut in the middle of them ("...funding pressure rose above 76
 * and risk…"), so those two surfaces carry the consequence without the evidence.
 */
describe("what the share preview says changed", () => {
  it("carries the consequence whole, not the sentence cut through its evidence", async () => {
    const { loadHomeSharePreview } = await import("../../../../lib/report/home/homeSharePreview");
    const preview = await loadHomeSharePreview();

    assert.ok(preview.changeSummary.length <= 140);
    assert.doesNotMatch(preview.changeSummary, /…$|\.\.\.$/, "the change box is a whole sentence");
    assert.doesNotMatch(preview.changeSummary, /(?:rose|fell) through \d+(?: and| risk| funding)?$/, "and not cut mid-line-list");
    assert.doesNotMatch(preview.changeSummary, /Pressure increased|Slow new commitments/);
  });
});
