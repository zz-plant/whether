/**
 * The decision box follows the week's own rule and its own advice (2026-12-23). In a Freezing week it
 * held a plan to replace someone who left, under the rule "Only replace people who leave", and held a
 * hire on the contract-to-hire terms it had just suggested. These type its suggestions back in.
 */
import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { matchDecisionPage } from "../../app/answers/decisionPages";
import { planCommitmentsInput } from "../../lib/agent/inputs";
import { stressTestCommitments, stressTestDecisionPlan, type DecisionAction, type GradedPlan } from "../../lib/decisionShield";
import { DECISION_WAY_IN } from "../../lib/decisionShieldConfig";
import type { OperatorProfile } from "../../lib/operatorProfile";
import { bringsAYearOfCashIn, readsAsReplacement, readsAsUndoable } from "../../lib/planTerms";
import { evaluateRegime } from "../../lib/regimeEngine";
import { answerAskedDecision } from "../../lib/report/home/askDecision";
import { snapshotData } from "../../lib/snapshot";

const reading = (yields: Partial<typeof snapshotData.yields>) => evaluateRegime({ ...snapshotData, yields: { ...snapshotData.yields, ...yields } });
const FREEZING = reading({ oneMonth: 4.31, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 });
const CLOUDY_HELD = reading({ oneMonth: 4.12, threeMonth: 4.1, twoYear: 3.6, tenYear: 4.45 });
const HELD_WEEKS = [["Freezing", FREEZING], ["Cloudy with hiring on hold", CLOUDY_HELD]] as const;

const ask = (text: string, assessment = FREEZING, profile: OperatorProfile = { version: 1 }) => {
  const answer = answerAskedDecision({ text, assessment, profile, stage: null, findAnswer: matchDecisionPage });
  if (answer.kind !== "graded") throw new Error(`Expected a call for “${text}”, got ${answer.kind}`);
  return answer;
};
const grade = (planText: string, assessment = FREEZING): GradedPlan => {
  const plan = stressTestDecisionPlan(assessment, { planText });
  if (plan.verdict === null) throw new Error(`Expected a verdict for “${planText}”`);
  return plan;
};

describe("a week with hiring on hold", () => {
  it("lets through someone replacing a person who left, as the rule beside it does", () => {
    for (const [week, assessment] of HELD_WEEKS) {
      for (const text of [
        "Hire an engineer to replace the one who left",
        "Replace the salesperson who quit at $90k",
        "Backfill our lead engineer at $180k",
        "Backfill two support roles",
        "Hire 2 engineers to replace the two who left",
        "Make a replacement hire for our head of finance",
      ]) {
        const answer = ask(text, assessment);
        assert.equal(answer.call, "Fits this week", `${week}: ${text}`);
        assert.match(answer.why, /replaces someone who left/);
        assert.equal(answer.change, null);
      }
    }
  });

  it("still holds a hire that adds people, whatever it says about replacing", () => {
    for (const text of [
      "Hire two engineers at $180k each",
      "Hire 3 engineers to replace the one who left",
      "Replace the engineer who left with two juniors",
      "Hire 3 engineers and backfill one",
      "Hire two engineers to replace our billing system",
      "Replace our agency with 3 engineers",
      "Hire 2 engineers to replace the tool from our support staff",
      "Hire two engineers, not a backfill",
    ]) {
      assert.equal(ask(text).call, "Hold this week", text);
    }
  });

  it("lets a plan that can be undone go ahead with limits, and says what they are", () => {
    for (const [week, assessment] of HELD_WEEKS) {
      for (const [text, limit] of [
        ["Hire two engineers at $180k each on 6-month contract-to-hire terms", /end date/],
        ["Hire a contractor for 3 months at $15k a month", /end date/],
        ["Sign a month-to-month office lease at $4k a month", /another month/],
      ] as const) {
        const answer = ask(text, assessment);
        assert.equal(answer.call, "Go ahead with limits", `${week}: ${text}`);
        assert.match(answer.why, /can be undone/);
        assert.match(answer.instead ?? "", limit);
        assert.match(answer.change ?? "", /^Wait until (hiring|spending) restarts and it fits without limits\.$/);
      }
    }
  });

  it("does not take the word for it when the plan says the opposite", () => {
    for (const text of [
      "Sign a three-year office lease, month to month",
      "Sign a 1-year AWS commit, non-cancellable any time",
      "Hire our contractor full-time at $180k",
      "Hire two engineers to hit the milestone",
    ]) {
      assert.equal(ask(text).call, "Hold this week", text);
    }
    assert.equal(ask("Sign a three-year office lease with a break clause").call, "Go ahead with limits");
  });
});

/* Each plan, and the same plan with the terms the box suggested for it. */
const RETYPED: readonly [DecisionAction | "VENDOR_DEAL", string, string][] = [
  ["HIRE", "Hire two engineers at $180k each", "Hire two engineers at $180k each on a contract that ends in June"],
  ["HIRE", "Hire a designer", "Hire a designer on a contract that ends on a set date"],
  ["INFRA_SPEND", "Sign an office lease at $4k a month", "Sign a month-to-month office lease at $4k a month"],
  ["REWRITE", "Rewrite the app", "Rewrite the app in 2-week slices we can stop after"],
  ["REGIONAL_EXPANSION", "Expand into Europe", "Expand into Europe with a break clause after 90 days"],
  ["ACQUIRE", "Acquire a small competitor", "Acquire a small competitor with a break clause after 90 days"],
  ["VENDOR_DEAL", "Sign an annual Datadog contract at $80k", "Sign a month-to-month Datadog contract at $7k a month, no annual contract"],
  ["DISCOUNT", "Offer customers a 20% discount", "Offer customers a 20% discount for a full year paid up front"],
];

describe("the box's own suggestions, typed back in", () => {
  const order = ["Hold this week", "Go ahead with limits", "Fits this week"];

  for (const [week, assessment] of HELD_WEEKS) {
    for (const [action, plan, retyped] of RETYPED) {
      it(`${week}: ${retyped}`, () => {
        const before = ask(plan, assessment);
        if (before.call === "Fits this week") {
          assert.deepEqual([before.change, ask(retyped, assessment).call], [null, "Fits this week"]);
          return;
        }
        const terms = DECISION_WAY_IN[action]?.terms ?? "";
        assert.ok(before.change?.toLowerCase().includes(terms.toLowerCase()), `the line suggests “${terms}”: ${before.change}`);
        const after = ask(retyped, assessment);
        assert.ok(order.indexOf(after.call) > order.indexOf(before.call), `${before.call} stays ${after.call}`);
      });
    }
  }

  it("reads the longer suggestion each plan carries for agents and Slack", () => {
    for (const [action, plan] of RETYPED) {
      const { reversibleAlternative, detectedAction } = grade(plan);
      assert.ok(
        readsAsUndoable(reversibleAlternative, detectedAction) || bringsAYearOfCashIn(reversibleAlternative, detectedAction),
        `${action}: ${reversibleAlternative}`,
      );
    }
  });

  it("covers every kind of decision a held week can stop", () => {
    const tested = new Set<string>(RETYPED.map(([action]) => action));
    for (const action of ["HIRE", "INFRA_SPEND", "REWRITE", "REGIONAL_EXPANSION", "ACQUIRE", "DISCOUNT", "VENDOR_DEAL"]) assert.ok(tested.has(action), action);
  });
});

describe("the size of a plan, graded last", () => {
  const small: OperatorProfile = { version: 1, cashUsd: 1_000_000, monthlyBurnUsd: 60_000, monthlyRevenueUsd: 10_000 };

  it("holds a large plan whatever its words say, and names the size that would pass", () => {
    for (const text of ["Backfill 4 engineers at $180k each", "Hire 4 engineers at $180k each on contract-to-hire terms"]) {
      const answer = ask(text, FREEZING, small);
      assert.equal(answer.call, "Hold this week", text);
      assert.equal(answer.change, "A first-year cost under $250k, a quarter of your cash.");
    }
    const smaller = ask("Backfill an engineer at $180k", FREEZING, small);
    assert.equal(smaller.call, "Fits this week");
  });

  it("does not stop at the size when something else would still hold the plan", () => {
    const answer = ask("Hire 4 engineers at $180k each", FREEZING, small);
    assert.equal(
      answer.change,
      "A first-year cost under $250k, a quarter of your cash. You'd also need a contract that ends on a set date, or to wait until hiring restarts.",
    );
    assert.equal(ask("Hire 1 engineer at $180k", FREEZING, small).call, "Hold this week");
    assert.equal(ask("Hire 1 engineer at $180k on a contract that ends in June", FREEZING, small).call, "Go ahead with limits");
  });

  it("holds any plan under the runway line, and says so", () => {
    const short: OperatorProfile = { version: 1, runwayMonths: 8 };
    for (const text of ["Backfill an engineer", "Hire an engineer on contract-to-hire terms"]) {
      const answer = ask(text, FREEZING, short);
      assert.equal(answer.call, "Hold this week", text);
      assert.match(answer.change ?? "", /^Getting to 12 months of runway\./);
    }
  });
});

describe("the same rule everywhere a plan is checked", () => {
  it("takes a caller's word that a hire is a replacement, in a plan sent as figures", () => {
    const send = (over: Record<string, unknown>) =>
      stressTestCommitments(FREEZING, {
        commitments: planCommitmentsInput.parse([{ category: "HIRING", amountUsd: 90_000, headcount: 1, ...over }]).map((entry) => ({
          ...entry,
          figures: { headcount: entry.headcount ?? null, unitAmountUsd: entry.amountUsd ?? null, perPerson: entry.perPerson, cadence: entry.cadence, months: entry.months },
          department: entry.department ?? null,
        })),
      }).verdict;
    assert.equal(send({}), "DANGEROUS");
    assert.equal(send({ reversible: true }), "RISKY");
    assert.equal(send({ replacement: true }), "SAFE");
  });

  it("names which commitment to change in a plan of several", () => {
    const plan = grade("Backfill our lead engineer and sign a three-year office lease");
    assert.equal(plan.verdict, "DANGEROUS");
    assert.deepEqual(plan.commitments.map((entry) => entry.verdict), ["SAFE", "DANGEROUS"]);
    assert.match(plan.whatWouldChange ?? "", /^For “sign a three-year office lease”: a month-to-month deal, or wait until spending restarts\.$/);
  });

  it("leaves a week with nothing on hold as it was", () => {
    const sunny = reading({ oneMonth: 2, threeMonth: 2, twoYear: 2.5, tenYear: 4 });
    assert.equal(sunny.regime, "EXPANSION");
    const answer = ask("Hire two engineers", sunny);
    assert.deepEqual([answer.call, answer.instead, answer.change], ["Fits this week", null, null]);
  });
});

describe("reading who is replaced", () => {
  it("counts the people named, not the people hired", () => {
    assert.equal(readsAsReplacement("replace the people who left", 4), true);
    assert.equal(readsAsReplacement("hire 3 engineers as backfills", 3), true);
    assert.equal(readsAsReplacement("backfill one of the 3 roles", 3), false);
    assert.equal(readsAsReplacement("replace our CRM", null), false);
  });
});
