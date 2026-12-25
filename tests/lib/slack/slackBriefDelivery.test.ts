import assert from "node:assert/strict";
import { describe, it } from "bun:test";

import {
  buildSlackBriefBlocks,
  deliverSlackBrief,
  isSlackWebhookUrl,
} from "../../../lib/slack/deliverSlackBrief";
import { slackChannel } from "../../../lib/delivery/slack";
import { resetSlackWebhookStore } from "../../../lib/slack/slackWebhookStore";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { liveMacroSeries } from "../../fixtures/reportFixtures";
import { snapshotData } from "../../../lib/snapshot";

const payload = { text: "Posture: Guarded\nAction: hold hiring", recordDate: "2026-08-17" };

const fetchStub = (status: number): typeof fetch =>
  (async () => new Response(status === 200 ? "ok" : "no_service", { status })) as typeof fetch;

describe("Slack brief delivery", () => {
  it("reports skipped_unconfigured when no webhook exists — never a fake post", async () => {
    const result = await deliverSlackBrief({ webhookUrls: [], payload });
    assert.equal(result.ok, true);
    assert.equal(result.status, "skipped_unconfigured");
    assert.equal(result.delivered, 0);
  });

  it("posts the full brief text and reports posted", async () => {
    let sentBody: string | undefined;
    const capture: typeof fetch = (async (_url: unknown, init?: RequestInit) => {
      sentBody = typeof init?.body === "string" ? init.body : undefined;
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    const result = await deliverSlackBrief({
      webhookUrls: ["https://hooks.slack.com/services/T0/B0/x"],
      payload,
      fetchImpl: capture,
    });

    assert.equal(result.status, "posted");
    assert.equal(result.delivered, 1);
    assert.match(String(sentBody), /Posture: Guarded/);
    /* No title header (2026-11-25): the post and its notification preview open on the brief's
       own first line, which on a real week is the dated answer. */
    assert.match(String(sentBody), /"text":"Posture: Guarded"\}$/, "the preview is the post's first line");
    assert.doesNotMatch(String(sentBody), /"type":"header"/);
  });

  it("reports partial with an error when one of two webhooks fails", async () => {
    let call = 0;
    const flaky: typeof fetch = (async () => {
      call += 1;
      return new Response(call === 1 ? "ok" : "gone", { status: call === 1 ? 200 : 410 });
    }) as typeof fetch;

    const result = await deliverSlackBrief({
      webhookUrls: [
        "https://hooks.slack.com/services/T0/B0/a",
        "https://hooks.slack.com/services/T0/B0/b",
      ],
      payload,
      fetchImpl: flaky,
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, "partial");
    assert.equal(result.delivered, 1);
    assert.match(String(result.error), /1\/2/);
  });

  it("reports failed when every webhook rejects", async () => {
    const result = await deliverSlackBrief({
      webhookUrls: ["https://hooks.slack.com/services/T0/B0/a"],
      payload,
      fetchImpl: fetchStub(500),
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, "failed");
  });

  it("only accepts hooks.slack.com URLs from the environment", async () => {
    assert.equal(isSlackWebhookUrl("https://hooks.slack.com/services/T0/B0/x"), true);
    assert.equal(isSlackWebhookUrl("https://evil.example.com/hook"), false);

    const previous = process.env.SLACK_WEBHOOK_URL;
    process.env.SLACK_WEBHOOK_URL = "https://evil.example.com/hook";
    resetSlackWebhookStore();
    try {
      assert.deepEqual(await slackChannel.listTargets(), []);
    } finally {
      if (previous === undefined) delete process.env.SLACK_WEBHOOK_URL;
      else process.env.SLACK_WEBHOOK_URL = previous;
    }
  });

  /* The Monday post outgrew one section in October 2026 and was cut mid-word. */
  it("carries a brief past Slack's section limit whole, across sections split between lines", () => {
    const lines = Array.from({ length: 60 }, (_, index) => `• Line ${index}: ${"y".repeat(80)}`);
    const brief = lines.join("\n");
    const sections = buildSlackBriefBlocks(brief, "2026-08-17").flatMap((block) =>
      block.type === "section" && "text" in block && typeof block.text?.text === "string" ? [block.text.text] : [],
    );
    assert.ok(sections.length > 1, "more than one section");
    for (const text of sections) assert.ok(text.length <= 3000, `${text.length} characters`);
    assert.equal(sections.join("\n"), brief, "nothing cut, no line split");
    assert.doesNotMatch(sections.join("\n"), /truncated/);

    const oneLine = buildSlackBriefBlocks("x".repeat(4000), "2026-08-17").flatMap((block) =>
      block.type === "section" && "text" in block && typeof block.text?.text === "string" ? [block.text.text] : [],
    );
    assert.equal(oneLine.join(""), "x".repeat(4000), "a line longer than a section is split inside it");
  });

  it("delivers to webhooks registered in SlackWebhookStore", async () => {
    const { getSlackWebhookStore, resetSlackWebhookStore } = await import("../../../lib/slack/slackWebhookStore");
    resetSlackWebhookStore();
    const store = getSlackWebhookStore();
    await store.subscribe("https://hooks.slack.com/services/T0/B0/store-test");

    const deliveredUrls: string[] = [];
    const capture: typeof fetch = (async (input: unknown) => {
      deliveredUrls.push(String(input));
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    const result = await deliverSlackBrief({
      payload,
      fetchImpl: capture,
    });

    assert.equal(result.ok, true);
    assert.equal(result.status, "posted");
    assert.equal(deliveredUrls.includes("https://hooks.slack.com/services/T0/B0/store-test"), true);
  });

  it("auto-deactivates revoked (410) webhooks on delivery failure", async () => {
    const { getSlackWebhookStore, resetSlackWebhookStore } = await import("../../../lib/slack/slackWebhookStore");
    resetSlackWebhookStore();
    const store = getSlackWebhookStore();
    await store.subscribe("https://hooks.slack.com/services/T0/B0/revoked-hook");

    const goneFetch: typeof fetch = async () => new Response("gone", { status: 410 });

    const result = await deliverSlackBrief({
      payload,
      fetchImpl: goneFetch,
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, "failed");

    // Webhook should be deactivated
    const active = await store.listActiveWebhooks();
    assert.equal(active.includes("https://hooks.slack.com/services/T0/B0/revoked-hook"), false);
  });

  it("builds the brief from the given operating snapshot instead of a second report read", async () => {
    const snapshot = buildOperatingSnapshot({
      /* `snapshotData` is the bundled fallback (isLive: false), which the
         publish guard rightly refuses. Flip it to a live reading so the test
         is about the read path, not about fallback policy. */
      treasury: {
        ...snapshotData,
        isLive: true,
        fallback_at: undefined,
        fallback_reason: undefined,
        record_date: "2099-12-31",
        fetched_at: "2099-12-31T12:00:00.000Z",
      },
      macroSeries: liveMacroSeries,
      now: new Date("2099-12-31T13:00:00.000Z"),
    });

    /* Any outbound read would blow up the test, which is the point: with a
       snapshot in hand the deliverer must not reassemble the report. */
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new Error("snapshot path must not read the report");
    };

    try {
      let sentBody = "";
      const capture: typeof fetch = async (_url: RequestInfo | URL, init?: RequestInit) => {
        sentBody = typeof init?.body === "string" ? init.body : "";
        return new Response("ok", { status: 200 });
      };

      const result = await deliverSlackBrief({
        webhookUrls: ["https://hooks.slack.com/services/T0/B0/x"],
        snapshot,
        now: new Date("2099-12-31T13:00:00.000Z"),
        fetchImpl: capture,
      });

      assert.equal(result.status, "posted");
      assert.equal(result.delivered, 1);
      /* The answer first, in the post and in the notification preview; the title on the source line (2026-11-25). */
      assert.match(sentBody, /"text":"\*This week \([A-Z][a-z]{2} \d{1,2}, \d{4}\): /);
      assert.match(sentBody, /"text":"This week \(/, "the notification preview is the answer");
      assert.match(sentBody, /Whether Weekly Brief · Source: /);
      assert.doesNotMatch(sentBody, /"type":"header"/);
      assert.match(sentBody, /Conditions:/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
