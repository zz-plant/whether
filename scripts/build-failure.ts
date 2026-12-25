/**
 * Keeps the end of a failed Workers Builds log where an agent can read it.
 *
 * Runs a build command as a child of itself, passes its output straight through, and when it
 * fails saves the last of that output to production KV. The Worker's ten-minute release watch
 * then posts it on the pull request (`lib/delivery/buildFailureNotes.ts`). The build has no
 * GitHub token and should not have one: it runs whatever a branch says.
 *
 * Only on Workers Builds, only with the token the build deploys with, and never able to change
 * the build's own result: a save that fails prints one line and the exit code stands.
 * Not covered: a failed `bun install`, which happens before any of this repository's code runs.
 */
import { spawn } from "node:child_process";
import { stripVTControlCharacters } from "node:util";

import { BUILD_FAILURE_PREFIX, BUILD_FAILURE_TTL_SECONDS, type BuildFailure } from "../lib/delivery/buildFailureRecord.ts";

/** Production's KV, for a branch build too: the live Worker is the one that reads it. */
export const BUILD_FAILURE_STORE = {
  accountId: "df6ed8218af41dca3279a09ccc58e5f5",
  namespaceId: "cb5c7f5947e94592b4127aa25fa8541d",
} as const;

const CAPTURED = "WHETHER_BUILD_OUTPUT_CAPTURED";
/** `run-checks.mjs` closes a failed gate with this line, then each failure again: start there. */
const FAILURE_SUMMARY = /^\d+ check\(s\) failed: /;
const TAIL_LINES = 80;
/** GitHub refuses a comment past 65,536 characters. */
const MAX_LOG_CHARACTERS = 30_000;
const KEPT_CHARACTERS = 400_000;
const SAVE_TIMEOUT_MS = 10_000;

const SECRET_NAME = /TOKEN|SECRET|KEY|PASSWORD|PASSWD|WEBHOOK|CREDENTIAL|AUTH|DSN|SALT/i;
const SECRET_SHAPES = [
  /\b(?:gh[pousr]_|github_pat_|sk[-_]|re_|xox[a-z]-|AKIA)[\w-]{10,}/g,
  /(?<=\b(?:Bearer|Basic) )[\w.~+/=-]{8,}/gi,
  /(?<=[?&](?:api_?key|access_token|token|key|secret|sig(?:nature)?)=)[^&\s"']+/gi,
  /(?<=hooks\.slack\.com\/)[\w/-]+/g,
  /(?<=:\/\/)[^/\s:@]+:[^/\s@]+(?=@)/g,
];

/** The pull request is public, so anything the build's environment calls a secret goes, and anything shaped like one. */
export const withoutSecrets = (text: string, env: Record<string, string | undefined>): string => {
  const values = Object.entries(env)
    .flatMap(([name, value]) => (value && value.length >= 8 && SECRET_NAME.test(name) ? [value] : []))
    .sort((a, b) => b.length - a.length);
  const named = values.reduce((kept, value) => kept.replaceAll(value, "[hidden]"), text);
  return SECRET_SHAPES.reduce((kept, shape) => kept.replace(shape, "[hidden]"), named);
};

/** The part of a failed run worth reading: from the gate's own summary, or else the last lines. */
export const failureExcerpt = (output: string): string => {
  const lines = stripVTControlCharacters(output).trimEnd().split(/\r?\n/);
  const summary = lines.findLastIndex((line) => FAILURE_SUMMARY.test(line));
  const excerpt = (summary === -1 ? lines.slice(-TAIL_LINES) : lines.slice(summary)).join("\n");
  return excerpt.length > MAX_LOG_CHARACTERS ? `…\n${excerpt.slice(-MAX_LOG_CHARACTERS)}` : excerpt;
};

export const saveBuildFailure = async ({
  command,
  output,
  env,
  fetcher = fetch,
  log = console.error,
}: {
  command: string;
  output: string;
  env: Record<string, string | undefined>;
  fetcher?: typeof fetch;
  log?: (line: string) => void;
}): Promise<boolean> => {
  const commit = env.WORKERS_CI_COMMIT_SHA;
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!commit || !token) return false;
  const failure: BuildFailure = { commit, command, log: withoutSecrets(failureExcerpt(output), env) };
  const { accountId, namespaceId } = BUILD_FAILURE_STORE;
  const url =
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/storage/kv/namespaces/${namespaceId}` +
    `/values/${encodeURIComponent(`${BUILD_FAILURE_PREFIX}${commit}`)}?expiration_ttl=${BUILD_FAILURE_TTL_SECONDS}`;
  try {
    const response = await fetcher(url, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "text/plain" },
      body: JSON.stringify(failure),
      signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
    });
    log(
      response.ok
        ? "[build-failure] saved the end of this log; it goes on the pull request within ten minutes."
        : `[build-failure] could not save this log for the pull request: Cloudflare answered ${response.status}. The build token needs Workers KV Storage: Edit.`,
    );
    return response.ok;
  } catch (error) {
    log(`[build-failure] could not save this log for the pull request: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
};

/**
 * Call first thing in a build command's entry point. On Workers Builds it runs the same command
 * again as a child, with the output kept, and exits with the child's code; it never returns.
 * Anywhere else, and inside that child, it does nothing.
 */
export const keepFailureOutput = async (command: string): Promise<void> => {
  const { env } = process;
  const isCaptured = env[CAPTURED] === "1";
  /* For this process alone: what it starts, the suite included, runs as if nothing were kept. */
  delete env[CAPTURED];
  if (isCaptured || env.WORKERS_CI !== "1" || !env.CLOUDFLARE_API_TOKEN) return;

  const child = spawn(process.execPath, [...process.execArgv, ...process.argv.slice(1)], {
    env: { ...env, [CAPTURED]: "1" },
    stdio: ["inherit", "pipe", "pipe"],
  });
  let output = "";
  const pass = (stream: NodeJS.ReadableStream, sink: NodeJS.WriteStream) =>
    stream.on("data", (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-KEPT_CHARACTERS);
      sink.write(chunk);
    });
  pass(child.stdout, process.stdout);
  pass(child.stderr, process.stderr);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));

  const code = await new Promise<number>((resolve) => {
    child.on("error", (error) => {
      console.error(error.message);
      resolve(1);
    });
    /* `close` waits for every process holding the pipe. One left running must not hold the build. */
    child.on("exit", (status) => {
      const done = () => resolve(status ?? 1);
      child.on("close", done);
      setTimeout(done, 5_000).unref();
    });
  });
  if (code !== 0) await saveBuildFailure({ command, output, env });
  process.exit(code);
};
