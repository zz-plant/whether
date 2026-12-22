/**
 * When a pull request its owner marked "routine" may merge itself.
 *
 * The repository is public, so every condition is read from GitHub's own record at the moment
 * of the merge, and all of them must hold:
 *
 * - The owner put the label on. Whoever set it last counts, not whether it is there.
 * - Nothing was pushed after that, by GitHub's receipt of the push, not the commit's own date.
 *   A later push needs the label taken off and put on again.
 * - It comes from a branch of this repository, not a fork, and still goes where it did.
 * - It changes only pages, wording, styles, docs and tests (`routinePaths.ts`).
 * - Cloudflare's build of that exact commit passed: the whole test suite and a trial upload.
 * - The release before it is live and healthy, so one merge is judged at a time.
 *
 * The merge is pinned to the commit that was judged, so GitHub refuses it if one lands between.
 */
import { judgeBranchBuild } from "./dataPullRequestMerge";
import { GitHubApiError, type GitHubOpenPullRequest, type GitHubRepoClient } from "./repoClient";
import { pathsNeedingReview } from "./routinePaths";

export const ROUTINE_LABEL = "routine";

type RoutineVerdict =
  | { state: "merge" }
  /** Nothing is wrong; ask again on the next run. */
  | { state: "wait" }
  /** The owner should know why it is still open. */
  | { state: "refuse"; reason: string };

const refuse = (reason: string): RoutineVerdict => ({ state: "refuse", reason });

const RELABEL = `If it is still right, take the "${ROUTINE_LABEL}" label off and put it back on.`;

const listed = (paths: string[]) =>
  paths.length > 3 ? `${paths.slice(0, 3).join(", ")} and ${paths.length - 3} more` : paths.join(", ");

export const judgeRoutinePullRequest = async (
  client: GitHubRepoClient,
  pullRequest: GitHubOpenPullRequest,
): Promise<RoutineVerdict> => {
  if (pullRequest.draft) return { state: "wait" };
  if (pullRequest.headRepository !== client.repository) return refuse("It comes from a fork, so a person has to merge it.");

  const events = await client.listIssueEvents(pullRequest.number);
  if (!events) return refuse("It has more history than the site can read, so a person has to merge it.");
  const markIndex = events.findLastIndex((entry) => entry.event === "labeled" && entry.label === ROUTINE_LABEL);
  const mark = events[markIndex];
  /* The label is on and its event has not reached the events list yet. */
  if (!mark) return { state: "wait" };
  const [owner] = client.repository.split("/");
  if (mark.actor !== owner || mark.viaApp) {
    return refuse(`The "${ROUTINE_LABEL}" label was put on by ${mark.viaApp ? "an app" : (mark.actor ?? "someone else")}. Only ${owner} can mark a pull request routine.`);
  }
  if (events.slice(markIndex).some((entry) => entry.event === "base_ref_changed")) {
    return refuse(`It was pointed at a different branch after you marked it. ${RELABEL}`);
  }

  const push = await client.getLatestPush(pullRequest.headBranch);
  if (!push || push.sha !== pullRequest.headSha) return { state: "wait" };
  /* Strictly before: GitHub records whole seconds, and a tie could be either order. */
  if (!(Date.parse(push.at) < Date.parse(mark.at))) return refuse(`Something was pushed after you marked it. ${RELABEL}`);

  const paths = await client.listTouchedPaths(pullRequest.number);
  if (!paths) return refuse("It changes 100 files or more, so a person has to merge it.");
  const held = pathsNeedingReview(paths);
  if (paths.length === 0 || held.length > 0) {
    return refuse(paths.length === 0 ? "It changes nothing." : `It changes ${listed(held)}, which always needs you to merge it.`);
  }

  const build = judgeBranchBuild(await client.listCheckRuns(pullRequest.headSha));
  if (build.state === "pending") return { state: "wait" };
  if (build.state === "failed") {
    return refuse(`Cloudflare's build of it ended "${build.conclusion}". It merges once a retry in Cloudflare passes; if a test failed, it needs a fix.`);
  }
  return { state: "merge" };
};

/** Merges it at the commit that was judged. A commit that landed since is judged on the next run. */
export const mergeRoutinePullRequest = async (
  client: GitHubRepoClient,
  { number, title, headSha }: GitHubOpenPullRequest,
): Promise<RoutineVerdict> => {
  try {
    await client.mergePullRequest(number, { sha: headSha, title: `${title} (#${number})` });
    return { state: "merge" };
  } catch (error) {
    if (!(error instanceof GitHubApiError)) throw error;
    if (error.status === 409) return { state: "wait" };
    if (error.status === 405) return refuse("GitHub cannot merge it as it stands, usually because it conflicts with main.");
    throw error;
  }
};
