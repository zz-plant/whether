# Controls

Covers links, buttons and the shared primitives, how a control is drawn, telling a control from a display, and the components to copy: §X, §XXVI and §XXVII, and the golden component references. Any other § number is in [the index](../ui-ux-standards.md).

## X. Shared action-link primitives
- Reuse `app/components/ui/actionLink.tsx` for entry-page CTAs before introducing new one-off class chains.
- Use variants consistently:
  - `primary`: main CTA (`weather-button-primary`) with 44px touch target.
  - `pill`: secondary navigation CTA (`weather-pill`) with shared hover/focus/touch behavior.
  - `ghost`: tertiary button-style navigation (`weather-button`) for lower-emphasis actions.
  - `inline`: textual back-navigation links that still preserve focus-visible and touch-manipulation rules.
- Keep touch/manipulation and min-height behavior intact; only add `className` overrides for layout positioning (e.g., `mt-auto`, `justify-center`, icon gaps), not to remove focus affordances.
- A link that goes somewhere is a link (`ActionLink`, or `Link` with the register's class), not a button that calls `router.push`: it opens in a new tab and says where it goes. The time machine's "Back to this week" and month steps were buttons until 2026-11-06.
- Copy buttons are `ClipboardActionRow`, at `text-fluid-sm` like `ActionLink`, and say "Copied" when done ("Copied!" and "Link copied!" went 2026-11-06).
- Every × that closes a dialog, sheet, popover, toast or notice takes `CLOSE_CONTROL_CLASS` (`app/components/ui/closeControl.ts`) and `<CloseIcon />` at its default size; the call site adds only its position. Ten were hand-written on three radii until 2026-11-06.
- Pick-one choices are `SegmentedControl` (`app/components/ui/segmentedControl.tsx`): `segmented` for a short strip, `choices` for a longer list. The share presets, the share format and the time machine's years were hand-drawn sky-tinted buttons until 2026-11-06, and the presets and years had no pressed state. A choice that navigates on every arrow key (a month grid in a dialog) stays a set of buttons. A segmented control with its visible name before it is `LabeledSegmentedControl`; a choice that may be left empty passes `onClear` (a press on the chosen option clears it), not `aria-pressed` toggles.
- Before building a control, a table or a chart part, look in `docs/design/shared-pieces.md`, the list of every shared piece and where it lives. The rate-free ones (fold, copy, share sheet, segmented picker, tooltip, dialog, slide panel, table, button, close key) live in `packages/ui` (`@whether/ui`), imported through same-named files under `app/components/ui/`; they read only the variables in `packages/ui/src/tokens.css`. `bun run lint` flags a hand-written `<details>`, `<table>`, clipboard write or share-sheet call outside them (`shared-pieces/use-shared-piece`).
- A row of links that switches between pages, sections or views is `TabRow` (`app/components/ui/tabRow.tsx`), the one shown `aria-current="page"`: `underline` for a group's pages (`SectionTabs`), `pill` for a block's views that are still URLs (the phase map's window, the signal filters, the conditions chart's area and reading, /trust's distances, the brief's view choices). Six pill rows drew their own until 2026-12-16; `tests/app/components/ui/tabRow.test.tsx` fails on a pill with `aria-current` outside it. A pick-one with no URL of its own is `SegmentedControl`.
- Months to pick are `MonthGrid` (`app/components/history/monthGrid.tsx`), with the surface's paint (`tint`, `key`, `panel`); four copies were drawn by hand until 2026-12-16.
- The panel at the right under the header (the share rail, the time machine) is `SlidePanel` (`app/components/ui/slidePanel.tsx`), `corner` or `sheet`; it owns the backdrop, the entrance, the eyebrow title and the close key.
- A table of data is `DataTable` and its parts (`app/components/ui/dataTable.tsx`): it sets the caption first and screen-reader only, gives every head cell its `scope`, owns the scroll container (`scroll`: `x`, `x-from-md`, `both`), the `stack` layout (a table from `md`, blocks below) and a chart's data table (`screenReaderOnly`, hidden by its wrapper, §XXVIII). Each table's own padding and ink stay at the call site. Sixteen tables hand-built their markup until 2026-12-16, three with the caption after the column group and two without `scope`; `tests/app/components/ui/dataTable.test.tsx` fails on a `<table>` drawn outside it. `AreaTable` draws its frame with it.

## XXVI. Controls as instrument parts

Added 2026-10-13 with `docs/decisions/feature-log/09-vocabulary-and-trust-state.md` §1.1.73. A control is drawn as a part of
an instrument: what it is shaped like says how it works. The form is physical, the paint is not —
§XXV's ban on gradients and specular on a control stands.

- MUST: a segmented control is a well with keys in it. The track is a tone below the card
  (`--bg-nested`); the chosen key takes the raised fill and a strong border (`--bg-raised`);
  a key sinks while pressed (`translateY(1px)`). No part of it casts or insets a shadow
  (2026-11-10, DESIGN.md "Elevation & Depth"): until then the well was `--well-inset` and the
  chosen key `--elev-1`, the last depth on the paper. All of it lives on
  `.weather-segment-track` and `.weather-segment-option` in `app/styles/controls.css`, driven by
  the native radio's `:checked`, `:hover` and `:active`; `ui/segmentedControl.tsx` only lays the
  parts out. A tint was the whole selected state until now, and at 15% of the ink it barely
  separated from the track.
- MUST: every key carries a lamp, unlit until chosen. The choice then reads by form and by a mark
  as well as by fill, which is what a reader with low contrast sensitivity or a washed-out screen
  needs. It is a dot, so it is round (§XIV).
- MUST: options that are points on one ordered scale (runway bands, the funded stages) pass
  `ordinal`: a rule along the foot of the well with a tick under each key and a pointer under the
  chosen one. An option off that scale passes `apart` and stands after a divider with no tick:
  Bootstrapped is not a stage after Series B+.
- NEVER: a gradient, a specular edge, a texture or a coloured glow to make a control look
  physical, and no shadow on a key or a well. Its form is its border, its fill, the lamp and the
  1px press. A button's one shadow is `--elev-control` (§XIII, 2026-11-12), the same on every
  button, which says it can be pressed rather than drawing it as a part.
- Motion is the press only: 120ms on the transform, and none under reduced motion.
- MUST: the same parts outside a track. A stepper's ends are `.weather-step-key`s standing in a
  well around what they step (the week stepper, `app/components/home/WeekStepper.tsx`); the end
  with nothing beyond it sinks flat and unlit rather than drawing a faded copy of a key. Above the
  guidance the week stepper has drawn without its well or its keys' frames since 2026-11-10
  (`.weather-hero-period` in `app/styles/surfaces.css`): two nested boxes were the first thing in
  the reading column. A toggle
  button whose state is `aria-pressed` is a `.weather-key` (the calendar's months). An option in a
  picker's list carries the lamp (`.weather-choice-item`), not a check over an action-ink wash.
- NEVER: a translucent popup with nothing blurred behind it. At 95% the page's text read through
  the header's pickers and the calendar; a popup is opaque, or it blurs what it covers (§XXV keeps
  the blur where text must stay legible over a scrolling page).

## XXVII. Display or control

Added 2026-10-21. A **control** changes what the page shows or takes the reader somewhere: a
link, a button, a disclosure, a picker, a segment, a key, a field. A **display** states a fact and
does nothing when pressed: a stamp, a delta, a figure, a mark, a label, a callout, a chart. Each
cue below belongs to one side, and a reader learns the split from the first page they use. The
action colour is the ink (§XVI), which most displays are drawn in too, so these cues are what
tells a control from a display. From 2026-10-14 to 2026-11-10 it was the week's ink under a
regime shell, the same hue as the condition word.

| Cue | Belongs to | Notes |
| --- | --- | --- |
| The action colour: `--accent-action`, and the `sky-*` / `cyan-*` utilities folded onto it | controls | A display that names the condition takes `--regime-ink` from its own token (the condition word beside the guidance, the intro's status word, the running head), never through the action aliases |
| An underline | links | A term with a definition is a link to it, or plain text with the gloss beside it |
| The control radius (`--radius-lg`) with a frame | controls | §XIV: a framed display is a stamp at `--radius-sm`, a data tile at `--radius-md`, or unframed |
| A 1px rise under a fine pointer, or a press (`translateY`) | controls | |
| A chevron | disclosures and pickers | §XII |
| `cursor: pointer`, or any `hover:` change | controls | A row or a run that brightens under the pointer promises a click it does not answer |
| A lamp (a filled dot in a key) | controls, for the chosen option | A filled dot outside a key is a data mark (§XIV's mark table), drawn in ink or its condition's ink |
| The stamp frame (`.weather-tag`, `type-stamp`, `rounded-sm border`) | displays | A link drawn as a stamp reads as a label; give it the `pill` or `inline` variant (§X) |
| The line-state glyphs, the caveat diamond, the condition glyphs | displays | §XIV, §XXIV |

- MUST: draw a display in the ink roles (`--app-text`, `-secondary`, `-muted`, the `slate-*`
  utilities folded onto them), a condition ink, a line-state ink or the caveat ink. A callout
  that wants to stand apart takes a neutral frame (`border-slate-700/70` on a `slate-900/40`
  fill), not a tint of the action colour: under a Cloudy week before 2026-11-10 a sky-tinted note
  drew as a tan box beside the tan stamp and the tan Copy button, three different jobs in one hue.
- MUST: draw a data series, a marker line or a progress bar in ink (§XVI's ink-and-dash rule).
  A scatter in the action colour reads as a selection.
- A control's own state marks take the action colour: the current tab's rule, a picker's chosen
  item, a segment's lit lamp, a focused field's ring. They sit inside the control, and the guard
  reads them as part of it.
- NEVER: a display set in a control's box. The sticky strip's direction badge was a 28px icon in
  a 6px frame, the same shape as the download button three items to its right; it is a glyph now,
  unframed, beside the words it qualifies.
- NEVER: a control class on a display. `.weather-hub-chip` lifts on hover and sets a pointer; the
  toolkit cards wrapped one around the word "Tool", inside a card that was itself the link, so it
  read as a second button. A label inside a link card is a `Tag`.
- `tests/repoRules/displayControlCues.test.ts` reads every component under `app/` and fails when an element
  outside any link, button, label or picker part carries the action colour, a `hover:` change or
  a control class, or when a link or button carries the stamp frame.

## Golden component references (copy these patterns)

When building or refining a UI piece, imitate these canonical examples instead of inventing new wrappers or copy registers:

- **Section container**: `app/components/home/HomeSection.tsx` (`surface="open" | "sheet"`, `<time>` via `DatedText`, question heading + one-sentence answer lead).
- **Interactive browser-local widget**: `app/components/home/TrackedDecisionsQueue.tsx` (`useBrowserSource` for hydration-safe storage, `summarizeTrackedDecisions` for canonical verdict copy, explicit `idle | copied | failed` button feedback, `aria-label` on icon/row actions).
- **Progressive-disclosure form**: `app/components/home/AskDecision.tsx` (one field first, then the call, with cash and spend in a fold under it, `aria-live="polite"` for the answer).
