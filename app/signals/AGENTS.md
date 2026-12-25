# `app/signals` agent guide

This directory owns the evidence surface for the weekly guidance.

`/signals` ("Why this guidance?") is the one page for why the guidance reads as it does and whether to believe it. `/trust` redirects here (2026-12-23); its sections live in `app/trust` and are assembled by `components/guidanceChecks.tsx`.

Use this guide when editing `/signals`, evidence-mode routing, threshold tuning, replay, or signal diagnostics.

## What this directory owns

- Evidence depth for why the guidance changed
- How the scores are worked out, the sources and their freshness, and what would make the guidance wrong
- Threshold, replay, and signal diagnostic tools
- Compact implication-first summaries that support the canonical weekly guidance

## What this directory must not own

- The canonical operating guidance itself
- A closed question for every series we hold. It had seven; two are left, and a new one needs a reader who asks it
- Planning/export behavior that belongs to `/planning`
- Long-form educational content that weakens the evidence job

## Evidence rules

- `/signals` should answer: what moved, how is that worked out, is the data current, how close are we to the watch lines, and what would change if the evidence crossed them.
- Explanation should support action. It should not become a parallel recommendation engine.
- Threshold and replay tools should stay explicitly subordinate to the current weekly guidance.
- Advanced controls are allowed, but implication-first reading should remain viable for a first pass.

## Canonical upstream sources

Treat these as upstream:
- `lib/report/data/reportData.ts`
- `lib/report/data/trustStatus.ts`
- `lib/report/homeBrief/signalIndicators.ts`
- `lib/report/decisions/decisionKnobs.ts`
- `app/signals/evidencePageModel.ts`

## Working rules

- Lead with what changed now before deeper diagnostics.
- Preserve explicit freshness, fallback, and provenance cues near the evidence they qualify.
- Keep threshold edits and advanced diagnostics measurable. Avoid vague cautionary prose.
- When adding a new signal view, make clear how it changes confidence, watch distance, or operating implication.
- Replay and inversion views should help pressure-test the current guidance, not distract from it.

## Tests and docs to update

When evidence hierarchy or threshold semantics change, update:
- tests covering signals page model or diagnostics rendering
- any threshold or replay tests touched by the change
- `docs/feature-specs-current.md`

## Anti-patterns seen in this repo

- Turning evidence panels into general macro commentary
- Burying watch-line implications under chart polish
- Duplicating trust or planning summaries instead of linking to their canonical routes
