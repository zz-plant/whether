<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: home and the weekly brief

`/`: its sections, order, first visit, returning reader and first screen.

### Current reading and disclosure behavior (2026-09-24)

- The weekly brief reads in the same visual and document order on phones and desktop:
  the call, what changed, what it changes by area, what would change the call, then what to do.
- Planning's rule lists expand in place. `actions=all` preserves the expanded view in shared
  links; toggling retains the other query parameters, and Back/Forward restores the list state.
- The desktop `More` menu closes on an outside click or Escape; Escape returns focus to its trigger.
- Answer pages expose `Copy decision brief` in the header and after the decision content.
  Both copy the same answer, bounded rule, citation, and freshness line.
- Evidence and Trust use the shared `Pause if` and `Restart when` labels.

### 1.1 Weekly briefing (/) 
The home page is the weekly brief. It renders in `Shell` (`app/components/Shell.tsx`), not the
report shell the other reading routes use. Since 2026-10-09 (site review) it prints one order for
every reader, with one `h1` and an `h2` per section after it (`HOME_SECTIONS` in
`lib/report/home/homeSectionModel.ts`; `app/page.tsx`; pinned by
`tests/homeRouteDecisionTransmissionContract.test.tsx`):

0. **The conditions legend** (`home/ConditionsLegend.tsx`), one line above the week, below `md`
   only: Sunny, Cloudy, Stormy and Freezing by funding pressure above or below its change line and
   risk appetite above or below its, linked to the method. From `md` up the card's conditions map is
   the definition (each change line's value at its end, "How they are set" under it), so the legend
   gives way to it (§1.1.63). It replaced the standfirst and the folded "How to read this page".
   Dismissible; the layout hides it for a browser that has rendered the brief before. The week
   picker above the card names the week by its Monday and is a label, not a heading. Since
   2026-10-21 a live week's legend opens with whom the site is for and what it does, at every width
   (`homeOrientationLine` in `lib/seo.ts`: "For startup leaders:" and the category line), because
   the card opens on the week's guidance and never says what Whether is. The conditions map's
   caption says what its two directions mean ("Up is pricey money, right is willing investors"),
   from the same `CONDITION_SIDE_MEANINGS` the legend builds each condition's meaning from.
1. **The verdict** (`#weekly-call`). `DecisionHero` is the card a reader screenshots: the conditions
   stamp with the week's direction and, when conditions changed, what they were; the week's
   headline action as the `h1` (`weeklyHeadline`, §1.1.60); what the conditions mean; one line on
   why (`describeMovementCause`: the lines the scores crossed, "Risk appetite fell through 54."); the
   trust strip ("Data as of", Sources, and Margin, which says after the points whether the call could
   change next week, by `couldCallChangeNextWeek`, §1.1.31a); and from `md` up the conditions map
   with the trail's caption under it. A monthly or quarterly horizon adds `CadenceCallCard` above it
   with the `h1`. Under the card sit
   `SinceLastVisit` (only when the conditions or the call differ from what this browser last saw,
   and not when the difference is the earlier conditions the stamp line names) and `YourRecordNote`
   (live briefs only), then Copy Brief (DD-005's one primary action) and the Plan horizon control.
   `CadenceCallCard` states the horizon's guidance and its Pause if / Restart when pair, and under the
   pair draws one `ThresholdLadder` for funding pressure and one for risk appetite
   (`cadenceCallModel.boundedBands`, built by `buildHorizonSignalBands` in
   `lib/summary/horizonOperatingRules.ts` from the thresholds the pair's sentences use): the score,
   its move since the comparison reading, and how far it sits from the pause line and the resume
   line. When the guidance is held the card prints neither the pair nor the ladders; the weekly card
   below states the hold's lines.
2. **The five areas** (`DecisionPicker`, `#what-it-changes`, "Your decisions this week"): every
   area's rule, grouped by the condition that changes it (`AreaGroups`, from `buildAreaGroups`):
   "On hold: Hiring, Fundraising, Spending and New bets", the restart condition, today's score, the
   size of the move and which way it went, when the hold began and how long the earlier ones at
   those lines took (`describePastHolds`), each area's action, and on a live brief "Email me when
   they restart" (`/operate?watch=…#ops-plan-lines`, those areas ticked). Each area's name opens,
   under its rule, why it matters, the runway test and the share links. A fold
   (`AreaDistancesFold`) holds the distance ladder, the runway notes' heading and the commitment
   test, then the one plan button. No "This week's
   scores" list: the map and the bars in section 5 print the scores at every width.
3. **Stage and runway** (`home/CompanyCalibration.tsx`, `#company-calibration`, live weekly brief
   only): the stage and runway tablists from `sm` up (the header's pills on a phone), each marking
   its default choice, a chosen stage's own action as a stage line, and the runway emphasis once a
   band reshaped a rule. No sentence restates the selection; on a phone the section prints only
   with a stage line or a runway note. It follows the areas because the table above already names
   the company the lines are scaled to; this is where the reader changes that.
4. **Why conditions are {weather}** (`home/WhyConditionsSection.tsx`, `#why-conditions`): the two
   readings with what each means (`signalReadingMeaning`, the brief card's phrase), the change line
   each sits against, and the two qualifications that decide whether the classification survives
   inspection — inputs outside the record (counted, they would move a score across its change line;
   the counted weather word is printed) and a capped score's real distance (90 against a 70 line
   reads as 20 points; the uncapped pressure is 40). Both were methodology notes before (2026-10-22).
5. **What changed since {reading}** (`WhatChangedSection`): one row per signal, opening on what the
   move means in everyday words (`signalMoveMeaning.ts`, size words cut on the brief's existing
   scales, 2026-11-03), then each composite score on its ladder with the comparison dated on its
   hollow dot (§1.1.26) and what moved it (§1.1.27); a market input prints this week's value over
   the earlier one. It opens on the table: the movement sentence (§1.1.28) restated the card, and
   each area's row says which of its lines moved. A read with no comparison says so over it.
6. **What would change our mind** (`WhatWouldChangeSection`): two questions, named apart —
   when conditions change (the change line, in points, with the market move folded under it) and
   when a paused decision may resume (the pause line and the restart line, a chosen stage's else the
   lead area's). A sentence says a change in conditions is not permission to resume. Below `md` the
   conditions map draws here (no distance caption: the trust strip's margin states it).
7. **What your team will ask**: retired. The section became one link beside the plan
   ("Sample conversations about pause rules", `#what-you-may-hear`), which went on 2026-11-11: it
   sent the founder to a page written for employees, beside the page's one primary action.
   `/roles` dropped its own copy of the conversations the same day; the stakeholder guides on
   `/resources` print them.
8. **Has this happened before?** (`RecordSection`): on a week conditions changed, the last time
   they moved the same way and where the scores stood three months on; on every week, how long
   these conditions lasted before (§1.1.76); the last turns as links. On a live week the record is
   drawn above those sentences as `/history`'s month strip (every month-end since 2012 in its
   weather, 2026-10-21). The sampling note under it ("The band is the climate…") went on
   2026-11-11: the record band's caption already names its fields as month-end readings.
9. **Get notified when something changes** (`AlertSection`, `#subscribe`): the one subscribe form,
   starting on alerts only with the Monday email one choice away, and the push toggle.
10. **The closing line**: retired 2026-11-11. "Share or embed this →" repeated the header's and
   the footer's link to `/share`, and "Published brief for the week of …" repeated the card's brief
   number, which links the same page. The action row under the card keeps Copy brief, Copy as an
   image and the Monday email; its standup and three-bullet copies went the same day, because the
   bullets were Copy brief's own lines and formats are the header share panel's job (DD-005).

There is no first-visit fold since 2026-10-09: the order puts the areas, the lines and the alert
before the evidence for every reader, so the fold (§1.1.21, §1.1.42) and its "Show the full brief"
button are gone, and the bootstrap no longer marks a first visit. `StickyCallStrip` carries the
guidance from `md` up once the card has left the screen, with a "By area" link to section 3. An archived month drops the trust strip
for an archive caption and leaves out `SinceLastVisit`, `YourRecordNote`, the stage and runway
section and the runway notes. `/` mounts `ActivationTracker` and `OperatorWorkflowRouteTracker`;
the workflow stream records route transitions (§1.1.30).

The decision contract's labels come from `DECISION_CONTRACT_LABELS` (`lib/report/reportCopy.ts`):
`Do now` / `Action now`, `Pause if`, `Restart when`, and `Conditions change if`. The lines are built in
one weekly-call contract (`WeeklyCallContract`, `lib/report/weeklyCallContract.ts`) rather than
route-local copy assembly, so the card, Copy Brief and the exported briefs agree. Its change side is
`callChangesIf` (where the conditions change) plus, only when a stage is set, `resumeWhen` (the
stage's discipline for lifting its hold); a stage adds the second line and never replaces the first.
A term carries its meaning where it appears (§1.5).

`WeeklyChangeReport` (`app/components/hero/weeklyChangeReport.tsx`), the hero block whose three
bands (*What changed*, *What that changes for you*, *What stays the same*) this order grew from, was
deleted on 2026-09-22 with the hero cards beside it. The tool racks removed from `/` before that
(transition probability, regime history chart, what-if simulators) are recorded in section 8.

Copy strategy for briefing and onboarding surfaces favors concise, action-first language: one headline plus one support sentence before primary actions, with deeper rationale moved into expandable or secondary sections.
Route summaries and hero copy favor user-job phrasing over internal product nouns, especially on Evidence, Planning, Resolve, and Trust.

Weekly Brief URLs now emit week-specific Open Graph and Twitter preview cards. Shared links for the
current brief or a historical Time Machine selection preview the selected week’s posture, immediate
decision, flip condition, and core rate context instead of falling back to a generic site card.

Cold opens into `/` show the shared route loading shell (`app/loading.tsx`, `RouteLoadingShell`)
until the report resolves.

### 1.1.0q Quiet weeks fold, the reader's decision is kept, and settings live in one place (2026-11-03)

- **Quiet weeks fold.** On a live, compared week where no area moved, conditions held, the margin
  is not in its lowest band and the trust strip does not say conditions could change next week,
  the sections that explain the guidance (what changed, why conditions are what they are, what
  would change them, what you may be hearing, how unusual this is) fold under "The full reading"
  (`QuietWeekFold`). Above the fold: "Nothing is close to changing this week. Get an email the day
  an area pauses or restarts, and skip the Mondays when nothing moves." The sections stay
  server-rendered, and a link to any of them opens the fold (`AnchorFeedback`). On the
  2026-10-26 reading, rendered with quiet mode forced, visible words on `/` fell from 1,327 to
  581 and numbers from 191 to 82.
- **The last decision is kept.** Picking an area under "What are you deciding?" writes the
  `whether-home-decision` cookie (the area's slug only; `/privacy` §2.4 lists it), and the next
  visit opens on it. A `?decision=` link still wins.
- **Settings in one fold.** The plan-horizon control left the card's action row and folds with
  stage and runway under the calibration line, which now renders at every horizon on a live
  brief. The line names all three ("Rules for a Series A company with 12–24 months of runway,
  planned weekly · Change"); it named stage and runway alone, so nothing said the horizon was in
  the fold.
- **Area names look like what they do.** Each area's name under "Your decisions this week" is a
  bordered disclosure button with a chevron, the week picker's shape. It was a dotted underline,
  the card's defined-term mark, so the names read as definitions and the runway test and "Set
  your own rules" behind them went unopened.
- **The Monday email is named near the top.** "Email me Mondays →" beside Copy Brief replaces "Get
  the alert →" and lands on the form with Monday delivery chosen (`#email-monday`). A reader who
  scrolls to the form still finds it on alerts only, the default `AlertSection` explains.
- **The stress test and the role formats are named under the areas.** "Test a decision →" sits
  beside the plan link, and an open area offers one graded example with nothing to type (`Test
  "Hire one engineer" →`, through `/operate?plan=`). Fundraising has none, because the test has no
  rules for a raise. "Share as: Investor update, Board slide, Portfolio note" links their places on
  `/share`. All are live weeks only. The "Rules for Series A · 12–24 months" link over the areas came
  out to pay for the words; the calibration line and the card's pill say the same.
- **Your decisions is in the Plan group** as a secondary page: its row, footer column and the
  phone's sheet. It was a footer link beside Privacy. It stays out of the sitemap and `/llms.txt`.
- **The five areas cross the card** (2026-11-05, `AreaStrip`, `buildAreaStrip`), the way a weather
  app's forecast row reads: a name and a state per column, in place of the "On hold: …" sentence.
  Each column goes to that area's rule, and the line under them says what the holds wait on when they
  share one restart line ("No restart until funding pressure falls below 66, a rare move.").
- **The card edited down** (2026-11-05). The line-state band prints a hold that started since the
  earlier reading, dated by it ("Hiring paused since Oct 26."), or a line that is close, not every
  week of a hold, and has no link. "Say it" left the card, since it
  restated the call; `/operate` keeps the phrases. A week nothing moved says so once on the stamp
  line. The months-held count is `/trust`'s, and the card's strip drops it.
- **The sections under the card edited down** (2026-11-05). Area groups head on their state alone
  ("On hold") and name what a hold waits on ("No restart until…"). The area distance ladder is
  gone, since one score holding four areas drew one row four times; the fold under the groups is
  the reader's runway and the test. "What the score means" drops its eras and team prompt on `/`,
  and a raw input that did not move drops out of "What changed". The capped-score note prints once,
  under the funding-pressure ladder. "What would change our mind" keeps one label per answer.
  "What your team will ask" has no lead. The record section drops two lines of method.
- **The weather says what plain words took longer to** (2026-11-05). `REGIME_WEATHER_LINES` closes
  "Why conditions are…": price is what money costs, going out in it is whether investors will. A
  past hold "took 39 months to thaw"; "One warm week isn't spring" says why a restart line sits
  further out than a pause; the record's band is the climate and the guidance the weather; the
  calibration line opens "Same weather, your rules"; the excluded-inputs band heads "Why it feels
  like Freezing" when the card says so; the alert form is "Get an alert the day conditions turn".
  The bar: true of the data, readable with no decoding, and shorter or sharper than the plain line.
  Warning/watch labels and data "stations" did not clear it.
- **The drawings use it too** (2026-11-05). `ScoreLadder` takes `monthRange` from
  `describeScoreMoveRanges`: a common and an unusual month's move around the dot, read like a
  weather app's day range, a count of past months and never a chance. `feelsLike` plots the score
  with the left-out inputs counted, in that condition's glyph, on the ladder and on the conditions
  map. Rings on the map were tried first: funding pressure usually does not move in a month, so
  they flattened to a sliver at that size.
  To pay for them the map's caption shortens, its "How they are set" link goes (the card's trust
  strip links to the method), a group gives the size of the move without restating the score, and a
  ladder drops the hollow dot when the earlier reading is the same.
- **"Feels like" beside the condition** (2026-11-05, `ScoringBasis.countedRegime`): the conditions
  the left-out inputs would give, on a live reading where they differ from the published ones. It
  moves "Counted, conditions would be …" off the trust strip, which still names the inputs.

### 1.1.0s One side of each rule on the brief, the map's readings as a table, a quiet Monday email (2026-11-03)

- "What would change our mind" prints the side of the lead area's rule that can change it:
  "When can paused decisions resume?" with "Restart when" while the lead area is on hold, or
  "What would pause decisions?" with "Pause if" otherwise (`leadHeld`).
- The decision picker's answer and its Slack takeaway print the same one side: an area on hold,
  when it restarts; any other area, when it pauses. "Nothing to resume" is gone from the picker.
- `/brief.md` prints one side per area.
- The conditions map's "Scores on this chart" is a table: each score is named once, in its
  column header, instead of in every month's row.
- The Monday email on a quiet week (`briefIsQuietWeek`: compared, no area moved, conditions
  held, plenty of room, guidance not on hold) leaves out the two readings and their basis; the
  week-change line says they held, and the call keeps every slot the Slack post prints.
- The homepage load budget (`scripts/check-home-load.ts`) falls to the combined measurement:
  1,839 words, 372 before the areas, 332 numbers, 37 "Funding pressure" and 52 "Risk appetite".

### 1.1.0u One decision answered before any is picked (2026-11-03)

- Under "Your decisions this week", before the reader picks an area, one sentence answers the
  decision nearest to changing (`describeFirstAnswer`): the held area nearest its restart ("Hiring
  this month? Wait until funding pressure falls below 66."), or, with nothing on hold, the area
  nearest its pause, in its badge's own words ("Roadmap this month? Go ahead: 9 pts from
  pausing."). It replaces "An area on hold is already covered by this week's guidance", and goes
  once an area is open.
- "4 of 5 areas are on hold." prints on a saved copy only, where it carries the reading's date; on
  a live week the card's "On hold …" line and the badges say it.
- The conditions map's screen-reader description states the two cuts once ("Funding pressure
  below 70 and risk appetite above 50: Sunny. The opposite: Freezing. Both above: Cloudy. Both
  below: Stormy.") instead of both numbers for each of the four.

### 1.1.0t The card for a reader without the macro background (2026-11-03)

- **Two plain facts under the call.** The regime's one-line rationale and the bare scores
  ("Money is available but pricey. Funding pressure 90, risk appetite 55.") became the two facts
  the weather word stands for, each score set against every month-end since 2012
  (`describeConditionFacts`): "Money is pricey: funding pressure 90, higher than in most months
  since 2012. Investors are willing: risk appetite 53, lower than in most months." The sides come
  from the assessed conditions, so the facts cannot disagree with the weather word while a change
  waits on confirmation. The rank is in words ("most months", "almost every month", "about
  typical"), not a second fraction.
- **Since when.** The stamp line opens with "Since Sep 2026" when the latest month-end is in
  this week's conditions (`describeConditionsSince`); a week the conditions changed keeps "Was …".
- **The strip says what a caveat would change.** A strip that links to /trust leaves the routine
  cells (live sources, the record's own inputs) to /trust at every width, and the left-out
  inputs' warning reads as its consequence: "Startup-market inputs left out · Counted, conditions
  would be Freezing." (`ScoringBasis.consequence`). Unlinked strips (/trust itself) keep every
  cell and the full sentence.
- The map on the card no longer repeats both scores in its header; the facts line beside it
  states them.

### 1.1.0v Every area's rule, grouped by what changes it (2026-11-03)

The one idea the forecast concept's critique kept (`/mockups/forecast`, retired with it): a warning
service groups alerts with one cause rather than listing each town.

- "Your decisions this week" leads with `AreaGroups`: the areas that share a state and the
  condition that changes it, as one group. A held group is headed "On hold" with the crossed-line
  glyph in the line ink, never a side stripe or "WARNING"; then the condition ("Restarts when
  funding pressure falls below 66."), today's score and the size of the move from the record ("It
  is 90 today, a rare move away."), and each area's action. A move this week stays with the area it
  moved; the standing state is the group's heading.
- It replaces the folded "Every area's rule" table, which printed the shared restart line in four
  rows, and the one-sentence first answer (`describeFirstAnswer`, §1.1.0u). The rows carry the
  `#area-…` anchors the distance ladder and "What changed" link to.
- `buildDecisionMovement` no longer returns `heldGroups`; the table was its only reader.
- **How long.** A held group says when its hold began and how long the earlier ones at the same
  lines took to lift, from the month-end record with today's lines read back: "It rose above 76 in
  Sep 2026. The last time, in Sep 2022, it took 39 months to fall below 66." Counts below three
  holds, then a range and the middle. A hold already running in the record's first month is left
  out, and a hold that began after the last month-end gets no start date.
- **Which way.** Each condition says whether the score moved toward it since the comparison
  reading: "unchanged since Sep 30", "3 points closer since Sep 30".
- **An email on the condition.** A held group on a live brief links to the plan-lines form with
  only its areas ticked (`buildPlanLinesWatchHref`, `parsePlanLinesWatch`); the form keeps ticking
  every area when the link names none.
- **One list.** The five choices under the groups are gone. Each area's name is the button that
  opens its detail under its own rule (the question, why it matters, the runway test, Slack copy
  and the answer page); the detail no longer restates the rule or its lines. Closing it takes
  `?decision=` out of the URL and forgets the remembered choice.
- **A note that read as a contradiction.** A restart condition gained or lost on an area not on
  hold ("Restart condition no longer holds" under "Not on hold: Roadmap") no longer prints there;
  the trend says how the score moved.
- The homepage load budget falls to 1,668 words, 41 "Risk appetite" and 21 fields. Buttons move
  from 11 to 16 with fields from 26 to 21: the same five controls, radios before and buttons now.

### 1.1.1 Decision Hero operator shortcuts (2026-08-29)
The Decision Hero header embeds two progressive-disclosure operator shortcuts (the separate
Slack copy button and the MCP/API chip were removed on 2026-09-02: `Copy Brief` already produces
the Slack block, and developer access lives under the header's More menu):

- **PresentModeButton** (`app/components/PresentModeButton.tsx`): enters presentation mode for
  leadership syncs and Zoom meetings. Triggered by the `F` keyboard shortcut or command palette.
  `FocusModeController` restyles `[data-home-shell-main]` to a narrower column and renders
  `PresentationFrames` (`app/components/presentationFrames.tsx`) over it: the call, then the
  decisions to revisit, then what would change the call — one frame at a time, at projected type
  size, with `←`/`→` to move, `Esc` to exit, and a copyable Slack summary on the last frame. The
  frames read the published brief island rather than props, because the trigger lives in the global
  header, outside the route holding the brief; the conditions they show come from
  `briefConditionEntries`, the same list the copy formats print, so the slide and the paste cannot
  disagree. Arrow handling is registered in the capture phase — the dialog settles key events on its
  own container, so a bubble-phase listener never saw them.
- **Bounded-condition rails** (`ThresholdLadder`, fed by `buildBoundedConditionRails` in
  `lib/report/operatingCalls.ts`): one rail per composite signal in the Watch-this-week block,
  showing the current reading, the guardrail, the line that clears it, and the span where neither
  fires. Replaced `ThresholdProximityBar` on 2026-09-03, which encoded the same distance as a fill
  against an arbitrary, unstated 30-point reference and restated the counter beside it. Since
  2026-09-08 both lines come from the rule's own clause data (below) rather than being parsed back
  out of the sentences, and a numeric readout under each rail states the guardrail, the clearing
  line and the points to each; the guardrail and clears-when sentences print only when no rail
  could be drawn. The regime-flip line keeps its own row, labelled "Posture flips", because it sits
  at a different number from the rule's guardrail and used to read as a third unexplained pair.

### 1.1.13 The week closes with a record, not a checkmark (2026-09-08)
`RitualCheck` ended the weekly review with "Mark reviewed", four dots and a flame streak.
`docs/adoption-driven-change-plan.md` had already called that weak gamification. It is replaced by
`app/components/weeklyCloseout.tsx`, which asks what the meeting answers — what did you change,
what are you watching — and stores it with the readings at the moment of closing.

The following week it reopens that record and sorts it against the queue: `flaggedAgain` is an area
the operator changed last week that the model has queued again, which is the one thing a weekly
ritual can catch that nothing else does; `settled` is one that held; `drift` says how far the
conditions have moved since. The streak became a coverage line, which still means something after a
missed week. `lib/report/weeklyCloseout.ts` owns the comparison so it is testable without a DOM.

The device-scope line is the other half. Of eleven localStorage-backed surfaces, five said where
the data lived and six did not — including this one, directly below `DecisionStalenessPanel`, which
does. Two adjacent panels, same storage, one disclosure.

### 1.1.15 What the removal audit could not justify keeping (2026-09-14)

A justified-removal pass over the remaining UI. Four removals, two repairs:

- **`WhatCouldChangeCard` is gone from `/`.** Its first two items restated the hero's flip
  conditions and bounded-condition rails — the same two thresholds at lower fidelity — and its
  third item ("further macro deterioration raises financing costs") was evergreen. The band-02
  grid is two cards now (`KeyDriversCard`, `ActionsThisWeekCard`).
- **`ActionsThisWeekCard` stays and its copy list was repaired.** The card is the homepage's only
  per-area action surface and the only place `Do now` rows deep-link into `/operate#lever`, so it
  is not a duplicate of the hero's lane-level ledger. Its clipboard write was hand-rolled with a
  swallowed failure; it now goes through `useClipboardCopy`, shows `Copy failed`, and tells screen
  readers (pinned in `tests/clipboardFailureReporting.test.tsx`).
- **The cadence selector scrolls to the card it controls.** The selector sits below the fold by
  contract (the home render-contract test pins its position), while the monthly/quarterly call it
  renders appears above the fold in `#weekly-call` — a change moved content only where the reader
  could not see it. Selection now scrolls to that section, honoring `prefers-reduced-motion`.
  Whether monthly and quarterly deserve a slot on `/` at all stays the open IA question from
  §1.1.14d; no cadence telemetry exists to settle it, so it is a product decision, not a measurement.
- **The sticky call strip's `Jump` menu is gone.** It listed the same five anchors as
  `BriefSectionNav`, on the same page, at the same widths. The strip keeps the call, the copy
  control, and the image download.
- **`CompareStrip` deleted.** It was exported with no render site anywhere in `app/`; the only
  remaining trace was a render-contract line asserting its old `autoExpand` prop, which went too.
- **`/mockups` index deleted.** One mockup remained, so the index was portal chrome around a single
  destination. `/mockups/operator-brief` stays — the one-screen weekly-brief spec cites it — behind
  the same preview-gated layout, and the UI-capture set no longer photographs the index.

### 1.1.19 The score through its weather (2026-09-17)

A moodboard of the weather apps people keep — Weather Strip, Apple's 10-day bars, Hello Weather,
Mercury, Dark Sky — checked against the brief, and what it changed. The pattern they share is not
a look: each decides what a reader needs first, draws it rather than lists it, and puts nothing in
front of it. Six things followed.

- **The months are behind the score line.** Weather Strip draws the temperature through the sky
  it ran under; the hero's 24-month sparkline now draws the score through each month's regime,
  in the plane's hue (`SparklinePoint.ground`, built in `app/page.tsx` from `REGIME_HEX_COLORS`
  via `regimeDataAttribute`, each band titled with its month and regime). That was the
  `RecentPostureHistoryCard` stripe at the foot of the page — the same 24 months, 3,000px below
  the graphic already drawing them — so the card is gone (§XV, one encoding per concept per
  screen) and its link to the record sits in the figure's caption. The colour contract in
  `tests/regimeColourContract.test.tsx` moved with it.
- **The line states its window and range, and where the week sits in it.** The sparkline was
  autoscaled with no domain shown, which its own doc forbids; the caption carries
  `Sep 2024–Aug 2026 · 31–67`, and above it `describeWindowPosition` (`lib/report/windowPosition.ts`)
  prints the rank — "Bottom quarter since Sep 2024" — which is the answer to "is 33 low?" that a
  first-time reader cannot get from the label. Rank, not a band the product would have to invent.
- **Two points is not a trend.** The change report drew one `Sparkline` per composite signal from
  `[threshold, reading]` — a segment whose slope repeated the delta beside it, wrapping onto its
  own line on phones. `Sparkline` renders nothing below `MIN_SHAPE_POINTS` (3) and the row shares
  the constant; `tests/chartIntegrityContract.test.tsx` pins it.
- **The flip sentence leads with the distance.** "Funding pressure at or below 70 (83 today)" is
  a subtraction handed to the reader; Dark Sky's sentence was "Rain starting in 12 minutes". It
  reads "Funding pressure falls 13 pts to 70 or below (83 today) or risk appetite rises 10 pts to
  clear 50 (40 today)" — the inequality survives on each side (reaching 50 does not clear an
  "above 50" line), the boundary and the live reading stay for the archive and the embed.
  (2026-10-09: the reading moved into the move, "Funding pressure falls 13 pts from 83 to 70 or
  below, or risk appetite rises 10 pts from 40 to clear 50"; see §1.1.1c.)
- **One fewer row above the call on a phone.** The meta row wraps instead of stacking, and the
  week title is `text-lg` below `sm`, so the title and the confidence chip share a line at 430px
  (they ran 4px over at `text-xl`); the guide's disclosure sits closer under the standfirst. The
  first-visit page is 3,683px on a phone, from 3,875.
- **The boldness delta chip reads the tightening / easing tokens** rather than a rose and an
  emerald picked at the call site.

Left as decisions: making the three horizons (weekly, monthly, quarterly) headings rather than a
control, which is Hello Weather's reading order and would change the page outline; and taking
the remaining rows above the call on a first visit, which the standfirst's own comment warns about.

### 1.1.21 A first visit gets one question, not the whole brief (2026-09-23)

A first-time reader met a call about the market and roughly 3,200px of evidence for it, with
nothing connecting either to the decision they arrived with. For a browser that has never
rendered the brief, `/` now folds sections 2 to 5 away and shows `DecisionPicker`
under the call:

- **"What are you deciding?"** Five choices (hire, roadmap, raise, spend, something new),
  each answered with that area's row of the same table the full brief prints (the rule, its pause
  and restart lines, and the distance to each), plus the answer page that leads with that area.
  Since 2026-10-01 the question drops "this week" and says the answer holds until a score crosses
  one of its lines, which most weeks none does; the category line (`canonicalPositioningLine`)
  leads with the lines and the crossing email rather than with Monday, for the same reason.
- **"Test it against your runway"**, under the picked answer: cash in the bank, monthly spend,
  monthly revenue (optional; blank counts as none) and the monthly cost of the decision. The box
  states net burn, how long the cash lasts and the month it runs out (`describeProfileRunway`), then
  the runway after the decision, whether that crosses a band, and the runway note this week's
  guidance already carries for the area at the new figure (`buildCommitmentImpact`). A company
  whose revenue covers its spending is told whether the decision still leaves it covered, and if
  not, how long its cash lasts at the burn it starts. Cash, spend and revenue are the shared
  browser-only operator profile; a runway typed on `/operate` still counts until cash replaces it.
  The decision's cost is not stored. It asked for runway and burn until 2026-10-01, which assumed
  a finance lead to work runway out, and divided by spend as if it were net burn (below).
- **"Tell me when this changes"**, an alerts-only signup (`weekly: false` on the subscriber record)
  beside the condition that would change the call. No Monday email; one note when the guidance
  changes or a score crosses its line. Records written before the flag read as weekly subscribers.
- **The last four turning points**, linked into the time machine, so a sceptical reader can check
  what the site said against what they remember.
- **"Show the full brief"**, which unfolds the page and scrolls to what changed. A link to a folded
  section's anchor unfolds it too.

First visit is decided before paint by the layout bootstrap from `whether.activation.lastWeek`,
which `ActivationTracker` writes on every visit, and the fold is a stylesheet rule keyed on the
attribute it sets. With no attribute (crawlers, no scripts, a failed bootstrap) the page is the full
brief and the picker is hidden, so indexing and returning readers are unchanged. It applies to the
live weekly view only; an archived month or a monthly horizon is reached by choosing it. Picking a
decision records the `oriented` activation step, and the `visited` step now carries a coarse arrival
bucket (direct, search, social, chat, shared-link, internal, other; never the URL) and a first-visit
flag. `/privacy` 2.5 had promised that bucket with no code behind it. The activation intake now
refuses any field a step does not carry, which `/privacy` also promised and the validator did not
enforce. Conversion cannot be attributed to a source, by design: no event carries an identity to
join on. Pinned by `tests/firstVisitFrontDoor.test.tsx` and `tests/subscriberWeeklyFlag.test.ts`.

### 1.1.30 A visit that touched nothing can be counted, and a first visit sees its question (2026-09-30)

Thirty days of the `activation` stream read 603 visits to `/`, 3 `oriented`, 0 `committed` and 8
`returned`. Of the 85 visits that carried an arrival bucket, 81 were returning browsers arriving
direct, and 89 of the 147 web-vitals rows for `/` were reloads. Most of what looked like readers
leaving was the measurement and the owner's own checks:

- **`oriented` is the first deliberate act of a visit**, recorded once per `visited` by
  `ActivationTracker`: any control pressed, section opened or link followed, on any visit. It came
  only from the first-visit picker and the explainer's Dismiss, both hidden from a returning browser,
  so a returning reader could only ever count as leaving. `visited` minus `oriented` is the visits
  that touched nothing. The picker and the explainer no longer send it themselves. Since 2026-11-04
  it carries the page section of that first act, read by `bun run telemetry:first-acts`.
- **`/` mounts `OperatorWorkflowRouteTracker`.** `/` was always an accepted route and the tracker was
  never on it, so a move from the brief to `/signals`, `/operate` or `/resolve` went unrecorded.
- **A browser can turn measurement off** from `/privacy` section 5. Every browser emitter goes through
  `lib/telemetry/sendTelemetry.ts`, which sends nothing while `whether.measurement.off` holds "1";
  `tests/sendTelemetry.test.ts` fails if anything in `app/` or `lib/` queues a beacon around it.
  `/privacy` 2.5 now also lists what a visit to the brief reports about itself.
- **The first-visit fold takes two more rows off a phone.** The horizon switcher and the confidence
  chip fold with the brief (the call card's trust line already carries confidence), and the phone
  header's stage and runway pills hide on a first visit to a page that offers the fold
  (`html[data-home-first-visit="true"]:has([data-first-visit-only="true"])`). At 375×812 the
  question's heading moved from y=744 to y=617 and its first row of answers (681–725) now clears the
  tab bar at 759. Above `sm` the same stage and runway choices sat in a folded section already, so the
  two widths now agree; "Show the full brief" brings everything back.
- **The first-visit question says what its numbers mean.** Under the choices, both scores print through
  `SignalReading` ("Funding pressure 90/100: money is hard to raise"), above every line that quotes a
  score: the answer's pause and restart lines and the alert box's "(90 today)". What 100 meant was
  printed only in the folded *What changed* table.
- **"Has this happened before" is answered on the page.** On a week the guidance changed, one sentence
  from `summarizeLastTimeCallChanged` sits above the turning-point links: the month it last moved this
  way, where both scores started and stood three months on, and the card's "One earlier outcome, not a
  forecast" on the same condition. Other weeks print nothing, as the card does, rather than reach for the
  nearest analogue.

### 1.1.32a Visual relationship and causal navigation across weekly brief sections (2026-10-02)

Visual navigation upgrades across the five homepage sections to sharpen decision transmission without adding framework bloat or novel taxonomies:
1. **2D Regime Climate Radar (`RegimeRadar.tsx`) in Section 4 (`WhatWouldChangeSection.tsx`):** A lightweight, pure-SVG 2D coordinate plane mapping the macro environment across the 4 weather quadrants (Freezing, Cloudy, Stormy, Sunny) defined by Funding pressure and Risk appetite relative to the call-change boundary lines supplied by the active thresholds. Lights the week's quadrant and dims the other three (2026-10-21). Renders the current reading $(R, T)$, previous reading with trailing vector, and a dashed projection guide to the nearest boundary. The caption measures the score distance to that plotted call-change line; company-specific pause-line distances stay in the section heading and ladders. Radar labels use theme-aware semantic ink.
2. **Visual Bounded Rails & Proximity Highlights in Section 3 (`WhatItChangesSection.tsx`):** Integrated `BoundedCorridorRails.tsx` directly above the operating rules table, rendering visual stop/caution/resume rails (removed from the homepage on 2026-10-05, §1.1.33, and from `/operate` on 2026-10-06, §1.1.36). Upgraded `AreaTable.tsx` with distance-aware visual cues: crossed lines display in rose (`text-rose-300 font-medium`), near-threshold lines (≤5 pts) display in amber (`text-amber-300 font-medium`), and clear distances display in muted slate.
3. **High-Contrast Monday Delta & Decision Staleness Badges:** Upgraded `SinceLastVisit.tsx` to surface `linesCrossedLead` (`movementSentence`) for returning operators. Upgraded `YourRecordNote.tsx` with high-visibility badges (`Reconsider` in rose, `Watch` in amber) when an operator's active assumptions in `/decisions` have had their macro conditions breached.
4. **Interlinked Causal Navigation & Target Highlighting:** Added anchor targets (`#signal-funding-pressure`, `#signal-risk-appetite`) and direct links from each signal to the operating areas it governs in Section 2 (`WhatChangedSection.tsx`). Added row IDs (`id="area-${row.area}"`) and reverse citation anchor links in `AreaTable.tsx`. Added CSS `:target` styling (`tr:target`) to illuminate rows when jumped to via anchor links.

### 1.1.33 One drawing of the score ladders on the homepage (2026-10-05)

The first capture of the returning reader's homepage (`ui:iterate --visitor returning`) showed the two
score ladders drawn three times in three sections: per row in *What changed* (all three lines and the
earlier reading's dot), as the pause/resume rails above the rules table in *What that changes*, and as
a pair again beside the radar in *What would change our mind* (DD-039).

- *What changed* keeps them. Each row carries where the score is, where it was, and where its lines
  are (`tests/whatChangedSignalRows.test.tsx`).
- *What that changes* drops the rails. Each area row prints its pause and restart lines and the distance
  to each, which refers up to the ladders. `/operate` keeps the rails over its own rules table, where no
  ladder sits above it.
- *What would change our mind* keeps the radar (the second dimension) and lists the market move
  that would cross each call line under the score it moves, without redrawing either ladder.
- The recession gauge's relationship line now says what the engine does: it sets risk appetite and
  adds to funding pressure only once inverted (`computeRiskAppetiteScore`, the inversion points in
  `regimeEngineCore.ts`). The homepage said risk appetite alone, `/signals` funding pressure alone.

Still open under DD-039: the *Changed* column repeats one sentence ("Pause now applies: funding
pressure rose through 76.") in each area whose pause line is the same score's.

### 1.1.42 The homepage, after a product-design critique (2026-10-06)

- **Card:** the headline is the action ("Freeze new commitments and protect runway."); the week's direction rides on the stamp line ("· Tightening this week", `splitWeeklyCall` in `lib/report/reportEvidence.ts`). Pastes and the sticky strip keep the composed call.
- **One structure:** "What are you deciding?" (`home/DecisionPicker.tsx`) shows for every reader; only the alert form, the record line and "Show the full brief" are first-visit only. It says whose lines the answers use ("Lines set for Series A with 12–24 months of runway") and links to `#company-calibration`.
- **One subscribe form:** `SubscribeForm` offers "Only when it changes" or "Every Monday too"; the first visit starts on alerts. `FlipAlertForm` is gone.
- **Lines stated once in points:** "What would change" drops the red "0 points — … crossed" counter and the boxed rules panel; the call-change line sits beside the quadrant, with the market move folded under "In interest-rate terms". `thresholdBusinessConsequence` had no other reader and is removed.
- **Colour:** the ladders' change line is neutral, not the regime accent; a crossed pause line is caution amber, not red.
- **Dates:** when the frozen record is not today's reading, the footer says so ("The reading above is from Oct 2. The last frozen record is dated Sep 29.") instead of "Citable permalink".
- **Controls row:** the duplicate confidence chip (`CompactTrustPopover`) is gone; the cadence control is labelled "Plan horizon"; the trust strip's "Could change next week" gives its reason on every route.
- **What changed:** each signal shows its name, what it governs and what moved it; the scale and meaning fold under "What the score means".
- **Do and share:** the plan is the one primary button; the four arrow links are in the footer and header.
- **Copy:** the movement lead is short sentences, one cause each; "the last time conditions moved this way" now says "tightened"/"eased" and names both moves when they differ.

### 1.1.44 The homepage's first screen carries the news (2026-10-06)

A screenshot review of `/` found it accurate and dull: the week's change ("this week they went
from Sunny to Freezing") sat in a paragraph below the fold, the one line with suspense ("Could
change next week: Yes, risk appetite is 2 pts from its line"; since 2026-10-08 the value is the reason
alone, "Risk appetite is 2 pts from its line") was styled as metadata, the only
picture (the conditions quadrant) was about 200px wide two-thirds of the way down, the decision
picker asked before it answered, and a first visit opened on the category tagline. Every change
below moves data the page already computed to where the eye lands first; nothing new is derived.

- **What conditions were.** On a reading whose conditions differ from the earlier one, the card's
  stamp line ends "Was Sunny on Aug 31" in the regime ink (`describeEarlierConditions`,
  `lib/report/home/homeSectionModel.ts`). It is dated by the comparison's own basis, because the
  earlier reading is a month-end snapshot and "this week" would claim a change the reading cannot
  date. Archived weeks carry none.
- **The map in the card, from `md` up.** `DecisionHero` takes an `aside`, drawn in a right-hand
  column from `md` and hidden below it, where the card must leave the picker on the first phone
  screen. On `/` it is `RegimeRadar` with a **path**: the last six month-ends before the
  reading's month (the month in progress is left out, because the cron writes it from the same
  week the current point draws), joined to the current point, older dots fainter. The path's
  domain ("Trail: month-ends Mar–Aug 2026, then this week.", `describeConditionsTrail`) and, when the
  earlier scores were built from fewer inputs, the like-for-like note (`describeScoreMovementCaveat`)
  sit under the trust row as `asideNote`, so the map stays compact; its distance caption is off
  there because the trust row already says it. The left column stretches to the map's height and
  the trust row sits at its foot. "What would change our mind" stops drawing the quadrant from
  `md` up (one picture of where the reading sits per screen) and keeps it, with the same path,
  below `md`.
- **The answers before the click.** Each "What are you deciding?" choice carries a second line:
  "Pause line crossed" in the caution ink, or "4 pts from its pause line"
  (`describeAreaPauseStatus`), from the same row the answer and the area table print, now carrying
  `points` and `met` beside its words. Over the choices, the count: "Pause lines crossed in 4 of 5
  areas this week." (`describePauseLineCount`). `SegmentedControl`'s "choices" layout prints a
  sublabel as the option's second line at every width.
- **First visit.** The standfirst is `canonicalPositioningLine` (the stakes: the lines that pause or
  resume hiring, spend and raise) instead of `websiteName` (the category). "Has this happened
  before?" opens on `LastTimeCallChangedCard` — the two earlier scores as tiles and the comparison
  with this week — rather than a one-sentence summary; `summarizeLastTimeCallChanged` went with it.
- Not done, deliberately: no animation, illustration or new section, and no second encoding of the
  score lines on the fold (the rails stay in "What changed").
- Tests: `tests/homeFoldNews.test.tsx`, `tests/regimeRadar.test.tsx` (path),
  `tests/homeDecisionPicker.test.tsx` (choices and count), `tests/firstRunOrientationGuide.test.tsx`
  (standfirst).

### 1.1.56 The newcomer's guide uses the page's words; each tab says what it is for (2026-10-08)

A first visit met "Freezing", a four-corner chart, "2 pts from its line", "Pause line crossed" and "Change
line 70" within one screen, and nothing on `/` said what the other three weather words meant or that the
change line and an area's pause and restart lines are different lines. The one element addressed to a
newcomer, "How to read this page" in `FirstVisitExplainer`, did not help: its steps were named "Summary",
"Proof" and "Actions", which no section is called; it sent the reader to "the score details" and "the
planning page"; it linked "Past snapshots" for the tab called History; and it said a stage and runway
changed "the notes under the guidance and nothing else" above a picker that says they set the lines.

- **The guide** (`FIRST_TIME_GUIDE_STEPS`, `FIRST_TIME_GUIDE_LINES` in `lib/report/reportCopy.ts`) now
  names the scores by their labels, gives three steps named for what they point at ("Read the guidance",
  "Pick what you're deciding", "Act on it"), lists the four conditions with their meanings
  (`getOrderedRegimeLegend`, laid out in the chart's corners and marking this week's on a live reading),
  tells the change line (with `CALL_CHANGE_RULE`, which `/` did not otherwise print) from each area's pause
  and restart lines, and ends on Plan, Evidence and History with the IA's own names and descriptions.
  `FIRST_TIME_GUIDE_HIGHLIGHTS` and `FIRST_TIME_GUIDE_NEXT_LINKS` are deleted; the second was a third copy
  of the IA. It stays folded, and hidden for a returning browser.
- **A held area names its side of the lines.** "No line crossed since Sep 30." printed alone beside "Pause
  if Funding pressure > 76 · crossed" read as the row contradicting itself. An area held past its pause
  line now reads "Pause still applies: no line crossed since Sep 30.", one held past its restart line
  "Restart line still met: …", and one between its lines keeps the plain sentence (`describeHeld`,
  `lib/report/decisionMovement.ts`). This prints in the picker's note and the by-area **Changed** column.
- **Tabs say what they are for.** The desktop tabs' hover title is the IA description (with the one-key
  jump after it), where it was the tab's own name. The phone's More sheet lists every page under "Pages"
  with the same line, where it listed bare names under "Operator loop" with keycaps a phone cannot press;
  the utility links carry their descriptions there too, as they already did on desktop. Evidence's
  description says "lines", not "thresholds".

`tests/firstRunOrientationGuide.test.tsx` rendered the guide and failed on any of its retired nouns; the
guide gave way to the conditions legend on 2026-10-09, held by `tests/conditionsLegend.test.tsx` (§1.1.60).

### 1.1.58 The homepage facelift: a quiet ground and a louder call (2026-10-08)

A visual pass on `/`, from a mockup reviewed before it was built. Nothing new is derived and no
reader-facing sentence changed; every change is where a value sits or how it is drawn.

- **The ground.** `--atmosphere-*` is about a third of its old strength (dark 0.28–0.34 → 0.10–0.12,
  light 0.09–0.10 → 0.045–0.05), still painted by `.weather-regime-ground` on both shells (§XVI). A
  Freezing week no longer dyes the first screen maroon, so the card's own rose reads as the signal.
- **The card** (`.weather-hero-card`, `DecisionHero`). The regime is a solid 3px rule across the top
  edge; the fill and border keep a trace of the hue (5% and 12%). The stamp line is the stamp and
  what the week did ("Tightening this week · Was Cloudy on Sep 30"); the weather word's meaning
  ("Money is expensive and hard to raise.") is the line under the call, so the eye goes stamp →
  call → why. `--text-display` tops out at 3.25rem instead of 2.5rem (floor 1.75rem); the call still
  holds two lines in the 42rem measure. The trust strip sits over a hairline, and a cell in a caution
  or easing state carries a dot (a pseudo-element, so the cell's text is only its value). The map's
  plot is capped at 256px instead of 200px, in an 18rem column.
- **Sections.** `HomeSection` and the picker set their headings at `text-fluid-xl` (20–26px) instead
  of 16–18px, leads at `text-fluid-sm`, with `--layout-section-gap` above each hairline from `md`.
- **The picker's answer** is a card instead of a sky rule down its left edge, the rule at
  `text-fluid-lg`, and each line's distance a stamp: caution when a pause line is in force, easing
  when a restart line is met, neutral otherwise.
- **The area table.** The row whose lines the week crossed (`changedKind` other than `held`) takes a
  caution tint and its "Changed" cell the caution ink (`AreaRowData.moved`). A line in force is drawn
  as a stamp; a distance still to go stays text.
- **Every `ScoreLadder`** shades the range each line guards — amber beyond the pause line, green
  beyond the restart line, each on the side it faces, judged from the other lines on the track, and
  none where there is nothing to judge by — and draws the move between the earlier dot and this
  week's. This reaches `/signals`, `/trust`, the answer pages and `/history/compare` too.

Considered and not built, because they break a rule here: a distance meter on each picker choice (a
third drawing of the distance the ladders and the second line already state, §XV), "+2 pts → Cloudy"
cards in "What would change" (a second derivation of the "Conditions change if" sentence, §XV), and
boxed share cards (a frame inside the section's hairline, §XIII).

`tests/visualPrimitives.test.tsx` (zones, the move, the moved row, the in-force stamp) and
`tests/homePageHeading.test.tsx` (the meaning under the call) hold them.

### 1.1.59 The brief remembers the decision, and the facelift's loose ends (2026-10-08)

- **A link carries the decision.** Picking a choice under "What are you deciding?" writes
  `?decision=<area>` into the URL (`HOME_DECISION_PARAM`, `lib/report/home/homeSectionModel.ts`)
  with `history.replaceState`, so a link copied after picking opens on that answer, and Back does
  not retrace each pick. The page reads the parameter on the server (`parseHomeDecision`, areas
  only), so the answer is in the first paint. The canonical stays `/`.
- **The map names its dots.** Each month-end on the card's conditions path carries a hover title
  ("Aug 31, 2026: Funding pressure 63, Risk appetite 56"), in the words the current marker already
  used, with a 7-unit transparent target around the 2.4-unit dot.
- **One intro across the routes.** `.weather-page-intro` (`/signals`, `/operate`, `/trust`) takes
  the hero's treatment from §1.1.58: the regime as a 3px top rule, a trace of it in the fill and
  border. It had kept the tinted slab the hero dropped.
- **One type size for a row of controls.** `ActionLink` and the subscribe button are set at
  `text-fluid-xs`, the size of the clipboard buttons beside them. "Build this week's plan" printed
  2px smaller than the two copy buttons it leads.
- **A class glued to an interpolation is never generated.** §1.1.58 wrote
  `max-md:py-3${row.moved ? …}`; Tailwind scans that as one token it cannot parse, so the area
  table's phone rows lost their padding and ran into each other. Four more sites had the same shape
  and were saved only by the class appearing elsewhere. All five have a space before `${` now, and
  `tests/tailwindClassBoundaries.test.ts` fails on the shape anywhere under `app/`. On a phone the
  moved row's tint is inset from its text, and the other rows' "Changed" cells sit in the muted ink.

`tests/homeDecisionPicker.test.tsx` holds the parameter, its parse and the replace.

### 1.1.79 Ease-of-use pass: one answer per week, units that match, settings folded (2026-10-14)

- **A week with two answers says so on the card.** Where this week's published brief read other
  conditions, the basis note (`describeCitableBriefBasis`) is a caveat under the call with a link
  to the brief, and the trust strip stops repeating it. An archived month whose published briefs
  read other conditions says so in its banner.
- **The archive's unit is named.** The stepper's ends are "Previous month-end" and "Next month-end"
  (or "This week"), and an archived view is "Month-end Sep 30, 2026", not "Week of Sep 28".
- **Line positions are states.** "Pause line crossed" read as this week's event under "No line
  was crossed since …". It is "Past its pause line"; the count is "4 of 5 areas
  are past their pause line"; table cells say "past the line". Pastes state a pause-line distance as
  "past the line" or "N pts away", where "14 pts above" meant opposite things for the two scores.
- **The three lines are defined once**, at the head of "What would change our mind".
- **Settings fold.** On desktop, stage and runway are one line ("Rules for a Series A company with
  12–24 months of runway · Change"). On a live week the phone legend defines this week's condition
  only, with a link to all four.
- **Smaller fixes.** `/decide`, `/record` and `/plan` redirect to the pages the header names;
  `/operate` is titled "Decide"; the board slide files follow the brief's stage; the signals
  table's "Feeds into" links carry the shared tap area.

### 1.1.98 The weekly call leads at every horizon (2026-10-29)

The IA question left open twice — §1.1.14d ("whether monthly and quarterly deserve top-level
persistence, not a styling one") and §1.1.15 ("whether monthly and quarterly deserve a slot on /
at all") — resolves to no. `/` is the weekly brief; a longer horizon is a consultable addition,
not a competing lead, and no view state persists beyond the URL the reader shares.

- **The selected horizon's card renders below the call.** `CadenceCallCard` moved out of the top
  of the `#weekly-call` region to the band between the call's action row and the five areas. The
  hero keeps its `h1` on every view; the card's headline takes the `h2` and the page-title
  register (`text-fluid-2xl`, was the hero's `text-display`), and its bridge line points up at
  the weekly read behind the guidance. The week stepper names the week again under a horizon
  (`currentDateLabel={periodLabel}`); the card's own eyebrow names the horizon's period.
- **The control keeps its place.** Weekly / Monthly / Quarterly stays beside Copy Brief where
  §1.1.14d put it, `?cadence=` deep links still open the horizon card, and the choice still
  shows at once while the address catches up (§1.1.92). Nothing sticky was added; nothing was.
- **The heading-level props are gone.** `DecisionHero.titleLevel` and `CadenceCallCard.titleLevel`
  had the one homepage caller that picked a level between them; with the order fixed, both
  components hardcode their tag. `tests/homePageHeading.test.tsx` pins the h1, the h2 and the
  card's position from source; `tests/homeRouteDecisionTransmissionContract.test.tsx` still pins
  the selector beside the call.

### 1.1.114 Act on it and check it from the first screen (2026-12-22)

The owner asked, overriding maintenance mode, for the brief to meet two objectives better: easy to
act on, and checkable. Walked cold with a hire to approve, a press on Hiring jumped two screens to a
fold about how long past holds lasted, without the lines it promised; walked as a skeptic, the 90 on
the card was about five steps from its source, and one source link opened the wrong series.

- **A brief row opens where it is.** `AreaStrip` opens one area at a time in place
  (`AreaDecisionPanel`, built by `buildAreaDecision`): what not to say yes to, each line against this
  week's score, the market rate that line stands for, and one note to copy for a meeting. The row is
  a link to `/?decision=<area>#area-<area>`, so it works without script and in a new tab. The section
  below no longer opens areas on a live week: it keeps how close each group is and how long past
  holds lasted. A saved copy or an archived month has no rows and keeps its switches.
- **Each score is a sum a reader can redo.** `buildScoreCheck` gives the rate, its date, the
  arithmetic and the public series, under both figures on `/` and on every `/brief/<week>` that
  stored its rates. It is worked out at render; no published record is edited. Where the live score
  and the week's record differ for one day, the card says why.
- **A line in market terms.** `describeRateForLine` names the rate at which the engine's own score
  crosses a line, only while nothing but that rate is in the score. Funding pressure sits at its
  ceiling above about a 4% short rate, so its distance in points does not move while the rate does.
- **A plan is checked against its own area's lines.** The plan check said a hire should wait for 70
  and 50, for 30 days, under a table that said 66 and 54. It now prints the area's published lines
  (`DECISION_ACTION_AREA`), says "Hold this week" where it said "Dangerous", and labels the guardrail
  "If you go ahead", which it is, not "Pause if". The verdict codes in the API and CLI are unchanged.
- **Smaller corrections.** "Tightening this week" names the date it is measured from when that is
  not last week's (`dateDirectionLabel`); the alert-line chips on the plan page print every line;
  each part of a score on `/trust` links its own series; `/trust/inputs` states the same source
  status as `/trust`.

Guarded by `tests/scoreCheck.test.tsx`, which redoes every stored week's sum from its printed text.

### 1.5 Home, and why there is no glossary (`/`)
The homepage is the only canonical first-time and returning weekly workspace. There is no
glossary route (retired 2026-09-22; `/glossary` redirects to `/trust#formula-reference`). A
term carries its meaning where it appears instead: a 0–100 score prints with its scale
(`formatSignalReading`), the three lines have names that say what happens, weather names carry
their one-line meaning, and the instrument names only a formula needs are defined on the
formula cards. `tests/readerVocabulary.test.tsx` bans the retired names and the pointers to the
old page. `llms-full.txt` keeps a Terms block (`TERM_DEFINITIONS`) for machine readers.
See `docs/glossary-retirement-plan.md`.

### 1.1.122 Each area and each score once on `/` (2026-12-23)

The owner asked what could be less unwieldy and picked this, overriding maintenance mode. The home page ran about seven
phone screens. It said where each area stands four times (the brief's rows, the map's list, "What's on hold?" and its
groups) and printed both scores three times (the sky, the margin's ladders, the map's sliders).

- **The scores** are on the sky. Their ladders and sums open "Why Freezing?" (`ScoreFigures`). A press on a score still
  shows its sum on the sky, and now ends on the public series to check it against.
- **The areas** are the brief's rows. `#what-it-changes` lands on them.
- **The map** draws and answers. At rest it prints no score, no condition and no list. A moved slider prints its number
  beside the published one, and the condition and what would pause or restart follow. Whose lines it draws is five icon
  links in its key. The count of months this close to a line is folded.
- **"What's on hold?" is gone.** How far each area is from changing, and how long past holds lasted, is in "Why
  Freezing?" as "How close each area is to changing" (`AreaDistances`, `#how-close`).
- **One email ask.** "Can I get an email when conditions turn?" (`AlertSection`) is gone, and the form under the brief says
  that it covers a pause or a restart.

What it costs: the ladders and the distances are one press further away, the map no longer shows five standings side by
side, and the page's markup asks two questions fewer.

Guarded by `tests/onePlacePerFact.test.tsx`, `tests/ruleRegionsRendering.test.tsx` and the home load budget.
