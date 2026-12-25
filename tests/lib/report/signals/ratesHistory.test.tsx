import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RatesHistoryChart } from "../../../../app/signals/components/ratesHistoryChart";
import { buildRatesHistory } from "../../../../lib/report/signals/ratesHistory";
import { getTimeMachineYieldCurveSeries } from "../../../../lib/timeMachine/timeMachineCache";

const reading = (tenYear: number | null, twoYear: number | null, record_date = "2002-02-15") => ({
  record_date,
  yields: { oneMonth: 1, threeMonth: 1, tenYear, twoYear },
});
/** Month-ends from January 2000 with these gaps over a 4% two-year rate. */
const monthEnds = (gaps: number[]) =>
  gaps.map((gap, index) => {
    const year = 2000 + Math.floor(index / 12);
    const month = (index % 12) + 1;
    return { year, month, recordDate: `${year}-${String(month).padStart(2, "0")}-28`, oneMonth: null, threeMonth: null, twoYear: 4, tenYear: 4 + gap, spread10Y2Y: gap, spread2Y3M: null };
  });
const flat = (gap: number) => Array.from({ length: 25 }, () => gap);
const summaryOf = (gaps: number[], tenYear = 4.5) => buildRatesHistory(monthEnds(gaps), reading(tenYear, 4))?.summary;

describe("the rates since 1990", () => {
  it("ends at the page's own reading and leaves out any month-end on or after it", () => {
    const history = buildRatesHistory(monthEnds(flat(1)), reading(4.49, 4.2, "2001-12-10"));
    assert.ok(history);
    assert.deepEqual(history.points.at(-1), { date: "2001-12-10", tenYear: 4.49, twoYear: 4.2, gap: 0.29 });
    assert.equal(history.points.at(-2)?.date, "2001-11-28");
    assert.equal(history.rangeLabel, "Jan 2000 – Nov 2001");
  });

  it("draws nothing for a week whose rates did not come through", () => {
    assert.equal(buildRatesHistory(monthEnds(flat(1)), reading(null, 4)), null);
    assert.equal(buildRatesHistory(monthEnds(flat(1)), reading(4, null)), null);
  });

  it("says when the gap was last below zero", () => {
    assert.equal(summaryOf(flat(1)), "The gap hasn't been below zero at the end of a month since 2000.");
    const past = flat(1);
    past.splice(3, 2, -0.2, -0.1);
    past.splice(10, 3, -0.2, -0.3, -0.1);
    assert.equal(summaryOf(past), "The gap was last below zero from Nov 2000 to Jan 2001, 3 months in a row.");
    const single = flat(1);
    single[5] = -0.1;
    assert.equal(summaryOf(single), "The gap was last below zero at the end of Jun 2000, for one month.");
    const now = flat(1);
    now[24] = -0.1;
    assert.equal(summaryOf(now, 3.9), "The gap has been below zero since Jan 2002.");
  });

  it("fits every month of the real record inside its scales, with zero drawn", () => {
    const series = getTimeMachineYieldCurveSeries(Number.MAX_SAFE_INTEGER);
    const history = buildRatesHistory(series, reading(4.4, 4.1, "2099-01-01"));
    assert.ok(history);
    assert.equal(history.points.length, series.length + 1);
    assert.equal(history.points[0]?.date.slice(0, 4), "1990");
    for (const point of history.points) {
      assert.ok(point.gap >= history.gap.low && point.gap <= history.gap.high, point.date);
      for (const rate of [point.tenYear, point.twoYear]) assert.ok(rate >= history.rates.low && rate <= history.rates.high, point.date);
    }
    assert.ok(history.gap.ticks.includes(0));
    /* A year's label is 29px wide on the 256px plot of a 320px phone. */
    const onPhone = history.years.filter((entry) => !entry.wideOnly);
    const starts = onPhone.map(({ index }, position) => (position === onPhone.length - 1 ? 256 - 29 : (index / history.points.length) * 256));
    for (const [position, start] of starts.entries()) if (position > 0) assert.ok(start - (starts[position - 1] ?? 0) >= 29);
  });

  it("reads one month out in words for a keyboard or a screen reader", () => {
    const history = buildRatesHistory(monthEnds(flat(1)), reading(4.49, 4.2));
    assert.ok(history);
    const html = renderToStaticMarkup(<RatesHistoryChart history={history} />);
    assert.match(html, /type="range"[^>]*aria-label="Month"[^>]*aria-valuetext="Feb 15, 2002: 10-year rate 4\.49%, 2-year rate 4\.20%, gap 0\.29"/);
    assert.match(html, /Gap (<!-- -->)?0\.29/);
  });
});
