import assert from "node:assert/strict";
import { afterEach, describe, it } from "bun:test";
import { readJsonObject } from "../../../lib/api/jsonBody";
import { POST as emailSubscribe } from "../../../app/api/email/subscribe/route";
import { POST as emailSuppress } from "../../../app/api/email/suppress/route";
import { POST as legacySubscribe } from "../../../app/api/subscribe/route";
import { POST as slackSubscribe } from "../../../app/api/slack/subscribe/route";
import { POST as teamsSubscribe } from "../../../app/api/teams/subscribe/route";
import { POST as mcpPost } from "../../../app/api/mcp/route";
import { resetSubscriberStore } from "../../../lib/email/subscriberStore";

const post = (url: string, body: string, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body });

/*
 * `request.json().catch(() => ({}))` covered a body that does not parse but not one that
 * parses to null: `null.email` then threw inside the route's try block and answered 500.
 */
describe("readJsonObject", () => {
  it("answers {} for anything that is not a JSON object", async () => {
    for (const body of ["{not json", "null", "[1]", "7", '"text"']) {
      assert.deepEqual(await readJsonObject(post("http://localhost/x", body)), {}, body);
    }
    assert.deepEqual(await readJsonObject(post("http://localhost/x", '{"email":"a@b.co"}')), { email: "a@b.co" });
  });
});

describe("routes that read named fields from a JSON body", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "WHETHER_CRON_SECRET");
    resetSubscriberStore();
  });

  it("answer a null body with a 400, not a 500", async () => {
    Object.assign(globalThis, { WHETHER_CRON_SECRET: "secret" });
    const responses = await Promise.all([
      emailSubscribe(post("http://localhost/api/email/subscribe", "null")),
      emailSuppress(post("http://localhost/api/email/suppress", "null", { authorization: "Bearer secret" })),
      legacySubscribe(post("http://localhost/api/subscribe", "null")),
      slackSubscribe(post("http://localhost/api/slack/subscribe", "null")),
      teamsSubscribe(post("http://localhost/api/teams/subscribe", "null")),
      mcpPost(post("http://localhost/api/mcp?tool=subscribe", "null")),
    ]);
    assert.deepEqual(responses.map((response) => response.status), [400, 400, 400, 400, 400, 400]);
  });

  it("answer an email that is not a string with a 400 on the MCP subscribe tool", async () => {
    const response = await mcpPost(post("http://localhost/api/mcp?tool=subscribe", '{"email":5}'));
    assert.equal(response.status, 400);
  });

  /* An address with an @ that the store cannot normalize is the caller's input, not a fault. */
  it("answer an address the store refuses with a 400", async () => {
    const response = await emailSubscribe(post("http://localhost/api/email/subscribe", '{"email":"me@gmail"}'));
    assert.equal(response.status, 400);
    const body: { error: string } = await response.json();
    assert.equal(body.error, "Valid email required.");
  });
});
