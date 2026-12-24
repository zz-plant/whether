import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { evaluateMonthEndPulse, runMonthEndPulse } from "../../../lib/alert/monthEndPulse";
import { FakeKv } from "../../fixtures/fakeKv";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import type { TreasuryData } from "../../../lib/types";
import type { MonthlyRegimeHistoryEntry } from "../../../lib/summary/monthlyRegimeHistory";

const mockTreasury = (yields: TreasuryData["yields"], recordDate: string): TreasuryData => ({
  record_date: recordDate,
  fetched_at: `${recordDate}T09:00:00Z`,
  source: "US Treasury",
  isLive: true,
  yields,
});

const history: MonthlyRegimeHistoryEntry[] = [
  { record_date: "2026-07-31", regime: "EXPANSION", tightness: 20, riskAppetite: 70 },
  { record_date: "2026-08-31", regime: "EXPANSION", tightness: 22, riskAppetite: 68 },
];

const septemberSnapshot = () =>
  buildOperatingSnapshot({
    treasury: mockTreasury({ oneMonth: 4.3, threeMonth: 4.3, twoYear: 4.0, tenYear: 4.1 }, "2026-09-02"),
    macroSeries: [],
  });

describe("evaluateMonthEndPulse", () => {
  it("fires a changed month with a headline naming the move", () => {
    const snapshot = septemberSnapshot();

    const verdict = evaluateMonthEndPulse({
      assessment: snapshot.assessment,
      recordDate: snapshot.recordDate,
      monthlyHistory: history,
    });

    assert.equal(verdict.monthKey, "2026-09");
    assert.equal(verdict.changed, true);
    assert.match(verdict.headline, /since last month-end: /);
    // Conditions are named by their weather word; the engine key never reaches a subscriber.
    assert.doesNotMatch(verdict.headline, /\b(SCARCITY|DEFENSIVE|VOLATILE|EXPANSION)\b|regime/);
  });

  it("stays silent when the month-end reading matches the prior one", () => {
    const snapshot = septemberSnapshot();
    const identical: MonthlyRegimeHistoryEntry[] = [
      {
        record_date: "2026-08-31",
        regime: snapshot.assessment.regime,
        tightness: snapshot.assessment.scores.tightness,
        riskAppetite: snapshot.assessment.scores.riskAppetite,
      },
    ];

    const verdict = evaluateMonthEndPulse({
      assessment: snapshot.assessment,
      recordDate: "2026-09-02",
      monthlyHistory: identical,
    });

    assert.equal(verdict.changed, false);
    assert.match(verdict.headline, /not much has changed/i);
  });

  it("cannot fire without a prior month-end to compare against", () => {
    const snapshot = septemberSnapshot();

    const verdict = evaluateMonthEndPulse({
      assessment: snapshot.assessment,
      recordDate: "2026-09-02",
      monthlyHistory: [],
    });

    assert.equal(verdict.changed, false);
    assert.match(verdict.headline, /no earlier month-end/);
  });

  it("uses the same score-change cut as the investor update's own wording", () => {
    // A sub-0.5-point move reads "unchanged" in the investor update; the pulse
    // must not contradict it by firing on a move the block describes as unchanged.
    const snapshot = septemberSnapshot();
    const withinCut: MonthlyRegimeHistoryEntry[] = [
      {
        record_date: "2026-08-31",
        regime: snapshot.assessment.regime,
        tightness: snapshot.assessment.scores.tightness + 0.2,
        riskAppetite: snapshot.assessment.scores.riskAppetite - 0.2,
      },
    ];

    const verdict = evaluateMonthEndPulse({
      assessment: snapshot.assessment,
      recordDate: "2026-09-02",
      monthlyHistory: withinCut,
    });

    assert.equal(verdict.changed, false);
  });
});
describe("runMonthEndPulse", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
    Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
  });

  /* The month's marker is the only thing between a daily cron and a second send
     to every subscriber. A failed read used to read as "never pulsed". */
  it("sends nothing when the month's marker cannot be read", async () => {
    class FailingReadKv extends FakeKv {
      override async get(): Promise<string | null> {
        throw new Error("KV unavailable");
      }
    }
    const kv = new FailingReadKv();
    Object.assign(globalThis, { WHETHER_DURABLE_KV: kv });
    let fetches = 0;
    globalThis.fetch = async () => {
      fetches += 1;
      return new Response("", { status: 202 });
    };
    const snapshot = buildOperatingSnapshot({
      treasury: mockTreasury({ oneMonth: 9.5, threeMonth: 9.4, twoYear: 8.9, tenYear: 7.2 }, "2099-12-31"),
      macroSeries: [],
      now: new Date("2099-12-31T13:00:00.000Z"),
    });

    const result = await runMonthEndPulse({ snapshot, weeklyCall: snapshot.weeklyCall });

    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /marker could not be read/);
    assert.equal(fetches, 0);
    assert.equal(kv.entries.size, 0);
  });
});
