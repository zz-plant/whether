import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { GET } from "../../../app/api/agent/ask/route";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

describe("GET /api/agent/ask", () => {
  it("streams step events before the grounded answer", async () => {
    const response = await GET(new Request("http://localhost/api/agent/ask?question=should-we-freeze-or-selectively-hire"));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /application\/x-ndjson/);
    const events: Array<{ type: unknown; tool: unknown }> = [];
    for (const line of (await response.text()).trim().split("\n")) {
      const parsed: unknown = JSON.parse(line);
      if (typeof parsed === "object" && parsed !== null) {
        events.push({ type: Reflect.get(parsed, "type"), tool: Reflect.get(parsed, "tool") });
      }
    }
    assert.equal(events[0]?.type, "step");
    const result = events.find((event) => event.type === "result");
    assert.equal(result?.type, "result");
    assert.equal(result?.tool, "get_answer");
  });

  it("refuses a request with no question", async () => {
    const response = await GET(new Request("http://localhost/api/agent/ask"));
    assert.equal(response.status, 400);
  });
});
