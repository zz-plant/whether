import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { GET } from "../../../app/api/scores/route";
import snapshotFallback from "../../../data/snapshot_fallback.json";
import { formatDateUTC } from "../../../lib/formatters";
import { assembleHomePage } from "../../../lib/report/home/homePageAssembler";
import { buildReportDataFixture } from "../../fixtures/reportFixtures";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/*
 * `/api/scores` answered `recordDate: "Oct 9, 2026"` for the Oct 5, 2026 reading:
 * it read the weekly card's `artifact.recordDateLabel`, which the card fills with
 * the week-ending Friday. The record date is the report shell's.
 */
describe("/api/scores recordDate", () => {
  it("is the reading's record date, not the card's week-ending label", async () => {
    const reportData = buildReportDataFixture();
    const homepage = await assembleHomePage(
      { searchParams: undefined },
      { loadHomePageReportData: async () => ({ ok: true, data: reportData }) },
    );

    assert.equal(homepage.reportShell.recordDateLabel, reportData.recordDateLabel);
    assert.equal(homepage.weeklyDecisionCardModel.artifact.recordDateLabel, reportData.weeklyRecordDateLabel);
    assert.notEqual(reportData.recordDateLabel, reportData.weeklyRecordDateLabel);

    const answer: { recordDate?: unknown } = await (await GET()).json();
    const bundled = buildReportDataFixture({ treasury: { record_date: snapshotFallback.record_date } });
    assert.equal(answer.recordDate, formatDateUTC(snapshotFallback.record_date), "the route answers with the reading it scored");
    assert.notEqual(answer.recordDate, bundled.weeklyRecordDateLabel);
  });
});
