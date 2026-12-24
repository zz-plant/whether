import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { sha256Hex } from "../../../lib/crypto";
import { resetSubscriberStore } from "../../../lib/email/subscriberStore";
import { KvIngestionStore } from "../../../lib/ingestion/store";
import { resetSlackWebhookStore } from "../../../lib/slack/slackWebhookStore";
import { DurableEventLog } from "../../../lib/storage/eventLog";
import { FakeKv } from "../../fixtures/fakeKv";

/*
 * A truncated or hand-edited KV value used to reach `JSON.parse` bare in these reads, so one
 * bad record threw out of an unsubscribe, a subscribe, a webhook retirement or the report's
 * own read. Each now reads such a value as no record, like one that fails validation.
 */
describe("a stored record that does not parse", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
    resetSubscriberStore();
    resetSlackWebhookStore();
  });

  it("does not throw out of an unsubscribe or a lookup", async () => {
    const kv = new FakeKv();
    kv.entries.set("email:token:tok-1", "a@example.com");
    kv.entries.set("email:sub:a@example.com", "{truncated");
    Object.assign(globalThis, { WHETHER_DURABLE_KV: kv });
    const store = resetSubscriberStore();

    assert.equal(await store.unsubscribe("tok-1"), false);
    assert.equal(await store.getSubscriberByEmail("a@example.com"), null);
  });

  it("does not throw out of a webhook retirement or lookup", async () => {
    const url = "https://hooks.slack.com/services/T0/B0/x";
    const kv = new FakeKv();
    kv.entries.set(`slack:sub:${await sha256Hex(url)}`, "{truncated");
    Object.assign(globalThis, { WHETHER_DURABLE_KV: kv });
    const store = resetSlackWebhookStore();

    assert.equal(await store.deactivateByUrl(url), false);
    assert.equal(await store.getSubscriptionByUrl(url), null);
  });

  it("reads as no materialized model, so the report ingests as on a cold store", async () => {
    const kv = new FakeKv();
    const store = new KvIngestionStore(kv);

    kv.entries.set("ingestion:materialized:latest", "{truncated");
    assert.equal(await store.readLatestMaterialized(), null);
    kv.entries.set("ingestion:materialized:latest", JSON.stringify({ model: "not a model" }));
    assert.equal(await store.readLatestMaterialized(), null);
  });

  it("reads as no latest event", async () => {
    const kv = new FakeKv();
    kv.entries.set("meta:topic:index", "0");
    kv.entries.set("topic:000000000000", "{truncated");

    assert.equal(await new DurableEventLog("topic", kv).latest(), null);
  });
});
