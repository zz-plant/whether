import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildHistoryStructuredData } from "../../../../lib/seo/pageStructuredData";
import {
  buildMonthEndRecordCsv,
  buildMonthEndRecordJson,
  buildMonthEndRecordRows,
} from "../../../../lib/report/history/monthEndRecordDownload";
import { MONTH_END_RECORD_CSV_PATH, MONTH_END_RECORD_JSON_PATH } from "../../../../lib/report/history/monthEndRecordPaths";
import { buildTrackRecord } from "../../../../lib/report/history/trackRecord";
import { getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";

/*
 * /history's Dataset described every month-end since January 2012 and named a 52-week API as
 * its download. The files are the record the page draws, so they are checked against it.
 */
describe("month-end record download", () => {
  const series = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const rows = buildMonthEndRecordRows(series);

  it("holds every month-end on the record, oldest first, from January 1990", () => {
    assert.equal(rows.length, series.length);
    assert.ok(rows[0]?.recordDate.startsWith("1990-01"), rows[0]?.recordDate);
    const dates = rows.map((row) => row.recordDate);
    assert.deepEqual(dates, dates.slice().sort());
  });

  it("agrees with the track record /history prints, row for row", () => {
    const record = buildTrackRecord(series);
    assert.ok(record);
    const byDate = new Map(record.allRows.map((row) => [row.recordDate, row]));
    for (const row of rows) {
      const printed = byDate.get(row.recordDate);
      assert.ok(printed, row.recordDate);
      assert.equal(row.roomToMove, printed.boldness, row.recordDate);
      assert.equal(row.conditions, printed.regimeLabel, row.recordDate);
      assert.equal(row.changed, printed.changed, row.recordDate);
    }
    assert.equal(rows.filter((row) => row.changed).length, record.regimeChanges);
  });

  it("writes one CSV line per month-end under a header", () => {
    const lines = buildMonthEndRecordCsv(rows).trimEnd().split("\n");
    assert.equal(lines[0], "record_date,conditions,regime,funding_pressure,funding_pressure_uncapped,risk_appetite,room_to_move,conditions_changed");
    assert.equal(lines.length, rows.length + 1);
    assert.ok(lines.slice(1).every((line) => line.split(",").length === 8));
  });

  it("names its license, range and count in the JSON", () => {
    const json = buildMonthEndRecordJson(rows, "https://whether.work");
    assert.equal(json.license, "https://creativecommons.org/licenses/by/4.0/");
    assert.equal(json.count, rows.length);
    assert.equal(json.from, rows[0]?.recordDate);
    assert.equal(json.to, rows.at(-1)?.recordDate);
    assert.equal(json.csv, `https://whether.work${MONTH_END_RECORD_CSV_PATH}`);
  });

  it("is the download /history's Dataset declares", () => {
    const data = JSON.stringify(
      buildHistoryStructuredData({ periods: [], publishedBriefs: [], coverage: { from: "2012-01-31", to: "2026-11-28" }, questions: [] }),
    );
    assert.match(data, new RegExp(`${MONTH_END_RECORD_CSV_PATH.replace(/\./g, "\\.")}`));
    assert.match(data, new RegExp(`${MONTH_END_RECORD_JSON_PATH.replace(/\./g, "\\.")}`));
    assert.match(data, /"encodingFormat":"text\/csv"/);
    assert.doesNotMatch(data, /\/api\/cli\/history/);
  });
});
