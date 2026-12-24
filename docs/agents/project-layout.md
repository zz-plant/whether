# Project layout

## Primary source directories
- `app/` — Next.js App Router pages, route handlers, and UI components.
- `lib/` — regime engine, data clients, decision logic, and shared utilities.
- `data/` — local snapshots/caches used for deterministic and fallback behavior.
- `tests/` — test suites, in the same folders as the code they test: a test of `lib/delivery/browserChecks.ts` goes in `tests/lib/delivery/`, a test of a route in `tests/app/api/`. `tests/repoRules/` holds rules that scan many files or compare many surfaces, and `tests/fixtures/` and `tests/factories/` hold what tests share. A code folder with no test folder of its own uses its parent's.
- `scripts/` — build and data maintenance scripts.

## Supporting directories
- `docs/` — architecture, specs, roadmap, and contributor guidance.
- `.github/` — templates and automation metadata.

## Editing guidance
- Keep scoring/classification logic in core modules under `lib/`.
- Treat `lib/decisionDomainCatalog.ts` as the canonical operator-domain catalog (posture, decide, toolkits, failure modes); keep navigation IA concerns in `lib/navigation/informationArchitecture.ts`.
- Keep user-facing behavior changes paired with nearby tests and docs updates.
- Prefer local edits in existing modules over introducing new top-level structures.

## Route loading and client performance
- `app/loading.tsx` and `app/*/loading.tsx` are the route Suspense fallbacks. Use `RouteLoadingShell` for the report routes and `PageLoadingShell` for content, hub and report frames; never give a loading fallback `<main>` or `main-content` (the landmark test holds this).
- `app/components/assetWarmup.ts` warms `/api/` artifact routes on intent. Keep `tests/repoRules/documentPrefetch.test.ts` green: no `<link rel="prefetch">` or speculation rules.
- `app/search/page.tsx` renders results instantly from the bundled index; the empty-state bee loads after paint in `app/search/searchResults.tsx`.
- `lib/report/data/reportData.ts` owns the 10s read deadline and cancellation; `lib/report/home/homePageData.ts` owns the shared homepage report cache and deadline fallback cooldown.

## Nested agent guides in high-churn areas

Check local `AGENTS.md` files before editing these directories:
- `lib/report/` — canonical report semantics, trust states, and shared decision copy, in folders by subject (the guide maps them)
- `app/components/home/` — homepage orchestration and route handoffs
- `app/operate/components/` — planning/export checkpoint behavior
- `app/signals/` — evidence-route scope and signal diagnostics
- `app/styles/` — which stylesheet sits in which layer
- `app/api/` — how a route reads input, checks who is asking and answers
- `lib/email/` and `lib/alert/` — what reaches an inbox or a channel, and when it must not
- `lib/export/` — every format a reader copies or downloads
- `lib/agent/` — the tools an AI agent can call
- `worker/` — the entry point and the scheduled runs
