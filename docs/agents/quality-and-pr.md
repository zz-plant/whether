# Testing & PR hygiene

## Validation depth expectations
Run the smallest meaningful verification set for the scope and risk of your change.

| Change profile | Minimum validation |
| --- | --- |
| Docs/copy-only | `bun run check:agent-docs`, then verify links, commands, and references manually |
| Typical product/logic change | `bun run verify` while iterating; `bun run test` before commit |
| Broad/refactor/high-risk logic change | `bun run check` + targeted regression coverage |

Additional requirements:
- **Decision surfaces require a test change.** `review:hotspot-preflight` fails when one of these changes without a test file beside it: `app/page.tsx`, the home page's section and model files (`HomeWeeklyCall.tsx` and its siblings, `app/homePageModel.ts` and the files it is built from), `app/components/DecisionHero.tsx`, `lib/report/{homeBrief/homeBriefModel,data/reportData,decisions/decisionKnobs,decisions/operatingCalls,decisions/boundedDecisionRules,data/trustStatus,wording/regimeDescription,brief/briefDocument}.ts`, `lib/{playbook,thresholds,regimeEngine,regimeEngineCore,regimeEngineScoring,regimeStateMachine,decisionDomainCatalog}.ts`. The list lives in `scripts/review-hotspot-preflight.ts`; add a surface when it earns one.
- Nothing on GitHub blocks a merge: `ci.yml` is manual-only (Actions billing), and when it runs it executes the `ci` preset of `scripts/check-tasks.ts` — the same single source the local gates name theirs from, with bun setup shared through `.github/actions/setup-bun`. Cloudflare Workers Builds runs the deploy gate (`bun run check:vinext`) and the build on every push, so a failing test or broken build blocks the deploy, not the merge. Run `bun run check` before merging.
- Add/update tests when changing scoring, classification, or decision behavior.
- Validate deterministic fallback behavior for data-path changes.
- Capture command outcomes in your PR summary.
- `bun run review:hotspot-preflight` now runs inside `bun run check` and should be run early while developing logic changes. On pre-push it is scoped to the commits the push sends, or to the merge-base with `main` when the push brings `main` into a branch, so a merge is judged on the branch's own changes rather than everything `main` did.
- Email flows have a lifecycle harness: `bun run e2e:email` drives subscribe → confirm → alert → weekly brief → unsubscribe against a running worker and reads the mail it actually sent. Start the worker with `bun run serve:worker -- --var WHETHER_CRON_SECRET:e2e-secret`; run it from a clean `.wrangler/state` (the local capture store is a dev aid with a row budget). It needs no real address and sends nothing outside the machine. `serve:worker` serves the **built** app routes, so run `bun run build` after changing anything under `app/` before trusting a run.

## Commit quality
- Keep commits coherent, reviewable, and intentionally scoped.
- Use descriptive commit subjects that communicate impact and intent.

## PR quality bar
A pull request says what a reader or a developer meets **before** and **after**, then how, in a
sentence or two. That is the whole form for a small fix. Add a part of
`.github/pull_request_template.md` only when it applies:
- **Checked:** what you ran and what it said, and what you could not check.
- **Decision:** when the weekly guidance changes, what a team should do differently and what would reverse it.
- **Upgrade:** for a dependency, the release notes you read and the deploy checks that passed.
- **Undo:** when reverting the pull request is not enough.

Until 2026-12-24 the form asked every pull request for a decision delta, an owner, a five-part
checklist and compatibility evidence, so small fixes were filled in with "none".

Workflow notes:
- `bun run review:hotspot-preflight` remains part of `bun run check` and should be run locally before opening or updating a PR.

Recent trend context:
- `docs/research/2026-03-06-pr-patterns-and-adjustments.md` summarizes recurring merge churn patterns and proposes low-overhead workflow guardrails.

## Pre-merge quick checklist
- [ ] Scope is focused and aligned with the user request.
- [ ] Validation depth matches risk profile.
- [ ] Tests/docs updated where behavior/workflows changed.
- [ ] Known limitations and follow-ups are explicit.

## Local verification and deploy contract
- Local validation should run `bun install --frozen-lockfile` exactly once before build/package/deploy steps when you are testing a clean environment.
- Build and deploy steps must use repo-local CLIs via Bun scripts (for example `bun run check:vinext`, `bun run build:cloudflare`, and `bun run deploy:cloudflare`) instead of `bunx` to avoid implicit re-install and lockfile rewrites.
- For Cloudflare flows, validate Vinext compatibility before deploy and keep deploy evidence tied to the same build lane used in production.
