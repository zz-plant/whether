import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { z } from "zod";

import config from "../../cloudflare.config";
import { RELEASE_WATCH_CRON } from "../../lib/delivery/releaseWatch";

/*
 * Cloudflare counts weekdays from 1 = Sunday, where most cron dialects count 1 = Monday. The
 * weekly send was written "0 14 * * 1" and went out on Sundays from May to October 2026, and
 * every step reported green, because nothing about a step knows which day it was meant to be.
 * A weekday name means the same day in every dialect, so a number is refused outright.
 */
const TriggersSchema = z.object({
  worker: z.object({ triggers: z.array(z.object({ type: z.literal("scheduled"), schedule: z.string() })) }),
});

const cronsFor = (isPreview: boolean) =>
  TriggersSchema.parse(config({ mode: "production", isPreview })).worker.triggers.map((trigger) => trigger.schedule);

describe("cloudflare.config.ts cron triggers", () => {
  it("names every weekday rather than numbering it", () => {
    for (const cron of cronsFor(false)) {
      const fields = cron.trim().split(/\s+/);
      assert.equal(fields.length, 5, `${cron} should have five fields`);
      const weekday = fields[4];
      assert.ok(weekday);
      assert.doesNotMatch(weekday, /\d/, `${cron}: write the weekday as a name (MON), not a number`);
    }
  });

  it("declares none on a Worker Preview, where cron triggers never fire", () => {
    assert.deepEqual(cronsFor(true), []);
  });

  it("runs only schedules the scheduled handler names, so none is taken for the weekly send", () => {
    const worker = readFileSync(new URL("../../worker/index.ts", import.meta.url), "utf8");
    assert.deepEqual(cronsFor(false), ["0 2 * * *", "0 14 * * MON", RELEASE_WATCH_CRON]);
    assert.match(worker, /const DAILY_CRON = "0 2 \* \* \*";/);
    assert.match(worker, /const WEEKLY_CRON = "0 14 \* \* MON";/);
    assert.match(worker, /event\.cron !== DAILY_CRON && event\.cron !== WEEKLY_CRON/);
  });

  /* On Dec 29, 2026 the check ran a minute after the refresh, met an endpoint still cached on the
     old reading, and emailed a disagreement that was gone five minutes later. */
  it("compares the live pages before the refresh gives them something new to catch up with", () => {
    const worker = readFileSync(new URL("../../worker/index.ts", import.meta.url), "utf8");
    const check = worker.indexOf('step("upkeep/claims-agree"');
    const refresh = worker.indexOf("await refreshOperatingState(");
    assert.ok(check > 0 && refresh > 0);
    assert.ok(check < refresh);
  });
});
