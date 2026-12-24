# Interaction, accessibility and motion

Covers input latency, focus and scroll, keyboard use, touch targets, forms, semantic HTML, URL state, phones, zero-tolerance metrics and how things move: §I, §II, §III, §IV, §V, §VI, §VII, §IX and §XXIII. Any other § number is in [the index](../ui-ux-standards.md).

## I. Interaction physics & latency
- MUST: Input latency < 100ms. Visual feedback (active state, spinner, ripple) must render within 100ms of input. Network requests can take longer; the UI response cannot.
- MUST: Every route that can suspend has a route-shaped `loading.tsx` — `RouteLoadingShell` for the report routes, `PageLoadingShell` for content/hub/report frames. Fallbacks carry no visible loading sentence, mark themselves `aria-busy="true"`, and never own `<main id="main-content">`.
- MUST: A control whose selection triggers a server round trip shows the chosen state immediately and marks the wait (`aria-busy` / the shared busy lamp) until the server prop catches up. `router.replace` for settings, never a history entry per choice.
- MUST: Decorative data never blocks the actionable surface. The `/search` empty-state bee loads after paint, not during the server render; render the box, results and controls first.
- MUST: Warm slow artifact endpoints (`/api/image/brief`, export routes) on hover/focus/pointerdown through `app/components/assetWarmup.ts`, reusing the blob promise on click; gate below-fold prefetches on viewport proximity instead of fetching on mount. Never ask the browser to document-prefetch another page (`<link rel="prefetch">` or speculation rules): Cloudflare refuses it for Worker routes and `tests/repoRules/documentPrefetch.test.ts` bans it. Router prefetch on intent (`router.prefetch`, shared `SegmentedControl` touch events) is fine.
- MUST: No layout thrashing. Reading layout properties (offsetWidth, getBoundingClientRect) and writing style in the same synchronous block is banned.
- MUST: 60fps (16ms) animation budget. If an animation drops frames on a mid-tier device (e.g., standard generic Android), it is removed.
- NEVER: Animate width, height, top, left, margin, or padding. Only animate transform and opacity.
- NEVER: Use JavaScript for layout that CSS can achieve (e.g., masonry, grid alignment, aspect ratios).
- MUST: One anchor offset. The sticky stack is described once, as `scroll-padding-top` on
  `html` in `app/styles/typography.css`, and every way a target reaches the top — a hash link,
  J/K, `focus()`, `scrollIntoView` — aligns to it. NEVER add `scroll-margin-top` or a `scroll-mt-*`
  utility to a target: scroll padding and scroll margin are additive, and on 2026-09-15 the app
  carried both (80px on the root plus 112px on every section and 72px on every heading), so a
  tapped section landed a quarter of a phone screen down. `tests/app/styles/scrollHandling.test.ts` fails
  on any new margin.
- MUST: A row that keeps its current item in view scrolls itself. Use `scrollRowToItem`
  (`app/components/scrollRowToItem.ts`), never `scrollIntoView`, which scrolls every ancestor: on
  a row stuck to the top of the window that meant moving the page 71px whenever the header
  slid back over it, cutting short the anchor jump the reader had just made.
- MUST: Every JS-driven scroll honours `prefers-reduced-motion`. Pass `scrollBehaviorFor(true)`
  rather than a literal `"smooth"`; the CSS `scroll-behavior: auto` override under reduced motion
  does not reach a `behavior` argument. Focus with `preventScroll: true` before a programmatic
  scroll, or the key press moves twice.

## II. Strict accessibility (the "no mouse" rule)
- MUST: Pass the "Unplugged Mouse" Test. The entire feature must work with only a keyboard.
  - Constraint: Focus must be trapped in modals.
  - Constraint: Focus must return to the trigger when a modal closes.
- MUST: Focus contrast ratio ≥ 3:1. The default browser ring is insufficient if it doesn't meet contrast against your background.
- MUST: 44x44px minimum touch target. Not "about that size." Strictly ≥44 CSS pixels. Use negative margins or pseudo-elements to expand invisible hitboxes.
  - A tap on a control's own words opens that control. `weather-hit` reaches 14px above and below a link, and of two stacked links the later is painted over the earlier, so where links stack or wrap closer than that the container sets `--weather-hit-up` to the gap between rows (controls.css). On 2026-11-12 a phone audit found the later link taking up to 70% of the box of the one above it, on `/signals`, the briefs, `/history`, `/concepts`, `/companies`, `/roles`, the answer pages and the homepage: a tap on "Funding pressure" on `/signals` opened Hiring. Where a row of links is under 24px apart, widen the gap to make it 24px (the calendar links, the `/concepts` year rail). `weather-hit-box` grows any box to at least 44px.
- NEVER: `outline: none` in CSS. If you remove the outline, you MUST replace it immediately with a box-shadow or background change in the same rule.

## III. Data integrity & form hygiene
- MUST: Unblock the UI. Never disable a "Submit" button because a form is invalid. Allow the click, then focus the first invalid field with an error. Disabled buttons are lazy UX that hide feedback.
- MUST: Preserve user data. If a submission fails (network error) or the user navigates back, their input must remain. State must be persisted (LocalState/SessionStorage).
- MUST: Spinners are exclusive. When a mutation is in flight, the trigger button must be disabled and show a loading state to prevent double-submission.
- NEVER: Use the change event for validation. Use blur (focus out) for inline errors. Do not yell at the user while they are still typing.

## IV. Semantic rigor
- MUST: HTML5 validity.
  - Clickable text/icon = `<button type="button">` (not `<a>`, not `<div>`).
  - Navigational link = `<a href="...">` (not `<button>`).
  - Input label = `<label for="...">`.
- MUST: Image dimensions. Every `<img>` tag MUST have width and height attributes or aspect-ratio CSS to reserve layout space before the byte stream arrives.
- NEVER: `div` onClick. If you attach a click handler to a non-interactive element, you must also add `tabIndex="0"` and `onKeyDown` handlers for Enter/Space, and `role="button"`. Better: just use a button.

## V. URL & state determinism
- MUST: The URL is the source of truth.
  - Search queries `?q=...`
  - Filters `?sort=...`
  - Open tabs `?tab=...`
  - Open modals `?modal=...`
- MUST: Back button reliability. Clicking "Back" must strictly reverse the last state change (close the modal, undo the filter), not dump the user on the previous domain.

## VI. Mobile hostility defense
- MUST: Prevent zoom-on-focus. All inputs on mobile must have font-size: 16px. If the design calls for smaller text, use `transform: scale()` to shrink it visually while keeping the computed font size at 16px.
- MUST: Touch action manipulation. Add `touch-action: manipulation` to all interactive elements to eliminate the 300ms tap delay on legacy WebKit.
- A track a reader drags sideways sets `touch-action: pan-y`, so a vertical swipe that starts on it still scrolls the page: the score ladder's track (`none` until 2026-11-10, which swallowed the swipe on the phone brief's first screen) and the record band (§XXX). The history timeline and the conditions map still set `none`.
- MUST: Overscroll containment. Any element with its own scrollbar (modals, sidebars) MUST have `overscroll-behavior: contain` to prevent the body from scrolling when the element hits the edge.
- Compact shared controls (36px) require both a fine pointer and hover support; a wide touch screen keeps the 44px floor. Native text fields keep at least 16px text on coarse pointers, including tablets and landscape phones.
- The desktop header keeps all six loop tabs from `md`; Search stays an icon until `xl` to leave room for the wordmark and navigation. Below `md`, the bottom bar owns Search.
- Section names remain readable: the desktop outline wraps long names; the mobile index uses the shared `text-fluid-sm` size and contains horizontal overscroll.
- User-facing metadata uses `text-fluid-nano`, which bottoms at 12px on phones; explanatory text and copy previews use `text-fluid-sm` or larger; reading prose uses `text-fluid-base`. All-caps labels inside an aria-hidden graphic may go to 10px (`RegimeRadar` quadrants); text inside a viewBox-scaled SVG is judged at rendered size, not `font-size`.

## VII. Zero-tolerance metrics
- CLS (Cumulative Layout Shift) MUST be 0. Content does not jump. Ever.
- LCP (Largest Contentful Paint) < 2.5s.
- Console is clean. No warnings. No "Key prop missing." No "Unrecognized attribute."

## IX. Homepage weekly brief motion guardrails
- Scope: `app/page.tsx` weekly brief modules and supporting components (reveal/stagger wrappers, decision chips, citation action controls).
- Allowed reveal motion: `transform` + `opacity` only (e.g., `translateY` + fade). Do not animate layout properties (height, width, margin, padding, top/left).
- The week's move (2026-11-09) is the one choreographed sequence on the card: `lib/report/home/weekMove.ts` builds it only for a week the conditions changed or an area changed standing, and `app/styles/week-move.css` plays it once from the first paint (reading travels, stamp turns at the change line, moved areas tick). Every element rests in this week's state and the keyframes only state where it came from, so no script, reduced motion, print and `?screenshot=1` draw the finished card. An earlier value is printed from a `data-text` attribute, never a text node, so the page's text says this week's value once. Do not add a second sequence, and do not play this one on a week nothing moved.
- JS interaction rule: avoid JavaScript layout read/write loops (`getBoundingClientRect`, `offset*`, forced sync reflow) for reveal/chip transitions; use CSS transitions and IntersectionObserver-only visibility toggles.
- Accessibility floor for interactive controls in dark cards:
  - keep minimum hit area at least 44x44 CSS px,
  - preserve high-contrast focus indicators (outline + halo) on `.weather-button`, `.weather-button-primary`, `.weather-pill`,
  - ensure keyboard users can visibly track focus on citation/copy actions.

## XXIII. Motion a reader doesn't notice

Added 2026-10-07. This extends §I and §IX with the habits of the interaction designers whose work
this site's controls most resemble: Rauno Freiberg, Emil Kowalski, Jakub Krehel and Vercel's Web
Interface Guidelines. On a control someone uses every week, the best transition is often none,
and the rest are short and interruptible.

- **Name what moves.** Use `transition-colors`, `transition-transform`, or the bare `transition`
  utility, which is a named list. Never use `transition-all`: on the page shell it animated the
  `sm` breakpoint's padding while a window resized. `tests/repoRules/craftDetails.test.ts` rejects it.
- **Feedback on a repeated action is a state change, not an animation.** A copy confirmation swaps
  its label and a tab switch swaps its content. By the tenth use, a transition on a repeated action
  is felt as latency. J and K jump to the next section (`scrollIntoView({ behavior: "auto" })` in
  `KeyboardShortcuts.tsx`) rather than glide; a scroll the page makes on its own, like the phone
  chip row keeping its chip in view, may still go through `scrollBehaviorFor(true)`.
- **Use transitions, not keyframes, for anything a reader can reverse partway:** a disclosure, a
  hover, a press. A transition retargets from where it is; a keyframe animation restarts.
  Keyframes are for one-way entrances and loading shimmer.
- **Keep it short and ease-out.** Feedback runs under 200ms, and a panel or sheet under 300ms,
  entering with `ease-out`. An exit is quicker than its entrance.
- **Every new transition has a reduced-motion end state:** `motion-reduce:transition-none` on the
  element, or a `prefers-reduced-motion` block beside the rule.
