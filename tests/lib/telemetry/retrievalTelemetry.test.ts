import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { runWithRequestContext } from "../../../lib/runtime/requestContext";
import {
  classifyRetrievalActor,
  classifyRetrievalPath,
  ipMatchesCidr,
  isRetrievalEvent,
  recordRetrievalRequest,
  verifyProviderIp,
  type RetrievalEvent,
} from "../../../lib/telemetry/retrievalTelemetry";
import { formatRetrievalReport, summarizeRetrievalEvents } from "../../../lib/telemetry/retrievalReport";

describe("retrieval taxonomy paths", () => {
  it("classifies public taxonomy hubs and leaves, and ignores query strings", () => {
    assert.deepEqual(classifyRetrievalPath("/answers/should-we-freeze-or-selectively-hire?ref=x"), {
      path: "/answers/should-we-freeze-or-selectively-hire",
      family: "answers",
      kind: "leaf",
    });
    assert.deepEqual(classifyRetrievalPath("/signals/"), { path: "/signals", family: "signals", kind: "hub" });
    assert.deepEqual(classifyRetrievalPath("/signals/capital-tightness-watch/hiring"), {
      path: "/signals/capital-tightness-watch/hiring",
      family: "signals",
      kind: "leaf",
    });
    assert.deepEqual(classifyRetrievalPath("/companies/snowflake"), {
      path: "/companies/snowflake",
      family: "companies",
      kind: "leaf",
    });
  });

  it("leaves API routes, nested non-signal paths and malformed segments out", () => {
    for (const path of [
      "/api/scores",
      "/answers/foo/bar",
      "/companies/Foo",
      "/signals/a/b/c",
      "/search",
      "",
      "/",
    ]) {
      assert.equal(classifyRetrievalPath(path), null, path);
    }
  });
});

describe("retrieval actor classification and IP verification", () => {
  it("separates retrieval claims, training crawlers, monitors, humans and unknown callers", () => {
    assert.deepEqual(classifyRetrievalActor("Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)"), {
      actor: "live-fetcher",
      provider: "ChatGPT-User",
    });
    assert.deepEqual(classifyRetrievalActor("Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/bot)"), {
      actor: "search-index",
      provider: "OAI-SearchBot",
    });
    assert.deepEqual(classifyRetrievalActor("Mozilla/5.0 AppleWebKit GPTBot/1.0"), {
      actor: "training",
      provider: "GPTBot",
    });
    assert.deepEqual(classifyRetrievalActor("UptimeRobot/2.0"), { actor: "monitor", provider: "UptimeRobot" });
    assert.deepEqual(classifyRetrievalActor("Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/130"), {
      actor: "human",
      provider: null,
    });
    assert.deepEqual(classifyRetrievalActor("curl/8.0"), { actor: "unknown", provider: null });
    assert.deepEqual(classifyRetrievalActor(null), { actor: "unknown", provider: null });
  });

  it("matches IPv4 and IPv6 ranges and never verifies an unconfigured provider", () => {
    assert.equal(ipMatchesCidr("203.0.113.5", "203.0.113.0/24"), true);
    assert.equal(ipMatchesCidr("203.0.114.5", "203.0.113.0/24"), false);
    assert.equal(ipMatchesCidr("2001:db8::1", "2001:db8::/32"), true);
    assert.equal(ipMatchesCidr("2001:db9::1", "2001:db8::/32"), false);
    assert.equal(ipMatchesCidr("not-an-ip", "203.0.113.0/24"), false);
    assert.equal(verifyProviderIp("203.0.113.5", "chatgpt-user", { "ChatGPT-User": ["203.0.113.0/24"] }), true);
    assert.equal(verifyProviderIp("203.0.113.5", "Claude-User", { "ChatGPT-User": ["203.0.113.0/24"] }), false);
  });

  it("rejects events with extra fields", () => {
    const event = {
      path: "/answers/should-we-freeze-or-selectively-hire",
      family: "answers",
      kind: "leaf",
      actor: "live-fetcher",
      provider: "ChatGPT-User",
      ipVerified: true,
      status: 200,
      markdown: false,
      method: "GET",
      hourUtc: 12,
    };
    assert.equal(isRetrievalEvent(event), true);
    assert.equal(isRetrievalEvent({ ...event, prompt: "should we freeze hiring" }), false);
    assert.equal(isRetrievalEvent({ ...event, status: 999 }), false);
  });
});

describe("retrieval event recording", () => {
  it("records a closed taxonomy event without query text or raw identity", () => {
    const captured: Array<{ indexes?: string[]; blobs?: string[]; doubles?: number[] }> = [];
    const request = new Request("https://whether.work/answers/should-we-freeze-or-selectively-hire?secret=1", {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; ChatGPT-User/1.0)",
        "cf-connecting-ip": "203.0.113.5",
        accept: "text/markdown",
      },
    });
    const response = new Response("ok", { status: 200 });
    runWithRequestContext(
      {
        env: {
          ANALYTICS: { writeDataPoint: (point: { indexes?: string[]; blobs?: string[]; doubles?: number[] }) => captured.push(point) },
          WHETHER_RETRIEVAL_PROVIDER_CIDRS: JSON.stringify({ "ChatGPT-User": ["203.0.113.0/24"] }),
        },
      },
      () => recordRetrievalRequest(request, response),
    );
    assert.equal(captured.length, 1);
    assert.deepEqual(captured[0]?.indexes, ["retrieval"]);
    const event: unknown = JSON.parse(captured[0]?.blobs?.[1] ?? "");
    assert.equal(isRetrievalEvent(event), true);
    if (!isRetrievalEvent(event)) return;
    assert.equal(event.path, "/answers/should-we-freeze-or-selectively-hire");
    assert.equal(event.provider, "ChatGPT-User");
    assert.equal(event.ipVerified, true);
    assert.equal(event.markdown, true);
    assert.equal(JSON.stringify(event).includes("secret"), false);
    assert.equal(JSON.stringify(event).includes("203.0.113.5"), false);
  });

  it("does not record non-taxonomy paths or non-GET requests", () => {
    const captured: unknown[] = [];
    const env = { ANALYTICS: { writeDataPoint: (point: unknown) => captured.push(point) } };
    runWithRequestContext({ env }, () => {
      recordRetrievalRequest(new Request("https://whether.work/api/scores"), new Response("ok"));
      recordRetrievalRequest(
        new Request("https://whether.work/answers/should-we-freeze-or-selectively-hire", { method: "POST" }),
        new Response("ok"),
      );
    });
    assert.deepEqual(captured, []);
  });
});

describe("retrieval report", () => {
  const event = (overrides: Partial<RetrievalEvent>): RetrievalEvent => ({
    path: "/answers/should-we-freeze-or-selectively-hire",
    family: "answers",
    kind: "leaf",
    actor: "live-fetcher",
    provider: "ChatGPT-User",
    ipVerified: true,
    status: 200,
    markdown: false,
    method: "GET",
    hourUtc: 12,
    ...overrides,
  });

  it("keeps actor classes separate and flags nodes above the sibling median", () => {
    const events: RetrievalEvent[] = [
      ...Array.from({ length: 5 }, () => event({})),
      event({ path: "/answers/is-it-a-good-time-to-raise" }),
      ...Array.from({ length: 2 }, () => event({ path: "/answers/is-it-a-good-time-to-raise", actor: "training", provider: "GPTBot" })),
      ...Array.from({ length: 4 }, () => event({ path: "/answers/is-it-a-good-time-to-raise", actor: "search-index", provider: "OAI-SearchBot" })),
      ...Array.from({ length: 4 }, () => event({ path: "/signals/capital-tightness-watch", family: "signals", kind: "leaf", actor: "human", provider: null })),
    ];
    const report = summarizeRetrievalEvents(events);
    const hot = report.nodes.find((node) => node.path === "/answers/should-we-freeze-or-selectively-hire");
    assert.ok(hot);
    assert.equal(hot.liveFetchers, 5);
    assert.equal(hot.verifiedLiveFetchers, 5);
    assert.equal(hot.frontier, true);
    assert.equal(report.totals.training, 2);
    assert.equal(report.totals.searchIndex, 4);
    assert.equal(report.totals.human, 4);
    assert.match(formatRetrievalReport(report), /Frontier: retrieval >= 3/);
  });
});
