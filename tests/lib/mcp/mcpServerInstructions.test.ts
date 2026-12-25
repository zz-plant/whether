import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { AGENT_START_TOOL } from "../../../lib/agent/discovery";
import { MCP_SERVER_INSTRUCTIONS, MCP_SERVER_INSTRUCTIONS_LEAD } from "../../../lib/mcp/serverIdentity";

/*
 * ChatGPT's developer-mode guide asks a server to keep the first 512 characters of its
 * instructions self-contained, since that is what it may keep. Until 2026-12-08 the cut fell
 * mid-sentence, before the reading's date, the link and the advice limit were named.
 */
describe("MCP server instructions", () => {
  it("open with a lead that fits in the first 512 characters", () => {
    assert.ok(MCP_SERVER_INSTRUCTIONS.startsWith(`${MCP_SERVER_INSTRUCTIONS_LEAD}\n\n`));
    assert.ok(MCP_SERVER_INSTRUCTIONS_LEAD.length <= 512, `lead is ${MCP_SERVER_INSTRUCTIONS_LEAD.length} characters`);
  });

  it("say in the lead where to start, what to quote and what the answer is not", () => {
    for (const phrase of [`Call ${AGENT_START_TOOL} first`, "date", "link", "automation.ready", "not investment"]) {
      assert.ok(MCP_SERVER_INSTRUCTIONS_LEAD.includes(phrase), `lead names ${phrase}`);
    }
  });
});
