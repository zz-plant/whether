/**
 * Cron write path for the week's activation funnel.
 *
 * `lib/telemetry/activationFunnelReport.ts` can read the funnel; this puts the answer
 * somewhere it survives the read, so the number is available without every reader
 * spending a round trip on the Analytics Engine SQL API, and so a single weekly run fixes
 * the figure rather than each surface computing its own slightly different one.
 *
 * It follows `lib/summary/refreshMonthlyRegimeHistory.ts`: write the current state, let the
 * next run converge it, and treat "cannot see" as a state to report rather than a value to
 * invent. The three outcomes stay distinct — a written report, a run that could not read,
 * and a run with nothing to write — because "0 readers came back" and "we have no read
 * credentials" are opposite facts and storing either as the other is how a dashboard starts
 * lying.
 *
 * The stored record is aggregate counts with no identity, which is the same property the
 * browser-side events have. It is not a growth report and should not be turned into one.
 */
import { z } from "zod";

import { getWhetherKv } from "../runtime/kv";
import {
  loadActivationFunnelReport,
  type ActivationFunnelReport,
  type FunnelWeek,
} from "./activationFunnelReport";

export const ACTIVATION_FUNNEL_KV_KEY = "summary:activation-funnel";

/** Enough to tell a fresh record from a stale one, and to render the last few weeks. */
const MAX_STORED_WEEKS = 12;

type StoredWeek = FunnelWeek & { generatedAt: string };

type StoredActivationFunnel = {
  generatedAt: string;
  weeks: StoredWeek[];
};

/** Validated on the way out of KV, so a hand-edited or truncated value cannot render as a week. */
const storedWeekSchema = z.object({
  week: z.string(),
  counts: z.object({
    visited: z.number(),
    oriented: z.number(),
    committed: z.number(),
    returned: z.number(),
  }),
  commitments: z.record(z.string(), z.number()),
  /* Added 2026-12-13. Defaulted rather than required so a record written before the path
     dimension still parses instead of disappearing from the twelve-week history. */
  paths: z
    .record(z.string(), z.object({ visited: z.number(), returned: z.number(), subscribed: z.number() }))
    .default({}),
  generatedAt: z.string(),
});

const storedEnvelopeSchema = z.object({
  generatedAt: z.string(),
  weeks: z.array(z.unknown()),
});

export const parseStoredActivationFunnel = (raw: string | null): StoredActivationFunnel | null => {
  if (!raw) return null;
  try {
    const envelope = storedEnvelopeSchema.safeParse(JSON.parse(raw));
    if (!envelope.success) return null;
    /* Per week, not whole record: one bad week is dropped and the rest still render, which
       is what "a hand-edited value cannot render as a week" has always promised. */
    const weeks: StoredWeek[] = [];
    for (const candidate of envelope.data.weeks) {
      const week = storedWeekSchema.safeParse(candidate);
      if (week.success) weeks.push(week.data);
    }
    if (weeks.length === 0) return null;
    return { generatedAt: envelope.data.generatedAt, weeks };
  } catch {
    return null;
  }
};

const isStoredEnvelope = (raw: string): boolean => {
  try {
    return storedEnvelopeSchema.safeParse(JSON.parse(raw)).success;
  } catch {
    return false;
  }
};

export const readStoredActivationFunnel = async (): Promise<StoredActivationFunnel | null> => {
  const kv = getWhetherKv();
  if (!kv) return null;
  try {
    return parseStoredActivationFunnel(await kv.get(ACTIVATION_FUNNEL_KV_KEY));
  } catch {
    return null;
  }
};

/** One week per slug: a re-run inside the same ISO week replaces that week rather than adding one. */
const mergeWeeks = (stored: StoredWeek[], incoming: FunnelWeek[], generatedAt: string): StoredWeek[] => {
  const byWeek = new Map<string, StoredWeek>();
  for (const week of stored) byWeek.set(week.week, week);
  for (const week of incoming) byWeek.set(week.week, { ...week, generatedAt });

  return [...byWeek.values()]
    .sort((a, b) => a.week.localeCompare(b.week))
    .slice(-MAX_STORED_WEEKS);
};

type RecordActivationFunnelResult = {
  ok: boolean;
  wrote: boolean;
  error?: string;
  /** Why nothing was read, on a lane that holds no read credentials: a skip, not a failure. */
  skipped?: string;
  /** Present when a read succeeded, so a caller can log the headline without re-reading. */
  report?: ActivationFunnelReport;
};

export const recordActivationFunnel = async (
  deps: { read?: () => Promise<ActivationFunnelReport> } = {},
): Promise<RecordActivationFunnelResult> => {
  const read = deps.read ?? loadActivationFunnelReport;
  const kv = getWhetherKv();
  if (!kv) return { ok: false, wrote: false, error: "no KV binding" };

  let report: ActivationFunnelReport;
  try {
    report = await read();
  } catch (error) {
    return { ok: false, wrote: false, error: error instanceof Error ? error.message : String(error) };
  }

  /*
   * Nothing is written for a read that did not happen. Overwriting last week's counts with
   * an absence would be the one failure this whole module exists to prevent: the next
   * reader would see zeros and conclude the ritual stopped.
   *
   * Unconfigured is a skip, as the brief screenshot's is: the read token is optional
   * (`deploymentSecrets.ts`), and reporting its absence as a failure turned every Monday
   * run red, held /api/health at "failing" all week and sent the owner a failure notice for
   * a credential production was never meant to need (2026-11-16 to 2026-12-01).
   */
  if (report.status === "unconfigured") {
    return { ok: true, wrote: false, skipped: "no Analytics Engine read credentials", report };
  }
  if (report.status !== "ok") {
    return { ok: false, wrote: false, error: report.reason, report };
  }

  try {
    /*
     * The write rebuilds the key from what this read returns, so a failed `get` or a value
     * that no longer parses must not read as "nothing stored": either would replace up to
     * twelve recorded weeks with this run's two. A rejecting `get` lands in the catch below.
     */
    const raw = await kv.get(ACTIVATION_FUNNEL_KV_KEY);
    const stored = parseStoredActivationFunnel(raw);
    /* An envelope whose weeks all fail validation holds nothing a reader could render, so
       rebuilding over it loses nothing; anything that is not an envelope at all is left. */
    if (raw !== null && stored === null && !isStoredEnvelope(raw)) {
      return { ok: false, wrote: false, error: "Stored activation funnel did not parse; left as it is.", report };
    }
    const weeks = mergeWeeks(stored?.weeks ?? [], report.weeks, report.generatedAt);

    await kv.put(ACTIVATION_FUNNEL_KV_KEY, JSON.stringify({ generatedAt: report.generatedAt, weeks } satisfies StoredActivationFunnel));
    return { ok: true, wrote: true, report };
  } catch (error) {
    return { ok: false, wrote: false, error: error instanceof Error ? error.message : String(error), report };
  }
};
