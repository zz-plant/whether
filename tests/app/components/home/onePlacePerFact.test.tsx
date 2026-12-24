import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ScoreFigures } from "../../../../app/components/home/ScoreFigures";
import { RegimeRadar } from "../../../../app/components/home/RegimeRadar";
import { WhatWouldChangeSection } from "../../../../app/components/home/WhatWouldChangeSection";
import { WhatChangedSection } from "../../../../app/components/home/WhatChangedSection";
import { ConditionsLegend } from "../../../../app/components/home/ConditionsLegend";
import { CompanyCalibration } from "../../../../app/components/home/CompanyCalibration";
import { SinceLastVisit, sinceLastVisitDelta } from "../../../../app/components/home/SinceLastVisit";
import { DecisionHero } from "../../../../app/components/DecisionHero";
import { buildRegimeAlert } from "../../../../lib/report/wording/reportFormatting";
import { attributesOf, countOf, textsOf } from "../../../fixtures/htmlQuery";
import { visibleTextOf } from "../../../fixtures/questionMarkup";
import { homeElements, publishedArtifact, renderHome } from "../../../fixtures/renderHome";
import { mountRouter, propsHandedTo } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
/* The stage selector and the subscribe form read the router. */
mountRouter();

/*
 * Each fact once per page, in its most useful form (2026-10-09). The homepage
 * printed the four conditions twice above the fold, the change from Cloudy to
 * Freezing three times, the two scores about five times and the stage and runway
 * as a sentence over the two controls that show them; /history printed "Cloudy,
 * held 1 month" four times. These pin which element keeps each fact.
 *
 * What one section says is rendered from props a week can be made of; what the
 * page prints once, and where, is asked of the whole page.
 */

const text = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const lines = { tightness: 70, riskAppetite: 50 };
const changeLines = { tightnessRegime: 70, riskAppetiteRegime: 50 };
const ladders = [
  { metric: "tightness" as const, label: "Funding pressure", value: 90, previous: 90, lines: [{ kind: "callChange" as const, value: 70 }] },
  { metric: "riskAppetite" as const, label: "Risk appetite", value: 49, previous: 56, lines: [{ kind: "callChange" as const, value: 50 }] },
];
const trail = { points: [{ tightness: 60, riskAppetite: 60 }, { tightness: 75, riskAppetite: 55 }], caption: "Trail: month-ends Aug–Sep 2026, then this week.", caveat: null };

describe("/ draws the two scores once", () => {
  /* The sky's own figures since 2026-12-22. Until 2026-12-23 the margin under it drew both
     again, each on its ladder; those open "Why Freezing?" now. */
  const why = renderToStaticMarkup(<ScoreFigures figures={ladders.map(({ previous: _previous, ...ladder }) => ladder)} checks={[]} />);
  const watch = renderToStaticMarkup(
    <WhatWouldChangeSection ladders={ladders} flipProximity={[]} callChangeLines={lines} regime="SCARCITY" conditionsTrail={trail} />,
  );

  it("on the sky, with their ladders inside the reasons and none in the margin", async () => {
    assert.match(why, /data-score-figures="true"[\s\S]*?data-ladder-figure[\s\S]*?>90<[\s\S]*?data-ladder-figure[\s\S]*?>49</);
    const page = await renderHome();
    assert.equal(countOf(page, "[data-score-figures]"), 1);
    assert.equal(countOf(page, "[data-quiet-week-fold] #why-conditions [data-score-figures]"), 1, "the ladders are behind the reasons, not under the sky");
    assert.equal(countOf(page, "[data-ladder-figure]"), countOf(page, "[data-score-figures] [data-ladder-figure]"), "and drawn nowhere else");
    /* Since 2026-12-02 a score row spans the table from md up and its reading cell
       is hidden there: the section after it draws the ladder, so the row does not
       reserve an empty "Where it stands" column beside it. */
    assert.equal(countOf(page, "#what-changed [data-signal=tightness], #what-changed [data-signal=riskAppetite]"), 2);
    for (const score of ["tightness", "riskAppetite"]) {
      assert.deepEqual(attributesOf(page, `#what-changed tr[data-signal=${score}] > *`, "colspan"), ["2"], `the ${score} row merges its cells`);
    }
  });

  it("with the conditions map in 'What would change this guidance' at every width, and none beside the guidance", async () => {
    assert.doesNotMatch(watch, /<figure class="[^"]*\bmd:hidden\b/);
    assert.match(watch, /Funding pressure 90 · Risk appetite 49/);
    const page = await renderHome();
    /* Since 2026-12-22 the page draws that map in a section of its own. */
    assert.equal(countOf(page, "[data-weather-map]"), 1);
    assert.equal(countOf(page, "#weather-map [data-weather-map]"), 1);
  });

  it("with no 'This week's scores' list under the areas", async () => {
    /* The areas print where a score stands against a line, never the pair as a list. */
    for (const options of [{ savedCopy: true }, { searchParams: { month: "3", year: "2023" } }]) {
      const areas = textsOf(await renderHome(options), "#what-it-changes").join(" ");
      assert.match(areas, /What’s on hold\?/);
      assert.doesNotMatch(areas, /This week['’]s scores|\/100|Funding pressure \d+[,.·] ?Risk appetite \d+/i);
    }
  });

  it("with the trail's caption under the map it describes, not in the guidance block", async () => {
    assert.match(visibleTextOf(watch), /Trail: month-ends Aug–Sep 2026, then this week\./);
    const page = await renderHome();
    assert.match(textsOf(page, "#weather-map").join(" "), /Month-ends since [A-Z][a-z]{2} \d/, "the page's map names its trail");
    assert.doesNotMatch(textsOf(page, "#share-ready-artifact").join(" "), /month-ends/i);
  });
});

describe("/ defines the four conditions once at each width", () => {
  it("as the one-line legend at every width, now the guidance block has no map", () => {
    const html = renderToStaticMarkup(<ConditionsLegend thresholds={changeLines} currentRegime="SCARCITY" />);
    assert.doesNotMatch(/<section[^>]*>/.exec(html)?.[0] ?? "", /md:hidden/);
    assert.match(html, /<span data-conditions-definitions="true">/);
  });

  it("as the map from md up, with each line's value at the line", () => {
    const html = renderToStaticMarkup(
      <RegimeRadar tightness={90} riskAppetite={49} tightnessThreshold={70} riskAppetiteThreshold={50} currentRegime="SCARCITY" />,
    );
    assert.match(html, />70<\/text>[\s\S]*>50<\/text>/);
  });
});

describe("/ says what changed since a visit only when the card has not", () => {
  const now = { regimeLabel: "Freezing", call: "Approve only renewals." };

  it("says nothing when nothing moved", () => {
    assert.equal(sinceLastVisitDelta(now, now, undefined), null);
  });

  it("says nothing when the change is the earlier conditions the card's stamp line names", () => {
    assert.equal(sinceLastVisitDelta({ regimeLabel: "Cloudy", call: "Hire selectively." }, now, "Cloudy"), null);
  });

  it("says the change when the visit saw other conditions than the card names", () => {
    assert.deepEqual(sinceLastVisitDelta({ regimeLabel: "Sunny", call: "Hire." }, now, "Cloudy"), { regimeChanged: true, callChanged: true });
    assert.deepEqual(sinceLastVisitDelta({ regimeLabel: "Cloudy", call: "Hire." }, now, undefined), { regimeChanged: true, callChanged: true });
  });

  it("says the guidance changed under the same conditions", () => {
    assert.deepEqual(sinceLastVisitDelta({ regimeLabel: "Freezing", call: "Freeze." }, now, "Cloudy"), { regimeChanged: false, callChanged: true });
  });

  it("carries neither what would change the guidance nor the lines-crossed sentence, which are sections below", async () => {
    const page = await renderHome();
    const [strip] = propsHandedTo(await homeElements(), SinceLastVisit);
    assert.ok(strip);
    /* The strip draws nothing until it has read the browser, so what it could say is what it is handed. */
    const { reversal } = publishedArtifact(page);
    assert.ok(reversal && textsOf(page, "#what-would-change").join(" ").includes(reversal), "the change line is that section's");
    assert.ok(!JSON.stringify(strip).includes(reversal), "and not the strip's");
    assert.deepEqual(Object.keys(strip).toSorted(), ["boardDeckHref", "cardEarlierRegimeLabel", "current"]);

    /* On a week the conditions changed, the strip knows the earlier ones the card names. */
    const changed = await homeElements({
      reading: (data) => ({ ...data, regimeAlert: buildRegimeAlert(data.assessment, { ...data.assessment, regime: "SCARCITY" }, data.treasury.record_date, "2026-05-29") }),
    });
    assert.match(propsHandedTo(changed, DecisionHero)[0]?.earlier ?? "", /Freezing/);
    assert.equal(propsHandedTo(changed, SinceLastVisit)[0]?.cardEarlierRegimeLabel, "Freezing");
  });
});

/* "What's changed since Nov 9?" is answered first (2026-11-18), with where the two scores
   went: the card prints the scores, not their move, so the answer restates nothing. Where
   nothing was compared, the one sentence that says so. */
describe("/ opens 'What's changed' on its answer, then its table", () => {
  it("with the scores' move as the answer, and one sentence when nothing was compared", async () => {
    const compared = renderToStaticMarkup(<WhatChangedSection rows={[]} lead="Risk appetite fell to 44, and funding pressure stayed at 90." comparisonUnavailable={false} />);
    assert.match(compared, /data-section-lead="true">Risk appetite fell to 44, and funding pressure stayed at 90\.</);
    assert.doesNotMatch(compared, /<p class="max-w-3xl/);
    const none = renderToStaticMarkup(<WhatChangedSection rows={[]} lead="There's no earlier week to compare with." comparisonUnavailable />);
    assert.match(none, /There(?:&#x27;|')s no earlier week to compare with\./);
    const [lead] = textsOf(await renderHome(), "#what-changed [data-section-lead]");
    assert.match(lead ?? "", /^Funding pressure (rose|fell|stayed) .*risk appetite (rose|fell|stayed) /i, "the page hands it the answer to its own question");
  });
});

describe("/ states the stage and runway in the controls alone", () => {
  it("drops the sentence over them and marks the defaults inside them", () => {
    const html = renderToStaticMarkup(<CompanyCalibration stageLabel="Series A" activeStage="series-a" />);
    assert.doesNotMatch(text(html), /Lines set for|the defaults/);
    assert.match(text(html), /First repeatable revenue \(default\)/);
    assert.match(text(html), /Follow the guidance \(default\)/);
    assert.doesNotMatch(html, /max-sm:hidden/, "since #1698 the header pills are gone, so the inline calibration renders at every width");
    assert.match(html, /<section[^>]*class="[^"]*\btarget:block\b/, "a link to the section shows it on a phone");
    assert.match(html, /<details class="[^"]*\bgroup-target\/calibration:block\b/, "and its controls with it");
  });

  it("names the plan horizon in the folded line once it folds there", () => {
    // The fold has held the horizon since 2026-11-03; a line naming only stage and
    // runway did not say it was in there.
    const html = renderToStaticMarkup(
      <CompanyCalibration stageLabel="Series A" activeStage="series-a" horizon={{ control: <span data-control />, current: "monthly" }} />,
    );
    assert.match(text(html), /Your rules: a Series A company with 12–24 months of runway, planned monthly · Change(?! settings)/);
    assert.match(html, /data-plan-horizon/);
  });
});

describe("the desktop sticky strip waits for the card to leave the screen", () => {
  it("is gated on the card, as the running head is", () => {
    /* Two scroll states, which no render here reaches. */
    const strip = readFileSync("app/components/StickyCallStrip.tsx", "utf8");
    assert.match(strip, /\{showStrip && heroLeft \? \(/);
  });
});

describe("/history prints each record fact once", () => {
  it("held months on the stamp and the tile, the counts on their tiles, the margin study as its headline", async () => {
    const page = await import("../../../../app/history/page");
    const html = renderToStaticMarkup(await page.default({ searchParams: Promise.resolve({}) }));
    const visible = text(html.replace(/<p class="sr-only">[\s\S]*?<\/p>/g, ""));

    assert.match(visible, /Latest archived month/);
    assert.equal((visible.match(/Current conditions have lasted/g) ?? []).length, 1);
    assert.doesNotMatch(visible, /held \d+ months? since|month-end conditions had been/);
    const readings = /Months on record (\d+)/.exec(visible)?.[1];
    assert.ok(readings, "the readings tile prints the count");
    assert.ok(!visible.includes(`${readings} month-end readings`), "the reading count is its tile's");
    assert.doesNotMatch(visible, /Record starts|Fixed historical snapshot/);

    /* The count answers the page's question, once, under it, with the misses in the same
       sentence; the marks beside it do not print it again (2026-12-22). */
    const printed = text(html.replace(/<script\b[\s\S]*?<\/script>/g, " "));
    const answer = /Has it been right\? [^.]+\. Conditions have changed (\d+) times since [A-Z][a-z]{2} \d{4}: (\d+) with advance warning and (\d+) without\./;
    const [sentence, total, warned, missed] = answer.exec(printed) ?? [];
    assert.ok(sentence, "the question, then its answer");
    assert.equal(Number(warned) + Number(missed), Number(total), "every change is counted as one or the other");
    assert.ok(!visible.includes(`${total} changes in conditions`), "the change count is its tile's");
    assert.equal(printed.split(`Conditions have changed ${total} times`).length - 1, 1, "the count prints once");
    assert.ok(printed.indexOf("Has it been right?") < printed.indexOf("Advance warning"), "the answer leads, the marks follow");
    /* What the answer is about, before any other count: a rescored month is not a call. */
    const basis = printed.indexOf("We scored these past months with today’s formula. They aren’t what we said at the time.");
    assert.ok(basis > printed.indexOf(sentence) && basis < printed.indexOf("Advance warning"), "the basis follows the answer");
    /* The calibration study is a section of /history since 2026-11-25: its band table
       prints once, after the section that links to it. */
    assert.equal((html.match(/Points from the line/g) ?? []).length, 1, "the band table prints once");
    assert.ok(printed.indexOf("Advance warning") < printed.indexOf("Points from the line"), "the answer leads, the study follows");
    assert.match(html, /href="#confidence-record"/);
  });
});
