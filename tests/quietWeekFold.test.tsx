import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QuietWeekFold } from "../app/components/home/QuietWeekFold";

/*
 * Most Mondays nothing moves (seven changes in 177 months), and the page printed
 * every explanatory section anyway. On a quiet week they fold under one line, and
 * the line above the fold says the email does the watching (2026-11-03).
 */
describe("a quiet week folds the explanation", () => {
  const sections = <section id="what-changed"><h2>What changed since Sep 30</h2></section>;

  it("folds the sections under one \"Why\" on a week that is not quiet too (2026-12-08)", () => {
    const html = renderToStaticMarkup(<QuietWeekFold quiet={false} regimeLabel="Sunny">{sections}</QuietWeekFold>);
    assert.match(html, /<details[^>]*data-quiet-week-fold[^>]*>\s*<summary[^>]*>Why Sunny\? What changed, why, and what would change the call<\/summary>/);
    assert.doesNotMatch(html, /data-quiet-week=/);
    assert.doesNotMatch(html, /Nothing is close to changing/);
    assert.ok(html.indexOf('id="what-changed"') > html.indexOf("<details"), "the sections are inside the fold, still server-rendered");
  });

  it("folds them under the full reading, with the alert's promise above, on a quiet week", () => {
    const html = renderToStaticMarkup(<QuietWeekFold quiet regimeLabel="Sunny">{sections}</QuietWeekFold>);
    assert.match(html, /Nothing is close to changing this week\./);
    assert.match(html, /href="#email-monday"[^>]*>Monday’s call emails you the day an area pauses or restarts</);
    assert.match(html, /skip the Mondays when nothing moves\./);
    assert.match(html, /<details[^>]*data-quiet-week-fold[^>]*>\s*<summary[^>]*>The full reading: what changed, why conditions are Sunny and what would change them<\/summary>/);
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
    assert.match(summary, /The full reading: what changed, why conditions are Sunny and what would change them/);
    assert.doesNotMatch(summary, /Pause if|Restart when/, "the radar adds no rule copy to the row");
  });

  it("is quiet only on a live, compared week where nothing moved and nothing is close", () => {
    const page = readFileSync("app/page.tsx", "utf8");
    const rule = page.slice(page.indexOf("const quietWeek ="), page.indexOf(";", page.indexOf("const quietWeek =")));
    for (const guard of [
      "!historicalSelection",
      "!savedCopy",
      "!isDegraded",
      "!comparisonUnavailable",
      'guidanceChange === "held"',
      "!trustStripProps.couldChangeNextWeek",
      'confidenceLabel !== "LOW"',
      'lineStateBand?.state !== "near"',
    ]) {
      assert.ok(rule.includes(guard), `the quiet-week rule checks ${guard}`);
    }
    const fold = page.slice(page.indexOf("<QuietWeekFold"), page.indexOf("</QuietWeekFold>"));
    for (const section of ["<WhatChangedSection", "<WhyConditionsSection", "<WhatWouldChangeSection", "<RecordSection"]) {
      assert.ok(fold.includes(section), `${section} folds on a quiet week`);
    }
    for (const answer of ["<DecisionHero", "<DecisionPicker", "<CompanyCalibration", "<AlertSection"]) {
      assert.ok(!fold.includes(answer), `${answer} stays open: it is the answer, or the alert the fold points to`);
    }
  });
});
