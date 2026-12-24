/**
 * Sensor builder unit tests for base rate and curve slope readings.
 */
import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildSensorReadings } from "../../lib/sensors";
import type { TreasuryData } from "../../lib/types";

describe("sensor readings", () => {
  it("builds base rate and curve slope sensors", () => {
    const treasury: TreasuryData = {
      source: "Treasury",
      record_date: "2026-02-01",
      fetched_at: "2026-02-02T00:00:00Z",
      isLive: true,
      yields: {
        oneMonth: 5.2,
        twoYear: 4.8,
        tenYear: 4.6,
      },
    };

    const readings = buildSensorReadings(treasury);
    assert.equal(readings.length, 2);
    const [baseRate, curveSlope] = readings;
    assert.ok(baseRate && curveSlope);
    assert.equal(baseRate.label.includes("Base rate"), true);
    assert.ok(Math.abs((curveSlope.value ?? 0) - -0.2) < 1e-9);
    assert.equal(baseRate.category, "Rates");
    assert.equal(Array.isArray(baseRate.timeWindows), true);
    assert.equal(baseRate.group.label, "Rates");
    assert.equal(baseRate.availableTimeWindows.length > 0, true);
    assert.equal(typeof baseRate.currentInfluence, "number");
    assert.equal(typeof curveSlope.currentInfluence, "number");
  });
});
