import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { HeroSky } from "../../../../app/components/home/HeroSky";
import { DEFAULT_THRESHOLDS } from "../../../../lib/regimeEngineCore";
import { buildSkyTravelRecord, type SkyTravelRecord } from "../../../../lib/report/home/skyTravel";
import { buildSkyWeather } from "../../../../lib/report/home/skyWeather";
import { getPublishedBriefs } from "../../../../lib/report/brief/publishedBriefs";
import { decodeRecordBandMonth, recordBandMonthAt, recordBandMonthCount } from "../../../../lib/report/history/recordBandCodec";
import { loadReportData } from "../../../../lib/report/data/reportData";
import { weeklyHeadline } from "../../../../lib/report/data/reportEvidence";
import { buildWeeklyBriefSnapshot } from "../../../../lib/report/brief/weeklyBriefSnapshot";
import { findTimeMachineGovernedAssessment, getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";

/*
 * The drag back through the record, and the sky carried between pages (2026-12-22). A month
 * read on the sky has to be the month its own page prints, and a reader must never take it
 * for a call that was made at the time.
 */
const originalFetch = globalThis.fetch;
const offline: typeof fetch = async () => {
  throw new Error("Test fetch disabled");
};
beforeEach(() => {
  globalThis.fetch = offline;
});
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const built = buildSkyTravelRecord();
if (!built) throw new Error("The record is empty, so there is nothing to travel through.");
const record: SkyTravelRecord = built;

const heroSky = readFileSync("app/components/home/HeroSky.tsx", "utf8");
const carry = readFileSync("app/components/skyCarry.tsx", "utf8");
const surfaces = readFileSync("app/styles/surfaces.css", "utf8");
const forecast = readFileSync("app/styles/forecast.css", "utf8");

describe("a month on the sky is the month on its own page", () => {
  it("runs from January 1990 to the last month-end, a headline for each", () => {
    assert.ok(record.first.startsWith("1990-01"), record.first);
    assert.equal(recordBandMonthCount(record.months), getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER).length);
    assert.equal(record.callOf.length, recordBandMonthCount(record.months));
    assert.equal(new Set(record.calls).size, record.calls.length, "each headline is sent once");
    assert.ok(record.calls.every((call) => call.length > 20), record.calls.join(" | "));
  });

  it("prints the condition, the scores and the headline that month's page prints, for every month", async () => {
    for (let index = 0; index < record.callOf.length; index += 1) {
      const { year, month } = recordBandMonthAt(record.first, index);
      const reportData = await loadReportData({ year: String(year), month: String(month) });
      const { weeklyCall } = buildWeeklyBriefSnapshot({ reportData, degraded: false });
      const { regime, scores } = reportData.assessment;
      const onPage = [regime, Math.round(scores.tightness), Math.round(scores.riskAppetite), weeklyHeadline(weeklyCall).action];
      const reading = decodeRecordBandMonth(record.months, index);
      const headline = record.calls[Number.parseInt(record.callOf.charAt(index), 36)];
      const onSky = [reading?.regime, reading?.tightness, reading?.riskAppetite, headline];
      assert.deepEqual(onSky, onPage, `${year}-${month}`);
    }
  });

  it("reads the published lines as the published record, whoever hands them over", () => {
    for (const { recordDate, regime } of getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER)) {
      assert.equal(findTimeMachineGovernedAssessment(recordDate, DEFAULT_THRESHOLDS)?.regime, regime, recordDate);
    }
    assert.notEqual(
      findTimeMachineGovernedAssessment("2006-09-29", { ...DEFAULT_THRESHOLDS, riskAppetiteRegime: 10 })?.regime,
      findTimeMachineGovernedAssessment("2006-09-29")?.regime,
      "a line a reader moved is still a what-if",
    );
  });
});

describe("nobody takes a rescored month for a call made then", () => {
  it("knows the month the first brief came out", () => {
    const oldest = getPublishedBriefs().map((brief) => brief.recordDate).sort((left, right) => left.localeCompare(right))[0];
    assert.equal(record.firstBrief.key, oldest?.slice(0, 7));
  });

  it("says so beside every month before it, and names the formula on the rest", () => {
    assert.match(heroSky, /Scored with today’s formula\. Our first brief came out in \$\{travel\.firstBrief\.label\}, and nobody was sent this at the time\./);
    assert.match(heroSky, /This is the end of the month, scored with today’s formula\./);
  });
});

describe("the slider", () => {
  const html = renderToStaticMarkup(
    <HeroSky
      travel={record}
      weather={buildSkyWeather({ regime: "SCARCITY", tightness: 90, riskAppetite: 47, recordDate: "2026-12-18" })}
      callLength={40}
      period={<p>Week of Dec 14</p>}
      call={<h1>Hold.</h1>}
      scores={<p>90 and 47</p>}
    />,
  );

  it("opens on this week, with this week's words and no month", () => {
    assert.match(html, /aria-valuetext="This week"/);
    assert.match(html, /<h1>Hold\.<\/h1>/);
    assert.doesNotMatch(html, /Back to this week|data-sky-month/);
  });

  it("draws each stretch of the record as long as it lasted", () => {
    const lengths = [...html.matchAll(/style="flex-grow:(\d+)"/g)].map((match) => Number(match[1]));
    assert.equal(lengths.reduce((sum, months) => sum + months, 0), record.callOf.length);
  });

  it("keeps this week's words in place, so nothing moves under the finger, and hides itself with no script", () => {
    assert.match(heroSky, /const week = month \? "invisible" : "";/);
    assert.match(forecast, /@media \(scripting: none\) \{\s*\.weather-sky-travel \{ display: none; \}/);
    assert.match(forecast, /touch-action: pan-y;/);
  });
});

describe("the sky is carried from page to page", () => {
  it("only follows the router, gives up on a slow page, and leaves out a reader who asks for less motion", () => {
    assert.match(carry, /!event\.defaultPrevented/, "a full load is the browser's own");
    assert.match(carry, /const HOLD_MS = 600;/);
    assert.match(carry, /prefers-reduced-motion: reduce/);
    assert.match(carry, /"startViewTransition" in document/);
  });

  it("holds still in the stylesheet too under reduced motion", () => {
    const still = surfaces.slice(surfaces.indexOf("@media (prefers-reduced-motion: reduce)", surfaces.indexOf("weather-page-enter {")));
    for (const part of ["group(sky)", "old(sky)", "new(sky)"]) assert.ok(still.includes(`::view-transition-${part}`), part);
  });
});
