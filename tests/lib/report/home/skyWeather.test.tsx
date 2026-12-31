import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../../../../app/components/DecisionHero";
import { SkyScores } from "../../../../app/components/home/SkyScores";
import { describeSkyNext, HOME_SECTIONS } from "../../../../lib/report/home/homeSectionModel";
import { buildSkyWeather } from "../../../../lib/report/home/skyWeather";
import type { LineState } from "../../../../lib/report/decisions/operatingCalls";

const reading = { regime: "SCARCITY" as const, tightness: 90, riskAppetite: 47, recordDate: "2026-12-18" };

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

  it("renders a pure CSS sky with no WebGL canvas on the homepage hero", () => {
    const html = renderToStaticMarkup(<DecisionHero weeklyCall="Hold." regime="SCARCITY" weather={buildSkyWeather(reading)} aside={<p>the scores</p>} />);
    assert.match(html, /class="weather-hero-sky"/);
    assert.doesNotMatch(html, /<canvas/, "pure CSS sky without WebGL canvas overhead");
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
