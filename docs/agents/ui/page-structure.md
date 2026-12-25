# Page structure

Covers which page owns which content, the report shell, what folds and what stays open, reading order and where an action goes: §VIII, §XI, §XII, §XIX and §XX. Any other § number is in [the index](../ui-ux-standards.md).

## VIII. IA boundary checklist (current navigation model)
- **Weekly Brief (`/`):** the only canonical weekly workspace and first stop for posture, decision delta, and shareable artifact.
- **Evidence (`/signals`):** evidence only (drivers, thresholds, timestamps, historical context).
- **Plan (`/operate`):** operating guardrails only (hiring, spend, payback, growth vs. efficiency, cadence).
- **Resolve (`/resolve`):** role translation only (founder, product, finance, strategy views).
- **Toolkits (`/toolkits/[slug]`, linked from `/resolve`; the `/toolkits` index redirects to `/`):**
  runnable instruments/templates only; do not restate posture logic or evidence narrative.
- **Learn:** diagnostic and conceptual references only; no new canonical guidance should
  originate here. There is no `/learn` route (it redirects to `/trust`); this content lives under
  `/resolve` and the toolkit pages, and the boundary still applies wherever it lands.
- **Trust (`/trust`):** transparency only (formulas, sources, cadence, limitations).
- Avoid overlap between layers; if copy fits two layers, keep it on the earliest layer and link out.

## XI. Report Shell Hierarchy
- Scope: shared report-shell routes such as `/signals`, `/operate`, `/resolve`, and `/trust`.
- MUST: get the first page-specific task block on screen quickly. Shared chrome should orient the user, not delay the workflow.
- MUST: keep pre-content chrome to distinct tiers only:
  - global route context,
  - optional support-path navigation,
  - one page intro block,
  - then the first task block.
- NEVER: restate the same posture, trust, or route-state information in multiple stacked cards before the first task block.
- MUST: treat support-path navigation as secondary. It should help the user leave the page when needed, not compete visually with the current page’s primary decision or action.
- MUST: on mobile, avoid stacked shell layers that force the user through repeated state summaries before they reach the page content.
- MUST: when a `ReportSection` is nested inside a surface that already states its label, title, and
  description — a stepper step, an accordion row — pass `hideHeader` instead of repeating them. It
  keeps the `id` anchor and renders the heading `sr-only` so `aria-labelledby` still resolves. Only
  give the nested section a visible header when its title is *more specific* than the enclosing one
  (e.g. step "Finance" → section "Runway to hold in Cloudy conditions").
- NEVER: repeat a section's full description in both a checklist/index entry and that section's own
  header. The index carries titles; the section carries the description.
- NEVER: let the intro block's one-sentence summary enumerate the sections the page index already
  lists. The summary states the page's job; the index names the sections ("The evidence behind
  this week's guidance", not "What moved, why it matters, and what would change the guidance" —
  found 2026-10-04).
- MUST: keep one in-page index per page, derived from the shell's `sectionLinks`, in page order and
  under the sections' own names. Until 2026-09-15 `/operate` carried three — the sidebar list, the
  stepper's own sticky chip row, and a card grid at the tail — with three vocabularies for the same
  five sections.
- MUST: give horizontal mobile tab rows a scroll affordance (`SectionTabsActiveInView` marks
  `data-row-fade` so whichever edge has content beyond it fades). In-page section jumping on mobile
  lives inside the single morphing masthead's section-jumper popover (`MastheadSectionJumper`),
  rather than stacking a second sticky chip strip under the header.
- MUST: make the page intro state the week as well as the route. The page title leads; under it,
  as one line of facts, come the condition word in the regime ink, the trust headline and the
  record date (2026-11-10). From 2026-09-25 until then the condition word led and the H1 followed,
  a label over a heading on every report route. No kicker: "Weekly brief" above every H1 restated the route
  the header, the sidebar and the tab bar already name. No emblem beside it either (§XXV): the
  operating-loop glyph that sat there, and later on `/about`, is deleted.
- NEVER: give the hero an action that targets the block directly beneath it, or a button to a route
  the header tab already reaches. Four routes pointed the hero button, an inline "↓" link and the
  first index entry at the same anchor, and every secondary button pointed at `/`. A hero action
  earns its place only by leading somewhere the page index and the header do not.
- Heading *copy* — what a heading may say, casing, one name per thing — is governed by
  `docs/editorial-guardrails.md` → Headings. This section governs where headers appear; that one
  governs what they say.

## XII. Disclosure (what earns collapsing, and what carries its state)

Scope: every `<details>`, `Collapsible`, and `Accordion` in `app/`.

### What earns collapsing

- MUST: collapse **evidence for a claim made above it** — the derivation, the source board, the raw
  series, the chart terminal, the per-signal breakdown. The reader has already been told the
  conclusion; the disclosure is there for the person who wants to check it. On `/trust` the check
  is the page's job, so its compact source board (one line per source) is open under the
  derivation and the detail behind it folds (2026-10-07, `docs/decisions/feature-log/01-product-surfaces.md` §1.1.48).
- NEVER: collapse **the claim itself**, or anything a reader needs in order to act this week. The
  weekly call, what to do now, the pause condition, and the reversal condition are always visible.
- NEVER: collapse the only explanation of a term or number that appears above the fold. If a label
  needs a gloss, the gloss is visible and the *detail* behind it collapses — not the other way round.
- SHOULD: open by default when the panel has something the reader must see this week and stay closed
  otherwise. `advancedThresholdsSection` is the reference: it computes `defaultOpen` from whether a
  threshold is actually near, rather than picking a fixed default.
- SHOULD: state in the summary what is behind it. "Detailed verification & source board" earns its
  click; "inspect the signal breakdown" and "tap to expand" do not — they describe the gesture, not
  the content. A summary that shows the current values (`Why this call · Funding pressure 50
  moderate …`) is better still, because it pays the reader back without a click.

### Mechanism

- MUST: opt into the single disclosure contract in `app/styles/controls.css` — `data-chevron` on the
  summary, the `list-none` class on the summary, or `weather-auto-chevron` on the parent `details`.
  All three are equivalent and carry the 44px target, focus ring, list-style reset, and rotating ▾.
  Do not hand-roll a chevron with `after:content`; that is how the codebase ended up with four
  implementations of one affordance.
- SHOULD: prefer a native `<details>` over a JS collapsible. It works before hydration, costs no
  client bundle, and keeps its content server-rendered.
- MUST: write that `<details>` as `Fold` (`app/components/ui/fold.tsx`, server-safe), not by hand.
  It opts into the contract (`chevron`: `weather-auto-chevron` on the details by default, or
  `data-chevron` on the summary, or neither) and names the repeated summary styles as `tone`
  (`section`, `inline`, `label`). `UrlDetails` is `Fold` with its state in the URL.
  `tests/app/components/ui/foldComponent.test.tsx` fails on a new hand-written `<details>`; the one left is
  `CompanyCalibration`, whose summary carries attributes a prop-drawn summary cannot.

### State

- MUST: persist to the URL any disclosure whose open state changes what a screenshot or a shared
  link would show. Use `UrlDetails` (`app/components/ui/urlDetails.tsx`), which reads the query key
  on the server for the initial state and rewrites it with `replaceState` on toggle.
- Rationale: this product's job includes handing someone an artifact. A link that drops the panel the
  sender had open sends the recipient a different page than the one that was shared.
- Disclosures whose state is incidental — a copy-to-clipboard block, a template list — do not need a
  query key. Ask whether a colleague opening the link should see what you saw.

## XIX. Reading order and narrative progression (Document order = visual order)

Added 2026-09-24 with DD-031 (`docs/design-debt-prioritized.md`).

- **Document order is reading order.** Primary narrative sections on responsive views must never use CSS flex ordering hacks (`order-3 md:order-2`) to rearrange the page sequence.
- **The cognitive loop is fixed.** On the weekly brief, the reader decodes the week in decision order:
  1. The guidance (the call and immediate posture)
  2. What changed (the four public signals and deltas)
  3. What it changes (consequences by business area)
  4. What would flip it (threshold proximity and watch conditions)
  5. What to do now and how to share it
- Reversing steps 2 and 3 on phones to chase a layout quirk broke the logical narrative and violated WCAG 1.3.2 (Meaningful Sequence): a screen reader or keyboard tab navigation met the consequences before knowing what moved.
- If a mobile layout feels awkward, re-architect the vertical spacing and visual hierarchy—do not scramble the DOM order.

## XX. Action placement vs. comprehension (Comprehension before export)

Added 2026-09-24 with DD-033 (`docs/design-debt-prioritized.md`).

- **Comprehension precedes the export artifact.** On direct answer and explanation pages (`/answers/*`), a reader arriving from search or a deep link must see the direct answer, the operational rules, and the threshold lines before encountering a full-width block asking them to copy the brief into a meeting note. Asking a first-time reader to copy an answer they have not yet evaluated creates cognitive dissonance.
- **Quick-action parity for returning operators.** To preserve under-60-second decision transmission for power users who already know what they want, expose a compact copy CTA in `SecondaryPageHeader`'s `actions` slot. Power users copy at the top; evaluators read the evidence and copy at the bottom.
