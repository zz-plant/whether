import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../../../../app/components/DecisionHero";
import { SkyScores } from "../../../../app/components/home/SkyScores";
import { describeSkyNext, HOME_SECTIONS } from "../../../../lib/report/home/homeSectionModel";
import { buildSkyWeather, SKY_KEY } from "../../../../lib/report/home/skyWeather";
import type { LineState } from "../../../../lib/report/decisions/operatingCalls";

/*
 * The living sky (2026-12-22). The homepage's sky is drawn from the two scores, so every
 * mark in it has to be a reading, the same reading has to draw the same sky, and nothing on
 * the page may wait for it, move for a reader who asks for stillness, or keep moving with no
 * way to stop it.
 */
const reading = { regime: "SCARCITY" as const, tightness: 90, riskAppetite: 47, recordDate: "2026-12-18" };
const sky = readFileSync("app/components/home/livingSky.tsx", "utf8");
const renderer = readFileSync("app/components/home/skyRenderer.ts", "utf8");
const forecast = readFileSync("app/styles/forecast.css", "utf8");

describe("the sky is the week's reading", () => {
  it("takes its sun, its lines and its kind from the scores and the condition", () => {
    const { seed, ...drawn } = buildSkyWeather(reading);
    assert.deepEqual(drawn, { kind: 3, risk: 0.47, pressure: 0.9 });
    assert.ok(seed >= 0 && seed < 100);
  });

  it("draws one week the same way every time, and another week another way", () => {
    assert.deepEqual(buildSkyWeather(reading), buildSkyWeather({ ...reading }));
    assert.notEqual(buildSkyWeather(reading).seed, buildSkyWeather({ ...reading, recordDate: "2026-12-11" }).seed);
  });

  it("keeps a score outside 0 to 100 inside the drawing", () => {
    const { risk, pressure } = buildSkyWeather({ ...reading, tightness: 112, riskAppetite: -4 });
    assert.deepEqual([risk, pressure], [0, 1]);
  });

  it("tells the four conditions apart by shape as well as colour", () => {
    const kinds = (["EXPANSION", "DEFENSIVE", "VOLATILE", "SCARCITY"] as const).map((regime) => buildSkyWeather({ ...reading, regime }).kind);
    assert.deepEqual(kinds, [0, 1, 2, 3]);
  });

  it("says how to read it, on the page that draws it", () => {
    const html = renderToStaticMarkup(<DecisionHero weeklyCall="Hold." regime="SCARCITY" weather={buildSkyWeather(reading)} aside={<p>the scores</p>} />);
    assert.ok(html.includes(SKY_KEY));
    assert.match(html, /<span aria-hidden="true" class="weather-living-sky" data-living-sky="css"><canvas><\/canvas><\/span>/, "decoration, and the stylesheet's sky until it has drawn");
  });
});

describe("nothing waits for the sky, and nobody is made to watch it", () => {
  it("loads its drawing after the page is idle, from a file of its own", () => {
    assert.match(sky, /whenIdle\(\(\) => \{\s*void import\("\.\/skyRenderer"\)/);
    assert.match(sky, /import type \{[^}]*\} from "\.\/skyRenderer"/, "only types are imported up front");
    assert.match(renderer, /failIfMajorPerformanceCaveat: true/, "a device with no graphics chip keeps the stylesheet's sky");
  });

  it("holds still for reduced motion, a data saver and screenshot mode", () => {
    const still = sky.slice(sky.indexOf("const wantsStill"), sky.indexOf("const whenIdle"));
    assert.match(still, /saveData/);
    assert.match(still, /dataset\.screenshot/);
    assert.match(still, /prefers-reduced-motion: reduce/);
    assert.match(forecast, /@media \(prefers-reduced-motion: reduce\) \{\s*\.weather-living-sky \{ transition: none; \}/);
  });

  it("stops off screen and in a hidden tab, and can be held still by hand", () => {
    assert.match(sky, /IntersectionObserver/);
    assert.match(sky, /document\.hidden/);
    assert.match(sky, /"Move the sky" : "Hold the sky still"/);
  });
});

describe("the two scores at the foot of the sky", () => {
  it("prints each number with its name and which way is better", () => {
    const html = renderToStaticMarkup(
      <SkyScores scores={[{ metric: "tightness", label: "Funding pressure", value: 90, better: "lower" }, { metric: "riskAppetite", label: "Risk appetite", value: 46.6, better: "higher" }]} checks={[]} />,
    );
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    assert.equal(text, "Funding pressure lower is better 90 Risk appetite higher is better 47");
  });

  it("names how many areas are on hold and leads to their rows, or says none is", () => {
    const strip = (...states: LineState[]) => ({ cells: states.map((state) => ({ state })) });
    assert.deepEqual(describeSkyNext(strip("crossed", "crossed", "near", "clear", "crossed")), { label: "3 of 5 areas are on hold", href: `#${HOME_SECTIONS.areas.id}` });
    assert.equal(describeSkyNext(strip("clear", "near"))?.label, "No area is on hold");
    assert.equal(describeSkyNext(null), null);
  });
});
