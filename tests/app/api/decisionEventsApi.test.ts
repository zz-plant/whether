import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { NextRequest } from "next/server";
import { GET } from "../../../app/api/decision-events/route";
import { buildRegimeDecisionEvent, getDecisionEventStore, resetDecisionEventStore } from "../../../lib/events/decisionEventStore";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngine";

const committedDefensiveEvent = () =>
  buildRegimeDecisionEvent({
    previousState: "EXPANSION",
    nextState: "DEFENSIVE",
    tightness: 74,
    riskAppetite: 53,
    thresholds: DEFAULT_THRESHOLDS,
    diagnostics: { confidence: "MEDIUM", nearestThresholdDelta: 5, transitionWatch: true },
    pendingCount: 2,
    transitionReason: "Tightness crossed above 70. Transition committed.",
  });

const SECRET = "test-cron-secret";

const get = (query: string, token: string | null = SECRET) =>
  GET(
    new NextRequest(`http://localhost/api/decision-events${query}`, {
      headers: token === null ? {} : { authorization: `Bearer ${token}` },
    }),
  );

describe("/api/decision-events", () => {
  beforeEach(() => {
    resetDecisionEventStore();
    Object.assign(globalThis, { WHETHER_CRON_SECRET: SECRET });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_CRON_SECRET");
  });

  it("returns paginated events with cursor metadata", async () => {
    const store = getDecisionEventStore();
    store.append(
      committedDefensiveEvent(),
    );
    store.append(
      buildRegimeDecisionEvent({
        previousState: "DEFENSIVE",
        nextState: "SCARCITY",
        tightness: 81,
        riskAppetite: 45,
        thresholds: DEFAULT_THRESHOLDS,
        diagnostics: { confidence: "HIGH", nearestThresholdDelta: 11, transitionWatch: false },
        pendingCount: 1,
        transitionReason: "Risk appetite crossed below 50. Transition committed.",
      }),
    );

    const response = await get("?limit=1");
    assert.equal(response.status, 200);

    const body = (await response.json()) as {
      events: Array<{ nextState: string }>;
      pagination: { returned: number; hasMore: boolean; nextCursor: string | null };
    };

    assert.equal(body.events.length, 1);
    assert.equal(body.events[0]?.nextState, "DEFENSIVE");
    assert.equal(body.pagination.returned, 1);
    assert.equal(body.pagination.hasMore, true);
    assert.equal(typeof body.pagination.nextCursor, "string");
  });

  it("supports deterministic replay from the requested cursor window", async () => {
    const store = getDecisionEventStore();
    store.append(
      committedDefensiveEvent(),
    );

    const response = await get("?replay=1&initialState=EXPANSION");
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      replay?: { initialState: string; finalState: string; eventCount: number };
    };

    assert.equal(body.replay?.initialState, "EXPANSION");
    assert.equal(body.replay?.finalState, "DEFENSIVE");
    assert.equal(body.replay?.eventCount, 1);
  });

  /* The route read `process.env` alone for its secret, where a Workers binding is not, and
     let every request through whenever it found none there. */
  it("refuses a request without the secret, and every request when none is configured", async () => {
    assert.equal((await get("", null)).status, 401);
    assert.equal((await get("", "wrong")).status, 401);
    Reflect.deleteProperty(globalThis, "WHETHER_CRON_SECRET");
    assert.equal((await get("")).status, 503);
  });

  it("reads a cursor that does not parse as the start, as the store does", async () => {
    getDecisionEventStore().append(committedDefensiveEvent());

    const body: { pagination: { nextCursor: string | null } } = await (await get("?cursor=abc")).json();

    assert.equal(body.pagination.nextCursor, "0");
  });

  it("answers a replay that does not start from the given state with a 400", async () => {
    getDecisionEventStore().append(committedDefensiveEvent());

    const response = await get("?replay=1&initialState=SCARCITY");

    assert.equal(response.status, 400);
    const body: { error: string } = await response.json();
    assert.match(body.error, /Replay divergence/);
  });
});
