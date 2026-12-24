import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { runInBackground } from "../../../lib/runtime/backgroundWork";
import { getRequestBinding, runWithRequestContext } from "../../../lib/runtime/requestContext";
import { readSetting } from "../../../lib/runtime/settings";
import { fetchStaticAsset } from "../../../lib/runtime/staticAssets";

describe("AsyncLocalStorage request context isolation", () => {
  it("isolates env bindings, waitUntil, and assetFetcher across concurrent requests", async () => {
    const aTasks: Array<Promise<unknown>> = [];
    const bTasks: Array<Promise<unknown>> = [];

    const reqA = runWithRequestContext(
      {
        env: { SITE_URL: "https://a.example", ASSETS: { secret: "excluded" } },
        waitUntil: (promise) => { aTasks.push(promise); },
        assetFetcher: async (request) => new Response(`A:${new URL(request.url).pathname}`),
      },
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 15));
        const site = readSetting("SITE_URL");
        const excludedAssets = getRequestBinding("ASSETS");
        const assetText = await (await fetchStaticAsset("/fonts/a.ttf", "https://a.example/")).text();
        void runInBackground("task-a", async () => "done-a");
        return { site, excludedAssets, assetText };
      },
    );

    const reqB = runWithRequestContext(
      {
        env: { SITE_URL: "https://b.example" },
        waitUntil: (promise) => { bTasks.push(promise); },
        assetFetcher: async (request) => new Response(`B:${new URL(request.url).pathname}`),
      },
      async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        const site = readSetting("SITE_URL");
        const assetText = await (await fetchStaticAsset("/fonts/b.ttf", "https://b.example/")).text();
        void runInBackground("task-b", async () => "done-b");
        return { site, assetText };
      },
    );

    const [resA, resB] = await Promise.all([reqA, reqB]);
    assert.equal(resA.site, "https://a.example");
    assert.equal(resA.excludedAssets, undefined);
    assert.equal(resA.assetText, "A:/fonts/a.ttf");
    assert.equal(resB.site, "https://b.example");
    assert.equal(resB.assetText, "B:/fonts/b.ttf");
    assert.equal(aTasks.length, 1);
    assert.equal(bTasks.length, 1);
  });
});
