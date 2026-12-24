import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RunwayCashChart } from "../../../app/operate/components/runwayCashChart";
import { buildRunwayCashChart, describePastStretches, pastStretches } from "../../../lib/report/company/runwayCashChart";

const asOf = new Date("2026-12-23T12:00:00Z");
const hold = { minMonths: 12, maxMonths: 21 };
const plan = { cashUsd: 2_100_000, runwayMonths: 15, raise: { month: 3, headline: "Start raising by March 2027." }, hold, asOf };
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

  it("marks the raise date in the words under it, on the falling cash", () => {
    assert.deepEqual(built().raise, { month: 3, label: "Start raising by March 2027" });
    assert.equal(built({ raise: null }).raise, null);
    const html = renderToStaticMarkup(<RunwayCashChart chart={built()} />);
    assert.match(html, /data-raise-date="3"/);
    assert.match(html, /top:20%/, "3 of 15 months spent leaves the mark a fifth of the way down");
  });

  it("names the day at the start when the cash figure is an old one", () => {
    assert.match(words(renderToStaticMarkup(<RunwayCashChart chart={built({ start: "Oct 3" })} />)), / Oct 3 6 /);
    assert.match(words(renderToStaticMarkup(<RunwayCashChart chart={built()} />)), / now 6 /);
  });

  it("names no month before the reader's own date is known", () => {
    const chart = built({ asOf: null });
    assert.equal(chart.raise?.label, null);
    assert.doesNotMatch(words(renderToStaticMarkup(<RunwayCashChart chart={chart} />)), /\b20\d\d\b/);
  });

  it("lets a very long runway leave the plot with cash in the bank", () => {
    const chart = built({ runwayMonths: 150, raise: { month: 138, headline: "Start raising by June 2038." } });
    assert.equal(chart.domain, 42);
    assert.equal(chart.runsOut.onPlot, false);
    assert.equal(chart.raise, null, "a date past the plot isn't marked on it");
    assert.equal(Math.round(chart.end.cashUsd), Math.round(2_100_000 * (1 - 42 / 150)));
    assert.doesNotMatch(renderToStaticMarkup(<RunwayCashChart chart={chart} />), /data-cash-out-label/);
  });

  it("draws nothing without cash or a runway", () => {
    assert.equal(buildRunwayCashChart({ ...plan, cashUsd: 0 }), null);
    assert.equal(buildRunwayCashChart({ ...plan, runwayMonths: 0 }), null);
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
