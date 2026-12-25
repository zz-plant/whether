import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";

import { buildTrafficGrid, classifyAgent, describeTrafficGrid, loadTrafficGrid, routeOf, type TrafficCell } from "../../scripts/traffic-grid";

/*
 * `bun run telemetry:traffic` (2026-12-01): requests by route and by user agent as one
 * grid, so a crawl loop reads as one dark cell. The folding and the flags are pure and
 * checked here on handwritten cells; the read is checked against a served response,
 * since the suite runs offline.
 */
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
const PETAL = "Mozilla/5.0 (Linux; Android 7.0;) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; PetalBot;+https://webmaster.petalsearch.com/site/petalbot)";

const cell = (path: string, userAgent: string, count: number): TrafficCell => ({ path, userAgent, count });

describe("a user agent is counted under the family it names", () => {
  it("tells a browser, a crawler, a named client, a script and a blank apart", () => {
    assert.deepEqual(classifyAgent(CHROME), { family: "browsers", kind: "browser" });
    assert.deepEqual(classifyAgent(PETAL), { family: "PetalBot", kind: "bot" });
    assert.deepEqual(classifyAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), { family: "Googlebot", kind: "bot" });
    assert.deepEqual(classifyAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36"), { family: "HeadlessChrome", kind: "bot" });
    assert.deepEqual(classifyAgent("Cloudflare-AI-Search-External (https://developers.cloudflare.com/ai-search)"), { family: "Cloudflare-AI-Search-External", kind: "bot" });
    assert.deepEqual(classifyAgent("Mozilla/5.0 (compatible; site-audit)"), { family: "site-audit", kind: "bot" });
    assert.deepEqual(classifyAgent("python-requests/2.32.3"), { family: "python-requests", kind: "script" });
    assert.deepEqual(classifyAgent("curl/8.7.1"), { family: "curl", kind: "script" });
    assert.deepEqual(classifyAgent("  "), { family: "(no user agent)", kind: "other" });
    assert.deepEqual(classifyAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"), { family: "(unnamed)", kind: "other" }, "a browser string with no browser in it is not counted as one");
  });

  it("folds a path to its route, so a walk through one section is one row", () => {
    assert.equal(routeOf("/"), "/");
    assert.equal(routeOf("/signals"), "/signals");
    assert.equal(routeOf("/history/2024-q1"), "/history/*");
    assert.equal(routeOf("/brief/2026-w41/"), "/brief/*");
    assert.equal(routeOf("/_next/static/chunks/main.js"), "/_next/*");
    assert.equal(routeOf("/robots.txt"), "/robots.txt");
  });
});

describe("the grid", () => {
  const cells = [
    cell("/", CHROME, 300),
    cell("/", PETAL, 20),
    cell("/signals", PETAL, 900),
    cell("/signals", CHROME, 30),
    cell("/history/2023", "curl/8.7.1", 10),
    cell("/history/2024", CHROME, 50),
    cell("/trust", CHROME, 5),
    cell("/trust", "", 0),
  ];

  it("counts every request once, browsers in the first column, routes busiest first", () => {
    const grid = buildTrafficGrid(cells);
    assert.equal(grid.counted, 1315);
    assert.deepEqual(grid.agents.map((entry) => [entry.agent, entry.total]), [["browsers", 385], ["PetalBot", 920], ["curl", 10]]);
    assert.deepEqual(grid.routes.map((row) => [row.route, row.total, row.cells]), [
      ["/signals", 930, [30, 900, 0]],
      ["/", 320, [300, 20, 0]],
      ["/history/*", 60, [50, 0, 10]],
      ["/trust", 5, [5, 0, 0]],
    ]);
    assert.deepEqual(grid.byKind, { browser: 385, bot: 920, script: 10, other: 0 });
    for (const row of grid.routes) assert.equal(row.cells.reduce((sum, count) => sum + count, 0), row.total, row.route);
  });

  it("folds the quiet routes and agents into one row and one column without losing a request", () => {
    const grid = buildTrafficGrid(cells, { topRoutes: 2, topAgents: 1 });
    assert.deepEqual(grid.routes.map((row) => row.route), ["/signals", "/", "(other routes), 2"]);
    assert.deepEqual(grid.agents.map((entry) => entry.agent), ["browsers", "(other agents), 2"]);
    assert.equal(grid.routes.reduce((sum, row) => sum + row.total, 0), grid.counted);
    assert.equal(grid.agents.reduce((sum, entry) => sum + entry.total, 0), grid.counted);
    assert.deepEqual(grid.routes.at(-1)?.cells, [55, 10]);
  });

  it("names a crawler that made most of a route's requests, and an agent that spent most of its requests on one route", () => {
    const grid = buildTrafficGrid(cells, { topRoutes: 1, topAgents: 1 });
    assert.deepEqual(grid.routeFlags, [{ agent: "PetalBot", routes: [{ route: "/signals", requests: 900, routeRequests: 930, share: 900 / 930 }] }], "judged before folding");
    assert.deepEqual(grid.agentFlags, [{ agent: "PetalBot", route: "/signals", requests: 900, agentRequests: 920, share: 900 / 920 }]);
    /* Browsers spending most of their requests on the homepage is a site working as meant. */
    assert.ok(!grid.agentFlags.some((flag) => flag.agent === "browsers"));
    /* The same walk under a browser's name is still named: nothing here trusts the label. */
    const disguised = buildTrafficGrid([cell("/", CHROME, 100), cell("/signals", CHROME, 400)]);
    assert.deepEqual(disguised.agentFlags.map((flag) => [flag.agent, flag.route]), [["browsers", "/signals"]]);
    assert.deepEqual(disguised.routeFlags, []);
  });

  it("prints the grid with its domain, its coverage and what to look at", () => {
    const text = describeTrafficGrid({ grid: buildTrafficGrid(cells), windowDays: 7, zoneTotal: 1500, truncated: true });
    assert.match(text, /^telemetry:traffic — requests by route and user agent, last 7 days\n/);
    assert.match(text, /\/signals +930 +30 ░ +900 █ +· /);
    assert.match(text, /Shade is a cell against the largest cell \(900 requests\), on a square-root scale\./);
    assert.match(text, /The grid counts 1,315 of the zone's 1,500 requests: the query stops at its 10,000 busiest path and agent pairs\./);
    assert.match(text, /By kind: browsers 29%, crawlers and named clients 70%, scripts 1%\./);
    assert.match(text, /Most of one agent's requests went to one route:\n +PetalBot {2}\/signals, 900 of its 920 \(98%\)/);
    assert.match(text, /One agent that is not a browser made most of a route's requests:\n +PetalBot {2}\/signals 900 of 930 \(97%\)/);
    assert.equal(describeTrafficGrid({ grid: buildTrafficGrid([]), windowDays: 2, zoneTotal: null, truncated: false }), "telemetry:traffic — no requests in the last 2 days.");
  });
});

describe("the read", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const key of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ANALYTICS_READ_TOKEN", "CLOUDFLARE_ZONE_ID"]) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  const unreachable = async (): Promise<Response> => {
    throw new Error("the read should not have been made");
  };

  it("skips without a token and refuses a window the zone will not answer, before any request", async () => {
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.CLOUDFLARE_ANALYTICS_READ_TOKEN;
    assert.equal((await loadTrafficGrid({ fetcher: unreachable })).status, "skipped");
    process.env.CLOUDFLARE_API_TOKEN = "test-token";
    const tooLong = await loadTrafficGrid({ days: 30, fetcher: unreachable });
    assert.equal(tooLong.status, "failed");
    assert.match(tooLong.status === "failed" ? tooLong.reason : "", /between 1 and 7/);
  });

  it("asks for the week before now and builds the grid from what the zone answers", async () => {
    process.env.CLOUDFLARE_API_TOKEN = "test-token";
    process.env.CLOUDFLARE_ZONE_ID = "zone-under-test";
    const asked: { url: string; variables: unknown; authorization: string | null }[] = [];
    const fetcher = async (url: string, init?: RequestInit) => {
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      const variables = typeof body === "object" && body !== null && "variables" in body ? body.variables : null;
      asked.push({ url, variables, authorization: new Headers(init?.headers).get("authorization") });
      return Response.json({
        data: { viewer: { zones: [{ cells: [{ count: 12, dimensions: { clientRequestPath: "/signals", userAgent: PETAL } }, { count: 3, dimensions: { clientRequestPath: "/", userAgent: null } }], total: [{ count: 20 }] }] } },
      });
    };

    const result = await loadTrafficGrid({ days: 2, now: new Date("2026-12-01T00:00:00Z"), fetcher });
    assert.equal(result.status, "ok");
    assert.equal(asked.length, 1, "the zone is given, so it is not looked up");
    assert.equal(asked[0]?.authorization, "Bearer test-token");
    assert.deepEqual(asked[0]?.variables, { zone: "zone-under-test", since: "2026-11-29T00:00:00.000Z", until: "2026-12-01T00:00:00.000Z", limit: 10_000 });
    if (result.status !== "ok") return;
    assert.equal(result.grid.counted, 15);
    assert.equal(result.zoneTotal, 20);
    assert.equal(result.truncated, false);
    assert.deepEqual(result.grid.agents.map((entry) => entry.agent), ["PetalBot", "(no user agent)"]);
  });

  it("reports an error body as a failure, never as an empty week", async () => {
    process.env.CLOUDFLARE_API_TOKEN = "test-token";
    process.env.CLOUDFLARE_ZONE_ID = "zone-under-test";
    const refused = await loadTrafficGrid({ fetcher: async () => Response.json({ data: null, errors: [{ message: "not authorized for that account" }] }) });
    assert.deepEqual(refused, { status: "failed", reason: "not authorized for that account" });
    const down = await loadTrafficGrid({ fetcher: async () => new Response("nope", { status: 401 }) });
    assert.deepEqual(down, { status: "failed", reason: "the analytics API answered 401." });
  });
});
