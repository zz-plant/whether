import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RunwayCashChart } from "../app/operate/components/runwayCashChart";
import { buildRunwayCashChart, describePastStretches, pastStretches } from "../lib/report/runwayCashChart";

const now = new Date("2026-12-23T12:00:00Z");
const hold = { minMonths: 12, maxMonths: 21 };
const plan = { cashUsd: 2_100_000, runwayMonths: 15, raiseWindow: { startMonth: 2, endMonth: 5 }, hold, now };
const built = (changes: Partial<Parameters<typeof buildRunwayCashChart>[0]> = {}) => {
  const chart = buildRunwayCashChart({ ...plan, ...changes });
  assert.ok(chart);
  return chart;
};
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the falling-cash chart", () => {
  it("ends the line at zero in the month the runway ends, and names it", () => {
    const chart = built();
    assert.deepEqual(chart.end, { month: 15, cashUsd: 0 });
    assert.deepEqual(chart.runsOut, { month: 15, label: "Mar 2028", onPlot: true });
    assert.ok(chart.domain > hold.maxMonths, "the whole range to hold fits");
  });

  it("names the raise window, with the year once where both months share it", () => {
    assert.equal(built().raise?.label, "Raise Feb to May 2027");
    assert.equal(built({ raiseWindow: { startMonth: 11, endMonth: 14 } }).raise?.label, "Raise Nov 2027 to Feb 2028");
    assert.equal(built({ raiseWindow: { startMonth: 0, endMonth: 2 } }).raise?.label, "Raise now, by Feb 2027");
    assert.equal(built({ raiseWindow: null }).raise, null);
  });

  it("names no month before the reader's own date is known", () => {
    const chart = built({ now: null });
    assert.equal(chart.raise?.label, null);
    assert.doesNotMatch(words(renderToStaticMarkup(<RunwayCashChart chart={chart} />)), /\b20\d\d\b/);
  });

  it("lets a very long runway leave the plot with cash in the bank", () => {
    const chart = built({ runwayMonths: 150 });
    assert.equal(chart.domain, 42);
    assert.equal(chart.runsOut.onPlot, false);
    assert.equal(Math.round(chart.end.cashUsd), Math.round(2_100_000 * (1 - 42 / 150)));
    assert.doesNotMatch(renderToStaticMarkup(<RunwayCashChart chart={chart} />), /data-cash-out-label/);
  });

  it("draws nothing without cash or a runway", () => {
    assert.equal(buildRunwayCashChart({ ...plan, cashUsd: 0 }), null);
    assert.equal(buildRunwayCashChart({ ...plan, runwayMonths: 0 }), null);
  });

  it("says on the raise window when fundraising is on hold", () => {
    assert.match(words(renderToStaticMarkup(<RunwayCashChart chart={built()} raiseOnHold />)), /Raise Feb to May 2027 \(on hold this week\)/);
    assert.doesNotMatch(renderToStaticMarkup(<RunwayCashChart chart={built()} />), /on hold/);
  });
});

describe("how long past conditions lasted", () => {
  const series = (runs: [("SCARCITY" | "EXPANSION"), number][]) => {
    let month = 0;
    return runs.flatMap(([regime, length]) =>
      Array.from({ length }, () => {
        const year = 2000 + Math.floor(month / 12);
        const entry = { year, month: (month % 12) + 1, recordDate: `${year}-${String((month % 12) + 1).padStart(2, "0")}-28`, regime, summary: "", tightness: 0, riskAppetite: 0 };
        month += 1;
        return entry;
      }),
    );
  };

  it("counts finished stretches only", () => {
    const record = series([["SCARCITY", 4], ["EXPANSION", 3], ["SCARCITY", 10], ["EXPANSION", 2], ["SCARCITY", 30]]);
    assert.deepEqual(pastStretches(record, "SCARCITY"), { regimeLabel: "Freezing", medianMonths: 7, longestMonths: 10, count: 2 });
    assert.equal(pastStretches(series([["SCARCITY", 5]]), "SCARCITY"), null, "the one still running has no length yet");
  });

  it("states one stretch as one", () => {
    const one = pastStretches(series([["SCARCITY", 4], ["EXPANSION", 3]]), "SCARCITY");
    assert.ok(one);
    assert.equal(describePastStretches(one), "The one past Freezing stretch since 1990 lasted 4 months.");
  });
});
