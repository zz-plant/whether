---
name: weekly-check
description: A weekly check of whether startup hiring, spending and fundraising guidance changed, from Whether (whether.work, published Mondays from U.S. interest-rate and credit-market data). Use when an agent runs on a schedule for a hiring plan, budget, operating plan, board update or investor update and needs to know what changed since last time, or when someone asks to set up a recurring check, digest or alert on funding conditions.
---

# Weekly check: did the guidance change, and what does it touch?

Most weeks nothing changes. This check says so in one line. When something does change, it says which
of the user's plans or paragraphs it touches.

For a question about today ("should we hire now?"), use `hire-raise-spend` instead.

## Set it up

- **When:** Mondays after 15:00 UTC. Briefs are due on Mondays at 14:00 UTC and are sometimes late. A
  late one is picked up by the next run, because `since` stays where it was.
- **What to remember:** one value, `since`, the last published week the check saw (like `2026-w41`).
  Keep it where the next run can read it, such as the task's notes. It is yours to update.
- **What to ask the user for:** the plan or the update this is for, and where to put the result.

## Each run

1. **Ask what changed.** With the Whether connector, call `get_changes_since` with the saved `since`.
   Without it, fetch `https://whether.work/api/agent?view=changes&since=<saved week>`. On the first
   run, leave `since` out. If the saved week is lost, use the ISO week of the last run.
2. **Look at two fields before `changed`.**
   - `overdue` is true: this week's brief isn't out. Say so in the report, and that it covers the weeks
     up to `latest`.
   - `correctedSince` lists a week: that brief was wrong when it was published. If it is the week in
     `baseline`, compare with what its `correction` says it should have read, not with what it said.
     The change may only be the correction.
3. **Then read `changed`.**
   - False: report one line, "No change since <since>", with anything from step 2, and stop.
   - True: each week's `changes` says what moved. `conditions` has `from` and `to`. `areas` lists each
     area with `moved`: `paused`, or `lifted` when a pause ended. Report where things ended up. An area
     that paused and restarted in between gets half a sentence.
   - Null: this is the first run, or `since` is older than the record. Report where things stand now,
     and don't call it a change.
4. **Get this week's lines.** Call `get_state`, or fetch `https://whether.work/api/agent?view=state`.
   If `automation.ready` is false, give `automation.refusal` and leave the plan as it is until a person
   has looked. `areas` names each area as the changes do and as people say it (`label`), with its
   `state`: `pause` means paused. `hold` and `resume` both mean the area is running.
5. **Save `nextSince`** as the new `since`, then deliver the report.

A score that moved while `changed` is false is not a change.

## For a plan (hiring plan, budget, roadmap)

Look at the items in an area that paused or restarted. On the first run, or when the conditions changed,
look at every item that isn't signed yet. For each one, call `stress_test_plan` with the item in plain
words, or fetch `https://whether.work/api/mcp?tool=stress_test_plan&planText=<the item, URL-encoded>`.
Add `cashUsd`, `monthlySpendUsd` (before revenue) and `monthlyRevenueUsd` only if the user has given them.

Open with one sentence on what changed. Then write one line per item:

- **What to do:** go ahead, go ahead in smaller steps, or wait. Take it from the tool's `headline` and
  `reversibleAlternative`, and say it in plain words. Don't print `verdict`, which is a code. An area can
  be running while one large item in it should wait, so go by the item.
- **What would change that:** `whatWouldChange`, or `reversalTrigger` when the item already fits.
- If `verdict` is null, follow `nextStep` and try once more, naming the decision ("hire one sales rep",
  not "sales rep, March"). If it is still null, Whether has no rule for that kind of item. Say so and
  move on.

Suggest the edit. Changing the plan, an offer or a contract is for the person who owns it.

## For a board or investor update

Add a market paragraph only if the guidance changed since the last update. Three sentences are enough:

1. What the conditions were, what they are now, and the week they changed.
2. Which area paused or restarted, and the line that would reverse it.
3. What the company did about it. Ask if you don't know. Don't write it for them.

If nothing changed, leave the paragraph out, or keep last time's with the new date if they always have one.
If the last update quoted a brief that was corrected since, suggest one sentence that corrects it.

## Always

- Quote the reading's date (`recordDate`) and link the week it came from: that week's `permalink`, or
  https://whether.work for the lines from step 4.
- The conditions are the same for every company. The company's own cash, revenue and customers decide
  what it does about them.
- This is what conditions are now. It is not a forecast, and it is not investment, legal, tax or
  employment advice. It must not be the only reason for a decision about a person's job.
