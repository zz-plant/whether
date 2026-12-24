/**
 * Watches what reaches production, every ten minutes, from the Worker's own cron.
 *
 * It also puts a failed build's error on its pull request (`./buildFailureNotes`), and has two
 * jobs that need the same three facts (the newest commit on `main`, whether Cloudflare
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
import { postBuildFailures } from "./buildFailureNotes";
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
  kv?: Pick<KvNamespace, "get" | "put" | "list" | "delete"> | null;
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
  /* A note on a pull request is worth less than knowing whether the site is live. */
  await postBuildFailures({ client, kv }).catch((error: unknown) => {
    console.error("[release-watch] could not post a build failure", error);
  });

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
          ? "This release is live, but a main page stopped working and the site didn't roll back on its own. In Cloudflare, open Workers, whether, Deployments, and roll back. Then fix or revert the change on GitHub."
          : "This release isn't live. Either its build or tests failed, or a main page stopped working and the site rolled back. Readers are seeing the previous version, and nothing else can go out until this does, including the weekly brief. The log is in Cloudflare under Workers, whether, Builds. If the change looks fine there, press Retry build. If not, fix or revert it on GitHub.",
      });
    } else if (now.getTime() - Date.parse(commit.committedAt) > RELEASE_OVERDUE_MS) {
      await notify({
        ...release,
        error: `This change was merged more than two hours ago and ${isLive ? "Cloudflare never finished its build" : "still isn't live"}. Check Workers, whether, Builds in Cloudflare.`,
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
        error: `You marked it routine, but it's still open. ${verdict.reason}`,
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
