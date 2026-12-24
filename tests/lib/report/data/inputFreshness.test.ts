import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { SIGNAL_CADENCE } from "../../../../lib/ingestion/cadence";
import type { SignalKey } from "../../../../lib/ingestion/types";
import { macroSeries as snapshotMacroSeries } from "../../../../lib/macroSnapshot";
import { CURATED_STALE_AFTER_DAYS, SIGNAL_ROW_ORDER, buildInputFreshness } from "../../../../lib/report/data/inputFreshness";
import type { TreasuryData } from "../../../../lib/types";

/*
 * One row per input on /trust/inputs, each with its newest figure's date, where it came
 * from and a stale flag that says which of the two ways it is stale.
 */

const NOW = new Date("2026-12-16T17:00:00.000Z");
const HOUR = 60 * 60 * 1000;

const treasury: TreasuryData = {
  source: "FRED",
  record_date: "2026-12-15",
  fetched_at: "2026-12-16T16:00:00.000Z",
  isLive: true,
  yields: { oneMonth: 3.58, threeMonth: 3.7, twoYear: 3.6, tenYear: 4.05 },
};

const snapshot = (key: SignalKey, observedAt: string, ingestedAt: string, value = 1) => ({
  snapshot: {
    signalKey: key,
    value,
    source: { label: "FRED", url: `https://fred.stlouisfed.org/series/${key}`, seriesId: key },
    observedAt,
    ingestedAt,
    quality: "observed",
  },
  staleness: {
    status: NOW.getTime() - Date.parse(ingestedAt) > SIGNAL_CADENCE[key].staleAfterMs ? "stale" : "fresh",
    ageMs: NOW.getTime() - Date.parse(ingestedAt),
    staleAfterMs: SIGNAL_CADENCE[key].staleAfterMs,
  },
});

const freshRead = new Date(NOW.getTime() - HOUR).toISOString();

const model = {
  asOf: freshRead,
  signals: {
    TREASURY_1M: snapshot("TREASURY_1M", "2026-12-15T00:00:00.000Z", freshRead, 3.58),
    TREASURY_3M: snapshot("TREASURY_3M", "2026-12-15T00:00:00.000Z", freshRead, 3.7),
    TREASURY_2Y: snapshot("TREASURY_2Y", "2026-12-15T00:00:00.000Z", freshRead, 3.6),
    TREASURY_10Y: snapshot("TREASURY_10Y", "2026-12-15T00:00:00.000Z", freshRead, 4.05),
    /* Read an hour ago, but the index's newest week is a month back: the source is behind. */
    CHICAGO_FCI: snapshot("CHICAGO_FCI", "2026-11-13T00:00:00.000Z", freshRead, -0.4),
    /* Last read three days ago: the site stopped reading it. */
    VIX_INDEX: snapshot("VIX_INDEX", "2026-12-12T00:00:00.000Z", "2026-12-13T17:00:00.000Z", 18),
    HY_CREDIT_SPREAD: snapshot("HY_CREDIT_SPREAD", "2026-12-15T00:00:00.000Z", freshRead, 2.9),
    BBB_CREDIT_SPREAD: snapshot("BBB_CREDIT_SPREAD", "2026-12-15T00:00:00.000Z", freshRead, 1.1),
    CPI_YOY: snapshot("CPI_YOY", "2026-11-01T00:00:00.000Z", freshRead, 2.9),
    UNEMPLOYMENT_RATE: snapshot("UNEMPLOYMENT_RATE", "2026-11-01T00:00:00.000Z", freshRead, 4.3),
  },
};

const rowFor = (rows: ReturnType<typeof buildInputFreshness>["rows"], key: string) => {
  const row = rows.find((entry) => entry.key === key);
  assert.ok(row, `${key} has a row`);
  return row;
};

describe("input freshness", () => {
  it("lists every materialized series and every curated series, one row each", () => {
    const { rows } = buildInputFreshness({ treasury, macroSeries: snapshotMacroSeries, materializedSignals: model, now: NOW });
    assert.deepEqual(rows.slice(0, SIGNAL_ROW_ORDER.length).map((row) => row.key), [...SIGNAL_ROW_ORDER]);
    const curated = rows.filter((row) => row.origin === "curated");
    assert.equal(curated.length, 6, "the six startup-market series each get a row");
  });

  it("names the source and series id of each live reading", () => {
    const { rows } = buildInputFreshness({ treasury, macroSeries: snapshotMacroSeries, materializedSignals: model, now: NOW });
    const bill = rowFor(rows, "TREASURY_1M");
    assert.equal(bill.status, "current");
    assert.equal(bill.origin, "live");
    assert.equal(bill.originLabel, "Live from FRED");
    assert.equal(bill.seriesId, "TREASURY_1M");
    assert.equal(bill.observedDate, "2026-12-15");
    assert.equal(bill.role, "fundingPressure");
  });

  it("tells a stopped read apart from a source that has not published", () => {
    const { rows, flagged } = buildInputFreshness({ treasury, macroSeries: snapshotMacroSeries, materializedSignals: model, now: NOW });
    const vix = rowFor(rows, "VIX_INDEX");
    assert.equal(vix.status, "stale");
    assert.match(vix.statusDetail, /last checked this on Dec 13, 2026/);
    const fci = rowFor(rows, "CHICAGO_FCI");
    assert.equal(fci.status, "behind");
    assert.match(fci.statusDetail, /newest figure is from Nov 13, 2026/);
    const cpi = rowFor(rows, "CPI_YOY");
    assert.equal(cpi.status, "current", "a monthly figure six weeks old is on time");
    assert.ok(flagged.some((row) => row.key === "VIX_INDEX") && flagged.some((row) => row.key === "CHICAGO_FCI"));
  });

  it("flags the curated snapshot once it is older than its window", () => {
    const { rows, summary } = buildInputFreshness({ treasury, macroSeries: snapshotMacroSeries, materializedSignals: model, now: NOW });
    for (const row of rows.filter((entry) => entry.origin === "curated")) {
      assert.equal(row.status, "stale", `${row.name} was last updated more than ${CURATED_STALE_AFTER_DAYS} days ago`);
      assert.equal(row.publishesLabel, "Updated by hand");
    }
    assert.match(summary, /^8 of 16 inputs are current\. The rest: 7 inputs stale, 1 input with the source behind/);
    assert.match(summary, /2 of them count in the scores/, "the stale VIX and the behind index both count; the curated six do not");
  });

  it("marks every row as the bundled copy when there is no live reading", () => {
    const { rows } = buildInputFreshness({
      treasury: { ...treasury, isLive: false, fetched_at: "2026-06-22T17:05:22.289Z" },
      macroSeries: snapshotMacroSeries,
      materializedSignals: null,
      now: NOW,
    });
    for (const key of SIGNAL_ROW_ORDER) assert.equal(rowFor(rows, key).origin, "bundled", `${key} is the shipped copy`);
    assert.equal(rowFor(rows, "TREASURY_1M").statusLabel, "Saved copy");
  });
});
