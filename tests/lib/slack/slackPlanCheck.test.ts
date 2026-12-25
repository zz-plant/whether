/**
 * #1783: a plan checked in Slack gets the answer the site gives, seen only by the person who asked.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { macroSeries } from "../../../lib/macroSnapshot";
import { buildOperatingSnapshot } from "../../../lib/operatingState/snapshot";
import { resetOperatingSnapshotStore } from "../../../lib/operatingState/snapshotStore";
import { snapshotData } from "../../../lib/snapshot";
import { z } from "zod";
import { matchDecisionPage } from "../../../app/answers/decisionPages";
import { POST as command } from "../../../app/api/slack/command/route";
import { POST as actions } from "../../../app/api/webhooks/slack/actions/route";
import { NextRequest } from "next/server";
import { EMPTY_OPERATOR_PROFILE } from "../../../lib/operatorProfile";
import { answerAskedDecision } from "../../../lib/report/home/askDecision";
import { buildSlackPlanReply, buildSlackStandupReply, SLACK_HELP, type SlackReply } from "../../../lib/slack/planCheck";
import { buildLateCycleAssessmentFixture } from "../../fixtures/reportFixtures";
import { slackSignatureHeaders } from "../../fixtures/slackSignature";
import { requestUrl } from "../../fixtures/requestTarget";

const assessment = buildLateCycleAssessmentFixture();
const reading = { assessment, recordDateLabel: "Dec 21, 2026", current: true };
const check = (text: string, over: Partial<typeof reading> = {}) =>
  buildSlackPlanReply({ text, reading: { ...reading, ...over }, findAnswer: matchDecisionPage });
const shown = (reply: SlackReply) => reply.blocks.map((block) => block.text?.text ?? block.elements?.map((element) => element.text).join(" ") ?? "").join("\n");

describe("a plan checked in Slack", () => {
  it("gives the site's own call for the same words", () => {
    for (const text of ["hire 2 SDRs at $90k each", "sign a $120k annual AWS commit", "contract-to-hire designer at $8k/mo for 3 months"]) {
      const site = answerAskedDecision({ text, assessment, profile: EMPTY_OPERATOR_PROFILE, stage: null, findAnswer: matchDecisionPage });
      assert.ok(site.kind === "graded", text);
      assert.equal(check(text).text, `${site.call}. ${site.why}`);
    }
  });

  it("names the line the area waits on, with the scores now", () => {
    assert.match(shown(check("hire 2 SDRs")), /Restart the held roles when funding pressure falls below \d+ .* Funding pressure is \d+ and risk appetite is \d+ now\./);
  });

  it("names no line for a plan that fits because it can be undone", () => {
    const reply = shown(check("contract-to-hire designer at $8k/mo for 3 months"));
    assert.match(reply, /can be undone/);
    assert.doesNotMatch(reply, /Restart/);
  });

  it("reads the way people write in a channel", () => {
    assert.match(check("Can we open two senior backend roles this quarter?").text, /^Hold this week\. Hiring is on hold\./);
  });

  it("says so for a plan it has no rules for, a cut and a message with no plan", () => {
    assert.match(shown(check("raise our price from $9 to $19")), /should-startups-raise-prices-now\|/);
    assert.match(check("pause hiring").text, /only cuts or pauses/);
    assert.match(check("lunch?").text, /couldn't tell what this commits you to/);
    assert.equal(check("  "), SLACK_HELP);
  });

  it("cannot be made to ping the channel or show a disguised link", () => {
    const reply = shown(check("hire 2 <!channel> <@U123> <https://evil.example|SDRs> & <b>more</b>"));
    assert.doesNotMatch(reply, /<!|<@|evil\.example|<b>/);
    assert.match(reply, /&amp; &lt;b&gt;more/);
  });

  it("says when the reading is not a current one", () => {
    assert.match(shown(check("hire 2 SDRs", { current: false })), /This isn't current\. It's the last saved reading, from Dec 21, 2026/);
  });

  it("gives a standup three lines", () => {
    const reply = buildSlackStandupReply({ status: "The guidance hasn't changed. Keep your current pace.", onHold: ["Hiring", "Spending"], changesIf: "Conditions change if: x.", reading });
    assert.equal(reply.blocks[0]?.text?.text, "• The guidance hasn't changed. Keep your current pace.\n• On hold: Hiring, Spending.\n• Conditions change if: x.");
  });
});

const SECRET = "slack-signing-secret-for-plan-checks";
const originalSecret = process.env.SLACK_SIGNING_SECRET;
const originalFetch = globalThis.fetch;
let posted: { url: string; body: Record<string, unknown> }[] = [];

const signed = (url: string, fields: Record<string, string>, secret = SECRET) => {
  const body = new URLSearchParams(fields).toString();
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...slackSignatureHeaders(body, secret) },
    body,
  });
};
const COMMAND_URL = "http://localhost/api/slack/command";
const ACTIONS_URL = "http://localhost/api/webhooks/slack/actions";
const RESPONSE_URL = "https://hooks.slack.com/actions/T1/2/3";

const until = async (done: () => boolean) => {
  for (let waited = 0; !done() && waited < 4_000; waited += 20) await new Promise((resolve) => setTimeout(resolve, 20));
};

/* The routes read a stored week, so an answer never waits on a data source or leaves one in the store for the next file. */
beforeEach(async () => {
  await resetOperatingSnapshotStore().write(buildOperatingSnapshot({ treasury: snapshotData, macroSeries, now: new Date("2026-08-31T12:00:00.000Z") }));
  process.env.SLACK_SIGNING_SECRET = SECRET;
  posted = [];
  const slackOnly = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = requestUrl(input);
    if (!url.startsWith("https://hooks.slack.com/")) throw new TypeError("fetch failed: upstream is unreachable in this test");
    posted.push({ url, body: z.record(z.string(), z.unknown()).parse(JSON.parse(z.string().parse(init?.body))) });
    return new Response("ok");
  };
  globalThis.fetch = Object.assign(slackOnly, { preconnect: () => {} });
});

afterEach(() => {
  resetOperatingSnapshotStore();
  globalThis.fetch = originalFetch;
  if (originalSecret === undefined) delete process.env.SLACK_SIGNING_SECRET;
  else process.env.SLACK_SIGNING_SECRET = originalSecret;
});

const replyOf = async (response: Response) => z.object({ response_type: z.literal("ephemeral"), text: z.string() }).parse(await response.json());

describe("POST /api/slack/command", () => {
  it("refuses a request Slack did not sign", async () => {
    const response = await command(signed(COMMAND_URL, { command: "/whether", text: "hire 2 SDRs" }, "another-secret"));
    assert.equal(response.status, 401);
  });

  it("answers a plan and a standup to the person who typed it, and says the reading is a saved one", async () => {
    for (const text of ["hire 2 SDRs", "standup"]) {
      const response = await command(signed(COMMAND_URL, { command: "/whether", text, response_url: RESPONSE_URL }));
      assert.equal(response.status, 200);
      const reply = await replyOf(response);
      if (reply.text.startsWith("Checking")) {
        await until(() => posted.length > 0);
        assert.equal(posted[0]?.url, RESPONSE_URL);
      } else {
        assert.doesNotMatch(reply.text, /couldn't read/);
      }
      posted = [];
    }
  });

  it("answers an empty command with help, and a body with no command with 400", async () => {
    assert.equal((await replyOf(await command(signed(COMMAND_URL, { command: "/whether", text: "" })))).text, SLACK_HELP.text);
    assert.equal((await command(signed(COMMAND_URL, { text: "hire" }))).status, 400);
  });
});

describe("Check with Whether, on a message", () => {
  const shortcut = (over: Record<string, unknown> = {}) => ({
    payload: JSON.stringify({ type: "message_action", callback_id: "check_plan", response_url: RESPONSE_URL, message: { text: "Can we hire 2 SDRs?" }, ...over }),
  });

  it("takes the message at once and answers beside it, for one person", async () => {
    const response = await actions(signed(ACTIONS_URL, shortcut()));
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "", "Slack shows an error for a shortcut answered with a body");
    await until(() => posted.length > 0);
    assert.equal(posted[0]?.url, RESPONSE_URL);
    assert.equal(posted[0]?.body.response_type, "ephemeral");
    assert.equal(posted[0]?.body.replace_original, false);
    assert.match(JSON.stringify(posted[0]?.body.blocks), /Can we hire 2 SDRs\?/);
  });

  it("answers nowhere but Slack, and only its own shortcut", async () => {
    await actions(signed(ACTIONS_URL, shortcut({ response_url: "https://evil.example/x" })));
    await actions(signed(ACTIONS_URL, shortcut({ callback_id: "someone_elses" })));
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(posted, []);
  });
});

describe("the Slack app's manifest", () => {
  const manifest = z
    .object({
      features: z.object({
        slash_commands: z.array(z.object({ command: z.string(), url: z.string(), description: z.string() })),
        shortcuts: z.array(z.object({ name: z.string().max(24), type: z.string(), callback_id: z.string(), description: z.string().max(150) })),
      }),
      oauth_config: z.object({ scopes: z.object({ bot: z.array(z.string()) }) }),
      settings: z.object({ interactivity: z.object({ request_url: z.string() }) }),
    })
    .parse(JSON.parse(readFileSync("docs/developer/slack/manifest.json", "utf8")));

  it("points at the routes above and asks for nothing that reads messages", () => {
    assert.deepEqual(manifest.features.slash_commands.map(({ command, url }) => [command, new URL(url).pathname]), [["/whether", "/api/slack/command"]]);
    assert.deepEqual(manifest.features.shortcuts.map(({ type, callback_id }) => [type, callback_id]), [["message", "check_plan"]]);
    assert.equal(new URL(manifest.settings.interactivity.request_url).pathname, "/api/webhooks/slack/actions");
    assert.deepEqual(manifest.oauth_config.scopes.bot, ["commands"]);
  });
});
