import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { findFigures, resolveFigure, type FigureFacts, type FigurePlace } from "../../../../lib/report/home/figureSources";

const facts: FigureFacts = {
  asOf: "Dec 18, 2026",
  metrics: {
    tightness: { score: 90, basis: "the US 1-month rate", previous: { value: 90, when: "Nov 30" }, published: null, counted: null, lines: [{ value: 76, name: "pause line" }, { value: 66, name: "restart line" }, { value: 70, name: "change line" }], steps: ["4.31%", "0.81", "146", "90"] },
    riskAppetite: { score: 47, basis: "the US 10-year and 2-year rates", previous: { value: 48, when: "Nov 30" }, published: { value: 46, when: "Dec 21, 2026" }, counted: 36, lines: [{ value: 44, name: "pause line" }, { value: 54, name: "restart line" }, { value: 50, name: "change line" }], steps: [] },
  },
  inputs: [
    { key: "baseRate", name: "1-month rate", value: "4.31%", source: "FRED", href: "https://fred.stlouisfed.org/series/DGS1MO", when: "Dec 18, 2026" },
    { key: "layoffs", name: "Tech layoff trend", value: "66", source: "Labor snapshot", href: null, when: "Sep 1, 2026" },
  ],
};

/** What the page says about each figure in a sentence, in order. */
const read = (text: string, place: Partial<FigurePlace> = {}, given = facts) =>
  findFigures(text).map(({ start, end }) => `${text.slice(start, end)}: ${resolveFigure({ text, start, end, ...place }, given)?.what ?? "none"}`);

describe("the source of a figure on the brief", () => {
  it("reads each figure in a rule against the score its own words name", () => {
    assert.deepEqual(read("Funding pressure below 66 (now 90) and risk appetite above 54 (now 47)"), [
      "66: Funding pressure's restart line", "90: Funding pressure this week", "54: Risk appetite's restart line", "47: Risk appetite this week",
    ]);
    assert.deepEqual(read("Funding pressure falls 20 pts from 90 to 70 or below, or risk appetite rises 3 pts from 47 to clear 50."), [
      "20: Points between funding pressure and a line", "90: Funding pressure this week", "70: Funding pressure's change line",
      "3: Points between risk appetite and a line", "47: Risk appetite this week", "50: Risk appetite's change line",
    ]);
  });

  it("takes no date, choice or week number for a figure", () => {
    assert.deepEqual(findFigures("No. 2026-W51, Dec 31, 2025, 12–24 mo, <6 mo, since 1990, $180k each, 0–100"), []);
  });

  it("names a label's line where one score alone has it, and never an input that happens to match", () => {
    assert.deepEqual(read("restarts at 66 (3.87%)", { around: "Risk appetite" }), ["66: Funding pressure's restart line", "3.87%: The rate that meets a line"]);
    assert.deepEqual(read("pause 66"), ["66: Funding pressure's restart line"]);
    assert.deepEqual(read("12 seats"), ["12: none"]);
  });

  it("says nothing where a score sits on its own line and the words do not settle it", () => {
    const onLine: FigureFacts = { ...facts, metrics: { ...facts.metrics, riskAppetite: { ...facts.metrics.riskAppetite, score: 44 } } };
    assert.deepEqual(read("Risk appetite below 44 (now 44)", {}, onLine), ["44: Risk appetite's pause line", "44: Risk appetite this week"]);
    assert.deepEqual(read("Risk appetite, 44", {}, onLine), ["44: none"]);
  });

  it("counts months as counts, even where the count equals a score", () => {
    assert.deepEqual(read("46 of 379 months"), ["46: A count of past months", "379: A count of past months"]);
    assert.deepEqual(read("Earlier Freezing stretches lasted 10, 47, 22 and 33 months.", { record: true }), ["10", "47", "22", "33"].map((n) => `${n}: A count of past months`));
    assert.deepEqual(read("4 of 5 areas are on hold"), ["4: Areas this week's scores put on hold", "5: Areas this week's scores put on hold"]);
  });

  it("gives a rate its series and day, and a sum its own steps", () => {
    const text = "US 1-month rate 4.31% on Dec 18.";
    const [figure] = findFigures(text);
    assert.ok(figure);
    assert.deepEqual(resolveFigure({ text, ...figure }, facts), { what: "1-month rate", source: "FRED", href: "https://fred.stlouisfed.org/series/DGS1MO", when: "Dec 18, 2026" });
    assert.deepEqual(read("(4.31 − 3.5) × 180 = 146, capped at 90."), [
      "4.31: 1-month rate", "3.5: A step in funding pressure's sum", "180: A step in funding pressure's sum", "146: A step in funding pressure's sum", "90: Funding pressure this week",
    ]);
  });
});
