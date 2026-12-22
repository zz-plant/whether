import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";

/* The stage selector and the subscribe form read the router. Spread, so the next
   file still gets the real module's other exports. */
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { DecisionHero } from "../app/components/DecisionHero";
import { RegimeRadar } from "../app/components/home/RegimeRadar";
import { ScoreLadder } from "../app/components/ui/scoreLadder";
import { WhatWouldChangeSection } from "../app/components/home/WhatWouldChangeSection";
import { WhatChangedSection } from "../app/components/home/WhatChangedSection";
import { ConditionsLegend } from "../app/components/home/ConditionsLegend";
import { CompanyCalibration } from "../app/components/home/CompanyCalibration";
import { sinceLastVisitDelta } from "../app/components/home/SinceLastVisit";

/*
 * Each fact once per page, in its most useful form (2026-10-09). The homepage
 * printed the four conditions twice above the fold, the change from Cloudy to
 * Freezing three times, the two scores about five times and the stage and runway
 * as a sentence over the two controls that show them; /history printed "Cloudy,
 * held 1 month" four times. These pin which element keeps each fact.
 *
 * `/` suspends at its data boundary in this suite, so its sections render here
 * from the props `app/page.tsx` builds, and the wiring is read from the route.
 */

const text = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const route = readFileSync("app/page.tsx", "utf8");
const lines = { tightness: 70, riskAppetite: 50 };
const changeLines = { tightnessRegime: 70, riskAppetiteRegime: 50 };
const ladders = [
  { metric: "tightness" as const, label: "Funding pressure", value: 90, previous: 90, lines: [{ kind: "callChange" as const, value: 70 }] },
  { metric: "riskAppetite" as const, label: "Risk appetite", value: 49, previous: 56, lines: [{ kind: "callChange" as const, value: 50 }] },
];
const trail = { points: [{ tightness: 60, riskAppetite: 60 }, { tightness: 75, riskAppetite: 55 }], caption: "Trail: month-ends Aug–Sep 2026, then this week.", caveat: null };

describe("/ draws the two scores once at each width", () => {
  /* The guidance block's margin since 2026-11-10 (docs/design/rebuild-covenant.md): each
     score as a figure on its ladder. The conditions map it held is in "What would change
     our mind", where the change lines are the subject. */
  const figures = (
    <div data-hero-scores>
      {ladders.map((ladder) => (
        <ScoreLadder key={ladder.metric} figure label={ladder.label} value={ladder.value} previous={ladder.previous} lines={ladder.lines} />
      ))}
    </div>
  );
  const hero = renderToStaticMarkup(<DecisionHero weeklyCall="Freeze." regime="SCARCITY" aside={figures} />);
  const watch = renderToStaticMarkup(
    <WhatWouldChangeSection ladders={ladders} flipProximity={[]} callChangeLines={lines} regime="SCARCITY" conditionsTrail={trail} />,
  );

  it("on the guidance block's two ladders from md up, and on the changes table's below md", () => {
    assert.match(hero, /<aside class="weather-hero-aside [^"]*"><div class="max-md:hidden"><div data-hero-scores="true">[\s\S]*?data-ladder-figure[\s\S]*?>90<[\s\S]*?data-ladder-figure[\s\S]*?>49</);
    assert.match(route, /<WhatChangedSection[\s\S]*?drawnAbove/, "the changes table is told the block draws the two scores");
    /* Since 2026-12-02 a score row spans the table from md up and its reading cell
       is hidden there: the rail already draws the ladder, so the row does not
       reserve an empty "Where it stands" column beside it. */
    const changedSource = readFileSync("app/components/home/WhatChangedSection.tsx", "utf8");
    assert.match(changedSource, /const merged = drawnAbove && isScore/, "a score row merges its cells when the block draws it");
    assert.match(changedSource, /merged \? "md:hidden" : ""/, "and gives its ladder up from md");
  });

  it("with the conditions map in 'What would change our mind' at every width, and none beside the guidance", () => {
    assert.doesNotMatch(watch, /<figure class="[^"]*\bmd:hidden\b/);
    assert.match(watch, /Funding pressure 90 · Risk appetite 49/);
    assert.doesNotMatch(route, /<RegimeRadar/);
  });

  it("with no 'This week's scores' list under the areas", () => {
    assert.doesNotMatch(readFileSync("app/components/home/DecisionPicker.tsx", "utf8"), /This week&apos;s scores|<SignalReading/);
    assert.doesNotMatch(route, /<DecisionPicker[^>]*scores=/);
  });

  it("with the trail's caption under the map it describes, not in the guidance block", () => {
    assert.match(readFileSync("app/components/home/WhatWouldChangeSection.tsx", "utf8"), /trailCaption: conditionsTrail\?\.caption/);
    assert.doesNotMatch(route, /asideNote=/);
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

  it("carries neither what would change the guidance nor the lines-crossed sentence, which are sections below", () => {
    const mount = route.slice(route.indexOf("<SinceLastVisit"), route.indexOf("/>", route.indexOf("<SinceLastVisit")));
    assert.doesNotMatch(mount, /callChangeLine=|linesCrossedLead=/);
    assert.match(mount, /cardEarlierRegimeLabel=/);
  });
});

/* "What's changed since Nov 9?" is answered first (2026-11-18), with where the two scores
   went: the card prints the scores, not their move, so the answer restates nothing. Where
   nothing was compared, the one sentence that says so. */
describe("/ opens 'What's changed' on its answer, then its table", () => {
  it("with the scores' move as the answer, and one sentence when nothing was compared", () => {
    const compared = renderToStaticMarkup(<WhatChangedSection rows={[]} lead="Risk appetite fell to 44, and funding pressure stayed at 90." comparisonUnavailable={false} />);
    assert.match(compared, /data-section-lead="true">Risk appetite fell to 44, and funding pressure stayed at 90\.</);
    assert.doesNotMatch(compared, /<p class="max-w-3xl/);
    const none = renderToStaticMarkup(<WhatChangedSection rows={[]} lead="No previous week to compare the scores against." comparisonUnavailable />);
    assert.match(none, /No previous week to compare the scores against\./);
    assert.match(route, /lead=\{homeQuestions\.changed\?\.answer\}/);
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
    assert.match(text(html), /Same weather, your rules: a Series A company with 12–24 months of runway, planned monthly · Change(?! settings)/);
    assert.match(html, /data-plan-horizon/);
  });
});

describe("the desktop sticky strip waits for the card to leave the screen", () => {
  it("is gated on the card, as the running head is", () => {
    const strip = readFileSync("app/components/StickyCallStrip.tsx", "utf8");
    assert.match(strip, /\{showStrip && heroLeft \? \(/);
  });
});

describe("/history prints each record fact once", () => {
  it("held months on the stamp and the tile, the counts on their tiles, the margin study as its headline", async () => {
    const page = await import("../app/history/page");
    const html = renderToStaticMarkup(await page.default({ searchParams: Promise.resolve({}) }));
    const visible = text(html.replace(/<p class="sr-only">[\s\S]*?<\/p>/g, ""));

    assert.match(visible, /Latest archived month/);
    assert.equal((visible.match(/Current conditions held/g) ?? []).length, 1);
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
    const basis = printed.indexOf("These are past months scored with today’s formula, not calls we made at the time.");
    assert.ok(basis > printed.indexOf(sentence) && basis < printed.indexOf("Advance warning"), "the basis follows the answer");
    /* The calibration study is a section of /history since 2026-11-25: its band table
       prints once, after the section that links to it. */
    assert.equal((html.match(/Points from the line/g) ?? []).length, 1, "the band table prints once");
    assert.ok(printed.indexOf("Advance warning") < printed.indexOf("Points from the line"), "the answer leads, the study follows");
    assert.match(html, /href="#confidence-record"/);
  });
});
