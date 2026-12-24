import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "bun:test";
import {
  buildCronStepQuery,
  cronStepLabel,
  loadCronRunHistory,
  resetRunHistoryCacheForTests,
  summarizeCronSteps,
} from "../../../lib/telemetry/runHistory";
import { resolveAnalyticsReadConfig } from "../../../lib/telemetry/analyticsQuery";
import { requestBodyText, requestUrl } from "../../fixtures/requestTarget";

const row = (timestamp: string, event: unknown) => ({ timestamp, blob2: JSON.stringify(event) });

const config = { accountId: "acct-1", token: "tok", dataset: "whether_telemetry" };

const SETTINGS = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ANALYTICS_READ_TOKEN", "WHETHER_TELEMETRY_DATASET"] as const;

/*
 * `resolveAnalyticsReadConfig` reads `globalThis` first and `process.env` second, so these
 * assertions are only about the bindings if the environment is empty of them too. It was
 * not, in the one place it mattered: Workers Builds exports CLOUDFLARE_ACCOUNT_ID and
 * CLOUDFLARE_API_TOKEN so the deploy can authenticate, and the resolver accepts that second token
 * name. "Unconfigured" was true on every developer machine and false in the build
 * container, and the build that caught it was the one whose log could not be read.
 * `scripts/run-tests.ts` strips all four from the suite; this file does not rely on that.
 */
const ENV_SETTINGS = [...SETTINGS, "CLOUDFLARE_API_TOKEN"] as const;
const originalEnv: Partial<Record<string, string | undefined>> = {};

beforeEach(() => {
  for (const name of ENV_SETTINGS) {
    originalEnv[name] = process.env[name];
    delete process.env[name];
  }
});

afterEach(() => {
  resetRunHistoryCacheForTests();
  for (const name of SETTINGS) Reflect.deleteProperty(globalThis, name);
  for (const name of ENV_SETTINGS) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
});

describe("summarizeCronSteps", () => {
  it("aggregates runs, failures, and last timestamps per step, newest step first", () => {
    const history = summarizeCronSteps(
      [
        row("2026-09-14 14:00:09", { step: "slack/deliver-brief", ok: true, durationMs: 900 }),
        row("2026-09-14 14:00:05", { step: "email/send-weekly", ok: false, error: "2 delivery errors", durationMs: 4000 }),
        row("2026-09-14 02:00:03", { step: "summary-history", ok: true }),
        row("2026-09-13 02:00:03", { step: "summary-history", ok: false, error: "degraded read" }),
        row("2026-09-07 14:00:05", { step: "email/send-weekly", ok: true }),
        row("2026-09-01 02:00:00", "not an event"),
        { timestamp: "2026-09-01 02:00:00", blob2: "{not json" },
      ],
      { windowDays: 30, now: new Date("2026-09-14T15:00:00.000Z") },
    );

    assert.equal(history.status, "ok");
    assert.equal(history.totalRuns, 5);
    assert.equal(history.totalFailures, 2);
    assert.deepEqual(history.steps.map((step) => step.step), ["slack/deliver-brief", "email/send-weekly", "summary-history"]);

    const email = history.steps.find((step) => step.step === "email/send-weekly");
    assert.ok(email);
    assert.equal(email.label, "Weekly email");
    assert.equal(email.runs, 2);
    assert.equal(email.failures, 1);
    assert.equal(email.lastRunAt, "2026-09-14T14:00:05.000Z");
    assert.equal(email.lastOkAt, "2026-09-07T14:00:05.000Z");
    assert.equal(email.lastFailedAt, "2026-09-14T14:00:05.000Z");
    assert.equal(email.lastError, "2 delivery errors");

    const monthly = history.steps.find((step) => step.step === "summary-history");
    assert.equal(monthly?.lastOkAt, "2026-09-14T02:00:03.000Z");
    assert.equal(monthly?.lastError, "degraded read");
  });

  /*
   * The query orders newest first and the failure branch used to take the first
   * one it saw, while `lastOkAt` beside it compared timestamps. So the two halves
   * of one row disagreed about what "last" meant, and any reordering upstream
   * would have put the oldest failure on the page under a column saying "last".
   */
  it("reports the newest failure however the rows are ordered", () => {
    const ascending = summarizeCronSteps([
      row("2026-09-01 14:00:00", { step: "email/send-weekly", ok: false, error: "first failure" }),
      row("2026-09-08 14:00:00", { step: "email/send-weekly", ok: false, error: "latest failure" }),
    ]);

    const email = ascending.steps.find((step) => step.step === "email/send-weekly");
    assert.equal(email?.lastFailedAt, "2026-09-08T14:00:00.000Z");
    assert.equal(email?.lastError, "latest failure");
  });

  it("shows an unknown step under its raw label rather than dropping it", () => {
    const history = summarizeCronSteps([row("2026-09-14 14:00:09", { step: "new-thing", ok: true })]);
    assert.equal(history.steps[0]?.label, "new-thing");
  });
});

describe("resolveAnalyticsReadConfig", () => {
  it("needs both secrets and refuses a dataset name that is not an identifier", () => {
    assert.equal(resolveAnalyticsReadConfig(), null);
    Reflect.set(globalThis, "CLOUDFLARE_ACCOUNT_ID", "acct");
    assert.equal(resolveAnalyticsReadConfig(), null);
    Reflect.set(globalThis, "CLOUDFLARE_ANALYTICS_READ_TOKEN", "tok");
    assert.deepEqual(resolveAnalyticsReadConfig(), { accountId: "acct", token: "tok", dataset: "whether_telemetry" });
    Reflect.set(globalThis, "WHETHER_TELEMETRY_DATASET", "whether_telemetry_preview");
    assert.equal(resolveAnalyticsReadConfig()?.dataset, "whether_telemetry_preview");
    Reflect.set(globalThis, "WHETHER_TELEMETRY_DATASET", "x; DROP TABLE");
    assert.equal(resolveAnalyticsReadConfig(), null);
  });

  it("builds the query against the cron-step index only", () => {
    const sql = buildCronStepQuery("whether_telemetry", 30);
    assert.match(sql, /FROM whether_telemetry/);
    assert.match(sql, /index1 = 'cron-step'/);
    assert.match(sql, /INTERVAL '30' DAY/);
  });
});

describe("loadCronRunHistory", () => {
  it("reports unconfigured without touching the network", async () => {
    let calls = 0;
    const fetcher: typeof fetch = async () => { calls += 1; return new Response("{}"); };
    assert.deepEqual(await loadCronRunHistory({ config: null, fetcher }), { status: "unconfigured" });
    assert.equal(calls, 0);
  });

  it("queries the SQL API with the token in the header only, and caches a good answer", async () => {
    const seen: Array<{ url: string; auth: string | null; body: string }> = [];
    const fetcher: typeof fetch = async (input, init) => {
      seen.push({
        url: requestUrl(input),
        auth: new Headers(init?.headers).get("authorization"),
        body: requestBodyText(init?.body),
      });
      return new Response(JSON.stringify({ data: [row("2026-09-14 14:00:09", { step: "slack/deliver-brief", ok: true })] }));
    };

    const first = await loadCronRunHistory({ config, fetcher, now: new Date("2026-09-14T15:00:00.000Z") });
    const second = await loadCronRunHistory({ config, fetcher, now: new Date("2026-09-14T15:05:00.000Z") });

    assert.equal(first.status, "ok");
    assert.equal(second, first, "served from the cache inside the window");
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.url, "https://api.cloudflare.com/client/v4/accounts/acct-1/analytics_engine/sql");
    assert.equal(seen[0]?.auth, "Bearer tok");
    assert.doesNotMatch(seen[0]?.url ?? "", /tok/);
    assert.match(seen[0]?.body ?? "", /cron-step/);

    const later = await loadCronRunHistory({ config, fetcher, now: new Date("2026-09-14T15:20:00.000Z") });
    assert.equal(seen.length, 2, "re-read after the cache window");
    assert.equal(later.status, "ok");
  });

  it("reports unavailable on an HTTP error, a bad payload, or a slow API, and does not cache it", async () => {
    const forbidden: typeof fetch = async () => new Response("no", { status: 403 });
    const denied = await loadCronRunHistory({ config, fetcher: forbidden });
    assert.equal(denied.status, "unavailable");
    if (denied.status === "unavailable") assert.match(denied.reason, /403/);

    const garbage: typeof fetch = async () => new Response(JSON.stringify({ data: "nope" }));
    const unexpected = await loadCronRunHistory({ config, fetcher: garbage });
    assert.equal(unexpected.status, "unavailable");

    const slow: typeof fetch = () => new Promise<Response>(() => undefined);
    const timedOut = await loadCronRunHistory({ config, fetcher: slow, timeoutMs: 20 });
    assert.equal(timedOut.status, "unavailable");
    if (timedOut.status === "unavailable") assert.match(timedOut.reason, /deadline/);
  });
});

describe("summarizeCronSteps day strip", () => {
  it("puts each run on its UTC day, oldest first, ending on the day of now", () => {
    const history = summarizeCronSteps(
      [
        { timestamp: "2026-09-16 01:00:00", blob2: JSON.stringify({ step: "refresh-operating-state", ok: true }) },
        { timestamp: "2026-09-15 23:59:00", blob2: JSON.stringify({ step: "refresh-operating-state", ok: false, error: "x" }) },
        { timestamp: "2026-09-15 02:00:00", blob2: JSON.stringify({ step: "refresh-operating-state", ok: true }) },
        { timestamp: "2026-08-01 02:00:00", blob2: JSON.stringify({ step: "refresh-operating-state", ok: true }) },
      ],
      { windowDays: 30, now: new Date("2026-09-16T12:00:00Z") },
    );
    const days = history.steps[0]?.days ?? [];
    assert.equal(days.length, 30);
    assert.deepEqual(days[29], { runs: 1, failures: 0 });
    assert.deepEqual(days[28], { runs: 2, failures: 1 });
    assert.equal(days.slice(0, 28).every((day) => day.runs === 0), true);
    // Outside the window: counted in the totals, drawn on no day.
    assert.equal(history.steps[0]?.runs, 4);
  });
});

/* The trust page names each cron step by this label, and an unlabelled step fell back to
   its raw key: four steps added after the table read as "teams/deliver-brief" and the like. */
describe("cronStepLabel", () => {
  it("names every step the daily cron runs", () => {
    const source = readFileSync("worker/index.ts", "utf8");
    const steps = [...source.matchAll(/await step\("([^"]+)"/g)].map((match) => match[1] ?? "");
    assert.ok(steps.length > 10, "the cron's steps were found");
    for (const step of steps) {
      assert.notEqual(cronStepLabel(step), step, `${step} has a label`);
    }
  });
});
