import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { GET } from "../../../app/api/regime-alerts/route";
import { buildMaterializedReadModel } from "../../../lib/ingestion/materialized";
import type { SignalEntitySnapshot, SignalFamily, SignalKey } from "../../../lib/ingestion/types";
import { refreshOperatingState } from "../../../lib/operatingState/refreshOperatingState";
import { getOperatingSnapshotStore, resetOperatingSnapshotStore } from "../../../lib/operatingState/snapshotStore";
import { buildLineage } from "../../../lib/storage/lineage";
import {
  buildPostureTransitionEvent,
  resetPostureTransitionEventRepository,
} from "../../../lib/storage/postureTransitionEventRepository";
import {
  resetRegimeMachineSnapshotCache,
  saveRegimeMachineSnapshot,
} from "../../../lib/storage/regimeMachineSnapshotStore";
import { resetPrimedMonthlyRegimeHistory } from "../../../lib/summary/monthlyRegimeHistory";
import { FakeKv } from "../../fixtures/fakeKv";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const read = async (query = "") => {
  const response = await GET(new Request(`http://localhost/api/regime-alerts${query}`));
  assert.equal(response.status, 200);
  return response.json();
};

const change = (id: string, recordedAt: string) =>
  buildPostureTransitionEvent({
    id,
    recordedAt,
    effectiveRecordDate: recordedAt.slice(0, 10),
    fromState: "DEFENSIVE",
    toState: "SCARCITY",
    reason: "Risk appetite crossed below 50. The change is confirmed.",
  });

describe("GET /api/regime-alerts", () => {
  beforeEach(() => {
    resetPostureTransitionEventRepository();
  });

  it("answers an empty list before any change is on the log", async () => {
    const body = await read();
    assert.deepEqual(body.alerts, []);
    assert.equal(body.pagination.nextCursor, null);
  });

  it("lists the newest change first and pages back by id", async () => {
    const log = resetPostureTransitionEventRepository();
    await log.append(change("june", "2026-06-13T02:00:00.000Z"));
    await log.append(change("september", "2026-09-10T02:00:00.000Z"));
    await log.append(change("november", "2026-11-05T02:00:00.000Z"));

    const first = await read("?limit=2");
    assert.deepEqual(first.alerts.map((alert: { id: string }) => alert.id), ["november", "september"]);
    assert.equal(first.pagination.nextCursor, "september");

    const second = await read("?limit=2&cursor=september");
    assert.deepEqual(second.alerts.map((alert: { id: string }) => alert.id), ["june"]);
    assert.equal(second.pagination.nextCursor, null);
  });
});

/* The endpoint read a log only its own `POST` wrote, so a change the daily run recorded never
   reached it. This runs that job over a change and reads the address it publishes. */
describe("a change the daily run records", () => {
  const families: Array<[SignalFamily, SignalKey[]]> = [
    ["rates", ["TREASURY_1M", "TREASURY_3M", "TREASURY_2Y", "TREASURY_10Y"]],
    ["spreads", ["BBB_CREDIT_SPREAD", "HY_CREDIT_SPREAD"]],
    ["labor", ["UNEMPLOYMENT_RATE"]],
    ["inflation", ["CPI_YOY"]],
    ["credit", ["CHICAGO_FCI"]],
    ["volatility", ["VIX_INDEX"]],
  ];

  /** Every family ingested a moment ago, so the refresh fetches nothing. */
  const freshModel = () => {
    const now = new Date();
    const ingestedAt = now.toISOString();
    const snapshots: SignalEntitySnapshot[] = families.flatMap(([family, keys]) =>
      keys.map((signalKey) => ({
        signalKey,
        family,
        value: 3,
        unit: "%",
        source: { label: "FRED", url: `https://fred.stlouisfed.org/series/${signalKey}`, seriesId: signalKey },
        observedAt: ingestedAt,
        ingestedAt,
        quality: "observed",
        confidence: "high",
      })),
    );
    return JSON.stringify({ ...buildLineage("request-received-at"), model: buildMaterializedReadModel(snapshots, now) });
  };

  const reset = () => {
    resetOperatingSnapshotStore();
    resetPostureTransitionEventRepository();
    resetRegimeMachineSnapshotCache();
    resetPrimedMonthlyRegimeHistory();
  };

  beforeEach(() => {
    reset();
    const kv = new FakeKv();
    kv.entries.set("ingestion:materialized:latest", freshModel());
    Object.assign(globalThis, { WHETHER_DURABLE_KV: kv });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
    reset();
  });

  it("is on the list, with the conditions, scores and reason the run stored", async () => {
    const before = await refreshOperatingState();
    assert.ok(before.ok, before.ok ? "" : before.error);
    assert.deepEqual((await read()).alerts, [], "a run with no change adds nothing");

    /* The day before, conditions were something else and this reading was one short of confirming. */
    const { regime, scores } = before.snapshot.assessment;
    const earlier = regime === "SCARCITY" ? "EXPANSION" : "SCARCITY";
    await getOperatingSnapshotStore().write({
      ...before.snapshot,
      assessment: { ...before.snapshot.assessment, regime: earlier },
    });
    await saveRegimeMachineSnapshot({
      committedState: earlier,
      pendingState: regime,
      pendingCount: 1,
      lastSignals: { tightness: scores.tightness, riskAppetite: scores.riskAppetite },
    });

    const run = await refreshOperatingState();
    assert.ok(run.ok, run.ok ? "" : run.error);
    assert.ok(run.transition, "the run recorded a change");

    const { alerts } = await read();
    assert.equal(alerts.length, 1);
    const [alert] = alerts;
    assert.equal(alert.id, run.transition.id);
    assert.equal(alert.createdAt, run.transition.recordedAt);
    assert.equal(alert.recordDate, run.snapshot.recordDate);
    assert.equal(alert.fromKey, earlier);
    assert.equal(alert.toKey, regime);
    assert.equal(alert.reason, run.transition.reason);
    assert.deepEqual(alert.scores, {
      tightness: run.snapshot.assessment.scores.tightness,
      riskAppetite: run.snapshot.assessment.scores.riskAppetite,
    });
    assert.ok(alert.from && alert.to && alert.from !== alert.to, "both conditions are named in the site's words");
  });
});
