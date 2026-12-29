import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { GET as getAgent } from "../../../app/api/agent/route";
import { runAgentTool } from "../../../lib/agent/tools";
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
      for (const field of ["changed", "nextSince", "correctedSince", "overdue"]) assert.ok(text.includes(field) && field in changes, `${form}: ${field}`);
      assert.ok(text.includes("automation.ready") && typeof state.automation.ready === "boolean", form);
    }
    for (const field of ["baseline", "latest"]) assert.ok(skill.includes(`\`${field}\``) && field in changes, field);
    assert.ok("refusal" in state.automation && "recordDate" in state);
    for (const area of state.areas) assert.ok(area.label && ["pause", "hold", "resume"].includes(area.state), JSON.stringify(area));
    const plan = await runAgentTool("stress_test_plan", { planText: "hire two engineers" }, "http");
    for (const field of ["headline", "verdict", "whatWouldChange", "reversalTrigger", "reversibleAlternative"]) {
      assert.ok(skill.includes(`\`${field}\``) && field in plan, field);
    }
    const unread = await runAgentTool("stress_test_plan", { planText: "sales development rep, start March, not yet open" }, "http");
    assert.ok(skill.includes("`nextStep`") && unread.verdict === null && "nextStep" in unread, "an item it could not read says what to try");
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
