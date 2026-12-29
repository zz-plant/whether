---
name: weekly-check
description: A weekly check of whether startup hiring, spending and fundraising guidance changed, from Whether (whether.work, published Mondays from U.S. interest-rate and credit-market data). Use when an agent runs on a schedule for a hiring plan, budget, operating plan, board update or investor update and needs to know what changed since last time, or when someone asks to set up a recurring check, digest or alert on funding conditions.
---

# Weekly check: did the guidance change, and what does it touch?

Most weeks nothing changes. This check says so in one line. When something does change, it says which
of the user's plans or paragraphs it touches.

For a question about today ("should we hire now?"), use `hire-raise-spend` instead.

## Set it up

- **When:** Mondays after 15:00 UTC. Whether publishes on Mondays at 14:00 UTC.
- **What to remember:** one value, `since`, the last published week the check saw (like `2026-w41`).
  Keep it where the next run can read it, such as the task's notes or the document it maintains.
- **What to watch, from the user:** the plan or the update this is for, and where to put the result.

## Each run

1. **Ask what changed.** With the Whether connector, call `get_changes_since` with the saved `since`.
   Without it, fetch `https://whether.work/api/agent?view=changes&since=<saved week>`. On the first
   run, leave `since` out. If the saved week is lost, use the ISO week of the last run.
2. **Save `nextSince`** from the answer as the new `since`, once the result is delivered.
3. **Read the answer.**
   - `changed` is false: report one line, "No change since <since>", and stop.
   - `changed` is true: go to step 4.
   - `changed` is null: this is the first run, or `since` is older than the record. Go to step 4 and
     report where things stand, not a change.
   - `correctedSince` lists a week: say which one was corrected, and quote its `correction`.
   - `overdue` is true: this week's brief isn't out. Say so and report on the weeks there are. Try once
     more the next day, then wait for the next run.
4. **Get this week's lines.** Call `get_state`, or fetch `https://whether.work/api/agent?view=state`.
   If `automation.ready` is false, give `automation.refusal` and leave the plan as it is until a person
   has looked.
5. **Report** in the form below that fits. A score that moved without `changed` is not a change.

## For a plan (hiring plan, budget, roadmap)

Look only at items in an area that paused or restarted: hiring, roadmap, fundraising, spending or new
bets. If the conditions changed, look at every item not yet committed. For each one, call
`stress_test_plan` with the item in plain words, or fetch
`https://whether.work/api/mcp?tool=stress_test_plan&planText=<the item, URL-encoded>`. Add `cashUsd` and
`monthlySpendUsd` only if the user has given them.

Write one line per item: the item, hold or go ahead, and the line that would change that. Suggest the
edit. Changing the plan, an offer or a contract is for the person who owns it.

## For a board or investor update

Add a market paragraph only if the guidance changed since the last update. Three sentences are enough:

1. What the conditions were, what they are now, and the week they changed.
2. Which area paused or restarted, and the line that would reverse it.
3. What the company did about it. Ask if you don't know. Don't write it for them.

If nothing changed, leave the paragraph out, or keep last time's with the new date if they always have one.

## Always

- Quote the reading's date and link the week: the change's `permalink`, or https://whether.work for this week.
- The conditions are the same for every company. The company's own cash, revenue and customers decide
  what it does about them.
- This is what conditions are now. It is not a forecast, and it is not investment, legal, tax or
  employment advice. It must not be the only reason for a decision about a person's job.
