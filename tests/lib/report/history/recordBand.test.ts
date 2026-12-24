import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RecordBand } from "../../../../app/components/recordBand";
import HistoryPage from "../../../../app/history/page";
import RootLayout from "../../../../app/layout";
import { RECORD_BAND_PATH, showsRecordBand } from "../../../../lib/navigation/globalHeader";

import { RECORD_BAND_HEIGHT, buildRecordBand, findRecordDifferences } from "../../../../lib/report/history/recordBand";
import {
  decodeRecordBandMonth,
  encodeRecordBandMonth,
  isLightField,
  recordBandLineY,
  recordBandMonthAt,
  recordBandMonthCount,
} from "../../../../lib/report/history/recordBandCodec";
import { getPublishedBriefs } from "../../../../lib/report/brief/publishedBriefs";
import { getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";
import type { RegimeKey } from "../../../../lib/types";
import { attributesOf, countOf, textsOf } from "../../../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

/*
 * The record band (docs/design/rebuild-covenant.md): every month-end as one engraved
 * strip under the navigation of History, and no other route. These hold what the drawing claims: one
 * field per stretch, the two bundles the right way up, the published briefs kept apart
 * from the month-ends, and a readout that reads the same months back.
 */

const month = (index: number) => {
  const total = 2012 * 12 + index;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-28`;
};

const series = (regimes: readonly RegimeKey[], scores: (index: number) => { tightness: number; riskAppetite: number }) =>
  regimes.map((regime, index) => ({ recordDate: month(index), regime, ...scores(index) }));

/* The readout island asks for the router; a static render has none. */
mountRouter();
serveUnreachableUpstreams();

/** The root layout as it is served at a path, with no page inside it. */
const layoutAt = async (pathname: string) => {
  mountRouter(pathname);
  try {
    return await renderToHtml(RootLayout({ children: null }));
  } finally {
    mountRouter();
  }
};

const calm = { tightness: 0, riskAppetite: 100 };
const tight = { tightness: 100, riskAppetite: 0 };

describe("the record band's fields and counts", () => {
  const entries = series(
    ["EXPANSION", "EXPANSION", "EXPANSION", "VOLATILE", "VOLATILE", "SCARCITY", "SCARCITY", "SCARCITY", "DEFENSIVE", "EXPANSION"],
    (index) => (index >= 5 && index <= 7 ? tight : calm),
  );
  const band = buildRecordBand(entries);

  it("draws one field per stretch of conditions, in order, covering every month once", () => {
    assert.ok(band);
    assert.deepEqual(
      band.runs.map((run) => [run.regime, run.start, run.length]),
      [["EXPANSION", 0, 3], ["VOLATILE", 3, 2], ["SCARCITY", 5, 3], ["DEFENSIVE", 8, 1], ["EXPANSION", 9, 1]],
    );
    assert.equal(band.months, 10);
    assert.equal(band.changes, 4, "a change is counted where one stretch ends and the next begins");
    assert.equal(band.firstDate, month(0));
    assert.equal(band.lastDate, month(9));
  });

  it("gives each piece of line the ink its field calls for: dark on the light fills, pale on the dense", () => {
    assert.ok(band);
    /* Stormy is the one dark fill since 2026-11-12 (Forecast). */
    assert.ok(isLightField("EXPANSION") && isLightField("SCARCITY") && isLightField("DEFENSIVE"));
    assert.ok(!isLightField("VOLATILE"));
    /* Two bundles of five lines, each cut into one piece per stretch. */
    assert.equal(band.wide.paths.length, 2 * 5 * band.runs.length);
    assert.equal(band.narrow.paths.length, 2 * 4 * band.runs.length);
    assert.deepEqual(
      band.wide.paths.slice(0, band.runs.length).map((path) => path.light),
      [true, false, true, true, true],
    );
  });

  it("writes each piece as a start and whole-unit steps, so the drawing stays small", () => {
    assert.ok(band);
    assert.equal(band.wide.width, 30, "three samples a month");
    assert.equal(band.narrow.width, 10, "one sample a month on a phone");
    for (const path of [...band.wide.paths, ...band.narrow.paths]) {
      assert.match(path.d, /^M\d+ -?\d+l(?:1 -?\d+)(?: 1 -?\d+)*$/);
    }
  });

  it("returns nothing for a record too short to draw", () => {
    assert.equal(buildRecordBand(entries.slice(0, 1)), null);
    assert.equal(buildRecordBand([]), null);
  });
});

describe("easier is up on the band, as on every other drawing", () => {
  const flat = (value: number) => Array.from({ length: 6 }, () => value);
  const at = (bundle: "risk" | "pressure", risk: number, pressure: number) =>
    recordBandLineY({ bundle, line: 0, month: 3, regime: "EXPANSION", series: { risk: flat(risk), pressure: flat(pressure) }, pattern: false, spread: 1 });

  it("draws higher risk appetite higher, and higher funding pressure lower", () => {
    assert.ok(at("risk", 100, 0) < at("risk", 0, 0), "a smaller y is higher on the band");
    assert.ok(at("pressure", 0, 100) > at("pressure", 0, 0));
  });

  it("keeps risk appetite above funding pressure, inside the band", () => {
    assert.ok(at("risk", 0, 0) < at("pressure", 0, 0));
    for (const value of [at("risk", 100, 0), at("risk", 0, 0), at("pressure", 0, 0), at("pressure", 0, 100)]) {
      assert.ok(value > 0 && value < RECORD_BAND_HEIGHT);
    }
  });

  it("draws Sunny plain and gives every other condition a pattern of its own", () => {
    const wobble = (regime: RegimeKey) => {
      const values = Array.from({ length: 24 }, (_, step) =>
        recordBandLineY({ bundle: "risk", line: 0, month: 1 + step / 6, regime, series: { risk: flat(50), pressure: flat(50) }, pattern: true, spread: 1 }),
      );
      return Math.max(...values) - Math.min(...values);
    };
    assert.equal(wobble("EXPANSION"), 0);
    for (const regime of ["VOLATILE", "DEFENSIVE", "SCARCITY"] as const) assert.ok(wobble(regime) > 5, regime);
  });
});

describe("the published briefs are marked apart from the month-ends", () => {
  const entries = series(["EXPANSION", "EXPANSION", "DEFENSIVE", "DEFENSIVE"], () => calm);
  const briefs = [
    { recordDate: "2012-03-12", regime: "SCARCITY" as const, slug: "2012-w11" },
    { recordDate: "2012-02-06", regime: "EXPANSION" as const, slug: "2012-w06" },
    { recordDate: "2012-06-04", regime: "DEFENSIVE" as const, slug: "2012-w23" },
  ];
  const band = buildRecordBand(entries, briefs);

  it("places each brief by its date and says where publication began", () => {
    assert.ok(band);
    assert.deepEqual(band.marks.map((mark) => mark.slug), ["2012-w06", "2012-w11", "2012-w23"]);
    const first = band.marks.at(0)?.at ?? -1;
    assert.ok(first > 0.25 && first < 0.5, "a February brief sits in the second of four months");
    assert.equal(band.publishedFrom, first);
    assert.equal(band.marks.at(-1)?.at, 1, "a brief after the last month-end sits at the band's edge");
  });

  it("has no marks and no start of publication with no brief", () => {
    const bare = buildRecordBand(entries);
    assert.ok(bare);
    assert.deepEqual(bare.marks, []);
    assert.equal(bare.publishedFrom, null);
  });

  it("finds where a brief and its month-end name different conditions, and claims no cause", () => {
    assert.deepEqual(findRecordDifferences(entries, briefs), [
      { published: "SCARCITY", recorded: "DEFENSIVE", briefs: 1, months: ["2012-03"] },
    ]);
    /* A brief whose month has no month-end yet is not a difference. */
    assert.deepEqual(findRecordDifferences(entries, briefs.slice(2)), []);
  });

  it("prints each difference on /history as two facts, with no cause", async () => {
    const differences = findRecordDifferences(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER), getPublishedBriefs());
    assert.ok(differences.length > 0);
    const printed = textsOf(await renderToHtml(await HistoryPage({})), "[data-record-difference]");
    assert.equal(printed.length, differences.length);
    for (const sentence of printed) {
      assert.match(sentence, /^We called .+ With today’s formula, .+ We’ve left the briefs? as written\.$/);
      assert.doesNotMatch(sentence, /\b(because|after we|re-scored)\b/i);
    }
  });
});

describe("the readout reads the same months back", () => {
  const entries = series(["EXPANSION", "VOLATILE", "DEFENSIVE", "SCARCITY"], (index) => ({ tightness: index * 33.4, riskAppetite: 100 - index * 25 }));
  const band = buildRecordBand(entries);

  it("encodes one token a month and decodes it to the month's conditions and rounded scores", () => {
    assert.ok(band);
    assert.equal(recordBandMonthCount(band.encoded), 4);
    assert.equal(band.encoded.length, 4 * 7);
    assert.deepEqual(decodeRecordBandMonth(band.encoded, 0), { regime: "EXPANSION", tightness: 0, riskAppetite: 100 });
    assert.deepEqual(decodeRecordBandMonth(band.encoded, 3), { regime: "SCARCITY", tightness: 100, riskAppetite: 25 });
    assert.equal(decodeRecordBandMonth(band.encoded, 4), null);
    assert.equal(encodeRecordBandMonth({ regime: "VOLATILE", tightness: 140, riskAppetite: -3 }), "V100000", "a score is held to 0 to 100");
  });

  it("names a slot's calendar month from the band's first date", () => {
    assert.deepEqual(recordBandMonthAt("2012-01-31", 0), { year: 2012, month: 1 });
    assert.deepEqual(recordBandMonthAt("2012-01-31", 11), { year: 2012, month: 12 });
    assert.deepEqual(recordBandMonthAt("2012-01-31", 12), { year: 2013, month: 1 });
  });
});

describe("the band is the frame's, and takes nothing a route did not already hold", () => {
  const component = readFileSync("app/components/recordBand.tsx", "utf8");
  const readout = readFileSync("app/components/recordBandReadout.tsx", "utf8");
  const plate = readFileSync("app/history/recordPlateCanvas.tsx", "utf8");

  it("mounts once, under the header, and reads the bundled month-end series", async () => {
    const page = await layoutAt("/history");
    assert.equal(countOf(page, "[data-record-band]"), 1);
    assert.ok(page.indexOf("</header>") < page.indexOf("data-record-band"), "under the header");
    const [months] = attributesOf(page, "[data-record-band]", "data-months");
    assert.equal(recordBandMonthCount(months ?? ""), getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER).length);
    assert.doesNotMatch(component, /"use client"|await |fetch\(/, "the still image is server-drawn and makes no request");
  });

  it("keeps the two client pieces off the data: they read the band's own attribute", () => {
    for (const source of [readout, plate]) {
      assert.match(source, /^"use client";/);
      assert.match(source, /from "\.\.\/\.\.\/lib\/report\/history\/recordBandCodec"/);
      assert.doesNotMatch(source, /timeMachineCache|publishedBriefs|report\/history\/recordBand"/);
    }
  });

  it("lets a vertical swipe scroll the page, and leaves a narrow screen and reduced motion alone", () => {
    assert.match(readFileSync("app/styles/record-band.css", "utf8"), /\.record-band-plate \{[^}]*touch-action: pan-y/);
    assert.match(plate, /prefers-reduced-motion: reduce/);
    assert.match(plate, /width < MIN_WIDTH/);
  });
});

/*
 * The band's foot (2026-11-18). A first visit met the band, then a weather word, with
 * nothing saying whose guidance it was: the category line was a dismissible first-visit
 * line on the homepage, under the band. And the fills had no key at any width; on a
 * phone, where the lines are drawn plain, the colour was the only cue.
 */
describe("the band says what the site is and names its colours", () => {
  const html = renderToStaticMarkup(createElement(RecordBand));
  const css = readFileSync("app/styles/record-band.css", "utf8");

  it("prints the category line in the disclosure's summary, with nothing to dismiss it", () => {
    assert.match(html, /<span class="record-band-what" data-category-line="true">Weekly operating guidance for startup leaders\.<\/span>/);
    assert.doesNotMatch(html, /Dismiss|data-weather-first-run-orientation/);
  });

  it("folds the band behind a native disclosure whose summary stays visible", () => {
    /* Open in the server's HTML (2026-11-26): the band is History's, and opening it from script
       after the first paint shifted the page down 356px. */
    assert.match(html, /<details class="record-band-details weather-auto-chevron" data-record-band-disclosure="true" open="">/);
    const summary = /<summary class="record-band-summary">([\s\S]*?)<\/summary>/.exec(html)?.[1] ?? "";
    assert.match(summary, /data-category-line/, "the frame's words stay on the closed row");
    assert.match(summary, /The record since \d{4}/);
    assert.ok(html.indexOf("data-record-band-plate") > html.indexOf("</summary>"), "the chart is inside the disclosure");
    assert.ok(html.indexOf("data-record-band-readout") > html.indexOf("</summary>"), "the readout is inside it too");
    /* Attribute order is the renderer's: tests/app/components/reportShellSections.test.tsx mocks next/link
       process-wide and puts href first, so a shuffled run that loads it earlier flips the order. */
    assert.match(html, /<a(?=[^>]*\bclass="record-band-link")(?=[^>]*\bhref="\/history")[^>]*>History<\/a>/);
  });

  it("names each condition the band draws beside its fill, at every width", () => {
    const key = /<ul class="record-band-key"[^>]*>([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? "";
    for (const [regime, label] of [["EXPANSION", "Sunny"], ["DEFENSIVE", "Cloudy"], ["VOLATILE", "Stormy"], ["SCARCITY", "Freezing"]]) {
      assert.match(key, new RegExp(`<li data-regime="${regime}"><i class="record-band-key-swatch"></i>${label}</li>`), label);
    }
    assert.match(css, /\.record-band-key-swatch \{[^}]*background: var\(--regime-accent\)/, "the field's own fill, from the data-regime map");
    assert.doesNotMatch(css, /\.record-band-key[^{]*\{[^}]*display: none/, "not hidden on a phone");
  });

  it("keeps the two counts after the key, under their own names", () => {
    assert.ok(html.indexOf("data-record-band-key") < html.indexOf("data-record-band-readout"));
    assert.match(html, /\d+ months since/);
  });
});

/*
 * The closed band's horizon (2026-11-21). The disclosure protects the first
 * screen, but a closed bar that says only "The record since 2012" hides the one
 * drawing that makes the record worth opening. A 4px proportional strip of the
 * runs sits on its bottom edge, with no extra words and no extra height beyond
 * the strip itself.
 */
describe("the closed band teases the record it holds", () => {
  const html = renderToStaticMarkup(createElement(RecordBand));
  const css = readFileSync("app/styles/record-band.css", "utf8");

  it("draws one proportional segment per run, covering every month once", () => {
    const horizon = /data-record-band-horizon="true">([\s\S]*?)<\/span><\/summary>/.exec(html)?.[1] ?? "";
    const segments = [...horizon.matchAll(/data-regime="([A-Z]+)" style="flex-grow:(\d+)"/g)];
    assert.ok(segments.length > 0, "the strip is drawn");
    const months = recordBandMonthCount(/data-months="([^"]+)"/.exec(html)?.[1] ?? "");
    assert.equal(
      segments.reduce((sum, [, , grow]) => sum + Number(grow), 0),
      months,
      "the strip is the record's own proportions, not a decorative gradient",
    );
  });

  it("hides the strip once the band is open, and thickens it on hover", () => {
    assert.match(css, /\.record-band-details\[open\] \.record-band-horizon \{\s*display: none/);
    assert.match(css, /\.record-band-summary:hover \.record-band-horizon/);
    assert.match(css, /prefers-reduced-motion: no-preference/);
  });

  /* The band arrives open, so the canvas has a height to draw into on the first paint and
     nothing opens it later (2026-11-26: that late open was a layout shift of 0.22). */
  it("arrives open on /history, and the plate canvas does not open it", () => {
    const plate = readFileSync("app/history/recordPlateCanvas.tsx", "utf8");
    assert.match(html, /data-record-band-disclosure="true" open=""/);
    assert.doesNotMatch(plate, /disclosure\.open = /);
    assert.match(plate, /addEventListener\("toggle", schedule\)/);
  });
});

/*
 * History only (2026-11-25). The band opened on every route, a second way into History
 * beside the header's tab. Until 2026-12-22 the other routes printed the category line in its
 * place; the quiet header dropped it, and every page now opens on its own first line.
 */
describe("the band is History's, and no other route prints a strip under the header", () => {
  it("draws the band on /history and nowhere else", () => {
    assert.equal(RECORD_BAND_PATH, "/history");
    assert.ok(showsRecordBand("/history"));
    assert.ok(showsRecordBand("/history/"), "a trailing slash is the same route");
    for (const path of ["/", "/operate", "/signals", "/trust", "/resources", "/history/2022-09", "/brief/2026-11-23"]) {
      assert.ok(!showsRecordBand(path), `${path} draws no strip`);
    }
  });

  it("decides by the path, in a client gate fed a server-drawn band", async () => {
    assert.equal(countOf(await layoutAt("/history"), "[data-record-band]"), 1);
    for (const path of ["/", "/signals", "/history/2022-09"]) assert.equal(countOf(await layoutAt(path), "[data-record-band]"), 0, path);
    const gate = readFileSync("app/components/recordBandRouteGate.tsx", "utf8");
    assert.match(gate, /^"use client";/);
    assert.doesNotMatch(gate, /timeMachineCache|publishedBriefs|from "next\/headers"/, "the gate holds no data and reads no request");
  });
});
