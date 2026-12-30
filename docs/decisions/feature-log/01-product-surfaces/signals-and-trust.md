<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: signals, trust, resolve and about

`/signals`, `/trust`, `/resolve` and `/about`: where the numbers come from and whether to believe them.

### 1.1.8 The base rate is named as the series that is read (2026-09-06)
`getBaseRate` falls through to the one-month bill on every render — nothing populates
`fedFunds` — and 2026-09-03 already fixed the provenance half of this (the phantom DFF endpoint
went, and `TREASURY_SOURCE_LABEL` now names the four series actually fetched). Two surfaces still
called the reading "the Fed rate":

- `buildSensorBullets` in `lib/decisionShield.ts` produced "The Fed rate is 5.20%…", and
  `buildShareText` copies those bullets verbatim into the block operators paste into a thread or a
  board doc, so the misnaming travelled past the screen it was written on.
- `buildRegimeInputs` labelled the input "Policy base rate (1M)" — a policy-rate claim that then
  admitted in parentheses it had read a bill.

`BASE_RATE_SOURCE_LABELS` (`lib/report/regimeDescription.ts`, moved from the engine core with the rest of the engine's copy) is now the one place that names the reading,
and both surfaces use it: "The 1-month Treasury bill is 5.20%…". The `FED` entry exists so that
wiring DFF renames the surface rather than leaving it wrong in the other direction.
**Wiring DFF is deliberately not done here** — `treasury/treasuryClient.ts` says that is a live
change to the published call and belongs to whoever owns it; naming what is read is not.
Covered by `tests/baseRateNaming.test.ts`. Entries already written into
`data/posture_archive_index.json` keep the old label: the archive is never edited after
publication, so a past call reads the way it did when it was made.

### 1.1.34 One trust line per report route, drawn in the intro (2026-10-05)

`/operate`, `/signals` and `/trust` printed the sources and the record date twice: beside the status
word in the intro ("All sources live • As of Oct 2"), and again in the `TrustStrip` a row below (DD-040).

- `ReportShellModel.trust.strip` hands the shell the route's strip. `CommandCenterNavBlock` draws it
  under the h1, in place of the intro's own sources-and-date line, which keeps only the status word
  (and the offline badge when one applies). A route that passes a strip renders no copy in its body.
- On a phone those routes hide the intro's summary sentence. The bottom bar names the page, and the
  strip is the line a reader needs before the first task block.
- Routes without a strip (`/resolve`, `/history`, `/share`) keep the intro line as it was.
- `/trust` keeps `#trust-snapshot` ("System status"), which the rail and search link to. It now holds
  the caveat directly under the strip.
- `/signals` sections are divided. `SignalsEvidenceBody` returned a fragment, but `Children.toArray`
  treats a component's output as one child, so the shell gave all four sections one row with no rule
  or padding between them. `signalsEvidenceSections()` returns a keyed array the page spreads into the
  shell.

### 1.1.45 Resolve answers, and Evidence's questions carry their answers (2026-10-07)

A screenshot review of `/resolve` and `/signals` in both themes, returning reader, phone and desktop.

- **`/resolve` answers before the click.** The intro promises "one yes-or-no answer per open
  decision" and the list printed eleven questions with a sentence of enduring advice each. Every
  decision answer now carries its lead area's standing (the first area it maps, the one whose rule
  its page's card prints) as a stamp: "Pause line crossed" in the caution ink, or "4 pts from its
  pause line" (`describeAnswerStanding` in `lib/report/answerStanding.ts`, over
  `describeAreaPauseStatus`). The rows are `buildHomeAreaRows`, fed from the snapshot the page
  already loads exactly as `app/page.tsx` feeds the homepage's "What are you deciding?" choices,
  so the two print the same words. Climate answers ("Startup funding climate this week", "Is it
  risk-on or risk-off…") carry the week's weather word in the regime ink; the explanation ("How to
  brief executives…") carries nothing. The count sits over the list ("Pause lines crossed in 4 of 5
  areas this week.", `describePauseLineCount`). No reader calibration is applied: the answer page
  a row opens reads the published lines too, so a row and its page agree; a reader with a stage
  cookie can see a different distance on `/`, which is scaled to them.
- **Stamps are sharp** (§XIV): `rounded-sm`, a column of their own from `sm`, under the title on a
  phone.
- **The browse disclosure is a row.** It was a `weather-surface` whose padding the report row
  zeroes, so the closed state drew a 16px-radius bar with its text against the border. It is a
  native `<details>` under `weather-auto-chevron`, ruled off like `/signals`' instruments. The two
  chip-boxed links under the list (SaaS valuation context, historical comparison) are inline links.
- **`/signals` "Deeper evidence" answers in its summaries** (§XII): rates ("1-month rate 4.05%, up
  from 3.85% on Aug 31"), inversion ("Yes: 2Y−3M below zero in 6 of 12 months, 10Y−2Y in none"),
  score trends ("Funding pressure down 27 to 63, risk appetite down 6 to 56 (12 month-ends to Aug
  2026)"), the lines in force, the change count of the month-by-month timeline, the reference
  cycle (unchanged), and the zero-rate habit areas. Builders in
  `lib/report/evidenceInstrumentSummaries.ts`; where a panel computes the value (the sparkline
  window, the runs of conditions) the panel and the summary call the same function (§XV). The
  rates panel's "Latest" line named this week's date over charts that end at the last month-end
  and printed no rate; it prints this week's four rates and says the charts are month-ends. The
  line-settings question says "conditions" instead of the retired "the call". The rows drop their
  side inset on a phone so the questions align with the section title.
- **"What changed"**: the short-term rate's "Why it matters" was a bare dash in the unfiltered
  table; it carries the sentence the Inflation filter already had. The focus filters were checked
  and kept: each shows a different subset of the four rows with its own notes and follow-up links.
- **"What would change our mind"**: each score ladder is capped at 28rem, the wide track its
  labels are laid out for (§XVII, §XVIII); the two had stretched to about 620px each on a desktop.
- Seen, not changed: `ScoreCell` prints the short-term rate as "4.0%" beside the chip's "4.05%"
  (and the gauge "0.5pp" beside "0.47pp") — one figure at two precisions in one row, in a shared
  primitive the answer pages also draw. The timeline's "Current: Aug 2026" names the last month-end
  on a live October reading.
- Tests: `tests/resolveAnswerStanding.test.tsx`, `tests/evidenceInstrumentSummaries.test.ts`,
  `tests/signalsPageFold.test.tsx` (renamed question pinned on purpose; every answer checked against
  its opened panel; the base-rate note; the ladder cap).

### 1.1.48 `/trust` leads with its sources; `/share` shows what it hands over (2026-10-07)

A screenshot review found both pages describing the thing a reader came for instead of showing it.

**`/trust`.** The page's open content was the thresholds essay ("Why it works", the editor's
healthcare background) and a blank five-prompt form that read as unfinished, while the sources —
the rail's second entry, and what the page exists to check — sat folded at the foot under
"Detailed verification & sources" as two timestamps. The per-source health rows
(`reportData.sourceHealth`) were built for every reading and drawn nowhere but as the strip's count.

- **Source board, open, under "How the scores are built"** (`app/trust/sourceBoard.tsx`). One row
  per source — Treasury, Market stress, Inflation, Labor, Startup/private markets — with its state
  in the strip's words (Live, Current, Cached copy, Stale · 2mo old, Not confirmed), its cadence
  and when it last answered (UTC), then the two source links. `buildSourceBoardRows`
  (`lib/report/sourceHealth.ts`) judges "as intended" with the predicate `buildDegradedSourceRows`
  uses, so the board and the strip's "All sources live" / "Partly cached" count the same rows.
  Raw fallback reasons stay off the board: they are diagnostic strings, some naming series ids.
  `#source-board` is unchanged (`DATA_CURRENCY_ACTION_HREF` points at it).
- **The rest of the verification stays folded on a healthy week**, under "Citation, limits and
  revisit triggers" (citation, limits, calibration link, warnings, snippet). The `?sources=1` key
  still opens it, so shared links keep working.
- **The method is on `/about` since 2026-10-09** (`app/about/methodSection.tsx`); `/trust` ends on a
  one-line link to it. Its worked example stays open; the three definitions with the essay, and the
  blank form, are native `<details>`. `#template` is on the form's own `<details>`, so `/template`
  lands on it and the shell's anchor handler opens it.
- **Rail in page order** (§XI): status, formula, sources, the four folded sections.
- This opens a source board, which §XII lists among things to collapse. On `/trust` the check is
  the page's job, so the compact board is its content; the detail behind it is what folds.
  Recorded in §XII.
- Desktop 3,622 → 2,547px, phone 4,983 → 3,491px (same day's data, returning reader).
- Tests: `tests/trustSourceBoard.test.tsx` (board open after the formula and before anything
  folded, every source drawn, rail in page order, method and form folded, `#template` on the
  form's disclosure), `tests/sourceHealth.test.ts` (board rows and the strip agree).

**`/share`.**

- **Chat formats are drawn as the channel shows them.** The Slack post previewed as raw markup
  in monospace. `parseSlackMrkdwn` (`lib/export/slackMrkdwn.ts`) reads the subset the chat formats
  write (`*bold*`, `_italic_`, `>` quote lines, bare http(s) URLs) into data, and `ChatPreview`
  (`app/share/chatPreview.tsx`) builds React nodes from it: bold, one quote bar per quoted run,
  links. Nothing is injected as HTML; unrecognised text stays text. When the drawing differs from
  the text, "Show the text that copies" holds the exact text. Per format (`preview: "chat"`): the
  Slack post, full brief and standup line draw as chat. The meeting pack, agenda, slide text,
  email, investor update, portfolio note, citation and ticket keep the plain preview
  (`BriefPreview`), because there the text is the artifact. The copy button copies the same
  text; `tests/briefFormatsPinned.test.ts` is unchanged.
- **The images are shown.** "Files and images for a deck or a thread" was four cards that
  described a slide and a card and showed neither. The PPTX, PDF and SVG draw one slide from one
  payload (`lib/export/boardSlideDeck.ts`), so they are one card with the slide's picture
  (`/api/image/slide?stage=seed`) and three captioned files; the brief card shows
  `/api/image/brief`. This reverses the component's "deliberately links rather than thumbnails"
  on cost grounds that no longer hold: two pictures, not four; both routes answer with
  `s-maxage=3600`; both load lazily below the copy formats. `next/image` with `unoptimized` (the
  worker's `/_vinext/image` resizes static assets only) sets the size attributes, lazy loading
  and async decoding; a scrolled capture measured CLS 0 at 430px and 1280px. From `sm` both
  pictures sit in a 3:2 frame so the cards' titles align; the slide letterboxes rather than crops.
- **This week's readings** above the picker were 12px across the 72rem column (~150 characters a
  line). They are `text-fluid-xs` (the §VI floor for explanatory text) capped at 48rem.
- Seen, not changed: the seed-stage slide prints a stage-specific action and a "Conditions change
  if" line ("Risk appetite rises above 50 … Conditions then turn Cloudy") that differs from the
  Slack post's on the same page, now that both are visible together. The slide payload comes from
  `lib/export/exportSnapshot.ts`; whether the two should agree is for that module's owner.
- Tests: `tests/slackMrkdwn.test.ts`, `tests/sharePageCurrentBrief.test.tsx` (chat drawing and
  raw text, per-format preview choice, markup-looking text stays escaped, two sized lazy images).

### 1.1.78 Whether is free (2026-10-14)

The paid tier is gone. Pro and Team were never on sale (`PAID_PLANS_ON_SALE` was false), nothing
under `app/` called checkout, the gate in front of the runway planner passed everything through,
and the intent capture recorded two events from one visitor between 2026-08-21 and 2026-10-14, none
from `/pricing`. What the paid plans offered (several sets of plan lines, decision memory across
devices, lines a team shares) would have needed accounts, which Whether does not have.

- **Removed:** `/pricing` and its `Product` markup, the four `/api/billing/*` routes, the Stripe
  client, the entitlement store and token, the gate and its hook, and the premium-intent capture
  (`/api/telemetry/premium-funnel`, its KV log, the click tracker in the root layout, and the
  `data-premium-*` tags on the share and export controls). `/operate/financial` renders the runway
  planner directly.
- **Redirect:** `/pricing` 308s to `/about` (`next.config.js`, `tests/redirectResolution.test.ts`)
  and is a retired sitemap path. The header, footer, mobile sheet, palette and `/llms.txt` read the
  utility links, so dropping Pricing there removes it from all of them.
- **What the product says about cost:** "Whether is free." on `/about`, in the README, on
  `/api-docs`, in `/llms.txt` and in the API reference. `/privacy` drops the payment section
  (2.3–2.7 renumber to 2.2–2.6) and names Cloudflare as the only service that receives anything
  about a reader; the terms drop "paid plans" from section 7.
- `lib/activationFunnel.ts` stays: it measures whether a reader comes back, not whether one pays.

### 1.1.82 The plain-language derivation folds on a stable week (2026-10-21)

Measured at 430×932 against the dev build: `#formula-reference` was 37% of `/trust`
(1,294px of 3,508px), and its "In plain language" tier alone was 667px — the method
ahead of the source board a scanner comes to check, DD-040's open item since
2026-10-05.

- **The ladders stay open.** They are the reading, not the method: the two scores
  against their lines, in the one drawing every other route uses.
- **The tier folds on a stable week** (`!isFallback && warnings.length === 0`, the
  same condition that folds "Limits" below it) behind `UrlDetails queryKey="derivation"`
  in the same chevron register as "Show the exact arithmetic"; `?derivation=1` opens
  it (§XII). A degraded week renders it open — a reader distrusting the data meets the
  derivation unprompted. The summary names what is behind it: "In plain language —
  what each score reads, and how the pair sets the conditions".
- **Still server-rendered inside `<details>`**, so a search engine and find-in-page
  both reach it. `#formula-reference` and every link into the section are unchanged;
  the tier has no inbound anchors of its own.
- Test: `tests/formulaReferenceFold.test.tsx`.

### 1.2 Evidence report (/signals)
The evidence report is the appendix behind the weekly brief. Since 2026-10-27 it has two sections,
in the order a reader asks:

- **What changed.** One table of every signal: where it came from, where it sits against its line,
  and why it matters. Since 2026-11-06 the move sits under the signal it belongs to ("Signal and
  move · since Oct 26") rather than in a "Since" column of its own (§1.1.105). Since 2026-11-03 a row no longer says "Moves first" (risk appetite, the curve)
  or "Confirms later" (funding pressure): the premise test found both scores track deal count most
  closely in the same quarter and the next, falling off together (`docs/research/premise-test-results.md`,
  "Lead and lag"), so neither label was supported. The focus filters narrow it and travel in the URL. Under the table, a link to
  the brief's "What would change our mind": the two score ladders with their Pause if and
  Restart when lines were this page's second section until 2026-10-27, the brief's section drawn again.
- **Deeper evidence.** Seven instruments, each a closed disclosure titled with its question: What are
  interest rates doing? · Has the yield curve inverted in the last year? · How have the two scores
  moved this year? · What would conditions be with different lines? · What did the brief say in an
  earlier month? · Which past cycle looks most like this one? · Which habits from the zero-rate
  years still shape your company? Since 2026-10-07 each summary carries its answer after the
  question (§1.1.45).

The page used to open on "What this means now", the brief's call restated under the shell's own
stamp, and the charts disclosure opened by default: about 2,000px of charts before the other five
instruments. The call stays on the brief. Links that targeted `#decision-summary` (search, and the
month picker's "Back to this week") land on `#what-changed`. `?advanced=1` still opens the month
picker, `?fossil=1` the fossil record, and threshold parameters the line settings.

The inversion preview shows a labeled zero line, time anchors, direct end labels, and visible
breaks when monthly spread reads are missing. The deeper yield-curve diagnostics now direct-label multi-series lines, preserve gaps
instead of connecting through missing data, and encode scatterplot recency through a chronological
path plus a highlighted latest point.

### 1.5.1 About and identity framing (`/about`)
The About page is where the product says what it claims. Since 2026-10-01 it carries, in order:
- **What is new here**: two claims and no more — lines decided before they are needed (each area's
  action, pause line and restart line, set apart), and a record that grades itself (`/history` track
  record, `/calibration`). It says the inputs are not new.
- **Where it fits, and where it does not**: a cadence sentence derived from the archive
  (`describeRecordCadence` over `buildTrackRecord`: conditions changed, and months a pause or resume
  line was crossed, `lineCrossingMonths`), then the decisions it fits (multi-quarter commitments,
  plans a group approves once, venture-backed U.S. companies with one to two years of runway) and
  the ones it does not (single decisions, under six months of runway, funding that does not follow
  U.S. rates, what to build).
- **Who writes it**, with the method's healthcare origin attributed to the editor and linked.
- **What it is built from**, naming only what enters the two scores; inflation and unemployment are
  stated as tracked but unscored.

### 1.6 Trust hub (/trust) and formula reference
`/trust` is the canonical trust-audit hub linked from the Weekly Brief. Its intro carries the trust
strip (record date, sources, confidence, and whether the guidance could change next week). The page
then runs, in order (`app/trust/page.tsx`, §1.1.48): System status (`#trust-snapshot`: the U.S.
baseline the brief starts from and the use boundary), the pipeline's run history when one is
configured, How the scores are built (`#formula-reference`), the source board (`#source-board`),
then the citation, confidence limits, confidence record, revisit triggers and meeting snippet, and
last the thresholds method. Those five sections fold under "Citation, limits and revisit triggers"
on a week with live data and no warning, and are open otherwise. The legacy `/sources` and
`/confidence` entry URLs redirect at the routing layer to `#source-board` and
`#confidence-limits` instead of acting as parallel trust pages. The live weekly call stays on `/`.

`/methodology` now permanently redirects to `/trust#formula-reference`, which documents the sensor methodology and the public data sources used in the report (FRED Treasury series, FRED CPI, FRED labor, FRED credit spreads, FRED VIX, and Chicago Fed NFCI).

The methodology reference also now clarifies scope: the two scores are built from Treasury rates (the one-month bill and the 10Y−2Y slope) with capped stress adjustments (high-yield spread, Chicago Fed index, VIX, venture pace, layoffs). CPI, unemployment and the BBB spread feed the separate policy assessment, not the scores or the conditions. The operating outputs are a translation layer rather than a claim of bespoke precision.
Failure-mode diagnostics are now handled through the Trust and Planning workflows rather than as a standalone indexable library. Planning now exposes compact false-signal checks before guardrail approval so operators can pressure-test the weekly plan without leaving the core loop.

### 1.1.123 One page for why the guidance reads as it does (2026-12-23)

The owner picked this with 1.1.122, and the name with it. "Why it changed" (`/signals`) and "Can I trust this?"
(`/trust`) explained the same two scores from two ends, so a reader checking one number went back and forth. `/signals` is
"Why this guidance?" now, in the order a reader asks:

- **What changed**, as before, linking to the map for where the scores sit.
- **How are the scores worked out?** The answer, then two folds: this week's scores input by input, and the method (four
  steps, the exact arithmetic, the split at every month-end). It was three folds under an open drawing.
- **Is the data current?** and **What would make this guidance wrong?**, open. A past month leaves both out: today's feeds
  say nothing about it.
- **Try it yourself.** Two closed questions, other lines or inputs and an earlier month. There were seven.
- The data jobs' last runs fold at the foot.

`/trust` redirects here with its query, and every section kept its id, so an old link lands where it did. `/trust/inputs`
stays.

What it costs: the rate charts, the yield curve's year, the two scores' year, the nearest past cycle, the zero-rate habits
and the revisit checklist are gone. The gauge's page draws the curve and `/history` has both scores since 1990. The
one-line verdict that opened `/trust` ("Mostly: …") is gone too; it is still in `/brief.md`.

An area's badge says "On hold", "Close to pausing" or "Clear" wherever it is drawn. Guides printed "A common move from
pausing" (`describeAreaPauseStatus`).

Guarded by `tests/signalsPageFold.test.tsx`, `tests/trustSourceBoard.test.tsx` and `tests/redirectResolution.test.ts`.

### 1.1.132 What startups are raising, beside the guidance (2026-12-30)

The fundraising guidance comes from interest rates and market data, and a founder deciding whether to raise also wants to
know whether anyone is. The owner asked for it after a comparison with competing products.

"Are startups raising money right now?" is on `/signals`, after how the scores are worked out, and on "Should startups raise
now or wait?", under the answer. It compares the latest quarter with the same one a year earlier: how many young tech and
biotech companies told the SEC they had raised $1 million or more, the median, and four sizes.

- **Whose figures.** The SEC's Form D data sets, which may be copied and passed on without permission. PitchBook's report
  bars reproduction without written permission, Carta's says "Reproduction prohibited", and Crunchbase's terms allow only
  small excerpts for commentary.
- **What they can't say.** A filing has no round name, valuation or investor, so there is no seed, Series A or down round
  here. Most venture rounds are never filed, so the page gives a change from a year ago and never the size of the market.
- **Who is counted** (`summarizeQuarter`, `lib/marketData/secFormD.ts`). New notices, not amendments or mergers, from
  corporations five years old or younger in the form's computer, telecommunications, other technology and biotechnology
  groups. One company counts once a quarter.
- **How it stays current.** The daily run asks the SEC for a file only while a finished quarter is missing, reads two a night
  and keeps five (`refreshStartupRaises`). A file laid out another way is reported to the owner and never published. The
  page says so when a quarter is more than 45 days late, and prints nothing until it has both quarters.

Neither score uses it. The six hand-updated startup inputs stay as they were.

Guarded by `tests/lib/marketData/startupRaises.test.ts`, `tests/app/components/startupRaises.test.tsx` and
`tests/app/signals/startupRaisesPlacement.test.tsx`.
