import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { GET as getAgent } from "../../../app/api/agent/route";
import { WEEKLY_CHECK_PROMPT } from "../../../lib/agent/weeklyCheck";

/*
 * Nobody watches an assistant run this, so an address or a field it names that stops being
 * served would fail in silence. Both forms are held to what the route answers.
 */
const skill = readFileSync("plugins/whether/skills/weekly-check/SKILL.md", "utf8");
const forms = { prompt: WEEKLY_CHECK_PROMPT, skill };

const read = async (query: string) => {
  const response = await getAgent(new Request(`https://whether.work/api/agent?${query}`));
  assert.equal(response.status, 200, query);
  return response.json();
};

describe("the weekly check", () => {
  it("names fields the answers have", async () => {
    const changes = await read("view=changes&since=2026-w49");
    const state = await read("view=state");
    for (const [form, text] of Object.entries(forms)) {
      assert.ok(text.includes("https://whether.work/api/agent?view=changes&since=<"), form);
      assert.ok(text.includes("https://whether.work/api/agent?view=state"), form);
      for (const field of ["changed", "nextSince"]) assert.ok(text.includes(field) && field in changes, `${form}: ${field}`);
      assert.ok(text.includes("automation.ready") && typeof state.automation.ready === "boolean", form);
    }
    for (const field of ["correctedSince", "overdue"]) assert.ok(skill.includes(field) && field in changes, field);
    assert.ok("refusal" in state.automation);
  });

  it("goes round: a run that passes the last nextSince starts where that run stopped", async () => {
    const first = await read("view=changes");
    assert.equal(first.changed, null, "a first run has nothing to have changed from");
    const second = await read(`view=changes&since=${first.nextSince}`);
    assert.equal(second.changed, false);
    assert.deepEqual(second.weeks, []);
  });

  it("does not offer a forecast", () => {
    for (const text of Object.values(forms)) assert.match(text, /(isn't|is not) a forecast/);
  });
});
