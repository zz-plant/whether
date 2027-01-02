/**
 * Reads the Worker's own cron telemetry back out of Analytics Engine.
 *
 * `worker/index.ts` writes a `cron-step` event for every scheduled step — signal refresh,
 * weekly email, Slack brief, month-in-progress, alert checks, the two Workflow hand-offs —
 * with whether it succeeded and how long it took. Until this module nothing read that
 * stream: the trust page claimed freshness and fallback transparency while the evidence of
 * what the pipeline actually did sat in a dataset only one SEO script ever queried.
 *
 * The Analytics Engine binding is write-only from a Worker; reads go through the SQL API
 * with an account-scoped token (Account Analytics: Read). Both are secrets, and their
 * absence is a state the page renders as "not configured", never as "no runs" — the two
 * mean opposite things about the pipeline.
 *
 * Bounded and cached: one query per isolate per fifteen minutes under a short deadline, so a
 * slow API costs the page nothing it can notice and the read never becomes a dependency
 * the pipeline itself has.
 */
import { z } from "zod";
import { cachedLoader } from "./cachedLoader";
import {
  queryAnalyticsEngine,
  resolveAnalyticsReadConfig,
  type AnalyticsReadConfig,
} from "./analyticsQuery";

const RUN_HISTORY_WINDOW_DAYS = 30;
const RUN_HISTORY_CACHE_MS = 15 * 60 * 1000;
const RUN_HISTORY_TIMEOUT_MS = 2_500;
const ROW_LIMIT = 5_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Operator-facing names for the step labels `runCronStep` writes. Unknown steps show their raw label. */
const CRON_STEP_LABELS: Record<string, string> = {
  /* Never cron-step rows: what lib/delivery/releaseWatch.ts emails the owner about. */
  release: "Newest release",
  "routine-merge": "Routine merge",
  "refresh-operating-state": "Signal refresh",
  "email/send-weekly": "Weekly email",
  "slack/deliver-brief": "Slack brief",
  "teams/deliver-brief": "Teams brief",
  "artifact/brief-screenshot": "Brief screenshot",
  "summary-history": "Month in progress",
  /* Monday only. Records how many readers came back, which is the one number the product
     has no other way to learn. Without the Analytics Engine read credentials it skips
     (green); a red row means the read itself failed, not that anyone stopped reading. */
  "activation-funnel": "Reader return record",
  "check-regime-change": "Regime-change check",
  "alert-deliveries": "Alert deliveries",
  "month-end-pulse": "Month-end pulse",
  "companies/refresh-filings": "Company filings refresh",
  "signals/startup-raises": "Startup raises refresh",
  "seo/indexnow-sync": "Search engine notice",
  "regime-history-workflow": "Regime archive rebuild started",
  /* Two rows, because they answer different questions. The `-start` row is green
     the moment the cron hands the workflow to Cloudflare; the other is written by
     the workflow itself and is the one that knows whether the week was frozen. */
  "brief-freeze-start": "Brief freeze started",
  "brief-freeze": "Brief freeze outcome",
  /* Red without costing the week: the brief is published, and only its saved copy is missing. */
  "brief-source-file": "Brief source file saved",
  /* Written by the regime-history Workflow itself, for the same reason as `brief-freeze`. */
  "regime-history": "Regime archive rebuild outcome",
  /* Tuesdays: what can stop without any step failing (lib/delivery/upkeepChecks.ts,
     lib/delivery/weeklyClaimsCheck.ts). */
  "upkeep/claims-agree": "Weekly claims check",
  "upkeep/repeated-pages": "Pages that repeat each other",
  "upkeep/week-published": "Last week's brief published",
  "upkeep/month-end-archive": "Month-end archive up to date",
  "upkeep/github-token": "GitHub access",
  /* Every day: a second copy of what only the site holds (lib/backup/savedDataBackup.ts). */
  "upkeep/backup": "Saved data backup",
  /* Every day, though the checks themselves are weekly (lib/delivery/browserChecks.ts). */
  "upkeep/browser-checks": "Pages in Safari",
  "scheduled-run-overdue": "Scheduled run missing",
  /* Whether the owner was told about the run's failures (lib/delivery/opsNotice.ts). */
  "ops-notice": "Failure notice",
};

/** The operator-facing name for a step label; an unknown step keeps its raw label. */
export const cronStepLabel = (step: string): string => CRON_STEP_LABELS[step] ?? step;

type CronStepSummary = {
  step: string;
  label: string;
  runs: number;
  failures: number;
  lastRunAt: string;
  lastOkAt: string | null;
  lastFailedAt: string | null;
  /**
   * The message the failing step reported. Kept out of the rendered panel: it is
   * written for whoever reads the logs, and "Weekly email failed on Sep 8" is the
   * whole of what a reader deciding whether to trust the brief can act on.
   */
  lastError: string | null;
  /**
   * Runs and failures per UTC day across the window, oldest first, the last entry being
   * the day of `generatedAt`. The trust page draws it as a strip, so a reader sees when a
   * job broke and whether it recovered without comparing two timestamps. Optional so a
   * summary written before 2026-11-10 still renders, without the strip.
   */
  days?: CronStepDay[];
};

type CronStepDay = { runs: number; failures: number };

export type CronRunHistory =
  | {
      status: "ok";
      windowDays: number;
      generatedAt: string;
      steps: CronStepSummary[];
      totalRuns: number;
      totalFailures: number;
      /** Set when the window held more rows than one query returns. */
      truncated?: boolean;
    }
  | { status: "unconfigured" }
  | { status: "unavailable"; reason: string };

/* Validated rather than asserted: this is a remote API response, and an error body would
   otherwise be counted as "zero runs". */
const cronStepRowSchema = z.object({ timestamp: z.string(), blob2: z.string().nullable().optional() });

const cronStepEventSchema = z.object({
  step: z.string().min(1),
  ok: z.boolean(),
  error: z.string().nullable().optional(),
});

type CronStepRow = { timestamp: string; blob2?: string | null };

/** Analytics Engine stamps rows as "YYYY-MM-DD HH:MM:SS" in UTC; normalise to ISO. */
const toIsoTimestamp = (value: string): string | null => {
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? `${value.replace(" ", "T")}Z` : value;
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
};

export const summarizeCronSteps = (
  rows: CronStepRow[],
  options: { windowDays?: number; now?: Date } = {},
): Extract<CronRunHistory, { status: "ok" }> => {
  const summaries = new Map<string, CronStepSummary>();
  const windowDays = options.windowDays ?? RUN_HISTORY_WINDOW_DAYS;
  const now = options.now ?? new Date();
  const lastDay = Math.floor(now.getTime() / DAY_MS);

  for (const row of rows) {
    if (!row.blob2) continue;
    let event: z.infer<typeof cronStepEventSchema>;
    try {
      const parsed = cronStepEventSchema.safeParse(JSON.parse(row.blob2));
      if (!parsed.success) continue;
      event = parsed.data;
    } catch {
      continue;
    }
    const at = toIsoTimestamp(row.timestamp);
    if (!at) continue;

    const summary = summaries.get(event.step) ?? {
      step: event.step,
      label: cronStepLabel(event.step),
      runs: 0,
      failures: 0,
      lastRunAt: at,
      lastOkAt: null,
      lastFailedAt: null,
      lastError: null,
      days: Array.from({ length: windowDays }, () => ({ runs: 0, failures: 0 })),
    };
    summary.runs += 1;
    /* A row outside the window (clock skew, a query bound wider than the window) still
       counts in the totals; it only has no day to sit on. */
    const day = summary.days?.[windowDays - 1 - (lastDay - Math.floor(Date.parse(at) / DAY_MS))];
    if (day) {
      day.runs += 1;
      if (!event.ok) day.failures += 1;
    }
    if (at > summary.lastRunAt) summary.lastRunAt = at;
    if (event.ok) {
      if (!summary.lastOkAt || at > summary.lastOkAt) summary.lastOkAt = at;
    } else {
      summary.failures += 1;
      /* Compared rather than taken first-seen. The query orders newest first and
         the old `??=` relied on that, so the panel would have shown the *oldest*
         failure the day anything reordered the rows — while `lastOkAt` beside it
         was already order-independent. */
      if (!summary.lastFailedAt || at > summary.lastFailedAt) {
        summary.lastFailedAt = at;
        summary.lastError = event.error ?? "failed";
      }
    }
    summaries.set(event.step, summary);
  }

  const steps = [...summaries.values()].sort((a, b) => b.lastRunAt.localeCompare(a.lastRunAt));
  return {
    status: "ok",
    windowDays,
    generatedAt: now.toISOString(),
    steps,
    totalRuns: steps.reduce((sum, step) => sum + step.runs, 0),
    totalFailures: steps.reduce((sum, step) => sum + step.failures, 0),
  };
};

export const buildCronStepQuery = (dataset: string, windowDays: number) =>
  [
    "SELECT timestamp, blob2",
    `FROM ${dataset}`,
    "WHERE index1 = 'cron-step'",
    `  AND timestamp > NOW() - INTERVAL '${Math.trunc(windowDays)}' DAY`,
    "ORDER BY timestamp DESC",
    `LIMIT ${ROW_LIMIT}`,
  ].join("\n");

type LoadCronRunHistoryOptions = {
  fetcher?: typeof fetch;
  now?: Date;
  windowDays?: number;
  timeoutMs?: number;
  /** Injectable for tests; defaults to the secrets on globalThis / process.env. */
  config?: AnalyticsReadConfig | null;
};

const queryCronSteps = async (
  config: AnalyticsReadConfig,
  options: Required<Pick<LoadCronRunHistoryOptions, "fetcher" | "now" | "windowDays" | "timeoutMs">>,
): Promise<CronRunHistory> => {
  const result = await queryAnalyticsEngine({
    config,
    sql: buildCronStepQuery(config.dataset, options.windowDays),
    rowSchema: cronStepRowSchema,
    rowLimit: ROW_LIMIT,
    fetcher: options.fetcher,
    /*
     * The deadline belongs on the request, not only on the promise. `withDeadline`
     * below resolves this page's read on time either way, but it leaves the POST
     * in flight inside the Worker; aborting it is what actually frees the isolate.
     */
    timeoutMs: options.timeoutMs,
  });

  if (!result.ok) {
    return { status: "unavailable", reason: result.reason };
  }

  const summary = summarizeCronSteps(result.rows, { windowDays: options.windowDays, now: options.now });
  /*
   * A window busier than the row cap used to be summarised as if it were the
   * whole window, so a month with more than 5,000 cron steps would under-report
   * runs and failures on the page whose subject is what the pipeline did. The
   * count is still useful when clipped; saying so is the difference between a
   * partial answer and a wrong one.
   */
  return result.truncated ? { ...summary, truncated: true } : summary;
};

const runHistoryLoader = cachedLoader<CronRunHistory>({
  label: "run-history",
  ttlMs: RUN_HISTORY_CACHE_MS,
  failureReason: "run history read failed",
});

export const resetRunHistoryCacheForTests = () => runHistoryLoader.reset();

/** Never throws: a page that reads this must not go down with the telemetry API. */
export const loadCronRunHistory = async (options: LoadCronRunHistoryOptions = {}): Promise<CronRunHistory> => {
  const config = options.config === undefined ? resolveAnalyticsReadConfig() : options.config;
  if (!config) return { status: "unconfigured" };

  const now = options.now ?? new Date();
  const timeoutMs = options.timeoutMs ?? RUN_HISTORY_TIMEOUT_MS;
  return runHistoryLoader.load(now, timeoutMs, () =>
    queryCronSteps(config, {
      fetcher: options.fetcher ?? fetch,
      now,
      windowDays: options.windowDays ?? RUN_HISTORY_WINDOW_DAYS,
      timeoutMs,
    }),
  );
};
