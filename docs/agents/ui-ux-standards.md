# UI/UX standards

This file is the index. The rules live in `ui/`, one file per topic, and each section records the
reasoning behind its rules. Code comments cite a section by number ("ui-ux-standards §XVI"): find
the number in the table and open that one file.

## Rules for every UI change

- MUST: everything works with only a keyboard, focus stays visible, and a touch target is at least
  44x44px (§II).
- NEVER: animate anything but `transform` and `opacity` (§I). Every new transition has a
  reduced-motion end state (§XXIII).
- MUST: layout shift is 0 and the console is clean (§VII).
- MUST: look in `docs/design/shared-pieces.md` before building a control, a table or a chart part
  (§X).
- MUST: colour carries the four conditions and where a line stands, and nothing else; everything
  else is ink. Take it from a token, never a literal (§XVI).
- MUST: document order is reading order (§XIX), and a fact is printed once per page (§XVIII).
- MUST: text on a phone is 12px or larger (§XXVIII has the rule for labels inside a chart).
- MUST: set a column change inside the page frame with `weather-switch`, `weather-sidebar`,
  `weather-grid` or a container query, not a viewport breakpoint (§XXIX).
- MUST: review a visual change in both themes: `bun run ui:iterate`, then
  `bun run ui:iterate -- --theme light` (§XVI). After layout work, run `bun run ui:frames`
  (§XXVIII).

## Read the section you need

| If the change is about… | Read |
| --- | --- |
| clicks, input latency, focus, scroll | [§I Interaction physics & latency](ui/interaction-accessibility-motion.md#i-interaction-physics--latency) |
| keyboard use, focus traps, touch targets, contrast | [§II Strict accessibility (the "no mouse" rule)](ui/interaction-accessibility-motion.md#ii-strict-accessibility-the-no-mouse-rule) |
| forms, validation, destructive actions | [§III Data integrity & form hygiene](ui/interaction-accessibility-motion.md#iii-data-integrity--form-hygiene) |
| headings, landmarks, semantic HTML | [§IV Semantic rigor](ui/interaction-accessibility-motion.md#iv-semantic-rigor) |
| URLs, query state, links, back/forward | [§V URL & state determinism](ui/interaction-accessibility-motion.md#v-url--state-determinism) |
| phone layout, hover, viewport | [§VI Mobile hostility defense](ui/interaction-accessibility-motion.md#vi-mobile-hostility-defense) |
| metrics with no tolerance | [§VII Zero-tolerance metrics](ui/interaction-accessibility-motion.md#vii-zero-tolerance-metrics) |
| navigation rails, IA boundaries | [§VIII IA boundary checklist (current navigation model)](ui/page-structure.md#viii-ia-boundary-checklist-current-navigation-model) |
| homepage motion and the weekly brief | [§IX Homepage weekly brief motion guardrails](ui/interaction-accessibility-motion.md#ix-homepage-weekly-brief-motion-guardrails) |
| action links, buttons, shared primitives | [§X Shared action-link primitives](ui/controls.md#x-shared-action-link-primitives) |
| report shell, card hierarchy | [§XI Report Shell Hierarchy](ui/page-structure.md#xi-report-shell-hierarchy) |
| what collapses, what stays open | [§XII Disclosure (what earns collapsing, and what carries its state)](ui/page-structure.md#xii-disclosure-what-earns-collapsing-and-what-carries-its-state) |
| depth, enclosure, layering | [§XIII Depth and enclosure](ui/layout-and-shape.md#xiii-depth-and-enclosure) |
| corners, borders, shape | [§XIV Shape register (sharp asserts, soft holds)](ui/layout-and-shape.md#xiv-shape-register-sharp-asserts-soft-holds) |
| numbers, figures, charts, lines | [§XV Encoding a number (figure register, and when to draw the line)](ui/figures-and-charts.md#xv-encoding-a-number-figure-register-and-when-to-draw-the-line) |
| colour, accents, regime colour | [§XVI Colour that means something (the regime accent)](ui/colour.md#xvi-colour-that-means-something-the-regime-accent) |
| diagrams at different widths | [§XVII Responsive diagrams](ui/figures-and-charts.md#xvii-responsive-diagrams) |
| type, fonts, headings, size | [§XVIII Type register (capitals, faces, and one encoding per fact)](ui/type.md#xviii-type-register-capitals-faces-and-one-encoding-per-fact) |
| reading order, narrative flow | [§XIX Reading order and narrative progression (Document order = visual order)](ui/page-structure.md#xix-reading-order-and-narrative-progression-document-order--visual-order) |
| action placement vs. comprehension | [§XX Action placement vs. comprehension (Comprehension before export)](ui/page-structure.md#xx-action-placement-vs-comprehension-comprehension-before-export) |
| margins, padding, gaps | [§XXI Spacing ownership](ui/layout-and-shape.md#xxi-spacing-ownership) |
| what the font files draw | [§XXII What the font files draw (type as material)](ui/type.md#xxii-what-the-font-files-draw-type-as-material) |
| motion a reader does not notice | [§XXIII Motion a reader doesn't notice](ui/interaction-accessibility-motion.md#xxiii-motion-a-reader-doesnt-notice) |
| concept icons, glyphs | [§XXIV Glyphs beside words (the concept icons)](ui/glyphs-and-decoration.md#xxiv-glyphs-beside-words-the-concept-icons) |
| decoration that encodes | [§XXV Decoration that encodes something](ui/glyphs-and-decoration.md#xxv-decoration-that-encodes-something) |
| buttons, inputs, toggles, controls | [§XXVI Controls as instrument parts](ui/controls.md#xxvi-controls-as-instrument-parts) |
| display vs. control | [§XXVII Display or control](ui/controls.md#xxvii-display-or-control) |
| screenshots, frames, share cards | [§XXVIII Every frame is a screenshot](ui/frames.md#xxviii-every-frame-is-a-screenshot) |
| containers, wrapping, stacking | [§XXIX How containers wrap and stack](ui/layout-and-shape.md#xxix-how-containers-wrap-and-stack) |
| the record band under the header | [§XXX The record band](ui/figures-and-charts.md#xxx-the-record-band) |
| components to copy | [Golden component references](ui/controls.md#golden-component-references-copy-these-patterns) |

A new section takes the next number, goes in the topic file it belongs to, and gets a row here and
in `DOC_SECTIONS` (`scripts/agent-workflow.config.ts`). A number never changes, because the code
cites it.
