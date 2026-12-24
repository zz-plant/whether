import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { watchReleases } from "../../../lib/delivery/releaseWatch";
import { pathsNeedingReview } from "../../../lib/github/routinePaths";

/*
 * The repository is public and this merges to production with nobody watching, so each case is
 * one way a change its owner did not approve could land. The fake answers as GitHub does.
 */
const REPO = "zz-plant/whether";
const MAIN = "a".repeat(40);
const HEAD = "b".repeat(40);
const BUILD = "cloudflare-workers-and-pages";
const NOW = new Date("2026-12-22T21:00:00Z");

const label = (at: string, over: Record<string, unknown> = {}) => ({
  id: 1, event: "labeled", created_at: at, actor: { login: "zz-plant" }, label: { name: "routine" }, performed_via_github_app: null, ...over,
});
const build = (conclusion: string | null) => [
  { name: "Workers Builds: whether", status: conclusion ? "completed" : "in_progress", conclusion, app: { slug: BUILD } },
];

type State = {
  pulls: Array<{
    number: number;
    html_url: string;
    title: string;
    draft: boolean;
    labels: Array<{ name: string }>;
    head: { sha: string; ref: string; repo: { full_name: string } };
  }>;
  events: Array<Record<string, unknown>>;
  push: { after: string; timestamp: string };
  files: Array<{ filename: string; previous_filename?: string }>;
  builds: Record<string, ReturnType<typeof build>>;
  mergedAt: string;
  mergeStatus: number;
};

const github = (): State => {
  const pull = {
    number: 7, html_url: `https://github.com/${REPO}/pull/7`, title: "Fix a heading", draft: false,
    labels: [{ name: "routine" }], head: { sha: HEAD, ref: "fix-heading", repo: { full_name: REPO } },
  };
  return {
    pulls: [pull],
    events: [label("2026-12-22T20:00:00Z")],
    push: { after: HEAD, timestamp: "2026-12-22T19:00:00Z" },
    files: [{ filename: "app/operate/page.tsx" }],
    builds: { [MAIN]: build("success"), [HEAD]: build("success") },
    mergedAt: "2026-12-22T18:00:00Z",
    mergeStatus: 200,
  };
};

const run = async (change: (state: State) => void = () => {}, { live = MAIN, runs = 1, between }: { live?: string; runs?: number; between?: (state: State) => void } = {}) => {
  const state = github();
  change(state);
  const merges: Array<Record<string, unknown>> = [];
  const mail: Array<{ run: string; error: string }> = [];
  const store = new Map<string, string>();
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const path = url.pathname.replace(`/repos/${REPO}`, "");
    if (init?.method === "PUT" && path.endsWith("/merge")) {
      if (state.mergeStatus === 200) merges.push({ path, ...JSON.parse(typeof init.body === "string" ? init.body : "{}") });
      return Response.json({ message: "no" }, { status: state.mergeStatus });
    }
    if (path === "/git/ref/heads/main") return Response.json({ object: { sha: MAIN } });
    if (path === `/git/commits/${MAIN}`) return Response.json({ message: "Newest change (#6)\n\nbody", committer: { date: state.mergedAt } });
    if (path === "/pulls") {
      assert.equal(url.searchParams.get("base"), "main");
      return Response.json(state.pulls);
    }
    if (path === "/activity") {
      assert.equal(url.searchParams.get("ref"), "refs/heads/fix-heading");
      return Response.json([state.push]);
    }
    if (/^\/issues\/\d+\/events$/.test(path)) return Response.json(state.events);
    if (/^\/pulls\/\d+\/files$/.test(path)) return Response.json(state.files);
    const commit = /^\/commits\/(\w+)\/check-runs$/.exec(path)?.[1];
    if (commit) return Response.json({ check_runs: state.builds[commit] ?? [] });
    return Response.json({ message: `unexpected ${path}` }, { status: 500 });
  };
  for (let count = 0; count < runs; count += 1) {
    if (count > 0) between?.(state);
    await watchReleases({
      token: "t", repository: REPO, live, fetcher, now: NOW,
      kv: {
        get: async (key) => store.get(key) ?? null,
        put: async (key, value) => void store.set(key, value),
        list: async () => ({ keys: [], list_complete: true }),
      },
      send: async ({ run: about, failures }) => {
        mail.push({ run: about, error: failures[0]?.error ?? "" });
        return { ok: true, sent: true };
      },
    });
  }
  return { merges, mail };
};

const refused = async (change: (state: State) => void, reason: RegExp) => {
  const { merges, mail } = await run(change, { runs: 3 });
  assert.deepEqual(merges, []);
  assert.equal(mail.length, 1, "one email, however often it is asked");
  assert.match(mail[0]?.run ?? "", /Pull request 7, "Fix a heading"/);
  assert.match(mail[0]?.error ?? "", reason);
};

const waits = async (change: (state: State) => void) => assert.deepEqual(await run(change), { merges: [], mail: [] });

describe("a pull request marked routine", () => {
  it("merges at the commit that was judged, once its build passed", async () => {
    const { merges, mail } = await run();
    assert.deepEqual(merges, [{ path: "/pulls/7/merge", sha: HEAD, merge_method: "squash", commit_title: "Fix a heading (#7)" }]);
    assert.deepEqual(mail, []);
  });

  it("does nothing without the label", async () => {
    await waits((state) => { state.pulls[0]!.labels = [{ name: "enhancement" }]; });
  });

  it("refuses a label anyone but the owner put on, even after the owner had", async () => {
    await refused((state) => { state.events = [label("2026-12-22T20:00:00Z", { actor: { login: "someone" } })]; }, /put on by someone\. Only zz-plant/);
    await refused((state) => { state.events.push(label("2026-12-22T20:30:00Z", { id: 2, actor: { login: "someone" } })); }, /put on by someone/);
    await refused((state) => { state.events = [label("2026-12-22T20:00:00Z", { performed_via_github_app: { slug: "bot" } })]; }, /put on by an app/);
  });

  it("refuses a push after the label, and one in the same second", async () => {
    for (const timestamp of ["2026-12-22T20:00:00Z", "2026-12-22T20:05:00Z"]) {
      await refused((state) => { state.push.timestamp = timestamp; }, /pushed after you marked it/);
    }
  });

  it("merges after the owner marks the newer commit again", async () => {
    const { merges } = await run((state) => {
      state.push.timestamp = "2026-12-22T20:05:00Z";
      state.events.push(label("2026-12-22T20:10:00Z", { id: 3 }));
    });
    assert.equal(merges.length, 1);
  });

  it("refuses a change of target branch after the label", async () => {
    await refused((state) => { state.events.push({ id: 4, event: "base_ref_changed", created_at: "2026-12-22T20:10:00Z", actor: { login: "zz-plant" } }); }, /different branch/);
  });

  it("refuses a fork", async () => {
    await refused((state) => { state.pulls[0]!.head.repo.full_name = "someone/whether"; }, /fork/);
  });

  it("refuses any path a person has to read, including the old name of a moved file", async () => {
    await refused((state) => { state.files.push({ filename: "data/published_briefs.json" }); }, /published_briefs\.json, which always needs you/);
    await refused((state) => { state.files.push({ filename: "docs/notes.md", previous_filename: "lib/thresholds.ts" }); }, /lib\/thresholds\.ts/);
    await refused((state) => { state.files = Array.from({ length: 100 }, (_, index) => ({ filename: `docs/${index}.md` })); }, /100 files/);
  });

  it("refuses a failed build and a conflict", async () => {
    await refused((state) => { state.builds[HEAD] = build("failure"); }, /build of it ended "failure"/);
    await refused((state) => { state.mergeStatus = 405; }, /conflicts with main/);
  });

  it("merges after a failed build is retried and passes, though it already said why it had not", async () => {
    const { merges, mail } = await run((state) => { state.builds[HEAD] = build("failure"); }, { runs: 2, between: (state) => { state.builds[HEAD] = build("success"); } });
    assert.equal(merges.length, 1);
    assert.equal(mail.length, 1);
  });

  it("waits, without an email, for a build, a draft, a push GitHub has not listed, or a moved head", async () => {
    await waits((state) => { state.builds[HEAD] = build(null); });
    await waits((state) => { state.builds[HEAD] = []; });
    await waits((state) => { state.pulls[0]!.draft = true; });
    await waits((state) => { state.push.after = "c".repeat(40); });
    await waits((state) => { state.mergeStatus = 409; });
  });

  it("merges one at a time", async () => {
    const { merges } = await run((state) => { state.pulls.push({ ...state.pulls[0]!, number: 8 }); });
    assert.equal(merges.length, 1);
  });
});

describe("watching releases", () => {
  it("holds routine merges and says so once when a release was undone or never went live", async () => {
    const { merges, mail } = await run((state) => { state.builds[MAIN] = build("failure"); }, { live: "d".repeat(40), runs: 3 });
    assert.deepEqual(merges, []);
    assert.equal(mail.length, 1);
    assert.equal(mail[0]?.run, 'Release of "Newest change (#6)"');
    assert.match(mail[0]?.error ?? "", /isn't live.*Readers are seeing the previous version.*Retry build/);
  });

  it("asks for a rollback when a broken release is still live", async () => {
    const { mail } = await run((state) => { state.builds[MAIN] = build("failure"); });
    assert.match(mail[0]?.error ?? "", /is live, but a main page stopped working/);
  });

  it("waits for a release in progress, and speaks up after two hours", async () => {
    const fresh = await run((state) => { state.builds[MAIN] = build(null); state.mergedAt = "2026-12-22T20:50:00Z"; }, { live: "d".repeat(40) });
    assert.deepEqual(fresh, { merges: [], mail: [] });
    const stuck = await run((state) => { state.builds[MAIN] = build(null); }, { live: "d".repeat(40) });
    assert.match(stuck.mail[0]?.error ?? "", /more than two hours ago and still isn't live/);
  });
});

describe("what a routine pull request may change", () => {
  it("holds everything that scores, publishes, records, or decides what merges", () => {
    const source = readFileSync(new URL("../../repoRules/architectureInvariants.test.ts", import.meta.url), "utf8");
    const engine = /const ENGINE_MODULES = \[([\s\S]*?)\];/.exec(source)?.[1]?.match(/lib\/[\w/]+\.ts/g) ?? [];
    assert.ok(engine.length >= 9, "reads Invariant 12's list");
    const held = [
      ...engine,
      "data/published_briefs.json", "data/summary_archive.json", "data/macro_snapshot.json",
      "lib/report/brief/publishedBriefRecord.ts", "lib/report/history/trackRecord.ts", "lib/snapshot.ts",
      "lib/github/routinePaths.ts", "lib/github/routineMerge.ts", "lib/github/dataPullRequestMerge.ts", "lib/delivery/releaseWatch.ts",
      "scripts/release-check.ts", "scripts/cloudflare-run.ts", "scripts/check-tasks.ts", "scripts/test-network-guard.ts",
      "worker/index.ts", "cloudflare.config.ts", "vite.config.ts", "package.json", "bun.lock", "bunfig.toml", "tsconfig.json",
      ".github/workflows/ci.yml", ".husky/pre-push", "patches/vinext@1.4.7.patch", "AGENTS.md", "CLAUDE.md", "worker/AGENTS.md",
      "app/api/health/route.ts", "app/api/email/send-weekly/route.ts", "app/brief/[week]/page.tsx", "public/sw.js",
      "tests/lib/github/routineMerge.test.ts", "tests/scripts/releaseCheck.test.ts", "tests/lib/github/dataPullRequestMerge.test.ts", "tests/repoRules/architectureInvariants.test.ts",
      "tests/lib/report/history/trackRecord.test.ts", "tests/worker/cronSchedule.test.ts", "tests/scripts/deployGateTestScope.test.ts",
    ];
    for (const path of held) {
      assert.ok(existsSync(new URL(`../../../${path}`, import.meta.url)), `${path} moved; update this list`);
    }
    assert.deepEqual(held.filter((path) => pathsNeedingReview([path]).length === 0), []);
    assert.deepEqual(pathsNeedingReview(["docs/../lib/thresholds.ts", "newfolder/x.ts"]), ["docs/../lib/thresholds.ts", "newfolder/x.ts"]);
  });

  it("lets a change to how a page looks or reads through", () => {
    assert.deepEqual(
      pathsNeedingReview(["app/operate/page.tsx", "app/styles/home.css", "content/answers/hiring.md", "docs/objections.md", "tests/lib/report/home/homeMetadata.test.ts", "public/favicon.svg"]),
      [],
    );
  });
});
