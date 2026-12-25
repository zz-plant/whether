<!-- Part of the feature log. Index: ./README.md -->

## 4) Decision support tooling

### 4.1 Decisions workstream status
Decisions is an active first-class workflow surface in shipped navigation (`/resolve`,
`app/resolve/page.tsx`). It leads with the direct answers under this week's guidance, each carrying
its lead area's standing and the pause-line count over the list (§1.1.45); two context links
follow, then role, stage, situation and toolkit browsing behind one disclosure. Its next step is the
plan.

The toolkit library is a panel inside that disclosure, filtered by `?toolkitQuery=`
(`app/resolve/components/toolkitLibraryPanels.tsx`). Top-level `/toolkits` redirects to `/`, and
each toolkit keeps its own `/toolkits/[slug]` page.

Decision Shield logic/components remain integrated through decision and operations surfaces.

### 4.2 Decision templates
Copy-ready decision templates remain available inside operations brief/export surfaces for async
review notes and leadership discussion.

### 4.3 Export behavior
Briefing/report exports remain available where they package current signal-driven guidance.
Integration payload exports are also available through `/api/integrations/weekly-mandate` for
Slack, Notion, and Linear targets.

### 4.4 Forecast confidence + runway-risk semantics
- Forecast confidence messaging is anchored to **boundary distance + crossing risk**, not long-horizon macro prediction.
- Runway planner risk messaging uses bounded bands:
  - risk score is clamped to 0–100 with labels `low|moderate|high|critical`,
  - recommendations include an explicit burn adjustment range and reversal language (the raise window became one date from the reader's cash on 2026-12-24, §4.7),
  - posture/regime flips should change urgency and guardrail strictness, not just copy tone.
- Cash, net burn and dates (2026-10-01), for a founder without a finance lead:
  - **Cash in the bank** is a profile figure (`cashUsd`). With spend in, runway is worked out as
    cash ÷ (spend − revenue) by `resolveProfileRunway`, which every reader of runway now goes
    through: the planner, the commitment test, the runway notes, the plan stress test and the band
    cookie. Cash and a typed runway replace each other (`setOperatorProfileField`), a band pick that
    excludes the runway clears whichever stated it, and a shared plan link carries `?cash=` and
    replaces both of the recipient's when it carries either. A link's figure is read whole or not at
    all (money also takes the k/M/B shorthand): `parseFloat` read a hand-edited `?cash=2.1M` as $2.10
    and `?runway=14months` as 14. Revenue at or above spend reads as
    cash-flow positive: no runway, and the planner says so instead of asking for one. That holds
    whichever way the runway was given: a typed runway beside revenue that covers spend used to size
    a full plan and date a cash-out month while the same company with its cash entered was told there
    was no runway to plan against. A cash-flow-positive company sits in the open-ended band (24+ mo,
    `runwayBandForProfileRunway`) when its balance and a year of surplus would carry six months of spending and revenue
    still covers spending 24 months on at the reader's own growth rate, and in the 12–24 band
    otherwise, which leaves the guidance as written (2026-11-04). Revenue coming to cover spend moves
    the band cookie to whichever it earns. It
    used to leave the cookie wherever the last burning figure had put it, so cash $600k, then spend
    $200k, then revenue $250k kept `/` saying "With less than 6 months of runway, cash is what limits
    you" and the server scaling the rules to that band, beside "cash is not running down".
  - **One meaning of burn.** `monthlyBurnUsd` is total spend (the planner subtracts revenue from
    it, and its field now says "Monthly spend"). The commitment test, the runway notes' 10%-cut
    arithmetic and the stress test's cash estimate used it as net burn, which overstated runway
    whenever revenue was coming in: 12 months, $200k spend, $150k revenue and a $20k hire printed
    10.9 months left for 8.6. They read `netMonthlyBurnUsd` now, and the stress test receives the
    cash balance it always accepted and was never given. The stress test's form has no revenue box,
    so its sizing line names net burn with both figures ("$50k a month of net burn ($200k spend less
    $150k revenue) × 12 months of runway"); it printed "$50k a month" with $50k on no screen. When
    revenue covers spending it says so and asks for cash in the bank (`companyFinancialProfileFor`
    passes a net burn at or below zero through), where it said "sizing it needs your cash or monthly
    burn" with runway and spend both filled.
  - **Dates and dollars.** `describeRunwayPlanInYourNumbers` restates the plan in calendar months
    and dollars on the planner's cards, its copy block and the budget memo: the month cash runs out,
    the raise window as months, the burn adjustment as dollars of spend and the runway it buys, and
    the gap to the safe band's floor as cash or as a net-burn target. Arithmetic on the plan and the
    reader's figures only; dates wait for hydration so a server render cannot print another month.
    (The raise window was replaced on 2026-12-24, §4.7.) It closed by the month cash ran out at the latest, and opened now when that
    left nothing before it (critical risk opened it at months 0–2 whatever the runway, so 1.5
    months of cash read "the window closes around Dec 2026. Cash runs out around Nov 2026."). The
    plan scores the same runway the dated lines print: its floor is a tenth of a month, the
    profile's own, where it was one month, so 0.3 months was scored as 1 and printed as 0.3.
    Months count on the reader's calendar (`formatMonthAfter`): whole months are calendar months,
    with a late day held at the end of a short month, and a fraction is that share of the month
    after by days. It added 30.44-day months in UTC, so Oct 1 plus one month printed "Oct 2026", a
    raise window at months 1–3 printed Oct–Dec, and Jan 30 plus one printed "Mar".
- Own lines, a reachable test, and crossings at the reader's runway (2026-10-02):
  - **Your own runway lines** (`#ops-runway-lines` on the planner; the raise line moved into the answer on 2026-12-24, §4.7): "start raising at" and "pause
    hiring at" a number of months of runway (`raiseAtRunwayMonths`, `hiringPauseAtRunwayMonths` in
    the profile, `?raiseAt=` / `?hirePauseAt=` on the link). Each prints the month it arrives at
    today's net burn, or that it is already here, and travels in the copy block and the memo.
    The company's lines beside the published ones, never in place of them.
  - **The commitment test for a returning reader.** "Test a decision against your runway" is a
    folded disclosure under the area table in "What it changes" (`CommitmentTestDisclosure`), with
    an area select for the runway note. The section folds on a first visit and the picker hides
    once the brief is open, so the two copies are never on screen together.
  - **Burn multiple capped.** The planner's risk score read spend ÷ revenue uncapped, so $1k of
    revenue against $150k of spend scored critical (150x) where the same company with no revenue
    scored moderate (4x). It is capped at the no-revenue 4x now; earning something never scores
    worse than earning nothing, and 20 months at $150k spend and $20k revenue reads a raise in
    months 2–5 rather than "now".
  - **Crossing emails at the reader's runway.** Every company on the published lines is emailed the
    same day a line is crossed. The plan-lines form can send the reader's runway band (a checkbox,
    on by default when a band is set; the band, never a figure), held as `pendingPlanRunway` with
    the lines and promoted with them on confirmation. A crossing email then adds the note this
    guidance carries for that area at that band, or the band's own stance where it has none, and
    dates the band (`describePlanLineCrossing`). New lines without a band clear the old one; the
    confirmation email names the band; `/privacy` 2.1 lists it.
  - **Outcome claims removed.** The analog playbook stated two competitor outcomes with no source
    ("burned 35% of the cash buffer", "shipped faster while competitors stalled"); the agent tool
    description in `/llms.txt` promised "what the winners did" and listed three of the four periods;
    two stakeholder-guide lines promised fewer surprises and avoided cuts. Each now states what was
    done or how to judge, not a result the record cannot show.
- Runway planner inputs are the operator's, or absent (2026-09-06). The panel used to open
  pre-filled with a fictional company (12 months, $700k burn, $450k revenue, 12% monthly growth)
  and offer to copy a board memo built from it; an emptied field became zero and read as
  "critical". Now `lib/report/runwayPlannerInputs.ts` resolves the request from the shared
  operator profile and reports which of runway (or cash), monthly spend, and monthly revenue is missing;
  the panel shows that sentence instead of a verdict until all three are entered. Growth is
  optional and blank reads as flat, which the output says. The memo lists its inputs and no
  longer claims to be "safe for board presentation".
- The `company` and `financial` interpretation views never received a company profile from any
  caller, so they described a built-in default (Series B, $1–10M ARR, 12–18 months of runway),
  and nothing drew them. Both went with the interpretation layer on 2026-10-27 (§1.0); the
  runway planner is where a company's own figures go.

### 4.5 One way to check a decision (2026-12-23)

There were three: the box on `/`, "Test a decision against your runway" beside it, and "Does this plan fit this week?" on
`/operate` with three modes. In a Cloudy or Stormy week they could disagree, because a plan was graded on the conditions
while its area pauses on its own lines: a hire read "Go ahead with limits" on `/operate`, in the API and in the agent tool
with Hiring on hold on the same page.

- **An area on hold holds the plan**, in `gradeDecision` (`lib/decisionShield.ts`), so every surface gets one answer. A
  plan that only replaces people who left still fits, and one that can be undone goes ahead with limits (below).
- **The box is the one test**, on `/` and in `/operate`'s step. The runway sum moved into its answer and takes the cost and
  the area from the plan, and the call is read again on the reader's figures.
- **Old links hold.** `#ops-decision-shield`, `#ops-decision-shield-panel` and `?plan=` land on the box, answered on the
  server. A two-plan link offers both plans; a pick-from-a-list link opens an empty box.
- **Retired:** comparing two plans side by side, picking stage, category and action from lists, saved presets, the example
  companies, the VC-backed or bootstrapped switch (the stage the reader set decides it) and typing a monthly cost with no
  plan. The random browser identifier went with the presets, the last thing that read it, and /privacy says so.

Guarded by `tests/askDecision.test.tsx` (a sweep across conditions) and `tests/planPageLead.test.ts`.

- *The box follows its own rule (2026-12-23).* In a Freezing week it held "Hire an engineer to replace the one who left"
  above the rule "Only replace people who leave", suggested contract-to-hire terms, and held the plan again when a reader
  typed those terms in. The decision was to let both through. `lib/planTerms.ts` reads the plan's words, and `gradeDecision`
  applies them in this order:
  1. Runway under 12 months holds any plan.
  2. A hire that only replaces people who left fits. Hiring more than it replaces is a new hire.
  3. A discount customers pay a full year up front for fits, because it brings cash in.
  4. A plan that can be undone goes ahead with limits where it would have been held, and fits where it had limits. In a
     held Cloudy week it used to fit outright, so that one answer got stricter.
  5. Size comes last, so no wording shrinks a cost.

  "What would change this" is a new line on the answer, in the copied note, in Slack and in the API (`whatWouldChange`). It
  gives the terms or size that would move the call, then what the week would have to do. The terms are in
  `DECISION_WAY_IN`, and `tests/decisionWayIn.test.ts` types each one back in, so the box can't refuse its own suggestion.
  A vendor deal no longer gets the advice meant for a customer discount. Known limits: "Don't hire anyone" is still read
  as a hire, and "a role we can't deliver without" is a judgment the words can't settle, so the rule beside the answer
  says it instead.
- *Check a plan in Slack (2026-12-23, #1783).* `/whether hire 2 SDRs`, `/whether standup` (the
  week in three lines), and "Check with Whether" on any message. The answer is "Check a decision"'s
  own (`answerAskedDecision`), with the line the area waits on, and only the person who asked sees
  it. `lib/slack/planCheck.ts` writes the replies; `app/api/slack/command` and the existing actions
  webhook take the requests, both behind `SLACK_SIGNING_SECRET`. A reading slower than Slack's
  three seconds is answered late at the `response_url`. No model reads the text and none of it is
  kept (/privacy 2.5). The app itself is created from `docs/developer/slack/manifest.json`, which
  asks for the `commands` scope and nothing that reads messages. Not built: a custom unfurl. It
  needs a bot token, an events endpoint and permission to read links in every channel, and a pasted
  link already shows the page's card. (`tests/slackPlanCheck.test.ts`)

### 4.6 The falling cash leads the runway planner (2026-12-23)

The owner asked which charts needed work and took all five suggestions; this was the first. The chart of cash falling to
zero sat in a fold, "Will it outlast these conditions?", with past conditions shaded behind it and no raise window. The
answer above drew the range to hold on a scale of its own.

`RunwayCashChart` (`app/operate/components/runwayCashChart.tsx`) is in the answer, straight under the months: the cash,
the month it runs out, the raise window (one date since 2026-12-24, §4.7), and the range to hold under the same months. Until all three figures are in, the plain scale stands there as before. A runway more than twice
the range to hold runs off the plot, because fitting it would squeeze the raise window to a hairline.

What went: the fold, and the median past stretch drawn on the chart. How long past stretches lasted is a sentence beside
the range to hold. The second cash line, for a decision's cost, was never drawn on this page and is gone with it.

Guarded by `tests/runwayCashChart.test.tsx` and `tests/runwayPlannerPanel.test.tsx`.

### 4.7 One date to start raising by (2026-12-24)

The planner's raise window was counted from today by risk level, so it moved every time the page was opened, and it stood
beside "Fundraising on hold this week": "Raise Jan to Mar 2027 (on hold this week)" for a company with 21.9 months of
runway. The owner asked for one date.

- **The date** (`lib/report/raiseDate.ts`) is when runway falls to the months a round takes to close plus the months of cash
  wanted when it does. Both start at 6, which is a guess and is called one on the page, and both are boxes under the date.
  `raiseAtRunwayMonths` holds the sum, so saved lines and old links keep the date they gave; `raiseCloseMonths` (`closeIn`
  on a link) says how much of it is closing time.
- **It holds still.** The profile keeps the day the cash was true (`cashAsOf`, `asOf` on a link): the day it was typed, or a
  filing's period end. Every date on the planner counts from that day, not from the day the page is opened. Past a month
  the page says so, and how much runway is left if cash fell as planned.
- **The week fits the date, and doesn't move it.** With fundraising on hold: go if it restarts before then, and start anyway
  if it hasn't. Beside it is how long past holds lasted on the month-end record (`pastHoldMonths`: on at a pause line, off
  when both restart lines hold), with no estimate for this one. The sentence on past stretches of the week's conditions
  gives way to it, so one piece of history shows at a time.
- **A date already past** reads "Start raising now", with the cash left and what would be left at closing.
- **Hiring** is a try-out under the date: people and cost a year give the month the date would come forward to. It is kept
  nowhere.
- **Everywhere the window was**: the chart marks the one date on the falling cash; the copied summary, the memo and the
  working say it too. A bootstrapped company gets none in any of them (its copied summary and memo used to carry a window).

What this changes for a company under the range to hold: the risk score no longer says to raise now. A Series A with 15
months in Freezing conditions was told "now" and is now given the month it reaches 12, beside what would close the gap to
the floor.

Guarded by `tests/raiseDate.test.ts`, `tests/runwayCashChart.test.tsx` and `tests/runwayPlannerPanel.test.tsx`.
