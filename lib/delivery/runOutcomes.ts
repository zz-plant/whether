/**
 * How each scheduled run last ended, kept where `/api/health` can read it.
 *
 * Every step writes a `cron-step` row, but Analytics Engine is read back only with an account
 * token, and the failure notice only with `WHETHER_OPS_EMAIL`. Production had neither from
 * 2026-11-02, so both data Workflows failed every day while `/api/health` said "ok". One KV key
 * per run holds the steps that failed the last time it ran, an empty list for a clean run, so
 * health can be read by any monitor without a credential.
 *
 * Step names only, never the error: `/api/health` is public, and an error can carry a URL or
 * an upstream's response. The notice and the `cron-step` row keep the reason.
 */
import { z } from "zod";
import { getWhetherKv, parseStoredJson, readKvValues, type KvNamespace } from "../runtime/kv";
import type { FailedStep } from "./opsNotice";

/** The two crons and the two Workflows they start. */
const SCHEDULED_RUNS = ["daily", "weekly", "regime-history", "brief-freeze"] as const;
type ScheduledRun = (typeof SCHEDULED_RUNS)[number];

/** Nothing else in the namespace starts with `ops:`. */
const keyFor = (run: ScheduledRun) => `ops:last-run:${run}`;

/**
 * Two weeks: a weekly run overwrites its record before then, so a record KV drops is one for a
 * run that stopped running, such as a Workflow switched off. Health then forgets it rather than
 * reporting the last failure of a lane nobody runs.
 */
const RUN_OUTCOME_TTL_SECONDS = 14 * 24 * 60 * 60;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * How long a lane may go without recording a run before it is reported as overdue. These are
 * deliberately generous: one missed schedule is the first sign of a stopped lane, but a
 * slightly late run (a retry or a cold container) is not a failure.
 */
const RUN_SCHEDULE: Record<ScheduledRun, { label: string; expectedEveryMs: number }> = {
  daily: { label: "Daily refresh", expectedEveryMs: 26 * HOUR_MS },
  weekly: { label: "Weekly brief", expectedEveryMs: 8 * DAY_MS },
  "regime-history": { label: "Regime history", expectedEveryMs: 26 * HOUR_MS },
  "brief-freeze": { label: "Brief archive", expectedEveryMs: 8 * DAY_MS },
};

const RunOutcomeSchema = z.object({
  at: z.string(),
  failedSteps: z.array(z.string()),
  durationMs: z.number().nonnegative().optional(),
});

type RunRecord = { run: ScheduledRun; at: string; failedSteps: string[]; durationMs?: number };
type FailingRun = { run: ScheduledRun; at: string; failedSteps: string[] };

type ScheduledRunStatus = "ok" | "failing" | "overdue" | "never";
export type ScheduledRunOutcome = {
  run: ScheduledRun;
  label: string;
  status: ScheduledRunStatus;
  at: string | null;
  failedSteps: string[];
  durationMs: number | null;
  ageMs: number | null;
  overdue: boolean;
};

/** Records how a run ended. Never throws: a run that cannot record itself has still run. */
export const recordRunOutcome = async (
  run: ScheduledRun,
  failures: readonly FailedStep[],
  {
    kv = getWhetherKv(),
    now = new Date(),
    durationMs,
  }: { kv?: Pick<KvNamespace, "put"> | null; now?: Date; durationMs?: number } = {},
): Promise<void> => {
  if (!kv) return;
  const record = {
    at: now.toISOString(),
    failedSteps: failures.map(({ step }) => step),
    ...(typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0
      ? { durationMs: Math.round(durationMs) }
      : {}),
  };
  try {
    await kv.put(keyFor(run), JSON.stringify(record), { expirationTtl: RUN_OUTCOME_TTL_SECONDS });
  } catch (error) {
    console.error(`[ops] could not record the ${run} run`, error);
  }
};

const readRunRecords = async (kv: Pick<KvNamespace, "get"> | null): Promise<RunRecord[]> => {
  if (!kv) return [];
  const values = await readKvValues(kv, SCHEDULED_RUNS.map(keyFor));
  return SCHEDULED_RUNS.flatMap((run, index) => {
    const record = parseStoredJson(values[index], RunOutcomeSchema);
    return record ? [{ run, ...record }] : [];
  });
};

/**
 * Every scheduled run's latest recorded outcome, including the ones that are healthy or have
 * never written a record. A failing read rejects: an outage is not a clean record, and the
 * caller says so. The status separates a failed run from a lane whose last record is too old.
 */
export const readRunOutcomes = async (
  { kv = getWhetherKv(), now = new Date() }: { kv?: Pick<KvNamespace, "get"> | null; now?: Date } = {},
): Promise<ScheduledRunOutcome[]> => {
  const records = await readRunRecords(kv);
  const byRun = new Map(records.map((record) => [record.run, record]));
  return SCHEDULED_RUNS.map((run) => {
    const schedule = RUN_SCHEDULE[run];
    const record = byRun.get(run);
    if (!record) {
      return {
        run,
        label: schedule.label,
        status: "never",
        at: null,
        failedSteps: [],
        durationMs: null,
        ageMs: null,
        overdue: false,
      };
    }
    const atMs = Date.parse(record.at);
    const ageMs = Number.isNaN(atMs) ? null : Math.max(0, now.getTime() - atMs);
    const overdue = ageMs !== null && ageMs > schedule.expectedEveryMs;
    const status: ScheduledRunStatus = record.failedSteps.length > 0 ? "failing" : overdue ? "overdue" : "ok";
    return {
      run,
      label: schedule.label,
      status,
      at: record.at,
      failedSteps: record.failedSteps,
      durationMs: record.durationMs ?? null,
      ageMs,
      overdue,
    };
  });
};

/**
 * The runs whose last outcome had a failed step. Empty without a KV binding, where nothing was
 * recorded. Kept as the narrow, stable shape monitors already read from `/api/health`.
 */
export const readFailingRuns = async (
  { kv = getWhetherKv() }: { kv?: Pick<KvNamespace, "get"> | null } = {},
): Promise<FailingRun[]> => {
  const records = await readRunRecords(kv);
  return records
    .filter((record) => record.failedSteps.length > 0)
    .map(({ run, at, failedSteps }) => ({ run, at, failedSteps }));
};
