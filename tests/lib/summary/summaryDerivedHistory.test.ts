import assert from "node:assert/strict";
import { describe, it } from "bun:test";

import rawArchive from "../../../data/summary_archive.json";
import { getMonthlyRegimeHistory } from "../../../lib/summary/monthlyRegimeHistory";
import { monthEndsMissing } from "../../../lib/summary/monthEndLag";
import { getWeeklyPostureHistory } from "../../../lib/summary/weeklyPostureHistory";
import { getTimeMachineSnapshots } from "../../../lib/timeMachine/timeMachineCache";
import { isDeployGate } from "../../../scripts/deploy-gate";
import { isClockMoved } from "../../../scripts/test-clock";

const byAsOfAscending = (left: { asOf: string }, right: { asOf: string }) =>
  new Date(left.asOf).getTime() - new Date(right.asOf).getTime();

const byRecordDateAscending = (left: { record_date: string }, right: { record_date: string }) =>
  new Date(left.record_date).getTime() - new Date(right.record_date).getTime();

describe("derived summary history artifacts", () => {
  it("keeps the homepage weekly posture history artifact aligned to the latest four weekly archive records", () => {
    const expected = rawArchive
      .filter((entry) => entry.cadence === "weekly")
      .sort(byAsOfAscending)
      .slice(-4)
      .map((entry) => ({
        record_date: entry.record_date,
        regime: entry.regime,
      }))
      .sort(byRecordDateAscending);

    assert.deepEqual(getWeeklyPostureHistory(), expected);
  });

  it("keeps monthly forecast history aligned to the canonical summary archive regimes", () => {
    const expected = rawArchive
      .filter((entry) => entry.cadence === "monthly")
      .sort(byAsOfAscending)
      .map((entry) => ({
        record_date: entry.record_date,
        regime: entry.regime,
        tightness: entry.tightness,
        ...(entry.tightnessPressure !== undefined ? { tightnessPressure: entry.tightnessPressure } : {}),
        riskAppetite: entry.riskAppetite,
      }))
      .sort(byRecordDateAscending);

    assert.deepEqual(getMonthlyRegimeHistory(), expected);
  });

  it("keeps the time machine cache aligned to the latest monthly archive month", () => {
    const latestMonthly = rawArchive
      .filter((entry) => entry.cadence === "monthly")
      .sort(byAsOfAscending)
      .at(-1);
    const latestSnapshot = getTimeMachineSnapshots().at(-1);

    assert.ok(latestMonthly);
    assert.ok(latestSnapshot);
    assert.equal(latestSnapshot?.year, latestMonthly?.year);
    assert.equal(latestSnapshot?.month, latestMonthly?.month);
    assert.equal(latestSnapshot?.record_date, latestMonthly?.record_date);
  });

  /*
   * Every other assertion in this file checks these artifacts against each other, which
   * is why the month rail froze for a month without one of them going red: the four data
   * files were uniformly stale, so they still agreed. `data/time_machine_cache.json` held
   * nothing past 2026-07-31 from 2026-08-10 to 2026-09-09, and the only symptom was an
   * August that never appeared in the picker.
   *
   * The bundled series is the floor for the month rail (the KV copy the cron writes only
   * ever records the month *in progress*, and skips a degraded read entirely, so it cannot
   * backfill a completed month). That makes wall-clock staleness a data defect this suite
   * has to be able to see.
   *
   * The day it is due from is `monthEndsMissing`'s. The deploy gate leaves this out
   * (2026-12-22): it is the one test whose answer changes with the date alone, and there a
   * late month-end stopped every deploy, Monday's brief included, and a week not published
   * is never filled in. In production the site asks the same question each Tuesday and
   * emails its owner (`lib/delivery/upkeepChecks.ts`).
   */
  if (!isDeployGate() && !isClockMoved()) {
    it("does not let the monthly archive fall behind the last completed month", () => {
      const latestMonthly = rawArchive
        .filter((entry) => entry.cadence === "monthly")
        .sort(byAsOfAscending)
        .at(-1);
      assert.ok(latestMonthly, "expected at least one monthly archive record");
      assert.equal(
        monthEndsMissing(latestMonthly.record_date, new Date()),
        0,
        `The monthly archive stops at ${latestMonthly.record_date}. The site's daily rebuild has not delivered: ` +
          "check the whether-regime-history-refresh Workflow in Cloudflare, or run " +
          "`bun scripts/generateMonthlySummaries.ts && bun scripts/generateQuarterlyYearlySummaries.ts`.",
      );
    });
  }

  it("keeps quarterly and yearly archive coverage aligned to the latest completed periods", () => {
    const latestMonthly = rawArchive
      .filter((entry) => entry.cadence === "monthly")
      .sort(byAsOfAscending)
      .at(-1);
    const latestQuarterly = rawArchive
      .filter((entry) => entry.cadence === "quarterly")
      .sort(byAsOfAscending)
      .at(-1);
    const latestYearly = rawArchive
      .filter((entry) => entry.cadence === "yearly")
      .sort(byAsOfAscending)
      .at(-1);

    assert.ok(latestMonthly);
    assert.ok(latestQuarterly);
    assert.ok(latestYearly);

    const completedQuarter = Math.floor((latestMonthly?.month ?? 0) / 3);
    const expectedQuarterYear = completedQuarter === 0
      ? (latestMonthly?.year ?? 0) - 1
      : (latestMonthly?.year ?? 0);
    const expectedQuarter = completedQuarter === 0 ? 4 : completedQuarter;
    const expectedYear = (latestMonthly?.month ?? 0) === 12
      ? (latestMonthly?.year ?? 0)
      : (latestMonthly?.year ?? 0) - 1;

    assert.equal(latestQuarterly?.year, expectedQuarterYear);
    assert.equal(latestQuarterly?.quarter, expectedQuarter);
    assert.equal(latestYearly?.year, expectedYear);
  });
});
