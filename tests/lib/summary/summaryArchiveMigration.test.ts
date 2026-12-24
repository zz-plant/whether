import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import rawArchive from "../../../data/summary_archive.json";
import { parseSummaryArchive, SlimArchiveEntrySchema } from "../../../lib/summary/summaryArchive";

describe("summary archive slim schema & on-demand hydration", () => {
  it("stores slim numeric records and hydrates weekly/monthly structured summaries on demand", () => {
    const slimParsed = rawArchive.map((entry) => SlimArchiveEntrySchema.safeParse(entry));
    const invalid = slimParsed.filter((result) => !result.success);
    assert.equal(invalid.length, 0, "all archive entries should conform to the slim numeric schema");

    const hydrated = parseSummaryArchive(rawArchive);
    assert.equal(hydrated.length, rawArchive.length, "every slim entry should hydrate cleanly");

    const missingWeekly = hydrated.filter(
      (entry) => entry.cadence === "weekly" && !entry.summary.structured,
    );
    const missingMonthly = hydrated.filter(
      (entry) => entry.cadence === "monthly" && !entry.summary.structured,
    );

    assert.equal(missingWeekly.length, 0, "hydrated weekly archive entries should include summary.structured");
    assert.equal(missingMonthly.length, 0, "hydrated monthly archive entries should include summary.structured");
  });
});
