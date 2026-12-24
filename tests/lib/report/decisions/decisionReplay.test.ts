import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildReplayReview, replayDecisions, type ReplayMonth } from "../../../../lib/report/decisions/decisionReplay";
import { buildMonthEndRecordRows } from "../../../../lib/report/history/monthEndRecordDownload";
import { getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";

/** The committed record as the page's own file carries it. */
const record: ReplayMonth[] = buildMonthEndRecordRows(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER));

/** A made-up record, so an engine or data refresh cannot move these answers. Lines: pause above 76 or below 44, restart below 66 and above 54. */
const synthetic: ReplayMonth[] = [
  ["2021-10-29", 10, 80], ["2021-11-30", 10, 70], ["2021-12-31", 10, 60],
  ["2022-01-31", 10, 40], // risk pauses
  ["2022-02-28", 10, 50], // between the lines: still on hold
  ["2022-03-31", 90, 60], // funding pauses spending too
  ["2022-04-29", 60, 50], // funding restarts spending; risk hasn't restarted hiring
  ["2022-05-31", 60, 60], // both restart
  ["2022-06-30", 60, 60], ["2022-07-29", 80, 60],
].map(([recordDate, fundingPressure, riskAppetite]) => ({
  recordDate: String(recordDate), regime: "EXPANSION", fundingPressure: Number(fundingPressure), riskAppetite: Number(riskAppetite),
}));

const only = (log: string, months = synthetic) => {
  const [decision, ...rest] = replayDecisions({ log, months }).decisions;
  assert.ok(decision);
  assert.equal(rest.length, 0);
  return decision;
};

describe("a past decision against the month-end record", () => {
  it("replays a 2021 to 2023 log the same way every time", () => {
    const log = [
      "Q3 2021: hired 15 engineers at $180k each",
      "Oct 2022: hired 5 engineers at $200k each",
      "Froze hiring in Feb 2023",
    ].join("\n");
    const first = replayDecisions({ log, monthlyBurnUsd: 250_000, months: record });
    assert.deepEqual(first, replayDecisions({ log, monthlyBurnUsd: 250_000, months: [...record].reverse() }));
    assert.deepEqual(first.decisions.map(({ outcome }) => outcome), ["open", "held", "cut-during-hold"]);
    assert.equal(first.keptUsd, 1_000_000);
    assert.equal(first.keptMonths, 4);
  });

  it("reads the month-end before the decision, never the one after", () => {
    assert.equal(only("Jan 2022: hired 2 engineers").readingDate, "2021-12-31");
    assert.equal(only("Jan 2022: hired 2 engineers").outcome, "open");
    assert.equal(only("Feb 2022: hired 2 engineers").outcome, "held");
    assert.equal(only("Q1 2022: hired 2 engineers").readingDate, "2021-12-31");
  });

  it("keeps a hold until every restart line is met, and charges the months waited", () => {
    const hire = only("Mar 2022: hired 3 engineers at $200k each");
    assert.equal(hire.outcome, "held");
    /* Decided in March, restarted on May's reading: March, April and May. */
    assert.equal(hire.monthsToRestart, 3);
    assert.equal(hire.keptUsd, 150_000);
    assert.match(hire.finding, /since January 2022 \(Risk appetite < 44\)\. By our rules, it could restart in May 2022\./);
  });

  it("reads each area on its own lines", () => {
    /* Spending waits on funding pressure alone, so January's risk line doesn't hold it. */
    assert.equal(only("Feb 2022: signed an office lease at $40k a month").outcome, "open");
    assert.equal(only("Apr 2022: signed an office lease at $40k a month").outcome, "held");
    assert.equal(only("May 2022: signed an office lease at $40k a month").outcome, "open");
  });

  it("says when a hold hasn't ended, and when nothing was on hold", () => {
    assert.match(only("Aug 2022: hired 1 engineer at $120k").finding, /still couldn't restart in July 2022/);
    assert.match(only("Nov 2021: hired 1 engineer").finding, /^The next hold on hiring began in January 2022, 2 months later\.$/);
  });

  it("never charges more than the first year's cost", () => {
    assert.equal(only("Oct 2022: hired 5 engineers at $200k each", record).keptUsd, 1_000_000);
  });

  it("counts how long a cut came after the hold began, and puts no cash on it", () => {
    const freeze = only("Apr 2022: froze hiring");
    assert.equal(freeze.outcome, "cut-during-hold");
    assert.equal(freeze.keptUsd, null);
    assert.match(freeze.finding, /This came 3 months later\./);
    assert.equal(only("Dec 2021: froze hiring").outcome, "cut-while-open");
  });

  it("reads the ways people write a date, and hands back a line without one", () => {
    for (const line of ["Hired 2 engineers in March 2022", "2022-03-14: hired 2 engineers", "3/2022, hired 2 engineers", "- Mar. 2022 - Hired 2 engineers", "hired 2 engineers (March 14, 2022)"]) {
      const decision = only(line);
      assert.equal(decision.when, "March 2022", line);
      assert.match(decision.text, /^hired 2 engineers$/i, line);
    }
    /* A year alone could fall either side of a hold, and 3/4/2022 is two different months. */
    assert.deepEqual(replayDecisions({ log: "2022 hired more\n3/4/2022 hired 2 engineers\nMarch 2022", months: synthetic }).undated,
      ["2022 hired more", "3/4/2022 hired 2 engineers", "March 2022"]);
  });

  it("splits a line with two commitments and adds them up once each", () => {
    const replay = replayDecisions({ log: "Apr 2022: hired 4 AEs at $300k each and signed an AWS commitment for $600k", months: synthetic, monthlyBurnUsd: 100_000 });
    assert.deepEqual(replay.decisions.map(({ keptUsd }) => keptUsd), [200_000, 50_000]);
    assert.equal(replay.keptMonths, 2.5);
    assert.match(replay.summary, /^2 of 2 commitments were made while the area was on hold\./);
  });

  it("says what it can't read instead of guessing", () => {
    for (const line of ["Mar 2022: raised prices", "Oct 2021: hired 2 engineers", "Jan 2024: hired 2 engineers"]) assert.equal(only(line).outcome, "ungraded", line);
    assert.equal(replayDecisions({ log: "Mar 2022: raised prices", months: synthetic }).summary, "None of these is a new commitment our rules cover.");
    assert.equal(replayDecisions({ log: Array(42).fill("Mar 2022: hired 1 engineer").join("\n"), months: synthetic }).skipped, 2);
  });

  it("copies a review that carries its own limits and source", () => {
    const review = buildReplayReview(replayDecisions({ log: "Mar 2022: hired 3 engineers at $200k each", months: synthetic }), "https://whether.work/history/record.csv");
    assert.match(review, /\*\*March 2022: hired 3 engineers at \$200k each\*\* \(on hold\)/);
    assert.match(review, /nobody was sent this guidance/);
    assert.match(review, /didn't count what the decision earned/);
    assert.match(review, /Month-end record: https:\/\/whether\.work\/history\/record\.csv$/);
  });
});
