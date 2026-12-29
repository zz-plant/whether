<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: agents, APIs and search engines

What an assistant or crawler reads: agent formats, `/brief.md`, `get_answer`, page titles and structured data.

### Caller-owned decision checks and advisory artifact audits (2026-10-17)

`GET /api/agent?format=jev` supports optional Jev/Clef/Flash/Omni model selection;
audio/video templates require Omni. Eight typed questions separate missing action and
reversibility evidence from the plan judgments. The caller adds the text or clip and
calls its own provider; Whether receives neither. `automationReady` remains the existing
publish-readiness judgment. No model runs on the report read path or determines the guidance.

The existing `audit:jev-copy` contributor command also reviews a generated brief against
its paired canonical document, checks an actual local screenshot, ranks supplied evidence
with a separate support test, and runs labeled model comparisons. These remain advisory,
outside automated delivery and the offline deploy gate. The generator writes the exact
document identity beside its text so audits refuse mismatched readings before inference.

Since 2026-10-23 a `counterevidence` mode asks the third question per candidate — whether
a supplied passage's claim, if it holds, would weaken the call's operating implication —
and assembles the review packet deterministically (what could weaken the call, what backs
it, and the printed change line as the reconsideration line; nothing is generated). Human
labels on packet findings are kept in the committed reviewed-case registry
(`data/reviewed-cases/cases.json`, `bun run reviewed-cases:add`) and exported as
evaluation cases that `--mode eval` scores, so reviewed cases become held-out evidence for
routing and retrieval decisions. The source pool itself is built by `bun run evidence:pool`
(EmbeddingGemma 2, local Ollama): a recurring passage file is embedded against the call and
its change conditions, and the pool's side tags are retrieval hypotheses that the
counterevidence mode verifies. Contract, commands and evaluation limits: [decision models](../../../developer/decision-models.md).

### 1.1.57 Titles in the words people search, dated by the data (2026-10-08)

A crawl and a round of search research found the pages that answer high-demand questions titled in
the product's words: "Public SaaS Valuation Multiples", "Runway planner", "How much runway do we
need…", and eleven answers ending in "(Live operator answer)", which no one searches for.

- **A month in a title is a claim about the data** (`formatTitleMonth`, `withUpdatedMarker` in
  `lib/seo.ts`). It comes from the date of what the page prints, never the clock or a literal, and a
  page with no date gets no marker.
- **`/comps`** is "SaaS Valuation Multiples, October 2026", the month from the basket's `fetchedAt`.
  The heading carries the same month and the figures an "As of" line with that date and the source
  that answered (`MARKET_DATA_PROVIDER_LABELS`; the page said "Yahoo Finance" whichever did): "SEC
  EDGAR filings and Cboe delayed prices" by default, "Yahoo Finance" when the fallback answered. With
  no basket the title is "SaaS Valuation Multiples: Public SaaS EV/Revenue" and no month appears.
  Production served no basket from 2026-10-08, when Yahoo began requiring a cookie and crumb; EDGAR
  replaced it as the default source (`docs/agents/data-and-platform.md` → Market data provider).
- **Answers** end in "(updated Oct 2026)", the month of the reading they state
  (`reportData.treasury.record_date`).
- **Guides** end in "(updated …)" from their own `updatedAt` and print it under the heading, so the
  title, the page, `dateModified` and the sitemap name one date. The runway guide leads with "How much
  runway should a startup have?".
- **`/operate/financial`** is titled "Startup runway calculator: burn, raise timing and a memo". The
  heading keeps "Runway planner", the name the nav, breadcrumb and links use.
- **The hiring-freeze pair stays two pages.** "Should we freeze hiring this week?" is the answer, with
  this week's guidance; "Hiring freeze policy for high interest rates" is the guide, the standing
  policy for which roles to keep, gate behind milestones or pause. A canonical would drop one of two
  different questions from search. The answer already cited the guide; the guide now links back from
  its guidance block to every indexable answer that cites it (`selectAnswersCiting`,
  `lib/seo/relatedAnswers.ts`).
- **Published weeks describe themselves differently** (`buildPublishedBriefDescription`,
  `lib/report/publishedBriefs.ts`). The summary belongs to the conditions, so w40 and w41 shared one
  description; a week's description is now the guidance and what changed, or its first sentence, and
  the week's date leads when that would still be too long or match another week.

`tests/searchTitles.test.tsx`, `tests/compsAsOf.test.tsx` and `tests/snippetLength.test.ts` hold them.

### 1.1.77 `/brief.md` states the decision readiness verdict (2026-10-14)

On a live week with the scores close to a line, the home model's readiness verdict is Hold. `/brief.md`
printed "Margin: close to the line" in its trust line and "Data caveat: None." in its provenance, and
never the verdict (review of #1481).

- **The line.** `> **Decision readiness:** <Act | Act with caution | Hold>. <detail>`, directly under
  the trust line (`DECISION_READINESS_LABEL`, `lib/report/trustStatus.ts`). It prints
  `homeBriefModel.decisionReadiness` as the home model resolved it, with the hold and the structured
  freshness.
- **The data caveat keeps its meaning.** It says what the state of the data adds (§1.1.31a), and live
  data adds nothing, so a week close to a line prints a Hold verdict above a caveat of "None.".
- **One verdict.** `buildDecisionReadinessState` runs once, in the home brief builder. `/trust` built
  a second from the freshness label alone and without the hold, so a held week clear of the lines
  was Act there and Act with caution in the home model; it reads the home model's verdict now. On
  `/trust` the verdict sets only the shell's tone, and the trust strip replaces the headline that
  tone colours (§1.1.34), so `/brief.md` is the one surface that prints it. The homepage card does
  not draw it either, although `docs/one-screen-weekly-brief-spec.md` asks for it there.
- **Its wording, now that a reader sees it.** The Act detail ended "Nothing here argues for holding
  back this week", which read as this week's action under guidance to freeze new commitments. It
  ends "This week's guidance and its pause lines apply as written." The cached and within-reach
  details dropped the check time in parentheses, which the lines on either side already state.
- Tests: `tests/briefMarkdownRoute.test.ts` (a Hold week, an Act week, and the one builder).

### 1.1.84 Connecting an agent covers the CLI, not only the config file (2026-10-21)

The API page's connect section served the desktop-config era: one `mcpServers` JSON
block for Claude Desktop and Cursor's settings UI. A Claude Code user — a terminal,
no `claude_desktop_config.json` — had nothing to run.

- **A one-line `claude mcp add --transport http whether <url>`** now sits above the
  JSON block, which stays for the desktop clients.
- **A line points URL-reading agents at `/llms.txt`**: it lists every answer page
  against the question it answers and states how current the reading is (§ the
  llms.txt question router, `lib/seo/llmsTxt.ts`).
- `/share`'s "For agents, scripts and feed readers" remains the entry point that
  links here; no new page.

### 1.1.91 One action a week, on the API surfaces too (2026-10-27)

The headline stopped leading with the week's action on 2026-10-09 (§1.1.60), but eight surfaces kept
printing that action as the week's instruction. On the Oct 26 reading the page and the Slack post
said "Conditions are tightening. Commit to what protects income you have; new bets wait for cheaper
money." while the agent state's `guidance.call` said "Conditions are tightening. Freeze new
commitments and keep spend flexible."

- **The guidance** (`formatGuidance`) is now what the agent state's `guidance.call`, the CLI's `call`
  and `call.summary`, the `/api/decision` memo's `action`, the agent handoff's `decision_now` and
  `/trust`'s "What it would change" print. A surface without the homepage model resolves it with
  `resolveWeekGuidance` (`lib/report/weeklyBriefSnapshot.ts`), which reads the same call contract.
- **The headline's action** (`weeklyHeadline(…).action`) is what the investor update's "Our operating
  response this month", the embed's JSON `actionNow` and the agent tools' frozen-brief `actionNow`
  print.
- **The frozen record** still stores the action as `actionNow`. It is the source of the week's
  direction and a held week's headline, and no surface prints it on its own.
- `tests/weeklyClaimParity.test.tsx` holds the agent state, CLI, memo and investor update to the
  guidance, and checks the agent state, memo and investor update for the second action.

### 1.1.109 Questions as people ask them (2026-11-25)

The owner asked, overriding maintenance mode, for the site to ask and answer the way an operator
would out loud or in a Slack message, without suffering its own vocabulary, and for better
semantic SEO throughout with no new pages. The rules are in `docs/editorial-guardrails.md`
("Questions and answers, as people say them") and `docs/seo/quality-gates.md` ("Semantic gates").
A section that answers a question is headed by it, and its first sentence starts with the answer.

- **`/`.** "What's on hold?" lists the held areas by name ("Nothing is on hold." on a Sunny week).
  The other headings follow the same pattern:
  - "What's changed since Oct 30?" answers with the two scores' moves.
  - "Why Freezing?" opens "Money is pricey, and investors won't go out in it."
  - "What would change our mind?" answers with the Conditions change if sentence, which no longer
    prints a second time under its own label.
  - "Has this happened before?" answers "Once: …", "Yes. …" or "Not since 2012: …".
  - "Can I get an email when conditions turn?" opens "Yes. …".
  - "What about our runway?" heads the runway fold.

  The questions and answers are built once (`app/homePageQuestions.ts`, the section model). The
  page and its JSON-LD both read them.
- **The report pages.** Each page's questions live in one object that the heading and the markup
  both read (`app/operate/planQuestions.ts`, `app/signals/signalsQuestions.ts`,
  `app/trust/trustQuestions.ts`, `app/components/history/historyQuestions.ts`,
  `app/calibration/calibrationQuestions.ts`, `app/brief/[week]/briefQuestions.ts`).
  - /operate asks "When does each area pause or restart?", "What should we stop, start and keep
    small?", "Does this plan fit this week?", "Want your own numbers?" and "How much runway should
    we keep?".
  - /signals asks "Why did the guidance change?" and "Has the recession warning gauge gone below
    zero in the past year?".
  - /trust asks "Can we trust this week's guidance?" and "Is the data current?".
  - /history asks "Has it been right?" (once; the intro no longer asks it too).
  - /brief asks "What happened next?".
  - The "On this page" indexes name the sections the same way.
  - Two suggested titles were declined. "When was it last like this?" claims recency, but the
    answer is the closest of a few hand-picked cycles. "Did it see the changes coming?" gives a
    record a person's verb.
- **Answer pages.** The lead, the copied brief and the FAQ answer start with this week's standing
  ("No, not this week: hiring is open until risk appetite falls below 44; it is 52.") and then
  the page's rule. Titles, questions and meta descriptions are unchanged: they are search
  contracts, and an older decision keeps the weekly number out of what crawlers cache.
- **Pastes and emails are messages.** The copy-brief Slack and agenda pastes, the Monday Slack post
  (`buildSlackBrief`), the frozen week's Slack and email exports and the Monday email all open on
  the week's answer: "*This week (Aug 28, 2026): put more into what's already working, …
  Conditions are holding.*".
  - The title moves to the source line ("Whether Weekly Brief · Source: …").
  - The "Guidance:" slot is gone. Do now / Pause if / Restart when and the links stay.
  - The Monday email's subject is the same answer.
  - `tests/fixtures/briefFormats.golden.json` moved only on those keys.
- **Structured data mirrors what is visible.** Each page with question headings carries them as
  `Question` / `acceptedAnswer` nodes in its page node's `hasPart`, with text from the same
  object. `tests/homeQuestionMarkup.test.tsx` and `tests/pageQuestionMarkup.test.tsx` hold each
  node to its visible heading and first sentence.
  - The homepage dropped a FAQPage of questions no section asked.
  - /operate's FAQPage now carries its three step questions.
- **Datasets say what they hold.** The homepage's "US Treasury yield curve snapshot" and /signals'
  "Macro signal evidence feed" are now named for this week's reading. /history's dataset names the
  month-end record. Each lists funding pressure, risk appetite (and on /history Room to move)
  with 0–100 bounds in `unitText` "points", its coverage, its download or API `distribution` and
  `measurementTechnique` → /about#method.
- **One set of terms.** `/about#method` defines the vocabulary's eight terms: the two scores, Room
  to move, Room before a change and the four conditions. Each is a visible `<dfn>` holding a
  sentence the site already prints, under one `DefinedTermSet` (`lib/seo/definedTerms.ts`). Pages
  point at the terms by id in `mentions`. The market concepts link to Wikipedia through
  `wikipediaTopic`, each title checked as a non-redirect. There is still no glossary page (§1.5).
- **Dates and links.** The dates a reading or brief belongs to sit in `<time dateTime>`. Links
  name their destination: "Why Freezing?", "Read that week's brief", "Read the week of Sep 14,
  2026", "Want your own numbers? →".
- **A shared brief opens on its area.** Copy brief's link carries `?decision=`, and
  `/brief/<week>` now marks that area's row and scrolls to it. This happens in the browser, so
  the frozen page stays one cached render. Its canonical URL ignores the parameter.
- **The builders' names stay out of the copy.** `tests/featureNameVocabulary.test.ts` reads the
  visible strings of the files this work touched and fails on the names it was specified under:
  lens, cursor, what-if, slider, region, overlay. Its first catch predated the work: the share
  panel's "Slack preview overlay" switch now reads "Preview in Slack".

Left out, each for a reason:
- The MCP `get_answer` tool still returned the answer pages' short answer without this week's
  lead, which was computed in `app/answers`, not in the shared answer object. Closed the same day
  (§1.1.110).
- `/api/cli/history` serves 12 month-ends, so /history's dataset `distribution` points at what
  exists. There is no full-record download.
- `llms.txt` is built without a reading. It asks "What's changed since the last reading?" and
  "Why these conditions?" as a person would.

### 1.1.110 `get_answer` opens on the page's sentence (2026-11-25)

The owner asked, overriding maintenance mode, to close the gap §1.1.109 left: the answer pages
led with this week's standing and `get_answer` did not, so an assistant quoting Whether opened on
a different line from the page a reader would open.

- **One function.** `describeThisWeeksAnswer` moved from `app/answers/decisionAnswerCopy.ts` to
  `lib/answers/thisWeeksAnswer.ts`, with `buildAnswerLead`, which picks the lead area, draws its
  row with `buildHomeAreaRows` and puts the week's sentence before the page's `shortAnswer`.
  `buildAnswerObject` calls it, and the page reads `leadAnswer` and `leadArea` from the object for
  its card, its copied brief and its FAQ answer.
- **What the tool returns.** `get_answer` gains `leadAnswer`, the sentence the page prints under
  its question. `shortAnswer` stays the page's rule for any week. `attributionSnippet` quotes
  `leadAnswer`: it is dated ("Week of …"), so the week's number belongs in it. The
  `answer-question` MCP prompt tells the model to open with it.
- **What did not change.** Titles, questions, slugs and meta descriptions: the meta description
  is still the page's `shortAnswer`, so crawlers cache no weekly number. `/llms.txt` and the tool
  catalog read the tool definition; the output schema lists the new field.
- **Held to it.** `tests/answerLeadParity.test.tsx` renders the page and calls the tool for two
  hiring questions in the bundled week (hiring open) and in a Freezing fixture week (hiring on
  hold). It asserts the card, the FAQ answer, `leadAnswer` and the snippet all open on the one
  sentence.

### 1.1.129 The raise answer asks "raise now or wait" (2026-12-29)

The owner asked for the gaps in a competitor comparison to be closed. One was that ten searches a
founder would type never returned whether.work. The read behind this entry is in
`docs/seo/search-console-read-2026-12-08.md`: the raise answer was missing from both search
indexes that could be checked, one page on another site was found naming whether.work, and the
answer's title used none of the words the ranking pages share.

- **Two titles.** "Should startups raise capital now?" became "Should startups raise now or
  wait?", and "Startup funding climate this week" became "How is the startup funding market this
  week?", because "climate" returned climate-technology pages. Slugs are unchanged. Each old
  wording is kept in `askedAs`, so `get_answer` still finds the page by it.
- **A description for search results.** Answer pages take an optional `searchDescription`, used
  only in metadata. Without one the description is still the short answer. It carries no weekly
  number.
- **Three questions and three watchouts on the raise answer**: when raising now makes sense, when
  waiting does, and whether it is a good time for a seed round. They hold in any week and predict
  nothing. The page's opening is §1.1.128's.
- **A footer link.** "Raise now or wait?" joins the footer's Guides column on every page, because
  Bing's copy of the site is mostly pages that every page links to.
- **`searchEngineNotice` on `/api/health`.** The daily notice to Bing passes without sending when
  `INDEXNOW_KEY` is unset, and nothing said so. The field reads `on` or `off`, never the key.
- **Out of reach from here.** Links from other sites, and asking a search engine to read a page
  again, are the owner's to do.

### 1.1.130 The daily notice to Bing is on (2026-12-29)

§1.1.129's `searchEngineNotice` read `off` on the live site: the notice had been built on 2026-11-26
and its key was never set. The owner asked for it to be switched on.

- **The key is in `cloudflare.config.ts`, for production only.** IndexNow's key is public: it proves
  the sender controls the site because `public/<key>.txt` holds the same text. Previews, tests and
  `serve:worker` have none, so only production announces pages.
- **The key file moved to the root.** It was served from `/indexnow/`, and IndexNow lets a key file
  cover only the addresses under its own folder, so a key alone would not have been enough.
- **What goes out.** The 02:00 UTC daily run sends the whole sitemap once, then only pages that are
  new or whose date moved. Bing shares what it receives with the other engines that use IndexNow.
  Google doesn't use it.
- **It says when it ran.** `searchEngineNoticeSent` on `/api/health` gives when a batch was last
  accepted and how many pages it named. A refusal or no answer fails the "Search engine notice"
  step, which emails the owner, and the next run tries again.
