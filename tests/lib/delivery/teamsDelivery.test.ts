import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";

import {
  buildTeamsBriefMessage,
  isRetiredTeamsConnectorUrl,
  isTeamsWebhookUrl,
  mrkdwnToTextBlocks,
  teamsAlertMessage,
  type TeamsMessage,
} from "../../../lib/teams/teamsCard";
import { deliverTeamsBrief } from "../../../lib/teams/deliverTeamsBrief";
import { getTeamsWebhookStore, resetTeamsWebhookStore } from "../../../lib/teams/teamsWebhookStore";
import { getSlackWebhookStore, resetSlackWebhookStore } from "../../../lib/slack/slackWebhookStore";
import { teamsChannel } from "../../../lib/delivery/teams";
import { slackChannel } from "../../../lib/delivery/slack";
import { POST as teamsSubscribe } from "../../../app/api/teams/subscribe/route";
import { checkRegimeChange } from "../../../lib/alert/checkRegimeChange";
import { runMonthEndPulse } from "../../../lib/alert/monthEndPulse";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { macroSeries } from "../../../lib/macroSnapshot";
import { snapshotData } from "../../../lib/snapshot";
import { siteUrl } from "../../../lib/siteUrl";
import { FakeKv } from "../../fixtures/fakeKv";

/*
 * Microsoft Teams delivery (2026-12-04): the Monday brief, the mid-week alerts
 * and the month-end pulse, posted to the Workflows webhooks Teams channels
 * subscribe through the form, as Adaptive Cards built from the Slack text.
 */

const WORKFLOW_URL =
  "https://default0a1b2c3d4e5f.ab.environment.api.powerplatform.com:443/powerautomate/automations/direct/workflows/abc123/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=xyz";
const LEGACY_LOGIC_URL =
  "https://prod-12.westus.logic.azure.com:443/workflows/def456/triggers/manual/paths/invoke?api-version=2016-06-01&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=abc";
const CONNECTOR_URL = "https://contoso.webhook.office.com/webhookb2/abc@def/IncomingWebhook/ghi/jkl";

const payload = { text: "*Conditions: Guarded*\nAction: hold hiring\n\n> • pause new roles", recordDate: "2026-08-17" };

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  Reflect.deleteProperty(globalThis, "WHETHER_DURABLE_KV");
  resetTeamsWebhookStore();
  resetSlackWebhookStore();
});

const cardOf = (message: TeamsMessage) => {
  const attachment = message.attachments.at(0);
  assert.ok(attachment, "one attachment");
  assert.equal(attachment.contentType, "application/vnd.microsoft.card.adaptive");
  return attachment.content;
};

const textsOf = (message: TeamsMessage): string[] =>
  cardOf(message).body.flatMap((element) => (typeof element.text === "string" ? [element.text] : []));

const bodyString = (init?: RequestInit) => (typeof init?.body === "string" ? init.body : "");
const urlOf = (input: RequestInfo | URL) => (typeof input === "string" ? input : input instanceof URL ? input.href : input.url);

describe("Teams webhook URLs", () => {
  it("accepts a Workflows URL on the Power Platform host and a Logic Apps one", () => {
    assert.equal(isTeamsWebhookUrl(WORKFLOW_URL), true);
    assert.equal(isTeamsWebhookUrl(LEGACY_LOGIC_URL), true);
    assert.equal(isTeamsWebhookUrl(`  ${WORKFLOW_URL}  `), true, "pasted whitespace is trimmed");
  });

  it("refuses anything the server should not post to", () => {
    for (const url of [
      CONNECTOR_URL,
      "https://evil.example.com/workflows/a/triggers/manual/paths/invoke",
      "https://environment.api.powerplatform.com.evil.com/workflows/a/triggers/manual/paths/invoke",
      "https://evilenvironment.api.powerplatform.com/workflows/a/triggers/manual/paths/invoke",
      WORKFLOW_URL.replace("https://", "http://"),
      WORKFLOW_URL.replace(":443", ":8443"),
      WORKFLOW_URL.replace("https://", "https://user:pass@"),
      "https://x.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/a/triggers/manual",
      "https://hooks.slack.com/services/T0/B0/x",
      "not a url",
    ]) {
      assert.equal(isTeamsWebhookUrl(url), false, url);
    }
  });

  it("knows a retired connector webhook when it sees one", () => {
    assert.equal(isRetiredTeamsConnectorUrl(CONNECTOR_URL), true);
    assert.equal(isRetiredTeamsConnectorUrl("https://outlook.office.com/webhook/abc"), true);
    assert.equal(isRetiredTeamsConnectorUrl(WORKFLOW_URL), false);
  });
});

describe("Teams cards", () => {
  it("turns Slack markup into one TextBlock per line, in Teams markdown", () => {
    const blocks = mrkdwnToTextBlocks("*Bold* and _soft_ https://whether.work/x\nnext line\n\n> quoted");
    const texts = blocks.map((block) => block.text);
    assert.deepEqual(texts, [
      "**Bold** and _soft_ [https://whether.work/x](https://whether.work/x)",
      "next line",
      "quoted",
    ]);
    assert.deepEqual(blocks.map((block) => block.spacing), ["None", "None", "Medium"], "a blank line is space, not an empty block");
    assert.equal(blocks.at(-1)?.isSubtle, true, "a quoted line reads quieter, as Slack's bar does");
    assert.ok(blocks.every((block) => block.wrap === true));
  });

  it("opens the brief card on its first line, then the screenshot, with a button to the site", () => {
    const message = buildTeamsBriefMessage(payload.text, {
      recordDate: payload.recordDate,
      imageUrl: "https://whether.work/brief.png",
      fallbackText: "Conditions: Guarded",
    });
    const card = cardOf(message);
    assert.equal(card.version, "1.4");
    assert.equal(card.fallbackText, "Conditions: Guarded");
    const first = card.body.at(0);
    assert.equal(first?.text, "Conditions: Guarded", "the lead's bold marks give way to the card's own weight");
    assert.equal(first?.weight, "Bolder");
    assert.equal(card.body.at(1)?.type, "Image");
    assert.equal(card.body.at(1)?.url, "https://whether.work/brief.png");
    assert.deepEqual(textsOf(message).slice(1), ["Action: hold hiring", "• pause new roles"]);
    assert.deepEqual(card.actions, [{ type: "Action.OpenUrl", title: "Open the brief", url: siteUrl }]);
  });

  it("stays under Teams' 28 KB limit, cutting the tail between lines and saying so", () => {
    const long = ["Lead", ...Array.from({ length: 600 }, (_, index) => `• Line ${index}: ${"y".repeat(80)}`)].join("\n");
    const message = buildTeamsBriefMessage(long, { recordDate: "2026-08-17" });
    const bytes = new TextEncoder().encode(JSON.stringify(message)).length;
    assert.ok(bytes <= 27_000, `${bytes} bytes`);
    const texts = textsOf(message);
    assert.match(texts.at(-1) ?? "", /truncated/);
    assert.equal(texts.at(0), "Lead");
    assert.ok(texts.length > 100, "most of the brief survives");

    const short = buildTeamsBriefMessage(payload.text, { recordDate: payload.recordDate });
    assert.doesNotMatch(JSON.stringify(short), /truncated/);
  });

  it("gives every alert a header, its body and a button to the brief", () => {
    const message = teamsAlertMessage("Conditions changed", "*Sunny* → *Stormy*\nRead this week's guidance.");
    assert.deepEqual(textsOf(message), ["Conditions changed", "**Sunny** → **Stormy**", "Read this week's guidance."]);
    assert.equal(cardOf(message).actions.at(0)?.title, "View brief");
  });
});

describe("the Teams store", () => {
  it("keeps Teams webhooks apart from Slack ones, and refuses a non-Teams URL", async () => {
    Object.assign(globalThis, { WHETHER_DURABLE_KV: new FakeKv() });
    resetTeamsWebhookStore();
    resetSlackWebhookStore();
    await getTeamsWebhookStore().subscribe(WORKFLOW_URL, { channelName: "Leadership" });
    await getSlackWebhookStore().subscribe("https://hooks.slack.com/services/T0/B0/x");

    assert.deepEqual(await teamsChannel.listTargets(), [WORKFLOW_URL]);
    assert.deepEqual(await slackChannel.listTargets(), ["https://hooks.slack.com/services/T0/B0/x"]);
    await assert.rejects(getTeamsWebhookStore().subscribe("https://hooks.slack.com/services/T0/B0/x"), /Teams/);
  });
});

describe("Teams brief delivery", () => {
  it("reports skipped_unconfigured when no channel subscribed", async () => {
    const result = await deliverTeamsBrief({ webhookUrls: [], payload });
    assert.equal(result.ok, true);
    assert.equal(result.status, "skipped_unconfigured");
  });

  it("posts the brief as an Adaptive Card and reports posted", async () => {
    const sent: string[] = [];
    const capture: typeof fetch = async (_url, init) => {
      sent.push(bodyString(init));
      return new Response("", { status: 202 });
    };
    const result = await deliverTeamsBrief({ webhookUrls: [WORKFLOW_URL], payload, fetchImpl: capture });
    assert.equal(result.status, "posted");
    assert.equal(result.delivered, 1);
    assert.equal(result.recordDate, "2026-08-17");
    assert.match(sent.join(""), /application\/vnd\.microsoft\.card\.adaptive/);
    assert.match(sent.join(""), /Action: hold hiring/);
  });

  it("posts once per channel per week, so a second run skips", async () => {
    Object.assign(globalThis, { WHETHER_DURABLE_KV: new FakeKv() });
    const ok: typeof fetch = async () => new Response("", { status: 202 });
    const now = new Date("2026-08-17T14:00:00Z");
    const first = await deliverTeamsBrief({ webhookUrls: [WORKFLOW_URL], payload, fetchImpl: ok, now });
    const second = await deliverTeamsBrief({ webhookUrls: [WORKFLOW_URL], payload, fetchImpl: ok, now });
    assert.equal(first.status, "posted");
    assert.equal(second.status, "skipped_already_posted");
  });

  it("retires a workflow Teams says is gone and reports the failure in Teams' words", async () => {
    Object.assign(globalThis, { WHETHER_DURABLE_KV: new FakeKv() });
    resetTeamsWebhookStore();
    await getTeamsWebhookStore().subscribe(WORKFLOW_URL);
    const gone: typeof fetch = async () => new Response("", { status: 404 });

    const result = await deliverTeamsBrief({ payload, fetchImpl: gone });
    assert.equal(result.ok, false);
    assert.equal(result.status, "failed");
    assert.match(String(result.error), /Teams webhooks failed/);
    assert.deepEqual(await teamsChannel.listTargets(), [], "a deleted workflow stops counting as a target");
  });
});

describe("Teams subscribe route", () => {
  const post = (body: unknown) =>
    teamsSubscribe(
      new Request("http://localhost/api/teams/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

  it("refuses a URL that is not a Teams workflow", async () => {
    const response = await post({ webhookUrl: "https://evil.example.com/hook" });
    assert.equal(response.status, 400);
    const body: { ok: boolean; error: string } = await response.json();
    assert.match(body.error, /Send webhook alerts to a channel/);
  });

  it("says a retired connector webhook needs replacing with a workflow", async () => {
    const response = await post({ webhookUrl: CONNECTOR_URL });
    assert.equal(response.status, 400);
    const body: { ok: boolean; error: string } = await response.json();
    assert.match(body.error, /retired/);
  });

  it("posts a welcome card and registers the channel", async () => {
    let pinged = "";
    let pingBody = "";
    let pingSignal: unknown;
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      pinged = urlOf(input);
      pingBody = bodyString(init);
      pingSignal = init?.signal;
      return new Response("", { status: 202 });
    };

    const response = await post({ webhookUrl: WORKFLOW_URL, channelName: "Leadership" });
    assert.equal(response.status, 200);
    const body: Record<string, unknown> = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.channelName, "Leadership");
    assert.equal(pinged, WORKFLOW_URL);
    assert.match(pingBody, /Whether weekly brief connected/);
    assert.match(pingBody, /AdaptiveCard/);
    assert.ok(pingSignal instanceof AbortSignal, "the ping is bounded; the reader is waiting on the form");
    assert.deepEqual(await getTeamsWebhookStore().listActiveWebhooks(), [WORKFLOW_URL]);
  });

  it("does not register a workflow that refuses the welcome card", async () => {
    globalThis.fetch = async () => new Response("", { status: 403 });
    const response = await post({ webhookUrl: WORKFLOW_URL });
    assert.equal(response.status, 400);
    assert.deepEqual(await getTeamsWebhookStore().listActiveWebhooks(), []);
  });
});

describe("alerts and the month-end pulse on Teams", () => {
  it("posts a regime change to subscribed Teams channels as well as Slack ones", async () => {
    const kv = new FakeKv();
    Object.assign(globalThis, { WHETHER_DURABLE_KV: kv });
    const snapshot = buildOperatingSnapshot({
      treasury: { ...snapshotData, record_date: "2099-12-31", fetched_at: "2099-12-31T12:00:00.000Z" },
      macroSeries,
      now: new Date("2099-12-31T13:00:00.000Z"),
    });
    await kv.put("regime:last-known", snapshot.assessment.regime === "EXPANSION" ? "DEFENSIVE" : "EXPANSION");
    resetTeamsWebhookStore();
    resetSlackWebhookStore();
    await getTeamsWebhookStore().subscribe(WORKFLOW_URL);
    await getSlackWebhookStore().subscribe("https://hooks.slack.com/services/T0/B0/alerts");

    const posted: Array<{ url: string; body: string }> = [];
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      posted.push({ url: urlOf(input), body: bodyString(init) });
      return new Response("", { status: 202 });
    };

    const result = await checkRegimeChange({ snapshot });
    assert.equal(result.changed, true);
    const toTeams = posted.filter((entry) => entry.url === WORKFLOW_URL);
    assert.ok(toTeams.some((entry) => entry.body.includes("Conditions changed") && entry.body.includes("AdaptiveCard")));
    assert.ok(posted.some((entry) => entry.url === "https://hooks.slack.com/services/T0/B0/alerts"), "Slack still gets it");
  });

  it("posts the month-end pulse to Teams and counts it", async () => {
    Object.assign(globalThis, { WHETHER_DURABLE_KV: new FakeKv() });
    resetTeamsWebhookStore();
    await getTeamsWebhookStore().subscribe(WORKFLOW_URL);
    /* Far above the last bundled month-end's rates, so the month reads as changed. */
    const snapshot = buildOperatingSnapshot({
      treasury: {
        source: "US Treasury",
        record_date: "2099-12-31",
        fetched_at: "2099-12-31T09:00:00Z",
        isLive: true,
        yields: { oneMonth: 9.5, threeMonth: 9.4, twoYear: 8.9, tenYear: 7.2 },
      },
      macroSeries: [],
      now: new Date("2099-12-31T13:00:00.000Z"),
    });
    const bodies: string[] = [];
    globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      if (urlOf(input) === WORKFLOW_URL) bodies.push(bodyString(init));
      return new Response("", { status: 202 });
    };

    const result = await runMonthEndPulse({ snapshot, weeklyCall: snapshot.weeklyCall });
    assert.equal(result.changed, true, "precondition: the month must differ for the pulse to post at all");
    assert.equal(result.postedTeams, 1);
    assert.equal(bodies.length, 1);
    assert.match(bodies.join(""), /AdaptiveCard/);
  });
});
