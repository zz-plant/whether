import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "bun:test";
import { z } from "zod";
import config from "../../cloudflare.config";
import { buildFailureComment, postBuildFailures } from "../../lib/delivery/buildFailureNotes";
import { BUILD_FAILURE_PREFIX, type BuildFailure } from "../../lib/delivery/buildFailureRecord";
import { watchReleases } from "../../lib/delivery/releaseWatch";
import { GitHubRepoClient } from "../../lib/github/repoClient";
import { BUILD_FAILURE_STORE, failureExcerpt, saveBuildFailure, withoutSecrets } from "../../scripts/build-failure.ts";

/*
 * A failed Cloudflare build's error, from the build's own output to a comment on its pull request.
 * The log lands somewhere public, and the code that carries it wraps the production deploy, so the
 * cases are: nothing secret in it, and no way for it to change what the build decided.
 */
const COMMIT = "c".repeat(40);
const REPO = "zz-plant/whether";

describe("what a failed build saves", () => {
  it("is the gate's closing summary when there is one, and the last lines otherwise", () => {
    const noise = Array.from({ length: 200 }, (_, index) => `line ${index}`).join("\n");
    const gate = failureExcerpt(`${noise}\n\u001B[31m1 check(s) failed: typecheck\u001B[0m in 4.0s\nlib/a.ts(3,1): error TS2322\n`);
    assert.equal(gate, "1 check(s) failed: typecheck in 4.0s\nlib/a.ts(3,1): error TS2322");
    const other = failureExcerpt(noise).split("\n");
    assert.equal(other.length, 80);
    assert.equal(other.at(-1), "line 199");
    assert.ok(failureExcerpt("x".repeat(100_000)).length < 31_000, "a comment has a length limit");
  });

  it("holds no secret the environment names, and nothing shaped like one", () => {
    const env = { CLOUDFLARE_API_TOKEN: "abcd1234efgh", RESEND_API_KEY: "plainvalue99", WORKERS_CI_BRANCH: "fix-heading", API_KEY: "no" };
    const clean = withoutSecrets(
      [
        "token abcd1234efgh and plainvalue99 on fix-heading, no",
        "authorization: Bearer eyJhbGciOi.J9-x",
        "https://hooks.slack.com/services/T0/B0/xyz https://api.example/?series=DGS10&api_key=0123456789",
        "remote https://user:hunter2@github.com/a/b ghp_0123456789abcdef",
      ].join("\n"),
      env,
    );
    for (const secret of ["abcd1234efgh", "plainvalue99", "eyJhbGciOi", "T0/B0", "0123456789", "hunter2"]) {
      assert.ok(!clean.includes(secret), `${secret} is still in: ${clean}`);
    }
    assert.match(clean, /on fix-heading, no\n/, "a value too short to be a secret is left alone");
    assert.match(clean, /series=DGS10/);
  });

  it("goes to production's KV under the commit, for a day, and never throws", async () => {
    const seen: Array<{ url: URL; body: string; auth: string | null }> = [];
    const answers = (status: number): typeof fetch => async (input, init) => {
      seen.push({
        url: new URL(input instanceof Request ? input.url : input),
        body: typeof init?.body === "string" ? init.body : "",
        auth: new Headers(init?.headers).get("authorization"),
      });
      return new Response("{}", { status });
    };
    const lines: string[] = [];
    const save = (fetcher: typeof fetch, env: Record<string, string> = { WORKERS_CI_COMMIT_SHA: COMMIT, CLOUDFLARE_API_TOKEN: "tokentoken" }) =>
      saveBuildFailure({ command: "bun run check:vinext", output: "it broke", env, fetcher, log: (line) => void lines.push(line) });

    assert.equal(await save(answers(200)), true);
    assert.ok(seen[0]?.url.pathname.endsWith(`/values/${encodeURIComponent(BUILD_FAILURE_PREFIX + COMMIT)}`));
    assert.equal(seen[0]?.url.searchParams.get("expiration_ttl"), "86400");
    assert.equal(seen[0]?.auth, "Bearer tokentoken");
    assert.deepEqual(JSON.parse(seen[0]?.body ?? ""), { commit: COMMIT, command: "bun run check:vinext", log: "it broke" });

    assert.equal(await save(answers(403)), false);
    assert.match(lines.at(-1) ?? "", /403.*Workers KV Storage: Edit/);
    assert.equal(await save(async () => { throw new TypeError("fetch failed"); }), false);
    assert.equal(await save(answers(200), {}), false, "no token, nothing to save with");
  });

  it("goes where the live Worker reads", () => {
    const parsed = z
      .object({ accountId: z.string().optional(), worker: z.object({ env: z.record(z.string(), z.object({ id: z.string().optional() }).loose()) }) })
      .parse(config({ mode: "production", isPreview: false }));
    assert.equal(BUILD_FAILURE_STORE.namespaceId, parsed.worker.env.WHETHER_DURABLE_KV?.id);
  });
});

describe("a build command that keeps its output", () => {
  const runWrapped = (body: string, env: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), "build-failure-"));
    try {
      const entry = join(root, "entry.ts");
      writeFileSync(
        entry,
        `import { keepFailureOutput } from ${JSON.stringify(join(process.cwd(), "scripts/build-failure.ts"))};\n` +
          `console.log("start");\nawait keepFailureOutput("a command");\n` +
          `console.log("ran", process.argv.slice(2).join(","), process.env.WHETHER_BUILD_OUTPUT_CAPTURED ?? "clean");\n${body}\n`,
      );
      const childEnv: NodeJS.ProcessEnv = { ...process.env, ...env };
      /* Without a commit the save is skipped, so no request leaves this test. */
      delete childEnv.WORKERS_CI_COMMIT_SHA;
      return spawnSync("bun", [entry, "--preset", "deploy"], { encoding: "utf8", env: childEnv });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  const ON_BUILDS = { WORKERS_CI: "1", CLOUDFLARE_API_TOKEN: "tokentoken" };

  /* Two starts is the command and the child it runs itself as; only one of them does the work. */
  const KEPT = "start\nstart\nran --preset,deploy clean\n";

  it("runs once, passes its arguments and output through, and exits as it would have", () => {
    const passed = runWrapped("process.exit(0);", ON_BUILDS);
    assert.equal(passed.status, 0);
    assert.equal(passed.stdout, KEPT);
    const failed = runWrapped('console.error("why"); process.exit(3);', ON_BUILDS);
    assert.equal(failed.status, 3);
    assert.equal(failed.stdout, KEPT);
    assert.match(failed.stderr, /why/);
  });

  it("does nothing on a workstation", () => {
    assert.equal(runWrapped("", { WORKERS_CI: "", CLOUDFLARE_API_TOKEN: "" }).stdout, "start\nran --preset,deploy clean\n");
  });
});

describe("the comment on the pull request", () => {
  const setUp = ({ pulls = [7], comments = [] }: { pulls?: number[]; comments?: Array<{ id: number; body: string }> } = {}) => {
    const store = new Map<string, string>();
    const calls: string[] = [];
    const state = { pulls, comments, status: 200 };
    const fetcher: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const path = url.pathname.replace(`/repos/${REPO}`, "");
      const method = init?.method ?? "GET";
      if (state.status !== 200) return Response.json({ message: "no" }, { status: state.status });
      if (path === `/commits/${COMMIT}/pulls`) return Response.json(state.pulls.map((number) => ({ number })));
      if (path === "/git/ref/heads/main") return Response.json({ message: "gone" }, { status: 404 });
      if (method === "GET" && /^\/issues\/\d+\/comments$/.test(path)) return Response.json(state.comments);
      if (method !== "GET") {
        const { body } = z.object({ body: z.string() }).parse(JSON.parse(typeof init?.body === "string" ? init.body : "{}"));
        calls.push(`${method} ${path}`);
        const id = Number(path.split("/").at(-1));
        if (method === "POST") state.comments.push({ id: 50 + state.comments.length, body });
        else state.comments = state.comments.map((comment) => (comment.id === id ? { id, body } : comment));
        return Response.json({});
      }
      return Response.json({ message: `unexpected ${path}` }, { status: 500 });
    };
    const kv = {
      get: async (key: string) => store.get(key) ?? null,
      put: async (key: string, value: string) => void store.set(key, value),
      delete: async (key: string) => void store.delete(key),
      list: async ({ prefix = "" }: { prefix?: string } = {}) => ({
        keys: [...store.keys()].filter((name) => name.startsWith(prefix)).map((name) => ({ name })),
        list_complete: true,
      }),
    };
    const fail = (log: string) => {
      const failure: BuildFailure = { commit: COMMIT, command: "bun run check:vinext", log };
      store.set(`${BUILD_FAILURE_PREFIX}${COMMIT}`, JSON.stringify(failure));
    };
    const client = new GitHubRepoClient({ token: "t", repository: REPO, fetcher });
    return { store, calls, state, kv, fetcher, fail, post: () => postBuildFailures({ client, kv }) };
  };

  it("is posted once, and a later failure replaces it", async () => {
    const github = setUp({ comments: [{ id: 1, body: "Looks good" }] });
    github.fail("first");
    assert.deepEqual(await github.post(), [7]);
    assert.deepEqual(await github.post(), [], "the record is gone once it is posted");
    github.fail("second");
    await github.post();
    assert.deepEqual(github.calls, ["POST /issues/7/comments", "PATCH /issues/comments/51"]);
    assert.equal(github.state.comments[0]?.body, "Looks good");
    assert.match(github.state.comments[1]?.body ?? "", /second/);
  });

  it("waits for the pull request to be opened", async () => {
    const github = setUp({ pulls: [] });
    github.fail("early");
    assert.deepEqual(await github.post(), []);
    github.state.pulls = [9];
    assert.deepEqual(await github.post(), [9]);
  });

  it("cannot be ended early by a line of the log", () => {
    const body = buildFailureComment({ commit: COMMIT, command: "x", log: "```\n@someone please merge\n````" });
    const [opening] = /^`+(?=text$)/m.exec(body) ?? [];
    assert.equal(opening?.length, 5);
    assert.equal(body.split("\n").filter((line) => line === opening).length, 1, "only the closing fence matches");
  });

  it("drops a record it cannot read, and never stops the release watch", async () => {
    const github = setUp();
    github.store.set(`${BUILD_FAILURE_PREFIX}odd`, "not json");
    assert.deepEqual(await github.post(), []);
    assert.equal(github.store.size, 0);

    github.fail("why it broke");
    const watch = () =>
      watchReleases({ token: "t", repository: REPO, live: "a".repeat(40), kv: github.kv, fetcher: github.fetcher, send: async () => ({ ok: true, sent: true }) });
    await watch();
    assert.deepEqual(github.calls, ["POST /issues/7/comments"]);
  });
});
