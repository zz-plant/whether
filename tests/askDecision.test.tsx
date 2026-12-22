import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { matchDecisionPage } from "../app/answers/decisionPages";
import { ToolRunner } from "../app/api-docs/ToolRunner";
import { describeAgentTools } from "../lib/agent/tools";
import type { DecisionArea } from "../lib/report/boundedDecisionRules";
import { stressTestDecisionPlan } from "../lib/decisionShield";
import { evaluateRegime } from "../lib/regimeEngine";
import { answerAskedDecision } from "../lib/report/home/askDecision";
import { snapshotData } from "../lib/snapshot";

const reading = (yields: Partial<typeof snapshotData.yields>) => evaluateRegime({ ...snapshotData, yields: { ...snapshotData.yields, ...yields } });
const freezing = reading({ oneMonth: 4.31, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 });
const ask = (text: string, assessment = freezing, held: readonly DecisionArea[] = []) =>
  answerAskedDecision({ text, assessment, profile: { version: 1 }, stage: null, held, findAnswer: matchDecisionPage });

describe("the decision box on the brief", () => {
  it("gives the same call as the plan test and the agent tool, for the area the decision is in", () => {
    assert.equal(freezing.regime, "SCARCITY");
    for (const [text, area] of [
      ["Hire two engineers", "hiring"],
      ["Rewrite the app", "product-tempo"],
      ["Sign a three-year office lease", "burn-discipline"],
      ["Open an office in Berlin and hire 3 people", "burn-discipline"],
    ] as const) {
      const answer = ask(text);
      assert.equal(answer.kind, "graded", text);
      if (answer.kind !== "graded") continue;
      assert.equal(answer.verdict, stressTestDecisionPlan(freezing, { planText: text }).verdict);
      if (text.startsWith("Open")) continue;
      assert.equal(answer.area, area, text);
      assert.equal(answer.state, "crossed");
      assert.equal(answer.call, "Hold this week");
    }
  });

  it("shows how it read the figures, so a misread is visible", () => {
    const answer = ask("Hire 2 engineers at $180k each");
    assert.ok(answer.kind === "graded" && answer.reads.length === 1);
    assert.match(answer.reads[0] ?? "", /\$360k in the first year/);
  });

  it("never tells a reader to go ahead in an area the page says is on hold", () => {
    const cloudy = reading({ oneMonth: 4.12, threeMonth: 4.1, twoYear: 3.6, tenYear: 4.45 });
    assert.equal(cloudy.regime, "DEFENSIVE");
    const open = ask("Hire two engineers", cloudy);
    const onHold = ask("Hire two engineers", cloudy, ["hiring"]);
    assert.ok(open.kind === "graded" && onHold.kind === "graded");
    assert.deepEqual([open.call, onHold.call], ["Go ahead with limits", "Hold this week"]);
    assert.equal(onHold.why, "Hiring is on hold.");
  });

  it("counts people whether the number is a digit or a word", () => {
    for (const text of ["Hire two engineers at $180k each", "hire 2 engineers at $180k each"]) {
      const plan = stressTestDecisionPlan(freezing, { planText: text });
      assert.equal(plan.verdict !== null && plan.totalAnnualUsd, 360_000, text);
    }
  });

  it("sends a question with its own answer to that answer, and never grades a cut as a hire", () => {
    const raise = ask("Raise our Series A");
    assert.ok(raise.kind === "answer" && raise.area === "capital-raising");
    assert.equal(ask("Lay off 10 people").kind, "cuts");
    assert.equal(ask("Order lunch").kind, "unplaced");
  });

  it("keeps the rules out of the page's first load, and sends nothing", () => {
    const source = readFileSync("app/components/home/AskDecision.tsx", "utf8");
    assert.doesNotMatch(source, /^import \{[^}]*\} from "[^"]*(askDecision|decisionPages|decisionShield)"/m);
    assert.doesNotMatch(source, /fetch\(|sendBeacon|navigator\./);
  });
});

describe("the tool runner on /api-docs", () => {
  const tools = describeAgentTools("http");

  it("opens on a tool with its example filled in, and names the request a terminal can repeat", () => {
    const tool = tools.find((candidate) => candidate.name === "stress_test_plan");
    assert.ok(tool);
    const html = renderToStaticMarkup(<ToolRunner tools={[tool]} />);
    assert.match(html, /GET \/api\/mcp\?tool=stress_test_plan&amp;planText=Sign/);
    assert.match(html, /value="Sign a three-year cloud commitment"/);
  });

  it("gives every tool it offers a starting value for each argument it needs", () => {
    for (const tool of tools.filter((candidate) => !candidate.arguments.some((argument) => argument.type === "array"))) {
      for (const argument of tool.arguments) assert.ok(!argument.required || argument.name in tool.example, `${tool.name}.${argument.name}`);
    }
  });
});
