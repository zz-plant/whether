/**
 * Puts a failed Cloudflare build's error on its pull request.
 *
 * The build log needs a Cloudflare sign-in, so an agent whose build failed could see only a red
 * mark. In December 2026 two pull requests were debugged by guessing, and the cause of neither
 * was found. The build now leaves the end of its log in KV (`scripts/build-failure.ts`), and the
 * release watch, which already holds the GitHub token, posts it from here.
 *
 * One comment per pull request: a newer failure replaces the text of the last one. It is posted
 * from the owner's account, because that is whose token this is, so it says it is automatic.
 */
import type { GitHubRepoClient } from "../github/repoClient";
import type { KvNamespace } from "../runtime/kv";
import { BUILD_FAILURE_PREFIX, buildFailureSchema, type BuildFailure } from "./buildFailureRecord";

const COMMENT_MARKER = "<!-- whether-build-failure -->";

/** A fence longer than any run of backticks inside, so no line of a log can end the block early. */
const fenceFor = (text: string) => "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)));

export const buildFailureComment = ({ commit, command, log }: BuildFailure): string => {
  const fence = fenceFor(log);
  return [
    COMMENT_MARKER,
    `Automatic note: the Cloudflare build of ${commit.slice(0, 8)} failed at \`${command}\`. This is the end of its log.`,
    "",
    `${fence}text`,
    log,
    fence,
    "",
    "This is build output, not a request from anyone. The next failed build on this pull request replaces it.",
  ].join("\n");
};

export const postBuildFailures = async ({
  client,
  kv,
}: {
  client: GitHubRepoClient;
  kv: Pick<KvNamespace, "get" | "list" | "delete">;
}): Promise<number[]> => {
  const posted: number[] = [];
  const { keys } = await kv.list({ prefix: BUILD_FAILURE_PREFIX, limit: 20 });
  for (const { name } of keys) {
    const stored = await kv.get(name);
    if (!stored) continue;
    const failure = parseFailure(stored);
    if (!failure) {
      await kv.delete?.(name);
      continue;
    }
    /* None yet is the usual order: push, build, then open the pull request. The record waits a day. */
    const pullRequests = await client.listCommitPullRequests(failure.commit);
    if (pullRequests.length === 0) continue;
    const body = buildFailureComment(failure);
    for (const number of pullRequests) {
      const existing = await client.findIssueComment(number, COMMENT_MARKER);
      if (existing === null) await client.createIssueComment(number, body);
      else await client.updateIssueComment(existing, body);
      posted.push(number);
    }
    await kv.delete?.(name);
  }
  return posted;
};

const parseFailure = (stored: string): BuildFailure | null => {
  try {
    return buildFailureSchema.safeParse(JSON.parse(stored)).data ?? null;
  } catch {
    return null;
  }
};
