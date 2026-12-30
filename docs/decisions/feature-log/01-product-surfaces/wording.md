<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: wording and names

Copy passes over the whole site: headings, vocabulary, retired names and repeated sentences.

### 1.1.6 Heading copy pass (2026-09-02)
Every h1–h4, eyebrow, and section label in `app/` was inventoried and rewritten against the six
heading rules now in `docs/editorial-guardrails.md` → Headings (reader's words, eyebrow classifies
/ heading states, no restating the host, sentence case, one name per thing, counts in a badge).
What changed for operators:
- `/`: the staleness panel's h2 is "Decisions to reconsider" with the count in a badge (was
  "N DECISIONS NEED ATTENTION", asserted even at zero); the plan tester is "Plan stress test" here
  and on `/operate` (was "Instant Plan Red-Team" / "AI Plan Stress-Tester").
- `/operate`: the Share, Rules, Test, and Brief steps pass `hideHeader` to their inner
  `ReportSection` (ids and sr-only headings kept), so each step carries one visible heading before
  its panel. Panel headings are plain English: "Pick a format and copy", "Briefs for each
  audience", "Decision check / Is this move safe right now?", "Compare two plans", "Memos by
  executive role", "What operators have asked for next". The escalation block's eyebrow and h2
  swapped ("Decision help" / "Still have one open question?"). That block left on 2026-09-15, and
  the production smoke now asks `/operate` for "Set your own rules" instead.
- `/signals`: "Closest past cycle" with plain labels replaces the emoji-led analog block; the bare
  "Trends" eyebrow is a heading naming both series.
- `/trust`: h1 "How much to trust this week's call" (was "Forecast confidence"); the two "Source…"
  sections are "Sources and last update" and "Cite this call"; the trust board's lanes are "What
  you can approve" and "Data reliability".
- `/history`: one h1 (the shell's); "/history/compare" says period, not epoch, in sentence case,
  and reads its slot labels from `DECISION_CONTRACT_LABELS`.
- Shared: "Decision contract" → "This week's bounded call"; "Continue decision flow" → "Where to
  go next"; the mobile drawer group is "Product"; the IA label is "Compare periods".
- Guardrails: Invariant 8 (slot labels) now matches case-insensitively, which also moved the
  weekly email, decision alert, and share-image labels onto the constant; Invariant 9 fails on
  any retired heading term returning to `app/` or `lib/`.

### 1.1.60 One vocabulary, one headline, one count (site review, 2026-10-09)

A live review of every route found the same few things said several ways. Each is now said once:

- **Areas, lines, signals.** Areas print as Hiring, Roadmap, Fundraising, Spending and New bets
  (`decisionAreaLabel`, which the `/operate` levers now read too); lines as the pause line, the
  restart line and the change line (export noun slots Action / Pause line / Restart line); signals as
  Funding pressure, Risk appetite and Recession warning gauge, in full on charts. Slugs and JSON
  fields are unchanged. `tests/readerVocabulary.test.tsx` bans the retired names.
- **The margin.** What the API calls `confidence` prints as the margin: "Clear of / Within reach of /
  Close to the line", with the nearer score's points where a surface holds the scores
  (`resolveNearestLineMargin`; mapping in `docs/developer/api-reference.md`). "Confidence: Low" beside
  "Freeze new commitments" read as a contradiction; `/calibration` shows the number is a distance.
- **The headline action.** `weeklyHeadline` (`lib/report/reportEvidence.ts`) is the one source for the
  homepage `h1`, the frozen brief's lead, answer pages, every paste, the Monday post and email and the
  share and OG cards. It is the contract's call (`currentCall`; `PublishedBrief.summary` frozen), the
  more concrete of the two week-level sentences; the action's first sentence (the direction) rides
  on the stamp or opens a paste, and on a held week the hold's action leads. Per-area "Do now" lines
  stay area lines. Since 2026-10-27 the API surfaces print it too (§1.1.91). `tests/weeklyHeadline.test.tsx`.
- **Weeks and dates.** A week is named by its Monday (`formatWeekMondayUTC`); the strip says "Data as
  of" and the intro "Checked" for the two dates it prints.
- **The record.** `countRecord` (`lib/report/trackRecord.ts`) counts readings, comparisons
  (readings − 1) and changes, for the whole record or a trailing window, and every count prints with
  its window. Seven changes since Jan 2012; `/calibration`'s "six" predated September 2026.
  `tests/recordCounts.test.tsx` holds the calibration study's own extract to the same counts.
- **Elsewhere:** `/resources` is "Guides"; the method moved from `/trust` to `/about#method` (§1.1.9);
  `/history/<period>` says the reading is reconstructed by today's formula and when publication began;
  report-route loading fallbacks ship no sentence in server HTML.

### 1.1.63 One place per fact (2026-10-09)

Each fact prints once per page, in its most useful form: a chart or a bar over a sentence that
restates it, a control over a sentence describing its state. A summary followed by its detail stays
("Pause lines crossed in 4 of 5 areas" over the five choices), and so do sr-only text alternatives,
labels beside glyphs, and the same fact on another page. Two elements are duplicates only at a width
where both show. `tests/onePlacePerFact.test.tsx` pins the homepage and `/history` decisions.

**Homepage.**

- **The four conditions.** The legend above the week shows below `md` only; from `md` up the card's
  map defines them, with each change line's value at its end ("70", "50"), an sr-only statement of
  the four sides, and "How they are set" under it. A share arrival's greeting shows at every width,
  with two next steps: "Get it every Monday" (`#subscribe`) and "Scale it to your stage and
  runway" (`#company-calibration`), from `app/components/sharedArrival.tsx`.

**Dated records (2026-10-27).** Most pasted links open `/brief/<week>`, which is static and cannot
read `?ref=share` on the server. `SharedArrivalNote` reads it in the browser and adds, under the
card, "Shared with you." with the category line and the same two steps on the homepage. A record
with a newer frozen week opens with "Newer guidance is out. This record keeps the week of …" above
the card and the one link to the live brief; it names no newer week's conditions, because the
archive can trail the live reading. "Get it every Monday" goes to the record's own form
(`#monday-email`), which starts on Monday delivery; on the homepage, a share arrival's alert form
starts on Monday delivery instead of alerts only, so the link's promise holds. The calibration
section, hidden below `sm` when it has no note, shows with its controls when a link targets it
(`target:block`), and the homepage shell now mounts `AnchorFeedback`, as `PageShell` does, so a
hash link opens the disclosure it points into. `isSharedArrivalQuery` (`lib/report/briefArtifact.ts`)
is the one test of the tag, shared with the activation tracker. `tests/sharedArrival.test.tsx` pins
these.
- **Cloudy → Freezing.** Said once, on the card's stamp line ("Was Cloudy on Sep 30") with the line
  under the call. `SinceLastVisit` renders only when the conditions or the call differ from what
  this browser last saw, and not when the difference is the earlier conditions the card names
  (`sinceLastVisitDelta`); it no longer carries what would change the guidance or the
  lines-crossed sentence. "What changed this week" opens on its table; `buildChangedLead`,
  `buildQuietDayRead` and `buildHomeQuietDayRead`, which built the lead and the quiet-day line, are
  deleted.
- **The two scores.** On the map's header (the card from `md`, "What would change" below it) and the
  bars in "What changed", at both widths. The picker's "This week's scores" list is gone.
- **The margin.** One trust-strip cell on every reading route: "Margin · Risk appetite 1 pt from
  its change line · Could change next week" (or "Not expected to change next week"), where a fourth
  cell answered "Yes" beside the distance. It always prints on the report intros' phone line. The
  map's "1 point to the nearest change line" caption is gone (`showDistance`).
- **Stage and runway.** The sentence over the controls is gone; each control marks its default
  (`choiceSublabel`, "(default)"), in the tablists from `sm` and the header pills' lists below it.
- **Dates.** The week stays on the picker and "Data as of" on the strip; the trail's caption sits
  under the map. The closing line names the published brief by its week, where "The reading above
  is from Oct 7, 2026. The last frozen record is dated Oct 6, 2026." printed two more dates.
- **Share.** The "Share" section (a heading over one link) is the page's closing line,
  `ShareLinks`; Copy Brief stays under the card. The desktop sticky strip waits for the card to
  leave the screen, as the phone line does.
- **Kept on purpose.** The "Whether · whether.work" caption inside the card: it is what a cropped
  phone screenshot of the live page keeps (the Monday Browser Rendering capture uses the live page
  too, `?screenshot=1`), and the copy-as-image buttons draw their own Satori cards. The "Against
  this week" sentence in "Has this happened before?": it compares two readings and needs both.

**`/history`.** "Cloudy, held 1 month" stays on the intro's stamp and the "Current conditions held"
tile: the band's caption is its date range, and the sentence under the tiles ("Through Sep 30,
2026, month-end conditions had been Cloudy since Sep 30, 2026") is gone. The change count is its
tile's, the reading count its tile's (the published-briefs line no longer prints "177 month-end
readings, Jan 2012 to Sep 2026"), and a "Record starts" tile that repeated the count tiles' window
is gone. "What the margin has been worth" is the study's first sentence (96%) and the link to
`/calibration`, which owns the band table (`ConfidenceRecordSummary`). The intro no longer prints
"Fixed historical snapshot" beside "Historical snapshot" (`nextRefreshLabel` removed).

**Elsewhere.**

| Page | Repeated | Kept |
| --- | --- | --- |
| `/operate/financial`, `/operate/scenarios` | breadcrumb "Decide / Runway planner" under the sub-tab row | sub-tabs; the trail stays as structured data |
| `/operate/financial` | "Runway and burn" paragraph restating the intro | the intro |
| `/operate/scenarios` | "Move either slider…" under the intro that says to move the sliders | the intro |
| `/operate` | "Rules for this week" and an h3 naming the conditions, inside "Rules before you commit" | the step title and the intro's stamp |
| `/comps` | how to use the median, beside the section that says it in full | "Use public multiples in a fundraising discussion" |
| `/signals` | each row's earlier reading under "This week", beside the "56 → 49" chip | the chip |
| `/trust` | the summary under the title; pills to two sections the index names; a revisit row that only linked back up; a second link to `/about#method` | the title, the index, the closing line |
| `/brief/<week>` | "Freezing:" in the heading under the stamp; the week in the caption under the heading; "(week of …)" and "Date-pinned record" over the preview | the stamp, the heading, the share heading |
| `/share` | "PPTX · PDF · SVG" over the three file buttons | the buttons |
| `/answers/*` | the related links beside the top copy button; "Market guidance as of" under the strip's "Data as of" | "Related pages" (was "Next for…"), the strip |
| `/resources` | each answer row's stamp, the same for every row in an area | one stamp beside the area's name |
| `/history/compare` | the intro's status word, Period A's conditions on a two-period page | the period headings |
| `/calibration` | "The record" kicker; the study section's intro restating the page's | the tabs, the page intro |
| `/trust` | "The exact arithmetic is below." over the "Show the exact arithmetic" control | the control |
| `/about` | the structure's healthcare origin in "Who writes it" and again in the folded "Why it works", behind a link to `/about` itself | "Who writes it"; "Why it works" keeps the stakes |
| `/brief/<week>` | "This record is frozen." in the footer, under the header's "This is a frozen record of one week." | the header line (since 2026-10-27 "This page keeps one week's guidance, unchanged since it was published.", because "frozen" beside a week called Freezing read as the conditions); the footer keeps the corrections rule |
| `/history/compare` | the borrowing premium's definition under the difference tile and in both columns, the tile also repeating both columns' values | the definition under the tile; each column prints its value |

### 1.1.71 Generated sentences say each thing once, in order of weight (2026-10-12)

The second PR of the copy and data-viz plan.

- **Held areas share one sentence.** `buildDecisionMovement` returns `heldGroups`: the areas that
  held, grouped by the side of their lines they held on, each group one sentence ("Pause still
  applies to Hiring, Fundraising, Spending and New bets: no line crossed since Sep 30."). The folded
  "All five areas" table (`AllAreaRules`) prints a group of two or more once over the table and drops
  it from those rows, so the area the week moved is the one "Changed" cell left. The picker, which
  shows one area at a time, keeps each area's own sentence. Closes DD-039's open item.
- **A score's move reads largest part first** (`clausesFor`, `lib/report/scoreMovement.ts`): "-11
  from startup-market inputs and -2 from the yield curve", not the scoring stages' order. The net
  move is the delta chip beside the row, so the sentence does not repeat it.
- **Drift and a dead field.** `whyItMattersLine` was computed on every card model and rendered
  nowhere; it is deleted with `buildWhyItMattersLine`. The share preview's fallback no longer says
  "posture", and `docs/editorial-guardrails.md` names `REGIME_LABELS`, the one label table, instead
  of an alias that no longer exists.

The planned sentence-quality gate is not added: `tests/onePlacePerFact.test.tsx` and
`tests/readerClauseShapes.test.tsx` (2026-10-09) already hold the repetition and clause shapes it
would have checked, and a prototype over the pinned pastes found its "same sentence twice" rule
mostly flagged rows for different areas that rightly share a line.

`tests/decisionMovement.test.ts` and `tests/allAreaRulesHeldGroups.test.tsx` hold the grouping.

### 1.1.86 Crossing sentences read as American English (2026-10-21)

A copy pass over the rendered surfaces (`/`, `/signals`, `/trust`, `/operate`, an
answer page, `/share`) found the prose in good shape except one family of
sentences that read as translated English, in the one line a reader meets first:
the verdict's cause line.

- **"rose/fell through N"** ("Risk appetite fell through 54.") — "fall through"
  is what a deal does. Crossing is going past a line, so the preposition now
  follows the direction: **rose above N, fell below N** (`describeCrossing`,
  `lib/report/decisionMovement.ts` — the verdict cause, the areas' Changed
  cells, the group clauses, and every paste that carries them).
- **"past months can't be checked with them"** (`NOT_COUNTED_REASON` and its two
  siblings, `lib/report/scoringBasis.ts`) — a stranded preposition with no agent.
  Now **"they can't be scored against past month-ends"**: the same fact, still in
  a reader's words, with the verb the method page already owns. The doc comment
  records why "the record cannot test them" stays out (insider noun).
- **"no month-end history for them to be tested on"** (`formulaReference.tsx`) →
  **"no month-end history to score them against"**, matching the sentence above.

Pins updated in 14 test files; `briefFormats.golden.json` regenerated with the
suite's own UPDATE mode, and its diff checked to contain only these sentences.

### 1.1.95 Say it once (2026-10-27)

A pass for text and elements that repeat what is already on screen, or on the page a link goes to
(`bun run audit:near-duplicates -- --copy` over eleven routes, a scan for repeated links and blocks,
and full-page phone captures).

- **The brief.** "Why conditions are Cloudy" states what each side means in its lead and drops the
  table that printed both scores a third time. The "What changed" chips say where a reading came from
  ("from 56", or "No change"), since the ladder beside them prints where it is. The risk-appetite row
  no longer adds "Not counted: −11…": the "What the headline reading leaves out" band says it, and the
  card's strip links it. The area picker's line drops "Pick one." The conditions map keeps its two
  scores: it is the one place each width draws them (`tests/onePlacePerFact.test.tsx`).
- **/signals and /trust link to the brief's "What would change our mind"** instead of drawing
  the same ladders and the same "Pause if / Restart when" (§1.2). /signals' chips print "from" like the
  brief's, and its "Feeds into" links go to the score's own row.
- **/history.** Consecutive weeks that published the same conditions and summary are one card
  ("Weeks of Sep 14 – Sep 21, 2026", `groupPublishedBriefRuns`), with each week still linked under
  it, and a card says its week and conditions once. The body's compare and current-brief links, and
  the "Product writing" link beside the calibration line, went: the page's tabs carry them.
- **/operate.** Each area's conditions print funding pressure first, so areas on the same line read
  the same, and the "Lines set by…" line under each area, which the lines themselves state, went. The
  warnings section renders only in a week that has warnings.
- **Pointers and build notes.** /trust's "Every constant above is read from the scoring engine…" and
  its link to the private repository went; its pointer to /about is the link's own text. /calibration
  drops "Derived from the month-end archive each time this page is built…", /concepts "The people who
  built this page picked these texts…", and /share's PNG gloss.
- **The phone footer** drops its four page columns below `md`, where the tab bar and its More sheet
  list every page.

### 1.1.96 Said the way a colleague would say it (2026-10-28)

A pass over every reader sentence the site renders, and the templates that render in other weeks,
against one test: would a coworker say this out loud in a Monday meeting? "Commit to what protects
income you have; new bets wait for cheaper money." failed it: a hollow "what" for an object, no
"the", and bets doing the waiting.

- **The weekly call** (`buildOperatingStanceLine`), for all five cases: "Protect the revenue you
  already have, and hold off on new bets until money gets cheaper."; "Only say yes to things that
  bring in cash or that a customer is already counting on."; "Go for things that pay off soon and
  that you can undo, and hold off on anything you can't take back."; "Keep growing where demand is
  proven, and agree now on what would make you stop."; "Put more into what's already working, and
  grow where demand is proven." Still no business model or approval process assumed.
- **The area rules** (`boundedDecisionRules.ts`), **the conditions' descriptions and lists**
  (`regimeDescription.ts`, `data/recommendations.ts`), **the positioning line** (`lib/seo.ts`), the
  confidence line, the held-guidance lines, the conditions map's caption (its "Monday operating
  ritual" line went), the spell lengths ("It's been Cloudy for 1 month so far"), the trail, the
  capped-score notes, the reason inputs are left out, /history, /calibration, /about, the runway
  planner's hints and four answer summaries.
- Published weeks keep the words they were published with; only the generators changed.
- Two rewrites first failed `tests/readerClauseShapes.test.tsx` ("…, or what…", "…, or when…") and
  were recast; the degraded-copy rule still finds "can't" in the held and capped lines.

### 1.1.97 Words people search for, and the names they use (2026-10-28)

Titles, navigation and labels in the words a startup leader says or types, from an audit of 14
routes against what they search ("should we hire now", "startup funding market", "when to raise").

- **Navigation.** The groups are This week, **Plan** (was Decide), **History** (was Record) and
  Guides; the shortcuts follow (P, H). /concepts is "Reading list" (was "Product writing"), /share
  "Share and embed" (was "Use it elsewhere"). The pages' h1s follow the group names.
- **Titles and descriptions.** The brief's title leads with "When to Hire, Raise and Spend" before the
  category line, which stays verbatim (`docs/editorial-guardrails.md`); its description opens on
  "Should your startup hire, raise or spend this week?" and keeps the action and its two lines. New
  titles for /signals, /operate, /resources, /calibration ("How often the guidance held up") and the
  scenarios page, and plainer descriptions for /history and /history/compare.
- **The strip's labels.** "Margin" is "Room before a change" (`MARGIN_LABEL`), and the short form
  "3 pts from a change"; "Scored on: The record's inputs" is "Based on: The same data we used for past
  months". Every paste, the email, the slide, the summaries and the published-brief exports read the
  label rather than spelling "Margin:", so they changed with it; the week-41 video was regenerated.
- **Plain labels.** "Affects:" (was "Governs:"), "Scores on this chart", "By year", "How often a close
  call held", "Warned a month ahead", "Typical length", "Changed back within a month", "When to look
  again" (was "Revisit triggers"), the scenario page's "Set the rates", the decision test's examples,
  the month picker's "Show this month", and "Previous month" / "Next month" on the stepper.
- **The curve summary** says "the 2-year rate below the 3-month rate" and "the 10-year rate below the
  2-year rate", not "2Y−3M" and "10Y−2Y" (the naming table's first-use rule), and the last "month-end"
  phrasings in reader text are months.
- The naming table in `lib/report/AGENTS.md` carries the new names.

### 1.1.124 Three plainer names (2026-12-23)

The owner asked which names needed work and took all five suggestions. Two came with their pages (1.1.123 and "Check a
decision"). These are the other three:

- **"Long vs. short rates"**, for "Recession warning gauge". It is the 10-year rate minus the 2-year, and the old name
  promised more than that. In a sentence it is "the gap between long and short rates". The page keeps its address,
  `/signals/yield-curve-flip-watch`, and the API keeps `curveSlope`.
- **"Next change"**, for "Room before a change", where the value names the change: "Cloudy if risk appetite rises 3 pts".
  The Slack post, the emails and the notes that copied "plenty (risk appetite is 3 points away)" now say the same as the
  page. A line that holds only "plenty", "some" or "little" keeps the old label, because "Next change: plenty" says
  nothing: the slide, the image cards, the citation and the monthly summaries.
- **"Worksheets"**, for "More tools" on Guides. `#more-tools` still lands there.

Published briefs keep the words they were published with. Guarded by the naming table in `lib/report/AGENTS.md`,
`tests/briefFormatsPinned.test.ts` and `tests/trustStripAgreement.test.tsx`.

### 1.1.134 What a click will do, said before it (2026-12-30)

The owner asked where the interface leaves a reader unsure what is about to happen, and for the smallest rewording that
settles it. Every control was read against its handler. A label changed before a sentence was added.

- **The Monday email** says it brings alerts and a monthly note, and that you can unsubscribe. The month-end note went to
  every Monday reader and no page, confirmation or policy named it. The confirmation email and page name it now.
- **A stage or runway range travels with a sign-up.** The form says so to a reader who set one, and `/privacy` 2.1 too.
- **Slack and Teams** post a first message as soon as a channel connects. The form says that before the button.
- **"See this week's plan"**, for "Build this week's plan": the page is already written.
- **The share panel's wording choices** are "The CEO", "The finance lead", "The team" and "Anyone". "Share with CEO"
  read as sending something. "Preview in Slack" is gone: nothing had listened to the switch.
- **"Add to Google Calendar"** names the calendar, and repeats every Monday as the line above it says. It made one event.
- **Portfolio triage** said nothing was uploaded, beside the button that uploaded the rows. The page scores them itself
  now, so the promise is true: `lib/report/company/portfolioTriage.ts` runs the evaluator the API route runs. The route
  stays for the SDK. `/privacy` 2.3 says a firm name typed for the downloads still travels in their address.
- **"Ask the brief"** says the question goes into the address.
- **"Clear saved data"**, for "Clear browser data", which is Chrome's name for clearing everything. "Import and
  replace" says what an import does.

Guarded by `tests/app/share/portfolioTriageDisclosure.test.tsx`, `tests/lib/report/company/portfolioTriage.test.ts`,
`tests/app/components/calendarButton.test.ts`, `tests/app/components/home/homeDiscoverability.test.tsx` and
`tests/lib/email/subscriberWeeklyFlag.test.ts`.

### 1.1.135 A company with no figures is not resilient (2026-12-30)

Portfolio triage marked a company listed with no cash, spend, revenue or runway RESILIENT, with "Healthy buffer" beside it.
Nothing about it had been checked. It reads "No figures" now, sits outside the resilient count, and is told what to add. The
API, the SDK and the MCP tool return `NO_FIGURES` and a `noFigures` count.

The same day, a company with no cash or no spend figure, and so no runway, stopped reading RESILIENT too. It reads "Not
enough figures" (`NOT_ENOUGH_FIGURES`) and is told which figure to add. One that has a flag, a runway, or revenue covering
its spend keeps its score. Guarded by `tests/lib/shippedCapabilities.test.ts`.

### 1.1.136 Portfolio triage reads spreadsheet numbers, and no cash is critical (2026-12-30)

"18,000,000" was split at its commas and scored on the pieces, and "$18M" was skipped. The triage reads quoted and tabbed
rows, dollar signs, and k, M and B now. A row it can't read for certain is left out of the scores and named on the page and
in both downloads, with the reason. It never scores a guess.

A company with $0 in cash that spends more than it earns came out RESILIENT, because the shared runway code reads a zero as
an empty box. It is CRITICAL with a runway of 0 on the page, in the downloads, the API and the MCP tool. The shared code is
unchanged. Guarded by `tests/lib/report/company/portfolioTriage.test.ts` and `tests/lib/shippedCapabilities.test.ts`.

### 1.1.137 Portfolio triage goes by its header (2026-12-30)

The header row was skipped and the columns read in one fixed order, so cash and spend that were swapped got scored swapped.
A header is read now, with the usual names for each column, in any order. A column it can't place is named on the page.
"Burn" is never read as spend, since it can be counted before or after revenue. Without a header the order is the same.

"B2B SaaS" and "Series A" are read as the keys they stand for. An unknown sector or stage, and a row with no company name,
are named instead of dropped. Two rows with one company name no longer leave an old row behind on a second run. Guarded by
`tests/lib/report/company/portfolioTriage.test.ts`.

### 1.1.138 The plan check holds a new cost when there's no cash (2026-12-30)

Zero cash was read as cash not given. A company with nothing in the bank that spends more than it earns was told in Sunny
conditions that a hire "fits this week", and was asked to add its cash. A new cost is now a hold for that company in any
conditions, with or without an amount, and the answer says there's no cash to pay for it. Zero months of runway with no
cash figure reads the same way.

Cuts, sales and a discount for a year paid up front are graded as before, and so is a company whose revenue covers its
spending. The rule is in `gradeDecision`, so "Check a decision" and the three agent tools that take figures share it.
Guarded by `tests/lib/decisionShield.test.ts` and `tests/lib/agent/planCheck.test.ts`.

### 1.1.139 The decision box takes $0 in cash (2026-12-30)

1.1.138 holds a new cost when there's no cash, but the box refused a typed 0 and kept the answer worked out from the last
figure. It takes 0 now. The runway planner still asks for an amount. Guarded by `tests/app/components/decisionBoxZeroCash.test.tsx`.

### 1.1.140 A page reloads itself when a release takes its script away (2026-12-30)

A page asks for some scripts by a name that changes when they do, and only the current release's files are served. For about
a minute while a release spread, a page could ask for one the server didn't have, and the whole page became "This page did
not load". "Try again" couldn't fix that, since a failed script stays failed until the page is loaded again. The page reloads
itself now, up to five times in 65 seconds, and says why. After that, or offline, the old message shows, with a button that
reloads. Guarded by `tests/lib/runtime/missingScript.test.ts`.

### 1.1.141 "Clear saved data" clears it all, and an example stays in the planner (2026-12-30)

"Clear saved data" left the stage, runway range and picked decision, which are cookies, and the watched decisions and draft
lines, which weren't in the storage list. It clears all of them now, names what goes before the second press, and has a
"Keep it" beside it. A choice to turn measurement off stays, and `/privacy` says so. Exports carry the watched decisions and
draft lines too. Guarded by `tests/app/components/localDataControls.test.ts`.

"Try an example" in the runway planner saved the example's stage as the reader's own, which changed the guidance on every
page, and "Clear these figures" left it there. An example opens the way a plan from a link does: nothing is saved, and
"Clear the example" puts the reader's own figures and stage back. Guarded by `tests/app/operate/runwayPlannerPanel.test.tsx`.

### 1.1.142 The reload covers the header and footer too (2026-12-30)

1.1.140 reloaded a page only when the page's own script was missing. When the missing one belonged to the header, the footer
or anything else in `app/layout.tsx`, the framework's own "This page couldn't load" took over, seen on `/privacy` a few
seconds after a release. `app/global-error.tsx` draws the same message as `app/error.tsx` and reloads the same way.
Guarded by `tests/app/globalError.test.tsx`.
