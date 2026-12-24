import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MonthAxis } from "../../../../app/components/history/monthAxis";
import { buildMonthAxis, yearLabels } from "../../../../lib/report/history/latitudeChart";

/* Every year printed from 40rem until 2026-12-23, so once the record reached back to 1990 the labels ran together. */
const recordFrom = (first: number, last: number, lastMonth = 12) =>
  Array.from({ length: (last - first) * 12 + lastMonth }, (_, index) => ({
    recordDate: `${first + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-28`,
    regime: "EXPANSION" as const,
  }));

/** A year in the 12px label face, its rule and its inset. */
const LABEL = 29;
const WIDTHS = [["a 320px phone", 256], ["40rem", 608], ["64rem", 992]] as const;

describe("the years under a plot of the month-end record", () => {
  for (const [first, last, lastMonth] of [[1990, 2026, 11], [1990, 2027, 1], [2012, 2026, 10], [2024, 2026, 3], [1990, 2045, 6]] as const) {
    const months = recordFrom(first, last, lastMonth);
    const labels = yearLabels(buildMonthAxis(months).years, months.length);
    for (const [tier, [name, width]] of WIDTHS.entries()) {
      it(`never overlap at ${name}, ${first} to ${last}`, () => {
        const shown = labels.filter((label) => label.shownAt[tier]);
        assert.equal(shown.at(-1)?.year, last, "the newest year is always named");
        const starts = shown.map((label) => (label.year === last ? width - LABEL : (label.index / months.length) * width));
        for (const [index, start] of starts.entries()) {
          if (index > 0) assert.ok(start - (starts[index - 1] ?? 0) >= LABEL, `${shown[index - 1]?.year} and ${shown[index]?.year}`);
        }
      });
    }
  }

  it("prints round years, more of them where there is room", () => {
    const months = recordFrom(1990, 2026, 11);
    const labels = yearLabels(buildMonthAxis(months).years, months.length);
    const at = (tier: number) => labels.filter((label) => label.shownAt[tier]).map((label) => label.year);
    assert.deepEqual(at(0), [1990, 1995, 2000, 2005, 2010, 2015, 2026]);
    assert.deepEqual(at(1), [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2026]);
    assert.deepEqual(at(2).slice(0, 3), [1990, 1992, 1994]);
  });

  it("prints no year that shows at no width", () => {
    const months = recordFrom(1990, 2026, 11);
    const html = renderToStaticMarkup(<MonthAxis axis={buildMonthAxis(months)} months={months.length} />);
    assert.doesNotMatch(html, />1991</);
    assert.match(html, />2026</);
  });
});
