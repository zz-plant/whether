import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QuietWeekFold } from "../../../../app/components/home/QuietWeekFold";
import { countOf } from "../../../fixtures/htmlQuery";
import { readingAt, renderHome, type HomeRenderOptions } from "../../../fixtures/renderHome";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/*
 * Most Mondays nothing moves (seven changes in 177 months), and the page printed
 * every explanatory section anyway. On a quiet week they fold under one line, and
 * the line above the fold says nothing is close (2026-11-03).
 */
describe("a quiet week folds the explanation", () => {
  const sections = <section id="what-changed"><h2>What changed since Sep 30</h2></section>;

  it("folds the sections under one \"Why\" on a week that is not quiet too (2026-12-08)", () => {
    const html = renderToStaticMarkup(<QuietWeekFold quiet={false} regimeLabel="Sunny">{sections}</QuietWeekFold>);
    assert.match(html, /<details[^>]*data-quiet-week-fold[^>]*>\s*<summary[^>]*>Why Sunny\?<\/summary>/);
    assert.doesNotMatch(html, /data-quiet-week=/);
    assert.doesNotMatch(html, /Nothing is close to changing/);
    assert.ok(html.indexOf('id="what-changed"') > html.indexOf("<details"), "the sections are inside the fold, still server-rendered");
  });

  it("folds them under the full reading, with one line above saying nothing is close, on a quiet week", () => {
    const html = renderToStaticMarkup(<QuietWeekFold quiet regimeLabel="Sunny">{sections}</QuietWeekFold>);
    assert.match(html, /Nothing is close to changing this week\./);
    assert.doesNotMatch(html, /email/i, "the page asks for an address once, at the field under the call");
    assert.match(html, /<details[^>]*data-quiet-week-fold[^>]*>\s*<summary[^>]*>The details: what changed, why conditions are Sunny and what would change them<\/summary>/);
    assert.ok(html.indexOf('id="what-changed"') > html.indexOf("<details"), "the sections are inside the fold, still server-rendered");
  });

  it("teases the conditions radar on the closed row without adding words", () => {
    const html = renderToStaticMarkup(
      <QuietWeekFold
        quiet
        regimeLabel="Sunny"
        preview={{
          area: "hiring",
          regions: {
            pause: { rects: [{ tightness: [70, 100], riskAppetite: [0, 100] }], edges: [] },
            resume: { rects: [], edges: [] },
          },
          scores: { tightness: 60, riskAppetite: 55 },
          changeLines: { tightness: 70, riskAppetite: 50 },
        }}
      >
        {sections}
      </QuietWeekFold>,
    );
    const summary = /<summary[^>]*>([\s\S]*?)<\/summary>/.exec(html)?.[1] ?? "";
    assert.match(summary, /data-quiet-week-radar="hiring"/);
    assert.match(summary, /aria-hidden="true"/);
    assert.match(summary, /quiet-week-radar-hiring-pause-hatch/, "the pause region is hatched, as on the full chart");
    assert.match(summary, /The details: what changed, why conditions are Sunny and what would change them/);
    assert.doesNotMatch(summary, /Pause if|Restart when/, "the radar adds no rule copy to the row");
  });

  /** Well inside Sunny, moving without crossing a line. */
  const quietReading = readingAt({ tightness: 32, riskAppetite: 72 }, { tightness: -8, riskAppetite: 3 });
  const isQuiet = async (options: HomeRenderOptions) => countOf(await renderHome(options), "[data-quiet-week]") === 1;

  it("is quiet only on a live, compared week where nothing moved and nothing is close", async () => {
    assert.equal(await isQuiet({ reading: quietReading }), true, "a live week well inside its conditions is quiet");

    /* The same week with one thing changed. */
    const notQuiet: Record<string, HomeRenderOptions> = {
      "an archived month": { reading: quietReading, searchParams: { month: "3", year: "2023" } },
      "a reading filled from the saved copy": {
        reading: (data) => {
          const week = quietReading(data);
          return { ...week, treasury: { ...week.treasury, fallback_at: week.treasury.fetched_at, fallback_reason: "late" } };
        },
      },
      "a failed read": { savedCopy: true },
      "a week with nothing to compare": {
        reading: (data) => {
          const week = quietReading(data);
          return { ...week, reportDynamics: { ...week.reportDynamics, directionLabel: "unavailable" } };
        },
      },
      "a week the conditions changed": {
        reading: (data) => {
          const week = quietReading(data);
          return { ...week, reportDynamics: { ...week.reportDynamics, regimeChanged: true } };
        },
      },
      "a week an area restarted": { reading: readingAt({ tightness: 32, riskAppetite: 72 }, { tightness: -8, riskAppetite: 30 }) },
      "a week that could change next": {
        reading: (data) => {
          const week = quietReading(data);
          return { ...week, assessment: { ...week.assessment, diagnostics: { ...week.assessment.diagnostics, transitionWatch: true } } };
        },
      },
      "a score 3 points from its change line": { reading: readingAt({ tightness: 67, riskAppetite: 72 }, { tightness: -1, riskAppetite: 1 }) },
      "a score at the edge of an area's pause": { reading: readingAt({ tightness: 76, riskAppetite: 72 }, { tightness: 1, riskAppetite: 1 }, "DEFENSIVE") },
    };
    for (const [week, options] of Object.entries(notQuiet)) assert.equal(await isQuiet(options), false, `${week} is not quiet`);
  });

  it("folds what explains the call, and leaves the answer and the email field open", async () => {
    for (const page of [await renderHome(), await renderHome({ reading: quietReading })]) {
      for (const section of ["#what-changed", "#why-conditions", "#what-would-change", "#how-close", "#has-this-happened-before"]) {
        assert.equal(countOf(page, `[data-quiet-week-fold] ${section}`), 1, `${section} folds`);
      }
      for (const answer of ["#weekly-call-title", "#what-it-changes", "#company-calibration", "#email-monday input"]) {
        assert.equal(countOf(page, answer), 1, `${answer} is on the page`);
        assert.equal(countOf(page, `[data-quiet-week-fold] ${answer}`), 0, `${answer} stays open: it is the answer, or the page's one email field`);
      }
    }
  });
});
