import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readBrowserChecks } from "../../../lib/delivery/browserChecks";
import { buildReport, judgePage, tryThemeButton, type Probe, type Problem } from "../../../upkeep/browser-check/pages.mjs";
import { FakeKv } from "../../fixtures/fakeKv";

const NOW = new Date("2026-12-28T02:00:00Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

/** What a check really writes, dated `days` before now. */
const report = (days: number, problems: Problem[] = [], error?: string) =>
  JSON.stringify({ ...buildReport({ browser: "WebKit 26.6", startedAt: new Date(daysAgo(days)), checked: 16, problems, error }), finishedAt: daysAgo(days) });

const bucketWith = (files: Record<string, string>) => ({
  get: async (key: string) => {
    const text = files[key];
    return text === undefined ? null : { text: async () => text };
  },
});
const WEBKIT = "browser-checks/webkit.json";
const SAFARI = "browser-checks/safari.json";
const sideways: Problem = { page: "/history", size: "phone", what: "scrolls sideways by 40px" };

describe("reading the browser checks", () => {
  it("says once that the Cloudflare check left no report, and nothing about a Mac that was never set up", async () => {
    const kv = new FakeKv();
    const { ok, error = "" } = await readBrowserChecks({ bucket: bucketWith({}), kv, now: NOW });
    assert.equal(ok, false);
    assert.match(error, /WebKit check on Cloudflare has not left a report\. Open the whether-browser-check Worker/);
    assert.doesNotMatch(error, /your Mac/);
    assert.deepEqual(await readBrowserChecks({ bucket: bucketWith({}), kv, now: NOW }), { ok: true }, "the same silence was mailed twice");
    const arrived = bucketWith({ [WEBKIT]: report(0, [sideways]) });
    assert.equal((await readBrowserChecks({ bucket: arrived, kv, now: NOW })).ok, false, "a first report with a problem is still news");
  });

  it("says nothing when the checks found nothing, with or without the Mac", async () => {
    assert.deepEqual(await readBrowserChecks({ bucket: bucketWith({ [WEBKIT]: report(1) }), kv: new FakeKv(), now: NOW }), { ok: true });
    const fine = bucketWith({ [WEBKIT]: report(1), [SAFARI]: report(6) });
    assert.deepEqual(await readBrowserChecks({ bucket: fine, kv: new FakeKv(), now: NOW }), { ok: true });
  });

  it("names the page, the size and what a reader sees, once per report", async () => {
    const kv = new FakeKv();
    const broken = bucketWith({ [WEBKIT]: report(1, [sideways]) });
    const first = await readBrowserChecks({ bucket: broken, kv, now: NOW });
    assert.equal(first.error, "WebKit 26.6 found a problem: /history on a phone scrolls sideways by 40px.");
    assert.deepEqual(await readBrowserChecks({ bucket: broken, kv, now: NOW }), { ok: true }, "the same report was mailed twice");
    const nextWeek = bucketWith({ [WEBKIT]: report(0, [sideways]) });
    assert.equal((await readBrowserChecks({ bucket: nextWeek, kv, now: NOW })).ok, false, "still broken a week later is worth saying again");
  });

  it("keeps a page-wide break short enough to survive the notice's cut", async () => {
    const all = bucketWith({ [WEBKIT]: report(0, Array.from({ length: 16 }, () => sideways)) });
    const { error = "" } = await readBrowserChecks({ bucket: all, kv: new FakeKv(), now: NOW });
    assert.match(error, /16 problems/);
    assert.match(error, /and 13 more/);
    assert.ok(error.length < 600);
  });

  it("reports a check that could not run and a report nobody can read", async () => {
    const failed = await readBrowserChecks({ bucket: bucketWith({ [WEBKIT]: report(0, [], "The browser did not start in time.") }), kv: new FakeKv(), now: NOW });
    assert.match(failed.error ?? "", /had trouble: The browser did not start in time/);
    const garbled = await readBrowserChecks({ bucket: bucketWith({ [SAFARI]: "{" }), kv: new FakeKv(), now: NOW });
    assert.match(garbled.error ?? "", /can't read/);
  });

  it("says once that a check stopped reporting, and gives a closed Mac longer than Cloudflare", async () => {
    const kv = new FakeKv();
    const quiet = bucketWith({ [WEBKIT]: report(12), [SAFARI]: report(12) });
    const { error = "" } = await readBrowserChecks({ bucket: quiet, kv, now: NOW });
    assert.match(error, /WebKit check on Cloudflare last reported on/);
    assert.doesNotMatch(error, /your Mac/);
    assert.deepEqual(await readBrowserChecks({ bucket: quiet, kv, now: NOW }), { ok: true });
    const gone = await readBrowserChecks({ bucket: bucketWith({ [SAFARI]: report(30) }), kv, now: NOW });
    assert.match(gone.error ?? "", /Safari check on your Mac last reported/);
  });
});

describe("judging a page", () => {
  const fine: Probe = { path: "/", status: 200, heading: "Hold", headingShown: true, styled: true, sideways: 0, brokenImages: 0, theme: "light", width: 390 };

  it("passes a page that drew", () => {
    assert.deepEqual(judgePage(fine), []);
    assert.deepEqual(judgePage({ ...fine, sideways: 1 }), [], "a pixel of rounding is not a scrollbar");
  });

  it("catches what a reader would notice", () => {
    assert.deepEqual(judgePage({ ...fine, status: 500 }), ["answered 500"]);
    assert.deepEqual(judgePage(null), ["did not load"]);
    assert.deepEqual(judgePage({ ...fine, headingShown: false }), ["has no visible heading"]);
    assert.deepEqual(judgePage({ ...fine, styled: false }), ["lost its styling"]);
    assert.deepEqual(judgePage({ ...fine, sideways: 40 }), ["scrolls sideways by 40px"]);
    assert.deepEqual(judgePage({ ...fine, brokenImages: 2 }), ["2 images did not load"]);
    assert.deepEqual(judgePage(fine, ["x is undefined"]), ["script error: x is undefined"]);
  });
});

describe("pressing the light/dark button", () => {
  /** A page that ignores presses until `startsAt` seconds in, as one does before its scripts start. */
  const pageThatStarts = (startsAt: number, press = "pressed") => {
    let seconds = 0;
    let theme = "light";
    return {
      press: async () => {
        if (seconds >= startsAt) theme = theme === "light" ? "dark" : "light";
        return press;
      },
      readTheme: async () => theme,
      pause: async (ms: number) => {
        seconds += ms / 1000;
      },
    };
  };

  it("keeps pressing on a slow machine, and passes a button that works in the end", async () => {
    assert.equal(await tryThemeButton(pageThatStarts(0)), null);
    assert.equal(await tryThemeButton(pageThatStarts(7)), null, "a press before the scripts started was read as a dead button");
  });

  it("names the button when it never answers, or is not there", async () => {
    assert.equal(await tryThemeButton(pageThatStarts(Infinity)), "has a light/dark button that does nothing when pressed");
    assert.equal(await tryThemeButton(pageThatStarts(Infinity, "missing")), "has no light/dark button");
  });
});
