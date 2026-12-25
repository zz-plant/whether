---
name: whether-ui-standards
description: Whether's UI/UX rules — interaction physics, accessibility, semantics, IA boundaries, motion guardrails, shared action-link primitives, plus the theming/i18n/hydration/empty-state rules the repo doc doesn't cover. Use this whenever editing anything under app/components/, app/styles/, or any page under app/ that renders UI; whenever adding a button, link, modal, form, chart, or animation; and whenever asked to review, audit, or improve the look, feel, accessibility, or UX of this app — even if the request sounds like a small styling tweak.
---

# Whether UI/UX standards

Whether is a macro-signals dashboard whose whole value is that an operator can trust it at a glance. A layout shift, a lost focus ring, or a stale-looking number costs more here than in most apps, because the product's claim is "you can act on this." UI defects read as data defects.

## Start with the repo's own standards

The canonical rules live in `docs/agents/ui/`, one file per topic. `docs/agents/ui-ux-standards.md` is the index: the rules for every UI change, and a table from each section number to its file. Read the index before editing UI, then open the file for the section your change touches. Don't work from memory of either, and don't restate them here. The sections cover:

| Section | What it governs |
|---|---|
| I | Interaction physics & latency (100ms feedback, no layout thrashing, 60fps budget) |
| II | Keyboard-only operation, focus contrast, 44×44px targets |
| III | Form hygiene (never disable submit, preserve input, exclusive spinners) |
| IV | Semantic rigor (`button` vs `a`, labels, image dimensions) |
| V | URL as source of truth, back-button reliability |
| VI | Mobile defense (16px inputs, `touch-action`, `overscroll-behavior`) |
| VII | CLS = 0, LCP < 2.5s, clean console |
| VIII | IA boundaries per route — which page owns which content |
| IX | Homepage weekly-brief motion guardrails |
| X | Shared action-link primitives and their variants |
| XI | Report shell hierarchy for `/signals`, `/operate`, `/answer`, `/trust` |
| XII | Disclosure — what earns collapsing, and URL-carried open state |
| XIII | Depth and enclosure — the outermost container owns the elevation (`--elev-card`; buttons `--elev-control`), nothing nested repeats it, no zero-offset shadow or glow |
| XIV | Shape register — sharp asserts (stamps, controls), soft holds (cards, surfaces); no text-bearing pills |
| XV | Encoding a number — the figure register (mono for columns, `tabular-nums` in prose), and when to draw the line |
| XVI | Colour that means something — the regime ink and accent, and the homepage sky's tokens |
| XVII | Responsive diagrams |
| XVIII | Type register — two voices (Bricolage Grotesque for display, Source Sans 3 for text), capitals for stamps only, one encoding per fact |
| XIX | Reading order — document order is visual order |
| XX | Comprehension before the export action |
| XXI | Spacing ownership |
| XXII | What the font files draw — no glyph, style or feature the shipped files lack |
| XXIII | Motion a reader doesn't notice — named properties, no animation on repeated actions, short and interruptible |
| XXIV | Glyphs beside words — conditions, areas and line states each draw one glyph from one mapping through `ui/conceptIcons.tsx`; 16px inline, 20px on cards |
| XXV | Decoration that encodes something — no header emblems, stat-tile rows, kickers over headings, closing "Next" cards, card-in-card, emoji in pastes, washes, gradients or glows; the homepage sky is the one sanctioned gradient |
| XXIX | How containers wrap and stack — the page frame answers to the viewport, everything inside it to its own box (`weather-switch`, `weather-sidebar`, `weather-grid`, or a container query) |
| XXX | The record band — the weather strip of month-end readings under the header of every route: mounted once, every mark a reading, the published briefs kept apart from the month-ends; its readout tints the homepage sky |

Sections VIII and XI are the ones most often violated by accident, because they're about *what belongs where* rather than about code. Before adding a card, ask which layer owns that information. If copy fits two layers, it goes on the earliest one and the later one links out.

## Reuse the primitives before writing class chains

`app/components/ui/` holds `actionLink.tsx` (link-buttons), `segmentedControl.tsx` (any pick-one choice), `closeControl.ts` (every ×) and `tag.tsx`, and `app/components/clipboardActionRow.tsx` is every copy button. These already encode the 44px target, `touch-action`, and focus-visible behavior. A new one-off `className` chain on a bare `<a>` will silently drop all three. Use `className` overrides for layout positioning only — `mt-auto`, `justify-center`, icon gaps — never to strip a focus affordance.

Design tokens live in `app/styles/tokens.css` (fluid type scale `--text-fluid-*`, semantic posture colors `--color-semantic-*`). Theme overrides live in the `html[data-theme="light"]` block of the same `tokens.css` (there is no `theme-variants.css`). Any new color must come from a token, because a hardcoded hex will look correct in dark mode and break in light. A token added to the dark `:root` block also needs a light override there, or it renders a dark-tuned pastel on `--bg-body`.

Colour carries two things and nothing else (§XVI; the rule dates from the Synoptic palette of 2026-10-09, the values from Forecast, 2026-11-12, `.impeccable/surfaces/app-page-tsx.md` and DESIGN.md): the four conditions, and where a line stands. Everything else is ink, links, buttons and focus rings included. Light is the site's identity and dark the second theme; `.weather-surface` and `.weather-card` carry a hairline and the layered `--elev-card`, buttons `--elev-control`, and anything nested in a lifted sheet is flat (§XIII). Name the role, never a hue: `text-line-crossed-fg` and `text-line-clear-fg` for a line state, `bg-condition-*` and `text-condition-*-ink` for a condition. The stock emerald, amber, rose and sky ramps still resolve (they are folded onto those roles in `tokens.css`), but they are kept for existing class names, not as a vocabulary.

The week's regime is a colour, and it is read from two tokens rather than picked per call site: `--regime-accent` (the condition's fill, one hex in both themes, for tints, rules and washes via `color-mix`) and `--regime-ink` (the condition as text — a light ink on the dark ground, a dark one on the light ground). Both resolve from a `data-regime` attribute (`tokens.css`); the page shells and `DecisionHero` carry it via `regimeDataAttribute` in `lib/regimeAccent.ts`. Anything that prints in the regime's colour uses `--regime-ink`, never `--regime-accent` — Sunny's fill is under 2:1 as small text on the light ground. Every `ReportShell` caller passes `regime`; the regime ink is for the condition word (`.type-stamp`, a boxless word in the display voice since 2026-11-10), and section eyebrows, section tabs and section chips take the text ink. The four condition colours stay off the action colour, which is the ink in every week (the week's ink coloured controls from 2026-10-14 to 2026-11-10), and the page atmosphere comes from `--regime-atmosphere` through `.weather-regime-ground` on both shells, never from a per-component tint table; its washes are transparent since 2026-11-10. Colour commits at page scale in two places: the record band (§XXX), and the homepage's sky (since 2026-11-12), drawn from `--regime-sky-top`, `--regime-sky`, `--regime-sky-ink` and `--regime-sky-muted` per condition and theme; text on the sky takes the sky's inks, and its panel of paper puts the page's back (`app/styles/forecast.css`). Stylesheets under `app/styles/` must not carry a literal ink or fill (`color: white`, `rgb(226 232 240)`, `rgba(34, 34, 34, 0.55)`): a rule there is unlayered, outranks any utility, and reads the same on both themes — every one of those found on 2026-09-15 was a blank heading or a dark slab on the light theme. Delete a rule when its last consumer goes; the same sweep found 52 classes nothing rendered.

## Five areas the repo doc doesn't cover

These come from the Web Interface Guidelines and matter specifically for this codebase. The code handles some of them partially already — the point is that nothing currently *checks*.

**Theming.** Every theme block in `tokens.css` must set `color-scheme` so form controls, scrollbars, and native selects follow the theme. `<select>` needs explicit styling; it does not inherit. When adding a variant, verify the theme-color meta in `app/layout.tsx` still matches. Since 2026-11-10 a page with no stored choice follows the device setting (`prefers-color-scheme`) and a stored choice wins: the bootstrap script in `app/layout.tsx` sets `data-theme` before first paint (the `<html>` element's JSX carries none, because React would re-apply it over the script's), and `app/components/themeToggleButton.tsx` follows the same order.

**Hydration safety.** This app is server-rendered through vinext, and it renders time-sensitive content — freshness dots, relative timestamps, "as of" labels. Anything derived from `Date.now()` or `localStorage` during render will mismatch between server and client. Compute it in an effect after mount, or pass a server-stamped value down. An input must also be consistently controlled or uncontrolled across the hydration boundary.

**Internationalization.** User-facing numbers and dates go through `Intl.*` rather than manual formatting — this is a macro dashboard, so percentages, currency, and dates are most of the visible surface. See `docs/research/2026-04-14-i18n-user-facing-string-audit.md` for the existing audit. Don't build strings by concatenating fragments; a translator can't reorder them.

**Empty, loading, and truncated states.** Degraded-state behavior is part of the product's trust story, not an edge case. Every panel that renders a signal needs a defined look for: no data yet, stale data, and a label longer than its container. An empty state should say what to do next, not just that nothing is there.

**Safe areas.** `mobile-workflows.css` and `typography.css` already use `env(safe-area-inset-*)`. Any new fixed or sticky element — bottom bars, sheets, the sticky call strip — needs the same treatment or it will sit under the home indicator.

## Read the font file, not the font's name

A type designer's habit (§XXII): a page can only set what `public/fonts/*.woff2` contains. Before you put a symbol in copy or chrome, or reach for an OpenType feature, list what the file draws. §XXII gives the fontTools one-liner. The files are subset to the site's text (`app/styles/fonts.css` records the build). Source Sans 3, the text face since 2026-11-12, draws → ← ↑ ↓ ↔ ≤ ≥ ≈ ≠ Δ ‰ −, but no ▾ ✓ ✕ or other symbols, no italic and no small capitals. Bricolage Grotesque, the display face, draws the same less ↔ ↕ and Δ, and `--font-display` lists Source Sans 3 behind it for those. The share cards draw the same two faces from static instances in `public/fonts/og` (`scripts/generate-og-fonts.mjs`). Anything outside the file is set in the reader's OS font, so it looks different on every platform. Chrome marks come from `app/components/uiIcons.tsx`, and `tests/repoRules/craftDetails.test.ts` holds the line for the common ones. A symbol the copy needs goes into the file, under a new hashed name (`tests/app/styles/fontAssets.test.ts`).

## Reduced motion is under-covered

Nine of the sixteen stylesheets in `app/styles/` have a `prefers-reduced-motion` block (counted 2026-11-10). Any new transition or reveal needs one. Section IX limits reveal motion to `transform` and `opacity`; reduced-motion users should get the end state immediately, not a slower version of the animation.

## Auditing rather than authoring

When the task is "review the UI" instead of "build this," run the `web-design-guidelines` skill. It fetches the current Web Interface Guidelines at runtime and reports violations as `file:line`, which covers the mechanical rules faster and more consistently than reading files by hand. Use it first, then apply the judgment calls above — it won't know about Whether's IA boundaries, the 44px floor, or the 16px mobile input rule, since those are local additions.

For visual work that needs screenshots rather than static reading, use the `whether-ui-loop` skill.
