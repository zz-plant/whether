import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { handleMcpRequest } from "../../../lib/mcp/httpMcpServer";
import { createWhetherMcpServer } from "../../../lib/mcp/server";
import { getPublishedBriefs } from "../../../lib/report/brief/publishedBriefs";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

const nth = <Item>(items: readonly Item[], index = 0): Item => {
  const item = items[index];
  if (item === undefined) throw new Error(`expected an item at ${index}, got ${items.length}`);
  return item;
};
const newest = nth(getPublishedBriefs()).slug;

serveUnreachableUpstreams();

/*
 * Prompts and resources are the parts of the server a person reaches for in a client's menu,
 * not ones a model calls. Each runs a tool from lib/agent/tools.ts, so these tests hold them
 * to that tool's answer, on the bundled reading the read path serves when upstreams are down.
 */

const rpc = async (method: string, params?: Record<string, unknown>) => {
  const response = await handleMcpRequest(
    new Request("https://whether.work/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params ? { params } : {}) }),
    }),
  );
  return response.json();
};

describe("MCP prompts and resources", () => {
  it("advertises both capabilities, without subscriptions, on both transports", async () => {
    const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
    assert.deepEqual(init.result.capabilities.prompts, { listChanged: false });
    assert.deepEqual(init.result.capabilities.resources, { subscribe: false, listChanged: false });
    // The stdio server is built by the same function; it must not lose what the remote one has.
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "0" });
    await Promise.all([createWhetherMcpServer("stdio").connect(serverSide), client.connect(clientSide)]);
    try {
      assert.deepEqual(client.getServerCapabilities()?.resources, { subscribe: false, listChanged: false });
      assert.equal((await client.listPrompts()).prompts.length, 7);
    } finally {
      await client.close();
    }
  });

  it("lists the state, the weekly brief and the newest published weeks", async () => {
    const { result } = await rpc("resources/list");
    const uris: string[] = result.resources.map((resource: { uri: string }) => resource.uri);
    assert.deepEqual(uris.slice(0, 2), ["whether://state", "whether://brief/weekly"]);
    assert.equal(nth(uris, 2), `whether://weeks/${newest}`);
    const templates = await rpc("resources/templates/list");
    assert.equal(templates.result.resourceTemplates[0].uriTemplate, "whether://weeks/{week}");
  });

  it("reads the state as get_state answers it", async () => {
    const { result } = await rpc("resources/read", { uri: "whether://state" });
    const [content] = result.contents;
    assert.equal(content.mimeType, "application/json");
    const state = JSON.parse(content.text);
    assert.equal(typeof state.headline, "string");
    assert.equal(typeof state.automation.ready, "boolean");
  });

  it("reads a published week through the template, and refuses one that was never published", async () => {
    const week = nth(getPublishedBriefs(), 1).slug;
    const { result } = await rpc("resources/read", { uri: `whether://weeks/${week}` });
    assert.equal(JSON.parse(result.contents[0].text).slug, week);

    const missing = await rpc("resources/read", { uri: "whether://weeks/1999-w01" });
    assert.equal(missing.error.code, -32602);
    assert.match(missing.error.message, /No brief was published for 1999-w01/);
    const unknown = await rpc("resources/read", { uri: "https://example.com/" });
    assert.equal(unknown.error.code, -32602);
  });

  it("reads a week written the way a client may fill the template, and refuses a malformed one as the caller's", async () => {
    const { result } = await rpc("resources/read", { uri: `whether://weeks/${newest.replace(/-w0?/, "-W")}` });
    assert.equal(JSON.parse(result.contents[0].text).slug, newest);
    for (const uri of ["whether://weeks/%E0", "whether://weeks/last-week"]) {
      const refused = await rpc("resources/read", { uri });
      assert.equal(refused.error.code, -32602, uri);
    }
  });

  it("lists seven prompts with their arguments", async () => {
    const { result } = await rpc("prompts/list");
    assert.deepEqual(result.prompts.map((prompt: { name: string }) => prompt.name), [
      "check-plan",
      "answer-question",
      "should-we-hire",
      "should-we-raise",
      "should-we-cut-burn",
      "share-this-week",
      "what-changed",
    ]);
    const checkPlan = result.prompts[0];
    assert.deepEqual(checkPlan.arguments.map((arg: { name: string; required: boolean }) => [arg.name, arg.required]), [["plan", true], ["runway_months", false]]);
  });

  it("carries the stress test's verdict and the state inside check-plan", async () => {
    const { result } = await rpc("prompts/get", { name: "check-plan", arguments: { plan: "Sign a three-year cloud commitment", runway_months: "18" } });
    const [message] = result.messages;
    assert.equal(message.role, "user");
    const text: string = message.content.text;
    assert.match(text, /Plan: Sign a three-year cloud commitment/);
    const testJson = nth(nth(text.split("Stress test (stress_test_plan):\n"), 1).split("\n\n"));
    assert.ok("verdict" in JSON.parse(testJson), "the verdict arrives as data");
    assert.match(text, /This week's state \(get_state\):\n\{/);
    assert.match(text, /automation\.ready is false/);
    assert.doesNotMatch(text, /not a number of months/);
  });

  it("tells the model when a runway could not be read, instead of dropping it", async () => {
    const { result } = await rpc("prompts/get", { name: "check-plan", arguments: { plan: "Hire two engineers", runway_months: "about a year" } });
    assert.match(result.messages[0].content.text, /The runway given \("about a year"\) is not a number of months/);
    const months = await rpc("prompts/get", { name: "check-plan", arguments: { plan: "Hire two engineers", runway_months: "18 months" } });
    assert.doesNotMatch(months.result.messages[0].content.text, /not a number of months/);
  });

  it("passes on get_answer's refusal instead of failing the prompt", async () => {
    const { result } = await rpc("prompts/get", { name: "answer-question", arguments: { question: "what colour is the sky" } });
    assert.match(result.messages[0].content.text, /"refused":"No answer/);
  });

  it("builds share-this-week from the standup line and the state", async () => {
    const { result } = await rpc("prompts/get", { name: "share-this-week" });
    const text: string = result.messages[0].content.text;
    assert.match(text, /Standup line \(get_standup_line\):\n\{"standupLine"/);
    // The prompt's own words, before the data it carries: the guidance never presumes a team, a board or an approver.
    const instructions = text.slice(0, text.indexOf("Standup line (get_standup_line):"));
    assert.doesNotMatch(instructions, /\b(your|the) (team|teams|engineers|board|manager|approver|leadership)\b/i, "it presumes no team or board");
  });

  it("lists the one-tap questions with nothing to type", async () => {
    const { result } = await rpc("prompts/list");
    for (const name of ["should-we-hire", "should-we-raise", "should-we-cut-burn", "share-this-week"]) {
      const prompt = result.prompts.find((candidate: { name: string }) => candidate.name === name);
      assert.ok(prompt, name);
      assert.deepEqual(prompt.arguments, [], `${name} takes no argument, so a client can show it as one tap`);
    }
  });

  it("carries the answer page each one-tap question names, not a refusal", async () => {
    const pages: Record<string, string> = {
      "should-we-hire": "should-we-freeze-or-selectively-hire",
      "should-we-raise": "should-startups-raise-capital-now",
      "should-we-cut-burn": "when-should-startups-cut-burn",
    };
    for (const [name, slug] of Object.entries(pages)) {
      const { result } = await rpc("prompts/get", { name });
      const text: string = result.messages[0].content.text;
      const answer = JSON.parse(nth(text.split("Answer (get_answer):\n"), 1));
      assert.equal(answer.slug, slug, name);
      assert.equal(typeof answer.currentStanding.recordDate, "string", `${name} carries the reading's date`);
      assert.match(text, /Quote the reading's date and link the page/);
      const instructions = text.slice(0, text.indexOf("Answer (get_answer):"));
      assert.doesNotMatch(instructions, /\b(your|the) (team|teams|engineers|board|manager|approver|leadership)\b/i, `${name} presumes no team or board`);
    }
  });

  it("builds what-changed from get_changes_since and the state, with or without a week", async () => {
    const recent = await rpc("prompts/get", { name: "what-changed" });
    const recentText: string = recent.result.messages[0].content.text;
    assert.match(recentText, /over the last eight published weeks/);
    const changesJson = nth(nth(recentText.split("Changes (get_changes_since):\n"), 1).split("\n\n"));
    const changes = JSON.parse(changesJson);
    assert.equal(changes.type, "published_changes");
    assert.equal(changes.since, null);
    assert.match(recentText, /This week's state \(get_state\):\n\{/);

    const week = nth(getPublishedBriefs(), 1).slug;
    const since = await rpc("prompts/get", { name: "what-changed", arguments: { since: week } });
    const sinceText: string = since.result.messages[0].content.text;
    assert.match(sinceText, new RegExp(`changed since ${week}\\?`));
    const sinceChanges = JSON.parse(nth(nth(sinceText.split("Changes (get_changes_since):\n"), 1).split("\n\n")));
    assert.equal(sinceChanges.since, week);
    assert.equal(sinceChanges.nextSince, newest);
  });

  it("passes on a week what-changed cannot read instead of failing the prompt", async () => {
    const { result } = await rpc("prompts/get", { name: "what-changed", arguments: { since: "last month" } });
    assert.match(result.messages[0].content.text, /"refused":"since must be a week slug/);
  });

  it("refuses an unknown prompt and a missing required argument as invalid params", async () => {
    const unknown = await rpc("prompts/get", { name: "nope" });
    assert.equal(unknown.error.code, -32602);
    assert.match(unknown.error.message, /Available: check-plan/);
    const missing = await rpc("prompts/get", { name: "check-plan", arguments: {} });
    assert.equal(missing.error.code, -32602);
    assert.match(missing.error.message, /needs plan/);
  });
});
