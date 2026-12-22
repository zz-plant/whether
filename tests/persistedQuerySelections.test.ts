import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "bun:test";

/*
 * `/operate` writes its selections into the address on arrival. As a pushed entry that left the
 * bare address under it, so Back landed there and was sent forward again, and no reader could
 * go back from the page (2026-12-22).
 */
describe("persisted query selections", () => {
  it("adds no history entry, so Back leaves the page", async () => {
    const hook = await readFile("app/operate/components/usePersistedQuerySelections.ts", "utf8");
    assert.match(hook, /router\.replace\(/);
    assert.doesNotMatch(hook, /router\.push\(/);
  });
});
