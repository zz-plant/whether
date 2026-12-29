# Editorial guardrails for board-facing SEO content

Use this guide for long-form governance resources, pillar pages, and board-facing template copy.

## Quick glossary (single source of truth)

| Concept | Use (reader-facing) | Never use | Canonical source |
| --- | --- | --- | --- |
| Conditions | `Freezing`, `Cloudy`, `Stormy`, `Sunny` | `SCARCITY`, `DEFENSIVE`, `VOLATILE`, `EXPANSION`, `Contraction`, `risk-off` | `lib/regimePresentation.ts` (`REGIME_LABELS`) |
| Stance | `this week's guidance` / `weekly operating guidance` | `the call`, `posture`, `verdict`, `a guidance` | `lib/report/wording/reportCopy.ts` |
| Forward estimate | `forecast` | `outlook` (for forward estimate), deterministic `will` | `lib/report/scores/forecastModel.ts` |
| Bounded slots (UI) | `Do now`, `Pause if`, `Restart when`, `Conditions change if` | `Change course if`, `Re-open when`, `Stop or tighten if` | `lib/report/wording/reportCopy.ts` (`DECISION_CONTRACT_LABELS`) |
| Bounded slots (exports) | `Action`, `Pause line`, `Restart line` | `Threshold`, `Reversal`, `boundary`, `trigger` | `lib/report/wording/reportCopy.ts` |
| Tracked verdicts | `RECONSIDER`, `WATCH`, `No change` | `needs attention`, `attention needed`, `review now`, `stands` | `lib/report/decisions/localTrackedDecisions.ts` (`summarizeTrackedDecisions`) |
| Category line | `weekly operating guidance for startup leaders` | `macro dashboard`, `data platform`, `pacing authority`, `meeting shorthand` | `lib/seo.ts` (`canonicalPositioningLine`) |
| Client-saved items | `saved in this browser` / `watch this decision` | `track staleness`, `tracked locally`, `attention queue` | `app/components/home/AskDecisionFollowUps.tsx` |

## Tone and voice
- Write for directors, founders, and executive staff who need operating clarity under uncertainty.
- Prioritize concrete governance mechanics (cadence, thresholds, artifacts, and owners).
- Favor precise, non-sensational language over market prediction rhetoric.
- Keep claims operational: describe what teams can control, monitor, and escalate.

## Disallowed and preferred framing
- **Avoid: predict downturns**
- Avoid deterministic macro forecasts, certainty language, and “guaranteed outcomes.”
- Avoid fear-based copy that implies governance can remove uncertainty.

- **Preferred: governance, discipline, reversibility, thresholds, artifacts**
- Prefer framing that emphasizes controllable process quality.
- Prefer artifact-centric language (decision packets, board packs, threshold logs, rollback plans).

## Primary product-surface positioning guardrails

For first-touch product surfaces (homepage hero copy, metadata descriptions, exported brief headers),
lead with founder decisions before methodology.

- Preferred framing:
  - "weekly answer for hiring, fundraising, and runway"
  - "startup market weather"
  - "weekly operating guidance for startup leaders" (the category line; see below)
- Disallowed framing on primary surfaces:
  - "macro dashboard"
  - "startup data platform"
  - "economic forecasting tool"
  - "market analysis"

Primary-surface copy should follow: weather/context → weekly posture → concrete decision action.

## Claims policy
- Do not claim that any framework “prevents failure.”
- Do not imply legal, compliance, or fiduciary advice.
- Use “supports,” “improves consistency,” or “increases decision quality” instead of absolute outcome claims.

### Past and future claims (2026-10-31)
- **Future:** no point estimates, no certainty language, no “will.” A forecast is a cone or a
  conditional, never a number presented as an outcome.
- **Past:** state the estimate, the interval and the sample. Call a registered miss a finding.
  A pre-registered test that returns a null result has produced a finding — a negative one — and
  must not be downgraded to “shares, not a finding” or “not evidence.” Hedging a completed
  measurement protects nothing; it hides the result the method earned.
- The pillar-page rules above (no “predict downturns,” prefer governance/discipline/reversibility)
  govern claims about the future. They do not license withholding a past result.

## The three registers, and how they balance

Every surface makes claims out of three materials, and they are not interchangeable:

1. **The question** — the reader's words. Where one exists, it comes from
   `content/answers/pages.json` (the answer page's own heading), so the short
   answer and the long answer cannot drift into two different questions.
2. **The number** — a published input, out of our control. Stated as a sentence
   where the claim it supports is made, not only drawn in a chart. Funding
   pressure and risk appetite are the whole set; a fourth number would be
   invented resolution.
3. **The interpretation** — what we say it means, plus one click to the basis it
   rests on. At most one sentence of meaning per claim; the method belongs one
   click away, never in the card that gets screenshotted.

The rule is co-location, not volume: **a first-screen claim carries the number it
rests on and one link to its basis.** A surface may drop a register only when it
is not making a claim. This is why the card's meaning line prints
"Funding pressure 90, risk appetite 55" beside the weather word rather than
leaving the scores inside the conditions map (2026-10-31), and why the decision
picker's opened card asks the question before it answers.

What this rules out: a meaning line that is a constant (the same words every week
for one regime), a claim whose evidence is only a chart, and a second surface
answering a question the answer pages already answer.

## Vocabulary ratchets vs UI chrome

Decision vocabulary is a hard rule: conditions, guidance, the five areas, pause/restart lines and exports use the canonical names in the glossary above. UI chrome is not decision vocabulary — control labels and microcopy such as "Choose file", "Run portfolio triage" or "Copy result" are ordinary plain-English labels and do not need to route through `lib/report/wording/reportCopy.ts`. When a copy ratchet fires on a genuine UI label, prefer a clearer label or an explicit exception in the test over an awkward sentence. Decision vocabulary still wins everywhere it appears.

## Questions and answers, as people say them (2026-11-18)

The owner's rule: the site asks and answers the way an operator would out loud or in a Slack
message. The register above says where the question comes from; this says how it sounds.

- **A question is what someone would type to a cofounder or say in a meeting.** Short, everyday
  words, "we" or "I" where a person would use them, contractions fine. "Can we hire yet?", "What
  would get hiring going again?", "What if the Fed cuts?", "How long do these usually last?",
  "Is that a big move?" — not "Restart conditions", "Rate scenario" or "Spell length
  distribution". A label that names a thing is still fine where a person would name it ("Sources",
  "Hiring"); a nominalised process is not.
- **An answer starts with the answer.** The first words are the reply a person would give —
  "Yes", "No", "Not yet", "About two quarter-point Fed cuts", "Usually longer than six months" —
  then the number, then the reason, each a short sentence. "Not yet. Hiring restarts when funding
  pressure falls below 66. It's 90 now." The explanation, the drawing and the method follow it.
- **It still uses this guide's words.** Conditions, the five areas, the three scores' names, the
  verbs pause and restart, sizes as Fed steps or common/unusual/rare moves, counts not odds. A
  conversational question does not license a synonym: "Is it still Freezing?" is fine, "Is the
  regime still risk-off?" is not.
- **Spoken, not chatty.** No exclamation marks, emoji, slang, or a narrator ("Great question",
  "Let's look at…"). A question a thing cannot ask keeps its subject honest: "What was the
  guidance in March?", not "What did the brief say?" (Headings, above).
- **A question earns its "?"** A heading phrased as a question has an answer directly under it,
  in the first sentence. A question the page cannot answer this week is not asked.
- **Pastes are messages.** The Slack and email formats are read in a channel between other
  people's messages: they lead with the answer to "what do we do this week?" in one line a person
  could have typed, and keep the numbers beside it.

## Objections a visitor raised (2026-11-17)
- Copy answers an objection only when a visitor raised it, and only where it is asked: an FAQ
  entry or the control it concerns, never a hero, intro, lede or meta description.
- No mind-reading ("you might be wondering"), reassurance ("don't worry", "no hidden fees"),
  motive denials ("not another dashboard"), "Not a … ." fragment openers, "unlike other tools", or
  "We don't X, because …" where the reader did not ask. State what the thing does, answer first.
- A required disclosure (not advice, illustrative figures, "a distance, not a probability") stays,
  once, after the answer.
- The ledger and its evidence rule are in [objections.md](objections.md); the patterns in
  `tests/fixtures/presupposedObjections.ts` run in `tests/repoRules/readerVocabulary.test.tsx`,
  `tests/repoRules/readerClauseShapes.test.tsx` and `tests/repoRules/contentVocabulary.test.ts`.

## CTA policy
- Every long-form pillar should include a midpoint CTA and end CTA.
- CTA language should map to clear operator outcomes:
  - Template download
  - Board pack request
  - Decision workflow walkthrough/demo contact

## SEO hygiene
- Include the primary keyword in slug, H1, title tag, and meta description.
- Use clear H2/H3 hierarchy that maps to board-level operating questions.
- Add internal links to canonical parent topic and key supporting artifacts.

## Decision vocabulary (single source)
- **Regime names render as weather everywhere visible**: Freezing / Cloudy / Stormy / Sunny.
  Source is `lib/regimePresentation.ts` (`REGIME_LABELS`, the one label table). Concept keys (SCARCITY/DEFENSIVE/VOLATILE/EXPANSION) stay
  internal — they are engine terms, not display copy. Compass quadrant axes are the one
  defined exception (axis labels).
- **There is no separate posture-description layer.** `getRegimeDisplayLabel` used to return
  Contraction / Transitional Mixed / Guarded Expansion / Expansion; it returns the weather name
  now (`lib/regimePresentation.ts`).
- **Forecast outcomes render as weather names too** (2026-09-22). `ForecastRegimeLabel`
  (Expansion / Mixed / Scarcity / Defensive, `lib/report/scores/forecastModel.ts`) stays a typed
  internal layer. Four names for four states was the second vocabulary a reader had to look up.
  Nothing prints an outcome since the interpretation layer went (2026-10-27), and with it
  `forecastWeatherLabel`; a surface that prints one again maps it to the weather name.
- **The stance object is the guidance** (2026-09-23): "this week's guidance", with "weekly
  operating guidance" on first mention in cold surfaces (shares, metadata, answer pages).
  "Guidance" is uncountable: never "a guidance"; rewrite. "The call" is retired, because it
  did three jobs — the recommendation, the market state and the line between states — so "the
  call changes to Stormy" and "call changes at 70" both read as the recommendation changing.
  The state is **conditions** ("conditions turn Stormy", "Conditions by month"); the line is
  **the change line** in labels and "the line where conditions change" in prose. The
  retired senses are ratcheted at zero by `tests/repoRules/readerVocabulary.test.tsx`, as is "Posture";
  do not mint recommendation/verdict/call as user-facing stance synonyms ("verdict" is
  internal). Identifiers, API fields and `#anchors` keep `call`: they are contracts, not copy.
- **The forward-look noun is forecast** ("why the forecast shifted", the forecast cone).
  Do not add synonyms (outlook/conditions) for the forward estimate. The command bar's
  "{regime} outlook" chip is a pass-through descriptor of current conditions, not a
  forecast synonym.
- **Bounded-decision slot labels come from `DECISION_CONTRACT_LABELS`**
  (`lib/report/wording/reportCopy.ts`): general imperative forms on screens are Do now / Pause if /
  Restart when, and the line where conditions themselves change is Conditions change if. "Change
  course if" and "Re-open when" are retired (2026-09-22): the first read as the guidance changing,
  which it named only on some surfaces, and the second was a third name for the restart line.
  Other conditions that would change the guidance print under "Watch this week". Noun slots in exports are Action / Pause line / Restart line ("Threshold" and "Reversal" were retired on 2026-10-09, with "boundary" and "trigger" for the same lines). Consume these
  exports instead of hardcoding slot words in components. Per-area bounded rules now render on
  `/operate` ("Rules by area"). The homepage scan ledger was deleted with `ThreeWhethersCard`
  (2026-09-01), and `ACTION_STRIP_DISPLAY_COPY` went with it. Its vocabulary is retired: do not
  reintroduce Stop or tighten if / Open up again when, or the Keep this closed / Proceed with
  guardrails / Stage the next move / Move ahead now lane states.
- **Decision-attention verdicts are `RECONSIDER` / `WATCH` / `No change`** (single source:
  `lib/report/decisions/decisionStaleness.ts`). These label recorded decisions whose supporting
  assumptions have moved: RECONSIDER when two assumptions moved outside the recorded range,
  WATCH when one did, No change when all hold. Alert headlines reuse the same vocabulary
  (`buildDecisionVerdictHeadline` in `lib/alert/decisionDeltaRules.ts`: RECONSIDER / WATCH
  + decision area). Do not mint synonyms like "attention needed" or "review now" for these
  verdict labels.
- **The category line has one source: `canonicalPositioningLine` / `websiteName` in
  `lib/seo.ts`.** Whether is *weekly operating guidance for startup leaders*. Outward
  surfaces — homepage title and metadata, README, launch copy, sales decks, answer pages —
  consume that constant or restate it verbatim; they do not describe the product in their
  own words. Three coinages are **internal only** and must not appear on an outward
  surface: "pacing authority" and "meeting shorthand" (`AGENTS.md` product stance) and
  "decision-translation layer" (`docs/sales-competitive-messaging.md`). "Operating posture"
  stays the label for the stance itself, not a description of what the product is. The cost
  of drift here is not tidiness: this product spreads by an operator repeating it in a Slack
  channel, and a category that changes per surface does not survive that retelling.
- **The metric noun is "Room to move"** — the one proper noun in this vocabulary a
  competitor cannot use, so it is spelled out on first mention rather than shortened to
  "the score". `buildBoldnessScore` in `lib/report/homeBrief/weeklyLeadershipBrief.ts` is the source.
- **The product noun is "Whether Weekly Brief"** (short "Weekly Brief", casual "the
  brief"). "Report" stays internal (function names, keys, docs). User-visible,
  shareable, and metadata surfaces must not print "Whether Report". Every paste opens on it
  too (2026-11-25): "Weekly Operator Brief", "Whether Leadership Update" and "Whether Board
  Memo" were three more product names for the same text, and the board memo's "Macro
  Posture", "Operating Threshold" and "Posture Flips If" kept retired slot words alive in a
  format the vocabulary test did not render.
- **Signal names are Funding pressure, Risk appetite and Long vs. short rates**
  (2026-10-09), in full on charts and in inline metrics alike; "Capital tightness",
  "Pressure" and "Appetite" alone are retired. The three watch pages keep their slugs
  (`capital-tightness-watch`, `risk-appetite-watch`, `yield-curve-flip-watch`) and are titled
  "Funding pressure watch", "Risk appetite watch" and "Long vs. short rates watch". Their
  fifteen area pages lead with the area a reader searches for: "Hiring and funding pressure this
  week" (`signalScenarioTitle`, 2026-12-02; "Funding pressure watch: Hiring" until then).
- **Operational transmission (signals to startup behavior)**: Plain-English explanations must
  translate signals into startup operating friction rather than financial market theory.
  Funding pressure captures *how forgiving time and capital are* (capital replacement cost and
  project payback speed); Risk appetite captures *customer and buyer scrutiny* (willingness to
  buy new software vs. freezing budgets). Operating rules frame guidance around rewarded
  behaviors (e.g. short payback, retention, uptime) vs. penalized behaviors (e.g. fixed
  headcount ahead of revenue, unvalidated multi-quarter bets).
- **The five areas are Hiring, Roadmap, Fundraising, Spending and New bets**
  (`decisionAreaLabel`). Slugs (`product-tempo`, `capital-raising`, `burn-discipline`,
  `expansion-bets`) are contracts and stay; no surface prints them or a verb-phrase stand-in
  ("Raise money", "Approve new spend"). `tests/repoRules/readerVocabulary.test.tsx` bans the retired names.
- **The call has three bounded-state markers**: certainty (input confidence), flip, and
  transition. "Flip" is the call/decision reversal (bounded decision slot "Reversal");
  "transition" is the forecast-outcome change (stuck forecast indicators). If they
  diverge, flip describes the call reversal, transition describes forecast changes.
- **The distance from a change line is "Next change" where the value names the change, else "Room before a change"** on screens, gauges, pastes and
  email (2026-10-28; "Margin" until then, which a reader took for a profit margin),
  answered "Plenty", "Some" or "Little" after the label, with the nearer score's points where
  the surface holds them. The bands said "Clear of / Within reach of / Close to the line" until
  2026-11-03. "Confidence" (and "Call certainty"
  before it) are retired as reader labels: the number is a distance, not a probability
  (`/calibration`), and "Confidence: Low" beside "Freeze new commitments" read as the product
  doubting its own advice. API and JSON fields keep `confidence`; the mapping is in
  `docs/developer/api-reference.md`.
- **Three data nouns, three jobs** (2026-10-30). *Score* is one of the two 0–100 numbers
  (Funding pressure, Risk appetite). *Reading* is this week's data as a whole, the thing with a
  date. *Signal* is an underlying series (CPI, VIX, a credit spread), and appears in reader text
  only on `/signals`, where the page is about the series themselves. A sentence that says "the
  signal moved" when it means a score, or "the reading is 90" when it means a score, is the
  drift this names. Existing copy is swept as surfaces are touched; new copy follows the rule.
- **The hold lifts at the restart line** (2026-10-30). "Resume line" / "Resume when" became
  "Restart line" / "Restart when": in the Hiring row the label read as a CV line, and the label is
  scanned alone in a table cell. The identifiers (`resumeWhen`, `resume`, `resumeLine` in JSON) are
  contracts and did not move; only the words a reader sees did. The verb stays "restart" too, so a
  row never mixes "Restart line" with "Resume hiring".
- **Say the number or the verb, not the line** (2026-11-03). The brief explained its own
  mechanism in most sentences: "24 pts away from its restart line", "No new line was crossed",
  "5 pts above the change line", "Clear of the line", a key to "what the three lines do", and
  "an email the day a line is crossed" under every page title. A reader asks what to do and
  what would change it, so a sentence says the area's verb ("Hiring — a rare move from restarting",
  "No area paused or restarted since Sep 30") or the number ("risk appetite is 55, above 50"). "Pause
  line", "Restart line" and "Change line" stay as labels beside a number (a ladder tick, a
  table header in exports, a chart), and the method sections (/about#method, /signals) are where
  the lines are explained. A new sentence that needs "line" to make sense is a sign the number
  or the verb is missing from it.
- **A distance says how big a move it takes** (2026-11-03). The two scores are 0–100 numbers no
  reader has a feel for, so "11 pts from pausing" and "Risk appetite 3 pts from Freezing" gave a
  size with nothing to hold it against. A badge, the band above the card and the trust strip say
  how often the month-end record since 2012 moved that score that far in one month: "a common
  move" (at least 1 month in 3, so a quarter's plan should expect one), "an unusual move" (at
  least 1 in 12, about once a year), "a rare move" (less often), "a record move" (never). The
  points stay beside a scale, on the ladder and in the area table. A market move leads with the
  size a reader meets in the news ("Less than one quarter-point Fed cut turns conditions Stormy")
  and names the instrument after it, with the count as a ratio ("about 1 month in 6 since 2012").
  Both are counts of past months in either direction, never a chance: no "likely", no odds.
  `describeScoreMoveBand` and `describeRateMoveInFedSteps` in `lib/report/scores/marketMoveScale.ts`.
- **One side of a rule per area** (2026-11-03). Only one side can change an area: an area on hold
  changes when it restarts, any other area when it pauses. A row, a paste and a score line print
  that side alone, with its number and distance ("restarts below 66 (24 pts away)", "Pause if:
  Risk appetite < 44 (9 pts away)"). Both sides print on `/operate`, where a reader sets rules of
  their own. `docs/decisions/feature-log/01-product-surfaces.md` §1.1.101 has the before and after.
- **The guard reaches the content layer too** (2026-10-30). `tests/repoRules/readerVocabulary.test.tsx`
  renders `app/` routes, so it never saw the article bodies, resource metadata or downloadable
  templates — and that is where the retired words survived longest: one public memo carried
  "Posture at quarter end: Defensive · Confidence: MED" and "the call moved off Expansion".
  `tests/repoRules/contentVocabulary.test.ts` now scans `content/**/*.json` and `public/downloads/*.md`
  for the retired senses (not the bare word: "compliance posture" is ordinary English). Slugs,
  paths and JSON keys stay as they are — they are contracts, not copy.

## Headings (h1–h4, eyebrows, section labels)

Headings are the scan path: an operator reads the heading, decides whether the block matters
this week, and moves on. Nine rules, each written after a real drift (the first eight by the 2026-09-02
inventory of every heading in `app/`):

- **A heading names what the reader gets, in the reader's words.** No codenames, framework
  terms, or engine vocabulary. Retired from user-visible text: "Decision contract" (now "This
  week's bounded call"), "Continue decision flow" ("Where to go next"), "Epoch" ("period"),
  "Transmission Synthesizer", "Operator Loop", "Canon references", "Included instruments",
  "Other handoffs", "Red-Team" and "Stress-Tester" (both "Plan stress test"), "Post-MVP", and a
  visible "Primary keyword:" eyebrow. Invariant 9 in `tests/repoRules/architectureInvariants.test.ts`
  fails on any of them in a non-comment line under `app/` or `lib/`.
- **Eyebrow classifies, heading states, description elaborates.** The eyebrow is the shortest
  of the three. Never put the sentence in the eyebrow and the label in the heading — "Escalate
  only if one question remains" over "Decision help" was the inverted case.
- **A nested section does not restate its host.** Inside a stepper step or a panel that already
  names it, pass `hideHeader` (`docs/agents/ui-ux-standards.md` → XI) or give it a strictly
  more specific title. Four "share" headings on one `/operate` step was the failure case.
- **A page does not narrate what its structure already says.** The "On this page" index names the
  sections, a table caption names the table, a heading names the section; a summary or intro line
  that lists the same things is the outline read aloud. The intro summary states the page's job
  instead — `/signals` says "The evidence behind this week's guidance", not "What moved, why it
  matters, and what would change the guidance", which was the index as a sentence (found
  2026-10-04). Same rule for a caption narrating controls the rows already show: the `/share` tag
  table's caption pointed at its own copy buttons.
- **A page does not announce itself.** "This page lists what is stored…", "This guide explains
  how…", "so this page tells you which of those have moved", "Here is what this week's conditions
  say…", "Whether serves the guidance through…": cut the announcement and print the content, with
  the subject (the guidance, the reading, the record) as the subject. A status line drops the
  narrator too: "Showing Mar 2020", not "This page is showing Mar 2020". Still fine: the publisher
  speaking for its own practice on `/about`, `/signals`, `/calibration` and `/history` ("We re-scored
  the record…"), "this site" as the party the privacy policy is about, and a pointer that carries
  information ("the table below has every value"). `tests/repoRules/readerClauseShapes.test.tsx` holds the
  announcing verbs (found 2026-11-09).
- **A title gives a person's verb only to a person.** A brief, a filing, a record, a reading or a
  post cannot say, tell, warn, think or want anything; a title that has one do it gives the thing
  a mind and hides who acted. Name the thing or the fact instead. Found 2026-11-12: "{company}:
  what its filings say about hiring and spending" is now "{company}: hiring and spending in its
  filings"; "What did the brief say in an earlier month?" is "What was the guidance in an earlier
  month?"; the fact "Warned a month ahead" (the readings warned) is "Near the line the month
  before", which is what it counts; the legend "Told founders to grow faster" (the posts told) is
  "Advice to grow faster". A person keeps their verbs ("Sales says…", "why a board trusts…"),
  verbs a thing can do are fine ("What the record shows"), and a participle on a noun is not a
  clause ("Recommended tools"). A title that opens on a past-tense speech verb has no subject, so
  the reader supplies the nearest thing: give it one. `tests/repoRules/titleSubjects.test.ts` reads every
  title in `app/`, `lib/` and `content/`.
- **Sentence case everywhere.** Capitals only for proper nouns: Whether, Room to move, the
  weather regime names, FRED. No all-caps in source — `.type-eyebrow` uppercases in CSS — and no
  emoji in a heading or label.
- **One name per thing, across surfaces.** The box that takes a plan is "Check a decision" on `/`
  and `/operate`; the single-decision block is "This week's bounded call"; a per-area list is
  "Bounded calls". Slot labels come from `DECISION_CONTRACT_LABELS`, and a Title Case variant
  ("Action Now", "Pause Guardrail") is still a synonym — Invariant 8 matches case-insensitively.
- **Counts and states live in a badge, not the heading.** "3 DECISIONS NEED ATTENTION" became
  "Decisions to reconsider" with a count badge beside it, and a zero state never asserts a
  problem.

## Sentence shape (2026-10-09)

From a line-editing pass over every rendered string, run the way it was run on the owner's other
sites. `tests/repoRules/readerClauseShapes.test.tsx` holds the first two rules; the rest are for review.

- **A list is one kind of phrase.** All noun phrases or all wh-clauses, or a full sentence. "Look
  up what the guidance said in any past month, and how it held up." and "This week's guidance, why
  it changed, and how much to trust it." stapled a wh-clause onto something else. A real question
  ending in "?" is fine.
- **A gloss is printed once.** Define a term the first time a page uses it and drop the repeats;
  "79 (money is hard to raise) then and is 90 (money is hard to raise) now" said it twice. A
  reading goes after the rule as its own sentence ("… is above 76 or …. Funding pressure is 90
  now."), not in parentheses inside it.
- **Each block adds information.** An area summary below a condition stamp names the held areas
  without repeating the weather label. A guide's body develops its summary with examples or
  instructions; do not append generic essays or a second forwardable summary. A template asks
  for the reader's inputs without repeating the definitions above it. When shortening a resource
  article heading, keep its old section link in the content's optional `anchor` field.
- **A clause sits next to its noun.** "Venture-backed U.S. companies with one to two years of
  runway, whose next raise depends on what capital costs" read the raise onto the runway; it is
  "… and a next raise that depends on what capital costs". Where moving it reads worse, split it
  into its own sentence.
- **One idea per sentence.** A ", which…" or ", where…" aside on the end, a ", meaning…" tail, a
  dash aside in the middle, or 30+ words carrying two ideas: split it.
- **A contrast earns its negative half (2026-11-09).** "X, not Y", "rather than Y" and "instead of
  Y" ran to 106 lines in 35,000 rendered words, seventeen of them in one guide. Keep the negative
  only when a reader would otherwise assume Y: "a distance, not a probability", "shown, not
  counted", "not guidance we published at the time". Where Y is a strawman ("evidence of control
  rather than statements of intent", "a quarterly job, not a one-time setup task"), state X and
  stop. The same pass cut "actually" as an intensifier and the em-dash aside in a prose sentence,
  which is a colon, a full stop or parentheses. A dash stays in a label ("Layer one — market
  conditions") and in a stored record.
- **Not staccato.** Splitting stops at one idea per sentence; a page of five-word sentences is as
  hard to read as a page of clauses.

## Machine tics (2026-12-22)

The owner asked for the "Claude/ai copywriting tics" gone from the whole site. Most of these are fine
once. Repeated on every page they are what makes copy read as generated, so judge by frequency.

- **Contrast pairs.** "Judge commitments in total, not one line at a time" is now "Add up every
  commitment before judging any of them". The rule above still holds: keep the negative half when a
  reader would otherwise believe it.
- **Denial tails.** A sentence that only says what a thing doesn't do ("It does not rank your
  backlog"). One plain limit per page is enough.
- **Semicolon joins.** "Do X; do Y" is two sentences, or one with "and" or "because".
- **Stacked gates.** "Only when", "only after", "only if". Usually "when", "once" or "if" says it.
- **The ", so …" tail** on sentence after sentence. Often the first half was enough.
- **Threes and matched halves.** "Delivery, retention or the next milestone"; "the evidence that
  promotes the bet and the condition that stops it". Name the one that matters. A list that counts
  real things (the five areas, a form's fields) stays.
- **Closing maxims.** "Layoffs are a cash decision with a long shadow." Say the fact or stop.
- **Stagey verbs.** Evidence that "carries", a plan that "rests on", runway that is "bought". Use the
  verb a person would.
- **One skeleton for every item.** Eleven toolkits shared "When conditions say slow down, A; when they
  say speed up, B". Replacing a tic with another uniform shape is the same fault.

`tests/fixtures/copyTics.ts` puts a ceiling per page on the four a pattern can see. The rest are for
review.

## Talk to a founder (2026-12-23)

The owner's note on the pass above: still too stiff and literal, and things act like people too often.
That pass counted repeated shapes. It left alone a line that was correct, unrepeated and that nobody
would say out loud, and most of those were chart captions, labels and generated status lines.

- **Say it the way you'd say it to a founder.** "Each drawing is that score over the 6 month-ends
  before the change and the change month, with the side it left up" is now "The small charts show the 6
  months leading up to each change". Skip precision the reader has no use for, and don't explain a
  chart anyone can read. Contractions are fine. Use "we" for what we do and "you" for the reader.
- **Only people act like people, in body copy as well as titles.** Scores, conditions, weeks, briefs,
  pages, rules and filings don't read, say, hold, stand, agree, know, wait or change their mind. "Those
  month-ends read Cloudy" is "those months come out Cloudy", "The guidance stands" is "The guidance
  hasn't changed", "until the scores agree" is "until the two scores point the same way". Dead
  metaphors nobody notices ("rates fell", "the chart shows") stay.
- **Plainer never means stronger.** A caveat, a count, "in this sample" and an admitted miss keep
  their meaning.

`tests/fixtures/copyTics.ts` fails a page on the clearest of these ("read Cloudy", "the guidance
stands", "conditions held", "the scores agree", "the site reads"). Stiffness needs a reader.
