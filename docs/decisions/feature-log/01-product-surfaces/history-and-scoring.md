<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: history, the record and how weeks are scored

`/history`, `/calibration` and `/brief/[week]`, what a week is compared with, and what the scores are made from.

### 1.1.3 Board Governance Annex export (2026-08-29)
The `/history` page now includes an `ExportBoardAnnexButton`
(`app/components/history/ExportBoardAnnexButton.tsx`) in the header action bar. One click compiles
multi-quarter regime history and bounded decisions into an auditable Markdown memo suitable for
board packets and governance documentation. Also available via `Cmd+K → Export Board Governance Annex`.

### 1.1.24 The confidence record stopped bundling the archive (2026-09-23)

`lib/report/confidenceCalibration.ts` imported the 5MB `data/summary_archive.json` to read five fields
from 176 monthly rows. The bundler inlined it as a 4.3MB chunk on `/trust`, `/history` and
`/calibration`, compiled and validated on every fresh Worker instance; those were the three slowest
pages in the 30-day real-user timings. It reads `data/confidence_record_months.json` (13KB) now,
written with the archive by `lib/summary/regimeArchiveFiles.ts` (every generator and `bun run archive:index`), and
`tests/confidenceCalibration.test.ts` fails if the extract and the archive disagree. The chunk is 17KB;
cold module evaluation measured 33ms against 1.6ms on a workstation. This undid a regression of the
rule `generatePostureArchiveIndex.ts` already stated: the full archive stays out of route bundles.

Found in the same production tail: `/comps` logged "a stalled HTTP response was canceled to prevent
deadlock" on every request where the quote source declined, because `lib/saasMultiples.ts` returned
early without reading the refused responses' bodies while fetching the basket in parallel. They are
released now.

### 1.1.24b The confidence record grades the recent year (2026-09-25)

The calibration study's table is a whole-archive average, and nothing said whether it still
described the current year — a finding from 2012–2024 wearing a 2026 date would read the same.
`lib/report/calibrationDrift.ts` now grades the most recent twelve month-end readings from the
same extract, per band: did readings at that distance still hold more often than the percent
publishes for it? A rate-delta comparison against the historical baseline was built first and
rejected: eleven graded readings make a five-point threshold flag a two-reading band, which is
noise promoted to a claim. The published check is a direction, not a threshold. "Stable" and
"drifting" render one sentence in `ConfidenceRecordBody` (shared by `/calibration` and
`/history`, so the two cannot say different things); "unmeasured" renders nothing — a year too
thin to grade is a gap, not a guess. `tests/calibrationDrift.test.ts` pins the real archive's
current "stable" verdict, so the sentence and the data fail together.

### 1.1.26 Every comparison names what it is against (2026-09-29)

§1.1.25 found that "last week" is the previous Time Machine snapshot, which is the last month-end. The
weekly comparison itself is a product call and is unchanged; what changed is that no surface calls it a
week any more.

- **The loader records the date.** `ReportDynamics.comparedWith` is `{ recordDate, label }`, set in
  `reportDataLoader.ts` from `previousSnapshot.record_date` by `buildComparedWith`
  (`lib/report/comparisonBasis.ts`). The label is "Aug 31", with the year when the earlier reading is from
  another calendar year ("Dec 31, 2025"), so a January read never prints a date that reads as this year's.
  It is absent when there was no comparison, and where a source did not say which reading it compared with.
- **One function names it.** `comparisonBasis(comparedWith)` returns the phrase each place needs: the
  column head ("Aug 31 → this week"), "since Aug 31", "vs Aug 31", "on Aug 31". Given no date it returns
  the wording each surface always had, so a source that cannot name its reading does not invent one. The
  date rides on `PreviousReading` (`previousScoresFromDynamics`, `lib/export/scoreReference.ts`), the one
  object every export and page already receives its earlier scores in.
- **Where it prints.** The homepage table's column head, caption, the sentence over it ("The scores moved
  toward tighter money since Aug 31.") and both ladders' hollow dot; `/signals` (table head, each row's move,
  score cells, call-line ladders); `/trust` ladders; `/share`, Slack and every paste ("… · 14 pts above ·
  was 63 on Aug 31 · restart line 66 (24 pts away)"), the "• vs Aug 31: worse" direction line and the
  Room to move line; the `/api/posture/current` summary; the agent payload's `decision_delta`
  (`compared_with: { record_date, label }` beside `from` and `delta`, and a summary that says "since Aug 31");
  the home brief's own labels (posture delta, indicator deltas, net delta, and the weekly-movement sentence the
  published-brief record freezes).
- **The brief card has the earlier reading back.** `pause line 76 · 14 pts above · was 63 on Aug 31` is
  one row at the card's 24px type; `tests/briefImageRoute.test.ts` holds the longest dated detail line
  ("Dec 31, 2025") to one row, because a wrapped row is a fourth line and the 800px budget (769px with
  three) has no room for one.
- **A date reads as a date.** In text the earlier reading is "was 63 on Aug 31" rather than "aug 31 63",
  which reads as two numbers. A ladder's hollow-dot caption gained a colon for the same reason ("Aug 31: 63";
  "Last week: 63" undated; "Period B: 61" on `/history/compare`).

Deliberately not renamed: "last week's plan", "last week's approvals" and the like, which are about the
plan the reader is running rather than a comparison; the two market inputs' "vs last week", which move
against their own previous observation; and the published archive's "vs prior week" on `/brief/[week]`,
which prints deltas frozen into append-only records that do not say what they were measured against. The
follow-up for that is to freeze `comparedWith` into newly published records.

**Found, not changed: Room to move's move is zero on any week that crossed no line.**
`buildHomeBriefModel` builds the previous assessment behind `weeklyLeadershipSummary` only when a regime
alert exists, which needs a regime change or a crossed line. With the same movement (funding pressure +12,
risk appetite −6) it reports −8, "More defensive since Aug 31.", and `steadyWeek: false` when a line was
crossed, and `0`, "The guidance is holding where it was on Aug 31.", `steadyWeek: true` when none was, so the
exports' "Room to move … · vs Aug 31: no change" can be printed over a week the scores moved. The
guidance is the same on that week, which is what the sentence claims; the number is the open question.
Building the previous assessment from the dynamics whenever a comparison exists would change `steadyWeek`,
and with it the quiet-day line, so it is recorded here and not changed. (Changed 2026-10-07, §1.1.52: the
move is measured whenever a comparison exists, and "nothing changed" lines no longer read it.)

### 1.1.27 Say what moved the score (2026-09-29)

The page said funding pressure went from 63 to 90 and never said which inputs account for the 27.

**Found: the two readings are not built from the same inputs.** `reportDataLoader.ts` scores the earlier
reading with `evaluateRegime(previousSnapshot, thresholds)`, which is rates alone: no market series and no
rate-speed history. Today's reading carries both. On the Sep 25 read the earlier scores are 63 and 56; today's
inputs score 90 and 54 from rates alone, 90 and 54 with the rate-speed history (its term is 0), and 90 and 43
in full. So funding pressure's +27 is all interest rates, and risk appetite's −13 is −2 from the yield curve
and −11 from the startup-market inputs (the VC funding slowdown and tech layoff pressure), which the Aug 31
score was never built from. The risk-appetite "pause line crossed" (43 against 44) is caused entirely by
those inputs. The Time Machine's monthly walk is not like-for-like either: it scores months with volatility
and rate speed but no other market series (`buildThreadedRegimeWalk`).

**What ships.** `ReportDynamics.movement` says what each score's move is made of, built by
`explainScoreMovement` (`lib/report/scoreMovement.ts`), which scores today's inputs in stages through the
engine itself (the loader's `evaluateRegime`, not a second copy of its arithmetic): rates alone, with the
rate-speed history, with the market inputs except volatility, and in full. The parts are the differences
between stages, so they add up to the move exactly (every stage's score is a whole number):

| Score | Parts, in the order they are named |
| --- | --- |
| Funding pressure | interest rates · the recent pace of rate rises · credit-market and financial-conditions stress |
| Risk appetite | the yield curve · startup-market inputs · stock-market volatility |

Startup inputs count as if volatility were absent, and volatility for what it adds on top, because the
volatility veto caps the score and the two do not add on their own
(`tests/scoreMovement.test.ts` holds it). Nothing is printed unless the stages rebuild the score the page
shows, so a replay or a stored snapshot the loader cannot rebuild carries no split instead of one that does
not add up (`tests/comparisonBasis.test.ts` holds the sum against the real loader).

**Where it prints.** Under each score on the homepage table ("What moved it: -2 from the yield curve and -11
from startup-market inputs. The Aug 31 score was built from interest rates alone."), under the move on
`/signals`, and as one line under the two readings in every paste: `What moved the scores since Aug 31:
funding pressure +27 (all from interest rates); risk appetite -13 (-2 from the yield curve and -11 from
startup-market inputs). The Aug 31 scores were built from interest rates alone.` (`/share`, Slack, the board
and issue-tracker forms). The caveat sentence is the point of stating the split: a −11 that is an input the
earlier score never had is not the market moving, and a reader told only the total takes it for that. It is
left off when every part is rates or the curve. Not on the brief card, which is at 769px of its 800 with three
lines to a reading, so a fourth line in each would run off the bottom (`lib/image/briefImageTemplate.tsx`).

**Found, not changed: the earlier reading is scored without the inputs today's has.** Making the comparison
like-for-like means scoring the earlier reading with the market series as they stood on its date
(`alignMacroSeriesToAsOf` exists for replays) or leaving the inputs out of the delta. Either changes every
published delta, the regime alert, and comparability with the archive, so it is a product call and is
recorded here, with the real numbers, rather than made.

### 1.1.38 A published week opens on the brief's card (2026-10-06)

Every shared paste links to `/brief/[week]`, so the record is the page a stranger cites. It opened on
a panel of tags (conditions, confidence, "Permanent Record") above a generic title, with the call as
body text, then gave the action and its two lines a section each. A screenshot of a cited week looked
like nothing the reader had seen on Monday.

- **The card.** The record opens on `DecisionHero`: the week's stamp, its title as `question`, the
  call, then Do now (when it differs from the call), Pause if and Conditions change if as `lines`.
  `captionDetail` puts the week and the confidence in the card's own caption, so a crop carries its
  date; there is no trust strip, because the record is not live.
- **Corrections ride inside it.** A record's correction prints as the card's detail, under the lines
  it corrects, so a crop cannot carry an uncorrected line without its note. The Slack and email
  texts carry the correction on their own.
- **One statement each.** "What changed this week" carries only the delta; the separate Do now line
  and the flip-watch section are gone, since the card states both. The share panel is titled for the
  record's week ("Share the week of Jul 30, 2026"), not "this week's guidance".
- Tests: `tests/publishedBriefPageOrder.test.tsx` (the card, one `h1`, one call-change label, the
  correction inside the card).

### 1.1.39 `/history` answers its two questions in order (2026-10-06)

The page summary names two jobs: look up what the guidance said in any past month, and how it held
up. The sections ran in neither order. The published weeks, the record a reader cites, sat fifth,
under a phase map that was the tallest block on the page. "Conditions by year" was a section of its
own near the foot, ten screens from the strip that draws the same months.

- **What the guidance said.** The month strip, with each closed year's link under it, then the
  published weeks.
- **How it held up.** The track record tiles with the confidence record, then the grading table
  ("How the record held up"), which used to sit two sections away. The grading table stays open: it
  lists the changes nothing signaled, and that is its point.
- **The mechanism, folded.** The phase map is a closed disclosure whose summary is its heading, so
  the outline and the rail still name it. `?map=1` opens it, and so does a window link (`?span=`),
  which lands on the chart it changed. Monthly readings and the explorer stay folded.
- Measured: 3,964 → 3,160 px desktop, about 6,160 → 4,990 px phone. Tests:
  `tests/recordRoutesReadingOrder.test.tsx`.

### 1.1.51 Two owner calls: replays judged on their own inputs; "this week" against last week (2026-10-07)

The sweeps in §1.1.49–§1.1.50 left two decisions open. Both are decided here.

- **Replayed months are judged on the inputs the archive carries.** The archive has no credit-spread,
  inflation or unemployment history for most months, so the policy layer held every replayed month for
  missing inputs while `/history`'s strip showed that month's conditions unheld. The replay walk now
  passes `inputsNotOnRecord` (`buildReplayContext`, `lib/timeMachine/regimeReplay.ts`, worked out per
  step from what the step carries): those inputs still score 0 in the policy composites but no longer
  count toward the missing-input hold. A live read whose feeds are absent or answer with no value is
  still held — that is a feed failure, not an archive gap. `ENGINE_VERSION` is unchanged: with the
  option omitted the scorer answers the same. Of 176 replayed months, 154 now print their conditions'
  guidance and match the strip; 21 are held because the two scores disagree (March 2020 among them)
  and one because the signals are spread too far apart.
- **A held week says why.** `POLICY_OVERRIDE_CALL` is keyed by refusal code; each reason has its own
  call, action, change line and "why this could be wrong", read through `describePolicyHold`
  (`lib/report/regimeDescription.ts`) on the guidance, every share format, the home headline, the
  cadence cards and the trust strip. It said "The two scores point in different directions" whatever
  the reason. A stored record whose reason cannot be read gets a hold that names none.
- **"What changed this week" is against last week's published brief.** `findWeeklyComparisonReading`
  (`lib/report/comparisonReading.ts`) takes the most recent published record dated 5–14 days before
  the reading, never one on or after it; with none, and always on a replay or a threshold override,
  the previous month-end is the fallback and is named by its date as before. The month-end basis made
  every Monday in a month repeat one crossing: the Oct 5 brief still led "Since Aug 31, conditions
  changed from Sunny to Freezing" three weeks after the change. A record counts only if the engine
  that scored it is this reading's: new records store `scores.engineVersion`, and one scored by
  another `ENGINE_VERSION`, or by one it did not record, is passed over, since across a scoring change
  the move would be the code's, printed as the market's (Codex review on #1534). Against a counted
  record there is no rates-versus-inputs split and no "built from interest rates alone" note; the
  conditions map still draws month-ends and keeps that note. Records before w41 stored only the two
  scores, so the base rate and curve rows print "—" until new records, which now store
  `scores.baseRate` and `scores.curveSlope`, are in range. A short-term rate the engine scored as
  missing (`baseRateUsed: "MISSING"`, scored as 0) is not compared on either side
  (`observedBaseRate`), and a held week with low confidence names the hold's reason, not "close to a
  line".
- **An improving week holds while a pause applies.** Against a week, small moves now set the tone,
  and a four-point rise in risk appetite turned the Oct 5 headline into "Conditions are easing. Resume
  paused work with clear milestones." with funding pressure fourteen points past the pause line for
  four areas. `buildActionNowShort` reads an improving week as holding while any area's pause line is
  met.
- **Stage lines name the published lines.** A stage's watch line, its "Pause if" once the stage is
  chosen, read "tighten if funding pressure moves within 20.0 points of the line", with today's gap
  as the number; it names the area rules' pause line now, and the resume discipline their resume
  lines. The tight-runway bar is the Spending rule's 6 months rather than a looser 9.
- **Leftover wording.** Cadence summaries open on the conditions word and head their sections in
  reader terms; the source is "Federal Reserve Economic Data (FRED)" and provenance labels no longer
  claim a confidence; alert reasons and the digest print whole points against a named line and the
  conditions word; the recession warning gauge on cluster pages is in percentage points.

w38–w40 did not record their engine, and `ENGINE_VERSION` changed on 2026-10-06, so no record in the
archive counts yet: the week compares with the month-end, as before, until the first record frozen
after this change is 5–14 days old.

### 1.1.53 The weekly basis survives a scoring change (2026-10-07)

§1.1.51 compares a week with last week's brief only when the same `ENGINE_VERSION` scored both, so
every scoring change dropped the weekly basis to the month-end for a week or two, until a record frozen
by the new engine was five days old. A record now stores what the engine scored, and a later engine
scores it again.

- **What a record stores.** `inputs` on the published record (`PublishedBriefSchema`,
  `lib/report/publishedBriefs.ts`, validated with zod on read), built by `buildStoredInputs`
  (`lib/report/comparisonReading.ts`) inside `buildPublishedBriefRecord`, which both freeze writers
  share. Only what the scorer reads for the two scores and the conditions: the Treasury yields the
  short-term rate and the curve come from; the two one-month-bill prints the tightening-speed term
  measures between (`resolveBaseRateVelocityPair`, the pair the Time Machine cache also stores, not the
  92 days of history it was found in); the values of the five market series that adjust the scores
  (high-yield spread, Chicago financial conditions, VIX, venture funding, tech layoffs); and the last
  ten VIX closes, which the market-stress veto means. Not stored: sparkline histories, provenance, and
  the BBB spread, inflation and unemployment the policy layer reads, since nothing the policy layer
  computes reaches the scores or the conditions. About 380 bytes, or 680 in the file's indented form,
  on a record of about 7.7KB. Absent on every record frozen before.
- **Stored only when it reproduces the record.** The builder scores the inputs again through the path
  next week takes and keeps them only if that reproduces the week's funding pressure, risk appetite,
  short-term rate and curve exactly. On a mismatch the record stores none, and a later engine passes it
  over like a record frozen before inputs were stored: inputs that did not produce a citable record's
  scores would print a move no market made.
- **The re-score.** `findWeeklyComparisonReading` reads a record scored by today's engine as stored. One
  scored by another engine, or by one it did not record, is scored again from its inputs by the
  re-scorer the loader passes in, `rescoreStoredInputs(deps.evaluateRegime, thresholds)`: the current
  engine under the reading's thresholds. A record with no inputs is passed over, as before. The finder
  stays pure and calls the re-scorer once, for the record it chose. `observedBaseRate` applies to a
  re-scored reading as to a stored one, so a rate the engine scored as missing is not compared. The
  engine is untouched; the re-score is in `lib/report`. The re-scored reading was scored from the same
  inputs by the same engine as this week's, so there is no rates-versus-inputs split to make.
- **No machine state, as for the month-end.** The month-end comparison re-scores its snapshot with no
  machine state (`evaluateRegime(previousSnapshot, thresholds)`), and so does this: the conditions are
  the quadrant the re-scored scores sit in. Where the confirmation gate was holding a flip, they differ
  from the ones published. Risk appetite one point over its line, published Stormy while the gate held,
  re-scores as Sunny. The machine moves the conditions, never the scores, and threading it would mean
  storing its state from an engine that is no longer scoring.
- **Limits.** A re-score is like-for-like as far as the new engine reads what the record stored. An
  engine that reads another input, a longer VIX window or a different speed-term lookback scores an old
  record on what it has: ten closes and the pair the old lookback chose. `tests/weeklyComparison.test.tsx`
  moves every market series the engine knows and fails if the set that moves a score stops being the
  set records store, so a scoring change that starts reading a new series is caught in the change that
  makes it.

No record in the archive stores inputs yet: the first is the next freeze.

### 1.1.66 The call is scored on the record's inputs (2026-10-09)

The owner's call, after a review: the live weekly call and the historical record must use the same
basis. They did not. The month-end archive behind `/history`, the track record and `/calibration`
scores interest rates, the yield curve, the pace of rate rises and stock-market volatility (its
cache stores a VIX close, the ten daily closes the veto means and the rate-speed pair for every
month). The live call also counted four inputs the archive does not hold: the venture funding pace
and the tech-layoff trend (curated snapshots, `supportsLive: false`), the high-yield spread and the
Chicago Fed index. On the record's inputs September 2026 closed Cloudy; the weekly briefs w38–w41
all read Freezing, and on Oct 7 risk appetite read 49 = 60 on the record's inputs − 11 from the
startup-market inputs. The current Freezing call existed only because of inputs the record cannot
test, while the calibration study's "96% held" and the track record vouched for the other score.

- **The gate** (`engine-2026-10-09`). Only `RECORD_BASIS_MARKET_INPUTS`
  (`lib/regimeEngineDiagnostics.ts`, VIX today) adjust the published scores, so the conditions, the
  machine, the margin, the policy layer's inputs and every area's pause and resume state are
  judged on the record's inputs. Every other market input is still scored, into
  `RegimeScores.offRecord` (the scores with everything counted, which are exactly the previous
  engine's, and which inputs moved them), and moves nothing. `boundaryContributors` and the weak-read
  count list the record's reads only. The audit of every input the engine reads: the BBB spread,
  inflation and unemployment feed only the policy layer's composites, never the scores, the
  conditions or a line, and stay as they were; the four other curated series
  (`SAAS_VALUATION_MULTIPLE`, `EARNINGS_REVISION_INDEX`, `AI_COMPUTE_COST_TREND`,
  `REGULATORY_RISK_TRACKER`) move no score and feed only the forecast and context lines. FRED's
  high-yield series (`BAMLH0A0HYM2`) starts on 2023-10-10, so it can never be backfilled across the
  record; the Chicago Fed index (`NFCI`, from 1971) joined the basis with its backfill (§1.1.67).
  `tests/recordBasis.test.ts` fails if an input on the basis has no value in a cached month.
- **What is still shown.** Each score the inputs left out would move is `ScoringBasis.notCounted`
  (`lib/report/scoringBasis.ts`): under its row in the homepage's "What changed" and on `/signals`
  ("Not counted: -11 from startup-market inputs."), whichever reading the week compares with; under
  "What moved the scores" in the Slack brief; on `/trust`. When they would carry a score past a line
  the published score is not past, that is the warning, in the status strip's basis cell and in the
  Slack brief's "Why this could be wrong": "Startup-market inputs would put risk appetite at 49,
  below its change line." (the Oct 7 reading). The change line is named first, then an area's pause line, then its
  restart line. The score breakdown no longer counts them as a part of any move: the parts are
  rates, the pace of rate rises and volatility, and still add up to the move exactly.
- **The basis label.** One phrase, "Scored on the record's inputs." A reading scored by an earlier
  engine says "Scored on more inputs than the record." (`scoringBasisForEngine`: `engine-2026-10-06`
  and records that name no engine). It is the strip's fourth cell ("Scored on · The record's
  inputs"; routine, so the phone line folds it unless it carries a warning or the extended basis);
  the published brief's card caption and its two pastes, from the engine its record names, so no
  frozen field is edited; `/trust`'s "How the scores are built" (step 3, "Count only what the record
  can test", with what this week's left-out inputs would make the scores, and each formula card
  naming the reads shown and not counted); every paste's provenance line, the slide and deck
  footer, the investor update and portfolio note footer, the operator brief, the Slack brief's
  stamp and the weekly email; and `scoringBasis` in `/api/agent?view=state`, MCP `get_state` and
  `get_brief`, and `/api/scores`, additive, with `key` (`record` | `extended`), `label`, `warning`
  and `notCounted`. A stored operating snapshot names its engine (`engineVersion`); one written
  before has none and reads as the extended basis until the next refresh replaces it.
- **Timing.** The gate takes effect at the next weekly freeze: w42 is the first published week
  scored on the record's inputs, and w31–w41 are never edited (`tests/recordBasis.test.ts` pins
  each byte for byte). The homepage says once, in the strip's basis cell, why its conditions differ
  from the citable published week's when the basis is why (`describeCitableBriefBasis`): the week's
  stored inputs, scored by today's engine, land in other conditions only because of the inputs it
  counted. A conditions-change alert says the same when those inputs would have kept the earlier
  conditions (`describeChangeTheRecordMade`).
- **The live call on current data** (the Oct 7 reading): funding pressure 90, risk appetite 60,
  Cloudy, where the previous engine published Freezing at 49. The machine's state still says
  Freezing, and the nearer line is 10 points away (its Medium gate band), so the first daily
  refresh after deploy holds Freezing with the change waiting on a second reading, and the second
  commits Cloudy. A snapshot is stored per engine (the input hash carries the version), so the
  previous engine's stays readable under its own key.
- **The record does not move in this change.** The archive never scored the four inputs, so no
  archived month, change count or calibration figure changes; the regenerated archive with the
  Chicago Fed index is its own change.

### 1.1.67 The archive scores the Chicago Fed index too (2026-10-09)

The second half of §1.1.66: backfill into the month-end archive every market input the live call
reads that has a long public series, so the record is scored on the same basis as the call
(`engine-2026-10-09b`, `RECORD_BASIS_MARKET_INPUTS` = VIX and `CHICAGO_FCI`).

- **What was backfilled, and from where.** The live engine reads FRED's `NFCI` (weekly, 1971 on;
  `lib/macroSnapshot.ts`, `lib/ingestion/families.ts`), and so does the archive now:
  `fetchArchiveDatasets` fetches it through the shared parser (`parseSeries`, every value through
  `isMissingFredValue`), and `resolveChicagoFciReading` (`lib/summary/regimeArchiveContext.ts`) gives
  each period the newest observation a reader had then. An observation is dated the Friday its week
  ends and published the Wednesday after, so a period takes the last one dated five or more days
  before it (Mar 31, 2020 reads Mar 20's 0.175, not Mar 27's, published Apr 1); three missed
  releases is an absence. Each Time Machine cache entry stores the value (`chicagoFci`) and the
  observations a reader had in the 60 days before (`chicagoFciHistory`), so the weekly, monthly and
  quarterly archives replay offline from the bundle (`tests/regimeArchiveReplay.test.ts`, which also
  replays twice to the same bytes), and the runtime walk scores it like the live read. A run that
  cannot fetch it fails before writing: an archive without it would be on another basis.
- **Already in the archive before this change**, and verified rather than re-fetched: VIX
  (`VIXCLS`, the close and ten daily closes for every month since 2012) and the rate-speed term
  (the `DGS1MO` pair the engine's own search picks, every month).
- **Not backfillable.** FRED's high-yield series (`BAMLH0A0HYM2`) begins 2023-10-10 under ICE's
  licensing, 36 of 177 month-ends; it stays off the record basis, scored and shown only. The venture
  funding pace and the tech-layoff trend are curated snapshots with no history.
- **Limit.** FRED serves the index's current vintage, and the Chicago Fed re-estimates the whole
  series each week, so a backfilled value can differ slightly from what was printed at the time.
  Above zero is the only range that moves a score, and since 2012 the index was above zero only in
  March to May 2020.
- **Regenerated.** `generateMonthlySummaries.ts`, `generateWeeklySummaries.ts` and
  `generateQuarterlyYearlySummaries.ts`, then `bun run archive:index`: the Time Machine cache, the
  summary archive (all four cadences), the month-rail and
  memory-rail histories, the confidence-record months and the `/history/[period]` index. Two
  independent runs matched except for their generation timestamps. Published briefs are untouched
  (`tests/recordBasis.test.ts` pins w31–w41 byte for byte).

**The diff, honestly.**

| Figure | Before (`engine-2026-10-06` archive) | After (`engine-2026-10-09b`) |
| --- | --- | --- |
| Months whose conditions changed | — | none |
| Months whose scores changed | — | Mar 2020 and Apr 2020: funding pressure 0 → 2 (the index at 0.175 and 0.159); risk appetite unchanged |
| Changes in conditions since Jan 2012 | 7 | 7 |
| Calibration: held / comparisons | 169 / 176 (96%) | 169 / 176 (96%); every band unchanged |
| Signaled in advance (last 60 months) | 2 of 5 | 2 of 5 |
| September 2026 month-end | Cloudy (90 / 56) | Cloudy (90 / 56) |

The September month-end still disagrees with the published weeks w38–w41, which read Freezing:
those were scored on more inputs than the record, and frozen weeks are never edited. On the record's
basis the one of them that stored its inputs, w41, reads Cloudy (90 / 59) and agrees; w38–w40 stored
no inputs to re-score. Every other line of the archive diff is the regeneration itself: fetch
timestamps, the engine stamp, the reader copy merged since the last regeneration on 2026-10-07 (the
margin vocabulary, "Pause line" and "Restart line"), Q3 2026 added to the period index and the OG
timeline, and the week ending Oct 9, 2026 added to the weekly archive (Cloudy, record date Oct 7).

`/calibration` and `/history`'s "How the record held up" each say when the record was re-scored and
with what, and point at their figures as the ones published before it while those are unchanged
(`describeCalibrationRescore`, `describeTrackRecordRescore` in `lib/report/trackRecordCopy.ts`);
once a figure differs, the line prints the old one.

### 1.1.68 Candidate rate ramps, scored beside each reading and used for nothing (2026-10-09)

The funding-pressure rate component spends its 0–90 points across 3.5% to 4.0% on the one-month
bill. `docs/research/premise-test-preregistration.md` registered three alternatives and the rule
that would replace the current ramp with one of them; `docs/research/premise-test-results.md`
reports the test, and the rule kept the current ramp.

- **Shadow scoring.** `refreshOperatingState` builds the reading, then scores the three candidates
  (`scoreShadowRamps`, `lib/research/shadowRamps.ts`, on `lib/research/candidateRamps.ts`) and
  stores them on the snapshot as `shadowRamps`: per candidate, the input it read, its rate points,
  funding pressure, risk appetite, conditions, the registered tight flag and its own state-machine
  snapshot, with `usedForGuidance: false` and the registration's path. The assessment and the
  weekly call are built before it and never read it, so no page, paste, send, export or frozen
  brief changes. A scoring failure stores the reading without the field. An export's cold-read
  snapshot (`lib/export/exportSnapshot.ts`) carries none.
- **Threading.** Each candidate's machine state comes from the previous stored snapshot's record.
  With none, it is seeded by replaying the candidate over the bundled month-ends from January 2022
  (the first month whose ten-year percentile window the bundle holds), which reaches the same state
  as the full 2012 replay (`tests/shadowRamps.test.ts`).
- **Parity.** With the current ramp, `candidateRamps` reproduces the published month-end record for
  every month (`tests/candidateRamps.test.ts`); Invariant 12 lists it with the engine modules.
- **On `/trust`.** One line under "How the scores are built" says the alternatives are being
  tested and set no guidance, linking the registration and the results
  (`tests/trustRampTestNote.test.tsx`). Both are served from this site as plain text, at
  `/research/premise-test-registration.md` and `/research/premise-test-results.md`, because the
  repository is private and its GitHub copies are a 404 for readers. The routes serve
  `lib/research/premiseTestDocs.ts`, which `scripts/research/publishResearchDocs.ts` builds from
  `docs/research/`; `tests/premiseTestDocs.test.ts` fails when the two differ.

### 1.1.70 The record's charts and sentences state what the data shows (2026-10-09)

The first PR of the copy and data-viz plan. Two of its four items had already shipped by the time it
was built: #1569 gave the slide exports one colour per condition, and #1567 removed the calibration
curve drawn from four hard-coded points.

- **The margin's reliability chart** (`MarginReliabilityChart`, `app/components/history/confidenceRecord.tsx`).
  `/calibration` stated its finding ("every band below held more often than the percent published")
  in prose and a table. The chart draws each band's published percent against how often conditions
  held, one dot per band sized by its months, on the line where the two are equal, so the finding is
  every dot above the line. It reads the rows the table prints (`toRows`, one derivation for both),
  draws nothing without them, and names each dot on hover; the table stays the accessible form.
  `tests/marginReliabilityChart.test.tsx` holds dots to rows, and fails the day the archive stops
  bearing out the paragraph's fixed claim.
- **One orientation for the conditions map.** `/trust`'s quadrant (`RegimeQuadrant`,
  `app/trust/formulaReference.tsx`) put funding pressure across and risk appetite up, so its Sunny sat
  where the brief's map has Freezing. It now runs risk appetite across and funding pressure up, as
  `RegimeRadar` and `/history`'s phase map do; `tests/formulaReferenceVisuals.test.tsx` renders both
  maps and checks Freezing sits left of and above Sunny in each.
- **A held week names no week it did not compare.** "Last week's guidance stands." closed every held
  week, including one compared with a month-end weeks back. `describeGuidanceStands`
  (`lib/report/comparisonBasis.ts`) says "The guidance stands." after a dated "since Sep 15", and keeps
  "Last week's guidance stands." where the comparison is undated. It closes the movement sentence
  (`decisionMovement.ts`), the narrative summary (`decisionNarrative.ts`) and the returning-reader
  fallback (`historyAndContext.ts`); seven pinned pastes in `briefFormats.golden.json` changed by that
  sentence alone.

### 1.1.72 /history's charts say where the line is (2026-10-12)

- **The trend charts draw the change line.** `HistoricalTrendChart` takes `changeLine`: the chart
  then draws on the score's own 0–100 scale with the line dashed across it, 80px tall instead of
  32px. Autoscaled, a 4-point wobble near the line and a 40-point swing far from it filled the same
  height, so the shape could not say how close a score had come to changing conditions. Without
  `changeLine` the chart autoscales as before.
- **The month stripe names both scores.** `MonthStrip` entries may carry the two scores; a month's
  hover title then reads "Sep 2026: Cloudy · Funding pressure 90, Risk appetite 56".

`tests/chartIntegrityContract.test.tsx` and `tests/visualPrimitives.test.tsx` hold them.

### 1.1.81 The ceiling tag means the ceiling; the pause line stays on the scale (2026-10-21)

Two defects the regime engine's property tests found (`tests/regimeEngineProperties.test.ts`):

- **`scores.tightnessSaturated` is set when a higher base rate would not raise the score**
  (`isTightnessSaturated`, `engine-2026-10-21`): the rate component at its 90-point ceiling (a
  4.0% bill on the default line), or the score at 100, whatever reached it, the Chicago Fed
  add-on included. It was `tightnessPressure > 100`, which flagged a 0% bill under a 2.02-point
  inversion at a score of 25, and left 4.00%-4.05% on a flat curve unflagged while the score sat
  flat at 90. The hero's ceiling tag, the signal panel's caveat, the margin and the
  saturated-financing tempo all read the flag. On the bundled month-ends two readings change, both
  Defensive, so no archived sentence moves:

  | Month-end | Bill | Funding pressure | Pressure (uncapped) | Flag before | Flag after |
  | --- | --- | --- | --- | --- | --- |
  | 2025-11-28 | 4.05% | 90 | 99 | no | yes |
  | 2026-09-30 | 4.02% | 90 | 94 | no | yes |

  The other 175 keep theirs, among them 22 flagged at 100 and the 15 flagged at 90 from Aug 2024
  to Oct 2025, whose rate component was already at its ceiling. Neither changed month's margin
  moved with the flag, because the margin then counted only pressure past 100. Since 2026-10-24
  it counts the rate component past its own ceiling (§1.1.80), so those months show 9 and 4
  hidden points (funding pressure 29 and 24 from its change line).
- **The funding-pressure pause line is held to 100**, like the other three shared lines
  (`sharedDecisionLines`). A regime line of 95 or more on the threshold controls printed
  "Funding pressure > 101". The monthly summary's bands read the same function now, rather than a
  copy of its arithmetic.

### 1.1.112 Patterns across the record, drawn (2026-12-01)

The owner asked, overriding maintenance mode, for drawings that support inference across the
record: what a reader, an agent or a maintainer can see only when every observation sits on one
scale. Eleven were proposed; each was run against the bundled record before it was built, and
four were. The rule for all four: seven changes and 178 month-ends is the whole record, so every
observation is drawn or listed and nothing is averaged, and each drawing's sentences, key and
marks come from one model (ui-ux-standards §XV).

- **Every change on one pair of axes** (`/history`, under "Has it been right?").
  `buildChangeAlignment` (`lib/report/advanceWarning.ts`) lines each change up at the month it
  happened: the score that crossed, in points from its line, six month-ends before to six after,
  the side it left up. `ChangeAlignmentFigure` draws two panels on one scale, by the score that
  crossed, each trace named at its end with the marks' diamond. The grading table's drawings
  (§1.1.108) show one change a row and stop at the change; laid over each other they show that
  the changes with warning sit in the band first, and carried on they show whether a change
  stuck. The sentences beside it: which score crossed and how often with warning, and where the
  score stood six months on.
- **Each score split by input at every month-end** (`/trust`, under this week's split, behind
  `?split-record=1`). `splitScoreStages` is the stage arithmetic lifted out of
  `buildScoreComposition`, so a week and a month are split by one function;
  `buildScoreCompositionHistory` runs it over every month-end the time machine replays, against
  the scores the governed walk published. All 178 rebuild exactly. `ScoreCompositionHistoryFigure`
  draws a column a month in the bars' shades, what an input took away hatched, the change line
  across, the conditions strip beneath. The strip and the years under a plot are `MonthAxis`,
  shared with the room-to-move chart.
- **The same rows for an agent.** `get_record` (`lib/agent/recordTables.ts`) returns both tables
  with the pages' sentences as `findings`; see `docs/agents/agent-interface.md`.
- **Who asks for what.** `bun run telemetry:traffic` (`scripts/traffic-grid.ts`) prints requests
  by route and user-agent family as a shaded grid from the zone's request log, and names an agent
  that made most of a route's requests or spent most of its requests on one route. The
  `/signals` crawl loop of November 2026 took a hand-written query to see; here it is one dark
  cell.

Not built, and why, so they are not proposed again without new data:

- **Where readings went next from here.** The months within 5 points of a reading are a handful
  from one or two episodes (7 for the Oct 2026 month-end), so "4 of 7 changed within three
  months" counts one episode four times.
- **The needed move against every monthly move.** Already drawn for the scores (`ScoreMoveBars`,
  §1.1.108); the market-move line beside it is a count already.
- **A step-by-day run grid.** `/trust` has drawn one since 2026-11-10 (`DayStrip`).
- **Source freshness by day.** No daily record of which series were live exists to draw, and
  recording one is a new stream.
- **A claims ledger, published against replayed, the candidate ramps.** The first is what
  `tests/pageReaderContradictions.test.tsx` and `tests/recordCounts.test.ts` hold; the second is
  a sentence on `/history` over nine weeks (`findRecordDifferences`); the third has no reader, and
  its record lives only in production storage.

### 1.1.115 A published week keeps its source file (2026-12-22)

The owner asked for the source data behind each week's scores to be kept, so a skeptic can download it
and redo the sums. The record already carried the figures; nothing carried where they were read.

- **The freeze keeps Treasury's own file.** All three rates the scores start from are in one public CSV.
  It is fetched as the week is published, kept only if it scores the week to the record's numbers, and
  named in the record with its SHA-256. A week whose file could not be kept is published without it.
- **It sits under the sums.** The scores section of `/brief/<week>` links the copy, its fetch date and
  hash. Weeks published before this say that no copy was saved and link Treasury's file as it is now;
  none was fetched for them afterwards.
- **`bun run brief:redo <week>`** downloads the copy, checks it against the hash in the repository and
  scores the week with the engine in the repository.
- **Not every source may be copied.** FRED's terms bar storing its content; the VIX and the Chicago Fed
  index need their publishers' permission. They are linked, and the values used are in the record. The
  terms, by source: `docs/agents/data-and-platform.md`, "Source files for a published week".

Guarded by `tests/briefSourceData.test.tsx` and `tests/weeklyBriefFreezeReporting.test.ts`.

### 1.1.120 `/history` opens with "Has it been right?" (2026-12-22)

The question a skeptical reader brings sat third, under a grid of every month and the list of published briefs: about
three screens down on a laptop and four on a phone. Under it, the first figures were the record's size.

- **The answer first.** "Half the time. Conditions have changed 24 times since Jan 1990: 12 with advance warning and 12
  without." The lead is true at every count (`shareLead`), and the misses are in the same sentence as the hits.
- **What it is about, straight after it.** Past months scored with today's formula, not calls made at the time, and
  when the first brief was published. A rescored month must not read as a prediction.
- **Three other meanings of "right"**, each with its own answer and a link to what it rests on: did the changes last
  (the score still past its line six months on), was money harder to raise (the registered premise test, not passed),
  and what was said at the time (the briefs, and how many named other conditions than today's formula gives).
- **"Conditions were the same a month later" stays in the study.** It is true of nearly every month because conditions
  rarely change, so at the top it would read as accuracy.
- **No cause given for the misses.** The answer said they "came from a single month's move". Most did. In Mar 2022 risk
  appetite had crossed its line the month before.
- **Then what a reader checks it against:** the last five years change by change, the briefs, every month, the study,
  the map, the table. Every old anchor and query key holds. "Every change, 6 months either side" is a fold
  (`?changes=1`), and a map-window link now keeps the other open folds.
- **The record's size, its rule and "Copy the record summary"** sit with the month grid they count.
- **The band keeps its 150px** (68px on a phone) and the intro drops its summary, so the answer is on the first screen
  at 1440 by 900 and 390 by 844.

No figure, definition or score changed. Known and left (corrected in 1.1.121): "What happened to venture fundraising when funding pressure was
above 70?" describes its 20 quarters as "above 70", and 11 of them are Stormy quarters at or under 70, which the
registered test counts as tight. The first section names them as the registration does.

Guarded by `tests/historyRecordAnswer.test.tsx` and `tests/recordRoutesReadingOrder.test.tsx`.

### 1.1.121 The fundraising study names the quarters it counted (2026-12-22)

`/history` asked "What happened to venture fundraising when funding pressure was above 70?" and answered for "the 20
quarters above 70". Nine were. The registered test counts a quarter as tight when it was Stormy or Freezing, or funding
pressure was above 70, and the other 11 came in on conditions.

- **The question** is "What happened to venture fundraising after tight quarters?", and the answer ends on what tight
  means. The chart's key gives the same rule, and its second column is "The rest", not "Calm (funding pressure ≤ 70)".
- **The chart's floor** goes from -50% to -80%. Two quarters fell further than the old one, and their dots sat on or under
  the column names.
- **No figure moved.** 20 and 31 quarters, medians of 9% and 16%, and a gap that did not pass the test.
- **"The test read"** is there because the readings are the ones the test ran on (`engine-2026-10-06`). Under today's
  formula one of the 20, 2020 Q4, reads Sunny in the month grid. The test is not re-run on a newer formula.

Guarded by `tests/pageQuestionMarkup.test.tsx`.

### 1.1.125 Two charts on /history (2026-12-23)

The owner asked which charts needed work and took all five suggestions. Two are here:

- **Monthly readings' years.** The axis printed every year from 40rem and every other year below it, which was laid out
  for a record from 2012. The record starts in 1990 now, so the years ran together. `yearLabels`
  (`lib/report/latitudeChart.ts`) prints the closest round step each width has room for: every second year on a wide
  screen, every fifth below it, and always the newest. "How are the scores worked out?" on `/signals` uses the same axis.
- **"How often conditions held near a change".** Five dots against a diagonal, beside a table of the same figures, are one
  table with a bar in each row: how often conditions held, with a mark for the percent the site published. The months are
  counts ("12 of 14"), and a sentence says how far one month moves the thinnest band.

Guarded by `tests/monthAxisYears.test.tsx` and `tests/heldByDistance.test.tsx`.

### 1.1.127 History pages are titled for what people look up (2026-12-25)

The owner asked for changes that help AI agents find and cite the site. Agents search a subject with a date and tend to
cite pages whose titles match, and "Q4 2018 conditions" named no subject.

- **The title, heading, description and `Article` markup** open on the subject and the date: "Startup funding conditions,
  Q4 2018: Mostly Sunny". `historySubject` (`lib/report/history/trackRecordCopy.ts`) holds the words.
- **Before 2012 the subject is "Interest rate and credit conditions".** The scores were tested against fundraising from
  2012 to 2024. In 1999 and 2000 they read Freezing because rates were high, while startups raised more than ever, so
  the funding title would have been wrong there.
- **Before 2012 the page reads month-ends.** It read the weekly record, which never shows 2008–2011 as Stormy
  (`WEEKLY_LABEL_FROM`), so `/history/2009` said Sunny for 53 weeks of 53 where `/history` draws eleven Stormy months.
- **The notice names what was scored:** that period's interest rates and credit markets.

Guarded by `tests/app/history/periodTitles.test.tsx` and `tests/lib/summary/postureArchive.test.ts`.
