import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../../../../app/components/DecisionHero";
import snapshotFallback from "../../../../data/snapshot_fallback.json";
import { formatDateUTC } from "../../../../lib/formatters";
import { attributesOf, countOf, documentOrder, textsOf } from "../../../fixtures/htmlQuery";
import { publishedArtifact, renderHome } from "../../../fixtures/renderHome";
import { mountRouter } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/*
 * The homepage used to carry a visually hidden `h1` reading "Weekly Brief"
 * while the sentence stating the week's call was an `h2` inside the hero. The
 * one heading a crawler and a screen-reader user meet first said nothing this
 * week that it did not say every week.
 *
 * Asserted against rendered markup. The first version of this file matched
 * every claim with a regex over `page.tsx` and `DecisionHero.tsx`, and its own
 * comment recorded what that costs: one assertion "failed when the ternary
 * became a `??`, with the rendered heading unchanged". A test that breaks on a
 * refactor and passes on a regression is answering a different question from
 * the one in its name.
 */
const heroProps = {
  tightness: 64,
  tightnessDelta: 3,
  boldnessScore: 58,
  boldnessDelta: -2,
  regime: "DEFENSIVE" as const,
  postureLabel: "Contraction",
  recordDate: "2026-08-14",
  fetchedAt: "2026-08-15",
  signalData: { tightnessThreshold: 68 },
};

const headingFor = (html: string, id: string) =>
  html.match(new RegExp(`<(h[1-6])[^>]*id="${id}"`))?.[1] ?? null;

describe("homepage heading contract", () => {
  const archivedMonth = { month: "3", year: "2023" };
  const headingsOf = (html: string) => textsOf(html, "main h1, main h2, main h3, main h4");

  it("makes the hero's weekly call an h1 by default", () => {
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} />);
    assert.equal(headingFor(html, "weekly-call-title"), "h1");
  });

  it("prints what the weather word means under the call, not on the stamp line", () => {
    /* The stamp line ran the meaning, the week's direction and the earlier
       conditions together ahead of the call; the meaning is the line under it. */
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} weeklyCall="Freeze new commitments." direction="Tightening this week" />);
    const call = html.indexOf('id="weekly-call-title"');
    const meaning = html.indexOf("data-regime-meaning");
    assert.ok(call > 0 && meaning > call, "the meaning follows the call");
    assert.match(html, /data-regime-meaning="true">Money is available but pricey\.</);
    assert.ok(html.indexOf("Tightening this week") < call, "the week's direction stays on the stamp line");
  });

  it("anchors the share-ready artifact on the card that is the artifact", async () => {
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} />);
    assert.match(html, /id="share-ready-artifact"/);
    const page = await renderHome();
    assert.equal(countOf(page, "#share-ready-artifact"), 1, "the page has one anchor");
    assert.equal(countOf(page, "#share-ready-artifact #weekly-call-title"), 1, "and it is the card the call is in");
  });

  it("leaves no competing h1 or heading above the call in the route", async () => {
    const page = await renderHome();
    assert.deepEqual(attributesOf(page, "h1", "id"), ["weekly-call-title"], "the call is the page's one h1");
    assert.equal(headingsOf(page)[0], textsOf(page, "h1")[0], "and its first heading");
    assert.deepEqual(attributesOf(page, "#weekly-call", "aria-label"), ["This week’s operating guidance"], "the region is named by a label, not by a heading");
  });

  it("still names the horizon on the copied artifact", async () => {
    const titleOf = async (cadence?: string) => publishedArtifact(await renderHome(cadence ? { searchParams: { cadence } } : {})).title;
    assert.equal(await titleOf(), "Whether Weekly Brief");
    assert.match(await titleOf("monthly"), /^Monthly\b.* — \S/, "the horizon, then the period it covers");
    assert.match(await titleOf("quarterly"), /^Quarterly\b.* — \S/);
  });

  it("keeps the hero's h1 at every horizon; the cadence card takes an h2 below it", async () => {
    /* 2026-10-29: the weekly call leads on every view, so the route no longer
       picks a heading level for either component. */
    const call = textsOf(await renderHome(), "h1");
    for (const cadence of ["monthly", "quarterly"]) {
      const page = await renderHome({ searchParams: { cadence } });
      assert.deepEqual(textsOf(page, "h1"), call, `${cadence}: the week's call is still the one h1`);
      assert.equal(headingFor(page, `${cadence}-call-title`), "h2");
      const order = ["#weekly-call-title", `#${cadence}-call-title`, "#ask-decision", "#what-changed"];
      assert.deepEqual(documentOrder(page, order), order, "the horizon card renders below the call, before the sections");
    }
  });

  /* The week picker printed "Week of Oct 7, 2026" as an h2 above the h1 (site review,
     2026-10-09), so the outline opened on a date. Every heading the route mounts
     above the sections is the verdict now, and the sections are h2s under it. */
  it("puts no heading above the verdict: the week picker and the legend are labels", async () => {
    // A live week is named by its Monday; an archived view by its month-end,
    // since the archive steps a month at a time (2026-10-14). Under a selected
    // horizon the stepper still names the week (2026-10-29): the horizon band
    // names its own period on its card below the call.
    const monday = new Date(snapshotFallback.record_date);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const thisWeek = `Week of ${formatDateUTC(monday.toISOString())}`;
    const views = [
      { name: "a live week", options: {}, period: thisWeek },
      { name: "a selected horizon", options: { searchParams: { cadence: "monthly" } }, period: thisWeek },
      { name: "an archived month", options: { searchParams: archivedMonth }, period: "Month-end Mar 31, 2023" },
      /* The one view with the legend above the call. */
      { name: "a teammate's link", options: { searchParams: { ref: "share" } }, period: thisWeek },
    ];
    for (const { name, options, period } of views) {
      const page = await renderHome(options);
      assert.equal(headingsOf(page)[0], textsOf(page, "h1")[0], `${name}: the verdict is the first heading`);
      assert.deepEqual(textsOf(page, ".weather-hero-period"), [period], `${name}: the stepper names the period`);
      assert.ok(!headingsOf(page).includes(period), `${name}: as a label, not a heading`);
    }
    assert.equal(countOf(await renderHome({ searchParams: { ref: "share" } }), "[data-weather-first-run-orientation]"), 1, "the shared view did draw the legend");
  });
});
