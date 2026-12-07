import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { COMPOSITION_HISTORY_QUERY_KEY, FormulaReference } from "../app/trust/formulaReference";
import { ScoreCompositionHistoryFigure } from "../app/trust/scoreCompositionHistoryFigure";
import {
  buildScoreCompositionHistory,
  placeCompositionMonth,
  type CompositionHistoryMonth,
} from "../lib/report/scoreCompositionHistory";
import { getTimeMachineRegimeSeries } from "../lib/timeMachine/timeMachineCache";

/*
 * /trust's month-by-month split (2026-12-01): every month-end's two scores as the
 * points each counted input gave them. Held to three things: each month is the reading
 * /history prints and its parts add up to it, the sentences count what the columns
 * draw, and the drawing carries a column for every part of every month.
 */
const history = buildScoreCompositionHistory();
const record = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
const textOf = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "’").replace(/\s+/g, " ");

describe("the record's scores split by input", () => {
  it("splits every month-end /history prints, and each month's parts add up to its published scores", () => {
    assert.ok(history);
    assert.deepEqual(
      history.months.map((month) => [month.recordDate, month.regime, month.published.tightness, month.published.riskAppetite]),
      record.map((entry) => [entry.recordDate, entry.regime, entry.tightness, entry.riskAppetite]),
    );
    for (const month of history.months) {
      assert.ok(month.points, `${month.recordDate} rebuilds from its inputs`);
      const { rateLevel, inversion, rateSpeed, financialConditions, curve, marketStress } = month.points;
      assert.equal(rateLevel + inversion + rateSpeed + financialConditions, month.published.tightness, month.recordDate);
      assert.equal(curve + marketStress, month.published.riskAppetite, month.recordDate);
    }
  });

  it("says of funding pressure what its columns show: how often each input was the biggest", () => {
    assert.ok(history);
    const scored = history.months.filter((month) => month.published.tightness > 0);
    const byRate = scored.filter((month) => {
      const points = month.points;
      return points !== null && points.rateLevel >= Math.max(points.inversion, points.rateSpeed, points.financialConditions);
    });
    const [pressure] = history.scores;
    assert.equal(pressure?.metric, "tightness");
    assert.ok(
      pressure?.sentence.startsWith(
        `Funding pressure was above 0 at ${scored.length} of ${history.months.length} month-ends. The short-term borrowing rate was its biggest input at ${byRate.length} of them`,
      ),
      pressure?.sentence,
    );
    /* The counts in the sentence account for every scored month once. */
    const counts = [...(pressure?.sentence.matchAll(/ at (?:all )?(\d+)(?= of them|,| and|\.)/g) ?? [])].map((match) => Number(match[1]));
    assert.equal(counts.reduce((sum, count) => sum + count, 0), scored.length);
  });

  it("says of risk appetite how often volatility took points, and how often that decided the side of the line", () => {
    assert.ok(history);
    const [, appetite] = history.scores;
    assert.equal(appetite?.metric, "riskAppetite");
    const took = history.months.filter((month) => (month.points?.marketStress ?? 0) < 0);
    const most = Math.max(...took.map((month) => -(month.points?.marketStress ?? 0)));
    const decided = took.filter((month) => (month.points?.curve ?? 0) > 50 && month.published.riskAppetite <= 50);
    assert.equal(appetite?.line, 50);
    assert.ok(appetite?.sentence.startsWith(`Stock-market volatility took points off risk appetite at ${took.length} of ${history.months.length} month-ends, at most ${most} (`), appetite?.sentence);
    assert.ok(appetite?.sentence.endsWith(`At ${decided.length} of them it held risk appetite at or below 50 where the recession warning gauge alone read above it.`), appetite?.sentence);
  });

  it("keys each input with the months it counted and the most it gave, in the engine's order", () => {
    assert.ok(history);
    const [pressure, appetite] = history.scores;
    assert.deepEqual(pressure?.sources.map((entry) => entry.source), ["rateLevel", "inversion", "rateSpeed", "financialConditions"]);
    assert.deepEqual(appetite?.sources.map((entry) => [entry.source, entry.subtracts]), [["curve", false], ["marketStress", true]]);
    for (const entry of [...(pressure?.sources ?? []), ...(appetite?.sources ?? [])]) {
      const values: number[] = history.months.map((month) => Math.abs(month.points?.[entry.source] ?? 0));
      assert.equal(entry.months, values.filter((value) => value !== 0).length, entry.source);
      assert.equal(entry.most, Math.max(...values), entry.source);
      assert.match(entry.mostMonth, /^\w{3} \d{4}$/);
    }
  });

  it("lays a month's parts end to end, a subtraction back over the run it removed", () => {
    const month: CompositionHistoryMonth = {
      recordDate: "2022-10-31",
      regime: "SCARCITY",
      published: { tightness: 100, riskAppetite: 15 },
      tightnessPressure: 100,
      points: { rateLevel: 41, inversion: 21, rateSpeed: 38, financialConditions: 0, curve: 24, marketStress: -9 },
    };
    assert.deepEqual(placeCompositionMonth(month, "tightness"), [
      { source: "rateLevel", from: 0, to: 41 },
      { source: "inversion", from: 41, to: 62 },
      { source: "rateSpeed", from: 62, to: 100 },
    ]);
    assert.deepEqual(placeCompositionMonth(month, "riskAppetite"), [
      { source: "curve", from: 0, to: 24 },
      { source: "marketStress", from: 15, to: 24 },
    ]);
    assert.deepEqual(placeCompositionMonth({ ...month, points: null }, "tightness"), [], "a month with no split draws nothing");
  });
});

describe("the split is drawn under this week's, behind a fold the URL opens", () => {
  it("draws a path per counted input, a hatched column per month volatility took points, and both change lines", () => {
    assert.ok(history);
    const html = renderToStaticMarkup(<ScoreCompositionHistoryFigure history={history} />);
    for (const source of ["rateLevel", "inversion", "rateSpeed", "financialConditions", "curve"]) {
      assert.equal((html.match(new RegExp(`<path[^>]*data-composition-history-part="${source}"`, "g")) ?? []).length, 1, source);
    }
    const took = history.months.filter((month) => (month.points?.marketStress ?? 0) < 0).length;
    assert.equal((html.match(/<span[^>]*data-composition-history-part="marketStress"/g) ?? []).length, took);
    assert.match(html, /data-composition-history-line="70"/);
    assert.match(html, /data-composition-history-line="50"/);
    assert.equal((html.match(/data-composition-history-unsplit/g) ?? []).length, 0, "no month on the bundled record is left unsplit");
    const text = textOf(html);
    for (const score of history.scores) assert.ok(text.includes(score.sentence), score.label);
    assert.ok(text.includes(`Each column is a month-end, ${history.rangeLabel}, on the score’s 0 to 100 scale.`), "the domain is stated");
    assert.match(text, /Recent pace of rate rises \d+ month-ends, gave at most \d+ \(\w{3} \d{4}\)/);
    assert.match(text, /Stock-market volatility \d+ month-ends, took at most \d+ \(\w{3} \d{4}\)/);
  });

  it("marks a month it cannot split and leaves its column empty", () => {
    assert.ok(history);
    const months = history.months.map((month, index) => (index === 3 ? { ...month, points: null } : month));
    const html = renderToStaticMarkup(<ScoreCompositionHistoryFigure history={{ ...history, months }} />);
    assert.equal((html.match(/data-composition-history-unsplit/g) ?? []).length, 2, "once on each score's chart");
  });

  it("folds on /trust under a summary that names the record, and opens from the URL's key", () => {
    assert.ok(history);
    assert.equal(COMPOSITION_HISTORY_QUERY_KEY, "split-record");
    const closed = renderToStaticMarkup(<FormulaReference compositionHistory={history} />);
    assert.ok(textOf(closed).includes(`The same split at every month-end, ${history.rangeLabel}`));
    assert.match(closed, /data-score-composition-history/, "server-rendered inside the fold, so find-in-page reaches it");
    const fold = (html: string) => html.slice(html.lastIndexOf("<details", html.indexOf("The same split at every month-end")), html.indexOf("The same split at every month-end"));
    assert.doesNotMatch(fold(closed), /<details[^>]* open/);
    assert.match(fold(renderToStaticMarkup(<FormulaReference compositionHistory={history} compositionHistoryOpen />)), /<details[^>]* open/);
    assert.doesNotMatch(renderToStaticMarkup(<FormulaReference />), /data-score-composition-history/, "nothing without a record");
  });
});
