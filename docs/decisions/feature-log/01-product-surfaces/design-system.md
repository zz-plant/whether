<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: design system and layout

Type, color, spacing, glyphs, controls, touch targets, screenshots and drawings, on any page.

### Responsive reading behavior (2026-10-03)

- On `/`, the call precedes the horizon selector and confidence popover, which sit beside Copy Brief before the evidence sections. A first visit uses the canonical site name as the short opening line, with the longer score explanation inside the existing reading guide.
- The header keeps all six operator tabs at tablet widths; Search becomes a labelled field only from `xl`, and the bottom navigation owns Search below `md`.
- The header is one row at every width (since 2026-11-06; it wrapped its controls below 360px while it carried the company pills). The footer reserves its side-by-side brand column for `lg`, giving its link groups enough room at landscape and tablet widths.
- Desktop section outlines wrap long labels; the mobile section index uses readable shared metadata text and contains horizontal overscroll.
- The shared area table and homepage signal table stack below `md`, including landscape phone widths. Shared controls retain at least 44px touch targets on tablets; the compact 36px treatment requires a fine pointer with hover. Native text fields remain at least 16px on coarse pointers.

### Shared page spacing (2026-10-04)

The brief, report pages, answer pages and share groups use the spacing roles in `docs/agents/ui-ux-standards.md` §XXI. Page stacks own section separation; section stacks own heading/body gaps; framed cards own their insets. Report rows no longer add padding on top of an unboxed section's padding, and secondary-page titles and bodies share one left edge. The brief's company-control shelf uses aligned label columns above `sm`; phone controls stay in the header, with constraint notes retained when present. Narrative order, thresholds and export payloads are unchanged.

The share page centers its groups in a 72rem column and limits the shared copy preview to 48rem, with equal-width format tabs. Runway labels, timeline status badges and palette help use the metadata type scale; scenario explanations and the budget memo use the readable small-body scale. Timeline month/zoom controls and its drag track retain 44px targets on phones and coarse-pointer tablets, with compact controls available on desktop. These refinements preserve the copied payloads and history navigation behavior.

### 1.1.0w Places a reader presses and gets nothing (2026-11-03)

A scan of `/`, `/operate`, `/history`, `/resources` and `/signals` at a laptop and a phone for
things drawn to look pressable with no link, button or handler under them, and what a tap lands on.

- **Area rows on the brief.** The area's glyph and its rule answer a tap as the name does: the
  name's button stretches over the row's header (`AreaGroups`), not over the detail under it.
- **The record's month strip** (`MonthStrip`, on `/`, `/history` and `/decisions`). Each month
  opens the brief as it read that month (`buildMonthBriefHref`, the stepper's own URL). Out of the
  tab order, since the band is hidden from assistive tech and 177 stops would bury the page.
- **The track record's changes** (`/history`). Each row opens its month; the date is the link and
  spans the row.
- **The conditions map** (`RegimeRadar`, the brief and "What would change"). A tap opens "Scores
  on this chart", whose table carries what the dots' hover titles did. `AnchorFeedback` now also
  lands a click on a link to the hash already in the URL, after the click's own popstate, so a
  second tap reopens a fold the reader closed.
- **"What changed" ladders** open the score's evidence, as the name beside them does.
- **The `/signals` from-chips** are unframed and carry no hover title: a framed chip with its move
  in a title read as a control, and a tap showed nothing.
- **The footer wordmark** goes home.
- **Left as displays** (§XXVII: a link or button is never drawn as a stamp): the conditions
  placard, the "in effect" and "On hold" stamps, and the stepper's flat end where no later reading
  exists, which already reads as disabled (§XXVI).
- **Measured.** `DeadClickBeacon` (root layout) reports a click with nothing pressable under it,
  on a chart, glyph, stamp, hover title, heading or table cell, once per section and kind per
  page view; a click on anything else only as one burst of rapid clicks on a spot. The `dead-click`
  stream carries the path, the section id, the kind, whether it was a burst and the pointer type;
  `isDeadClickEvent` refuses any other key, and `/privacy` §2.5 says so. `bun run
  telemetry:dead-clicks` groups it by page, section and kind.

### 1.1.0x A visible way out of everything that covers the page (2026-11-03)

- **Presentation mode** (`PresentationFrames`) has an × on every frame. It closed on Esc or the
  last frame's Done, and a phone or a tablet has no Esc.
- **Search** (`CommandPalette`) has an × on a phone, where the ESC badge is hidden and the sheet
  closed only on a tap on the strip of page above it.
- **Term definitions** (`TermDefinitionLayer`) each carry an × that closes the card with the
  popover's own hide action, so no script is needed.
- **The phone's More sheet** (`MobileNavContent`) has an × beside its grab handle.
- No ×, on purpose: the saved-copy, archived-month and late-data banners and the crossed-line band
  (dismissing one lets a reader act without its caveat), the sticky strip, and inline folds and
  the opened area, which close the way they opened.

### 1.1.1-r Easier is up and right on every drawing (2026-11-03)

- The conditions map on `/` (`RegimeRadar`), `/history` (`RegimePhaseMap`), the `/trust`
  quadrant and the `/concepts` advice plane draw funding pressure rising downward: Sunny is top
  right, Stormy top left, Cloudy bottom right, Freezing bottom left. The y-axis reads
  "← Funding pressure"; the caption says "Up: cheap money. Right: willing investors."
- `ScoreLadder` draws a score that is worse higher from high to low (from the pause and restart
  lines, or the change line when one of the pair is missing), so the pause range is on the left
  and the restart range on the right for both scores; the key reads in tick order.
- Names and numbers do not change: published briefs are never edited and print "Funding
  pressure 90". Time-series line charts keep their natural axis.
- The `/trust` margin ladder's bands read Little / Some / Plenty, as every other surface does
  since 2026-11-03.

### 1.1.17 Sitewide declutter (2026-09-15)

A justified-removal pass over every surface, on the one rule the repo already had: when two
surfaces state the same thing, the earlier one keeps it (§XI: state gets stated once). The captures
that prompted it measured `/` at 4,244px desktop and 6,030px phone — double the 2026-08-29
facelift baseline — with the funding pressure score printed in six places, the stage selector
rendered three times (four on a first visit), two regime timelines on one page, and three CTAs
pointing at /operate; on a 430px phone the call headline sat at the bottom edge of the first
viewport. Report routes stacked up to six chrome bands before the first task block against §XI's
three, and every one of them computed hero props the shell never read. Each removal names the
restatement it resolved; the measured result is in the table at the end.

**Screenshot-ready blocks (2026-09-29).** The homepage card and every report intro end in a
`ScreenshotCaption` (name and host, inside the border), because a phone screenshot is cropped to the
box before it is pasted. On phones, `FirstVisitExplainer` is hidden for a browser that has rendered
the brief before (`data-home-returning`, set pre-paint), which puts the call in the top quarter of
the first screen; the bottom tab bar hides on scroll down. Mobile UI captures render at 3x and save
the first screen on its own (`*-screen.png`).

**Homepage `/`.** Above the call: `FirstVisitExplainer` keeps its sentence and Dismiss and loses
its two links (Trust and History are header tabs) and its stage fieldset (the header pill covers
phones, the hero's tablist covers `sm` and up); the meta row loses the "Data through … ·
refreshed …" line (the hero's trust line and the confidence popover carry both) and the stage
pill that overlapped the hero's tablist at every width above `sm`; `TimelineBar` and the
swipe-anywhere month gesture leave with `SwipeableWeek` (the chevrons and the calendar picker are
the period controls; `/history` keeps the scrubber); `BriefSectionNav` goes (three sections do
not need a sticky index; J/K still step the `data-page-section` ids). In the hero: the delta
caption under the sparkline repeated the badge beside the score, and the Room to move gloss
moved from a hover-only `title` into the Why-this-call disclosure. Below the call: the four
numbered `SectionSignpost`s (the cards carry their titles); `KeyDriversCard`'s threshold rows (the
hero's rails encode them — §XV, one encoding per concept per screen) and its rate-derivation
paragraphs (method exposition on the primary screen); `RecentPostureHistoryCard`'s prior-read
chips and comparison panel (the hero's What-changed rows) and the placeholder months it invented
for an empty history; `StressTestQuickCard` (recreated /operate's tester inline and was the
second plan CTA); the tabbed `WeeklyRetrospectiveCard` with `LastWeekInHindsight` (the hero's
revisit badge and delta — `lib/report/hindsight.ts` went with it); `DirectAnswersStrip` (the
list /resolve owns; the handoff gets a text link). `SinceLastVisit` stays, directly under the
call on live briefs. `StickyCallStrip` renders from `md` up only: on phones it stacked on the
tab bar (reverses P0 #1 of the design-improvements tracker, retired 2026-10-05).

**Global chrome.** One header band on every route — wordmark, tabs, actions — reversing the
2026-08-11 two-band note in the weekly-brief spec: the `Weekly Brief` button duplicated the Brief
tab 40px below it, and the `Toolkits` pill beside it only ever resolved for `/`, which rendered
the other shape. `AppSidebar` keeps the page outline and loses its second wordmark and the
`Workflow` group that repeated the six header tabs. Dead and deleted: `globalHeaderSearchForm`,
`globalHeaderShared`, `resolveReportHeaderNextStep`, `isReportShellRoute`.

**Report shell.** Gone, end to end: `commandBar` (rendered only for `/`, which never mounts the
shell; the home assembler built one too), `decisionBanner`, `missionSupportText`,
`trustStatusDetail` and `trustStatusAction` (accepted by the hero, never read), `trustStatusLabel`
(discarded for the readiness headline the shell derives), `stageRail`, `hideHeroChrome`,
`inlineTrustPlacement`, `provenance`, `treasurySource` and the outage props (fed a rail and two
trust blocks no route switched on), `heroVariant` and `roleSwitcher` (one kicker; one name per
thing), `pageSummaryLink`, `secondaryCta`, `currentPath` and the default `primaryCta` (every "↓"
link and secondary button targeted the block beneath the hero or the `/` the header reaches, and
the default pointed at an anchor no route renders — how /history shipped a dead button). Deleted
with them: `RegimeCommandBar`, `SidebarSequenceBlock`, `TrustBlocks`, `reportRevampElements`. The
refresh stamp no longer prints "Updated " with nothing after it.

**Routes.** `/signals` (evidence only, §VIII): the instruction strip above the summary, the h2
restating the regime the status line names one screen above, the "What founders should do this
week" playbook (the operating call — `/operate` prints the rules by area, and the directory's own
AGENTS.md forbids owning it), "What this means for your team" (`/resolve` owns role translation),
and the tail "Need more detail?" button (the reading-depth control, again); the fossil record is
a deeper-mode read. `/operate`: one index in page order (`operationsSectionLinks.plan`) instead of
three (the sidebar list, the stepper's sticky chip row, an "Other planning pages" grid that
repeated the workstream switcher); the intro paragraph under the hero; the "Decision help"
section, now the shell's next-step card; the workstream pages' banner and intro. `/resolve`: two
duplicate CTAs and a dead variable. `/trust`: the "Confidence now" bullet its status grid carries.

**Guards.** `tests/homeRouteDecisionTransmissionContract.test.tsx` pins the homepage shape;
`tests/pageConsolidation.test.tsx` fails if a retired file returns under `app/`;
`tests/reportShellSections.test.tsx` pins a hero with no default button and no empty stamp;
`tests/planningCliPage.test.tsx` pins the one plan index. Invariant 11 caught the one selector the
pass orphaned (`[data-sticky-strip-hide]`, set only by the retired quick card).

**Left alone, deliberately.** The cadence selector at the tail of `/` (§1.1.15's open product
question, unchanged). `primaryCta` and `exportCta` stay on the shell as its action API, used by
no route today. The `/history` export control stays as its own row under the hero: it is a
clipboard button, not a link, and the hero's action slot takes a link. `tests/hindsight.test.ts`
went with its module; the census floor (212) sits well under the 258 files that remain.

**Measured (2026-09-15, same day, same data; full-page captures at 1600 and 430 wide).**

| Route | Desktop before → after | Phone before → after |
| --- | --- | --- |
| `/` | 4,838 → 2,976 px | 6,352 → 3,718 px |
| `/signals` | 4,989 → 3,856 px | 7,836 → 6,065 px |
| `/operate` | 3,883 → 3,338 px | 5,418 → 4,552 px |
| `/resolve` | 1,801 → 1,737 px | 2,162 → 2,060 px |
| `/trust` | 5,614 → 5,551 px | 7,824 → 7,722 px |
| `/history` | 3,884 → 3,823 px | 4,621 → 4,571 px |

On a 430×932 phone the call, the score and the delta now sit inside the first viewport, with the
tab bar as the only fixed element. What remains below is one of each thing: the change report, the
rails, the drivers and actions, the posture stripe, subscribe, the handoff, the footer. Height is
data-dependent (a wide week prints more What-changed rows), so the guards above are the acceptance
check and these numbers are the record.

### 1.1.29 Put the call where the eye lands first (2026-09-30)

A predicted-attention pass (DOM saliency: type size, weight, contrast, numbers, depth and F-pattern
reading, scored per element at 1440×900 and 390×844; no real sessions) over eight routes ranked twelve
changes. What shipped:

- **`/brief/[week]`** leads with *What changed* and *What would change our mind*; the share panel
  follows, its preview folded to a few lines behind "Show the whole preview". Every shared paste links here,
  and the Slack preview used to fill the first desktop screen with the delta on the fold. The panel's primary
  "Copy Slack update" also rendered white on white in the light theme: `ClipboardActionRow` stacked
  `weather-button` and `weather-button-primary`, and the light `.weather-button` background won. It has a
  `primary` variant now. Slack/Email toggles are 44px.
- **2026-w31 correction.** The record carries a correction: its Do-now line was the Cloudy "freeze new
  commitments" line on a Sunny week, from before `buildActionNowShort` keyed on the state.
  `tests/publishedBriefCallAgreement.test.ts` fails any record whose Do-now line its own state could not print
  unless it carries a correction.
- **Home.** The explainer is hidden for returning readers at every width (it was phone-only). Copy Brief
  (DD-005's one primary action) moved from *Do and share* to directly under the call card, outside the
  screenshot; on a first visit it folds with the brief, because on a phone it pushed the decision picker under
  the tab bar.
- **`/history`** names the newest published week above the month strip when it is newer than the strip, so the
  month-end "Sunny, held 9 months" no longer reads as a contradiction of the week's call.
- **`/trust`** folds the four formula cards behind "Show the exact arithmetic"; the ladders and the plain steps
  stay open. Phone length 9.2 → 6.4 screens.
- **`/signals`** hides the unfiltered focus pills on phones; a filtered link still shows them.
- **Touch targets.** `.weather-hit` (and `.weather-hit-box`) grow an inline link's hit area to 44px with a
  pseudo-element: "How this is judged", area names in the rules table, the turning-point links, the week
  chevrons, and small inline links on `/history`. The explainer's Dismiss is 44px.

Not changed, on purpose: the `/operate` done counter (its heat is the model's bias toward digits, and it was
enlarged deliberately), the `/operate` workstream tabs (a different axis from the section rail, not a second
index), and the header search box (no click data to judge it by). The first-visit phone picker's second row
still sits under the tab bar at 844px.

### 1.1.61 Glyphs beside the words: conditions, areas and line states (2026-10-09)

Three concepts carry a glyph, each from one mapping through one component
(`app/components/ui/conceptIcons.tsx`; the rules are `docs/agents/ui-ux-standards.md` §XXIV). A glyph
sits beside its words, never in place of them, and is `aria-hidden`.

| Concept | Glyphs | Mapping |
| --- | --- | --- |
| Conditions | Sunny `Sun`, Cloudy `Cloud`, Stormy `CloudLightning`, Freezing `Snowflake` | `REGIME_ICONS`, `lib/regimePresentation.ts` |
| Areas | Hiring `Users`, Roadmap `Route`, Fundraising `Landmark`, Spending `Wallet`, New bets `Sprout` | `DECISION_AREA_ICONS`, `lib/report/boundedDecisionRules.ts` |
| Pause line crossed / close / clear or resume met | `Pause` / `CircleDashed` / `Play` | `LINE_STATE_ICONS` and `resolveLineState`, `lib/report/operatingCalls.ts` |

- **Conditions.** The hero's stamp (homepage, published weeks, answer pages) draws the weather glyph
  where `RegimeGlyph`'s abstract strokes were; the component is gone. Also: the conditions chart's
  four corners (glyphs just outside the frame, beside each word), the homepage conditions legend,
  `/history`'s key (the glyph is the swatch), its band (each run wide enough for a 16px glyph:
  8% of the band on a phone, 3% from `sm`), the "Each closed year" chips and the published-week
  stamps, the year and quarter pages (stamp, split, changes, quarters), `/history/compare`'s period
  headings, `/concepts`' stamps, and the Guides climate stamp. `Tag regime` draws the glyph itself;
  the period page's own tone table (Cloudy in sky, Stormy in amber) is gone, and the published-week
  stamp takes the regime's hue instead of slate.
- **Line states.** One badge (`LineStateBadge`): "Pause line crossed" with pause, "N pts from its
  pause line" with the dashed circle when the reading is within 5 points of the line (the margin's
  `REGIME_CONFIDENCE_NEAR_THRESHOLD`, the same distance the area table tinted as near), and the
  clear or "already met" text with play. The dashed circle, not the warning triangle: the triangle
  is the toast's error mark. On the picker's choices and its answer card, the area table (Decide,
  the brief's folded table, `/share`, the answer pages, which now print the distance under each
  line), Guides' stamps, the published week's "Guidance by area", and `/history/compare`'s rules.
  The area table takes the state as data (`AreaRowData.pause.state`) instead of parsing its
  distance string. The signal bars' keys draw pause beside "Pause NN" and play beside "Resume NN";
  the change line keeps its tick. The published week's two rails do the same beside "Pause if" and
  "Restart when".
- **Areas.** On the picker's choices (20px), Guides' area headings, every area table row, the
  published week's "Guidance by area", `/history/compare`, and the "Governs:" line under each score
  on `/` and, new, on `/signals` (it said "Sets the pause and restart lines" without saying whose;
  its links open the brief on that area's answer). Both read `areasGovernedBy`, the inverse of the
  table the area rows name their score from (`decisionAreaUsualMetrics`, moved from the area
  table). The runway note on `/` draws an hourglass, since the wallet is Spending's.
- **Removed.** The "Governance Pillars" emblem on `/resources` (`GovernancePillarsGlyph`) and
  `RegimeGlyph`, with its test.
- **Not drawn.** Plain-text artifacts (Slack and email pastes, citations, RSS, `llms.txt`,
  `/brief.md`) carry no glyph. Neither do the Satori share cards: lucide's components are client
  components that read a React context, which Satori cannot render, and a hand-copied vector
  table would be a second mapping. The report routes' status word and the sticky strips keep the
  word alone.

`tests/conceptIcons.test.tsx` holds every mapping, the 5-point line, `aria-hidden` and a label
beside every glyph on the shared components and the routes that render offline, that no page
imports a concept glyph or reads a mapping outside the shared components, and that the text
artifacts carry no icon markup.

### 1.1.65 Decoration that encodes something: generated-design tropes removed (2026-10-09)

The owner approved ten removals after a design audit. The rule (`docs/agents/ui-ux-standards.md`
§XXV): structure and decoration encode something true about the content, and the site spends its
boldness on the conditions chart, the weather glyphs and the line-state glyphs.

| Item | Removed | In its place |
| --- | --- | --- |
| Header emblems | `CalibrationCurveGlyph`, `OperatingLoopGlyph`, `EditorialDeskGlyph`, `SearchRadarGlyph`, `DecisionShieldGlyph`, `ToolkitPlaybookGlyph`, `ValuationMultiplesGlyph`, the operating-loop CSS and `SecondaryPageHeader`'s `aside` slot | the heading alone; `TrendGlyph` and `ThresholdLadder` stay |
| Stat tiles | `/comps`' three tiles; `/history`'s record and grading tiles; the phase map's month tile; the compare premium tile (`StatTile`) | `/comps` leads with the median multiple as one line ("Median EV/revenue: …x") and one sentence for growth, the basket count and the as-of date; elsewhere `FactList` |
| Emoji | 🎯 ⚠️ ✅ 🔄 in the slide paste; ⚠️ ⚡ 👀 in the alert Slack posts; 📬 in the month-end pulse; ✅ 🔄 📦 in the Slack action replies; ⚠️ ✅ on the weekly paste's climate line | the labels alone |
| Ambient decoration | the page's white sheen and emerald-sky-amber wash; gradients, specular and sky inner ring on pills, buttons, inputs and the primary CTA (`--cta-gradient`); the hover halo (`--glow-soft`, `--accent-glow*`); the report intro's regime tint and 3px top rule (`.weather-page-intro`); `ReportSection`'s gradient hairline; the slide's gradients, accent discs and tracked capitals | flat fills from `--bg-raised`, `--bg-nested` and `--cta-fill`; the status word keeps the regime ink; the hero keeps its rule |
| Kickers | "Governance guide", "Operating brief", "For VC firms", "This week's guidance", "Next step", "Governance lexicon", "Team view", "Stage view", "Deeper evidence", "Risk checks", "Whether Legal", "Reading list", "Your decisions" and the unused eyebrow props | facts that were in a kicker move into the heading line: the share page's week, the compare columns' period, "since your last review", Pro as a stamp, "Page not found" |
| Next card | `NextStepCard` on `/signals`, `/operate` and `/trust` (and `InternalAwareLink`) | nothing: each pointed at a header tab or at `/share` |
| Decide's trio | tinted Stop, Start and Keep limited boxes with coloured edges | three plain columns, stacked on a phone, colour on the names |
| Decide's cards | every step a bordered card behind a chevron; the warnings card and the box around each warning | sections under h2s, a rule between; area rules, lists and test open; lines form and finance folded |
| Slide numbering | "1. 2. 3." on Action now, Pause if, Conditions change if | unnumbered sentence-case labels; `cardBody` wrapping unchanged |
| Watermark | "Whether · whether.work" in every report intro | the call card keeps it (§1.1.63), on `/` and on a published week's card, which is the same card for a frozen week |

Card-in-card elsewhere: `/trust`'s watch, escalation, warning and checklist cards and the boxes
inside them are columns under h3s; `/signals` drops the frame around its chart panels; `/history`
drops the frame around the explorer's timeline. The scenario page's Stop and Start lists follow
Decide's.

Measured on the local dev server at 390 and 1280px: the deepest chain of framed or filled boxes in
`<main>`, with colours normalised through a canvas and controls excluded. `/operate` 2 → 1 (the
page intro; 13 boxes → 2 at 390px), `/trust` 2 → 1, `/history` 2 → 1, `/signals` 3 → 2 (a chart
panel and the gauge band inside it), `/` unchanged at 2 from 1280px (the call card and its chart).
`type-eyebrow` went from 150 uses in 65 files to 118 in 55; the rest label table columns, `<dt>`s,
controls, chart panels and navigation, or are headings set in the label style. Gradient
declarations went from 26 to 13: 16 to 8 in `app/styles/` (the skeleton shimmer, the regime
ground, the card sheens and the hub backdrop remain) and 10 to 5 in components and builders (the
scroll and legibility fades remain). Emoji in builder code went from 17 to 0.
`tests/conceptIcons.test.tsx` now fails on any emoji in a share format, the slide, the operator
brief, the investor update, the weekly paste, or the source of any paste, slide, Slack or email
builder. Golden pins moved for slide entries only.

### 1.1.69 The Synoptic palette (2026-10-09)

The owner chose Synoptic from the three directions in `docs/design/palette-directions.md` (PR
#1566). This applies its colours and keeps the shipped type (Archivo, Chivo Mono). The rules are in
`docs/agents/ui-ux-standards.md` §XVI; the values live in `app/styles/tokens.css`.

**What colour means.** Two things and nothing else: the four conditions, and where a line stands.
Everything else is ink, including links, buttons and focus rings (links keep their underline).

| Role | Dark (default) | Light |
| --- | --- | --- |
| Ground / panel | night chart `#0f1316` / `#171c20` | chart paper `#f1f4f3` / `#ffffff` |
| Ink / secondary / muted | `#edf0ee` / `#cdd3d1` / `#a0a9a7` | `#121719` / `#384145` / `#525c60` |
| Line crossed or close: text / mark | `#f2685c` / `#e5484d` | `#b4232a` / `#d13b37` |
| Line clear | the ink | the ink |
| Condition fill (both themes) | Sunny `#d9a82c`, Cloudy `#9d7a4a`, Stormy `#8f96e0`, Freezing `#3a6fa3` | the same |
| Condition ink | `#f5cf5a`, `#d6b98a`, `#b9bfff`, `#8cc0ec` | `#7a5800`, `#74552a`, `#4a4fc0`, `#1d5585` |

**Conditions.** Warm is risk appetite on (Sunny, Cloudy) and cool is off (Stormy, Freezing); light
is cheap money (Sunny, Stormy) and dense is dear (Cloudy, Freezing). One set of four fills serves
both themes: `REGIME_HEX_COLORS`, the data-regime map and the `bg-condition-*` utilities, which
`tests/regimeColourContract.test.tsx` holds together. Each fill sits midway between the direction's
light and dark values. Sunny and Freezing, the best and worst conditions, were emerald and rose,
5.6 apart for a deuteranope (OKLab ×100, Machado 2009 at full severity); they are 34.6 apart now,
and the closest pair under either red-green deficiency is Stormy–Freezing at 16.8 and 15.4.

**Line states are their own tokens** (`--line-*`, `text-line-crossed-fg`, `text-line-clear-fg`). A
cleared line printed in Sunny's green and a crossed one in Cloudy's amber, so a state read as a
condition. The caution, tightening and easing families now alias the line states, so every consumer
of them moved at once: Stop and a pause line are the front red, Start and a restart line the ink,
Keep limited the secondary ink. The radar's corner words read the condition inks.

**The stock hue ramps are folded onto roles.** About 630 class names say emerald, amber, rose, sky or
cyan, and none meant the hue. In `tokens.css` emerald is the clear ink, amber and rose the front red
(amber at half strength as a fill, so a two-step scale keeps two steps), and sky and cyan the action
ink. Conditions never draw from these. The light theme's per-hue `!important` patches are gone,
because the roles carry their own light values.

**Hard-coded surfaces.** The OG cards, the image card, the meeting slide (SVG and HTML), the board
deck, the weekly email, the alert and month-end emails, the embed and its loader read
`lib/image/ogTheme.ts`, which mirrors the dark theme and adds the line-state reds and the condition
inks (`OG_CONDITION_INK`). The slide's and the deck's condition badge was rose for Cloudy and
Freezing and green otherwise, so a Stormy slide wore Sunny's badge; it is the condition's own
colour now. The static OG templates' six category hues are the ink. The rates chart on `/signals`
tells its four terms apart by ink and dash. Print rules take the light theme's values.

**Default theme.** Unchanged: dark, as the direction's recommendation says for the first
application. The bootstrap reads only the stored preference (no system preference is consulted), and
the toggle is unchanged. Making light the default is one line in `buildThemeBootstrapScript`.

**Measured.** Every text role, condition ink and line-state ink clears 4.5:1 on its ground and panel
in both themes; the lowest is the light muted ink at 6.2:1. The band's glyph (black at 70%) clears
3:1 on every fill, Freezing lowest at 3.1. As marks on the light ground, Sunny's fill is 2.0:1 and
Stormy's 2.5:1, as Sunny's (2.4) and Cloudy's (2.0) were before: no condition fill carries meaning
alone, since each sits beside its glyph and its word. The golden pins moved for the slide HTML, the
slide SVG and the deck's hash only.

Before and after, at 390 and 1280px, in both themes and in greyscale, with the OG card, the slide
and the weekly email: the `applied-*.jpg` captures in ~~`docs/assets/palette-directions/`~~
(removed from the repository). The week differs between the two captures because §1.1.66 re-scored
it in between (Freezing before, Cloudy after).

Left on the old palette: the brand mark (`public/favicon*.svg`, `icon*.svg`, `whether-logo.svg`,
`app/brandAssets.ts` and the raster icons), which is its own decision, and
`scripts/generate-scenes.ts`, which renders marketing scenes and nothing on the site. (The scenes moved
to the Synoptic ground and Archivo on 2026-10-21, still drawing the header mark as it is;
`docs/assets/README.md`.)

### 1.1.83 The brief's column joins the page-measure registry (2026-10-21)

DD-046's open half: `/` hand-typed `max-w-[64rem]` twice while every other page read
a registered measure, and the report shell hand-typed the same 72rem the registry
already names.

- **`.weather-brief-measure` (64rem)** is added beside `weather-page-shell-standard`
  (72rem) and `-wide` (84rem) in `app/styles/layout-shells.css`; the brief's two inner
  columns use it, and the focus mode that narrows only the brief narrows to the same
  64rem it names. No width changed anywhere — the literal became a name.
- **The report shell's content column** (`reportShell.tsx`, no-sidebar routes) reads
  `weather-page-shell-standard` instead of its own `max-w-[72rem]`.
- `/pricing`, the other page this debt item named, no longer exists (§1.1.78).

### 1.1.85 DD-043's ratchet holds; the first raw family migrates (2026-10-21)

The light theme's patch layer lost its worst part on 2026-10-09 (the per-hue
tables); what remains are floors that remap five raw Tailwind families for
`[data-theme="light"]`. Two facts this pass established before touching anything:

- **`text-slate-*` is not debt.** `@theme inline` in `tokens.css` binds the slate
  text scale to the theme text roles (1,392 call sites already semantic).
- **The floors rescue ~319 call sites across five families** — text-white (79),
  bg-slate-800/900/950 (94), border-slate-700/800/900 (130), border-white (15),
  divide-white (1) — counted by the new `tests/themeRawPaletteRatchet.test.ts`,
  whose baselines may only fall. New raw classes in these families fail the suite
  with the token to name instead.

- **First slice: `border-white/[0.06]` → `border-[color:var(--border-faint)]`**
  (RegimePhaseMap, CadenceCallCard ×2) — the one raw value whose token is
  pixel-identical in dark (0.06 alpha of near-white), so the migration changes no
  rendered pixel in either theme. Its specific floor rule in `tokens.css` is
  deleted; the catch-all floors stay until their family reaches zero.

The remaining families migrate file by file against the ratchet; alphas without
an exact token twin need a visual pass (`ui:iterate`, both themes) to move.

### 1.1.87 Every frame is a screenshot (2026-10-27)

A frame audit of eleven routes, every screen-height frame at a 1440×900 laptop and a 390×844 phone,
found 7 of 83 frames past the first screen naming the site, a date and the conditions. The header
hides on scroll, so the middle of every page was a picture with no source and no week. 45 of 105
frames cut through a block, and five blocks were taller than a phone screen. After the changes below
every frame passes on every route, at both sizes (`docs/agents/ui-ux-standards.md` §XXVIII).

- **The running head** (`app/components/runningHead.tsx`, mounted in the layout). Once a page's intro
  has left the screen, one 32px line at the top names the site, the conditions in the regime's ink,
  the date and the section on screen, with `whether.work` from `sm` up. It sits under the header
  while the header shows and takes its place when it hides. Pages hand it their facts by spreading
  `frameFactsAttributes` (`lib/navigation/runningHead.ts`) onto their intro: the report intro (its
  status word and "Data as of"; `/history`'s "Last completed month" stays on the date, in neutral
  ink, as its intro keeps it), the brief's call block (the week, and on a phone a second line with
  the call and "By area"), `/share`'s heading and every `SecondaryPageHeader`. Pages that mark
  nothing are named by their h1. The phone call strip under the header (`StickyCallStrip`) is gone:
  the head's second line is that strip, with the site and the week added. From `md` the head leads
  with the call instead of the page's name, and the floating desktop strip keeps only the direction
  glyph and its two actions (the card as an image, the call as text): 448px wide at the foot of a
  two-column section, its weather word, call and margin covered the text being screenshotted.
- **Sticky rows clear it.** The section chips and the report rail stick at
  `var(--top-chrome-height)`, which the head sets to the foot of the header and itself together.
- **Blocks fit a phone frame.** The `/signals` rows, the decision-area rows, the published briefs on
  `/history` and the `/concepts` pairs are marked as the units they are on a phone
  (`data-frame-block`); each `/signals` row prints "Since {date}" over its change, the column head
  it lost. `/about`'s "Where it fits" (862px) is two blocks, one per list.
- **Charts name their source.** The phase map, the month strip, the two score trends, the
  calibration chart, the five signal panels ("Month-end readings to …"), the two `/concepts` charts
  and the payback chart end in `ScreenshotCaption`, inside their border.
- **Desktop width.** From `xl` the homepage sets its two "what would change" questions side by side,
  the readings beside what the headline reading leaves out, and the record's spells beside its last
  changes.
- **`/concepts` no longer scrolls sideways on a phone.** The corpus chart's screen-reader table
  carried `sr-only` itself; a table cannot shrink below its content, so it laid out at 636px and
  made the page 651px wide. It is wrapped now, as the advice plane's table already was.
- **`bun run ui:frames`** writes every frame, `report.json` and a gallery to
  `artifacts/ui/frames/`, and with `--strict` exits non-zero on a frame that lacks a fact or a block
  taller than a frame. Not in the gate (no browser there). `waitForLayoutSettled` in the capture
  library returns -1 when the network never idles, so the audit reads the page height itself.
- Invariant 11 (`tests/architectureInvariants.test.ts`) now counts an attribute builder in `lib/` as
  a producer, since the running head's facts are spread rather than written in JSX.

### 1.1.88 Frames worth opening: the open question, drawn, answer first (2026-10-27)

§1.1.87 made every frame name its source. This makes them worth opening, by what is known of images
people engage with: a small specific gap provokes curiosity where a state does not, a frame is judged
at the size a channel previews it, a reader keeps the claim of a frame's title, and change holds
attention over position (`docs/agents/ui-ux-standards.md` §XXVIII, "Frames worth opening").

- **The margin names what is across the line.** On screens the trust strip's margin reads "Risk
  appetite 2 pts from Freezing" rather than "… from its change line" (`formatMarginReading` with the
  regime; `regimeAcrossLine` in `lib/regimePhaseSpace.ts`). Pastes are unchanged.
- **The running head carries the tension.** "◇ 2 pts from Freezing" after the condition word, in the
  caveat ink when the call could change next week (`formatNearestChange`, from the margin the page
  already prints); the page's address in place of the bare host (`whether.work/signals`); and, under a
  reading, a 2px rule in the week's colour. It now appears once the intro's top has gone under the
  header, since the brief's card is taller than a phone screen.
- **The phone card draws its tension.** Below `md` the brief's card draws the nearer score's
  `ScoreLadder` (this week's dot, last week's, the lines) above the trust strip; from `md` the map
  beside the call already does.
- **Answers lead.** `HomeSection`'s `lead` is the section's finding at `text-fluid-lg`. "How unusual is
  this?" leads with this spell beside the earlier ones ("This Cloudy spell has run 1 month-end so far.
  The one earlier ran 7 month-ends, May 2025 to Nov 2025."), over the band; `describeSpellLengths` now
  returns `{ lead, rest }`. "Why conditions are …" leads with the rule that answers it, over the table.
- **Section headings on the brief are 22px on a phone** (from 20): Slack previews a phone screenshot at
  about 0.43, where 20px lands under the 9px a reader can make out.
- **`bun run ui:frames` reports focal points at preview size** (`hasThumbnailFocal`), advisory. Phone
  frames of `/` with one went from 1 of 7 to 6 of 8; the strict checks still pass on every route.

### 1.1.90 One size per role, and nothing on a phone under 12px (2026-10-27)

A size audit of eleven routes at 390px and 1440px (painted text, SVG text as rendered, headings,
tap targets) found:
- on four report pages on a phone, the page title (15px) was smaller than its section headings (20px);
- page titles ran at five sizes from 15px to 48px, and section headings from 13px to 26px;
- 215 pieces of phone text were under 12px, 29 of them under 10px (the `/concepts` corpus chart's
  labels at 5px, the conditions map's at 8–10px);
- the brief's decision lists were 13px;
- the trust strip's basis warning took about four lines of every phone intro.

After the changes below, 38 pieces of phone text are under 12px and 5 under 10px; page titles are
one size per width (24.6px and 34px); section headings are 22px on a phone. Rules in
`docs/agents/ui-ux-standards.md` §XXVIII, "Sizes that hold at every width".

- **Page titles** use `text-fluid-2xl` on every shell (report intro, `.weather-secondary-title`, nine
  reading pages' h1s, `/api-docs`).
- **Section headings** are 22px on a phone and 24px from `sm`, across report sections, `/share`,
  `/history`, `/about`, `/resources` (whose h2s were 13px eyebrows), `/operate` and the reading pages'
  `.weather-secondary-section-title`. The brief's "Your decisions this week" joins its other sections
  at 22px.
- **The `/concepts` corpus chart** draws a 360-unit version below `sm`, at about 1:1, with 11px labels
  and a year every four years; the wide drawing is unchanged.
- **The conditions map** in "What would change our mind" is 320px wide on a phone (from 240).
- **Small type:** `text-fluid-nano` has a 12px floor, the ladder's line numbers are 12px, the
  `/about` corridor diagram's labels render at about 11px, and "Since Sep 30" on `/signals` rows is
  in the readable ink.
- **The brief's decision lists** ("Conditions change if", "Pause if", "Restart when", and the chosen
  area's answer) are `text-fluid-sm`.
- **Trust strip on a phone:** the basis warning prints its short form, "startup-market inputs left
  out" (`ScoringBasis.warningShort`), with the caveat diamond and the link to /trust; the full sentence
  from `sm`, and always when a note explains a different published week.
- **"Readings on this chart"** gets the shared 44px hit area. The other small links the audit found
  (the governed areas, the week keys, `/share`'s summaries) already had it.

### 1.1.92 Controls stay under the finger (2026-10-27)

An interaction audit of five routes at 390px and 1440px (focus walk, disclosures, controls timed
from press to change, forms) found eight things that moved, hid or said the wrong thing:

- **Sticky rows clear the header too.** The section chips and the report rail stick at
  `--top-chrome-height`, the foot of the header and the running head together. They stuck at the
  head's height alone, so when the header came back on a scroll up the chips went under it.
- **The header's direction** starts from where a reloaded or restored page is, not from 0, and
  ignores moves under 8px. A reload mid-page followed by a scroll up hid the header.
- **The running head drops the brief's call line while the header shows.** Header, both lines and
  the tab bar held about 175px of an 844px phone.
- **Plan horizon** lights the chosen option at once and marks the group `aria-busy`, its lamp
  breathing, until the address catches up. It waited about 800ms on a phone, which never prefetches.
- **The archived-view band sits under the week stepper.** Above the page, it pushed the stepper
  142px down on a desktop and 150–216px on a phone. Stepping between archived months now moves
  nothing. On a first visit the conditions legend above it also changed height; §1.1.93 holds it.
- **Copy Brief opens the share sheet on a touch screen only, labelled "Share Brief".** Desktop
  browsers with a share menu, and the `C` shortcut, copy the Slack block. Closing the sheet does
  nothing; any other refusal falls back to the copy.
- **Screen-reader text is never a scroll anchor** (`.sr-only { overflow-anchor: none }`). Chrome
  anchored to the conditions map's text alternative, centred in its figure, so opening "Readings on
  this chart" on a phone scrolled the page 81px.
- **The subscribe form validates in its own message line** (`noValidate`): a bad address set
  `aria-invalid` and printed under the form instead of a browser bubble.
- **"Skip to content"** draws above the sticky header (z-index 60), which covered it on every route.

### 1.1.93 A link opens what the sender had open (2026-10-27)

Follow-ups to §1.1.92.

- **The `/signals` instruments carry their open state in the address**, as the month picker
  (`advanced`) and the fossil record (`fossil`) already did: the rates charts `rates=1`, the curve
  `curve=1`, the score trends `trends=1`, the reference cycle `analog=1`. A link to an opened chart
  used to arrive with all seven questions closed. `/share`'s folds stay out of the address: the text
  that copies, the template list and the embed's customise panel are the incidental kind §XII
  exempts, and the embed builder already opens from `#embed`.
- **`UrlDetails` keeps the router's history state** when it rewrites the address, as the decision
  picker does; it wrote `{}` over it.
- **The orientation line stays on an archived week.** It is as true of an archived week as of this
  one, and a first visit can arrive on a shared archive link. Without it the legend lost a line, so
  on a first visit the week stepper under it moved up about 62px on the first step back. It now holds
  still on a desktop and at 360px; at 390px the four conditions an archived week lists wrap one line
  more than this week's one, a 21px move.

### 1.1.94 What a technical audit found (2026-10-27)

An audit of eleven routes at 390px and 1440px in both themes (contrast against the composited
ground, reflow at 320px, names, labels, headings, motion, scroll cost) passed on contrast, reflow,
names and labels in both themes, and found:

- **One caveat band.** `.weather-caveat-band` (`app/styles/feedback.css`) draws the 4px caveat rule,
  fill and ink that nine components had copied by hand. Two had drifted to a 2px rule, and "What the
  headline reading leaves out" had no diamond; both now draw the band, with the diamond.
  `tests/craftDetails.test.ts` rejects a component that spells the chain again.
- **/operate names each step once.** A section under a step that already states its title renders
  no heading of its own and is named by `aria-label`; it kept an `sr-only` h4 with the step's words,
  so the heading list read each step twice, two levels down. The decision test's body is a `div`, not
  a second region with the same name.
- **The conditions map's ping pulses twice and stops** (2 × 2.4s). It looped for as long as the page
  was open (WCAG 2.2.2).
- **An interrupted scrub ends where it started.** The `/history` timeline drops the drag on
  `pointercancel`, a lost capture, or the window losing focus, without committing, and a second
  pointer cannot take the handle mid-drag.
- **Scrolling re-renders nothing that did not change.** The scroll-direction state no longer carries
  a `scrollY` no one read, and the running head keeps its facts when they are the same: script per
  scroll frame went from about 1.0ms to 0.25ms on a phone, and layouts per frame from 0.5 to 0.
- **The running head, section chips and tab bar are opaque** instead of 95% over a backdrop blur, a
  blur pass per frame that showed through 5% of the fill.

### 1.1.99 Wrapped rows get a row gap (2026-10-29)

A responsive sweep over ten reader routes at 320–1440px found one repeated defect: a flex row
declared `flex flex-wrap gap-x-*` with no `gap-y`, so when its children wrapped the second row sat
on the first. The footer's two rows were the first (§1.1.14d); the same class of collision was
measured in shared components:

- **ScoreLadder** (`figcaption`, the label and its caption), **Fact** (`FactList`, label and value
  on /history and /comps), **RegimePhaseMap** (the two distance rows), **plainLanguage** (the scale
  label, dot and note), and the `/resources` context nav take a row gap.
- **/comps and /signals** dt/dd rows (`flex flex-wrap gap-x-2` with a `shrink-0` term and a
  `min-w-0` value) take `gap-y-1`: the value drops below its term at phone widths and the two
  touched.
- **The record table's "changed" badge** had no break opportunity between the regime word and the
  badge (`ml-2` is a margin, not a space), so at 320px it ran past the conditions cell into the
  latitude column. The pair is one wrapping flex row now, so the badge drops below the word.
- **The published brief's preview** (`<pre>`) wrapped at spaces but not inside a long token, which
  `overflow-hidden` then clipped; it takes `break-words`, as the share preview already did.

Checked, not changed: 10px and 9px labels inside `aria-hidden` SVG graphics (§XXII allows 10px
there), the `weather-hit::after` 44px hitboxes, and the timeline year ticks, whose 28px boxes are
a dense control rather than a 44px target.

### 1.1.104 Controls, one of each (2026-11-06)

An inventory of the controls under `app/` found the same job built several ways. The ones with a
defect a reader meets, or a shared part to reach for, changed:

- **The .pptx download on a published brief drew as bare text.** It carried `weather-button-pill`,
  a class no stylesheet defines. It is the pill beside the copy buttons (`PlainActionLink`).
- **History's phase-map window showed no selection.** The chosen span set `aria-current="true"`,
  which `.weather-pill[aria-current="page"]` never matches, and its sky utilities lost to the pill's
  unlayered paint. It sets `"page"` now.
- **One close key.** Ten × buttons share `CLOSE_CONTROL_CLASS`: 44px, the control radius, one hover
  fill, one icon size. The help modal's (shadcn's) was 28px.
- **One segmented control.** The share panel's presets and formats and the time machine's years use
  `SegmentedControl`; the presets and years had no pressed state for a screen reader.
- **Links that go somewhere are links.** The time machine's "Back to this week" (it said "Return to
  current") and its month steps, and the calendar picker's "Back to this week" (drawn as a stamp),
  were buttons calling `router.push`. The time machine's link to History said "History Dashboard".
- **44px targets.** The share panel's switch rows, the time machine's steps and years, `/share`'s
  format list on a touch screen, and the browser-alert toggle.
- **One text size for buttons.** Copy buttons were `text-xs` unless compact, beside link-buttons at
  `text-fluid-sm`; both are `text-fluid-sm`. Copy buttons say "Copied".
- **Pill links use `ActionLink`.** Thirteen `Link`s that wrote the pill's classes out by hand, at a
  smaller size, on Guides, the answer and toolkit pages, `/comps` and the scenario pages.

Left as found, for a decision rather than a fix: how many filled primaries the brief shows at once,
the four wordings of "go to this week's brief", the retry buttons' four looks, and the disclosures'
seven chevrons.

### 1.1.105 Ten pages got a structure, not a coat of paint (2026-11-06)

A screenshot pass over every page family, both themes at phone and desktop frames, found ten
surfaces spending width or scroll on the wrong thing. What changed:

- **`/share` file artifacts.** Each picture is capped at 160px on a phone, so the format list, the
  embed block and the subscribe form come into reach; from `sm` the picture keeps its 3:2 frame.
  Still one `<img>` per artifact, sized before it loads.
- **`/resources`.** The answer groups sit two across on a wide frame (`weather-grid`,
  `--col-min:28rem`), so "This week's answers, by area" reads as one screen instead of five.
- **`/signals`.** The "Since" column folded into the signal cell ("Signal and move · since Oct 26"),
  so the table spends its width on the line and the consequence instead of a column that mostly
  said "No change".
- **`/trust`.** The derivation and the source board sit side by side (`weather-grid`,
  `--col-min:28rem`); stacked, each left half the page empty.
- **`/brief/[week]`.** The copy panel follows "Guidance by area" rather than sitting between the
  delta and the rules it copies (`tests/publishedBriefPageOrder.test.tsx`).
- **`/operate`.** Each area's Pause and Restart cells take the full phone row, so the pair stacks
  instead of sharing a line with the rule beside it.
- **`/history/compare`.** A sticky A/B bar on a phone names both periods and their conditions: the
  two columns stack, and a reader deep in Period B had to remember Period A.
- **`/concepts`.** A year rail under the year strip jumps to a year's first entry, in a list that
  runs to ten thousand pixels.

Left as found: `/history` (already a structure), `/` (right order; it needs compression, not a
restructure), and `/compare`'s full A/B toggle.

### 1.1.108 Drawing what the pages only said (2026-11-18)

The owner asked for this and said it overrides maintenance mode. Before it, a pass listed the facts
the brief, `/signals`, `/trust` and `/history` state only in prose and that a drawing could carry.
Each drawing sits beside the sentence it draws, and the sentence stays: it is what gets copied and
cited (§XV). Each drawing reads the same object as its sentence. Every mark that stands for a past
month opens that month in the time machine, and hover, keyboard focus and a tap show the same
words.

- **`/`, the conditions chart.**
  - An area chooser shades the chosen area's pause region and restart region
    (`lib/report/ruleRegions.ts`, `RuleRegionsChart`). An "or" pause is an L of half-planes, an
    "and" restart a corner box. The gap between them is left bare and named.
  - A switch plots the reading with the startup-market inputs counted, and names the areas that
    would move. The guidance never changes.
  - Both are links to URL states, not radios. Radios took the first screen's form fields from 21
    to 27, and that budget only falls.
  - The same day, the chart got two rows of questions. "Which area?" writes `?decision=`, so the chart
    and the decision picker make one choice. It sets the picker's cookie and announces a
    `whether:decision` event, which the chart also hears. `?rule=` still opens its area.
  - "Which reading?" offers this week's reading, the reading with startup-market inputs counted, and
    the reading after one, two or three quarter-point Fed cuts or one hike (`?reading=`; `?counted=1`
    still opens counted). The filled marker moves and this week's stays hollow. One sentence under
    the chart starts with the areas that would pause or restart. The Fed steps move the 1-month rate
    one-for-one with everything else as this week, re-scored by the engine (`lib/report/rateScenario.ts`).
    A step that draws the same picture as the step before it is left out.
  - Where the 1-month rate makes the whole of funding pressure (the composition decides), the
    chosen area's funding-pressure lines and the change line carry that rate ("76 3.92%"). The
    "In interest-rate terms" fold drops its "That is the 1-month Treasury bill rate …" line, which
    those labels draw. An area on hold offers "Email me when Hiring restarts", and "Copy link"
    copies the chart's URL.
- **`/operate`.**
  - Each rule row draws its area's regions on a 72px map, at one scale for all five rows. The
    map replaced the short bar, which only restated the badge.
  - "Each area by month-end" applies this week's lines to the last twelve month-ends.
  - Fundraising and New bets read "at the line" while funding pressure stood 14 points past their
    76. The row took the rule's first stored line on a 0-point tie. `buildAreaRows` now takes the
    week's scores and calls `selectPauseCondition`, on `/operate` and `/share`.
- **`/`, the rest.**
  - The two market inputs in "What changed" draw their daily trail, with their line and the
    comparison reading, and a range input reads a day (`lib/report/home/inputTrail.ts`). A trail is
    drawn only when it ends at the figure the row prints.
  - The hero's figures draw the 178 month-end readings as a faint histogram behind the rule, with
    the rank as its title. The rank is not repeated as hidden text: the sentence beside the figures
    says it in words, and the copy cost 24 words of the first screen's budget.
  - "A rare one-month move" gets the record's one-month moves as bars, with the needed move marked
    (`describeScoreMoveHistogram`; the word "rare" now reads from the same counts).
  - "Has this happened before?" draws each stretch of conditions by its length, the current one
    open, the shortest on record as a rule.
  - The last-time card draws the months from that change to three months on, against this week's
    reading. Its "Compare Sep 2022 with Dec 2022 →" went to `/history/compare`, which redirects to
    `/history`; it is gone, and the panels draw those months.
- **`/signals`.**
  - "Against its line" is a rail on every row. Every row runs easier to the right, so the hard side
    is the same side on each.
  - An inputs → scores → areas diagram (`lib/report/signalFlow.ts`) replaces each row's
    "Affects" and "Feeds into" lines, which stay as screen-reader text on the unfiltered view.
  - Each closed question draws its answer at text height in its summary. Those marks are
    `aria-hidden` and hold no links, since a link inside a `<summary>` is not reachable cleanly.
    The opened panels carry month links instead. "Which past cycle" has no picture: it is a
    hand-picked cycle, and no small drawing of it would be honest.
- **`/trust`.**
  - This week's arithmetic for each score is a bar on 0–100 (`lib/report/scoreComposition.ts`):
    solid where an input counted, hatched where it took points away, dashed where it was left out.
    A sentence above each bar says the same sum.
  - The composition renders nothing unless staged re-scoring reproduces the published score.
  - Funding pressure's bar takes the 1-month rate on one native range, 3.00% to 4.50% in hundredths
    (`?rate=`). Moved, the bar redraws at that rate through the engine (`buildRateDial`), this
    week's total stays marked, and the answer says which areas would pause or restart, and how far
    that rate is from this week in Fed steps. The curve's parts are named "Recession warning gauge"
    there, the site's name for the curve, in place of "Yield curve".
  - The trust strip's "held 7 of 10 months at this distance" gets one square per month.
- **`/history`.**
  - "By year" was one word per year, which hid changes inside a year. It is now a year × month
    grid of month-end conditions (`lib/report/recordCalendar.ts`), read by calendar, which the
    band cannot do. It never shows the briefs (§XXX).
  - "4 of 7 changes had advance warning" gets a mark per change.
  - Each row of "How the record held up" draws the crossing score's distance to its line over the
    six month-ends before the change, with the 5-point band shaded, on one scale.
  - "Monthly readings" draws the room-to-move score over every month-end, with a readout.
- **The published-week cells drew their patterns in Covenant's inks.** They were dark on Stormy's
  navy and pale on pale Freezing. They now follow `isLightField`, as §XXX states and the band
  does. The year grid uses the same cells.

Left out, each for a reason:
- The base-rate squares show only on `/trust`: the other strips already leave the base rate out.
- "Each area by month-end" is not drawn on archived views, whose twelve months would have to end
  at that month.
- Several marks are narrower than 44px on a phone: the grid cells, the bars and the squares. Each
  takes a 44px height, and on touch the first tap only shows its words.
  - 2026-11-25: the drawing is the target instead. A tap anywhere in it chooses the nearest mark
    (`lib/ui/nearestMark.ts`) and shows its words above the finger with a 44px "Open Sep 2022"
    link, which replaced "Tap again to open" and its second tap on the same few pixels.
