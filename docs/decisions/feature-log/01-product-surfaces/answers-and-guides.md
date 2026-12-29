<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: answers, guides and the reading list

`/answers/*`, `/resources/*`, and `/concepts` with its study of startup advice.

### 1.0b What the reader may hear, by role and on the brief (2026-10-31)

A role selection on Guides (`/resources?stakeholder=<slug>`) opens the role's panel and, under it,
a thread of the pushback, competing takes and questions the published lines tend to bring in the
room and the reply each line gives (`HearingThread`,
`app/resources/components/guidedTranslationPanels.tsx`). The copy lives beside the role's bullets
in `app/guides/stakeholderGuides.ts` as `hearing: { from, question, answer, area? }[]`. The
homepage prints the same pairs as its seventh section (`#what-you-may-hear`, §1.1) when a pause
line is crossed.

- **Two bubbles per exchange, one component.** The group speaks on the left, in a recessed bubble
  with a square bottom-left corner and the speaker's name in a sentence-case eyebrow (`type-eyebrow`);
  the published reply sits right-aligned on the panel surface with a square bottom-right corner under
  a `What to say` eyebrow. `HearingBubbles` (`app/components/ui/hearingBubbles.tsx`) draws both
  surfaces, so Guides and `/` cannot show the same pair two ways.
- **Pushback, takes and questions in the speaker's voice.** Entries include objections ("This role
  is too important to wait…"), market takes ("Public markets bounced this month…") and direct
  questions ("Are we pausing everything, or just hiring?"), so the reader is ahead of what comes up
  in the room rather than only polite questions about the rules. The speaker is a function ("Hiring
  manager", "Investors", "Budget owners", "Board"), never "your CFO". Every reply restates a
  published line and promises no outcome; `tests/guidedTranslationRouting.test.ts` holds both
  statements and questions, the non-empty reply, the speaker and the badge length.
- **`area` tags each exchange.** Every one of the five decision areas carries tagged exchanges
  across the role guides. Neither `/` nor `/roles` prints a selection of them any more
  (2026-11-11), so `selectHearingForAreas` is gone; the role panels on `/resources` print each
  guide's exchanges and list the other five roles to switch between.
- **Stage-only views keep no thread.** The hearing content is role-scoped, so `?stage=` alone
  renders the stage panel and its per-team guidance, not a thread.
- **No mascot.** The product's one drawn vocabulary is the weather glyphs (`ConditionIcon`); a
  character on a decision page would be ornament the page has to carry. The initials badge is the
  thread's identity. A mascot belongs, if anywhere, in a share artifact or a first-visit empty
  state, neither of which this surface has.

### 1.1.37 Pages reached from search open on the brief's card (2026-10-06)

Answer pages (`/answers/*`) and signal watch pages (`/signals/[cluster]`) are where most strangers
meet the product, and each opened in its own frame. Answer pages led with a generic header and a
"Short answer" box of advice that holds in any week, with the week's conditions in small print further
down. Signal watch pages led with a bare heading, then a bulleted block that put the call-change line
under an area's resume label.

- **One card.** Both open on `DecisionHero`, the card the brief opens on, with two optional props:
  `question` (the page's question or signal, set as the heading above the call) and `lines` (the
  lines the answer holds between). The stamp, the trust strip and the screenshot caption come with it.
- **Answer pages.** The card shows this week's answer for the page's decision areas
  (`payload.currentCall`), its Do now / Pause if / Restart when lines, and the page's enduring
  `shortAnswer` under the call. Copy decision brief and the related questions follow the card.
- **Signal watch pages.** The card shows the week's call with its Pause if and Conditions change if
  lines; the signal's own reading follows it. `DecisionContractBlock` had no caller left and was
  deleted, along with the unused `ResolutionCompassGlyph`.
- **Scenario and toolkit pages** keep their frames. Scenario pages read build-time payloads that can
  lag the live week, so a live stamp beside them could disagree with the text. Both lose the
  button-shaped pills and capitalised badges they used for plain facts (freshness, trust, time,
  participants), and toolkit pages lose the back link that repeated the breadcrumb.

### 1.1.40 The governance guides: one copy of each section, the reference folded (2026-10-06)

The three `/resources/*` governance guides ran to about 12,000px on a desktop and 18,700 on a phone.
Four reference sections (the board Q&A, the anti-patterns, the 12-month cadence, the director
checklist) were the same 945 words on all three URLs. A sentence splitter re-cut every paragraph into
two-sentence chunks on ".", "!" and "?", so a quoted question printed a lone "," or "'" as its own
paragraph. The parent guide listed itself under "Related pages". None of the three said what
conditions were.

- **One copy.** The four shared sections live on the parent guide; the framework and reversibility
  guides link to them (`updatedAt` 2026-10-06 on both).
- **Reference folded.** A section can carry `reference: true` (`lib/resourceContentSource.ts`). The
  argument reads open, then its closing note, then the template CTA, then a Reference section of
  closed disclosures. The index lists the argument, then the reference on one line.
- **As written.** Paragraphs render as authored. "Back to top" (eleven per page) is gone.
- **This week.** The header states the week's conditions and what they mean for last week's decisions
  (the sentence the articles already print), with the record date and a link to the brief. It
  replaces the "Start from Weekly Brief" and "Return to Planning" pills (AGENTS.md, "Thin SEO page").
- Measured on the parent guide: 12,013 → 7,034 px desktop, 18,762 → 11,139 px phone. Tests:
  `tests/resourcePillarPage.test.tsx`.

### 1.1.64 `/concepts` tests whether advice moves with the conditions (2026-10-09)

The owner's question: advice presented as timeless often changes with the factors Whether measures.
The page now tests one form of it, in its H1 ("Does startup advice follow the market?"): advice on
hiring, raising and spending should track the conditions, and method advice should not. The SEO
title stays "Product Management Reading List, Dated by Market", the phrase people search.

- **One tag per entry.** `stance` is `expand`, `conserve` or `craft`, defined once in
  `lib/adviceStance.ts` with a one-line rubric, so a larger corpus classified on another branch can
  import the same definitions. `stanceBasis` is the line of the argument the tag rests on, quoted
  (15 words at most) or paraphrased, and each entry prints it. The reader's word is "advice" or the
  tag's label; "stance" stays out of reader text (`tests/readerVocabulary.test.tsx`).
- **Eleven capital texts and a second source kind.** `kind: "canon" | "investorMemo"`; a memo meets
  five criteria written in the module comment (public primary source, dated to the month, from a
  venture firm or its founders or partners to founders, a capital prescription, shown to have
  circulated). Memos are described by what they say, with no motive attributed. Added: Graham's
  "Startup = Growth" and "Default Alive or Default Dead?", Agrawal's "The SaaS Adventure" (T2D3),
  Gurley's "On the Road to Recap", Hoffman and Yeh's Blitzscaling, Sequoia's "Coronavirus: The
  Black Swan of 2020" and "Adapting to Endure", Sacks's "The Burn Multiple", Andreessen's "It's Time
  to Build", Lightspeed's "The Upside of a Downturn" and Meta's "Update on Meta's Year of
  Efficiency". Left out, with the reason in the module comment: Sequoia's "R.I.P. Good Times" (no
  primary copy of the slides), YC's 2022 letter (public only as TechCrunch's reproduction), Feld's
  Rule of 40 post (argues both ways), Gurley's "Investors Beware" (addressed to investors), Graham's
  "Founder Mode" (not about capital) and Craft's 2022 slides (no dated primary copy).
- **What the record shows.** The section lead is `describeCanonBaseRate`: the share of Sunny months
  and of Freezing or Stormy months, then the share of Expand texts in Sunny months, of Conserve
  texts in Freezing or Stormy months and of Craft texts in each, a verdict that needs a ten-point
  lean, and how far one text moves a share. On 2026-10-09: Sunny months 59%, Freezing or Stormy
  37%; Expand 3 of 4 in Sunny months (75%); Conserve 5 of 7 in Freezing or Stormy months (71%);
  Craft 55% and 40%. The plane (`app/concepts/advicePlane.tsx`) draws every placed text at its
  scores on /history's plane, with shape for the advice and an sr-only table; the base-rate table
  has one column per tag.
- **Lag and which score** (`lib/productCanonMeasures.ts`). Months from the latest change in
  conditions (median 10.5, range 2–16, 6 of 11 capital texts), from risk appetite's last crossing of
  50 (median 3, range 2–13, 7 of 11) and from funding pressure's last crossing of 70 (8 months, 1 of
  11), each saying why the rest are out. Risk appetite alone sits on the advice's side for 7 of 11
  capital texts and funding pressure alone for 5, printed beside each score's share of all months
  and flagged as too few to rank the two.
- **Same decision, opposite advice.** Four pairs, chosen in both directions: two where the
  conditions differed (T2D3 and Lightspeed on hiring; Blitzscaling and Meta on speed or efficiency)
  and two where they did not (Graham's two essays, both Sunny; Andreessen and Sacks, both April
  2020).
- **What this does not show.** A small, chosen sample; publication is not adoption; memos from the
  same weeks are not independent; co-occurrence is not cause; nothing before the record; tags are
  judgment calls, with the rubric printed. "A reading list, not evidence for the guidance" stays in
  the intro.

The archive's year pages head the section "From the reading list, published in {year}", since a
memo is not product writing. `tests/productCanon.test.ts` holds the tags and bases, the computed
shares against an independent count over the record, the copy against the builders' sentences with
no count typed into the route, the pairs against the list, one H1 and the plane's sr-only table.

### 1.1.75 `/concepts` counts every post, not only the famous ones (2026-10-13)

The curated list in §1.1.64 tags texts chosen for being widely read, and its own limits say a
systematic sample could lean differently. This is that sample: a pre-registered corpus study of
every dated post in twelve archives from ten venture firms, January 2012 to September 2026, asking
whether advice to founders moves with funding pressure and risk appetite.

- **Registered first.** `docs/research/advice-corpus-preregistration.md` was the branch's first
  commit, before any post was fetched for its text: hypotheses H1–H5, sources and exclusions, the
  rubric (the prompt's SHA-256, which `tests/adviceCorpusRubric.test.ts` holds the code to), the
  analysis plan, and what would count against each hypothesis. Seven deviations are recorded in its
  §11, among them the rubric revision the validation forced (D4).
- **Pipeline** (`scripts/advice-corpus/`, `bun run advice-corpus:*`). robots.txt first, one queue
  per host at most once a second, a descriptive User-Agent; raw pages and text cached in the
  gitignored `.cache/advice-corpus/`. A keyword-and-embedding prefilter picks what the local model
  reads, plus a seeded 10% of the rest to measure what it misses. Labels come from the local model
  (named in the documents); the hand labels that validate them and the analysis are frontier work.
- **Data.** `data/advice-corpus/posts.json` holds derived metadata for every classified post (no
  text; quotes of 15 words at most). `monthly.json` is generated from it alone (firm-weighted shares
  by month, quarter and funding-pressure era); `tests/adviceCorpusData.test.ts` runs
  `bun run advice-corpus:check`, so the two cannot drift.
- **The section** (`app/concepts/adviceCorpusSection.tsx`), after "What the record shows" on `/concepts`: quarterly
  expand and conserve shares under quarterly funding pressure, two panels on one time axis, the seven
  changes in conditions as vertical rules named in the caption, an sr-only table of every quarter,
  and a native tooltip per quarter. Shares come from `monthly.json`; funding pressure and the
  changes come from the month-end record at render, so the chart cannot disagree with `/history`.
  The two series are ink and dashed ink, not hues: every hue on the site already names a set of
  conditions or a line state.
- **Documents served from the site.** The repository is private, so the pre-registration and the
  results are served as plain text at `/research/advice-corpus-preregistration.md` and
  `/research/advice-corpus-results.md`, from `lib/research/adviceCorpusDocs.ts`.
  `scripts/research/publishResearchDocs.ts` (renamed from `publishPremiseTestDocs.ts`, now one
  registry for both studies) builds it; `tests/adviceCorpusDocs.test.ts` fails when it and
  `docs/research/` differ.
- **One stance vocabulary.** `lib/adviceStance.ts` keeps the reading list's one-liners and adds each
  stance's registered corpus wording (`corpusDefinition`), so both import one module. The known
  difference is written there: the one-liner puts "focus" under conserve; the corpus has no word
  for it.
- **What it found** (`docs/research/advice-corpus-results.md`). 8,777 posts in the corpus, 2,598
  classified, 407 capital-relevant and addressed to founders. H1 (less expansion advice when funding
  pressure is above its line), H2 (more conservation advice after the July 2022 crossing) and H3
  (stance follows funding pressure more than risk appetite) count against; H4 (craft does not move)
  is inconclusive; H5 (metrics) shows no shift. Stance labels agree with the reviewer at kappa 0.523,
  below the registered 0.6, so every verdict is stated as resting on them. The section prints the
  era shares from `monthly.json` and those limits; the curated list's "A small, chosen sample" limit
  now points at it.

### 1.1.128 When to raise is answered by the reader's cash (2026-12-29)

"Should startups raise capital now?" opened on "Not this week: fundraising is on hold." A founder short on cash read
"wait", and only the last line of the card said not to. The hold also has no end anyone can name. The owner asked for the
date the founder's own cash sets to come first.

- **Three pages open on cash, in any week.** The raise page: "Raise now if you're down to 12 months of runway." The Series A
  page: "Yes, if you have growth you can repeat.", then when to start. The runway page: "About 12 months when you start
  raising." The card then gives the two months behind the 12, a link to change them in the runway planner, what the week
  adds for a reader with more runway, and the week's own lines. `CASH_FIRST` in `lib/answers/thisWeeksAnswer.ts` holds
  the words; `get_answer`, the FAQ markup and the copied brief read the same object.
- **The months are the planner's.** `STARTING_RAISE_LINE` is what the planner starts from: 6 to close and 6 left over.
  They are starting guesses, so the reader is told they can change them.
- **A hold says where it ends.** Wherever the page or a paste states the fundraising hold for one reader's company, it
  adds: "Cash sets the date: start raising when runway is down to about 12 months, even if fundraising is still on hold."
  `describeHoldLimit` writes it, for fundraising only and only while it is on hold. It is on the brief's rows, the
  decision check, the other answer pages that find fundraising on hold, the fundraising signal pages, the Monday email,
  Slack, the slide, the embed, `/brief.md`, the portfolio note, the board memo and `areas[].holdLimit` in the agent state.
  The team note leaves it out, because it goes to a whole company.
- **Not changed.** The scores, the rules, their lines and the actions. Published briefs keep their words. The Fed's rate
  projections were considered beside the restart line and left out: they need a new source, and a path for rates beside a
  restart line reads as a forecast of when funding returns.

Guarded by `tests/app/answers/answerLeadParity.test.tsx` and `tests/lib/report/company/holdLimit.test.tsx`.
