import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import * as weeklyRouteModule from "../../../app/api/weekly/route";
import * as homePageModule from "../../../app/page";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const { GET: getWeeklyRoute } = weeklyRouteModule;

describe("runtime contracts", () => {
  /* Vinext serves every route from the one production worker in workerd, so a per-route
     `runtime = "edge"` export selected nothing (docs/vinext-cloudflare-evaluation.md) and was
     removed (2026-12-13). This pins that no critical surface brings the dead export back. */
  it("keeps critical routes/pages on the worker's default runtime, with no per-route pin", () => {
    assert.equal("runtime" in homePageModule, false);
    assert.equal("runtime" in weeklyRouteModule, false);
  });

  it("returns JSON headers and required weekly schema fields", async () => {
    const response = await getWeeklyRoute();
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/);
    assert.equal(typeof body.generatedAt, "string");
    assert.equal(typeof body.summaryHash, "string");
    assert.equal(typeof body.summary?.copy, "string");
    assert.ok(Array.isArray(body.summary?.constraints));
  });
});
