<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: share, copy and exports

`/share`, every copy control, the slide, the brief card and link-preview images.

### 1.1.10 Copy controls that reported a copy that did not happen (2026-09-06)
A component-layer pass after the route consolidation. Eighteen surfaces route clipboard writes
through `useClipboardCopy`, which separates "clipboard unavailable" from "write failed" and drives
the "Clipboard blocked — select the text" fallback. Five hand-rolled `navigator.clipboard` instead,
and two of those five asserted success they had not checked:

- `shareBriefButton` — the `Copy Brief` control in `DecisionHero` and `CadenceCallCard`, i.e. the
  homepage hero — ran `void navigator.clipboard.writeText(text)` inside a try/catch and then set
  `didCopy` unconditionally. `void` discards the promise, so a rejected write is an unhandled
  rejection rather than a synchronous throw: the catch could never fire. The brief people paste into
  Slack reported "Brief Copied" whether or not anything reached the clipboard.
- `ExportBoardAnnexButton` on `/history` had the identical shape and the same unconditional
  `setCopied(true)`.

Both now go through the hook and show a failure state; `tests/clipboardFailureReporting.test.tsx`
pins the call shape, because the defect is the shape rather than the rendered output. The remaining
three hand-rollers were deliberate at the time: `CopyMeetingSlideButton` wrote rich HTML via
`ClipboardItem`, which the hook did not cover, and `/share` and `/embed` predated the hook and
handled their own failure paths.

**No hand-rollers left (2026-12-16).** `useClipboardCopy.ts` now owns the one clipboard write,
`writeClipboard(payload)`, which the hook's `copyToClipboard(payload, target)` calls: plain text (the
string every caller already passed), `{ text, html }` (one `ClipboardItem` with both, plain text
where that is missing or refused), or `{ items, fallbackText? }` (any `ClipboardItem` data, the
image card's `Promise<Blob>` included). It resolves ok only after a write resolved and never throws;
`isClipboardAvailable()` is the up-front check. The hook also takes `errorResetDelay` (a failure
returns to the resting label) and reports `failedTarget` (a list of buttons each showing its own
failure). `nativeShare.ts` owns the share sheet: `shareNatively(data)` calls `navigator.share`
before its first await, so it stays inside the tap, and answers `shared`, `cancelled` (a dismissed
sheet, `AbortError`), `failed` or `unsupported`; `canShareNatively` and `canShareImageFiles` are the
checks. Moved onto them, with what changed:

- `CopyMeetingSlideButton` — through the hook with `commitment: "copied_meeting"`, so the slide is
  still reported only after a write resolved. A refused write used to leave the button at rest with
  nothing said; it now says "Copy failed", as Copy Brief beside it does.
- `CopyImageCardButton` — the clipboard write and the share sheet through the helpers; the
  copy → share → download order, the "Image copied / shared / saved" labels and "Image did not
  render" are unchanged. A dismissed share sheet used to fall through to the download and count as
  a `copied_brief` commitment; it now returns the button to rest, with no file and no report.
- `TrackedDecisionsQueue` (the summary copy) and `HearingBubbles` (Copy script) — through the hook
  with `commitment: null`, as neither copies the week's guidance. The bubbles used to ignore a
  refused write; the pressed one now says "Copy failed" for 2.5s, like the summary button.
- `ShareBriefButton` and `SharePortraitCardButton` — their share sheet through `shareNatively`, with
  the same outcomes as before. `ReportCta` checks `isClipboardAvailable()` instead of reading
  `navigator.clipboard` itself. `/embed` is gone.

`tests/clipboardFailureReporting.test.tsx` now reads every file in `app/` and `lib/` and fails on a
`navigator.clipboard`, `ClipboardItem`, `navigator.share` or `navigator.canShare` outside the two
helpers; `tests/clipboardPayload.test.ts` exercises both helpers against a mocked `navigator`.

### 1.1.11 The share panel copied a blurb about the product, not the brief (2026-09-07)
`ShareRail` is the format picker DD-005 names, mounted once from `app/layout.tsx` so a panel opened
anywhere is the same instance. That global mount is also why it had no brief: it sits outside the
route's props. What it copied instead:

- **"Plain text" and "Slack format"** both emitted a fixed marketing sentence plus a URL
  (`"This week's macro brief — posture, decisions, and evidence."`). No call, no record date, no
  bounded conditions, no source. The one control named for transmitting the brief transmitted none
  of it.
- **"Decision card"** read `document.querySelector('[data-share-section="decision"]')`. No component
  in this app sets that attribute, so the control only ever copied its own fallback string,
  `"Decision card not found on this page."`
- There was **no preview**: the reader chose a format blind.

`lib/report/briefArtifact.ts` now holds the week as one `BriefArtifact` with three renderings —
Slack, Slide, Citation. A format may reorder or re-mark fields but may not drop the record date, the
bounded conditions, or the provenance line; `tests/briefArtifactFormats.test.ts` asserts that
across every format rather than per format, so a fourth inherits the rule. The provenance line
carries the snapshot state too: a brief pasted during an upstream outage says
`cached snapshot, not a live read` in the channel it lands in, not only on the page it came from.

The route publishes the object as a JSON island (`BriefArtifactScript`, read by `useBriefArtifact`),
which keeps the single global mount and replaces the DOM scrape with structured fields. Routes with
no weekly call render no island, and the panel falls back to the generic blurb — which is honest
there, and is why the presets now render only in that case.

Two things the live data surfaced:
- `call` and `actionNow` hold the same sentence on a week with no stage-scoped action, so the block
  printed it twice, once as `Operating call` and once as `Do now`. `DecisionHero` already suppressed
  the second line on exactly this test; the formatters now apply it too.
- The **citation** format refuses to imply a permanent record when none exists. `/` re-renders each
  week under one URL, and `data/published_briefs.json` holds one record and is deliberately never
  backfilled, so the no-permalink branch is the common case: it cites the live page and says the
  address re-renders, rather than minting a stable-looking reference.

### 1.1.12 One weekly call, four models of it (2026-09-08)
A follow-up to 1.1.11, which fixed the share panel and in doing so added a fifth family of
formatters. The export layer holds nine modules and ~1,370 effective lines, and the weekly call
had four independent input models: `briefBuilders` takes `(assessment, treasury, sensors,
macros)`, `weeklyOperatorBrief` takes an operating-snapshot payload, `meetingSlideExport` takes a
`MeetingSlidePayload`, and `briefArtifact` takes the presentation model. Four Slack builders, two
citation builders, three board/slide builders.

**Only the presentation half was unified, deliberately.** `buildSlackBrief` feeds the Monday
Slack post (`lib/slack/deliverSlackBrief.ts`), and `buildCallCitation` feeds `weeklyBriefSnapshot` —
both publish text that cannot be quietly changed afterwards: a sent post, a cited call. Changing
their output is a product decision about published records, not a refactor, so they are pinned
where they are. What
merged is the part with no such constraint:

- The share panel's "Slide" format and `CopyMeetingSlideButton` were emitting two different
  markdown blocks for the same week. The panel's carried the resume thresholds and a link; the
  button's carried neither. Both now compose `formatMeetingSlideMarkdown` through
  `briefArtifactToSlidePayload`, so the meeting slide gained the clears-when line it was missing
  and the snapshot marker. `tests/briefArtifactFormats.test.ts` asserts the two are byte-identical.
  (2026-10-06: the "clears-when line" was the flip conditions, printed as the restart line; it prints
  as "Watch this week" now, and the slide routes go through the same adapter. §5.3.1.)
  (2026-10-06: `buildSlackBrief` and `buildCallCitation` render the brief document now. The
  archive keeps every record it wrote; the records written after it carry the contract's call,
  and the stand-ins the script printed on live weeks are gone. §5.3.1.)
- The slide model had no field for the call, only `actionNow`. Mapping one onto the other dropped
  the headline whenever they differed, so the payload gained a `call` that renders as a stance line
  above the action — and is omitted when the two hold the same sentence.
- `DecisionHero` assembled a twelve-line `MeetingSlidePayload` literal at the call site, with its
  own fallback copy for the pause and reversal lines: a second definition of the week beside the
  route that publishes it. `CopyMeetingSlideButton` reads the island instead, and a test pins that
  the hero assembles no export payload of its own.

### 1.1.14 Two panels that were one change from failing the budget (2026-09-08)
`exportBriefPanel.tsx` (752 effective lines) and `evidenceSections.tsx` (747) both sat within fifty
lines of the 800-line `max-lines` budget on `app/**`. A file that close to a ceiling gets its next
change made under pressure to shrink rather than to improve.

`exportBriefPanel` was one component function with no internal seams. DD-015 proposed splitting it
at "six sibling blocks"; the sibling blocks were not the repetition. The repeated pieces were, and
they are now `exportBriefFields.tsx`: the two-column `ExportTargetGrid`, the read-only
`ExportPreviewPane` (twice), the `ExportDownloadButton` (nine times, each repeating the same
forty-character class string and the same arrow wrapper), and the override form — whose four
`useState` hooks became one `OverrideDraft`, with `isOverrideComplete` naming the rule that a
partial override states a deviation without saying who owns it or what would reverse it. 752 → 650.

`evidenceSections` was seven independent exported sections sharing two helpers. Split into
`evidenceSectionShared.ts` (the label map and the bullet-chart geometry),
`evidenceDecisionSummary.tsx` (the largest section), and the remaining five. 747 → 463.

Neither is a redesign: labels, classes and copy are unchanged, which is what makes the split
reviewable.

Also collapsed, same pass:
- The summary-card chain was four links — `MonthlySummaryCard` → `CadenceSummaryCardAdapter` →
  `CadenceSummaryCard` → `SummaryCard`. `CadenceSummaryCard` forwarded three props and added
  nothing, and the adapter's two arms rendered the same card: the props the second arm passed extra
  (`companionHref`, `sectionBuilder?.(summary)`) are already `undefined` in exactly the case the
  first arm handled. The wrapper is deleted and the branch is one call.
- `app/components/ParametricGraphic.tsx` deleted — 60 lines, no reference in app, lib, tests,
  scripts, or docs.

**Method note.** A first scan for unimported components flagged four `/signals` panels
(`timeMachinePanel`, `signalVisualizationSuite`, `regimeTimelinePanel`,
`advancedThresholdsSection`, ~1,050 lines). All four are live: `evidencePagePanels.ts` loads them
through `next/dynamic`, which a filename-based import search does not see. Check by exported symbol
before deleting a component.

**Resolved 2026-09-07:** the generic cadence layer is gone. Only `monthly` ever reached
`CadenceSummaryCardAdapter` — `monthlyActionSummaryPanel` was its one caller — and the `weekly`,
`quarterly` and `yearly` entries in `summaryCardCadences.ts` were exercised only by that adapter's
own test, which made the test the sole thing keeping three unrendered cadences alive. The API routes
for those cadences serve their data without rendering this card, so the layer was scaffolding for
surfaces that do not exist. `MonthlySummaryCard` now renders `SummaryCard` directly with its
sections inline; `cadenceSummaryCardAdapter.tsx` and `summaryCardCadences.ts` are deleted, and
`tests/monthlySummaryCard.test.tsx` keeps the monthly assertions that had a surface behind them
(section order, the `/api/monthly` link, the raw copy block, provenance). The chain that began this
pass at four links is one component and one card.

### 1.1.22 Every copy counts, and a copy is claimed only when it happened (2026-09-23)

The activation funnel defines commitment as a copy or a subscribe, and only `/share` reported a
copy. Copy Brief, the sticky strip, the share rail, the slide button and every `/operate` export were
invisible to it, so 30 days read 554 homepage visits and zero commitments, and a product problem could
not be told from a measurement one. The shared clipboard hook now takes a `commitment` and reports it
once the write resolves; `/share` uses the same path instead of its own effect. Callers whose copy is
not the guidance (an article anchor, the blank template, the preview-only mockup) pass `null`, and
`tests/copyCommitmentCoverage.test.ts` requires every caller to say one or the other.

`CopyMeetingSlideButton` showed "Copied the slide" after a failed rich copy whether or not its
plain-text fallback worked, the 1.1.10 defect in the one control that did not use the shared hook. It
now claims and reports a copy only after a write resolves.

### 1.1.25 The brief card says what the exports say (2026-09-29)

`/api/image/brief` — the PNG `/share` lists and the card a Slack channel or link unfurl shows — set its
confidence chip and its data line at 12–13px (about 5px in a feed) and spent its middle on one of the
two scores, beside a gauge whose end labels were bare numbers. It never said where either score sat
against the line that changes the call, so the number could not be acted on. It now draws both readings
the way `/share` and every paste print them: the value, the pause line and the distance to it, the resume
line and the distance to that. `buildScoreReadings` (`lib/export/scoreReference.ts`) returns those parts
and `buildScoreReferenceLines` joins the same parts, so the card and the paste share one derivation;
`tests/briefImageRoute.test.ts` fails if they drift. Nothing on the card is under 22px (the weekly card's
floor), and the call is sized by the wrap estimate the weekly card uses (`lib/image/textFit.ts`, shared by
both now) instead of being cut at 80 characters.

Also fixed on the card:

- **The weather word printed twice** ("FREEZING · FREEZING"): the regime's weather label and the posture
  label, which is the same word, both printed. It is one stamp in the regime's own colour now, as on the
  weekly card.
- **A direction arrow picked by substring.** "tighten" drew an up arrow and "ease" a down arrow, and
  "increase" contains "ease". Gone; the top bar and the stamp carry the tone.
- **"Data: FRED · Treasury · Yahoo Finance".** Yahoo Finance feeds only the SaaS comps and contributes
  nothing to either score (§1.1.9 corrected the same credit on `/state`). The line now names what the
  scores are built from, through one label both share (`readerSourceLabel`): Treasury rates and FRED
  (credit spreads, volatility, financial conditions), plus the curated startup-market snapshot that
  `/about` says every surface using it should disclose. The weekly card's line said "US Treasury rates"
  alone, which reads as rates-only; a review of this change caught that, and the shared label fixes both.
- **A saved or historical reading looked live.** The card gave no sign that a fallback snapshot or `?month=`
  was behind it. It prints the weekly card's label for that (`notLiveReadingLabel`, one function for both).

**Found: "last week" was not last week.** Every export printed `last week 63` beside the funding-pressure
reading, and the homepage said "rose 27 since last week to 90". The comparison behind both is
`reportDynamics`, built against `getPreviousTimeMachineSnapshot(record_date)`, the latest snapshot
strictly before the record date, and the bundled Time Machine cache is monthly (176 month-end rows, the
last 2026-08-31). The reads of Sep 18 and Sep 25 both compare with Aug 31, and 63 and 56 are that
snapshot's scores. So the figure is the change since the last month-end, up to five weeks, under a
one-week label — on the page, on `/share`, in the Slack post and in every paste. This change left the
card without it, and `tests/briefImageRoute.test.ts` pinned the precondition. §1.1.26 names the date
instead, everywhere, and the card prints it again.

**Found, not changed: "Conditions change if" has three answers for one week.** The homepage prints the
regime lines ("Funding pressure falls 20 pts to 70 or below (90 today) or risk appetite rises 7 pts to
clear 50", `buildFlipThreshold`). The weekly card and the `/share` paste print `weeklyCall.callChangesIf`,
the confirmation rule ("Funding pressure at or below 66 for two readings in a row",
`buildWeeklyLockCommitment().flipConditions[0]`). The `/share` panel lists two rate conditions under the
same label. Each is defended where it is written, and `tests/stageResumeLineIsNotTheCallChange.test.tsx`
pins the second, so which of them is the line where the call changes is the owner's decision. The brief
card prints none of them.

### 1.1.35 `/share`: one format picker instead of a wall of sections (2026-10-06)

`/share` stacked every format as its own section: the share rail's four-format picker, a grid of
eight "longer format" cards with a preview that showed only what had already been copied, the
work-item tags, the pull policies and the role memos. That was about 5,700px on desktop and
10,000px on a phone, and the Slack text was drawn three times (DD-041).

- **One picker** (`app/share/sharePageFormats.tsx`). Formats are grouped by destination — Chat
  (Slack post, Full brief, Standup line), Meetings (Meeting pack, Monday agenda, Slide text), Docs
  and email (Email, Investor update, Portfolio note, Citation), Tickets and boards (Ticket brief,
  Work-item tags, Pull policies), Team (Role memos). It is a list from `md` up and the platform's
  grouped `<select>` below it. There is one preview (`BriefPreview`, shared with the share rail; the Chat formats draw through `ChatPreview` since §1.1.48)
  and one copy action, so a reader reads exactly what they will paste before copying it.
- **Two Slack texts, kept on purpose.** *Slack post* is the rail's short block, the shape a
  channel skims. *Full brief* is the weekly operator brief, every area's rule and lines. Each is
  drawn once.
- **Sets of blocks** (a tag per area, a pull policy per area plus the WIP cap, the role memo and
  checklist) render their own per-block copy controls in the preview's place.
  `GuardrailTagControls` and `PullPolicyControls` are bodies now; the picker names them. (All three
  were removed in §1.1.100.)
- **Canonical links.** The rail's four formats are built on the server against `siteUrl`, so the
  brief link a reader pastes points at the brief rather than at a preview host, and the server
  renders the preview the page opens on.
- **URL state.** The selection is the hash (`/share#investor-update`), written with
  `replaceState` so switching formats adds no history entries. The old section anchors still
  land: `#meeting-slack` opens the Slack post, `#tickets-kanban` the ticket brief,
  `#role-memos` the email (§1.1.100). `#image-artifacts` and `#embed` stay real sections.
- **Embed folded.** The embed builder is a disclosure, open only when the hash is `#embed` (the
  retired `/embed` route redirects there).
- **Calendar link built in the browser.** "Add a Monday review" is computed from the reader's
  next Monday after hydration, under the meeting pack and the agenda. Building it during server
  render was the page's one hydration mismatch.
- `/operate` has no share step since 2026-10-08 (§1.0a); it links to `/share` once.

### 1.1.62 The meeting slide's cards wrap their text (2026-10-09)

The SVG meeting slide (`formatMeetingSlideSvg`, `lib/export/meetingSlideExport.ts`) drew each
decision card's line as one SVG `<text>`, which does not wrap. After §1.1.60 made the headline the
week's concrete call, the 92-character call ran past its card ("…hires that bring in revenu"), and
the rule lines' new reading sentence put "Pause if" near the edge too. Each card's text now wraps
onto at most two lines with `wrappedLines` from `lib/image/textFit.ts`, steps down one size at a time
(up to three) before anything is cut, and cuts at a word with an ellipsis as a last resort. The
slide's system sans runs wider than the Archivo faces `textFit` was measured on, so the slide uses
its own, higher per-character widths (0.56em bold, 0.53em regular). The PPTX deck's text boxes wrap
natively and are unchanged. `tests/meetingSlideExport.test.ts` pins a two-line call, a one-line
call and the cut.

### 1.1.100 `/share` keeps one format per job (2026-11-03)

`/share` offered 18 formats. Five were a cut of another, and every format is pinned word for word
in `tests/briefFormatsPinned.test.ts`, so each was one more place a copy change had to land:

| Removed | Was | Carried by | Old hash opens |
| --- | --- | --- | --- |
| Standup line | whether the guidance moved, then what would change it | the Slack post's first lines | `#slack-post` |
| Meeting snippet | conditions, dates, trust line, change line, guidance | the agenda and the meeting pack | `#agenda` |
| Work-item tags | one ticket block per area | the ticket brief | `#ticket-brief` |
| Pull policies | per-area stop and resume lines and a regime WIP cap | the ticket brief | `#ticket-brief` |
| Role memos | the week as a memo and a checklist per role | the email | `#email` |

The "Tickets and boards" group is "Tickets", and the "Team" group is gone with its one format. The
picker has no `panel` kind left: every format is text or the investor update. Deleted with them:
`GuardrailTagControls`, `PullPolicyControls`, `ExecutiveBriefingPanel` and the
`executiveBriefingSuite` copy it read, `buildGuardrailTagBlocks`, `buildPullPolicyBlocks`,
`buildMeetingSnippet` and `lib/report/wipPolicy.ts`. `buildStandupLine` stays: the MCP tool
`get_standup_line` serves it. The golden file lost exactly the four removed keys per fixture, so
no remaining format changed a byte. This is the "one shareable brief" direction in
`docs/adoption-driven-change-plan.md`, applied to the formats that duplicated others; the Slack post
and full brief stay as two on purpose (§1.1.35).

### 1.1.107 The pictures that leave the site (2026-11-17)

A pass over how the prominent views read as screenshots, on the owner's request, which overrode
maintenance mode for it. `bun run ui:frames` passed every route before and after; these are what
looking at the frames found.

- **The cards sit on the week's sky.** The weekly link-preview card (`/api/og`) and the brief card
  (`/api/image/brief`, all four shapes, both themes) take the homepage's sky as their ground
  (`OG_SKY` in `lib/image/ogTheme.ts`, the eight gradients and inks of `--regime-sky-*`), set the
  condition as a boxless word in the display voice, and stand their figures and the margin stamp on
  paper. They were the flat page colour under an 8px rule with the word in a ruled box, so every
  week's card was the same picture at feed size. The stamp is square-cornered and on paper: it was
  a pill on the standard card, and the front red is under 4.5:1 on every day sky.
- **The light brief card is the light theme again.** Its palette was still Covenant's green paper
  and inks, with Cloudy in brown, five days after the site moved to Forecast.
  `tests/regimeColourContract.test.tsx` now holds the cards' skies and paper to `tokens.css`.
- **"Your decisions this week" at a laptop.** From `xl` the groups (On hold, Clear) stand side by
  side where the block above carries each area's sentence (§XXVIII's SHOULD). Stacked, the frame
  was a 300px column of names with the rest empty.
- **The first screen's delta line.** The separator before "Feels like" touched the caveat's
  diamond ("·◇"); it now carries the space the diamond's turned corner takes.
- **"Why it feels like …" hugs its paragraph.** The band ran 300px past prose that stops at 60ch.
- **`/history` lost an empty band.** The record-plate marker is a hidden element mounted as a
  section, so its row drew 49px of nothing between two rules under the intro (33px on a phone). A
  row that holds only hidden elements takes no room (`layout-shells.css`).
- **Guides stands on the page ground.** `/resources`, `/search` and the legal pages lost
  `.weather-hub-backdrop`, a wash of `--bg-nested-light` over the whole of `<main>`: a grey slab
  under the one top-navigation page that had it, and a wash over the page ground (§XXV). On
  Guides the title and lists now start on the edge its tabs start on (the page sat 20px right of
  them), and each row runs the width of its column: the base layer's 60ch measure read a row whose
  one child is a link as prose, so rows and their rules stopped short of the group's rule above
  them, with the chevron adrift mid-column.
- **The frame audit walks light.** `bun run ui:frames -- --theme light`; it had only walked dark.

Left as it is, each for a stated reason: "What changed" gives its two ladders up from `md`
(`tests/onePlacePerFact.test.tsx`), which leaves "Where it stands" empty beside the two scores on a
laptop; the "#" beside a report heading stays visible on touch (`reportSection.tsx`).

### 1.7 Share-preview assets for canonical hubs
Every route's share preview is a PNG that `/api/og` draws from a template the page names
(`imageParams` in `buildPageMetadata`, `lib/seo.ts`): `signals`, `operations`, `solutions`,
`answers`, `guides`, `method`, `record`, `compare`, `reading` and `report`. A page that names none
gets the `plain` card with its own title and description. The static SVG cards
under `public/social/` were deleted on 2026-09-10, because social unfurlers refuse `image/svg+xml`;
`tests/hubRouteSocialAssets.test.ts` fails if a route declares an SVG `og:image`.

`/resources` is the one secondary hub with a page of its own, listing the governance frameworks and
the decision guides. `/guides` and `/toolkits` redirect (§1.0), and `/answers`
redirects to the direct answers on Guides (`/resources#answers`) instead of maintaining a
separate hub shell.
Guides' More tools owns the stakeholder and stage states behind query-selected panels (`?stakeholder=`, `?stage=`, `?library=`), and supporting libraries are no longer assumed to be indexable by default. Programmatic SEO scope now stays intentionally narrower than the total content footprint: curated answer pages remain indexable only when they map directly to a current operator decision and pass freshness/provenance gates, while supporting utilities, template downloads, and library index pages remain product-accessible but default to noindex and stay out of the sitemap.
`/search` is product-accessible and noindex. It renders the matches on the server and offers the hub the top match belongs to as the first action, rather than forwarding the query there.
`/resolve/team-context` no longer operates as a standalone personalization branch; it redirects into Planning (`/operate#ops-monthly-action-summary`). `/resolve` itself is described in §4.1.
The active answer catalog is now intentionally narrower and keeps only the highest-signal decision-closing pages; retired long-tail slugs redirect to `/resources#answers`. The active resource-article set is likewise reduced to a focused practical subset: retired long-form briefs redirect to `/resources`, where the remaining guides are listed.

The homepage remains on live `/api/og` generation so the weekly brief preview can stay tied to current data.

The monthly guidance has one home, the Monthly horizon on the brief (`/?cadence=monthly`); the plan's first step links to it rather than carrying a second copy.

Report-shell route intros are now compressed more aggressively on mobile so the first page-specific task block lands faster in the viewport; the route brief still orients the operator, but no longer needs a second always-visible decision panel on small screens.

Trust readiness language is now stricter on trust and planning surfaces: cached or medium-reliability states stay in staged-approval language (`use with caution` / `approvals staged`) instead of presenting as fully ready-to-use.
Trust/readiness computation now consumes structured freshness state (`fresh` / `stale` / `unknown` plus `live` / `cached` / `historical`) instead of relying on rendered freshness labels, so stale-but-present timestamps no longer pass as ready-to-use.

### 1.1.119 `/share` asks who it is for (2026-12-22)

The page opened on thirteen formats in four groups, so a reader had to know what a "ticket brief" or a
"meeting pack" was before they could tell which was theirs. The board slide and the picture sat in a section of
their own under it, away from the texts they are sent with. A phone showed the thirteen as a native select: one
name, and none of the choice.

- **One question.** "Who is it for?": your team, your leadership, your board, your investors, your portfolio, the
  public. Each answer opens on one version, ready to copy or download, with its others beside it under "As".
  The page still opens on the Slack post, so the most common paste is one press.
- **Files are versions.** The board's answer is the slide itself (`board-slide`), with "Download PPTX" where the
  other versions have their copy button. The picture sits beside the Slack post and the social posts.
- **Every format stays.** No text changed (`tests/briefFormatsPinned.test.ts`). "For your investors" and "For
  your portfolio" take the names the brief's links and the copy buttons already used.
- **Old links land.** Each version and each retired anchor is an element at the question, so the browser scrolls
  there itself. `#image-artifacts` opens the slide. `#board-slide`, which the company pages already linked, had
  named nothing and opened the Slack post.
- **"Copy image" copies the picture shown.** It lost the shape and the theme, and copied the standard light card
  whatever was picked.
- **A jump to another section keeps the version.** It fell back to the Slack post, because the version was read off
  the hash the jump had just changed.
- **The slide no longer says "the stage you picked"** to a reader who has picked none.
- **The rest is one short sheet**: the embed (with a copy button), the assistants, API and RSS, and the visual library.
- **File links are plain anchors.** The router fetched each one ahead of a press, a second render of the file.

The filled copy button lost its label under a pointer on the light theme: the shared row (`ClipboardActionRow`)
gave every variant the outlined buttons' hover ink, which is the fill's own colour. The home page's "Copy brief" had
it already; this page made every copy button a filled one. The hover ink now belongs to the outlined variants only
(`tests/clipboardActionRow.test.tsx`).

The shared control's "odd last option spans the row" on a phone counted the group's legend, so it stretched the last of
four or six and left a hole beside the one before; it now counts the options.

Guarded by `tests/sharePageCurrentBrief.test.tsx` and `tests/briefImageVariants.test.tsx`.
