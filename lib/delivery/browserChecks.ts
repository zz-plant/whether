/**
 * Tells the owner when a page breaks in Safari.
 *
 * Every other look at a rendered page here is Chromium's. Two checks outside this Worker open the
 * main pages in Apple's browser and leave a report in the private backup bucket: WebKit, the
 * engine under Safari, in a Cloudflare container each week, and Safari itself on the owner's Mac
 * when that is set up (`upkeep/browser-check/README.md`). The daily run reads what they left, so
 * neither needs an address, a mail key or GitHub Actions, and the site runs the same without them.
 *
 * Each report is mailed about once. So is a check that stops reporting. The Cloudflare check is set
 * up, so no report at all means its first run failed. The Mac's is optional, so there it means nothing.
 */
import { z } from "zod";
import { getBackupBucket, type BackupBucket } from "../backup/savedDataBackup";
import { formatDateUTC } from "../formatters";
import { getWhetherKv, parseStoredJson, type KvNamespace } from "../runtime/kv";

const DAY_MS = 24 * 60 * 60 * 1000;

const CHECKS = [
  {
    name: "webkit",
    label: "The WebKit check on Cloudflare",
    /** Weekly, so nine days is one missed run and a day over. */
    staleAfterDays: 9,
    isSetUp: true,
    whenStale: "Open the whether-browser-check Worker in Cloudflare and read the log of its last scheduled run.",
  },
  {
    name: "safari",
    label: "The Safari check on your Mac",
    /** A Mac can be shut for a holiday. Three weeks is longer than that usually lasts. */
    staleAfterDays: 21,
    isSetUp: false,
    whenStale: "If you retired that Mac or the check, ignore this: it is said once. If not, run it again with the command in upkeep/browser-check/README.md.",
  },
] as const;

const ReportSchema = z.object({
  browser: z.string(),
  finishedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  checked: z.number(),
  problems: z.array(z.object({ page: z.string(), size: z.string(), what: z.string() })),
  error: z.string().optional(),
});
type Report = z.infer<typeof ReportSchema>;

const NOTICE_PREFIX = "ops:browser-check:";
/** Longer than either check may stay silent, so an old report is not news twice. */
const NOTICE_TTL_SECONDS = 180 * 24 * 60 * 60;
/** The notice is cut at 600 characters, and three examples are enough to find the fault. */
const PROBLEMS_SHOWN = 3;

const describeProblems = (report: Report): string => {
  const shown = report.problems.slice(0, PROBLEMS_SHOWN).map(({ page, size, what }) => `${page} on a ${size} ${what}`);
  const more = report.problems.length - shown.length;
  return `${report.browser} found ${report.problems.length === 1 ? "a problem" : `${report.problems.length} problems`}: ${shown.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`;
};

/** A check can find a broken page and still have trouble of its own, like a backup the Mac could not fetch. */
const describeReport = (label: string, report: Report): string | null =>
  [
    ...(report.problems.length > 0 ? [describeProblems(report)] : []),
    ...(report.error ? [`${label} had trouble: ${report.error}`] : []),
  ].join(" ") || null;

/** Reads the newest report from each check. Not ok when there is something the owner has not been told. */
export const readBrowserChecks = async ({
  bucket = getBackupBucket(),
  kv = getWhetherKv(),
  now = new Date(),
}: {
  bucket?: Pick<BackupBucket, "get"> | null;
  kv?: Pick<KvNamespace, "get" | "put"> | null;
  now?: Date;
} = {}): Promise<{ ok: boolean; error?: string }> => {
  if (!bucket || !kv) return { ok: true };
  const news: string[] = [];
  for (const { name, label, staleAfterDays, isSetUp, whenStale } of CHECKS) {
    const text = await (await bucket.get(`browser-checks/${name}.json`))?.text();
    if (text === undefined && !isSetUp) continue;
    const report = text === undefined ? null : parseStoredJson(text, ReportSchema);
    const isStale = report !== null && now.getTime() - Date.parse(report.finishedAt) > staleAfterDays * DAY_MS;
    const message =
      text === undefined
        ? `${label} has not left a report. ${whenStale}`
        : !report
          ? `${label} left a report the site can't read.`
          : isStale
            ? `${label} last reported on ${formatDateUTC(report.finishedAt)}. ${whenStale}`
            : describeReport(label, report);
    if (!message) continue;
    const marker = `${report?.finishedAt ?? (text === undefined ? "missing" : "unreadable")}${isStale ? ":stale" : ""}`;
    if ((await kv.get(NOTICE_PREFIX + name)) === marker) continue;
    news.push(message);
    await kv.put(NOTICE_PREFIX + name, marker, { expirationTtl: NOTICE_TTL_SECONDS });
  }
  return news.length === 0 ? { ok: true } : { ok: false, error: news.join(" ") };
};
