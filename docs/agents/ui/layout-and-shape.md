# Layout and shape

Covers depth and elevation, corner radius and small marks, spacing, and how containers wrap and stack: §XIII, §XIV, §XXI and §XXIX. Any other § number is in [the index](../ui-ux-standards.md).

## XIII. Depth and enclosure

Scope: every element that draws a box — a border, a fill, or a lift — under `app/`.

- MUST: let the outermost container own the elevation. A box nested inside another that casts its
  own offset shadow reads as floating above the thing containing it, and enclosure stops meaning
  grouping. The ladder at the end of `app/styles/surfaces.css` enforces this for boxes made from a
  `weather-*` class; it cannot reach one written as Tailwind utilities, so that case is on the
  author.
- MUST: tell a surface from the page by its hairline and a step of tone, and let its lift say it
  is a sheet. Since 2026-11-12 (Forecast; `.impeccable/surfaces/app-page-tsx.md`) `.weather-surface`
  and `.weather-card` carry `--elev-card`: three layers, a contact edge, a short lift and a wide
  soft fall, each offset downward (`app/styles/tokens.css`, `app/styles/surfaces.css`). `.weather-surface-secondary`, the hub section and the hub link card stay flat. From
  2026-11-10 to 2026-11-12 (Covenant) no surface cast a shadow; before that each cast a step of the
  `--elev-*` ladder. What floats over the page casts `--elev-1` to `--elev-4`: a menu, a dialog,
  the toast, the sticky strip. A button carries `--elev-control`, the card's layers at a third of
  the reach, and rises to `--elev-card` on hover (§XXVI); a pill, a field, a key and the segmented
  well are flat.
- NEVER: a zero-offset shadow as depth, or a glow. Every layer of an elevation token has a
  downward offset (`tests/app/components/home/forecastVisualWorld.test.tsx`).
- An offset shadow is elevation. A zero-offset coloured halo is emphasis, and is fine at depth —
  `DecisionHero`'s reconsideration panel tints one by line state (the front red or the clear ink), which carries meaning
  rather than lifting the box.
- MUST: add a new `weather-*` container class to the `:is(...)` lists in that ladder.
  `tests/app/styles/surfaceDepthLadder.test.ts` derives the set from the stylesheets and fails when one is
  missing, so this is checked rather than remembered. Controls, chips, and the `-sky`/`-indigo`
  tints are excluded there by name: a button inside a card is not a nested container.
- SHOULD: stop at three levels of visible enclosure. Past that the frames stop separating anything —
  a box inside a box inside a box is a list, and spacing and type carry it better. `/operate` sat at
  five, and the fix was to drop frames rather than to restyle them; since 2026-10-09 its only box is
  the page intro (§XXV).
- Measuring this needs the browser, not a grep: computed colours arrive as `oklab()` for any
  Tailwind `/opacity` modifier, so a regex looking for `rgb(` reports a page as clean when it is not.
  Normalise colour through a canvas, and treat "is it positioned" as a question about the ancestor
  chain — the popovers in this codebase carry their positioning on a parent.

## XIV. Shape register (sharp asserts, soft holds)

Scope: every `border-radius`, every `rounded-*` utility, and every element that reads as a badge,
chip, control, or container under `app/`.

Whether runs two shape registers at once, and the balance between them is a role assignment, not
a slider. **Sharp asserts**: anything that states a fact or a call — a status or verdict stamp, a
data tile, a rule segment, a control the operator presses. **Soft holds**: the furniture around
it — cards, surfaces, sheets, dialogs — together with the ease-out motion. Until 2026-11-10 the
soft voice also counted the semi-condensed display width and a shadow under every surface; both
are gone (§XVIII, §XIII). Sharpness carries information only while it is the
exception, so the soft tier must be visibly softer than the sharp one, and neither register may
take the other's job.

- MUST: take the radius from the role, through the token — never from taste at the call site.

  | Tier | Token | How it is applied | What lives here |
  | --- | --- | --- | --- |
  | Stamp | `--radius-sm` (2px) | `rounded-sm`, `.weather-tag`, `.weather-chip`, `.weather-hub-chip` | status, verdict, confidence and analog badges; chips; tags |
  | Data | `--radius-md` (3px) | `rounded-md`, `rounded` | stat tiles, rule segments, trust lanes, loading stages |
  | Control | `--radius-lg` (4px) | inherited from `.weather-button`, `.weather-button-primary`, `.weather-pill`, `.weather-cta`, `.weather-input`, `.weather-control`; `rounded-lg` on a control that has no class | every button, link-button, tab, input, select, disclosure trigger, toast action |
  | Card | `--radius-xl` (6px) | `rounded-xl`, `.weather-card`, the hub hero/section/card shells, page section shells | a self-contained item or section |
  | Surface | `--radius-2xl` (8px) | `rounded-2xl`, `.weather-surface`, dialog and drawer popups | the outermost container, sheets, the identicon tile |
  | Round | `--radius-full` | `rounded-full` | dots, markers, spinners, switches, progress bars, icon wells, seals |

  The scale shrank on 2026-11-10; it was 2, 4, 6, 10 and 16px. The condition word left the stamp
  tier the same day: it is a boxless word in the condition's ink (§XXV), except the answer pages'
  standing stamp (`app/resources/components/answerStandingStamp.tsx`), which keeps its frame.

- MUST: one meaning per mark. Small marks are a vocabulary, and a shape that means two things on
  one page means neither (added 2026-10-14, when the trust strip's caveat ring sat one section
  above the score ladder's past-reading ring).

  | Mark | Means | Where |
  | --- | --- | --- |
  | Filled dot | lit: chosen, or as it should be | segment lamps, live sources, a series' current point |
  | Hollow ring | a past reading singled out | the ladder's last reading, the months a call changed and where a trace starts on `/history` |
  | Dashed ring (`CircleDashed`) | a score close to its line | the line-state "close" glyph (§XXIV) |
  | Pause and play | a pause line crossed; clear of it, or a restart line met | the line states (§XXIV) |
  | Outlined diamond (`.weather-caveat-mark`) | read this reading with care | cached sources, a scoring note, an archived week, guidance held back |
  | Numeral in a bordered square (`OrdinalMarker`) | the item's position in a fixed list | the area table, the signals table, the presets, the scenario rules |

  The diamond is the one mark that is not round: it is a warning sign's shape, not a data marker,
  and its colour is the caveat ink, never the crossed red. A new kind of mark gets a row here
  before it ships.
- MUST: a caveat that takes a whole band (cached or late data, an archived month, offline,
  guidance held back) is `.weather-caveat-band` (`app/styles/feedback.css`: a 2px top rule in the
  caveat ink since 2026-11-10, a 4px left rule before; the caveat fill and ink) with the diamond
  on its first line, as `HistoricalBanner` draws it. The
  rule and the mark set it apart from an ordinary band. Padding and type size belong to the
  use. Until 2026-10-27 the chain was copied into nine components and two had drifted to a 2px
  rule; `tests/repoRules/craftDetails.test.ts` now rejects a component that spells it again. Never the `amber-*` or `rose-*` utilities: both resolve to the crossed red, and
  until 2026-10-21 the homepage's late-data line and `/operate`'s cached-data alert drew in them,
  so late data read as a crossed line.
- NEVER: `rounded-full` on a text-bearing element. A pill beside a 2px chip is two badge shapes
  for one class of information, and until 2026-09-02 it put the softest shape on the page around
  the most assertive content (`3 NEED ATTENTION`, `HOLD`, `Q4 2018 analog`). Verdicts are
  stamps.
- NEVER: a `rounded-*` utility on an element that carries a control class. The class owns the
  radius. The header's `rounded-full` overrides on `.weather-button-primary` gave one action row
  two button shapes. Emphasis between controls is carried by fill and border — the `primary` /
  `pill` / `ghost` variants of §X — not by corner shape. This reverses the 2026-08-11 "quiet
  pill" decision in `docs/one-screen-weekly-brief-spec.md`, which made the hero's secondary
  actions round so they would read quieter and produced exactly that mixed row.
- NEVER: a named container on the control radius, and never a `rounded-*` utility on one. The
  classes that own a card or surface radius are `.weather-card`, `.weather-surface`, and the hub
  section, card and link-card shells; they are `xl` or
  `2xl`, and a shell on the control radius (`lg`) reads as a giant button and stops separating the
  furniture from the controls inside it. `.weather-panel` is a layout tier and owns no radius, so a panel that draws
  a border takes `rounded-xl` itself. Inner segments inside a card may sit at `md` or `lg`.
- MUST: keep `app/styles/tokens.css` the only place a radius is a number. Stylesheets reference
  `var(--radius-*)` (`inherit` and `50%` excepted). `tests/repoRules/shapeRegister.test.ts` checks the
  three NEVERs above and keeps the `:root` scale and the `@theme inline` scale in lockstep.
- NEVER: a plain border or background utility beside a `weather-*` class that paints the same
  property. The stylesheets are unlayered and the utilities are in `@layer utilities`, so the class
  wins whatever the utility says, and the markup reads as styled while the page draws the default.
  Until 2026-09-29 that is how the cached-data warning drew grey instead of amber, `/operate`'s
  Stop and Start lists drew as one grey card each, and the selected `/signals` filter looked
  unselected. A utility that must win takes the important modifier (`!border-amber-500/40`); one
  that repeats the class is deleted; a selected state that belongs to the class is written on the
  class (`.weather-pill[aria-current="page"]`). `tests/repoRules/unlayeredClassUtilities.test.ts` reads
  which properties each class paints from the stylesheets and holds this.
- Uppercase eyebrows (`.type-eyebrow`), tracked badges (`.type-badge`), and tabular or mono
  numerals stay sharp on purpose: they are tag-class labels and figures. Sentence-casing every
  eyebrow was considered for this register and rejected — it stacks near-duplicates (`Plan` over
  `Weekly plan`) across the report shells. Rationing eyebrows is per-surface content work
  (the 2026-09 UI facelift, Phase 2), not a register change; §XXV says which ones stay.

## XXI. Spacing ownership

- Use 8px for closely related labels, 16px for compact groups, and the layout-role tokens for page composition. `--layout-section-gap` is 24px on phones and 32px from `sm`; `--layout-content-gap` and `--layout-card-padding` are 16px / 24px.
- `weather-page-stack` separates sections; `weather-section-stack` separates a section's heading and content and resets direct-child block margins so they cannot double the gap. `weather-inset` supplies framed-card padding.
- Unboxed report and secondary-page sections align with the page column. The report row owns boundary padding; do not add another inset on its top-level `weather-panel`. Nested cards retain their insets.
- A control shelf aligns label columns and option groups. On phones, omit a shelf whose controls already live in the header unless it has a current constraint to show.
- Check rendered section edges and distances on mobile and desktop. A uniform search-and-replace of every gap loses the distinction between a label, a content group and a new section.
- `/share` asks who the week is for and shows one version at a time, with the picture beside the posts it goes with; the share panel's format picker caps its preview at 48rem and aligns the tab grid to that width. Keep the subscription and return link on the same page edge.
- Timeline month and zoom buttons and the draggable track keep 44px touch targets. Compact sizes apply only from `sm` with a fine pointer and hover support.

## XXIX. How containers wrap and stack

Added 2026-11-03. The page frame answers to the viewport; everything inside it answers to its own
box. Until now about ninety layouts each chose a viewport breakpoint at which to set their children
side by side: two equal columns split at `sm` in 24 places, `md` in 12, `lg` in 7 and `xl` in 2. A
breakpoint reads the screen, not the room. The report intro split into a title column and an action
column at `lg`, which is where the report rail appears and takes 13rem of that room. On the
homepage, the two "what would change" answers stayed stacked until `xl`, though a 1024px laptop
holds both.

Three shapes in `app/styles/layout-shells.css` cover nearly every case. Each one decides from the
width it is given:

| Shape | For | Settings |
| --- | --- | --- |
| `weather-switch` | Two to four peers. They sit all side by side or all stacked, never 2 + 1. | `--col-min`: the narrowest a peer reads at |
| `weather-sidebar` / `weather-sidebar-start` | A main column and an aside of fixed width. The aside comes last or first. | `--aside`, `--main-min` (a share of the box, 55% by default, or a length) |
| `weather-grid` | A list of like items, filled in order. | `--col-min`, `--grid-max` (3 by default) |

- MUST: set a column change inside the page frame with one of these, or with a container query
  (`@container` on an ancestor, `@md:`-style variants) when the layout needs fixed steps. Four
  preset keys go two by two and then one row, which a fitted grid cannot promise. So does a row
  whose cells realign when they sit side by side (the report intro, the `/trust` source ledger).
  `tests/repoRules/containerLayout.test.ts` rejects a viewport-keyed `grid-cols-`, `col-span-`, `row-span-`,
  `flex-row` or `contents` anywhere else.
- A layout stays keyed to the screen only when it is the frame (header, footer, report rail) or
  changes something else by the screen at the same moment. Examples are a figure swapped for
  another at `md`, a native select in place of a list on a phone, and a table whose column heads
  hide by the screen. The test names each such file with its reason, and fails when an entry no
  longer needs one.
- `--col-min` is a reading width, not a breakpoint: 10rem for a figure with its label, 13rem for a
  field or short card, 16rem (the default) for a card or paragraph, 20rem for a chart or long
  paragraph. Set it beside the shape, as `[--col-min:13rem]`; the test rejects one set anywhere
  else.
- NEVER: make a shape's direct child another shape. The child reads its own `--col-min` for its
  parent's threshold. Wrap the inner one, or use a plain `flex flex-wrap` cluster inside a card.
- Content that wraps on its own widths (stamps, links, facts beside each other, an input and its
  button) is a cluster: `flex flex-wrap` with a gap, and `grow-[999] basis-56` on the part that
  should take the room. It needs no breakpoint at all.
- The shapes live in `@layer components`, so a gap or `items-start` on the same element wins. The
  one exception is the sidebar's `--main-min`, which is `!important`, because a `min-w-0` on the
  main column would otherwise cancel the stacking.
