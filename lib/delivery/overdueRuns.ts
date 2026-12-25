/**
 * Tells the owner when a scheduled run stops running at all.
 *
 * A run that fails sends its own notice. One that never starts sends nothing, and `/api/health`
 * says "overdue" only to someone who asks. The coordinator's hourly alarm asks: it is its own
 * schedule, apart from the cron triggers, so it still runs when they stop
 * (`worker/ingestCoordinator.ts`).
 */
import { getWhetherKv, type KvNamespace } from "../runtime/kv";
import { sendOpsFailureNotice } from "./opsNotice";
import { readRunOutcomes } from "./runOutcomes";

const NOTICE_PREFIX = "ops:overdue-notice:";
/** Longer than a run record lasts, so one stopped run is one notice. */
const NOTICE_TTL_SECONDS = 30 * 24 * 60 * 60;

/** One notice per stopped run: the marker holds the last time it ran, and a run that comes back starts over. Never throws. */
export const noticeOverdueRuns = async ({
  kv = getWhetherKv(),
  now = new Date(),
  send = sendOpsFailureNotice,
}: { kv?: Pick<KvNamespace, "get" | "put"> | null; now?: Date; send?: typeof sendOpsFailureNotice } = {}): Promise<void> => {
  if (!kv) return;
  try {
    for (const { run, label, at, overdue } of await readRunOutcomes({ kv, now })) {
      if (!overdue || !at || (await kv.get(NOTICE_PREFIX + run)) === at) continue;
      const notice = await send({
        run: `${label} has not run since ${at.slice(0, 16).replace("T", " ")} UTC`,
        failures: [
          {
            step: "scheduled-run-overdue",
            error: `${label} is overdue. Check the Worker's Cron Triggers in Cloudflare (Workers, whether, Settings), and that the last deploy succeeded.`,
          },
        ],
      });
      if (notice.ok) await kv.put(NOTICE_PREFIX + run, at, { expirationTtl: NOTICE_TTL_SECONDS });
      else console.error("[ops] could not send the overdue notice", notice.error);
    }
  } catch (error) {
    console.error("[ops] could not check for overdue runs", error);
  }
};
