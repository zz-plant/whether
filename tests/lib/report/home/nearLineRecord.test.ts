import assert from "node:assert/strict";
import { describe, it } from "bun:test";

import { countNearLineMonths } from "../../../../lib/report/home/nearLineRecord";
import { getTimeMachineRegimeSeries } from "../../../../lib/timeMachine/timeMachineCache";

/*
 * "How often did conditions change within three months?" (2026-12-22). It counts what the
 * record did after months this close to a line, so the band has to hold this week's reading,
 * no month may be counted before its three months are up, and the rest of the record has to be
 * counted by the same rule beside it.
 */
const lines = { tightness: 70, riskAppetite: 50 };
const month = (index: number, regime: string, riskAppetite: number) => ({
  recordDate: `${2000 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-28`,
  regime,
  tightness: 10,
  riskAppetite,
});

describe("months this close to a line", () => {
  it("counts a change in any of the three months after, near and far apart", () => {
    /* Forty months at 52, two points from the line, turning once at the end; forty at 90. */
    const record = [
      ...Array.from({ length: 40 }, (_, index) => month(index, "EXPANSION", 90)),
      ...Array.from({ length: 40 }, (_, index) => month(40 + index, index < 38 ? "EXPANSION" : "VOLATILE", 52)),
    ];
    const count = countNearLineMonths({ record, scores: { tightness: 10, riskAppetite: 52 }, lines });
    assert.deepEqual(count, { today: 2, points: 3, since: 2000, near: { changed: 2, total: 37 }, far: { changed: 0, total: 40 } });
  });

  it("reads a wider band where the nearest holds too few months, and nothing for a reading far from both lines", () => {
    const record = Array.from({ length: 60 }, (_, index) => month(index, "EXPANSION", index < 10 ? 52 : 58));
    assert.equal(countNearLineMonths({ record, scores: { tightness: 10, riskAppetite: 52 }, lines })?.points, 10);
    assert.equal(countNearLineMonths({ record, scores: { tightness: 10, riskAppetite: 95 }, lines }), null);
    assert.equal(countNearLineMonths({ record: [], scores: { tightness: 10, riskAppetite: 52 }, lines }), null);
  });

  it("counts every month of the real record once, less the last three", () => {
    const record = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
    const scored = record.filter((entry) => typeof entry.tightness === "number" && typeof entry.riskAppetite === "number").length;
    const count = countNearLineMonths({ record, scores: { tightness: 90, riskAppetite: 47 }, lines });
    assert.ok(count);
    assert.equal(count.points, 3);
    assert.equal(count.near.total + count.far.total, scored - 3);
  });
});
