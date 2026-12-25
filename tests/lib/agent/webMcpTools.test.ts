import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "bun:test";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv-provider.js";
import { listAgentTools } from "../../../lib/agent/tools";
import { offerWebMcpTools } from "../../../lib/agent/webMcp";
import { handleMcpRequest } from "../../../lib/mcp/httpMcpServer";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/*
 * The page put an object of its own at `document.modelContext` and never called `registerTool`,
 * so no browser agent was ever offered a tool, and the only test read the request it would have
 * sent. These stand in for the browser, in both shapes its API has, and answer the page's
 * requests from the real MCP server.
 */

type Execute = (input?: Record<string, unknown>) => Promise<unknown>;
type Registered = { tool: Record<string, unknown> & { name: string; execute: Execute }; signal: AbortSignal };

const stubBrowser = () => {
  const tools: Registered[] = [];
  const waits: Promise<unknown>[] = [];
  return {
    tools,
    api: {
      registerTool: async (tool: Registered["tool"], { signal }: { signal: AbortSignal }) => {
        tools.push({ tool, signal });
      },
      waitForToolsUntil: (registered: Promise<unknown>) => {
        waits.push(registered);
      },
    },
    settled: () => Promise.all(waits),
    waits,
  };
};

const served = listAgentTools("http");

let requests: string[] = [];

/** Answers the page's own requests from the server the site runs, and leaves every other address to the fixture. */
const servePageRequests = (answer = (init?: RequestInit) => handleMcpRequest(new Request("https://whether.work/api/mcp", init))) => {
  const upstream = globalThis.fetch;
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input !== "/api/mcp") return upstream(input, init);
      requests.push(typeof init?.body === "string" ? init.body : "");
      return answer(init);
    },
    { preconnect: () => {} },
  );
  return () => {
    globalThis.fetch = upstream;
  };
};

describe("the tools a page offers a browser agent", () => {
  let restore = () => {};
  beforeEach(() => {
    requests = [];
    restore = servePageRequests();
  });
  afterEach(() => restore());

  it("registers every tool the MCP server lists on window.toolManager, as the specification has it", async () => {
    const browser = stubBrowser();
    offerWebMcpTools({ toolManager: browser.api }, {});
    assert.equal(browser.waits.length, 1, "an agent is told at once that tools are on their way");
    await browser.settled();

    assert.deepEqual(browser.tools.map(({ tool }) => tool.name), served.map((tool) => tool.name));
    for (const [index, { tool }] of browser.tools.entries()) {
      const { title, description, inputSchema } = served[index]!;
      const properties = tool.naturalLanguageProperties as Record<string, unknown>;
      assert.deepEqual(
        { title: properties.title, description: properties.description, inputSchema: properties.inputSchema },
        { title, description, inputSchema: JSON.parse(JSON.stringify(inputSchema)) },
      );
      assert.equal((properties.outputSchema as { type: string }).type, "object", `${tool.name} says what it answers`);
      assert.deepEqual(properties.annotations, { readOnlyHint: true });
      assert.match(tool.name, /^[\w.-]{1,128}$/, "a name the browser accepts");
    }
  });

  it("registers the flat shape on document.modelContext, which Chrome has", async () => {
    const browser = stubBrowser();
    offerWebMcpTools({}, { modelContext: browser.api });
    await browser.settled();

    assert.deepEqual(browser.tools.map(({ tool }) => tool.name), served.map((tool) => tool.name));
    for (const { tool } of browser.tools) {
      assert.ok(tool.description && tool.inputSchema && tool.outputSchema, `${tool.name} is described at the top level`);
      assert.ok(!("naturalLanguageProperties" in tool));
    }
  });

  it("registers once in a browser that has both, and not on a modelContext that only lists tools", async () => {
    const manager = stubBrowser();
    const context = stubBrowser();
    offerWebMcpTools({ toolManager: manager.api }, { modelContext: context.api });
    await manager.settled();
    assert.equal(manager.tools.length, served.length);
    assert.equal(context.tools.length, 0);

    requests = [];
    offerWebMcpTools({}, { modelContext: {} });
    assert.deepEqual(requests, []);
  });

  it("does nothing in a browser without WebMCP: no request, and no object in its place", () => {
    const window = {};
    const document = {};
    offerWebMcpTools(window, document)();
    assert.deepEqual(requests, []);
    assert.deepEqual([window, document], [{}, {}]);
  });

  it("unregisters the tools when the page lets go of them, and registers none it lets go of first", async () => {
    const browser = stubBrowser();
    const stop = offerWebMcpTools({ toolManager: browser.api }, {});
    await browser.settled();
    assert.ok(browser.tools.every(({ signal }) => !signal.aborted));
    stop();
    assert.ok(browser.tools.every(({ signal }) => signal.aborted));

    const left = stubBrowser();
    offerWebMcpTools({ toolManager: left.api }, {})();
    await left.settled();
    assert.equal(left.tools.length, 0);
  });

  it("answers a call with the tool's object, and a refusal with what would have worked, both within the schema it gave", async () => {
    const browser = stubBrowser();
    offerWebMcpTools({}, { modelContext: browser.api });
    await browser.settled();
    const find = (name: string) => browser.tools.find(({ tool }) => tool.name === name)!.tool;
    const fits = (name: string, answer: unknown) =>
      new AjvJsonSchemaValidator().getValidator(find(name).outputSchema as never)(answer);

    const rules = await find("get_decision_rules").execute({ regime: "defensive" });
    assert.deepEqual(Object.keys(rules as object), ["DEFENSIVE"]);
    assert.ok(fits("get_decision_rules", rules).valid);

    const state = await find("get_state").execute();
    assert.ok("automation" in (state as object));
    assert.ok(fits("get_state", state).valid);

    const refused = await find("get_answer").execute({});
    assert.match((refused as { refused: string }).refused, /Missing required argument: question/);
    assert.ok(fits("get_answer", refused).valid, "an agent that checks answers keeps the refusal");
    assert.ok(!fits("get_answer", { type: "something else" }).valid, "the schema still rules something out");
  });

  /* The published schema sits inside another one on the page, where a pointer from its root would miss. */
  it("publishes output schemas that hold no pointer from their root", () => {
    assert.doesNotMatch(JSON.stringify(served.map((tool) => tool.outputSchema ?? null)), /"\$ref"/);
  });

  it("offers only tools that read, whatever the server comes to list", async () => {
    restore();
    const tool = { description: "A tool.", inputSchema: { type: "object" } };
    restore = servePageRequests(async () =>
      Response.json({
        result: { tools: [{ ...tool, name: "reads", annotations: { readOnlyHint: true } }, { ...tool, name: "writes", annotations: { readOnlyHint: false } }, { ...tool, name: "silent" }] },
      }),
    );
    const browser = stubBrowser();
    offerWebMcpTools({ toolManager: browser.api }, {});
    await browser.settled();
    assert.deepEqual(browser.tools.map(({ tool: { name } }) => name), ["reads"]);
  });

  it("shows the reader nothing when the list cannot be had or the browser refuses", async () => {
    restore();
    restore = servePageRequests(async () => new Response("Bad gateway", { status: 502 }));
    const browser = stubBrowser();
    offerWebMcpTools({ toolManager: browser.api }, {});
    await browser.settled();
    assert.equal(browser.tools.length, 0);

    const refuse = () => {
      throw new DOMException("The tools feature is not allowed here.", "NotAllowedError");
    };
    assert.doesNotThrow(() => offerWebMcpTools({ toolManager: { registerTool: refuse, waitForToolsUntil: refuse } }, {}));
  });
});
