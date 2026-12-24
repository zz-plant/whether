import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { DEFAULT_THRESHOLDS, evaluateRegime } from "../../../../lib/regimeEngine";
import { macroSeries as snapshotMacroSeries } from "../../../../lib/macroSnapshot";
import { buildWeekInputMoves, weekStartFor } from "../../../../lib/report/changes/weekInputMoves";
import type { MacroSeriesReading, TreasuryData } from "../../../../lib/types";

/*
 * The week's replay (`/trust/inputs`): each day's readings scored by the brief's engine,
 * and each move credited with what it did on its own.
 */

const businessDays = (from: string, to: string) => {
  const days: string[] = [];
  for (let at = Date.parse(`${from}T00:00:00Z`); at <= Date.parse(`${to}T00:00:00Z`); at += 86_400_000) {
    const day = new Date(at);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) days.push(day.toISOString().slice(0, 10));
  }
  return days;
};

const DAYS = businessDays("2026-09-10", "2026-12-15");
const series = (value: (date: string, index: number) => number) =>
  DAYS.map((date, index) => ({ date, value: Math.round(value(date, index) * 100) / 100 }));

const bill = series((date, index) => 3.9 - index * 0.004 + (date >= "2026-12-15" ? -0.05 : 0));
const twoYear = series((date) => 3.5 + (date >= "2026-12-14" ? 0.1 : 0));
const tenYear = series((date) => 4.1 + (date >= "2026-12-15" ? -0.05 : 0));
const vix = series((date) => 17 + (date === "2026-12-15" ? 6 : date === "2026-12-14" ? 2 : 0));
const last = (points: { value: number }[]) => {
  const point = points.at(-1);
  assert.ok(point, "the fixture has readings");
  return point.value;
};

const treasury: TreasuryData = {
  source: "FRED",
  record_date: "2026-12-15",
  fetched_at: "2026-12-16T02:00:00.000Z",
  isLive: true,
  yields: { oneMonth: last(bill), threeMonth: 3.7, twoYear: last(twoYear), tenYear: last(tenYear) },
  oneMonthHistory: bill,
};

const macroSeries: MacroSeriesReading[] = snapshotMacroSeries.map((reading) =>
  reading.id === "VIX_INDEX"
    ? { ...reading, value: last(vix), history: vix, record_date: "2026-12-15", isLive: true }
    : reading.id === "CHICAGO_FCI"
      ? {
          ...reading,
          value: -0.4,
          history: [
            { date: "2026-12-04", value: -0.45 },
            { date: "2026-12-11", value: -0.4 },
          ],
          record_date: "2026-12-11",
        }
      : reading,
);

const build = (now = new Date("2026-12-16T17:00:00Z")) =>
  buildWeekInputMoves({
    treasury,
    macroSeries,
    recentHistory: { TREASURY_2Y: twoYear, TREASURY_10Y: tenYear },
    thresholds: DEFAULT_THRESHOLDS,
    now,
    evaluate: evaluateRegime,
  });

const live = evaluateRegime(treasury, DEFAULT_THRESHOLDS, macroSeries, null, {
  baseRateHistory: treasury.oneMonthHistory,
}).scores;

describe("what moved this week", () => {
  it("opens the week on its Monday", () => {
    assert.equal(weekStartFor(new Date("2026-12-16T17:00:00Z")), "2026-12-14");
    assert.equal(weekStartFor(new Date("2026-12-14T00:30:00Z")), "2026-12-14");
    assert.equal(weekStartFor(new Date("2026-12-20T23:00:00Z")), "2026-12-14");
  });

  it("ends on the scores the live inputs give, so the replay is the brief's engine on the brief's numbers", () => {
    const model = build();
    assert.equal(model.verified, true);
    assert.equal(model.now?.fundingPressure, live.tightness);
    assert.equal(model.now?.riskAppetite, live.riskAppetite);
    assert.equal(model.baselineDate, "2026-12-11", "the week starts from the last reading before Monday");
    assert.equal(model.latestDate, "2026-12-15");
  });

  it("lists each day that had a new reading, newest first, with the inputs that moved that day", () => {
    const model = build();
    assert.deepEqual(
      model.days.map((day) => day.date),
      ["2026-12-15", "2026-12-14"],
    );
    const [tuesday, monday] = model.days;
    assert.ok(tuesday && monday, "two days moved");
    assert.deepEqual(
      tuesday.changes.map((move) => move.key).sort(),
      ["TREASURY_10Y", "TREASURY_1M", "VIX_INDEX"],
    );
    assert.ok(monday.changes.some((move) => move.key === "TREASURY_2Y" && move.changeLabel === "up 0.10"));
    assert.deepEqual(monday.after, tuesday.before, "each day starts where the day before ended");
  });

  it("credits each move with what it did on its own, and calls a still input unchanged", () => {
    const model = build();
    const byKey = new Map(model.inputs.map((move) => [move.key, move]));
    const twoYearMove = byKey.get("TREASURY_2Y");
    assert.ok(twoYearMove?.effect && twoYearMove.effect.riskAppetite < 0, "a higher two-year yield flattens the curve and lowers risk appetite");
    assert.equal(twoYearMove?.effect?.fundingPressure, 0);
    const fci = byKey.get("CHICAGO_FCI");
    assert.equal(fci?.moved, false);
    assert.equal(fci?.effectLabel, "No change to either score");
    const spread = byKey.get("HY_CREDIT_SPREAD");
    assert.equal(spread?.counts, false);
    assert.equal(spread?.effectLabel, "Not counted in the scores");
    assert.deepEqual(
      model.inputs.slice(0, 5).map((move) => move.counts),
      [true, true, true, true, true],
      "the inputs that count come first",
    );
  });

  it("falls back to last week when nothing has posted since Monday", () => {
    const model = build(new Date("2026-12-22T09:00:00Z"));
    assert.equal(model.windowName, "Last week");
    assert.equal(model.windowStart, "2026-12-14");
  });

  it("says plainly when nothing has posted this week or last", () => {
    const model = build(new Date("2027-01-06T17:00:00Z"));
    assert.equal(model.quiet, true);
    assert.equal(model.days.length, 0);
    assert.match(model.headline, /^There are no new figures since Tue, Dec 15\./);
  });

  it("shows the moves without score effects when the replay does not end on the live scores", () => {
    const model = buildWeekInputMoves({
      treasury: { ...treasury, yields: { ...treasury.yields, oneMonth: 5.5 } },
      macroSeries,
      recentHistory: { TREASURY_2Y: twoYear, TREASURY_10Y: tenYear },
      thresholds: DEFAULT_THRESHOLDS,
      now: new Date("2026-12-16T17:00:00Z"),
      evaluate: evaluateRegime,
    });
    assert.equal(model.verified, false);
    assert.equal(model.now, null);
    assert.ok(model.inputs.filter((move) => move.counts).every((move) => move.effect === null));
    assert.ok(model.days.every((day) => day.after === null));
  });
});
