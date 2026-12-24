import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import * as nextNavigation from "next/navigation";

import { describePremiseVerdict } from "../../../app/components/history/calibrationQuestions";
import { buildRecordChecks, describeTrackRecordAnswer } from "../../../app/components/history/historyQuestions";
import { buildAdvanceWarningMarks, buildChangeAlignment } from "../../../lib/report/history/advanceWarning";
import { getPublishedBriefs } from "../../../lib/report/brief/publishedBriefs";
import { countPublishedAgainstRecord, findRecordDifferences } from "../../../lib/report/history/recordBand";
import { loadPremiseTestBacktestModel } from "../../../lib/research/premiseBacktestModel";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";

/* `HistoryExplorer` calls `useRouter`, which `renderToStaticMarkup` does not mount. Until
   2026-12-22 this file passed only in a run where another suite had mocked it first. */
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * /history's first section (2026-12-22): "Has it been right?" and the three other things a
 * reader means by it. What matters here is that no wording can flatter the record: the lead is
 * true at every count, the misses are in the same sentence as the hits, and each line reads the
 * model its evidence is drawn from.
 */
const answerOf = (warned: number, total: number) => describeTrackRecordAnswer({ warned, total }, "1990-01-31").answer;

describe("Has it been right?", () => {
  it("leads with a share that is true at every count, and counts the misses beside the hits", () => {
    assert.equal(answerOf(12, 24), "Half the time. Conditions have changed 24 times since Jan 1990: 12 with advance warning and 12 without.");
    assert.equal(answerOf(13, 25), "More than half the time. Conditions have changed 25 times since Jan 1990: 13 with advance warning and 12 without.");
    assert.equal(answerOf(12, 25), "Less than half the time. Conditions have changed 25 times since Jan 1990: 12 with advance warning and 13 without.");
    assert.equal(answerOf(0, 3), "Not once. Conditions have changed 3 times since Jan 1990: none with advance warning.");
    assert.equal(answerOf(3, 3), "Every time so far. Conditions have changed 3 times since Jan 1990: all with advance warning.");
    assert.equal(answerOf(1, 1), "Every time so far. Conditions have changed once since Jan 1990: with advance warning.");
    assert.equal(answerOf(0, 0), "Conditions haven't changed since Jan 1990, so there's nothing to grade yet.");
  });

  it("claims no cause for the changes without warning: Mar 2022 had crossed a month before", () => {
    const record = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
    const { answer } = describeTrackRecordAnswer(buildAdvanceWarningMarks(record), record[0]?.recordDate);
    assert.doesNotMatch(answer, /single month/);
    const march = buildChangeAlignment(record)?.panels.flatMap((panel) => panel.traces).find((trace) => trace.monthLabel === "Mar 2022");
    assert.equal(march?.signaled, false);
    assert.ok((march?.points.find((point) => point.offset === -1)?.distance ?? 0) < 0, "past its line the month before");
  });
});

describe("the other things a reader means by right", () => {
  const record = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const alignment = buildChangeAlignment(record);
  const premise = loadPremiseTestBacktestModel();
  const published = { ...countPublishedAgainstRecord(record, getPublishedBriefs()), firstWeek: "Jul 27, 2026" };
  const checks = buildRecordChecks({ alignment, premise, published, changesHref: "/history?changes=1#every-change" });

  it("asks three, each answered and linked to what it rests on", () => {
    assert.deepEqual(checks.map((check) => [check.id, check.link.href]), [
      ["lasted", "/history?changes=1#every-change"],
      ["fundraising", "#premise-test"],
      ["published", "#published-briefs"],
    ]);
    for (const check of checks) assert.match(check.question, /\?$/);
  });

  it("says whether changes lasted in the drawing's own sentence, from its own count", () => {
    assert.ok(alignment);
    const [lasted] = checks;
    assert.ok(lasted?.answer.endsWith(alignment.sentences[1] ?? "missing"));
    assert.ok(alignment.sentences[1]?.includes(`in ${alignment.settled.past} of the ${alignment.settled.followed} changes`));
    const lead = (past: number, followed: number) =>
      buildRecordChecks({ alignment: { settled: { past, followed }, sentences: ["", "Counts."] }, premise, published: null, changesHref: "" })[0]?.answer;
    assert.equal(lead(4, 4), "So far, yes. Counts.");
    assert.equal(lead(3, 4), "Mostly. Counts.");
    assert.equal(lead(2, 4), "Not usually. Counts.");
    assert.equal(lead(0, 4), "No. Counts.");
  });

  it("does not claim the fundraising test passed when it did not, and names its quarters as registered", () => {
    const verdict = describePremiseVerdict(premise);
    assert.notEqual(premise.verdict, "supported");
    assert.match(verdict, /^Not proven\. /);
    /* The registration counts Stormy and Freezing quarters too: some sit at or under 70. */
    assert.ok(premise.quarters.some((quarter) => quarter.tight && quarter.fundingPressure <= 70));
    assert.match(verdict, /Stormy, Freezing, or funding pressure above 70/);
    assert.match(describePremiseVerdict({ ...premise, verdict: "supported" }), /^Yes\. /);
    const reversed = { ...premise, tightDistribution: premise.calmDistribution, calmDistribution: premise.tightDistribution };
    assert.match(describePremiseVerdict(reversed), /^No\. /);
  });

  it("counts the briefs that differ from today's scoring, the same ones listed beside the briefs", () => {
    const listed = findRecordDifferences(record, getPublishedBriefs()).reduce((sum, difference) => sum + difference.briefs, 0);
    assert.equal(published.differed, listed);
    assert.ok(published.compared <= published.briefs);
    assert.ok(checks[2]?.answer.includes(`We can check ${published.compared} against today's formula, and ${listed} come out with different conditions.`));
    const small = countPublishedAgainstRecord(
      [{ recordDate: "2026-09-30", regime: "DEFENSIVE" }],
      [
        { recordDate: "2026-09-15", regime: "SCARCITY" },
        { recordDate: "2026-09-22", regime: "DEFENSIVE" },
        { recordDate: "2026-10-06", regime: "SCARCITY" },
      ],
    );
    assert.deepEqual(small, { briefs: 3, compared: 2, differed: 1 });
  });

  it("stops calling the briefs too few to grade after a year of them", () => {
    const answer = (briefs: number) =>
      buildRecordChecks({ alignment: null, premise, published: { briefs, compared: 0, differed: 0, firstWeek: "Jul 27, 2026" }, changesHref: "" }).at(-1)?.answer;
    assert.equal(answer(11), "We've published 11 briefs since the week of Jul 27, 2026, too few to grade.");
    assert.equal(answer(52), "We've published 52 briefs since the week of Jul 27, 2026.");
  });
});

describe("the links that change one thing on /history", () => {
  it("open every change, and keep what else is open", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const page = await import("../../../app/history/page");
    const render = async (searchParams: Record<string, string>) => renderToStaticMarkup(await page.default({ searchParams: Promise.resolve(searchParams) }));
    const closed = await render({});
    assert.match(closed, /href="\/history\?changes=1#every-change"/);
    assert.match(closed, /<details(?![^>]*\sopen)[^>]*id="every-change"/);
    const open = await render({ changes: "1", months: "1", years: "1" });
    assert.match(open, /<details(?=[^>]*\sopen)[^>]*id="every-change"/);
    assert.match(open, /href="\/history\?months=1&amp;years=1&amp;changes=1&amp;span=\w+#phase-map-heading"/);
  });
});
