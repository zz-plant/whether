import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { isMissingScript, planReload, RELOAD_WAITS_MS } from "../../../lib/runtime/missingScript";

describe("a page whose script is missing", () => {
  it("is told apart from any other failure, in each browser's words", () => {
    for (const message of [
      "Failed to fetch dynamically imported module: https://whether.work/_next/static/chunks/HizorvK9.js",
      "error loading dynamically imported module: https://whether.work/_next/static/chunks/HizorvK9.js",
      "Importing a module script failed.",
    ]) assert.equal(isMissingScript(new TypeError(message)), true, message);
    for (const other of [new Error("Failed to fetch"), new Error("Minified React error #418"), new Error(""), "text", undefined]) {
      assert.equal(isMissingScript(other), false);
    }
  });

  it("reloads at once, then waits longer each time, then stops", () => {
    let saved: string | null = null;
    let now = 1_000_000;
    const waits: number[] = [];
    for (let plan = planReload(saved, now); plan; plan = planReload(saved, now)) {
      waits.push(plan.waitMs);
      saved = plan.save;
      now += plan.waitMs + 2_000;
      assert.ok(waits.length <= RELOAD_WAITS_MS.length, "it never stops reloading");
    }
    assert.deepEqual(waits, [...RELOAD_WAITS_MS]);
  });

  it("starts over for a later release, and reads a damaged count as none", () => {
    assert.equal(planReload("5@1000000", 1_000_000 + 60_000), null);
    assert.equal(planReload("5@1000000", 1_000_000 + 121_000)?.waitMs, 0);
    for (const saved of ["", "x@y", "3", "-1@1000000"]) assert.equal(planReload(saved, 1_000_000)?.waitMs, 0, saved);
  });
});
