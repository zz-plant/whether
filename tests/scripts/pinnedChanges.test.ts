import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { formatPinnedChanges, pinnedChanges } from "../../scripts/pinned-changes";

describe("what `bun run pins` prints", () => {
  it("says one edited sentence once, with every place it is printed", () => {
    const before = { "a week": { slide: "Hold hiring.\nSame.", email: "<p>Hi</p>\nHold hiring.", deck: "Same." } };
    const after = { "a week": { slide: "Pause hiring.\nSame.", email: "<p>Hi</p>\nPause hiring.", deck: "Same." } };
    const changes = pinnedChanges(before, after);
    assert.deepEqual(changes, [{ before: "Hold hiring.", after: "Pause hiring.", surfaces: ["a week: slide", "a week: email"] }]);
    assert.equal(formatPinnedChanges(changes), "  a week: slide, a week: email\n    - Hold hiring.\n    + Pause hiring.");
  });

  it("cuts a long line to the part that differs", () => {
    const line = (word: string) => `${"x".repeat(5_000)} ${word} ${"y".repeat(5_000)}`;
    const [change] = pinnedChanges({ w: { email: line("old") } }, { w: { email: line("new") } });
    assert.match(change?.before ?? "", /^…x+ old y+…$/);
    assert.match(change?.after ?? "", /^…x+ new y+…$/);
    assert.ok((change?.before?.length ?? 0) < 200);
  });

  it("reports an added line, a removed one, a repeated one, a new format and a reorder", () => {
    const moved = (from: string, to: string) => pinnedChanges({ w: { s: from } }, { w: { s: to } }).map(({ before, after }) => [before, after]);
    assert.deepEqual(moved("a", "a\nb"), [[null, "b"]]);
    assert.deepEqual(moved("a\nb", "a"), [["b", null]]);
    assert.deepEqual(moved("a\na", "a"), [["a", null]]);
    assert.deepEqual(moved("a\nb", "b\na"), [["(line order)", "(the same lines in another order)"]]);
    assert.deepEqual(moved("a", "a"), []);
    assert.deepEqual(pinnedChanges({ w: {} }, { w: { s: "a" } }), [{ before: null, after: "(a new format)", surfaces: ["w: s"] }]);
  });
});
