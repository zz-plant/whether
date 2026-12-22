# Current JTBD Map And Click Paths

Type: Canonical  
Scope: Shipped UI flows in `app/` as implemented on 2026-10-06.

Validation note: checked on 2026-10-06 against the code at `bc520ac3`. Each quoted label, heading and nav name was matched in `app/` and `lib/`, each route in `app/**/page.tsx`, and each redirect in `next.config.js`. `<…>` marks text filled in at runtime. The flows were not walked in a browser.

Navigation (regrouped 2026-10-08; see `docs/decisions/feature-log/01-product-surfaces.md` §1.0a): the header tabs are `This week` (`/`) · `Decide` (`/operate`) · `Record` (`/history`) · `Guides` (`/resources`), followed by the text links `Use it elsewhere` (`/share`) and `About`, then search (⌘K). There is no `More` menu on a wide screen. Each group's pages sit in a tab row above the page intro: `This week` · `Why it changed` (`/signals`) · `How much to trust this week` (`/trust`); `Decide` · `Runway planner` · `Scenarios` · `SaaS multiples` (`/comps`); `Record` · `Compare periods` · `Calibration`, then `Product writing`, `Sources` and `How the scores are built`. A phone shows the four groups and `More` in a bottom bar; `More` opens search, every group's pages and the utility links. Since 2026-10-23 the utility links are Use it elsewhere, API & MCP, About, Contact and Search — `/contact` had no inbound link before, so it joins the footer brand row, the phone's More sheet, the palette and `/llms.txt` from the one `utilityLinks` array — and a failed search now offers the four groups by the names the header prints (`/search`'s empty state hand-listed `Evidence`, `Plan`, `Toolkit library` and `Trust` before the regroup renamed them). Most report pages index their sections under `On this page` on a wide screen and as a chip row on a narrow one.

## 1. Get this week’s operating call fast

**JTBD:** When I open Whether at the start of the week, help me know what to do now without reading a macro essay.

**Clicks**
1. Open `/` or click `This week` in the header.
2. Read the verdict card: the conditions word, the week's headline action, one line on why, and the trust strip (`Data as of`, `Sources`, and `Margin`, which ends with whether the call could change next week). The card's conditions map says what each of the four conditions means; below `md`, where the card has no map, the one-line legend above the week says it.
3. Every visit reads the same order (re-checked against `app/page.tsx` on 2026-10-27): `What are you deciding?` (pick an area), the stage and runway the lines are set for (`Rules for a <stage> company with <runway> · Change`), `Why conditions are <condition>`, `What changed this week`, `What would change our mind`, `Has this happened before?`, `Get notified when something changes` and `Share`. Before a band is chosen, the area rules' runway note links `pick your cash runway` to the stage and runway line.
4. For execution detail, click `Build this week’s plan →` under the areas (the label follows the `Plan horizon` choice), or `Decide` in the header.

**Current output**
- Conditions and the operating call
- Each area's rule, with the line that pauses it and the line that resumes it
- What would change the guidance, drawn against both scores' lines
- Freshness and confidence on the trust strip; `How this is judged` opens `/trust`

## 2. Share a meeting-ready artifact without rewriting it

**JTBD:** When I need to brief leadership or Slack quickly, let me copy a ready-made artifact instead of translating the call myself.

**Clicks**
1. On `/`, click `Copy Brief` under the verdict card. It copies a Slack-formatted brief, or opens the device's share sheet where the browser offers one. The `C` key and `Copy Slack brief` in the command palette press the same button.
2. Under `Share`, click `Share or embed this →`, or `Use it elsewhere` in the header (`/share`).
3. On `/share`, pick a format from the list (the `Format` select on a phone), then click its copy button:
   - Chat: `Copy Slack post`, `Copy full brief`
   - Social: `Copy LinkedIn post text`, `Copy X post text`, `Copy Bluesky post text`
   - Meetings: `Copy meeting pack`, `Copy agenda`, `Copy slide text`
   - Docs and email: `Copy email`, `Copy investor update`, `Copy portfolio note`, `Copy citation`
   - Tickets: `Copy ticket brief`
4. On `/share`, the meeting pack and Monday agenda formats add `Add a Monday review to your calendar`, and the feed list beside `RSS` offers each Monday's guidance as a calendar subscription (also `Calendar` in the footer). The header's Share cell, `⇧S` and `Share this page` in the palette open the share panel on any route. `Files and images for a deck or a thread` copies the slide and the brief card to the clipboard and holds the board slide (`Download PPTX`, `Download PDF`, `Open SVG`) and `Open brief card`. `For agents, scripts and feed readers` links the API page and the feed.
5. `Decide` and `/trust` each end on one `Share or embed this →` link to `/share`.

**Current output**
- A Slack-formatted brief from `/`
- Fifteen formats on `/share`, grouped by where they get pasted, and the slide and card on the clipboard
- The board slide as PPTX, PDF or SVG, and a PNG brief card
- A Google Calendar event for next Monday's review

## 3. Validate why the call moved and whether to trust it

**JTBD:** When someone challenges the weekly call, show me the evidence, freshness, and trust status fast.

**Clicks**
1. Click `Why it changed` in the `This week` tab row (`/signals`), or follow the link from `What changed this week` on `/`.
2. Read `What changed` and `What would change our mind`.
3. Under `Deeper evidence`, open the question you need, such as `What are interest rates doing?`, `How have the two scores moved this year?` or `What would conditions be with different lines or inputs?` (which inputs count, as well as the lines).
4. For provenance, click `How much to trust this week` in the tab row, or `How this is judged` on the call card.
5. On `/trust`, read `How the scores are built` and `Sources and last update`. In a week with live data and no active warning, `Limits, and what would change the guidance` folds `Margin and reliability limits` and `What would make this recommendation wrong?`; in any other week they render open. The citation and the meeting snippet are `/share` formats.

**Current output**
- Each signal against its earlier reading and its lines
- The derivation from public data series to the guidance
- Each source feed, whether this reading came from it live, and when it last updated
- Pause and flip conditions, active warnings, and a one-line citation

## 4. Replay a prior regime window before changing plans

**JTBD:** When I want context from an earlier month, let me replay historical posture before revisiting current bets.

**Clicks**
1. On `/`, click the week title (`Week of <date>`) between the `Previous week` and `Next week` arrows. Pick a month under `Past weeks` or a period under `Replay a known period`; `Back to this week` returns to the live brief.
2. On `Record` (`/history`), `Conditions by month` shows every month's conditions. The pills under `Each closed year` open `/history/<year>`, and each card under `Published weekly briefs` opens that frozen week at `/brief/<week>`.
3. On `Why it changed`, open `What did the brief say in an earlier month?` under `Deeper evidence`, choose a month and click `Load month`.
4. To set two months side by side, click `Compare funding conditions across periods` on `/history` or `Compare periods` in the `Record` tab row (`/history/compare`), then choose `Period A` and `Period B`.

**Current output**
- An archived month's brief and evidence, marked as archived
- The month-by-month record and the published weekly briefs
- Two months' scores, lines and rules side by side

## 5. Turn the call into this week’s operating plan

**JTBD:** When I need to approve or hold changes to team pace, roadmap, and spend, translate the posture into bounded operating rules.

**Clicks**
1. Click `Decide` in the header (`/operate`), or `Build this week’s plan →` on `/`.
2. Read `This week's rule for each area`, open on arrival: one row per area, with the line that pauses its rule and the line that resumes it.
3. Read `Rules before you commit`, also open: the top three `Stop`, `Start` and `Keep limited` rules. Click `Show all rules` for the full lists.
4. Before approving, read `Warnings to read before you approve` under `Risk checks` at the foot of the page.

The page index runs `Rule for each area` · `Rules before you commit` · `Test a decision` · `Set your own rules` · `Finance strategy` · `Risk checks`.

**Current output**
- Each area's rule with its pause and restart lines
- Stop, start and keep-limited rules for new commitments
- Warnings that name an assumption the plan rests on and how to check it

## 6. Model runway, raise timing, and burn changes

**JTBD:** When finance or leadership asks what this regime means for cash posture, help me test runway decisions against the current call.

**Clicks**
1. Click `Decide` in the header, then `Runway planner` in its tab row (`Decide` · `Runway planner` · `Scenarios` · `SaaS multiples`), which opens `/operate/financial`. The `Finance strategy` step on `/operate` links to the same page.
2. In `Runway planner`, enter `Cash in the bank ($)`, `Monthly spend ($)` and `Monthly revenue ($)` (0 counts). `Enter runway in months instead` swaps the cash box for `Runway (months)`; typing either replaces the other. `Try an example` fills all three.
3. Read `Your runway` beside them: the months, the month cash runs out, and where it sits against the range to hold. Cash and spend alone give "At least …"; until then the panel names what is missing. A company whose revenue covers its spending is told there is no runway to plan against.
4. Under it, read `Raise`, `Spending` and `Getting to <n> months`, each over the week's own line for that area, then click `Copy plan summary`, or `Copy link to this plan` for a link that opens on the same figures.
5. Optional: open `Assumes …` to change stage, sector and growth, or `Public company? Fill from an SEC filing`.
6. Optional, below the answer: `Will it outlast these conditions?`, `Your own lines for raising and hiring` (`Start raising at (months of runway)`, `Pause hiring at (months of runway)`), `Does a project pay back in time?`, `How is this worked out?`, and `Budget memo` with `Copy memo`.

**Current output**
- The runway in months, the cash-out month, and the raise dates and spend change in the reader's own figures
- A copy-ready summary, and a budget memo built from the entered figures
- Figures persist in this browser (`whether.operatorProfile`), never in the page's address, and feed `Test a decision` on `/operate` and `Test a decision against your runway` on `/`; `Stage` writes the stage cookie the brief reads

## 7. Route the weekly call by role

**JTBD:** When different leaders need different decision framing, let me translate the same call into a role-specific path.

**Clicks**
1. Click `Guides` in the header (`/resources`).
2. Under `More tools` at the foot of the page, open `Browse by role, company stage, situation or toolkit`.
3. Under `Help by role`, click a role to open `/resolve/<slug>`. A link under `By role or stage` instead reloads `/resources` with that role's or stage's guidance under `More tools`.
4. On the role page (`For <role>`), read `Decisions this role usually owns`, `Common mistakes` and `When conditions change`, then pick from `Recommended tools`.

**Current output**
- The decisions the role owns, its common mistakes, and how its moves shift when conditions change
- Toolkits recommended for the role, each naming the artifact it produces

## 8. Jump to the right toolkit for a specific situation

**JTBD:** When I already know the decision situation, take me straight to the right operating instrument.

**Clicks**
1. Click `Guides` in the header.
2. For a single question, pick it from `Direct answers`, grouped by decision area; each opens `/answers/<slug>`.
3. For a reusable worksheet, open `Browse by role, company stage, situation or toolkit` under `More tools`. Pick a tool under `Recommended tools`, or a situation under `Help by situation` (`/resolve/<slug>`, which lists its own `Recommended tools`).
4. On the toolkit page (`/toolkits/<slug>`), work through `Prep checklist`, `Run sequence` and `Signs it worked`. `What's in this toolkit` links each instrument to a guidance page, and `Related guidance` lists the rest.

The toolkit page's breadcrumb reads `Guides` › `More tools` › the toolkit; `/toolkits` on its own redirects to `/`.

**Current output**
- A one-answer page per common decision
- Toolkits matched to the situation
- A prep checklist, run sequence and success signs for each toolkit, with links to its instruments

## 9. Carry the call into Plan when company context is needed

**JTBD:** When the base weekly call needs company-specific guardrails or exceptions, carry it into Plan instead of using a separate personalization branch.

**Clicks**
1. On `/`, set `Stage` and `Cash runway` under the verdict, where the page says whose lines these are; on a phone, the same two choices sit in the header. The pause and restart lines rescale to them.
2. Click `Decide` and enter the company's figures in `Runway planner` (section 6).
3. On a live week, adjust the numbers under `Set your own rules` and click `Email me when these change`.
4. Copy the result from `/share` (section 2).

**Current output**
- Pause and restart lines scaled to the company's stage and runway
- Plan lines the team agreed, with an email when one is crossed
- Share formats built on the live weekly call

## 10. Test one move before committing to it

**JTBD:** When I am about to commit to one move (a hire, a price change, a roadmap bet), tell me whether it holds under this week's lines.

**Clicks**
1. Click `Decide` in the header. `Test a decision` is open on arrival. (`/resolve` lands here too.)
2. Choose `Describe a plan`, `Compare two plans` or `Pick from a list`, then enter the move. The verdict appears once there is a plan to judge.
3. Read the `Decision verdict`, then click `Copy verdict`, `Copy link` or `Record this decision` (not offered when comparing two plans: record one by describing it on its own).
4. On `/`, pick an area under `What are you deciding?`, or open `All five areas, side by side`; `Test a decision against your runway` tests one commitment in an area against the runway you entered.
5. For a yes-or-no on a common decision, use `This week's answers, by area` on `Guides` (the step links there).

**Current output**
- A verdict on the move and the reasons for it
- For a described plan: sizing, what the plan assumes, its pause line, and a more reversible version
- A copyable verdict, a link to it, and an entry in the browser's decision record

## Retired on 2026-10-08 (the regrouping)

- The header tabs `Brief`, `Plan`, `Evidence`, `Resolve`, `Trust` and `History`, and the `More` menu. `/resolve` redirects to `/operate#ops-decision-shield`, or with a role, stage, library or toolkit selection to `/resources#more-tools`; `/answers` to `/resources#answers`; `/guides/*` to Guides' `More tools`.
- `Share the brief` on `Decide`, `Copy as a slide` and `Copy as an image` under `Do and share`, and `Cite this guidance` and `Meeting snippet` on `/trust`: all on `/share` now, except the trust citation line, which `/share`'s `Citation` format replaces.

## Retired since the version at `6a55a222`

- The header no longer says `Planning` or `Decision Tools`; those tabs are `Plan` and `Resolve`. `/planning` redirects to `/operate`, `/evidence` to `/signals`, and `/decision-tools` to `/resolve`.
- The ship checklist and its GO / WAIT / KILL score are gone: `/resolve/ship-checklist` redirects to `/resolve#direct-answers`.
- Decision Memory and the regime alert log are gone from Plan. `/operate/memory` redirects to `/history`, and `#regime-alert-log` opens the `Share the brief` step. Email alerts come from the subscribe form under `Do and share` on `/` and from `Set your own rules`.
- Most click labels in that version no longer exist; `git show 6a55a222:docs/current-jtbd-click-paths.md` prints it.
