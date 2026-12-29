/**
 * What the site checks about its own upkeep once a week, so nobody has to remember to.
 *
 * Every scheduled step already reports when it fails. These ask about the work that can stop
 * without any step failing: a week whose pull request was never merged or never deployed, a
 * month-end that never arrived, and an access token about to expire. Each error is written for
 * the owner's inbox (`lib/delivery/opsNotice.ts`), so it says what to do. Run by the daily cron
 * on Tuesdays, and on Wednesdays for the brief, once two tries at it have had time to finish
 * (`worker/index.ts`).
 */
import { formatDateUTC } from "../formatters";
import { formatIsoWeekSlug, getIsoWeekInfo } from "../isoWeek";
import { getPublishedBriefs, type PublishedBrief } from "../report/brief/publishedBriefs";
import { readSetting } from "../runtime/settings";
import { monthEndsMissing } from "../summary/monthEndLag";
import { newestBundledMonthEnd } from "../summary/monthlyRegimeHistory";

type CheckResult = { ok: boolean; error?: string };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether this scheduled run should start the brief freeze. Monday's 14:00 run always does. Until
 * 2026-12-29 it was the only try, so an outage longer than its five hourly retries, or one failed
 * branch build, lost the week for good. Now every later night of the week starts it again while the
 * week is missing. Monday's own 02:00 run doesn't: that week is two hours old, and its brief is due
 * at 14:00.
 */
export const isBriefFreezeDue = ({
  isWeeklyRun,
  briefs,
  now,
}: { isWeeklyRun: boolean; briefs?: readonly Pick<PublishedBrief, "slug" | "recordDate">[]; now: Date }): boolean =>
  isWeeklyRun || (now.getUTCDay() !== 1 && !checkWeekPublished({ briefs, now }).ok);

/** That this week's brief is in the archive this deployment serves: published, merged and live. */
export const checkWeekPublished = ({
  briefs = getPublishedBriefs(),
  now = new Date(),
}: { briefs?: readonly Pick<PublishedBrief, "slug" | "recordDate">[]; now?: Date } = {}): CheckResult => {
  const missing = formatIsoWeekSlug(getIsoWeekInfo(now));
  if (briefs.some((brief) => brief.slug === missing)) return { ok: true };
  const newest = [...briefs].sort((left, right) => right.recordDate.localeCompare(left.recordDate))[0];
  return {
    ok: false,
    error: `${missing} isn't in the archive. The newest week there is ${newest ? `${newest.slug} (${formatDateUTC(newest.recordDate)})` : "none"}. Neither Monday's try nor Tuesday's published it. The site tries again every night until the week ends on Sunday, and leaves the week alone if you closed its pull request. If GitHub has an open pull request named "chore: freeze the ${missing} brief", its build didn't pass: Cloudflare has the log under Workers, whether, Builds. After Sunday the week stays missing, because we never fill weeks in later.`,
  };
};

/** That the month-end archive this deployment serves is not falling behind. */
export const checkMonthEndArchive = ({
  newestMonthEnd = newestBundledMonthEnd(),
  now = new Date(),
}: { newestMonthEnd?: string | null; now?: Date } = {}): CheckResult => {
  if (!newestMonthEnd) return { ok: false, error: "The month-end archive is empty." };
  const missing = monthEndsMissing(newestMonthEnd, now);
  if (missing === 0) return { ok: true };
  return {
    ok: false,
    error: `The month-end archive stops at ${formatDateUTC(newestMonthEnd)}, ${missing === 1 ? "one month" : `${missing} months`} behind. The daily rebuild should have caught up by now. Look for an open pull request on automation/regime-archive-rebuild, or a failed "whether-regime-history-refresh" run under Workflows in Cloudflare.`,
  };
};

/** Three Tuesdays' notice before the token stops working. */
const TOKEN_NOTICE_DAYS = 21;

/** GitHub names a fine-grained token's expiry on every response made with it; a token that never expires has no such header. */
const TOKEN_EXPIRY_HEADER = "github-authentication-token-expiration";

const RENEW_TOKEN =
  "Make a new one on GitHub (Settings, Developer settings, Fine-grained tokens) for zz-plant/whether only, with Contents and Pull requests set to read and write, then run: npx wrangler secret put GITHUB_TOKEN --name whether";

/**
 * That GitHub still accepts the token both data Workflows publish with, and will for three more
 * weeks. Without it no brief is archived, and a missed week is never filled in.
 */
export const checkGitHubToken = async ({
  token = readSetting("GITHUB_TOKEN"),
  repository = readSetting("GITHUB_REPOSITORY") ?? "zz-plant/whether",
  fetcher = fetch,
  now = new Date(),
}: { token?: string | null; repository?: string; fetcher?: typeof fetch; now?: Date } = {}): Promise<CheckResult> => {
  if (!token) return { ok: false, error: `The site has no GitHub token, so it can't publish. ${RENEW_TOKEN}` };
  const response = await fetcher(`https://api.github.com/repos/${repository}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "user-agent": "WhetherDataBot/1.0 (+https://whether.work)",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (response.status === 401) return { ok: false, error: `GitHub no longer accepts the site's token, so the site can't publish. ${RENEW_TOKEN}` };
  if (!response.ok) return { ok: false, error: `GitHub answered ${response.status} when asked about the site's token.` };

  const expiresAt = Date.parse(response.headers.get(TOKEN_EXPIRY_HEADER) ?? "");
  if (Number.isNaN(expiresAt) || expiresAt - now.getTime() > TOKEN_NOTICE_DAYS * DAY_MS) return { ok: true };
  return {
    ok: false,
    error: `The site's GitHub token expires ${formatDateUTC(new Date(expiresAt).toISOString())}. After that, no briefs get published. ${RENEW_TOKEN}`,
  };
};
