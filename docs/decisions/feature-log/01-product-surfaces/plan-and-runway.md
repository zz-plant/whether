<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: plan, runway and company settings

`/operate` and its runway planner and scenario studio, and the stage and runway settings the rules read.

### 1.1.2 Bounded decisions moved to Plan (2026-09-01)
The per-lever bounded-decision ledger no longer renders on `/`. §VIII assigns operating
guardrails to Plan, and it now ships as "Rules by area" in `app/components/appendix/playbookPanel.tsx`,
open on arrival at `/operate`. The brief keeps the call-level guardrail and reversal in the hero.

The role lens filter pills that shipped with the old homepage ledger (`All Levers | Engineering |
Hiring | Runway & Burn`) were **not** carried over and no longer exist — `/operate` lists every
area unfiltered. `ThreeWhethersCard` / `ThreeWhethersCardClient` sat unrendered from that move
until they were deleted.

### 1.1.7 One stage, one profile, honest empty states (2026-09-06)
An audit of every place the product asks the operator to type or choose something found the
assumptions optimistic in three ways, and this pass fixed each:

- **Stage was five vocabularies that never read each other.** The settings cookie (pre-seed …
  public), a `/api/config` route writing the same cookie from a different list, the hero's
  `?stage=`, the runway planner's own select, and the stress test's lifecycle dropdown. Now
  `lib/report/operatorStage.ts` is the one answer set (Seed / Series A / Series B+ /
  Bootstrapped, the hero's four) and the one cookie. The settings panel, the hero selector, the
  runway planner, and the Decision Shield on `/operate` all read and write it; the assembler
  uses the cookie as the brief's stage when the URL names none (`tests/homePageAssembler.test.ts`);
  the plan stress test on `/` takes the hero's stage as a prop and no longer has a select of its
  own. Legacy cookie values read as unset rather than as a guess. `/api/config` is deleted.
  It also wrote `whether-ticker`, which `lib/report/operatorContext.ts` kept reading on every
  request to `/` with nothing writing it and nothing reading the result, until 2026-10-27. A
  ticker comes from `?ticker=` on `/api/image/brief` and `/api/embed` only.
- **Rate sensitivity was stored and applied nowhere.** The settings panel promised it "adjusts
  operating knobs"; the two functions that would have applied it had no callers. The setting,
  the cookie field, and the functions are removed rather than given a consumer the product has
  not asked for (see AGENTS.md on speculative personalization).
- **A plan the stress test has no rules for gets no verdict (2026-11-03).** Unmatched text classified
  as a hire, so a price rise, an angel check or an ad test came back "Hire is considered…", the check
  with its $50k read as a cost; a `detectionConfidence` flag said so and no surface read it. The result
  is now `verdict: null` with a next step, the page and the plan tools say "Not graded", the record
  button stays away, and a comparison with such a plan prefers neither.
- **Numbers were typed in for the reader.** The runway planner and the `/operate` stress test
  opened on fictional companies (including a 75% gross margin no control exposed, which could
  turn RISKY into SAFE). Both now start empty and say what to enter; runway, burn, revenue, and
  growth live in one browser-held profile (`lib/operatorProfile.ts`, `whether.operatorProfile`)
  that the planner and both stress tests share through `OperatorProfileNumberField`, which
  validates on blur, commits on parse, and treats blank as "not given". Gross margin came back on
  2026-09-26 as a figure the operator enters, not a default: `grossMarginPct` (0–100) is on the same
  profile, asked for only when the Decision Shield's Model is Bootstrapped, and able to turn RISKY
  into SAFE from there (§5.7).
- **Dead capture paths removed.** `useCrossDeviceSync` (no call sites), `useDecisionHistory` +
  the history page's "Decision archive" (nothing ever wrote the key it read),
  `lib/report/companyMetrics.ts` and `lib/sensitivityCoefficient.ts` (no product callers), and the
  unused entries in `lib/storage/keys.ts`.
- **`/api/sync` went too (2026-09-17).** It was kept at the time — "stays, tested, with no client" —
  and a tested endpoint with no client is not a dormant feature, it is a live one nobody reads. It
  accepted an unauthenticated POST, scoped by a caller-chosen id and a caller-chosen secret, and
  wrote 24KB of reader state into KV with no rate limit and no TTL. Its two permitted keys
  (`whether-company-metrics`, `whether-decision-log`) named the module deleted in the line above and
  a key nothing has ever written. `/privacy` 2.3 says everything other than recorded decisions
  "stays in your browser and is never sent", which was true only because nothing called it.
- **Subscribe no longer succeeds without mail.** Without an EMAIL binding the adapter stubbed
  `ok: true`, so production told subscribers to check their inbox for mail that never left. In
  production a missing binding is now a failed send with a named reason
  (`tests/emailDeliveryStub.test.ts`).

### 1.1.16 Decision latency and runway-conditioned notes (2026-09-14)

Two additions that answer questions the bounded rules themselves do not: *when does acting this
week actually bite*, and *what does my own cash position change about the call*.

**Decision latency** (`lib/report/decisionLatency.ts`). Every canonical bounded rule now carries a
`latency` (`effectLandsLabel`, `reversalLabel`) — when the action is felt and what unwinding costs,
as properties of the lever rather than the regime. A hire lands in 4–6 weeks whether funding
pressure reads 40 or 80; the regime sets the call, latency states what acting on it commits you to.
`buildActionStripItems` surfaces it as `latencyLine`, and the rules-by-area table (Planning, and the
home appendix context) prints it as a sub-line under the area label. The field is optional on the
type because hand-built rules in tests and fixtures legitimately omit it; the canonical builder
always sets it.

**Runway-conditioned notes** (`lib/report/runwayConditionedNotes.ts`, `app/components/RunwayConditionedNotes.tsx`).
The weekly call on `/` was company-agnostic: the operator profile (runway, burn — browser-held,
shared with the runway planner and both stress tests) never reached the canonical surface; the
`?view=company` interpretation layer was band-based and illustrative (removed 2026-10-27). These notes close
that gap under the same translation-only contract: they render below the weekly call once the
operator has given a runway figure, never restate a threshold number, and never mutate the call,
lane states, or confidence. A note states a consequence of the corridor, never a directive and
never an alternate action or re-open condition — no "check this lane first", no "until runway
clears a year" (2026-09-14 review fix, pinned in `tests/runwayConditionedNotes.test.ts`). Band
thresholds follow the profile's existing boundaries (critical < 6, tight < 12, long ≥ 18 months);
burn-cut extension math is derived from the operator's own months (a 10% cut stretches runway by
roughly a ninth of it), not a flat claim. Blank means not given — a missing runway never reads
like zero, and readers without a figure see a canonical brief. The panel renders on live briefs
only: under a Time Machine selection it is omitted entirely, because the profile holds the
operator's runway as of today and combining it with an archived regime would date the company's
cash position to the archived week.

**Same round, follow-through.** Latency now travels into the exports: the per-lever bullets in the
Slack/board briefs and the `Decisions` section of `/brief.md` print a `Timing` line
(`DECISION_CONTRACT_LABELS.timing.latency`), omitted for rows without latency rather than printing
a placeholder. Each action-strip row also carries an `ownerLabel` (`businessAreaOwner` in
`decisionKnobs.ts` — VP Eng / CEO / CEO + Finance lead / VP Product / Finance lead), printed in the
rules-by-area table so the artifact routes the decision, not just reads it. The runway notes
panel is the on-page path for company conditioning: the browser-held profile cannot reach a
server build without a new sync surface. The `?view=company` layer, with its band-based
illustrative profile, had no render site and was removed on 2026-10-27.

### 1.1.18 Runway as a second axis, the slide as a file, and the day a move lands (2026-09-17)

Three roadmap items from the community backlog, each built on a surface that already existed
rather than on a new one.

**Runway calibrates the rule, beside stage.** `lib/report/operatorRunway.ts` is the one answer
set for cash runway — `critical` (<6 months), `tight` (6–12), `balanced` (12–24), `abundant`
(24+) — with the same three carriers stage has: `?runway=` on the URL (a band key or a month
count), the `whether-company-runway` cookie, and `whether.operatorProfile.runwayMonths` in the
browser, kept in step by `app/components/useOperatorRunway.ts`. `scaleAdjustmentToRunway` in
`boundedDecisionRules.ts` reshapes every stage rule: below twelve months a cash gate leads the
do-now and pause lines and the reversal becomes a cash milestone (past six months, the band's own
boundary, or bridge financing banked; a bootstrapped company's names only the cash) rather than a macro read; above twenty-four the corridor still binds but a
counter-cyclical move is offered at the same payback bar. The balanced band is the corridor the
stage rules already assume, so it leaves them untouched — an operator who picks the default sees
the same brief as one who never picked. The hero carries a second tablist
(`RunwayPersonaSelector`), and when a band has
reshaped the rule the hero prints the binding constraint under the calibration row ("Runway is
the binding constraint this week, not the regime line; the corridor sets tempo again once cash
clears six months"). `WeeklyCallContract` carries `runwayBand` and `runwayLabel`, both absent
rather than `undefined` so a stored snapshot round-trips unchanged. `/privacy` §2.5 counts two
cookies now. `tests/runwayScaledDecisionRules.test.ts` pins the band semantics; the balanced
no-op is asserted for every stage.

**The board slide is a file.** `GET /api/export/board-slide?format=pptx|pdf&stage=<mode>`
(`lib/export/boardSlideDeck.ts`) writes the meeting slide as a native one-slide PPTX or a
one-page 16:9 PDF, from the same `MeetingSlidePayload` and at the same geometry as the SVG at
`/api/image/slide`, so the three formats cannot disagree about the week. The PPTX is hand-written
OOXML in a stored ZIP — no dependency; under 22 KB — and was validated by opening it through
LibreOffice; the PDF uses `@cantoo/pdf-lib` (already in the tree for the CLI) with the standard
fonts, mapping the few characters WinAnsi lacks rather than failing the export. Served as an
attachment named by ISO week (`whether-board-slide-2026-09-16.pptx`; the payload now carries
`recordDateIso` beside the display label). Both routes share `lib/export/exportSnapshot.ts`.
Since 2026-11-03 the slide carries the record under its date (`describeSlideRecord` in
`lib/report/trackRecordCopy.ts`): how long the conditions have held, then how often the monthly
record has changed them ("Cloudy since Sep 2026. The monthly record back to Jan 2012 shows
conditions changing 7 times in 177 months."). It answers the director who asks how often the
guidance has moved before. The record is read as of the slide's own date, so a frozen week or a
saved copy counts no later month-end, and the hold is dropped when the week's conditions differ
from the last month-end's. Only the server routes set it; the slide pasted from the browser has
no record and prints no line.
Linked as two cards under "Files and images for a deck or a thread" on `/share`, and listed on
`/api-docs`.

**The investor update.** "Investor update" on `/share` (`lib/export/investorUpdateSnippet.ts`)
copies two paragraphs for the market section of a monthly letter: the regime and the two scores'
move since the prior *month-end* in the regime history (the cadence a letter compares on, not
last Monday), then the call, guardrail and reversal, each terminated as a sentence — the
contract's clauses are written for labelled slots and carry no full stop. The runway sentence
closes the second paragraph and is composed in the browser from the cookie, because `/share` is
cached (`revalidate = 300`) and cannot read it server-side; without a band the paragraph stops at
the reversal rather than saying "band not set", and the card tells the reader where to pick one.
The stamp uses the provenance label, not `treasury.source`, which is a FRED series URL on a live
read.

**The portfolio note (2026-10-01).** "Portfolio note" on `/share` (`lib/export/portfolioNote.ts`)
runs the other way from the investor update: one investor platform team or accelerator writing to
the companies it backs. Their runways differ, so it carries no runway sentence of its own reader;
it prints the conditions and confidence, each area's rule with its pause and restart lines (the
same `buildAreaRows` strings as the plan page), and what the week means at all four runway bands
from `buildRunwayConditionedNotes`, with the band named once rather than in every note. It ends
with the link to `/operate#ops-plan-lines`, where each company can move the lines for its own plan
(§1.1.31), the source stamp (with the saved-copy note on a fallback) and the dated permalink. Built
on the server; nothing from the reader's browser.

**Distribution beyond the room (2026-10-27).** The formats above go to people who already read
the brief; these reach people who have not, and each carries the link back.
- *Social posts.* A "Social" group on `/share`: LinkedIn, X, and Bluesky posts
  (`lib/export/socialPosts.ts`), each with an "Open in …" link to the network's own composer. The X
  and Bluesky posts are built from a ladder of candidates so they always fit (280 counted the way X
  counts, 300 graphemes) and always end on the link: the pause line drops first, then the guidance
  is cut to its first sentence, then at a word. Copies report the `copied_social` commitment.
- *Email to a peer.* The Email format adds "Send it to a peer", a `mailto:` with the guidance, the
  pause line, and the permalink; short because some clients refuse a long body.
- *Calendar feed.* `GET /calendar.ics` (`lib/export/calendarFeed.ts`): one all-day, free event per
  frozen week on its Monday, carrying that week's conditions, guidance, and lines, plus a marker
  for the coming Monday. The repeating Monday hold cannot carry a week's numbers; a subscribed feed
  can. Linked beside the hold on the meeting formats (webcal for Apple and Outlook, Google's
  add-by-URL page). Since 2026-11-25 (#1787) each week's description is the hold's agenda answered
  for that week (`buildWeekAgenda`): under the guidance and the change line, the three
  `MONDAY_AGENDA_STEPS` carry the standup status (`describeStandupStatus`) and the lines the scores
  crossed (`describeMovementCause`), the areas on hold, and one question from the week's largest
  change: an area that paused or restarted, then conditions that changed, then the score that moved
  furthest, else the standing revisit prompt. It is rebuilt from the frozen record, since the feed
  serves past weeks that no live reading or `BriefDocument` covers. Editing a reader's own recurring
  invite through the Google or Microsoft calendar APIs needs OAuth and stored secrets, and was not
  built. Since 2026-12-23 the reader's own Google account does it instead: a script they paste into
  Apps Script (`docs/developer/calendar/whether-agenda.gs`) writes the week's agenda into that day's
  meeting, between two marker lines, and sends Whether nothing. It reads `GET /api/brief/agenda`,
  which builds the week's record from the live reading, because the frozen one lands on Thursday,
  after the meeting; a reading that could not be published is refused and the invite stays as it
  was. `/monday-review.ics` is the repeating review as a file for Outlook and Apple Calendar, which
  had only the Google link. No calendar app lets a file edit an existing series, so there is no
  "meeting pack" download (`tests/meetingAgendaScript.test.ts`, `tests/calendarFeed.test.ts`).
- *Frames and oEmbed.* `/api/embed` and `/api/oembed` were removed with the low-use surfaces on
  2026-11-15 (#1833) and the frame came back on 2026-11-25 (#1785) as `/embed/call-strip`
  (`lib/export/callStripEmbed.ts`): a route handler, so none of the root layout's chrome, that
  prints the conditions, the guidance, each area's action with its one line (`areaRuleLine`), the
  change line with its market move (`buildFlipProximity`) and the reading's date, in either theme
  (`?theme=`, else the device setting), `noindex`, links opening outside the frame.
  `next.config.js` lifts `X-Frame-Options: DENY` for `/embed/*` alone (`frame-ancestors *`).
  `GET /api/oembed` (`lib/export/oembed.ts`) answers for `/`, `/share` and the embed, live
  readings only, since a live frame under a dated record's, an archived month's or an answer
  page's address would print something other than the link names; it keeps the frame within the
  consumer's `maxwidth` and `maxheight`. `/` and `/share` name it in their `<head>`, except on an
  archived reading.
- *Status badge.* `GET /api/badge` (`lib/export/statusBadge.ts`): the conditions' weather word as a
  shields-style SVG for a README, data room, or investor page, in the conditions' color, saying
  "(saved copy)" on a fallback read. Markdown to copy sits in the embed section.
- *Portrait card to an app.* "Share the portrait card" hands the brief card's portrait layout
  (`/api/image/brief?layout=portrait`, 1080×1350, the shape a LinkedIn or Instagram feed shows
  largest) to the system share sheet as a file, where the browser supports that. The card is
  fetched when the button mounts because Safari ends the tap's permission at an awaited render.
- *Assistants.* `/share` links Claude, ChatGPT, and Perplexity with a prompt that names the
  permalink and asks for the reader's stage, burn, and runway before applying the guidance
  (`lib/export/askAssistant.ts`). `/api-docs` adds one-click MCP install for Cursor and VS Code and
  the Claude Code command.

**Flash alerts.** `lib/alert/flashMoves.ts` judges two raw inputs between *consecutive* reads: a
move of 0.25 points or more in the short rate (a cut between meetings, a bill-market
dislocation) or 0.20 points or more in 10Y−2Y (a spread blowout) fires the day it lands, whether
or not a score crossed anything. Consecutive means the previous snapshot, which
`refreshOperatingState` now returns — never the last alert state, which is written only when
something fires and would turn weeks of drift into a flash — and at most seven days apart,
because the size assumes a short window. It is a critical CFO alert that bypasses the weekly
cooldown like a regime change, deduplicated per input (`flash:baseRate`, `flash:curveSlope`),
mailed through `flashMoveEmail` and posted to every Slack target through the shared
`slackChannel` (`lib/delivery/slack.ts`, §1.1.43), on both crons. `/privacy` §2.1 says what the
between-Monday alerts now include.

**The flip watch.** The hero's Conditions cell states the market move that would change the
call, in the input's units: "0.07% lower on the 1-month Treasury bill would change the call to
Stormy." `lib/report/flipProximity.ts` derives it by scanning the real score functions (both are
piecewise-linear in one input each, but clipped and rounded, so a closed form would carry every
edge), carrying the published-minus-baseline macro offset across the scan so it agrees with the
published scores — the bare curve formula was eleven points off on the bundled reading — and
refusing to offer a rise in risk appetite while the volatility veto caps it. An axis it cannot
measure honestly (an imputed input, no crossing within three points) is left out rather than
reported at the scan's edge. Nearest move first; the label is `DECISION_CONTRACT_LABELS.watch.flipWatch`.
(Changed 2026-10-07, §1.1.55: the moves translate the "Conditions change if" sentence's own lines, in its
order and in percentage points, none for a line it calls already crossed and none on a held week; they print
only in the "In interest-rate terms" fold under that sentence, and every one-line surface states the sentence's
nearer line in points instead.)

### 1.1.22a A company's situation, read against what the rules say (2026-11-04)

Six places where the stage and runway settings said something false, each found by running the rules
on an edge profile.

- **Covering spending is not a cushion.** See the open-ended band above; `/` prints
  `THINLY_COVERED_NOTE` in place of the runway notes for a company that falls short of it.
- **A runway band ages.** The `whether-company-runway` cookie holds `band:YYYY-MM-DD`, and
  `readOperatorRunwayCookie` ages the band: its representative months less the months since, moving
  only down, and only as far as the 6–12 band, because the gate under six months takes a stated figure.
  The panel says what it assumed (`describeRunwayBandAge`), with one click to confirm or
  pick again; the crossing and Monday emails print the same sentence. A band earned by covering
  spending and a cookie from before this date carry no day and do not age, and a subscription carries
  that (`runwayBandFixed`, `PlanRunway.fixed`) so the emails do not count one down from the day it was
  sent. A copied stress-test link names its business model either way, so it opens as it was sent. Figures in the browser
  profile stay as typed, and once the band has aged past them the notes read the band instead.
- **Bootstrapped has no round to sign.** `scaleAdjustmentToRunway` and
  `buildRunwayConditionedNotes` (`selfFunded`) say what customers can pay early, and the stress test's
  business model follows the stage until the reader sets it.
- **Weeks of cash cannot wait for a raise.** Under three months, on an exact figure, the Fundraising
  note says a new process is unlikely to close and names what can land. A band reader gets the limit
  in the sentence, because a band is a range.
- **The under-six gate lifts at six months**, not nine, because no band held a reader between the two.
- **Bootstrapped is not a lifecycle stage.** It read as `MATURE`. It reads as `GROWTH`, or as
  `DISCOVERY` and the planner's seed band when the reader entered revenue of zero, and a lifecycle
  choice no longer overwrites it. Mature now writes Series B+.

### 1.1.22b A ticker fills a public company's figures (2026-11-04)

Each child sitemap serves its own segment since 2026-11-04. The framework passes `id` as a promise,
which matched nothing, so every child served the whole list.

`?ticker=` on the embed and image routes is a tag and changes no word of the guidance, and the embed
says "Tagged GOOGL" rather than "for GOOGL". The presets naming large companies are gone.

The runway planner's "Fill from filing" asks `GET /api/company-filing?ticker=` (rate limited, not on
the read path), which answers with filed numbers and no reading of them (`fetchSecCompanyFiling`).
`applyCompanyFiling` writes them over cash, spend, revenue and growth, so every surface reads them as
typed figures, and the stage becomes Series B+. Operating cash flow is a trailing year built from
year-to-date filings; spend is revenue less that, so net burn is the filing's own.

- The filing is named beside the figures (`describeProfileFiling`) until the reader edits one.
- Burn is free cash flow: operating cash flow less capital spending, where any is on file. Rivian
  reads 16 months of runway, not 25.
- Debt is not subtracted from the months shown, and long-term securities count against it but never
  lengthen a runway. A company owing more than it holds, or whose cash
  after its debt would not last 24 months, cannot reach the 24+ band, and the notes say "before the
  debt on file". The band ages from the filing's date, since its cash is as of then.
- It refuses, saying why: an unlisted ticker, an international filer, a bank or insurer, no filing in
  200 days, or no full year of cash flow and revenue.
- The company's name and anything worked out from its figures reach neither the embed, the image nor
  the share formats, where anyone could print a runway beside a company they do not run. There is no
  agent tool for it, for the same reason.

### 1.1.23 The runway band lives in the cookie, not the address (2026-09-23)

The runway unification itself landed on `main` separately (7f264a26, recorded in docs/agents/lessons/dead-features-and-honesty.md, "One
runway setting"): the band is the setting, the notes branch on its boundaries, and an exact figure
moves the band. This branch adds one thing on top.

The band selectors also wrote `?runway=` into the address, which outranks the cookie on the server.
So an exact figure typed afterwards was ignored on reload, and a pasted URL carried the reader's
runway band to its recipient and overrode theirs. The controls now write only the cookie.
`RunwayServerSync` (mounted with the global header) re-renders the page when a band is *picked*, and
drops a stale `?runway=`. A band implied by a *typed* figure only updates the cookie and strips the
parameter with `history.replaceState`: a refresh remounts the page's client components, which closed
the first-visit answer card mid-typing. The first-visit picker refreshes on "Show the full brief" if the
band moved while the rules were folded. Links that carry `?runway=` on purpose (the embed, exports)
still work.

### 1.1.36 `/operate` opens on the reader's decision, not a copy of the brief (2026-10-06)

The plan page opened on a "Weekly plan" step that restated the brief: the score rails, an Action now
/ Pause if / Conditions change if list, and the same five-area rules table the homepage prints.
Under it sat six accordion steps, each with a Done box and a "0 of 6 done this week" count, though
most steps were reading, not tasks. The parts that make it a plan — testing a move, setting your
own lines — were closed, two and three sections down.

- **Order.** Test a decision (open), Rules before you commit (open), This week's rule for each area,
  Set this plan's lines, Finance strategy, Share the brief, then Risk checks. The section index
  (`operationsSectionLinks.plan`) follows the page.
- **The area step keeps the table only.** The rails and the restated call lines are gone; they are
  on the brief one click away. `BoundedCorridorRails` had no caller left and was deleted.
- **No checklist.** The Done boxes, the weekly count and the browser record behind them
  (`app/operate/weekChecklist.ts`, `STORAGE_KEYS.weekChecklist`) are removed, and `/privacy` 2.3
  no longer lists them.
- **Test a decision is a body, not a second page.** `DecisionShieldPanel` drops its own header
  (the step asks the question), drops the provenance block (the page's trust line states it), and
  moves Copy verdict, Copy link and Record this decision below the verdict they act on.
- Step ids are unchanged, so every deep link — `#ops-monthly-action-summary` from the brief, the
  portfolio note, the CLI — still opens its section.

### 1.1.46 `/operate` leads with this week's rules (2026-10-07)

A screenshot review of the plan page found it opening on the least informative thing it has: under
the tabs, "Test a decision" with the full stress-test form (runway, monthly spend, a model select, a
three-line box, example chips) above a "Decision verdict" panel that said there was no verdict. On a
phone that form was everything below the intro. The page's job (`docs/agents/ui-ux-standards.md`
§VIII: operating guardrails) was behind it, and the area table — the pause and restart lines, which
§XII says are never collapsed — sat closed three steps down as a title and one sentence.

- **Order.** This week's rule for each area (open), Rules before you commit (open), Test a decision
  (open, compact), Set this plan's lines, Finance strategy, Share the brief, then Risk checks. The
  section index (`operationsSectionLinks.plan`, the sidebar and the phone chip row) follows. The
  area table is the same `AreaTable` the brief prints, from the same rows (`buildAreaRows`), not a
  second build. This reverses §1.1.36's lead, which put the reader's own decision first; the test
  keeps its open state and moves after the lines it checks against.
- Step ids are unchanged, so `#ops-monthly-action-summary` (the brief, the portfolio note, the
  redirects in `next.config.js`), `#ops-playbook`, `#ops-decision-shield` and `#ops-plan-lines`
  still open their sections.
- **Test a decision opens as one field.** The mode switch and the plan box with its examples; the
  runway, spend and model fields join once a plan is typed (and stay while it is edited), and the
  verdict panel exists only once there is a plan to grade (`PlanStressTestMode`). Compare mode
  draws no recommendation box until a plan is typed. Copy verdict, Copy link and Record this
  decision render only once the mode on screen has a verdict: before, Copy verdict on an empty box
  copied the list mode's default verdict, one the reader had never seen. The stress-test and
  compare modes no longer draw a surface inside the step, so the verdict sits two frames deep and
  its sizing note three (§XIII). The example buttons are `weather-pill` controls (44px on touch)
  rather than 20px chips, with their label on its own line on a phone so they pair up.
- **Closed steps say what is behind them** (§XII, "a summary that shows the current values"). Set
  this plan's lines names the areas its form starts from ("Start from the published pause and
  restart lines for Hiring, Roadmap, Fundraising, Spending and New bets, …"); Finance strategy prints
  the quarter's runway target ("Target 24+ months of runway; freeze non-essential spend.",
  `financeStrategyFor`); Share the brief names its four formats from `BRIEF_FORMATS`. They used to
  read as a title and a sentence about the gesture, which is what made them look like empty boxes.
  The lines step is left out when no rule has a numeric line, rather than opening on nothing.
- **Finance strategy is flat.** `FinanceStrategyPanel` drops its own header ("Finance Strategy
  Mode", a subtitle and a method sentence), the "Executive summary" surface and the "Deep dive"
  disclosure, which between them printed the runway target three times four frames deep; it is
  one definition list (hiring throttle, budget focus, signals to watch) under the step's line. The
  undrawn `title`/`subtitle`/`description` left `data/recommendations.ts` with it.
- Tests: `tests/planPageLead.test.ts` (order, open state, closed-step lines),
  `tests/decisionShieldPanel.test.tsx` (compact and typed states), `tests/planningCliPage.test.tsx`
  (index order).
- **Risk checks and the resources disclosure have their padding back.** Both carried
  `weather-panel`, whose padding the report row zeroes for an unboxed section
  (`.weather-report-section-row > .weather-panel`), so each drew its border against its own text.
  A week with no warning is one line under the heading, without the `weather-surface` slab, the
  "each one names an assumption" sentence, or "Recheck the rules" (kept for weeks that have a
  warning, which now draw as amber-ruled segments rather than lifted surfaces). The resources
  summary says what it holds ("3 operating guides and 4 templates you can fill in and share.") and
  its guide cards are plain bordered links rather than surfaces lifted inside a frame the depth
  ladder cannot see.
- **No "Execution asks" under Share.** The section under the share picker ("Current asks for the
  people driving execution") was `lib/operatorRequests.ts`, a product backlog of "expansion
  requests expected after launch" that listed API access and historical comparisons as not yet
  built, though both ship. It is removed with its panel (`app/components/appendix/ReferencePanels.tsx`);
  its two ids stay as aliases of the Share step. That left `DataProvenanceStrip` with no caller —
  every caller had passed `showProvenance: false`, so it had rendered nowhere — and it is deleted
  with its test and the two status icons only it drew. `reportData.internalProvenance`
  (`lib/report/reportDataLoader.ts`) was removed on 2026-10-14.
- **The lead table's "Line set by" links leave for the brief.** `AreaTable` takes
  `signalLinkBase`; `/operate`, `/share` and the answer pages pass "/", so "Funding pressure" and "Risk appetite" open
  `/#signal-funding-pressure` and `/#signal-risk-appetite` rather than dead in-page anchors.
- **Rules before you commit opens on the rules.** "Show all rules" and its count follow the three
  lists they change instead of sitting above the heading, and the count says what it counts ("The
  top 3 of each list." — since 2026-10-08 "Showing the top 3 of each list." — where it said "per area"). Risk checks and the resources disclosure take the
  closed steps' fill, so the page's frames read as one set in the light theme too.

### 1.1.73 Engineering work against the payback bar, in the runway planner (2026-10-13)

The runway planner (`/operate/financial`) checks the reader's own engineering projects against the
payback bar the published rules already set. It does not add a bar of its own
(`lib/report/projectPayback.ts`):

- **The bar.**
  - Under six months of runway, the cash gate holds every new commitment.
  - With 6–12 months, every commitment needs a payback inside `TIGHT_RUNWAY_PAYBACK_BAR_MONTHS` (6).
  - Otherwise, outside Sunny, the Product tempo rule slows work that pays back in more than a year
    (`ROADMAP_PAYBACK_BAR_MONTHS`, 12; `tests/projectPayback.test.tsx` holds the number to the rule's
    sentence).
  - In Sunny, with a year or more of runway, there is no bar on roadmap work.
- **A project.**
  - Cost: weeks to ship × engineers × what an engineer-week costs.
  - Saving: hours it saves a month × what one of those hours costs, plus bills it cuts.
  - Each row prints a sentence: the break-even month, the bar it clears or misses, and what lifts
    that bar. Work that saves no cash is told it has no payback to check and has to be argued on
    revenue or retention.
  - Once the work ships, the saving lowers net burn. The sentence says how much runway that adds, at
    today's net burn with revenue flat. When the added runway moves the reader into a band with a
    different bar, it says that too.
  - Engineer time counts toward the payback but not the runway, because the engineers are paid
    either way.
- **The chart.**
  - One strip per project on one month scale: building, paying back, and a dot at the break-even,
    filled when it clears the bar (`app/operate/components/projectPaybackChart.tsx`).
  - The bar and the cash-out month cross every strip.
  - HTML positioned by percent, like the planner's `RangeBar`, so the labels stay page text at
    phone width.
- **Where it lives.**
  - The engineer-week cost and up to four project rows are in the operator profile.
  - They travel with the plan link as `engWeek` and one `project=weeks_engineers_hours_hourly_other_name`
    per row (`app/operate/components/runwayPlanLink.ts`).
  - The bar sentence and each project's sentence go into the copy block and the budget memo.
- **Edits stand until the address bar catches up** (superseded 2026-12-22, §1.1.118: edits no longer
  reach the address).
  - The panel reads its plan back from the link, and `router.replace` lands a server round trip
    after each edit. A second field typed inside that trip was built on the older link and wrote
    the first field back to its old value.
  - The panel now keeps its own last edit until the bar shows that edit's address
    (`plannerEditStands`). An address it never wrote is someone else's link, which wins as before.

Why: a set of essays argued that "product craft" has to be justified as cost removed once the
person who pays is not the person who uses the product, and priced that with a discount rate. At a
22% hurdle, a project that breaks even inside two years does so about a month later than
undiscounted. The rules' bars move by six months with runway and conditions, so the planner draws
the bar.

### 1.1.106 The scenario studio gets keys, and one mark for a list position (2026-11-07)

- **The sliders step.** Each value carries a −/+ key that moves it 25 basis points (clamped to the
  slider's range), and the four labelled ends of each rail ("0.00% (zero rates)" … "8.00%
  (extreme)") are keys that set the value rather than captions under it. The range input takes the
  control focus ring. The value and its "vs this week" delta stay one tabular block.
- **A scenario names itself.** Off this week's values, one line above the map reads "Active
  scenario › Short rate … › Gauge … › {regime}". The verdict stays in the deltas panel below, which
  has the transition to show it; the strip does not print "Conditions would change" a second time.
- **The rules table names its rows.** The area cell is a `<th scope="row">`, so a screen reader
  reads the area before its action and lines; the owner stays under the area name. Below `md` the
  four columns restack as a block per area, each cell naming its column, the same phone pattern as
  `AreaTable` — before this the columns were squeezed to one word a line.
- **No count beside a heading that already counts.** "4 presets" and "5 areas" are gone: the
  sentence under each heading already says "Four preset scenarios" and "All 5 areas steady".
- **`/share` groups by who receives the format.** Team and tickets (Slack post, full brief, ticket
  brief) · Leadership and board (Monday agenda, slide text, meeting pack, email) · Investors and
  portfolio (investor update, portfolio note) · Citation and social (citation, LinkedIn, X,
  Bluesky). The active format carries a lit dot in the picker.
- **One ordinal marker.** `app/components/ui/ordinalMarker.tsx` draws a list position once: Data
  tier (`rounded-md`), `aria-hidden` because the row's label is the accessible name. The area
  table, the signals table, the share formats, the presets and the scenario rules each drew their
  own copy of it before.

### 1.1.117 The runway planner answers from three figures (2026-12-22)

The owner asked, overriding maintenance mode, for a rethink of `/operate/financial`. Walked as a founder,
the page asked for a stage benchmark and a public company's ticker before cash, met the reader with nine
fields and choices and an empty chart, and then printed the runway inside an input, over four cards titled
for the engine's outputs (runway risk, safe runway band, raise timing window, burn adjustment range).

- **Cash, monthly spend, monthly revenue; the answer beside them.** The months lead as the page's one
  figure, with the month cash runs out, the sum behind it and where it sits against the range to hold
  (`runwayAnswer.tsx`). On a phone the answer follows the last box. Cash and spend alone give "At least
  11.7 months": revenue left blank counts as none, so the real figure can only be longer.
- **Then what to do, in dates and dollars.** Raise, spending, and what closes the gap to the floor, each
  over the week's published line for that area. "Start the raise now" used to print with no mention that
  Fundraising was on hold that week; under the floor the row says which of the two sets the date.
- **The range to hold needs no money.** It rests on conditions, stage, sector and growth, so it draws
  before anything is typed (`plannerSafeBand`), on the scale the answer lands on.
- **What the answer assumes is on the page.** "Assumes Series A, B2B SaaS, no growth" is the summary of the
  fold that changes them. The filing lookup is the fold under it, and runway in months is one press away.
- **An example says it is one.** Examples write over the figures, so they are offered only where there are
  none, are named "not yours" while they show, and clear in one press.
- **The rest folds below**, each summary stating its own reading: past stretches of these conditions, the
  company's own lines, project payback, the working, the memo. The empty chart is gone. A bootstrapped
  company gets no raise date.
- **The paste opens on the answer**, not the risk score.

The runway arithmetic, the bands and the thresholds did not change. Guarded by
`tests/runwayPlannerPanel.test.tsx`.

### 1.3 Plan overview (/operate)
Planning is the detailed execution page behind the brief (`app/operate/planningPageModel.ts`).
Since 2026-10-07 (§1.1.46) its steps run: This week's rule for each area, Rules before you commit
and Test a decision (the three always open, with no toggle), Set this plan's lines (§1.1.31; live
weeks only, and left out when no rule has a numeric line) and Finance strategy (both folded), with
"Warnings to read before you approve" after them; the Share step left on 2026-10-08 (§1.0a). Since
§1.1.65 the steps are sections under h2s with a rule between them, not cards. A deep link opens its
step without closing the others, and retired section hashes map onto the step that replaced them
(`hashAliases`).

The page ends on its warnings; `/share` is the header's "Use it elsewhere" and the footer's (the
next-step card went in §1.1.65). It no longer carries a share step, alert delivery controls, Decision
Memory recall (§8.4) or the operator-request list (§1.1.46). The stepper accepts owner and
approval-state fields, and no step sets them (DD-045). (This paragraph used to describe a
mixed-literacy translation model on `/operate` — a top-of-page router to decision, evidence, trust
or share help, plus persisted assist panels. No such router or panel existed; the only trace in the
code was a table of storage keys nothing wrote, deleted in §1.1.14a.)
Shared report-shell routes now avoid stacking a separate trust summary panel ahead of the first task block; trust status stays compressed inside the intro layer unless a route explicitly promotes a deeper trust section.

### 1.4 Planning workstreams
- **Weekly plan** (`/operate`): the steps in §1.3.
- **Runway planner** (`/operate/financial`): burn, raise timing and a memo from the reader's own
  figures (§4.4).
- **Scenario studio** (`/operate/scenarios`): what the plan looks like if the numbers were
  different.

Both render from `app/operate/[workstream]/page.tsx`, which reads `WORKSTREAMS` in
`app/operate/workstreams.ts`.

### 1.1.118 Runway figures stay in the browser, and two planner readings are put right (2026-12-22)

Every edit in the planner was written into the page's query with `router.replace`, so each figure typed was
a request to the server, and the tabs fetched ahead with the same query. `/privacy` said the operator
profile is never sent. The behavior now matches the promise.

- **Typing leaves the address alone.** Edits go to the operator profile in local storage and nowhere else.
- **A link exists when someone copies one** (`Copy link to this plan`), with the plan after the `#`
  (`#plan&cash=…`), which browsers do not send. An edit to an opened link rewrites its fragment in place.
- **Older links still open.** Their query is moved behind the `#` on arrival, and the tabs are built without
  it. Opening one still sends its figures once: the address was written before this change.
- **An opened plan is held by the planner, not re-read from the address** (`followOpenedPlan`). A section link
  uses the same `#`, and dropped the sender's plan for the reader's own figures; Clear left an older link's
  figures on screen. Both were found on the live page after the change and fixed the same day.
- **A link's plan stands alone.** Clear, a typed figure, an example, a filing or a stage on it had each been
  saved over the reader's own figures, and the reader's stage and growth filled what the link left out, so one
  link gave two people two answers. Edits now stay in the link, the page says so, and one press goes back.
  A link that matches the figures saved here is treated as the reader's own, and edits to it are saved.
- **Back works from `/operate`.** Its selections are written into the address on arrival, now without a history
  entry: as a pushed one, Back landed on the bare address and was sent forward again.
- **`/privacy` says what is sent.** The band a typed runway falls in goes in the runway cookie. 2.4 had named
  only a picked band.
- **The past-conditions chart runs out when the runway does.** Typed months were turned into cash at total
  spend and drawn falling at net burn, so 26 months ran out at 34.
- **"Safe runway is N months out" is gone** from the summary and the memo. It read as a wait, and runway only
  falls while a company waits. The gap to the floor, in months and dollars, was already in both.

Guarded by `tests/runwayPlanLink.test.ts`, `tests/runwayPlannerPanel.test.tsx` and `tests/runwayPlanner.test.ts`.
