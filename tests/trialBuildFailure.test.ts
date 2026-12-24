import assert from "node:assert/strict";
import { describe, it } from "bun:test";

/* A trial, never merged: fails on Cloudflare only, to see the build's error arrive on the pull request. */
describe("trial of the build failure note", () => {
  it("fails on Cloudflare's builder on purpose", () => {
    assert.equal(process.env.WORKERS_CI, undefined, "This trial test fails on purpose on Cloudflare's builder.");
  });
});
