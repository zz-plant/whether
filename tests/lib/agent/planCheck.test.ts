import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { GET as getAgent } from "../../../app/api/agent/route";
import { PLAN_CHECK_PROMPT } from "../../../lib/agent/planCheck";
import { describeAgentTools, runAgentTool } from "../../../lib/agent/tools";
import { companyFinancialProfileFor, stressTestCommitments, type PlanCommitmentInput } from "../../../lib/decisionShield";
import { handleMcpRequest } from "../../../lib/mcp/httpMcpServer";
import { EMPTY_OPERATOR_PROFILE } from "../../../lib/operatorProfile";
import { buildAssessmentFixture } from "../../fixtures/reportFixtures";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/*
 * Someone else's assistant runs this, so a tool, an argument or a field it names that stops being
 * served would fail where nobody here sees it. The figures below are made up.
 */
const twoEngineers = { category: "HIRING", headcount: 2, amountUsd: 160_000, perPerson: true, cadence: "ANNUAL" };
const FIELDS = ["headline", "sizingNote", "whatWouldChange", "reversalTrigger", "reversibleAlternative"];

const check = (args: Record<string, unknown>) => runAgentTool("stress_test_plan", args, "http");

const callOverMcp = async (args: Record<string, unknown>) => {
  const response = await handleMcpRequest(
    new Request("https://whether.work/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "stress_test_plan", arguments: args } }),
    }),
  );
  return (await response.json()).result;
};

describe("the plan check against the company's own cash", () => {
  it("names arguments the tool takes and fields it answers, over the connector", async () => {
    const tool = describeAgentTools("http").find(({ name }) => name === "stress_test_plan");
    for (const argument of ["cashUsd", "runwayMonths", "commitments"]) {
      assert.ok(PLAN_CHECK_PROMPT.includes(argument) && tool?.arguments.some(({ name }) => name === argument), argument);
    }
    const { isError, structuredContent } = await callOverMcp({ cashUsd: 2_000_000, runwayMonths: 18, commitments: [twoEngineers] });
    assert.equal(isError, undefined);
    for (const field of FIELDS) assert.ok(PLAN_CHECK_PROMPT.includes(field) && field in structuredContent, field);
    assert.match(structuredContent.sizingNote, /^\$320k in the first year is 16% of \$2M/);
  });

  it("sends no figure behind the runway, and none at all in an address", async () => {
    for (const figure of ["monthlySpendUsd", "monthlyRevenueUsd", "planText"]) assert.ok(!PLAN_CHECK_PROMPT.includes(figure), figure);
    const [stateUrl, ...others] = PLAN_CHECK_PROMPT.match(/https:\/\/whether\.work\/[^\s,]+/g) ?? [];
    assert.deepEqual(others, []);
    assert.ok(stateUrl);
    const response = await getAgent(new Request(stateUrl));
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.ok(typeof state.automation.ready === "boolean" && "recordDate" in state && state.areas.length > 0);
  });

  it("gives a verdict on size with little cash, with no runway, and for a company revenue carries", async () => {
    const small = await check({ cashUsd: 90_000, runwayMonths: 1, commitments: [twoEngineers] });
    assert.equal(small.verdict, "DANGEROUS");
    assert.match(String(small.sizingNote), /hold on size alone/);
    /* No spend and revenue above spend reach the tool the same way: cash, and no runway. */
    const cashOnly = await check({ cashUsd: 900_000, commitments: [{ category: "INFRASTRUCTURE", amountUsd: 9_000, cadence: "MONTHLY" }] });
    assert.match(String(cashOnly.sizingNote), /^\$108k in the first year is 12% of \$900k/);
  });

  it("stops at no cash itself, and the tool holds the plan if it is asked anyway", async () => {
    const none = await check({ cashUsd: 0, commitments: [twoEngineers] });
    assert.equal(none.verdict, "DANGEROUS");
    assert.match(String(none.sizingNote), /in the first year, and there's no cash in the bank to pay for it\.$/);
    assert.match(PLAN_CHECK_PROMPT, /If cash is zero or less, stop/);
  });

  it("keeps the runway rule's answer when the runway is rounded, under a month included", () => {
    const freezing = buildAssessmentFixture({
      regime: "SCARCITY",
      regimeTransition: null,
      scores: { tightness: 90, riskAppetite: 47, baseRate: 4.31, curveSlope: 0.17 },
    });
    const hire: PlanCommitmentInput = {
      category: "HIRING",
      direction: "COMMIT",
      figures: { headcount: 1, unitAmountUsd: 1_000, perPerson: true, cadence: "ANNUAL", months: 12 },
      department: null,
      reversible: false,
      replacement: true,
    };
    /* Through the conversion the tool uses, which drops a runway of zero. */
    const verdictAt = (runwayMonths: number) =>
      stressTestCommitments(freezing, {
        commitments: [hire],
        companyProfile: companyFinancialProfileFor({ ...EMPTY_OPERATOR_PROFILE, cashUsd: 100_000, runwayMonths }, undefined),
      }).verdict;
    const asTheRecipeRounds = (months: number) => Math.max(0.1, Math.floor(months * 10) / 10);
    for (const months of [0.04, 0.9, 11.1, 11.97, 12, 12.9]) {
      assert.equal(verdictAt(asTheRecipeRounds(months)), verdictAt(months), String(months));
    }
    assert.equal(verdictAt(0.1), "DANGEROUS");
    assert.equal(verdictAt(12), "SAFE", "the line is at twelve");
    assert.equal(verdictAt(0), "SAFE", "beside cash, zero reads as no runway given, so the recipe never sends it");
    assert.match(PLAN_CHECK_PROMPT, /rounded down to one decimal place and never below 0\.1/);
  });

  it("does not offer a forecast or decide for the reader", () => {
    assert.match(PLAN_CHECK_PROMPT, /Leave the decision to me/);
    assert.match(PLAN_CHECK_PROMPT, /isn't a forecast/);
  });
});
