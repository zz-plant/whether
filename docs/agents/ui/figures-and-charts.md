# Figures and charts

Covers setting a number, drawing a threshold, diagrams at different widths, and the record band: §XV, §XVII and §XXX. Any other § number is in [the index](../ui-ux-standards.md).

## XV. Encoding a number (figure register, and when to draw the line)

Scope: any surface that states a reading, a threshold, or the distance between them.

### Figure register

- MUST: set a figure in mono (`--font-mono`, `.mono`, `font-mono`) only when it has to align
  **with other figures** — a table column, the two sides of a before/after comparison, a rail's
  own labels. Monospaced digits share an advance width, which is what makes a column diffable.
- MUST: set every other figure in the sans with `tabular-nums` — a number in a sentence, a score
  beside its label, a delta beside its arrow. That fixes the digit width, so a value updating in
  place does not shift its neighbours, without changing the face.
- NEVER: render the same figure in two faces. The boldness score was mono in `StickyCallStrip`
  and sans in `DecisionHero`, which read as two quantities on one screen. One number, one face,
  across every surface it appears on.
- A score set as a figure is `.type-figure` (`app/styles/typography.css`, 2026-11-10): the display
  voice (Bricolage Grotesque since 2026-11-12) at weight 800 with `tabular-nums`, sized by the caller. `ScoreLadder`'s `figure` prop draws a
  score that way: the number, one sentence of where it stands against its pause line and, unless
  `"compact"`, a ruled line with its lines named where they sit. The brief states its two
  published scores so, in the guidance block's right-hand column from `md` and side by side on a
  phone. The
  working ladder, with its key, ranges and scrub, keeps the plain caption. It is the one place a
  number takes the display face.

### Encode the claim, don't only state it

- MUST: encode a threshold claim on the surface that makes it. A bounded rule is three numbers on
  one scale — the reading, the line that trips it, the line that clears it — and prose can only
  state them and leave the reader to subtract. `ThresholdLadder` draws exactly that; reach for it
  before writing another sentence with numbers in it. The prose stays: it is what gets copied
  into Slack and cited. It just stops being the only thing carrying the distance.
- MUST: use one encoding per concept per screen. Until 2026-09-03 the weekly brief showed
  distance-to-threshold three ways at once — a fill bar on an arbitrary 30-point reference, a
  rail on the real 0–100 scale, and three rows of prose — so a reader had to learn three
  vocabularies for one idea. The rail won because it is the only one that is decodable without
  being told its domain.
- MUST: state the domain of any autoscaled or arbitrary-reference graphic next to it. This is the
  rule `app/components/ui/sparkline.tsx` documents and the deleted `ThresholdProximityBar`
  violated: a bar whose full width silently meant "30 points" cannot be read, only glanced at.
- MUST: draw panels meant to be compared with one encoding, one scale, and one orientation —
  small multiples. A pair where one signal got a rail and the other got a sentence is not a pair.
  Where two signals trip in opposite directions, `invert` the falling one so trouble sits on the
  same side of both rails; the rail ends label themselves, so the flip stays visible.
- NEVER: draw a graphic whose numbers are derived separately from the copy beside it. Parse the
  displayed sentence (`buildBoundedConditionRails` in `lib/report/decisions/operatingCalls.ts`) or pass one
  source to both. A second derivation eventually disagrees with the sentence under it, and a
  graphic that contradicts its own caption costs more trust than no graphic at all — so copy that
  will not parse renders nothing.

## XVII. Responsive diagrams

- Keep prose labels in HTML for flow diagrams, so labels wrap at mobile widths and text zoom. SVG is for the artwork, not a fixed-width page of text.
- Bound the coordinate and rendered widths of text-bearing charts. `ThresholdLadder`
  caps its coordinate width at 300 and rendered width at 1.4 times that; wider parent
  rows must not reduce its labels to miniature type on phones or inflate them on desktop.
- Keep threshold captions inside the frame using their text width, stack nearby captions,
  and give the current reading a separate row from the domain endpoints.
- Give plot frames padding for endpoint strokes and markers. Use `weather-data-plot`
  for non-scaling line strokes; do not apply that rule to decorative icons.
- Put multi-series legends outside the plot where they can wrap. Labels tied to nearby
  endpoint values overlap as the series converge. Preserve domain and freshness captions.
- Check mobile and desktop in both themes; use the canonical regime colors in diagrams.

## XXX. The record band

Added 2026-11-10 with the Covenant rebuild (`docs/design/rebuild-covenant.md`). The record band is
the strip under History's header: every month-end reading since the record began, drawn once. It
sat under the header of every route until 2026-11-25; the others printed its category
line alone until 2026-12-22 and print nothing there now (`RecordBandRouteGate`, `showsRecordBand`). With the homepage's sky, it is one of the two places colour commits at page scale (§XVI,
§XXV). Since 2026-11-12 it is the Forecast's weather strip: each field is a small sky, and the
readout shows the month as a card with its scores as large figures.

Its parts are `app/components/recordBand.tsx` (the server drawing), `lib/report/history/recordBand.ts`
(its model), `lib/report/history/recordBandCodec.ts` (the month tokens and the line geometry),
`app/components/recordBandReadout.tsx` (the month readout), `app/styles/record-band.css` and, on
`/history`, `app/history/recordPlateCanvas.tsx`. `tests/lib/report/history/recordBand.test.ts` holds the drawing and
the frame.

- MUST: mount it once, in `app/layout.tsx`, directly under `GlobalHeader`. A route never mounts a
  second one; `/history` changes the one it has.
- The band is a native disclosure on every route (2026-11-21, the one-page brief): its summary
  keeps the category line and says "The record since 2012". A 4px proportional strip of the runs
  sits on the summary's bottom edge, hidden while the band is open and thickening to 8px on hover
  or keyboard focus. The strip is the record's own proportions, not a decorative gradient, and is
  `aria-hidden`; the summary's words carry the meaning. `/history` opens the disclosure on arrival
  so the plate canvas has a height to draw into, and closes it on leaving if that route opened it.
- MUST: make every mark a reading. A field is a stretch of conditions, filled from `data-regime`
  through `--regime-accent`. Two bundles of fine lines cross the fields, risk appetite above and
  funding pressure below, so easier is up, as on every other drawing. The band carries no
  decoration.
- MUST: give a condition a line pattern as well as a fill, so a stretch reads without its colour:
  plain for Sunny, a slow wave for Stormy, a tight ripple for Cloudy, a zigzag for Freezing. Where
  the band is narrower than 46rem every line is plain: at two pixels a month a pattern aliases
  into noise.
- MUST: keep the two line inks the same in both themes, as the fills are: `--band-line-on-light`
  on Sunny, Cloudy and Freezing, `--band-line-on-dense` on Stormy, the one dense fill since
  2026-11-12 (`isLightField`). A field's sky lifts its top a fifth toward the paper, never more,
  so the line ink chosen for its fill still holds at the top.
- A drawing of the month-ends arranged another way is not a second band (2026-11-18): `/history`'s
  year × month grid (`conditionsByYear.tsx`) reads the record by calendar, which the band cannot.
  It shows month-ends only, never the briefs, and draws each cell with the published-week cell's
  fill and pattern (`.record-week-cell`), whose rules take the band's inks by `isLightField`.
- MUST: keep the two records apart. The fields and lines are the month-end readings, scored with
  today's formula. The marks under the band are the briefs as published, one each, from a dashed
  line where publication began; a week with no brief has no mark. The caption counts each record
  under its own name.
- MUST: say what the site is and name the band's colours in its foot (2026-11-18), at every
  width: the category line (`categorySentence`, `lib/seo.ts`), then a key with a swatch of each
  condition's fill from the data-regime map, listing only the conditions the record holds, then
  the two counts. On a phone the lines are plain, so the fill is the only cue; there was no key
  at any width, and the category line was a dismissible first-visit line on the homepage under
  the band, read after the band if at all. Where a brief and its month-end name different conditions,
  `findRecordDifferences` states both facts and claims no cause.
- MUST: draw the still band on the server from the bundled month-end series, with no request and
  no script. The two client pieces read the band's own `data-months` attribute and take their
  geometry from `recordBandCodec.ts`, never from `recordBand.ts`, `timeMachineCache` or
  `publishedBriefs`: a client component that reaches a data module ships the data.
- The month readout makes the band a slider once the page is live. The caption names the month
  under the pointer, its conditions and its two scores. Arrow keys step a month, or a year with
  Shift; Home and End go to the ends; a click or Enter opens the brief as it read that month;
  Escape, leaving or blurring restores the caption. The strip sets `touch-action: pan-y` (§VI).
- The readout's card (`[data-record-band-reading]`) is drawn on the server, empty and hidden, and
  filled by the readout: the month, the condition word with its glyph (`ConditionIcon`, §XXIV)
  and both scores in `.type-figure`. It is `aria-hidden`; the slider's `aria-valuetext` carries
  the same words. It slides with the pointer without measuring itself (`--at`, the cursor's share
  of the band, sets its left edge and moves it back by the same share of its own width), and takes
  `width: max-content`, or near the right end it was squeezed into what was left of the band.
- MUST: hand the month's condition to the homepage's sky while it is read (`data-regime` on
  `[data-hero-sky]`, resolved by the data-regime map and cross-fading in 300ms, §XVI) and take it
  back on every way the reading ends. The guidance on the sky does not change; the card names the
  month the sky shows.
- The drawn strip is 4.25rem tall where the band is narrower than 46rem and 9.375rem from there.
  `/history` keeps that height (it opened to 300px until 2026-12-22, over the page's answer).
  There `RecordPlateCanvas` renders the `data-record-plate` marker the stylesheet names each
  stretch by, then lays a canvas over the same fields with a denser engraving that opens under
  the pointer. The canvas stays out below 736px and draws one still frame under reduced motion.
