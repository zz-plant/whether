import assert from "node:assert/strict";
import { describe, it } from "bun:test";

import publishedBriefs from "../../data/published_briefs.json";
import { ENGINE_VERSION } from "../../lib/regimeEngineCore";

/*
 * The live record is locked to one engine.
 *
 * Every reading before the first brief below was scored by an engine written
 * with that period in view, so the archive can describe the past but cannot test
 * the formula (docs/research/premise-test-preregistration.md, section 2). The
 * weekly briefs published from `LIVE_RECORD_SINCE` on are the only calls scored
 * by an engine fixed before their outcome existed, and they stay a clean test
 * only while that engine does not change underneath them.
 *
 * `tests/lib/engineVersion.test.ts` already makes any scoring change bump
 * `ENGINE_VERSION`. This makes the bump itself a decision: it fails until the
 * lock below is edited, and editing it ends the current test window. Do that
 * only on the owner's word, and start the new window at the first brief the new
 * engine scores.
 *
 * Each frozen brief in `data/published_briefs.json` is the log: its record date,
 * its conditions, its scores, the inputs they came from and the engine that
 * scored them (`scores.engineVersion`), append-only, with any correction shown
 * beside it rather than written over it.
 */
const LIVE_RECORD_ENGINE = "engine-2026-10-21";
const LIVE_RECORD_SINCE = "2026-10-26";

type BriefRow = { slug: string; recordDate: string; regime: string; scores?: { engineVersion?: string } | null };

const briefs = publishedBriefs as BriefRow[];
const inWindow = briefs.filter((brief) => brief.recordDate >= LIVE_RECORD_SINCE);

describe("live record engine lock", () => {
  it("scores live calls with the locked engine", () => {
    assert.equal(
      ENGINE_VERSION,
      LIVE_RECORD_ENGINE,
      `ENGINE_VERSION moved to ${ENGINE_VERSION}, but the live record has been locked to ${LIVE_RECORD_ENGINE} ` +
        `since ${LIVE_RECORD_SINCE}. A new engine ends that test window: change it only on the owner's word, ` +
        "then start a new window in tests/lib/engineLock.test.ts.",
    );
  });

  it("logs every stamped brief in the window under the locked engine", () => {
    const other = inWindow.filter(
      (brief) => brief.scores?.engineVersion !== undefined && brief.scores.engineVersion !== LIVE_RECORD_ENGINE,
    );
    assert.deepEqual(
      other.map((brief) => `${brief.slug} ${brief.scores?.engineVersion}`),
      [],
      `briefs dated ${LIVE_RECORD_SINCE} or later must be scored by ${LIVE_RECORD_ENGINE}`,
    );
  });
});
