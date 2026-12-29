import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { GET as getHealthRoute } from "../../../app/api/health/route";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";
import { FakeKv } from "../../fixtures/fakeKv";
import { recordHomePageCacheObservation, resetHomePageCacheObservationForTests } from "../../../lib/report/home/homePageCacheDiagnostics";
import { runWithRequestContext } from "../../../lib/runtime/requestContext";

serveUnreachableUpstreams();

describe("/api/health", () => {
  it("returns a minimal status payload", async () => {
    const response = await getHealthRoute();
    assert.ok([200, 503].includes(response.status), "health should return 200 or 503");

    const body = (await response.json()) as Record<string, unknown>;
    assert.ok(typeof body.status === "string");
    assert.equal(body.service, "whether");
    assert.equal(body.version, "v1");
    assert.ok(typeof body.generatedAt === "string");
    assert.ok(Array.isArray(body.runOutcomes), "scheduled runs are reported individually");
    assert.ok(body.ingestionStore && typeof body.ingestionStore === "object", "the active ingestion backend is named");
    assert.ok(body.decisionEventLog && typeof body.decisionEventLog === "object", "the event log backend is named");
    assert.ok("homePageCache" in body, "the homepage cache observation has a stable field");
  });

  it("names its degraded live sources, and says degraded rather than ok when there are any", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    assert.ok(Array.isArray(body.degradedSources), "the degraded sources are listed, empty or not");
    assert.ok(Array.isArray(body.staleSources), "the stale subset keeps its name");
    const dependencies = body.dependencies;
    assert.ok(dependencies && typeof dependencies === "object" && "dataFreshness" in dependencies);
    const degraded = Array.isArray(body.degradedSources) && body.degradedSources.length > 0;
    const modelStale = Reflect.get(dependencies, "ingestModel") === "stale";
    const automationDown = ["unconfigured", "failing"].includes(String(Reflect.get(dependencies, "automation")));
    if (body.status !== "down") assert.equal(body.status, degraded || modelStale || automationDown ? "degraded" : "ok");
  });

  it("reports the ingest model's freshness apart from the sources", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    const dependencies = body.dependencies;
    assert.ok(dependencies && typeof dependencies === "object");
    assert.ok(["ok", "stale", "unknown"].includes(String(Reflect.get(dependencies, "ingestModel"))));
    assert.ok("ingestModelAsOf" in body);
  });

  it("reports null for deployedVersion when the Cloudflare binding is absent", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    assert.equal(body.deployedVersion, null);
  });

  it("reports the commit only when the build compiled one in, which bun test never does", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    assert.ok("commit" in body);
    assert.equal(body.commit, null);
  });

  it("names the running Worker build when the binding is installed", async () => {
    const binding = { id: "fd5d5e6f-6b25-4ddd-8fde-90f58fc8425e", tag: "", timestamp: "2026-09-01T20:12:02.047Z" };
    Reflect.set(globalThis, "CF_VERSION_METADATA", binding);
    try {
      const body: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.deepEqual(body.deployedVersion, binding);
    } finally {
      Reflect.deleteProperty(globalThis, "CF_VERSION_METADATA");
    }
  });

  it("rejects a malformed binding rather than reporting a partial version", async () => {
    Reflect.set(globalThis, "CF_VERSION_METADATA", { id: "only-an-id" });
    try {
      const body: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.equal(body.deployedVersion, null);
    } finally {
      Reflect.deleteProperty(globalThis, "CF_VERSION_METADATA");
    }
  });

  it("reports automation as ok where the lane switches nothing on that needs a secret", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    assert.equal(Reflect.get(Object(body.dependencies), "automation"), "ok");
    assert.deepEqual(body.missingSecrets, []);
    assert.deepEqual(body.failingRuns, []);
  });

  it("says whether search engines are told about changed pages, without calling the site degraded", async () => {
    const previous = process.env.INDEXNOW_KEY;
    try {
      delete process.env.INDEXNOW_KEY;
      const off: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.equal(off.searchEngineNotice, "off");
      assert.deepEqual(off.missingSecrets, []);
      process.env.INDEXNOW_KEY = "abc123";
      const on: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.equal(on.searchEngineNotice, "on");
      assert.doesNotMatch(JSON.stringify(on), /abc123/);
    } finally {
      if (previous === undefined) delete process.env.INDEXNOW_KEY;
      else process.env.INDEXNOW_KEY = previous;
    }
  });

  it("names a required secret the running lane is missing, and says degraded", async () => {
    Reflect.set(globalThis, "EMAIL", { send: async () => ({}) });
    try {
      const body: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.equal(Reflect.get(Object(body.dependencies), "automation"), "unconfigured");
      assert.deepEqual(body.missingSecrets, ["WHETHER_OPS_EMAIL"]);
      if (body.status !== "down") assert.equal(body.status, "degraded");
    } finally {
      Reflect.deleteProperty(globalThis, "EMAIL");
    }
  });

  it("reads required-secret switches from the request context bindings, not only globalThis", async () => {
    const response = await runWithRequestContext(
      {
        env: {
          WHETHER_HISTORY_WORKFLOW: "1",
          WHETHER_BRIEF_FREEZE_WORKFLOW: "1",
          REGIME_HISTORY_WORKFLOW: { fetch: async () => new Response() },
          BRIEF_FREEZE_WORKFLOW: { fetch: async () => new Response() },
        },
      },
      () => getHealthRoute(),
    );
    const body: unknown = await response.json();
    assert.ok(body && typeof body === "object");
    const dependencies = Reflect.get(body, "dependencies");
    assert.ok(dependencies && typeof dependencies === "object");
    assert.equal(Reflect.get(dependencies, "automation"), "unconfigured");
    assert.deepEqual(Reflect.get(body, "missingSecrets"), ["GITHUB_TOKEN"]);
    assert.equal(Reflect.get(body, "status"), "degraded");
  });

  it("reports the last homepage cache observation", async () => {
    resetHomePageCacheObservationForTests();
    recordHomePageCacheObservation({ strategy: "use-cache", outcome: "fallback", cacheKey: "null", at: "2026-12-20T00:00:00.000Z" });
    try {
      const body: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.deepEqual(body.homePageCache, {
        strategy: "use-cache",
        outcome: "fallback",
        cacheKey: "null",
        at: "2026-12-20T00:00:00.000Z",
      });
    } finally {
      resetHomePageCacheObservationForTests();
    }
  });

  it("reports the active ingestion backend and its storage mode", async () => {
    const body: Record<string, unknown> = await (await getHealthRoute()).json();
    const store = body.ingestionStore;
    assert.ok(store && typeof store === "object");
    assert.ok(["durable-object", "kv", "local-file", "unknown"].includes(String(Reflect.get(store, "backend"))));
  });

  it("names a scheduled run whose last outcome failed", async () => {
    const kv = new FakeKv();
    kv.entries.set("ops:last-run:brief-freeze", JSON.stringify({ at: "2026-11-23T14:01:00.000Z", failedSteps: ["brief-freeze"] }));
    Reflect.set(globalThis, "WHETHER_DURABLE_KV", kv);
    try {
      const body: Record<string, unknown> = await (await getHealthRoute()).json();
      assert.equal(Reflect.get(Object(body.dependencies), "automation"), "failing");
      assert.deepEqual(body.failingRuns, [{ run: "brief-freeze", at: "2026-11-23T14:01:00.000Z", failedSteps: ["brief-freeze"] }]);
      const outcomes = body.runOutcomes;
      assert.ok(Array.isArray(outcomes));
      const briefFreeze = outcomes.find((outcome: { run?: string }) => outcome.run === "brief-freeze");
      assert.equal(briefFreeze?.status, "failing");
      assert.equal(briefFreeze?.at, "2026-11-23T14:01:00.000Z");
      if (body.status !== "down") assert.equal(body.status, "degraded");
    } finally {
      Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
    }
  });
});
