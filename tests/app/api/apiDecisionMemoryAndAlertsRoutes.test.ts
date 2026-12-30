import assert from "node:assert/strict";
import { beforeEach, describe, it } from "bun:test";
import { GET as getAlertDeliveriesRoute, POST as postAlertDeliveriesRoute } from "../../../app/api/alert-deliveries/route";
import {
  getRegimeAlertRepository,
  resetRegimeAlertRepository,
  type AlertDeliveryEvent,
} from "../../../lib/storage/regimeAlertRepository";

describe("alert routes", () => {
  beforeEach(() => {
    resetRegimeAlertRepository();
  });

  /** Narrow the response instead of asserting a shape onto it. */
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null;

  it("lists delivery events for one client without leaking another's", async () => {
    const repository = getRegimeAlertRepository();
    const deliveryFor = (clientId: string, channel: AlertDeliveryEvent["channel"]): AlertDeliveryEvent => ({
      eventId: `${clientId}-${channel}`,
      sourceVersion: "v1",
      canonicalTimestampSource: "request-received-at",
      id: `${clientId}-${channel}`,
      clientId,
      alertId: "alert-1",
      channel,
      deliveredAt: "2026-02-16T00:00:00.000Z",
      status: "sent",
      summary: "regime moved",
    });

    await repository.appendDelivery(deliveryFor("abc", "email"));
    await repository.appendDelivery(deliveryFor("abc", "slack"));
    await repository.appendDelivery(deliveryFor("other-client", "email"));

    Object.assign(globalThis, { WHETHER_CRON_SECRET: "test-cron-secret" });
    const get = await getAlertDeliveriesRoute(
      new Request("http://localhost/api/alert-deliveries?clientId=abc", {
        headers: { authorization: "Bearer test-cron-secret" },
      }),
    );
    Reflect.deleteProperty(globalThis, "WHETHER_CRON_SECRET");

    assert.equal(get.status, 200);
    const body: unknown = await get.json();
    assert.ok(isRecord(body), "responds with an object");
    assert.ok(Array.isArray(body.deliveries), "responds with a delivery list");
    assert.equal(body.deliveries.length, 2);
    assert.equal(body.count, 2);
    assert.equal(body.clientId, "abc");
    assert.ok(
      body.deliveries.every((delivery) => isRecord(delivery) && delivery.clientId === "abc"),
      "every listed delivery belongs to the requested client",
    );
  });

  // The guard used to read "reject if a secret is configured and does not match", so a
  // deployment without WHETHER_CRON_SECRET served every client's delivery history to
  // anyone who asked. Misconfiguration should close this, not open it.
  it("refuses to list deliveries without cron credentials, and when no secret is set", async () => {
    const unconfigured = await getAlertDeliveriesRoute(
      new Request("http://localhost/api/alert-deliveries?clientId=abc"),
    );
    assert.equal(unconfigured.status, 503, "fails closed when no secret is configured");

    Object.assign(globalThis, { WHETHER_CRON_SECRET: "test-cron-secret" });
    const wrongToken = await getAlertDeliveriesRoute(
      new Request("http://localhost/api/alert-deliveries?clientId=abc", {
        headers: { authorization: "Bearer not-the-secret" },
      }),
    );
    Reflect.deleteProperty(globalThis, "WHETHER_CRON_SECRET");
    assert.equal(wrongToken.status, 401);
  });

  // The unauthenticated branch this replaces appended a row with status "sent" for every
  // enabled channel without contacting one, so anyone could write delivery records for
  // sends that never happened — and the panel read them back as "Delivered to N channels".
  it("refuses to record deliveries for an unauthenticated caller", async () => {
    const repository = getRegimeAlertRepository();

    const response = await postAlertDeliveriesRoute(
      new Request("http://localhost/api/alert-deliveries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientId: "abc", alertId: "alert-1" }),
      }),
    );

    assert.ok(response.status === 401 || response.status === 503, `refused, got ${response.status}`);

    const listed = await repository.listDeliveries({ limit: 10 });
    assert.deepEqual(listed.deliveries, [], "nothing was written");
  });
});
