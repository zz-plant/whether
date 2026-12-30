<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: guidance, pause and restart lines

How the rules become sentences: pause and restart lines, distances, what moved, and the same claim on every surface.

### 1.1.1a Bounded rules are data; the sentences are derived (2026-09-08)
`BoundedDecisionRule` carries `pause` and `resume` clauses — a verb, a list of numeric
`RuleCondition`s (metric, operator, value), a join word and an optional qualifier — and
`pauseTrigger`, `resumeTrigger` and `flipConditions` are derived from them by `formatRuleClause`
(`lib/report/boundedDecisionRules.ts`). Before this the rule stored only the sentences, and three
separate regex parsers read the numbers back out of them: `parseRuleThresholdConditions` for the
rails and lane states, `parseDistance` in the CLI contracts, and the hero's rail builder. All three
are gone; `resolveDecisionLaneState`, `buildBoundedConditionRails` and the CLI's flip distances
read the conditions directly, and `WeeklyLockCommitment.flipLines` / `whatFlipsNext.thresholdLines`
carry the regime-flip lines the same way.

Every surface that printed the corridor per area now draws it once and tabulates the areas:

- **Plan, "Rules by area"** (`playbookPanel.tsx`): one rail per signal for the shared corridor
  (`buildSharedCorridorRails`), then a table of Area · Action now · Pause if · Change course if,
  where the pause and re-open cells are the lines with the distance to the nearest one
  (`formatPointsToLine`: "44 pts away", "tripped", "holds"). Five cards of three sentences each
  stated the same four numbers fifteen times.
- **Published brief** (`/brief/[week]`): records frozen from 2026-09-08 carry `scores` (both
  readings and their weekly deltas) and per-decision `pause` / `resume` lines. The page renders a
  readings row with rails and the decisions as the same table; older records fall back to the
  sentence layout. `buildPublishedBriefReadingLines` adds a `Readings:` key/value block to the
  Slack and email updates. The archive is append-only, so the 2026-w31 record keeps its prose.
- **Slack brief** (`lib/export/briefBuilders.ts`): `buildReadingLines` prints
  `Funding pressure: 32/100 · -8.0 vs last week · pause > 76 (44 pts away) · re-open < 66 (holds)`
  under the posture line, and per-area rows print lines with a distance instead of the sentence.
  `Do now` no longer falls through to `assessment.constraints[0]`, which is the operating-limits
  list printed in full further down and made the slot a verbatim copy of operating limit 1.
- **Weekly email** (`lib/email/sendWeeklyBrief.ts`): a readings row (both scores, deltas,
  confidence) in text, HTML and the Slack mirror; the regime prints as its public label, not the
  engine enum; the two static regime paragraphs are gone.
- **What-changed rows** (`weeklyChangeReport.tsx`): each moved signal is label, reading, signed
  delta with a direction glyph and a sparkline; the model's sentence survives as `sr-only` text.
- **Runway planner** (`runwayPlannerPanel.tsx`): risk, safe band, raise window and burn range are
  drawn as `RangeBar`s with the operator's own runway marked; the sentence is the caption (behind
  "How is this worked out?" since 2026-12-22, §1.1.117).
- **Trust formula reference**: the regime rule is a 2x2 quadrant SVG, confidence a three-band
  ladder, and the two saturating score components small ramp plots, all from engine constants.

Three families of duplicated prose collapsed to one source each: data-state guidance
(`DATA_STATUS_GUIDANCE` in `trustStatus.ts`, read by the homepage banner, the freshness popover and
the export panel), distance-to-line (`formatBoundaryDistance` in `reportFormatting.ts`, read by the
homepage evidence list and the evidence rows), and the meeting packs on
`/share`, `/operate` and the export panel, which pasted the board brief — the whole Slack brief with
the slide bullets appended — beside the Slack brief and now carry the slide bullets alone.

### 1.1.1c A reading follows the rule; it does not sit in parentheses inside it (2026-10-09)
The rule-line builders stapled a gloss onto every line that carried a reading: a met pause or
restart line read "funding pressure is above 76 (already true at 90)", and the change line put
"(90 today)" after one score and "(49 today)" after the other, two parentheses of one kind in one
sentence, on every page, paste, email and alert that prints the rule.

- **Pause and restart lines** (`formatRuleClause`, the stage lines in
  `buildScopedVariantDecisionAdjustment`): a met line states where the score is ("is above 76"),
  and the reading follows the rule as its own sentence, `formatReadingsNow`
  (`lib/report/reportFormatting.ts`): "Pause net-new hiring if funding pressure is above 76 or risk
  appetite falls below 44. Funding pressure is 90 now." Compaction (`extractCompactClause`, behind
  every "Pause if" slot) keeps that sentence with its rule, so a compact slot still says the line
  is met. An alert that names the crossing itself drops it (`withoutReadingsNow`).
- **The change line** (`buildCallChangeLines`, `buildFlipThreshold`): the reading rides in the
  move, "Funding pressure falls 20 pts from 90 to 70 or below, or risk appetite rises 1 pt from 49
  to clear 50." A crossed line is stated like a met pause line.
- **Frozen records** w38 to w41 stored the old forms; `publishedBriefs` restates them at display
  in the new one, as it already restated retired signal names: same lines, same readings.

`tests/readerClauseShapes.test.tsx` holds it: no rule, stage or change line carries a parenthesis,
and no frozen record's update prints a stored "(already true at N)" or "(N today)". The same file
fails reader copy on two clause shapes found in the same pass — a wh-clause stapled onto a list
("Look up what the guidance said in any past month, and how it held up.") and one gloss printed
twice in a sentence — across the offline pages, all 74 `/history/[period]` pages, the page
descriptions, the navigation, every golden paste, the frozen records' updates and `/llms.txt`.
`docs/editorial-guardrails.md` → Sentence shape has the rules.

### 1.1.28 Say what the move did to the decisions (2026-09-29)

The archive's account of two consecutive weeks was the same sentence: `data/published_briefs.json` w38 and
w39 both say "Pressure increased by +3.0 this week. Slow new commitments until conditions stabilize.",
beside the guidance "freeze new commitments". Three things were wrong with it. "+3.0" is a figure in a unit
nothing else uses (`buildWeeklyMovementMetric` sums a regime step and per-signal moves and clips them at ±3).
"Slow new commitments" is an instruction of its own, printed whenever pressure rose, over guidance that had
already said something stronger. And "this week" was not the comparison: both weeks were measured against
Aug 31 (§1.1.26). Nothing said what a reader who acts on lines needs to know, which is whether anything
*crossed* one. Against Aug 31 (63 and 56) both weeks did, and against each other (w38 77 and 42, w39 85 and
39) neither did.

**What ships.** One derivation, `buildDecisionMovement` (`lib/report/decisionMovement.ts`), read by every
surface below. Each area is a small state against its own lines, taken from the same conditions the rules
table prints through the same `isRuleConditionMet`: *paused* when any pause line holds, *resumable* when
every numeric restart line holds, *holding* otherwise. It compares the state at the earlier reading with the
state now and names the lines that decided it. Five movements: `paused`, `lifted`, `resumable`,
`resumeLost`, `held`. Coming out of a pause into resumable names the restart line, the further one a score
has passed. The sentence, for the Sep 25 read:

> Since Aug 31, conditions changed from Sunny to Freezing and the pause now applies to every area: funding
> pressure rose through 76 and risk appetite fell through 44.

A week nothing crossed says so and stops: `Conditions held steady since Sep 15; no pause or restart line was
crossed. Last week's guidance stands.` A change of conditions with no line crossed says that
(`tests/decisionMovement.test.ts` holds the shapes). It claims nothing without an earlier reading, nothing
about the market state when the assessed state is not what the scores classify into (a change waiting on
confirmation), and reads "this week" where the source did not date the earlier reading.

**Where it prints.** The lead over "What changed this week" (followed by the nearest line on a quiet week,
`buildChangedLead`); the by-area table's **Changed** column, which used to carry a fixed re-check sentence for
whichever three areas the largest moves pointed at whether or not the rule had anything to re-check, and now
says what happened to that area's own lines ("Pause now applies: risk appetite fell through 44."), names
the side of its lines an area a move did not touch held on ("Pause still applies: no line crossed since Aug
31.", §1.1.56), and draws no column on a week nothing
crossed; the first-visit picker's amber note for the chosen area; `weeklyMovement.summary`, and so the frozen
record's `whatChanged` (new freezes only: the archive is append-only, and w38 and w39 keep the sentence they
were frozen with); `decisionShiftSummary` and `decisionShiftHeadline`, which are the "Changed:" line in the
share artifact, `/api/decision` and the read-this card; the lead line of "What changed this week" in every
paste (`buildReadingLines`, which the issue-tracker form now shares instead of keeping a private copy); the
agent state (`change.summary`, and `change.crossed`, grouped by how the areas moved with the lines that
decided it); and `whether changes` (`decision`). `weeklyMovement.score` and `.direction` are unchanged.
**Not on the brief card**, which is at 769px of its 800 in the worst case (§1.1.27); it already prints each
score against the line and the earlier reading.

**On the share card, whole (2026-10-01).** The weekly share card's "What changed" box and the link preview
print `headline`, the sentence without its evidence, and the box holds 140 characters. The Oct 1 reading
(90 and 44 against Aug 31's 63 and 56) changed conditions and moved areas two ways, and its headline ran to
174, so the card printed "…Spending and New bets; the…". `headlines` now carries the headline and then
whole sentences that say less, and `fitMovementHeadline` takes the first that fits: the conditions clause
goes first, because the card prints the conditions now in its own label ("Since Aug 31, the pause now
applies to Hiring, Fundraising, Spending and New bets; the restart line is no longer met for Roadmap."),
then the areas go to a count ("…and every area crossed a pause or restart line."). `tests/decisionMovement.test.ts`
holds every reading on a grid to the box.

**Your record, on the brief.** `/decisions` was reachable from the footer, the command palette and the confirmation under the Decision Shield's record button, and nothing in the brief connected the two halves of one question (which of my commitments rest on what moved?). A
browser that has recorded a decision now gets one line under the returning-visitor strip, in the record's own
headline ("1 decision rests on conditions that have moved since it was recorded." / "All 3 decisions on this
browser still rest on conditions that hold.") and a link to the rows (`YourRecordNote`,
`app/components/home/YourRecordNote.tsx`). Nothing renders for a browser with no record, on a failed read, or
on an archived week. Nearly every browser on `/` has an id (the alert toggle mints one), so the page asks
the server only when the browser remembers having recorded something: `whether.decisionMemory:<id>` (a key
the registry already accounted for and nothing used) holds the count, kept by `fetchDecisionLedger` and
`logDecisionToLedger`. A browser that recorded before this shipped sees the note after it next opens
`/decisions`. `/privacy` 2.3 says so.

**The analogue says how it differed.** "The last time conditions moved this way" printed Sep 2022 and where the
scores stood three months on, which reads as a forecast to anyone who is not told where that month started.
On the Sep 25 read it found Stormy to Freezing at funding pressure 79 and risk appetite 7; this week is Sunny
to Freezing at 90 and 43. The card now adds `Against this week:` (`describeAgainstToday`): the change it was
and this week's when they differ, each score then and now with what it means (`signalReadingMeaning`), and
"One earlier outcome, not a forecast." unless it is the same change with both scores within 5 points.
(Reworded 2026-10-08: each score reads "was 79 then and is 90 now", not "Then, … ; now they are …".
Reworded 2026-10-09: one sentence per score, and a meaning both readings share printed once —
"Funding pressure was 79 then and is 90 now; at both readings, money is hard to raise.")

**Found, not changed (decided in §1.1.51: the basis is last week's published brief).** The comparison is the previous month-end snapshot (§1.1.26), so every brief in a month
restates the same crossing: w40 would say what w38 said. A weekly basis for the archive is the previous
*published record* (its `scores` and `decisions[].pause/resume` are enough to run the same derivation), which
means both freeze writers (`scripts/freezeWeeklyBrief.ts`, `worker/workflows/weeklyBriefFreeze.ts`) supply
the earlier record to `buildPublishedBriefRecord`, and the archive page would then name a different basis
from the live one. Not done: it is a change to what the archive says about a week, which is an owner
decision.

### 1.1.31a One rule for "could change next week" (2026-10-01)

On the week of Sep 29, 2026 the homepage trust strip said "Not expected" and `/brief.md` said
"Conditions could change next week" about the same reading. The strip read the engine; the brief
read a second flag on the home model (8 points on the one-scale distance, or any change since the
month-end comparison), which stayed on for a month after a change that had already passed its
confirming reading.

- **The rule.** `couldCallChangeNextWeek` (`lib/report/trustStatus.ts`) is yes when a score sits
  inside the engine's 5-point near band (`diagnostics.transitionWatch`) or the engine is holding a
  change for its confirming reading (`regimeTransition.pending`), and no otherwise.
- **Its readers.** The trust strip reads it (`buildTrustStripProps`, with the reason beside it).
  The home model's `transitionWatch` is computed from it (`lib/report/homeBrief/builders.ts`), so
  `/brief.md`'s trust line, the memo lines, the change-watch row and the exports that read the
  model print the strip's answer. No surface keeps a rule of its own.
- **Data caveat.** `/brief.md`'s provenance line about the state of the data was labelled
  "Action", the decision contract's word for the operating action, so a week whose guidance was to
  freeze new commitments printed "Action: Safe to use for near-term planning; proceed with normal
  approval flow". It is labelled "Data caveat" (`DATA_CAVEAT_LABEL`) and reads "None." on live data;
  an archived, cached or held reading prints what that state asks of the reader. A live reading
  close to a line gets its Hold from the decision readiness line, not from the caveat (§1.1.77).
- Tests: `tests/homeBriefModel.test.ts`, `tests/pageReaderContradictions.test.tsx`,
  `tests/trustStatusTones.test.ts`. The lesson: docs/agents/lessons/tests-and-copy-rules.md
  ("Two flags for one claim").

### 1.1.49 One sentence per slot: the template copy that filled in the wrong value (2026-10-07)

A read of every reader-facing output for one week (pages, the Monday Slack post, the slide, brief.md,
the mandate, the agent views) found sentences assembled from templates whose filled-in values
contradicted another surface, or the reading itself.

- **Where conditions change.** The posture state's lines (`buildWeeklyLockCommitment`,
  `lib/report/decisionKnobs.ts`) were the same three in every regime — "Funding pressure ≤ 66 for
  two readings in a row", "Risk appetite ≥ 54 for two readings in a row", "Funding pressure > 76
  or risk appetite < 44: tighten again" — the default stage's resume and pause lines under the
  change line's label. The Monday post, the mandate, `/api/agent`, the CLI and the embed printed
  them, so a Freezing week was told conditions change at 66 when the homepage said 70, and to
  "tighten again" past a line it had already crossed. They are the edges of the reading's quadrant
  now, and the posture state's trigger is the brief's own sentence (`buildFlipThreshold`). A read
  built without that sentence (the stored snapshot the slide prints) gets both lines rather than
  the nearest alone; the answer pages print it for the score they are about, where they said
  "Trigger tighter mode if …" in every regime.
- **The guidance.** "Guidance:" printed the operating stance in the Monday post, brief.md and the
  operator brief, and the do-now line on the homepage, the email and the post `/share` copies.
  Every paste now leads with the do-now line, then the stance when it says more
  (`formatGuidance`, `lib/export/briefBuilders.ts`), and no "Do now" line repeats it.
- **Rule lines.** A line the reading already meets says so — "Pause if funding pressure is above 76
  (already true at 90)" — where every rule read as a move still to come. (Since 2026-10-09 the
  reading follows the rule as its own sentence, "… is above 76 or …. Funding pressure is 90
  now."; §1.1.1c.) An area's resume distance
  is the line holding it back (`bindingResume`), not the nearest of its AND-ed lines ("6 pts away"
  while funding pressure was 24 away), and "Line set by" names the scores the printed lines are
  drawn on, where it was fixed per area.
- **Figures and dates.** Rates print as quoted (4.05%), where the brief's chip read "3.9 → 4.0"
  beside a sentence saying the rate rose 0.2 to 4.1; index values print without ".00". brief.md and
  the operator brief are headed with the reading's date, not the Friday of its week. The evidence
  timeline's month reads "Showing:", where "Current: Aug 2026" sat under an October reading.
- **Labels.** `/trust`'s "Restart when" is the plan's restart line, not a second one about
  confidence; the last-time card's value label is "Change line"
  (`DECISION_CONTRACT_LABELS.watch.changeLine`); the Slack post's "Why this could be wrong" reads
  the confidence instead of telling every week "the scores sit near a line", and no longer opens a
  line "If it is:"; the mandate drops "No committed transition event in store."; refusal reasons
  say "guidance", not "posture".

`tests/fixtures/briefFormats.golden.json` was regenerated in the commits that moved these strings.

### 1.1.50 The rest of the sweep: evidence cards, summaries, embed and alerts, replayed months (2026-10-07)

The read in §1.1.49 went on to the other surfaces that assemble sentences from a reading.

- **Evidence cards** (`/signals/<watch>/<decision>`, `/api/cli/diagnostics`, newly frozen briefs).
  Each signal's label describes how far that signal sits from its own line, with the bands the
  published confidence uses (`resolveLineDistanceLabel`, `lib/report/confidence.ts`); it described
  the size of the week's move, so a score 2 points from its line read "well clear". Direction says
  whether the move made conditions tighter or easier for that signal (`isImprovingSignalDelta`), so
  falling risk appetite is "Tightening" and a rising recession warning gauge "Easing"; funding
  pressure is titled "Funding pressure", not "Capital conditions". The gauge's line repeats the
  Spending rule's 6-month payback bar (`SPENDING_PAYBACK_BAR_MONTHS`) instead of setting its own 12-
  or 9-month cap beside conditions the reading contradicted.
- **Cadence summaries** (`/api/weekly`, `/api/monthly`, `/api/quarterly`, `/api/yearly`,
  `/api/summary-delta`, `/api/cadence`, the agent interface, `/api/scores`). Dated
  by the reading's record date, never the week-ending Friday, which printed "Updated Oct 9" on Oct
  7. Each states the published confidence word and then "Conditions change if:" with the canonical
  sentence; "the signals behind it are barely moving" is gone, because the number behind it was a
  distance, not a speed. The weekly paste's confidence line is the published word, not the data
  tier, and it no longer lists the engine's governance settings as raw keys. The monthly reversal
  names the restart lines that re-open paused work. `/api/summary-delta` says "Conditions held at …"
  and reads an age label's unit, where "6m." became six hours.
- **Embed and alerts.** The embed's "Watch" line was Hiring's resume condition; it prints the
  weekly call's "Conditions change if" (and a calibrated stage's "Restart when"), the published
  confidence word in place of "MED", the record date, and one do-now item per line. The
  regime-change email prints the do-now line under "Action now" (it carried the regime's
  description) and the brief's change line (it said "the readings return to the previous
  conditions", the wrong way out). The decision deltas behind `/api/regime-alerts` and the digest
  fire on each area's published pause and restart lines, not the change lines. Threshold alerts print
  whole points; the weekly email says "1 point". The week's direction is judged on the two scores
  whenever either moved, so `/api/posture/current` reads "Since Aug 31: worse." where the gauge's
  0.06 rise had made a 27-point tightening "mixed".
- **Replayed months** (`/history/compare`, every `?month=&year=` read). The loader returns the macro
  series as of the selected month-end (`assessmentMacroSeries`) and null where a series' history
  does not reach; the compare page printed today's credit premium, inflation and unemployment under
  March 2020 and called the difference 0.00%. A missing value says "Not on record for this month".
  Each period column lists the five areas against that period's published pause lines, replacing
  hiring, expansion and fundraising "windows" graded on cutoffs no rule publishes ("Expansion pace:
  Open" under Freezing). A replayed month's caption is its move against the earlier month-end, not
  "This week's guidance …", and a held week's "Pause if" reads as a condition: "The decision can't
  be undone while the guidance is held."
- **Charts that draw the month-end archive** (`/signals`, `/history`). Rate moves are "Biggest
  monthly rate moves", dated by month in whole basis points; the weekly cadence option, which redrew
  month-end points under day labels, is gone. The recession warning gauge ribbon draws 10Y−2Y (it
  drew an unnamed blend, so it read 0.42 beside the row's 0.41pp) and every spread on `/signals` is
  in pp. A "12-month" change is measured across 13 month-ends, where 12 points spanned 11 months
  (risk appetite "fell 6" was a fall of 10). "Earlier months" names its own range; the phase map's
  count is "Months under each set of conditions" and says how many plotted months sit in another
  quadrant. Cluster and answer pages name the reading they compare against ("since Aug 31", not
  "Week over week" or "last week") and take their direction word from the two scores.
- **Frozen records and archive periods.** `/brief/[week]` shows its stored record through one
  translation layer (`publishedBriefDisplay`) that the page, the feed and both copy formats read;
  the records are not rewritten. Each move names the reading it is measured against — the record's
  stored `scores.comparedWith`, or the frozen week before it — where w40 printed "+27.0 vs prior
  week" against an Aug 31 reading five weeks earlier; future records store the comparison. Retired
  names and phrasing ("cash availability", "flips this call", "70.0") are restated in today's words,
  and a stored "Pause if" with no number is left out. `/history/[period]` pages are headlined with
  the conditions most of the period's readings held (a tie goes to the close), where 2022-Q3 read
  "Stormy" over a split that was 9 of 14 weeks Freezing; "held for the whole period" prints only
  when it is true. Periods ending before the record's first month-end are not generated, and their
  URLs redirect to `/history` (`next.config.js`).

### 1.1.52 Contradictions left from the sweeps (2026-10-07)

Four facts were still stated two ways on one page or paste.

- **The payback bar.** A chosen stage said "fund the channels that convert repeatably and pay back
  inside 12 months" (Series A) and "only where the cash comes back inside the year" (Bootstrapped)
  under a Spending rule that approves new spend only inside 6 months. Both read
  `SPENDING_PAYBACK_BAR_MONTHS` now (`lib/report/boundedDecisionRules.ts`): a stage adds emphasis and
  never relaxes the Spending bar, the precedent the tight-runway bar set in §1.1.51.
- **Room to move and the guidance.** The latitude blends the two scores, so it stays flat on a
  week one score crosses a pause line, and every "nothing changed" line read it: a week that paused
  four areas printed "This week's guidance is unchanged." (operator paste, `/history/compare`), "Call
  unchanged" (`/share` standup) and "The guidance is holding where it was on Aug 31." The latitude's
  line now speaks about the number ("Room to move unchanged since Sep 29.", `getNetDeltaLabel`),
  measured whenever a comparison exists rather than only on a regime alert (closing §1.1.26's "found,
  not changed"), and the quiet-day and standup lines read `describeGuidanceChange`
  (`lib/report/decisionMovement.ts`: `regimeChanged` or the movement's conditions change, then a crossed
  pause or restart line, else held). `steadyWeek`, `notchShiftLabel` and `netDeltaLabel` are gone; the
  last two were read nowhere.
- **Line precision.** The home model's "how close conditions are" line, the flip meter, the
  signal-influence rows and the regime-alert reasons printed the change line as "70.0"; the canonical
  "Conditions change if" sentence and the answer pages rounded it with `toFixed(0)`. All of them print
  through `formatThresholdNumber` (lib/formatters.ts), as the area rules do: whole points unless the
  line carries a decimal.
- **The week's direction beside the guidance.** The headline's rule (an improving week holds while a
  pause line is met, §1.1.51) is `resolveWeeklyTone` (`lib/report/reportEvidence.ts`), and every
  `directionLabel` reader was audited against it: `/api/decision`'s memo said "Conditions loosened this
  week." beside "Conditions are holding.", and the homepage sticky strip's badge read "Steady" every
  week, because it searched the trend label for words no label contains; both take the headline's tone
  now. A week with nothing to compare states no direction: the headline is the action alone (it said
  "Conditions are holding." beside "No previous reading to compare this week against."), the memo says
  so (it said "No material signal shift this week."), and the strip draws no badge.

### 1.1.54 One week's guidance, said once on every surface (2026-10-07)

A parity test that renders one week through every surface (`tests/weeklyClaimParity.test.tsx`, against
the claims in `docs/claims-ledger.md`) found the week's action built three ways.

- **Ordinary week.** The pastes, the Monday send and `/brief.md` led with the lead area's rule ("Limit
  hiring to backfills and mission-critical roles…"). The page, the embed and the share card led with the
  week's headline ("Conditions are tightening. Keep only the bets you can stop…"). The cause was the
  stored operating snapshot: it built its weekly call with no comparison, so it could not know the week's
  direction. It now compares the week as the page does (`resolveWeekComparison`), and the weekly call
  leads with the headline. The lead area's rule stays first among the Do now lines.
- **Held week.** The agent state and `/signals` read a week action that ignored the hold, and said
  "Conditions are easing. Grow what is working" beside a hold. The page held in its own words ("Slow
  approvals, require reversible bets…") while the pastes used the hold reason's. Every surface now prints
  the hold reason's action (`describePolicyHold`).
- **One builder.** `buildWeekActionNow` (`reportEvidence.ts`) is the week's action for the loader and
  the snapshot alike. The page card, the share card and the contract read that value first.

A routine reads the live surfaces early each Tuesday, after the Monday send, and reports any claim that disagrees across them
(`docs/agents/lessons/automation-and-deploy-gate.md`).

### 1.1.55 The rest of the ledger, held on every surface (2026-10-07)

`tests/weeklyClaimParity.test.tsx` now holds every claim in `docs/claims-ledger.md` on the ordinary and the
held week: the call, the week's direction, the comparison date, the two scores, what would change the
guidance and why a held week holds, beside the conditions, guidance, record date and confidence it held
before. It added the surfaces that print them: the Monday Slack post and email, the `/api/decision` memo
(`buildDecisionMemo`), the `/share` standup line, the homepage quiet-day line (`buildHomeQuietDayRead`) and
the frozen archive record. A surface that does not print a claim is not held to it. What it found:

- **What would change the guidance had two builders.** The contract's "Conditions change if" is in score
  points; `lib/report/flipProximity.ts` answered in interest rates, and four one-line surfaces printed its
  first move alone as the nearest. On the ordinary week the standup read "Conditions changed to Stormy,
  0.22% from flip; review pace." while every other surface said the nearer line was risk appetite's, 9
  points away; on the held week, "Guidance unchanged, 0.15% from flip; no pace change." beside guidance that
  changes when the two scores agree. They now read one builder. `buildCallChangeLines`
  (`lib/report/reportEvidence.ts`) is the sentence's clauses as values, and `buildFlipThreshold` joins them;
  `buildCallChangeLine` reshapes them for a line with room for one clause: the nearer line in points, or a
  held week's own condition. The standup reads "Conditions changed to Stormy; review pace. Conditions change
  if: Risk appetite rises 9 pts to clear 50 (41 today)." and, held, "Guidance on hold this week; no pace
  change. Conditions change if: The two scores point the same way for a second reading; until then the
  guidance is not changing." (`buildStandupLine`, `lib/report/decisionMovement.ts`). The quiet-day line,
  which read "Conditions unchanged — If the 1-month Treasury bill rate rises 0.15%, conditions turn
  Cloudy.", closes the what-changed lead with the same line ("…Last week's guidance stands. Conditions change
  if: …"); the lapsed-return panel prints it, and the `/share` work-item blocks print the contract's whole
  sentence under "What would change our mind".
- **The interest-rate moves, kept as a translation.** Read against the code, each move crossed the same line
  as the sentence's clause on its axis, but the set was a different answer: sorted by the size of a move in
  two different rates (a 0.22-point bill-rate move to a line 38 points away led a 0.25-point curve move to one
  9 points away); scanning for any change of quadrant, so while the machine held a crossing it reported a 0.01
  move toward conditions the scores were already in, beside "(already true at 41)"; and on a held week it said
  what market move turns the conditions under a sentence whose condition is the scores agreeing. It now
  translates the sentence's lines, in its order, scanning for the line itself; a line already crossed and a
  held week get none. It prints only in the "In interest-rate terms" fold under "Conditions change if",
  labelled by score, because it is the one place the page says what has to happen in the market. The move is
  in percentage points ("rises 0.22 percentage points"), not "0.22%" (`formatPointsMove`, now in
  `lib/formatters.ts` with the flash alert's), and "flip" is gone from the copy.
- **A held week's "Conditions change if" was the score lines off the contract.** The report loader's
  `flipThreshold`, the posture state's `whatFlipsNext.flipTrigger` and the home model said the two lines on a
  held week, so `/api/decision`'s memo and shift summary ended "Conditions change if: Funding pressure rises
  25 pts to clear 70 (45 today) or risk appetite falls 12 pts to 50 or below (62 today)." beside a trigger
  that said the scores had to agree, the weekly mandate's `nextFlip` said the same, and the agent state and
  `/api/cli/status` listed "Funding pressure above 70" and "Risk appetite at or below 50" as what would change
  held guidance. All read `buildWeekCallChangesIf` now, the hold's condition on a held week; so do `/trust`,
  `/signals/[cluster]`, `/resolve` and the frozen record, which print the loader's.
- **The call was composed twice.** The operating snapshot compared the week (§1.1.54) but passed no regime
  alert, so the stored call took the stance rule's no-change branch on a week the conditions changed:
  "Favour releases that pay back quickly and can be rolled back." in every paste, the embed and the Monday
  sends, where the page's own model, the `/api/decision` memo and the frozen record's summary said "Ship
  fixes and releases that pay back quickly; hold anything you could not reverse." The snapshot builds the
  alert from its comparison as the loader does, the memo is built around the contract's call, pause line and
  sentence, and the frozen record's summary is the contract's `currentCall`.
- **Every change of conditions read "tightening".** `resolveWeeklyTone` now reads which way the conditions
  moved (`REGIME_SEVERITY_RANK`, from `ReportDynamics.previousRegime`): harsher tightens, milder eases, or
  holds while a pause line is met. A week the machine confirmed Sunny over a Stormy brief on the same scores
  had headlined "Conditions are tightening. Keep what is working, and don't start anything new this week.",
  with "Conditions tightened this week." in the memo; it reads "Conditions are easing. Grow what is working,
  one milestone at a time." Without the earlier conditions the old rule stands.
- **A card detail that could not render** (`cardCallDetail`, `app/page.tsx`) is gone: the card's call is
  the week's action, so the detail always equalled it.

Left as they are, and named in the test: the agent state's `change.direction` is the comparison's own label
("mixed" on the ordinary week beside "Conditions are tightening."), not the headline's tone; changing it is an
API decision. (Two more were left here and are fixed below: the Monday sends printed no comparison date, and the
Monday post was cut at Slack's section limit.)

The last four places that printed "Conditions change if" from the raw lines read `buildWeekCallChangesIf`
too: the archive summaries' change line (`formatConditionsChangeLine`), the regime-change alert's reversal
line, the answer pages' trigger (still for the score the page is about), and the CLI's expanded view
(`reversalTrigger`, `flipConditionsCompact`). On a held week each named a line beside a hold.

A frozen record names the engine that scored it only when this engine reproduces its scores from the record's
own inputs, the check that already decides whether the inputs are kept; it named `ENGINE_VERSION` on every
record, though the scores can come from an operating snapshot an earlier deploy stored. The report loader and
the operating snapshot choose the comparison reading through one rule (`selectWeekComparison`,
`monthEndComparisonReading`, `lib/report/weekComparison.ts`).


A shared brief's "Full brief" link and its "Permanent record" line cite the newest week frozen at or
before the reading (`selectCitablePermalinkBrief`). They cited the newest frozen week whatever the
reading's date, so a replayed or saved reading pointed at a week frozen after it.

The Monday sends name what the week is compared with. They render the stored operating snapshot, which kept no
earlier reading, so the email and Slack post said "Conditions are tightening" against nothing named; the
snapshot's document now reads the comparison its weekly call was built from (`resolveWeekDynamics`,
`lib/report/weekComparison.ts`), and the email prints the "What changed this week" line every paste opens that
section with (`briefWeekChangeLine`). The Monday Slack post is carried whole across sections split between
lines: it had outgrown Slack's 3,000-character section and was cut mid-word ("Put a payback figure on every
discretionar… (truncated — full brief on the site)").

### 1.1.76 What a market move means at the reader's scale (2026-10-13)

A reader who hears "the Fed cut rates" or "the curve flattened" has nothing on the page to hold the
headline against: the change lines are exact and, to most readers, unreadable sizes. Three sentences
answer the questions that headline raises in the reader's own terms. None adds a vocabulary, a
popover or a forecast.

- **How big the move is** (`lib/report/marketMoveScale.ts`). Each market move in the "In
  interest-rate terms" fold gets a second line: for the short rate, how it compares with a
  quarter-point Fed move ("Less than one quarter-point Fed move."), and for both inputs, how many of
  the month-to-month changes since 2012 moved that far ("The rate moved that far in one month in 18
  of the 176 months on record."). A count, not a median: the bill sat at zero from 2012 to 2015 and
  moves in Fed steps since, so its median month was 0.03 and every distance read as many months.
  The federal funds rate has no month-end series and gets the Fed comparison alone; the curve, which
  the Fed does not set, gets the count alone. Since 2026-11-03 the Fed step leads the line and the
  bill rate follows it, and the count reads as a ratio (§1.1.102).
- **How long these conditions lasted before** (`describeSpellLengths`, `lib/report/lastTimeCallChanged.ts`),
  under "Has this happened before?" on every live week. The earlier spells of this week's conditions
  and their length in month-ends ("The one earlier Freezing spell on record ran 32 month-ends, Sep
  2022 to Apr 2025."), the shortest spell of any conditions, and, with a chosen runway band whose
  top every earlier spell outlasted, that it did. The spell the record ends in is left out while it
  is still running. The record has seven spells, so it counts them and says it is not a forecast.
- **Whether the market can move the payback bar** (`describeWhatMovesPaybackBar`,
  `lib/report/projectPayback.ts`), under the bar's sentence in the runway planner. Under a year of
  runway the bar is cash's, and the sentence says no rate move or headline changes it. Otherwise it is
  the roadmap rule's, and the sentence names the score moves still needed for Sunny in the change
  lines' numbers, with today's scores, and how many of the reader's projects that would stop slowing.
  In Sunny it says what would bring the 12-month bar back and how many projects would then miss it.

`tests/marketMoveScale.test.ts`, `tests/spellLengths.test.ts` and `tests/projectPayback.test.tsx`
hold them.

### 1.1.80 Distances the reader can act on (2026-10-21)

Read against the week of Oct 19 (funding pressure 90, pinned at its ceiling with 110 of pressure;
risk appetite 55), four sentences told a reader something the numbers did not support.

- **A half-met restart line gives both readings.** "Restart when funding pressure falls below 66
  and risk appetite is above 54. Risk appetite is 55 now." quoted the half already met, so the
  resume read as one point away; funding pressure was 24 points from it. An "and" rule now prints
  every reading once any of its lines is met ("Funding pressure is 90 and risk appetite is 55
  now."); an "or" rule still prints only the met ones, since one fires it
  (`withReadingsNow`, `lib/report/boundedDecisionRules.ts`).
- **The margin counts what the ceiling hides.** A pinned score sheds pressure before the
  published number moves, so its gap to the change line is the published gap plus those hidden
  points (`resolveTightnessGap`, `lib/report/confidence.ts`). The margin named funding pressure
  "20 pts from its change line"; the line the week could cross next was risk appetite's, 5 points
  away, and the margin names it now. The brief document carries the pressure, the speed term and
  the curve, so every paste agrees with the page.

  The hidden points are counted along the base rate, the input the ceiling tag is about (§1.1.81):
  the rate component's points past its own 90-point ceiling, plus the points by which the rate
  component, the inversion term (capped at 25), the speed term and the Chicago Fed add-on sum past
  100. The week of Oct 19 has a 4.11% bill on a positive curve, a rate component of 110: 20 hidden
  points, 40 to the line. Until 2026-10-24 the count was `pressure − 100`, which gave that week 10;
  until 2026-11-02 it was `pressure − score`, which gave it the right 20 but was wrong in two other
  ways. Pressure keeps the inversion past its cap, which only a steepening curve sheds, and that is
  risk appetite's line, measured on its own; and pressure leaves out the add-on the published score
  carries. So `pressure − score` counted 15 hidden points where there are none, at a 3.78% bill
  under a 0.8-point inversion (published 75, 5 from the line), and 5 too few on a positive-curve
  week the add-on lifts to 95. On the bundled month-ends the fix moves ten distances, all inverted months from Nov 2022 to
  Aug 2023, already at 100 and far from the line, and four of the margins they print. No month's
  label or percent changes:

  | Month-end | Inversion term | Margin before | Margin after |
  | --- | --- | --- | --- |
  | 2022-11-30 | 35 | funding pressure 128 | funding pressure 118 |
  | 2022-12-30 | 27 | funding pressure 129 | funding pressure 127 |
  | 2023-02-28 | 44 | funding pressure 201 | funding pressure 182 |
  | 2023-04-28 | 30 | funding pressure 113 | funding pressure 108 |

  The other six (Jan, Mar, May to Aug 2023) print risk appetite's margin before and after. One
  case is undercounted, and the code says so: the add-on's points past the 100 clip are on no
  score, so a reading the Chicago Fed index tops up to 100 shows up to 10 fewer hidden points than
  it has. The index's add-on has fired at two month-ends since 2012 (Mar and Apr 2020, at a score of
  2), neither of them one. Counting it needs the add-on's points on the scores, which is a scorer
  change and an `ENGINE_VERSION` bump. `tests/regimeMath.test.ts` steps the bill down one rate
  point at a time through `evaluateRegime` and holds the count to the points the published score
  sheds before it moves.
- **"Watch this week" lists lines still to cross.** It was every rule's restart lines, met or not:
  "Risk appetite > 54" at 55, and on a Sunny week with nothing held, two lines already true and
  none that could hold anything. A held area now lists the restart lines it has not met, an open
  area its pause lines (`linesStillToCross`, `lib/report/homeBrief/builders.ts`).
- **A held week's pause line names the decisions that wait.** "The decision can't be undone while
  the guidance is held." read as a warning that nothing could be reversed. It is "A decision can't
  be undone; reversible ones go ahead while the guidance is held." (`HELD_PAUSE_IF`).

### 1.1.101 One side of each rule per area (2026-11-03)

Each area has a pause line and a restart line, and every row and paste printed both, beside the
score, the earlier reading and a distance to each. Only one can change the area: an area on hold
changes when it restarts, and any other area when it pauses. Rows now print that side alone.

| Surface | Before | After (held area) |
| --- | --- | --- |
| Score lines (`buildScoreReferenceLines`: /share, Slack, ticket, board, frozen-brief pastes, the brief card) | `Funding pressure 90 of 100 (money is hard to raise) · pause line 76 · in effect · was 90 on Sep 30 · restart line 66 (24 pts away)` | `Funding pressure 90 of 100 (money is hard to raise) · was 90 on Sep 30 · restarts below 66 (24 pts away)` |
| Area rows in pastes (`buildAreaRowLines`) | `Pause if: …` and `Restart when: …` | `Restart when: Funding pressure < 66 (24 pts away) and Risk appetite > 54` |
| Area table (`AreaTable`: homepage, answer pages) | Pause if and Restart when columns | one column, headed by the side when every row shares it, "What changes it" with the side in each cell when they differ |
| Portfolio note | `Pause if …; restart when ….` | `Restart when ….` |

An area not on hold prints its pause line the same way (`pauses below 44 (9 pts away)`, `Pause if:
Risk appetite < 44 (9 pts away)`). The restart line beside the guidance in the Slack brief, the
board bullets and the mandate routes (`briefResumeLine`) is the lead area's while that area is on
hold, and absent otherwise; a stage's restart discipline still prints. Frozen briefs judge their
own scores against their own lines, and a record frozen without them keeps both sides. `/operate`
keeps both columns (`AreaTable bothSides`): it is where a reader sets rules of their own.

### 1.1.102 Distances a reader can judge (2026-11-03)

The two scores are 0–100 numbers no reader has a feel for, so a distance in their points said nothing
a reader could act on. Each distance on the brief's first screens now says how often the month-end
record moved that score that far in one month (`describeScoreMoveBand`, `lib/report/marketMoveScale.ts`,
reading the same month-end scores `/history` and `/calibration` read). The bands are the two
cadences an operator plans on: "a common move" at least 1 month in 3, "an unusual move" at least
1 in 12, "a rare move" less often, "a record move" never. On the record to Sep 2026 that is risk
appetite common to 5 points and rare from 14, and funding pressure, which held still in 157 of 176
months, unusual from 1 point and rare from 4. A band counts moves in either direction and is not
the chance of the next month's move. The points stay beside a scale: the picker's ladder and the
area table.

The rate fold leads with the size a reader meets in the news, and the instrument follows. The
record's count reads as a ratio rather than "k of the n months on record". On `/signals`, the
curve legends, captions and the biggest-moves list print names, not desk shorthand: "Recession
warning gauge" for 10Y−2Y, "2-year minus 3-month" for 2Y−3M, and "1-month", "2-year" and
"10-year" for the maturities. The key keeps the units and names the gauge's instrument once.

| Surface | Before | After |
| --- | --- | --- |
| Band above the card (`describeLineStateBand`) | Hiring — 24 pts from restarting. | Hiring — a rare move from restarting. |
| Picker badge (`describeAreaPauseStatus`; also `/resolve`, `/history/compare`) | 8 pts from pausing · At its pause line | An unusual move from pausing · On the edge of pausing |
| Trust strip margin (`formatMarginReading`) | Risk appetite 2 pts from Stormy | A common risk-appetite move from Stormy |
| "In interest-rate terms" (`buildFlipProximity`, `describeMarketMoveScale`) | If the 1-month Treasury bill rate rises 0.22 percentage points, conditions turn Cloudy. / About one quarter-point Fed move. The rate moved that far in one month in 16 of the 176 months on record. | About one quarter-point Fed hike turns conditions Cloudy. / That is the 1-month Treasury bill rate rising 0.22 percentage points. The rate moved that far in about 1 month in 11 since 2012. |
| `/signals` inversion legend | 10Y−2Y 0.41pp · 2Y−3M 0.68pp | Recession warning gauge 0.41pp · 2-year minus 3-month 0.68pp |
| `/signals` biggest moves | Mar 2022 · 2Y +84 bp · 10Y +49 bp | Mar 2022 · 2-year +84 bp · 10-year +49 bp |

The running head keeps its four-word "2 pts from Freezing" (`formatNearestChange`), and the pastes
keep `formatMargin`'s band and points: neither has room for a second clause.

### 1.1.116 A line stands beside the score it waits on (2026-12-22)

The owner asked, overriding maintenance mode, for better cognitive ergonomics. The live pages were
walked as a founder on a phone with one decision to make, and as a reader back on a Monday, noting
each moment that asked for a number to be remembered, a scale converted or a meaning looked up.

- **A line carries today's score.** "Funding pressure < 66 and risk appetite > 54" is now
  "Funding pressure below 66 (now 90) and risk appetite above 54 (now 47)"
  (`describeSideFromNow`), on the brief's rows, the plan table, the answer pages, and the company and
  role pages. The scores sit three screens below the rows on a phone and run in opposite directions,
  so the bare line needed both looked up. Funding pressure comes first everywhere. A paste, an export
  and the API keep the rule's own line, which holds after today's score is gone.
- **One line per area.** Each of those surfaces prints the side that can change the area: the
  restart of one on hold, the pause of any other (`describeRuleChange`). `/operate` printed all ten
  lines in the table and again in the alert chips below it; the chips keep them.
- **An answer page answers first.** The card's largest line is the verdict ("Not this week:
  fundraising is on hold."), then the line it waits on, then the page's rule. It was the week's general
  guidance, with the answer in the paragraph under it. `get_answer` and the page's FAQ markup keep the
  one-sentence lead (`leadAnswer`).
- **The room before a change names the move.** "Cloudy if risk appetite rises 3 pts", in the trust
  strip and the running head (`formatMarginReading`), replaces "A common risk-appetite move from
  Cloudy" and "3 pts from Cloudy", which left out the direction or the score.
- **Things said wrongly or twice.** Counting the startup inputs no longer "would pause" areas already
  on hold, on every page and not only the brief. The returning reader's strip on `/signals` prints both
  scores' numbers and stays away when the reading is the same day's. A company page dates an earnings
  report within three weeks in days. The brief's figures leave the lines to the rows, and its trust
  strip leaves out the caveats "Before you act" has just said.

Not changed: the two scores still run in opposite directions. Reversing one on the page alone would
put a different number on the site from the one in the API, the MCP tools and every published brief.

Guarded by `tests/lineFromToday.test.tsx`.

### 1.1.132 A week that changes says so, with areas still on hold (2026-12-30)

The owner asked for the guidance to be worked out ahead of time for conditions that haven't happened yet. Risk appetite
was 48, two points below the line that turns Freezing into Cloudy.

- **The first Cloudy week after Freezing said nothing had changed.** Funding pressure alone keeps four areas on hold, and
  a move to milder conditions read as holding while any area was. The home page and every answer page would have said "No
  change this week · Was Freezing on Dec 28", and the email "Conditions are steady." over "conditions changed from Freezing
  to Cloudy". A change of conditions now always has its direction ("Easing this week"). The advice stays the holding one
  until the areas restart, so nothing says to restart paused work early. An improving week under the same conditions still
  holds.
- **"Conditions unchanged this week"**, for "No change this week". A Stormy week can put four areas on hold with the
  conditions the same, and the old label sat right above them.
- **Four conditions, built before each release.** `tests/repoRules/fourConditions.test.tsx` makes up ten weeks, a held and
  a changing one for each condition, and reads the pages, the brief, the Monday sends, the alerts and the agent state.
- **Every pair of scores.** `tests/lib/regimeEngineProperties.test.ts` checks all 10,201 whole-number pairs at the default
  lines, beside the random ones.

### 1.1.133 What changes conditions names the score that does it (2026-12-30)

The site said conditions change once a score has been past its line for two readings. The state machine also holds a change
while either score is within six points of its own line, so risk appetite at 51 to 55 could sit there for months and change
nothing. It has: 26 times since 1990 a score stayed past a line for two weeks or more with no change, once for 37 weeks.
The owner kept the rule and asked for the words to be corrected.

- **"Conditions change if"** gives the move to the score that changes them: "Funding pressure falls 26 pts from 90 to 64, or
  risk appetite rises 8 pts from 48 to 56. Either takes two readings in a row." It said "rises 2 pts from 48 to clear 50".
- **Past a line already**, it says what is left ("Risk appetite rises 4 pts from 52 to 56."), where the trust strip said
  "Cloudy after one more reading with risk appetite above 50". Where the other score is too close to its own line, it says so.
- **"Next change"** and the interest-rate terms count to the same score. The move in long rates was sized to reach 50.
- **70 and 50 stay the lines**, now "where conditions can change" in a sentence.
- **For agents**, `whatFlipsNext.thresholds`, `thresholdLines` and `flipConditions` carry 64 or 76 and 44 or 56 for two
  readings, so a caller that watches them no longer sees a change the brief doesn't publish.
- **The whole rule**, with its two exceptions (both scores 13 points clear, or one jump of 25), is on `/signals` alone.

Published briefs keep the sentence they were published with. Scores, lines and guidance are unchanged.

Guarded by `tests/lib/callChangeWording.test.ts`, which checks the sentence against the state machine at every pair of
scores, and by the stuck week in `tests/repoRules/fourConditions.test.tsx`.
