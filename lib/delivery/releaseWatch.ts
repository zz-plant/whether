/**
 * Watches what reaches production, every ten minutes, from the Worker's own cron.
 *
 * Two jobs that need the same three facts (the newest commit on `main`, whether Cloudflare
 * released it, and which commit is running): tell the owner once when a release did not go
 * live or went live broken, and merge a pull request they marked routine
 * (`lib/github/routineMerge.ts`), one at a time and only on top of a healthy release.
 *
 * The page check itself runs at the end of the release, in Cloudflare's build
 * (`scripts/release-check.ts`). It works when the new version cannot run at all, which nothing
 * in this file could.
 */
import { judgeBranchBuild } from "../github/dataPullRequestMerge";
import { GitHubRepoClient } from "../github/repoClient";
import { judgeRoutinePullRequest, mergeRoutinePullRequest, ROUTINE_LABEL } from "../github/routineMerge";
import { getWhetherKv, type KvNamespace } from "../runtime/kv";
import { readSetting } from "../runtime/settings";
import { getBuildCommit } from "../runtime/versionMetadata";
import { sendOpsFailureNotice } from "./opsNotice";

/** The cron that runs this (`cloudflare.config.ts`), told apart from the daily and weekly runs in `worker/index.ts`. */
export const RELEASE_WATCH_CRON = "*/10 * * * *";

const DEFAULT_GITHUB_REPOSITORY = "zz-plant/whether";
const NOTICE_TTL_SECONDS = 30 * 24 * 60 * 60;

/** A release takes about five minutes and can queue behind others; past this it is stuck. */
const RELEASE_OVERDUE_MS = 2 * 60 * 60 * 1000;

type Notice = { key: string; run: string; step: string; error: string };

type ReleaseWatchResult = { released: boolean; merged: number | null; notices: string[] };

export const watchReleases = async ({
  token = readSetting("GITHUB_TOKEN"),
  repository = readSetting("GITHUB_REPOSITORY") ?? DEFAULT_GITHUB_REPOSITORY,
  live = getBuildCommit(),
  kv = getWhetherKv(),
  fetcher = fetch,
  send = sendOpsFailureNotice,
  now = new Date(),
}: {
  token?: string | null;
  repository?: string;
  live?: string | null;
  kv?: Pick<KvNamespace, "get" | "put"> | null;
  fetcher?: typeof fetch;
  send?: typeof sendOpsFailureNotice;
  now?: Date;
} = {}): Promise<ReleaseWatchResult> => {
  const result: ReleaseWatchResult = { released: false, merged: null, notices: [] };
  /* No token is the Tuesday check's to report, no commit means a build from an uncommitted
     tree, and without somewhere to remember a notice this would send one every ten minutes. */
  if (!token || !live || !kv) return result;

  const notify = async ({ key, run, step, error }: Notice) => {
    const marker = `ops:release-notice:${key}`;
    if (await kv.get(marker)) return;
    const notice = await send({ run, failures: [{ step, error }] });
    if (!notice.ok) {
      console.error("[release-watch] could not send a notice", notice.error);
      return;
    }
    await kv.put(marker, now.toISOString(), { expirationTtl: NOTICE_TTL_SECONDS });
    result.notices.push(key);
  };

  const client = new GitHubRepoClient({ token, repository, fetcher });
  const newest = await client.getBranchHeadSha("main");
  if (!newest) return result;
  const isLive = newest.startsWith(live);
  const build = judgeBranchBuild(await client.listCheckRuns(newest));
  result.released = isLive && build.state === "passed";

  if (!result.released) {
    const commit = await client.getCommit(newest);
    const title = commit.message.split("\n")[0] ?? newest;
    const release = { key: newest, run: `Release of "${title}"`, step: "release" };
    if (build.state === "failed") {
      await notify({
        ...release,
        error: isLive
          ? "This release is live, but a main page stopped working and the site did not go back to the version before it. In Cloudflare, open Workers, whether, Deployments, and roll back; then fix or revert the change on GitHub."
          : "This release is not live: its build or tests failed, or a main page stopped working and the site went back. Readers see the version before it, and nothing else, including the weekly brief, is released until this one is. The log is in Cloudflare under Workers, whether, Builds. If it shows nothing wrong with the change, press Retry build there; otherwise fix or revert the change on GitHub.",
      });
    } else if (now.getTime() - Date.parse(commit.committedAt) > RELEASE_OVERDUE_MS) {
      await notify({
        ...release,
        error: `This change was merged more than two hours ago and ${isLive ? "Cloudflare never finished its build" : "is still not live"}. Check Workers, whether, Builds in Cloudflare.`,
      });
    }
    return result;
  }

  const marked = (await client.listOpenPullRequests("main")).filter((pullRequest) => pullRequest.labels.includes(ROUTINE_LABEL));
  for (const pullRequest of marked) {
    let verdict = await judgeRoutinePullRequest(client, pullRequest);
    if (verdict.state === "merge") verdict = await mergeRoutinePullRequest(client, pullRequest);
    if (verdict.state === "refuse") {
      await notify({
        key: `routine:${pullRequest.number}:${pullRequest.headSha}`,
        run: `Pull request ${pullRequest.number}, "${pullRequest.title}"`,
        step: "routine-merge",
        error: `You marked it routine, and it is still open. ${verdict.reason}`,
      });
    }
    /* One at a time: the next waits until this one is live and its pages have been checked. */
    if (verdict.state === "merge") {
      result.merged = pullRequest.number;
      break;
    }
  }
  return result;
};
