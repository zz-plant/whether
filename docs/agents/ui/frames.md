# Frames

Covers screenshots of any part of a page: what each frame names, what it draws, and the type sizes that hold at every width: §XXVIII. Any other § number is in [the index](../ui-ux-standards.md).

## XXVIII. Every frame is a screenshot

Added 2026-10-27 with `docs/decisions/feature-log/01-product-surfaces.md` §1.1.87. A reader shares a page in one of two
ways. On a phone it is the whole screen, wherever they stopped scrolling. On a laptop it is a box
dragged around one block. A page reads well as a screenshot only if both pictures name their source
and hold their unit whole. `bun run ui:frames` (scripts/ui-frames.mjs) walks every live route at a
1440×900 laptop and a 390×844 phone, frame by frame, and fails a route on either. It is not in the
gate, which has no browser: run it after layout work, beside `bun run ui:iterate`. The default run
is dark; `-- --theme light` walks the light theme into `artifacts/ui/frames-light/` (2026-11-17:
the audit had only ever walked dark, the second theme).

- MUST: name the site in every frame, and on a page that reports a reading, the date and the
  conditions too. Past the first screen, the single sticky masthead (`GlobalHeaderRouteGate` +
  `useMastheadReading` in `app/components/runningHead.tsx`) morphs in place into the reading
  running head (`[data-running-head]`) so top chrome stays one 48px bar instead of stacking two
  headers. A page hands it the facts by spreading `frameFactsAttributes(…)`
  (`lib/navigation/runningHead.ts`) onto its intro block: the report intro, the brief's call block,
  `/share`'s heading, a reading page's `SecondaryPageHeader`. A page that marks nothing is named by
  its h1. On 2026-10-27, before the head, 7 of 83 frames past the first screen named all three.
- MUST: keep a sticky row below the masthead, not under it:
  `top-[var(--top-chrome-height,0px)]`, as the report rail does. The masthead sets the variable to
  its own live height (`3rem`, or `4.75rem` on phone `/` when the compact brief-call line is open).
- MUST: fit every block a reader would frame in one phone frame under the head (about 810px). A
  block that is a list of units marks each unit `data-frame-block` (the `/signals` rows, the area
  rows, the published briefs, the `/concepts` pairs), and each unit carries its own labels: a
  phone row of the signals table says "Since Sep 30" over its change because the column head is
  hidden there. A block long by nature, opened on purpose, carries `data-frame-exempt` and the
  reason beside it.
- MUST: end a chart a reader crops in `ScreenshotCaption`, inside its border, with its period
  where the figure does not already print one: the record's phase map, the month strip, the score
  trends, the calibration chart, the signal panels, the `/concepts` charts and the payback chart.
- MUST: hide a screen-reader table behind a wrapper (`<div className="sr-only"><table>`), never
  with `sr-only` on the `<table>`. A table cannot shrink below its content, so a 1px one lays out
  at full width: one on `/concepts` made the phone page 651px wide and every screenshot of it came
  out zoomed out. `tests/scripts/uiFramesLib.test.ts` scans for it.
- SHOULD: from `xl`, set parallel blocks side by side rather than stacking them in a column whose
  prose stops at reading width. The homepage's two "what would change" questions, its readings
  beside what they leave out, and its record's spells beside its changes do this; a laptop frame
  then holds both halves of an answer.
- A heading left at the foot of a frame depends on where the reader stopped, and no layout removes
  it everywhere. The head names the section in the next frame; the audit reports the rest.

### Frames worth opening (2026-10-27, §1.1.88)

A frame that names its source is attributable; one people open also leaves them a question
and shows them where to look. What the research on images people engage with says, as rules here:

- MUST: carry the week's open question, how near the reading is to changing and to what. The
  margin names the conditions across the nearer line and the move that crosses it
  ("Freezing if risk appetite falls 2 pts", `formatMarginReading` with the regime, 2026-12-22;
  `regimeAcrossLine` in `lib/regimePhaseSpace.ts`), and the running head prints the same words
  (`formatNearestChange`), in the caveat ink when
  the call could change next week. A small, specific gap ("2 points from Freezing") is what
  provokes curiosity; a state ("Cloudy") does not. Screens only: pastes keep `formatMargin`.
- MUST: draw the claim the frame leads with. The brief's guidance block on a phone draws both
  scores as figures above the trust strip (`DecisionHero`'s `phoneFigure`): each number and where
  it stands against its pause line. Without a figure there a phone screenshot of the block was
  text alone. From `md` the block's right-hand column holds both scores, each over a ruled line
  with its lines named in place (`DecisionHero`'s `aside`, `ScoreLadder`'s `figure`, 2026-11-10).
  The conditions map held that column until then; it is in "What would change our mind"
  (`WhatWouldChangeSection`) at every width now. Last week's dot, which shows a move toward a
  line, is on the working ladder in "What changed this week".
- MUST: lead a section with its answer, before its evidence. `HomeSection`'s `lead` is the
  finding, set at `text-fluid-lg` between body and heading: a reader's eye reaches a frame's title
  first and keeps its claim. "Has this happened before?" leads with this spell beside the earlier ones
  (`describeSpellLengths` returns `{ lead, rest }`); "Why conditions are …" leads with the rule
  that answers it, over the table.
- MUST: keep a focal point at preview size where a frame can. Slack previews an image about 360px
  tall, so a phone frame shrinks to about 0.43 and a laptop frame to 0.4, and type under about
  9px there cannot be made out. The brief's section headings are 22px on a phone for this.
  `bun run ui:frames` reports, per route, how many frames keep one (`hasThumbnailFocal`); it is
  advisory, because a page's middle cannot all be large type.
- SHOULD: point a frame at where the rest is. The running head prints the page's address
  (`whether.work/signals`), short enough to type from a screenshot, and a 2px rule in the week's
  colour, which still says which weather it is when the words are too small to read.

### Sizes that hold at every width (2026-10-27, §1.1.90)

A size audit of eleven routes at 390px and 1440px found the page title the smallest heading on
four report pages on a phone (15px under 20px sections), page titles at five sizes from 15px to
48px, section headings at 13px to 26px, 215 pieces of phone text under 12px (29 under 10px, the
`/concepts` chart's labels at 5px), and the brief's decision lists at 13px. One step per role now:

- MUST: set a page title in `text-fluid-2xl` (24px on a phone, 34px wide) on every shell: the
  report intro (`CommandCenterNavBlock`), `.weather-secondary-title`, and the reading pages' h1s.
  The brief's call is the one exception, as its card's headline.
- MUST: set a section heading at 22px on a phone and 24px from `sm`
  (`text-[1.375rem] leading-tight sm:text-2xl`; `.weather-secondary-section-title` matches). The
  brief's own sections step to `text-fluid-xl` from `sm`. A heading styled as a small label
  (`type-eyebrow` on an h2) is a section heading at the wrong size.
- MUST: draw nothing on a phone under 12px. `text-fluid-nano` has a 12px floor; the ladder's line
  numbers are 12px. A chart whose coordinate box is wider than a phone draws a phone version
  rather than scaling its labels down (`adviceCorpusSection.tsx` draws a 360-unit drawing below
  `sm`); a fixed-size diagram sets its labels so they render at 10px or more. A chart drawn
  narrower than its viewBox on a phone carries `weather-phone-labels` and sets `--phone-label`
  to the size, in its units, that draws at 12px on a 320px phone (typography.css, 2026-11-12).
  Measure SVG text at its rendered size: an audit that reads `font-size` reports a 5-unit label
  drawn at 13px as 5px.
- MUST: set the lines a reader acts on at `text-fluid-sm`, not caption size: the brief's "Conditions
  change if", "Pause if", "Restart when" and the chosen area's answer.
- MUST: keep the trust strip's phone line to one short phrase per cell. The basis warning prints
  its four-word form there (`ScoringBasis.warningShort`, "startup-market inputs left out"); the full
  sentence from `sm`, and always when a note explains a different published week.
