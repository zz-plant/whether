# Glyphs and decoration

Covers the concept icons, and which decoration earns its place: §XXIV and §XXV. Any other § number is in [the index](../ui-ux-standards.md).

## XXIV. Glyphs beside words (the concept icons)

Added 2026-10-09. Three concepts carry a glyph, and only these three: the four conditions, the five
decision areas, and where an area stands against its pause line. Everything else stays words.

| Concept | Glyphs | The one mapping | The one component |
| --- | --- | --- | --- |
| Conditions | Sunny `Sun`, Cloudy `Cloud`, Stormy `CloudLightning`, Freezing `Snowflake` | `REGIME_ICONS` (`lib/regimePresentation.ts`) | `ConditionIcon`, `ConditionLabel`, and `Tag regime` |
| Areas | Hiring `Users`, Roadmap `Route`, Fundraising `Landmark`, Spending `Wallet`, New bets `Sprout` | `DECISION_AREA_ICONS` (`lib/report/decisions/boundedDecisionRules.ts`) | `AreaIcon`, `AreaLabel`, `GovernedAreas` |
| Line state | crossed `Pause`, close `CircleDashed`, clear or restart met `Play` | `LINE_STATE_ICONS` (`lib/report/decisions/operatingCalls.ts`), state from `resolveLineState` | `LineStateBadge`, `LineStateIcon` |

The components live in `app/components/ui/conceptIcons.tsx`.

- MUST: put the glyph beside its words, never in place of them, and mark it `aria-hidden`. The words
  carry the meaning for a screen reader and for a paste.
- MUST: draw a concept through its component. A page that imports `Sun` or `Pause` from
  `packages/ui/src/icons.tsx` for one of these concepts draws the right glyph until the mapping changes and that
  page does not. `tests/app/components/ui/conceptIcons.test.tsx` rejects the import outside the three mappings (the
  theme toggle's sun in `uiIcons.tsx` is a lamp, not the weather).
- MUST: one size scale. 16px (`size-4`) inline, 20px (`size-5`) on a card such as the decision
  picker's choices or the comparison's period headings. Inside a scaled SVG, pass `width` and
  `height` in the drawing's units so the glyph lands at 16px at the drawing's cap (the conditions
  chart uses 12.5 units at its 256px cap).
- MUST: colour from the tokens the words already use, so shape and colour say the same thing. A
  condition draws in its regime ink (`data-regime` on the glyph resolves `--regime-ink`); a state
  in the line-state ink (the front red for crossed or close, the neutral ink for clear); an area in the text colour around
  it. The shape alone still says it in greyscale, which is what the `/history` band needed: its
  runs and key told Sunny, Cloudy and Freezing apart by colour alone.
- "Close" is the margin's own distance: within 5 points (`REGIME_CONFIDENCE_NEAR_THRESHOLD`). A
  restart line has a state only once it is met; short of it the distance stays plain text.
- A line in force is a stamp (§XIV): the badge is framed for a pause line crossed and a restart line
  met, unframed for a distance still to go.
- NEVER: a glyph in a plain-text artifact. Slack and email pastes, citations, RSS, `llms.txt` and
  `/brief.md` render words only; the same test holds them to it. The Satori share cards do not
  draw these glyphs either.
- MUST: draw a new icon in `packages/ui/src/icons.tsx`, by the rule at the top of that file: a line,
  with the one part that matters filled. No icon package is installed, and
  `tests/repoRules/iconSet.test.tsx` keeps one from coming back.

## XXV. Decoration that encodes something

Added 2026-10-09 with `docs/decisions/feature-log/01-product-surfaces.md` §1.1.65, after a design audit of the
patterns generated interfaces reach for by default. Structure and decoration must encode something
true about the content. The site spends its boldness in one place, its signature: the record band
(§XXX), the conditions chart, the weather glyphs and the pause and play line states (§XXIV).
Everything else stays quiet.

- NEVER: an emblem beside a page heading. Seven pages drew one (a calibration curve, the operating
  loop, an editorial desk, a search radar, a decision shield, a toolkit playbook, valuation
  multiples) and none plotted anything on the page; they are deleted with their components. A
  drawing earns its place by drawing data: `TrendGlyph`, `ThresholdLadder`, the conditions chart.
- NEVER: a row of stat tiles, a large figure over a small label in a box. A figure set larger than
  the sentence beside it claims to be the page's point, and a row of them makes that claim three or
  five times. A page with one number to lead with sets it as its own line (`/comps` leads with the
  median multiple); every other figure is a `FactList` (`app/components/ui/factList.tsx`) in the
  text's size, beside what it qualifies. Its labels are sentence case.
- NEVER: a small label above a heading as a kicker. A kicker that restates the heading is deleted.
  One that carries a fact (the week, the period, the plan tier) moves into the heading's line or a
  stamp. Small labels stay where they label data: table column heads, `<dt>`s, form fields and
  legends, chart panels and navigation groups.
- NEVER: a closing "Next" card. A link a header tab, the footer or a sub-tab already carries is
  not repeated at the foot of the page. An action only that page knows is an inline link in its
  last section.
- MUST: headings and whitespace before boxes. A reading page keeps at most one boxed artifact; on
  `/` it was the call card until 2026-11-10, when the guidance block lost its box
  (`.weather-hero-card` draws no border, fill or shadow). A card inside a card is a list: set it as
  columns under headings. On `/operate` each step is a section under an h2 with a rule between
  them; the steps a reader acts on this week are open with no toggle, and only secondary content
  folds (§XII).
- MUST: draw a fact once (§XVIII). Stop, Start and Keep limited carry their colour on the list's
  name only, not also in a tinted box and a coloured edge.
- NEVER: an emoji in text that leaves the site, whether as a label's prefix or anywhere else. The
  label carries the meaning. `tests/app/components/ui/conceptIcons.test.tsx` renders every share format, the meeting
  slide, the operator brief, the investor update and the weekly paste, and scans the source of every
  paste, slide, Slack and email builder.
- MUST: decoration only where it encodes meaning. No wash over the page ground, no gradient or
  specular on a control (controls fill from `--bg-raised` and `--bg-nested`, the primary from
  `--cta-fill`), no halo on hover, no coloured stripe across the top of a card, no accent discs on
  a slide. Condition colour stays where a condition is named: the condition word, the conditions
  chart, the record band and the homepage's sky.
- The sky is the one sanctioned gradient (2026-11-12, Forecast). It encodes the week's condition at
  the scale of the first screen, with the glyph and the word beside it, so a storm week and a sunny
  week look like different pages before a word is read. Its clouds are its one ornament: four
  blurred masses drifting by `transform`, still under reduced motion (§XXIII). No other surface
  takes a gradient, and the sky takes no glow.
- What stays, and why. Focus rings: they mark where the keyboard is. The skeleton shimmer: it says
  something is loading. The backdrop blur on the sticky strip, the phone tab bar and the command
  palette: it keeps their text legible over a scrolling page. The site's name inside the guidance
  block, on `/` and on a published week: that block is the one people crop and share, and every
  other page's header names the site already. Its regime rule went with its box on 2026-11-10;
  the condition word beside the guidance names the week in a crop.
- The week's word (2026-11-10). Beside the guidance and on a report intro the condition word is
  a boxless word in the condition's ink (`.weather-tag-placard`), set in the display voice
  (`.type-stamp`, §XVIII); on the homepage's sky it takes the sky's ink. A list of past weeks prints it the same way through `.weather-tag-regime`. From
  2026-10-21 to 2026-11-10 it was a placard: capitals on the condition's solid fill, in
  `--regime-on-accent` ink. The record band carries the solid condition colour on every page now
  (§XXX). The conditions chart lights the week's quadrant and dims the other
  three, so its colour field says which weather it is before the eye finds the dot.
