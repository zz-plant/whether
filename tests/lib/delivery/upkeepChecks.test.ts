import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { noticeOverdueRuns } from "../../../lib/delivery/overdueRuns";
import { recordRunOutcome } from "../../../lib/delivery/runOutcomes";
import { checkGitHubToken, checkMonthEndArchive, checkWeekPublished, isBriefFreezeDue } from "../../../lib/delivery/upkeepChecks";
import { monthEndsMissing } from "../../../lib/summary/monthEndLag";
import { FakeKv } from "../../fixtures/fakeKv";

/*
 * The weekly checks that nothing stopped quietly. Each case is one way the site went, or could
 * go, without publishing while every step that ran reported green.
 */

const TUESDAY = new Date("2026-12-29T02:00:00.000Z");

describe("checkWeekPublished", () => {
  const w51 = { slug: "2026-w51", recordDate: "2026-12-18" };

  it("passes the Tuesday after a Monday that published", () => {
    assert.deepEqual(checkWeekPublished({ briefs: [w51, { slug: "2026-w53", recordDate: "2026-12-24" }], now: TUESDAY }), { ok: true });
    /* A holiday week, where Monday's newest print was the Tuesday before. */
    assert.deepEqual(checkWeekPublished({ briefs: [{ slug: "2026-w53", recordDate: "2026-12-22" }], now: TUESDAY }), { ok: true });
  });

  /* Dec 28, 2026: Thursday's w52 brief was recent enough to pass, and Monday had published nothing. */
  it("fails when Monday published nothing, however recent the last brief is", () => {
    const result = checkWeekPublished({ briefs: [{ slug: "2026-w52", recordDate: "2026-12-22" }], now: TUESDAY });
    assert.match(result.error ?? "", /^2026-w53 isn't in the archive\. The newest week there is 2026-w52/);
  });

  it("names the missing week, and the pull request that would still publish it", () => {
    const result = checkWeekPublished({ briefs: [w51], now: TUESDAY });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /^2026-w53 isn't in the archive\. The newest week there is 2026-w51 \(Dec 18, 2026\)/);
    assert.match(result.error ?? "", /"chore: freeze the 2026-w53 brief"/);
  });

  it("names the week across a new year, and an empty archive", () => {
    /* ISO 2026 has 53 weeks: Jan 5, 2027 is in week 1 of 2027, which began Jan 4. */
    const result = checkWeekPublished({ briefs: [], now: new Date("2027-01-05T02:00:00.000Z") });
    assert.match(result.error ?? "", /^2027-w01 isn't in the archive\. The newest week there is none/);
  });
});

describe("isBriefFreezeDue", () => {
  const w53 = { slug: "2026-w53", recordDate: "2026-12-29" };
  const nightly = (day: string, briefs = [w53]) => isBriefFreezeDue({ isWeeklyRun: false, briefs, now: new Date(`${day}T02:00:00Z`) });

  it("tries on Monday afternoon, and on every later night until the week is published", () => {
    const monday = new Date("2027-01-04T14:00:00Z");
    assert.equal(isBriefFreezeDue({ isWeeklyRun: true, briefs: [w53], now: monday }), true);
    /* Tuesday Jan 5 to Sunday Jan 10, the first week of 2027. */
    for (const day of ["05", "06", "07", "08", "09", "10"]) {
      assert.equal(nightly(`2027-01-${day}`), true, day);
      assert.equal(nightly(`2027-01-${day}`, [w53, { slug: "2027-w01", recordDate: "2026-12-31" }]), false, day);
    }
  });

  it("leaves the week's first two hours to Monday's own run", () => {
    assert.equal(nightly("2027-01-04"), false);
  });
});

describe("the month-end archive", () => {
  it("allows a month until the 9th, and then counts what is missing", () => {
    assert.equal(monthEndsMissing("2026-11-30", new Date("2027-01-08T23:00:00Z")), 0);
    assert.equal(monthEndsMissing("2026-11-30", new Date("2027-01-09T00:00:00Z")), 1);
    assert.equal(monthEndsMissing("2026-11-30", new Date("2027-02-03T00:00:00Z")), 1);
    assert.equal(monthEndsMissing("2026-12-31", new Date("2027-01-20T00:00:00Z")), 0);
    assert.throws(() => monthEndsMissing("soon", TUESDAY), /unparseable/);
  });

  it("says where it stopped", () => {
    assert.deepEqual(checkMonthEndArchive({ newestMonthEnd: "2026-11-30", now: TUESDAY }), { ok: true });
    const late = checkMonthEndArchive({ newestMonthEnd: "2026-11-30", now: new Date("2027-02-16T02:00:00Z") });
    assert.match(late.error ?? "", /stops at Nov 30, 2026, 2 months behind/);
    assert.equal(checkMonthEndArchive({ newestMonthEnd: null, now: TUESDAY }).ok, false);
  });
});

describe("checkGitHubToken", () => {
  const answering = (status: number, expiry?: string) => {
    const asked: Array<{ url: string; authorization: string | null }> = [];
    const fetcher: typeof fetch = async (input, init) => {
      asked.push({ url: input instanceof Request ? input.url : input.toString(), authorization: new Headers(init?.headers).get("authorization") });
      return new Response("{}", { status, headers: expiry ? { "github-authentication-token-expiration": expiry } : {} });
    };
    return { asked, check: () => checkGitHubToken({ token: "secret-token", repository: "zz-plant/whether", fetcher, now: TUESDAY }) };
  };

  it("passes a token with time left, and one that never expires", async () => {
    const { asked, check } = answering(200, "2027-03-20 00:00:00 UTC");
    assert.deepEqual(await check(), { ok: true });
    assert.deepEqual(asked, [{ url: "https://api.github.com/repos/zz-plant/whether", authorization: "Bearer secret-token" }]);
    assert.deepEqual(await answering(200).check(), { ok: true });
  });

  it("gives three weeks' notice, in either form GitHub writes the date", async () => {
    for (const expiry of ["2027-01-15 09:30:00 UTC", "2027-01-15 09:30:00 +0000"]) {
      const result = await answering(200, expiry).check();
      assert.match(result.error ?? "", /expires Jan 15, 2027.*wrangler secret put GITHUB_TOKEN/);
    }
  });

  it("says a refused or missing token stops publishing, and never prints the token", async () => {
    const refused = await answering(401).check();
    assert.match(refused.error ?? "", /no longer accepts the site's token/);
    assert.doesNotMatch(refused.error ?? "", /secret-token/);
    assert.match((await checkGitHubToken({ token: null })).error ?? "", /has no GitHub token/);
    assert.match((await answering(503).check()).error ?? "", /answered 503/);
  });
});

describe("noticeOverdueRuns", () => {
  const collect = () => {
    const sent: string[] = [];
    return { sent, send: async ({ run }: { run: string }) => (sent.push(run), { ok: true as const, sent: true }) };
  };

  it("sends one notice for a run that stopped, and another only after it came back and stopped again", async () => {
    const kv = new FakeKv();
    const { sent, send } = collect();
    await recordRunOutcome("daily", [], { kv, now: new Date("2026-12-22T02:00:00Z") });

    await noticeOverdueRuns({ kv, send, now: new Date("2026-12-23T03:00:00Z") });
    assert.deepEqual(sent, [], "an hour late is not overdue");

    await noticeOverdueRuns({ kv, send, now: new Date("2026-12-23T05:00:00Z") });
    await noticeOverdueRuns({ kv, send, now: new Date("2026-12-23T06:00:00Z") });
    assert.deepEqual(sent, ["Daily refresh has not run since 2026-12-22 02:00 UTC"]);

    await recordRunOutcome("daily", [], { kv, now: new Date("2026-12-24T02:00:00Z") });
    await noticeOverdueRuns({ kv, send, now: new Date("2026-12-26T02:00:00Z") });
    assert.equal(sent.length, 2);
  });

  it("asks again next hour when the notice could not be sent, and never throws", async () => {
    const kv = new FakeKv();
    await recordRunOutcome("weekly", [], { kv, now: new Date("2026-12-14T14:00:00Z") });
    let attempts = 0;
    const send = async () => ((attempts += 1), { ok: false as const, error: "mail is down" });
    await noticeOverdueRuns({ kv, send, now: TUESDAY });
    await noticeOverdueRuns({ kv, send, now: TUESDAY });
    assert.equal(attempts, 2);
    await noticeOverdueRuns({ kv: { get: () => Promise.reject(new Error("kv down")), put: async () => {} }, now: TUESDAY });
    await noticeOverdueRuns({ kv: null });
  });
});
