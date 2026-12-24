import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { checkRelease, readBeforeRelease, type ReleaseCheckDeps } from "../../scripts/release-check.ts";

/*
 * Production, in miniature: a version is live, each version serves its pages in some way, and
 * posting a deployment changes which one is live. Undoing a good release is the failure to fear
 * here, so most cases are releases that must be left alone.
 */
const OLD = "11111111-1111-1111-1111-111111111111";
const NEW = "22222222-2222-2222-2222-222222222222";
const OTHER = "33333333-3333-3333-3333-333333333333";

type Answer = number | "timeout" | "unreachable" | "wrong page";
/** What a version answers on `path`, given how many times that page has been read since the release. */
type Serve = (path: string, read: number) => Answer;
const works: Serve = () => 200;

const production = (serves: { old?: Serve; new?: Serve }, { undoStatus = 200, token = "t" }: { undoStatus?: number; token?: string } = {}) => {
  const state = { live: [OLD], posts: new Array<unknown>(), lines: new Array<string>(), slept: 0 };
  const reads = new Map<string, number>();
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === "api.cloudflare.com") {
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer t");
      if (init?.method === "POST") {
        if (undoStatus !== 200) return new Response("{}", { status: undoStatus });
        const body: unknown = JSON.parse(typeof init.body === "string" ? init.body : "{}");
        state.posts.push(body);
        state.live = [OLD];
        return Response.json({ success: true });
      }
      const percentage = 100 / state.live.length;
      return Response.json({
        result: {
          deployments: [
            { created_on: "2026-12-01T00:00:00Z", versions: [{ version_id: OTHER, percentage: 100 }] },
            { created_on: "2026-12-22T00:00:00Z", versions: state.live.map((version_id) => ({ version_id, percentage })) },
          ],
        },
      });
    }
    const [live] = state.live;
    const key = `${live}${url.pathname}`;
    const read = (reads.get(key) ?? 0) + 1;
    reads.set(key, read);
    const answer = ((live === OLD ? serves.old : serves.new) ?? works)(url.pathname, read);
    if (answer === "timeout") throw new DOMException("timed out", "TimeoutError");
    if (answer === "unreachable") throw new TypeError("fetch failed");
    if (answer === "wrong page") return new Response("something else");
    return new Response(`the weekly brief`, { status: answer });
  };
  const deps: ReleaseCheckDeps = {
    fetcher,
    sleep: async (ms) => void (state.slept += ms),
    log: (line) => void state.lines.push(line),
    pages: [
      { path: "/", required: ["weekly brief"] },
      { path: "/operate", required: ["weekly brief"] },
    ],
    token,
  };
  return { deps, state };
};

const release = async (world: ReturnType<typeof production>, { undo = true, live = [NEW] }: { undo?: boolean; live?: string[] } = {}) => {
  const before = await readBeforeRelease(world.deps);
  world.state.live = live;
  return checkRelease(world.deps, { version: NEW, before, undo });
};

const down: Serve = (path) => (path === "/" ? 500 : 200);

describe("the check after a release", () => {
  it("leaves a working release alone", async () => {
    const world = production({});
    assert.equal(await release(world), "healthy");
    assert.deepEqual(world.state.posts, []);
  });

  it("goes back to the version before it when a main page stays broken", async () => {
    for (const answer of [500, 404, "timeout", "wrong page"] satisfies Answer[]) {
      const world = production({ new: (path) => (path === "/" ? answer : 200) });
      assert.equal(await release(world), "undone", String(answer));
      assert.equal(world.state.posts.length, 1);
      assert.match(JSON.stringify(world.state.posts[0]), new RegExp(`"versions":\\[\\{"version_id":"${OLD}","percentage":100\\}\\]`));
      assert.deepEqual(world.state.live, [OLD]);
    }
  });

  it("tries for over a minute before it calls a page broken", async () => {
    const slow = production({ new: (path, read) => (path === "/" && read < 5 ? 500 : 200) });
    assert.equal(await release(slow), "healthy");
    assert.deepEqual(slow.state.posts, []);
    assert.ok(slow.state.slept > 60_000);
  });

  it("does not blame a release for a page that was already down", async () => {
    const world = production({ old: down, new: down });
    assert.equal(await release(world), "healthy");
    assert.deepEqual(world.state.posts, []);
  });

  it("still blames it when the old page was up without the new wording", async () => {
    const world = production({ old: () => 200, new: () => "wrong page" });
    assert.equal(await release(world), "undone");
  });

  it("undoes nothing on an answer that says nothing about the site", async () => {
    for (const answer of [403, 429, "unreachable"] satisfies Answer[]) {
      const world = production({ new: () => answer });
      assert.equal(await release(world), "unclear", String(answer));
      assert.deepEqual(world.state.posts, []);
    }
    const mixed = production({ new: (_path, read) => (read === 2 ? "unreachable" : 500) });
    assert.equal(await release(mixed), "unclear");
  });

  it("only reports a broken release until undo is switched on", async () => {
    const world = production({ new: down });
    assert.equal(await release(world, { undo: false }), "broken");
    assert.deepEqual(world.state.posts, []);
    assert.deepEqual(world.state.live, [NEW]);
  });

  it("leaves a release alone once another version has replaced it, or traffic is split", async () => {
    const replaced = production({ new: down });
    const before = await readBeforeRelease(replaced.deps);
    replaced.state.live = [OTHER];
    assert.equal(await checkRelease(replaced.deps, { version: NEW, before, undo: true }), "broken");
    assert.deepEqual(replaced.state.posts, []);
    assert.equal(await release(production({ new: down }), { live: [NEW, OTHER] }), "broken");
  });

  it("says so when Cloudflare refuses, or there is nothing to go back to", async () => {
    const refused = production({ new: down }, { undoStatus: 400 });
    assert.equal(await release(refused), "broken");
    assert.match(refused.state.lines.join("\n"), /could not go back: Cloudflare answered 400/);
    const blind = production({ new: down }, { token: "" });
    assert.equal(await release(blind), "broken");
    assert.match(blind.state.lines.join("\n"), /no earlier version/);
  });
});
