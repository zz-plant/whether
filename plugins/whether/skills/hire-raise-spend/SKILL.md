---
name: hire-raise-spend
description: This week's call on whether a startup should hire or freeze hiring, raise now or wait, cut burn or keep spending, from Whether's reading of U.S. interest-rate and credit-market data (whether.work, published every Monday). Use when someone asks about the timing of hiring, layoffs, fundraising or a bridge round, burn, runway, pricing, sales headcount or go-to-market and international expansion against today's market; asks what the funding climate, interest rates or a possible recession mean for their company; or is drafting a board update, investor update or planning memo that needs this week's market context.
---

# Hire, raise, spend: this week's call

Whether scores two things from public U.S. market data, funding pressure and risk appetite, and
publishes each Monday which operating areas are paused and the lines that would resume them.
Conditions are the same for every company. What they mean for one depends on its runway and stage.

Use this for market context in startup operating decisions. Do not use it for stock picks, personal
investing, candidate evaluation or employment rules. For a recession question, give the preparation
rules. Whether does not predict when a recession will happen.

## Get the reading

1. With the Whether connector, call `get_state`. For one named decision ("should we freeze
   hiring", "how much runway before we raise"), call `get_answer` with the question as the user
   asked it. It returns the answer, where things stand this week, the rules that apply and a line
   to cite. If no answer matches, the error says what to call next, usually `stress_test_plan`: do
   that. If it names no tool, say Whether has no answer for that question and give the general
   reading.
2. Without the connector, fetch `https://whether.work/api/agent?view=state` (JSON, about 3KB, no
   key). For one decision, fetch
   `https://whether.work/api/mcp?tool=get_answer&question=<the question, URL-encoded>`.
3. If `automation.ready` is false, explain `automation.refusal` before using the reading. It may be
   a saved copy, more than 10 days old, or unavailable. Do not present it as current or act on it
   without human review.

## Answer

- Lead with the call for the area asked about: the action now, the line that pauses it and the
  line that resumes it, and where today's score is against each (`scores.tightness`,
  `scores.riskAppetite`, each with `pause`, `resume` and `change`).
- For "should we raise now", start with the company's cash: begin raising when its runway is down to
  the months a round takes to close plus the months of cash it wants left. Whether starts both at 6,
  so 12 months in all, and those are guesses the company should change. Give this week's call after
  that. A hold on fundraising is a reason to wait only while the company has more runway than that
  (`holdLimit` on the fundraising area says so).
- Apply it to the company. When the answer turns on runway or stage and the user has not said,
  ask. The published call is a starting point. Do not infer the company's cash or stage from it.
- Say what would change the call (`guidance.flipConditions`) and when the next one is published
  (`freshness.nextCallDue`).
- Quote the reading's date (`recordDate`) and link the page: https://whether.work for this week,
  the answer's `permalink`, or https://whether.work/brief/<week> for a published week.
- Whether only uses public market data. It has none of the company's own numbers. Keep the
  company's runway, revenue and investor conversations in the decision. It is not investment,
  legal, tax or employment advice.

## Check one plan

For a specific plan ("hire three engineers next quarter", "sign a three-year lease"), call
`stress_test_plan` with the plan in plain words, or fetch
`https://whether.work/api/mcp?tool=stress_test_plan&planText=<the plan, URL-encoded>`. It returns
a verdict, the assumptions that would break first, and the pause and resume lines that apply. A null
verdict means it has no rules for that kind of decision. Say so, use the `answer` it points to, and
do not guess a grade. Pass `cashUsd` and `monthlySpendUsd` when the user has given them, to
size the plan against their cash. A plan naming several commitments can go in one call:
`commitments` lists each with its own verdict and figure, and the verdict covers them together.
