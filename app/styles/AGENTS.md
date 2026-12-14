# Styles (`app/styles/`)

- **ALWAYS** preserve the Tailwind v4 layer split pinned in `tests/cssLayerContracts.test.ts`:
  - `app/globals.css` imports `forecast.css` **unlayered** so `ContentPageShell` rules beat caller padding utilities (`px-6`, `max-sm:px-0`).
  - `app/styles/components.css` imports `surfaces.css`, `masthead.css`, `record-band.css`, `month-active.css`, `live-state.css`, `week-move.css`, and `controls.css` with `layer(components)` so utilities win; `typography.css`, `feedback.css`, `decision-flow.css`, `mobile-workflows.css`, and `mascot.css` stay unlayered.
- **DO NOT** pair an unlayered `weather-*` class with a plain Tailwind utility that paints the same border/background property — `tests/unlayeredClassUtilities.test.ts` fails on shadowed utilities.
- **VERIFY** CSS changes with `bun run test tests/cssLayerContracts.test.ts tests/unlayeredClassUtilities.test.ts tests/monthCursor.test.tsx`.
