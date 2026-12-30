import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildWeeklyEmailReadings } from "../../../lib/email/sendWeeklyBrief";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { briefSourceFromSnapshot, buildBriefDocument } from "../../../lib/report/brief/briefDocument";
import { macroSeries } from "../../../lib/macroSnapshot";
import { snapshotData } from "../../../lib/snapshot";

describe("weekly email readings", () => {
  it("carries the two scores, their deltas and the confidence label", () => {
    const snapshot = buildOperatingSnapshot({
      treasury: snapshotData,
      macroSeries,
      now: new Date("2026-08-31T12:00:00.000Z"),
    });
    const readings = buildWeeklyEmailReadings(buildBriefDocument(briefSourceFromSnapshot(snapshot), snapshot.weeklyCall));

    assert.deepEqual(readings.map((reading) => reading.label), ["Funding pressure", "Risk appetite", "Next change"]);
    const [funding, risk, room] = readings;
    assert.ok(funding && risk && room);
    assert.match(funding.value, /^\d+\/100$/);
    assert.match(risk.value, /^\d+\/100$/);
    // The change itself, in words and points; the engine's code is not for an inbox.
    assert.equal(room.label, "Next change");
    assert.match(room.value, /^(Sunny|Cloudy|Stormy|Freezing) if (funding pressure|risk appetite) (rises|falls) \d+ points?$/);
    assert.match(funding.meaning ?? "", /^money is /);
    assert.match(risk.meaning ?? "", /^investors are /);
  });

  it("counts one point as a point", () => {
    const readings = buildWeeklyEmailReadings({
      conditions: { regime: "DEFENSIVE" },
      readings: {
        scores: { tightness: 71, riskAppetite: 48 },
        vsThreshold: { tightness: 1, riskAppetite: -2 },
        thresholds: { tightnessRegime: 70, riskAppetiteRegime: 50 },
      },
      confidence: "MED",
    });

    const [funding, risk] = readings;
    assert.ok(funding && risk);
    assert.equal(funding.distance?.label, "1 point above where conditions can change");
    assert.equal(risk.distance?.label, "2 points below where conditions can change");
  });

  it("sends nothing numeric without a snapshot rather than inventing a reading", () => {
    assert.deepEqual(buildWeeklyEmailReadings(undefined), []);
  });
});
