import assert from "node:assert/strict";
import { afterEach, describe, it, mock, setSystemTime } from "bun:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { PUBLISHED_BRIEFS_FILE_PATH } from "../../lib/report/brief/publishedBriefPullRequest";
import { PublishedBriefIndexSchema, PublishedBriefSchema, findPublishedBrief, getPublishedBriefs, type PublishedBrief } from "../../lib/report/brief/publishedBriefs";
import { assembleCurrentWeekBrief } from "../../lib/report/brief/publishedBriefRecord";
import { buildWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import { macroSeries } from "../../lib/macroSnapshot";
import { buildOperatingSnapshot } from "../../lib/operatingState/snapshot";
import { getOperatingSnapshotStore } from "../../lib/operatingState/snapshotStore";
import { runWithRequestContext } from "../../lib/runtime/requestContext";
import { FakeGitHub } from "../fixtures/fakeGitHub";
import { FakeKv } from "../fixtures/fakeKv";
import { buildReportDataFixture, buildTreasuryFixture } from "../fixtures/reportFixtures";
import { MemoryBucket } from "../fixtures/memoryBucket";

/* bun's typings omit `mock.module`; the hero suites take the same escape hatch. */
const mockAny: any = mock;

/* `cloudflare:workers` only resolves inside the Workers runtime, so this file
   supplies the exports the Worker entrypoints import. Both DurableObject and
   WorkflowEntrypoint are included because `mock.module` is process-wide: a
   suite that runs after this one and imports `worker/ingestCoordinator` must
   still find `DurableObject`, whichever order the shard happens to use. */
mockAny.module("cloudflare:workers", () => ({
  DurableObject: class {
    protected ctx: unknown;
    protected env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
  WorkflowEntrypoint: class {
    protected env: unknown;
    constructor(_ctx: unknown, env: unknown) {
      this.env = env;
    }
  },
}));

/*
 * The trial could not conclude, because nothing recorded what the workflow did.
 *
 * The Monday cron calls `create()` on the Workflow and logs a `cron-step` row
 * the moment that resolves — which is before the freeze has read anything. The
 * workflow then ran for up to five hourly retries and reported nowhere. So the
 * trust page's "Scheduled runs" showed a green Monday row whether the week was
 * frozen, refused as stale, or given up on, and `data/published_briefs.json`
 * sitting at one week was the only signal that something was wrong. A step that
 * reports success for work it did not observe is worse than one that reports
 * nothing, because it gets read as evidence.
 */

type AnalyticsRow = { indexes?: string[]; blobs?: string[] };

const cronStepSchema = z.object({
  step: z.string(),
  ok: z.boolean(),
  error: z.string().optional(),
  detail: z.string().optional(),
});

const installAnalyticsCapture = (): AnalyticsRow[] => {
  const rows: AnalyticsRow[] = [];
  Reflect.set(globalThis, "ANALYTICS", { writeDataPoint: (row: AnalyticsRow) => rows.push(row) });
  return rows;
};

/** The `cron-step` rows captured, parsed rather than asserted into shape. */
const cronSteps = (rows: AnalyticsRow[]) =>
  rows
    .filter((row) => row.indexes?.[0] === "cron-step")
    .flatMap((row) => {
      const parsed = cronStepSchema.safeParse(JSON.parse(row.blobs?.[1] ?? "{}"));
      return parsed.success ? [parsed.data] : [];
    });

/* Taken here, where no request context is active. Cloudflare calls a step's body from outside the
   call that created it, so nothing `run` put in async context reaches it. Until 2026-12-30 this
   double kept the context, and passed a freeze that had no storage in production. */
const outsideTheRun = AsyncLocalStorage.snapshot();

/** Runs each step inline, in the context Cloudflare gives it. The real runner adds retries and durability, neither of which this measures. */
const inlineSteps = {
  do: <T,>(_name: string, optionsOrRun: (() => Promise<T>) | object, run?: () => Promise<T>): Promise<T> => {
    if (typeof optionsOrRun === "function") return outsideTheRun(() => optionsOrRun());
    if (!run) throw new Error("step.do was called with options but no body");
    return outsideTheRun(run);
  },
  /* Part of the interface; the freeze never sleeps, and a call would be a change worth noticing. */
  sleep: () => {
    throw new Error("the freeze workflow does not sleep");
  },
};

type AssembleResult = Awaited<ReturnType<WeeklyBriefFreeze["assembleWeek"]>>;
type WeeklyBriefFreeze = InstanceType<
  Awaited<typeof import("../../worker/workflows/weeklyBriefFreeze")>["WeeklyBriefFreezeWorkflow"]
>;

const workflowContext = { waitUntil: () => {}, passThroughOnException: () => {}, props: {}, exports: {} };

/* The live read is overridden by subclassing the workflow's own seam. `mock.module`
   on `publishedBriefRecord` would patch the registry process-wide and broke
   publishedBriefPullRequest.test.ts the moment both files ran, which is the hazard
   docs/agents/lessons/automation-and-deploy-gate.md records for this suite. */
const freezeWorkflow = async (env: Record<string, unknown>, assemble: () => Promise<AssembleResult>) => {
  const { WeeklyBriefFreezeWorkflow } = await import("../../worker/workflows/weeklyBriefFreeze");
  class StubbedFreeze extends WeeklyBriefFreezeWorkflow {
    protected override assembleWeek() {
      return assemble();
    }
  }
  return new StubbedFreeze(workflowContext, env);
};

const runFreeze = (workflow: WeeklyBriefFreeze, steps: Parameters<WeeklyBriefFreeze["run"]>[1] = inlineSteps) => {
  const event: Parameters<WeeklyBriefFreeze["run"]>[0] = {
    payload: { base: "main" },
    timestamp: new Date(),
    instanceId: "test",
  };
  return workflow.run(event, steps);
};

/* Parsed by the real schema, so a shape drift fails here rather than passing a
   hand-rolled object the production type would reject. */
const publishedBriefFixture: PublishedBrief = PublishedBriefSchema.parse({
  slug: "2026-w38",
  year: 2026,
  week: 38,
  publishedAt: "2026-09-14T00:00:00.000Z",
  recordDate: "2026-09-14",
  recordDateLabel: "Sep 14, 2026",
  headline: "Cloudy — week of Sep 14, 2026",
  summary: "Hold the line.",
  postureLabel: "Cloudy",
  regime: "VOLATILE",
  confidenceLabel: "MED",
  whatChanged: "Nothing material.",
  actionNow: "Hold.",
  guardrailThreshold: "Pause above 85.",
  flipThreshold: "Re-open below 65.",
  decisions: [],
  evidence: [],
  sourceLabel: "US Treasury via FRED",
  sourceUrl: "https://fred.stlouisfed.org/",
  freshnessLabel: "Fresh",
});

const originalFetch = globalThis.fetch;

afterEach(() => {
  Reflect.deleteProperty(globalThis, "ANALYTICS");
  Reflect.deleteProperty(globalThis, "EMAIL");
  Reflect.deleteProperty(globalThis, "WHETHER_OPS_EMAIL");
  globalThis.fetch = originalFetch;
  setSystemTime();
});

describe("weekly brief freeze reporting", () => {
  it("records a failed outcome when the week is not publishable", async () => {
    const rows = installAnalyticsCapture();
    const workflow = await freezeWorkflow({ GITHUB_TOKEN: "t" }, async () => ({
      ok: false,
      reason: "live data unavailable",
      recordDate: "2026-09-14",
    }));

    await assert.rejects(() => runFreeze(workflow));

    const steps = cronSteps(rows);
    const outcome = steps.find((step) => step.step === "brief-freeze");
    assert.ok(outcome, `no brief-freeze row written; saw ${JSON.stringify(steps)}`);
    assert.equal(outcome?.ok, false);
    assert.match(outcome?.error ?? "", /not ready to publish/);
  });

  /*
   * The token is checked before the live read, not between the read and the pull
   * request, and that ordering is the assertion. It is what lets the flag and the
   * secret be set in either order when the freeze is promoted out of the preview
   * lane: below the assemble step, a run missing the token spends a live provider
   * read and — when the week is not publishable yet — five hourly retries before
   * reporting a fact that was already true at hand-off. `assembleWeek` never being
   * called is what pins that.
   */
  it("refuses before reading anything when the token needed to open the pull request is absent", async () => {
    const rows = installAnalyticsCapture();
    let assembleCalls = 0;
    const workflow = await freezeWorkflow({}, async () => {
      assembleCalls += 1;
      return { ok: true, slug: "2026-w38", recordDate: "2026-09-14", record: publishedBriefFixture };
    });

    await assert.rejects(() => runFreeze(workflow));

    assert.equal(assembleCalls, 0, "the live read ran before the configuration it depends on was checked");
    const outcome = cronSteps(rows).find((step) => step.step === "brief-freeze");
    assert.equal(outcome?.ok, false);
    assert.match(outcome?.error ?? "", /GITHUB_TOKEN/);
  });

  /* The freeze ends hours after the cron that started it, whose own notice has already gone
     out, so a week that was not frozen reaches the owner only through this one. */
  it("mails the owner when the week could not be frozen", async () => {
    installAnalyticsCapture();
    const mail: Array<{ to: string; subject: string; text: string }> = [];
    const workflow = await freezeWorkflow(
      {
        WHETHER_OPS_EMAIL: "owner@example.com",
        EMAIL: { send: async (message: { to: string; subject: string; text: string }) => mail.push(message) },
      },
      async () => ({ ok: true, slug: "2026-w38", recordDate: "2026-09-14", record: publishedBriefFixture }),
    );

    await assert.rejects(() => runFreeze(workflow));

    assert.equal(mail.length, 1);
    const [message] = mail;
    assert.ok(message);
    assert.equal(message.to, "owner@example.com");
    assert.match(message.text, /Brief freeze outcome: GITHUB_TOKEN is not configured/);
  });
});

describe("the week's source file at the freeze", () => {
  const week = findPublishedBrief("2026-w51");
  if (!week) throw new Error("expected the 2026-w51 brief");
  const treasuryFile = readFileSync("tests/fixtures/treasuryDailyRates2026.csv", "utf8");

  /** The freeze of a week that is or is not on main yet, with Treasury answering as told. */
  const freeze = async ({ onMain, treasury, bucket }: { onMain: boolean; treasury: () => Response; bucket: MemoryBucket | null }) => {
    const rows = installAnalyticsCapture();
    const main = getPublishedBriefs().filter(({ slug }) => onMain || slug !== week.slug);
    const github = new FakeGitHub(`${JSON.stringify(main, null, 2)}\n`);
    let treasuryReads = 0;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const { hostname } = new URL(input instanceof Request ? input.url : input);
      if (hostname === "api.github.com") return github.fetcher(input, init);
      assert.equal(hostname, "home.treasury.gov");
      treasuryReads += 1;
      return treasury();
    };
    const mail: string[] = [];
    const workflow = await freezeWorkflow(
      {
        GITHUB_TOKEN: "t",
        WHETHER_SOURCE_DATA: bucket,
        WHETHER_OPS_EMAIL: "owner@example.com",
        EMAIL: { send: async (message: { text: string }) => mail.push(message.text) },
      },
      async () => ({ ok: true, slug: week.slug, recordDate: week.recordDate, record: week }),
    );
    const result = await runFreeze(workflow);
    const branchFile = [...github.files].find(([key]) => key.startsWith("automation/") && key.endsWith(PUBLISHED_BRIEFS_FILE_PATH));
    const recorded = branchFile
      ? PublishedBriefIndexSchema.parse(JSON.parse(branchFile[1].content)).find(({ slug }) => slug === week.slug)
      : undefined;
    return { result, recorded, mail, treasuryReads, steps: cronSteps(rows) };
  };

  it("saves Treasury's file and names it in the record the pull request adds", async () => {
    const bucket = new MemoryBucket();
    const { result, recorded, steps, mail } = await freeze({ onMain: false, treasury: () => new Response(treasuryFile), bucket });
    assert.equal(result.opened, true);
    const [file] = recorded?.sourceFiles ?? [];
    assert.ok(file);
    assert.deepEqual(bucket.puts, [`weeks/${week.slug}/${file.sha256}.csv`]);
    assert.equal(steps.find(({ step }) => step === "brief-source-file")?.ok, true);
    assert.deepEqual(mail, []);
  });

  /* The live read left alone, so every binding a step needs has to reach it: the saved reading and
     the committed conditions from KV, then the bucket. */
  it("publishes the reading the site has saved, with its file, from inside the steps", async () => {
    setSystemTime(new Date("2026-12-21T14:00:00Z"));
    installAnalyticsCapture();
    const kv = new FakeKv();
    const bucket = new MemoryBucket();
    const env = { GITHUB_TOKEN: "t", WHETHER_DURABLE_KV: kv, WHETHER_SOURCE_DATA: bucket };
    const reading = buildOperatingSnapshot({
      treasury: buildTreasuryFixture({
        record_date: "2026-12-18",
        fetched_at: "2026-12-21T02:00:00Z",
        yields: { oneMonth: 4.31, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 },
        oneMonthHistory: [{ date: "2026-09-18", value: 3.97 }, { date: "2026-12-18", value: 4.31 }],
      }),
      macroSeries: macroSeries.map((series) => ({ ...series, isLive: true })),
      /* Held at Sunny, where the scores alone say Freezing: only the saved state knows. */
      previousMachineState: { committedState: "EXPANSION", pendingState: null, pendingCount: 0 },
      now: new Date("2026-12-21T02:00:00Z"),
    });
    await runWithRequestContext({ env }, () => getOperatingSnapshotStore().write(reading));
    const main = getPublishedBriefs().filter(({ slug }) => slug <= "2026-w50");
    const github = new FakeGitHub(`${JSON.stringify(main, null, 2)}\n`);
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const { hostname } = new URL(input instanceof Request ? input.url : input);
      if (hostname === "api.github.com") return github.fetcher(input, init);
      assert.equal(hostname, "home.treasury.gov", "the saved reading is read, not fetched again");
      return new Response(treasuryFile);
    };

    const { WeeklyBriefFreezeWorkflow } = await import("../../worker/workflows/weeklyBriefFreeze");
    const result = await runFreeze(new WeeklyBriefFreezeWorkflow(workflowContext, env));

    assert.equal(result.opened, true);
    assert.equal(reading.assessment.regime, "EXPANSION");
    const written = github.files.get(`automation/weekly-brief-freeze-2026-w52:${PUBLISHED_BRIEFS_FILE_PATH}`);
    const record = PublishedBriefIndexSchema.parse(JSON.parse(written?.content ?? "[]")).find(({ slug }) => slug === "2026-w52");
    assert.equal(record?.regime, reading.assessment.regime);
    assert.equal(record?.recordDate, "2026-12-18");
    assert.deepEqual(record?.sourceFiles?.map(({ name }) => name), ["treasury-daily-rates-2026.csv"]);
    assert.equal(bucket.puts.length, 1);
  });

  /* Cloudflare runs `run` again from the top when the Workflow wakes from a wait, and answers each
     finished step from its record. On Dec 30, 2026 that sent this email twice. */
  it("says once that the file is missing, however often the Workflow wakes", async () => {
    installAnalyticsCapture();
    const main = getPublishedBriefs().filter(({ slug }) => slug !== week.slug);
    const github = new FakeGitHub(`${JSON.stringify(main, null, 2)}\n`);
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) =>
      new URL(input instanceof Request ? input.url : input).hostname === "api.github.com" ? github.fetcher(input, init) : new Response("", { status: 503 });
    const mail: string[] = [];
    const env = {
      GITHUB_TOKEN: "t",
      WHETHER_AUTOMERGE_DATA_PRS: "1",
      WHETHER_SOURCE_DATA: new MemoryBucket(),
      WHETHER_OPS_EMAIL: "owner@example.com",
      EMAIL: { send: async (message: { text: string }) => mail.push(message.text) },
    };
    const finished = new Map<string, Promise<any>>();
    const steps = (sleep: () => Promise<void>): Parameters<WeeklyBriefFreeze["run"]>[1] => ({
      do: <T,>(name: string, optionsOrRun: (() => Promise<T>) | object, run?: () => Promise<T>): Promise<T> => {
        const result = finished.get(name) ?? inlineSteps.do(name, optionsOrRun, run);
        finished.set(name, result);
        return result;
      },
      sleep,
    });
    const start = () => freezeWorkflow(env, async () => ({ ok: true, slug: week.slug, recordDate: week.recordDate, record: week }));

    await new Promise<void>((asleep) => {
      /* The first life ends in the wait: nothing after it ever runs. */
      void start().then((workflow) => runFreeze(workflow, steps(() => new Promise(() => asleep()))));
    });
    assert.equal(mail.length, 1);
    const result = await runFreeze(await start(), steps(async () => {}));
    assert.equal(result.merged, true);
    assert.equal(mail.length, 1);
  });

  it("publishes the week without its file, and says so, when the file cannot be kept", async () => {
    const cases: Array<[() => Response, MemoryBucket | null, RegExp]> = [
      [() => new Response("", { status: 503 }), new MemoryBucket(), /HTTP 503/],
      [() => new Response(treasuryFile), null, /WHETHER_SOURCE_DATA is not bound/],
    ];
    for (const [treasury, bucket, reason] of cases) {
      const { result, recorded, steps, mail } = await freeze({ onMain: false, treasury, bucket });
      assert.equal(result.opened, true);
      assert.ok(recorded, "the week is in the pull request");
      assert.equal(recorded.sourceFiles, undefined);
      const outcome = steps.find(({ step }) => step === "brief-source-file");
      assert.equal(outcome?.ok, false);
      assert.match(outcome?.error ?? "", reason);
      assert.equal(steps.find(({ step }) => step === "brief-freeze")?.ok, true);
      assert.equal(mail.length, 1);
      assert.match(mail[0] ?? "", reason);
    }
  });

  /* Dec 28, 2026, replayed: Thursday had published w52 from the Dec 22 reading, Monday read the same
     one, and the run ended with nothing published and a green row. */
  it("publishes on Monday after the week before was published on Thursday from the same reading", async () => {
    const reportData = buildReportDataFixture({
      treasury: { isLive: true, fallback_at: undefined, fallback_reason: undefined, record_date: "2026-12-22" },
    });
    const main = getPublishedBriefs().filter(({ slug }) => slug <= "2026-w52").reverse();
    assert.equal(main.some(({ slug, recordDate }) => slug === "2026-w52" && recordDate === "2026-12-22"), true);
    const github = new FakeGitHub(`${JSON.stringify(main, null, 2)}\n`);
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) =>
      new URL(input instanceof Request ? input.url : input).hostname === "api.github.com" ? github.fetcher(input, init) : new Response("", { status: 503 });
    installAnalyticsCapture();
    const workflow = await freezeWorkflow({ GITHUB_TOKEN: "t" }, () =>
      assembleCurrentWeekBrief({
        now: new Date("2026-12-28T14:00:00Z"),
        load: async () => ({ reportData, degraded: false, snapshot: buildWeeklyBriefSnapshot({ reportData, degraded: false }) }),
      }),
    );

    assert.equal((await runFreeze(workflow)).opened, true);
    const written = github.files.get(`automation/weekly-brief-freeze-2026-w53:${PUBLISHED_BRIEFS_FILE_PATH}`);
    const after = PublishedBriefIndexSchema.parse(JSON.parse(written?.content ?? "[]"));
    assert.deepEqual(after.slice(0, -1), main, "every earlier week is as it was");
    assert.equal(after.at(-1)?.slug, "2026-w53");
  });

  /* The first week of 2027 from start to finish, as production runs it: Monday's branch build fails,
     and that night's run publishes the week without anyone's help. */
  it("publishes the first week of 2027 the night after Monday's branch build failed", async () => {
    const main = getPublishedBriefs().filter(({ slug }) => slug <= "2026-w53").reverse();
    const github = new FakeGitHub(`${JSON.stringify(main, null, 2)}\n`);
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) =>
      new URL(input instanceof Request ? input.url : input).hostname === "api.github.com" ? github.fetcher(input, init) : new Response(treasuryFile);
    installAnalyticsCapture();
    const mail: string[] = [];
    const env = {
      GITHUB_TOKEN: "t",
      WHETHER_AUTOMERGE_DATA_PRS: "1",
      WHETHER_SOURCE_DATA: new MemoryBucket(),
      WHETHER_OPS_EMAIL: "owner@example.com",
      EMAIL: { send: async (message: { text: string }) => mail.push(message.text) },
    };
    const reportData = buildReportDataFixture({
      treasury: { isLive: true, fallback_at: undefined, fallback_reason: undefined, record_date: "2026-12-31" },
    });
    const runAt = async (now: string) =>
      runFreeze(
        await freezeWorkflow(env, () =>
          assembleCurrentWeekBrief({
            now: new Date(now),
            load: async () => ({ reportData, degraded: false, snapshot: buildWeeklyBriefSnapshot({ reportData, degraded: false }) }),
          }),
        ),
        { ...inlineSteps, sleep: async () => {} },
      );
    const published = () => PublishedBriefIndexSchema.parse(JSON.parse(github.files.get(`main:${PUBLISHED_BRIEFS_FILE_PATH}`)?.content ?? "[]"));

    github.buildOf = () => "failure";
    await assert.rejects(runAt("2027-01-04T14:00:00Z"), /branch build .* ended failure/);
    assert.deepEqual(published(), main);

    github.buildOf = (sha) => (sha.startsWith("sha-commit-") ? "success" : "failure");
    const night = await runAt("2027-01-05T02:00:00Z");
    assert.equal(night.merged, true);
    assert.deepEqual(published().slice(0, -1), main, "every earlier week is as it was");
    assert.equal(published().at(-1)?.slug, "2027-w01");

    assert.equal((await runAt("2027-01-06T02:00:00Z")).opened, false, "a published week is not published twice");
    assert.equal(mail.filter((text) => text.includes("ended failure")).length, 1, "one failure email, for the one failure");
  });

  it("fetches and saves nothing for a week already published", async () => {
    const bucket = new MemoryBucket();
    const { result, treasuryReads, steps } = await freeze({ onMain: true, treasury: () => new Response(treasuryFile), bucket });
    assert.equal(result.opened, false);
    assert.equal(treasuryReads, 0);
    assert.deepEqual(bucket.puts, []);
    assert.equal(steps.some(({ step }) => step === "brief-source-file"), false);
  });
});
