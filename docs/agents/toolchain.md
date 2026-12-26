# Toolchain, gates and where things live

Mechanics for working in this repo: what each command costs, how the gates work, where the
canonical modules are, and the gotchas that cost someone a day. The hard rules live in
[AGENTS.md](../../AGENTS.md) and the product stance in [product-stance.md](product-stance.md); the task router is
[docs/agents/README.md](README.md).

## Commands and what they cost

| Command | Time | When |
| --- | --- | --- |
| `bun run verify` | ~3–10s | Default loop. Lint, typecheck and `test:changed` together, one verdict per task, a failure printed once. Compares against HEAD, so run it before you commit. |
| `bun run test <path>` | ~0.5s | Runs only that file, with the app's console output. |
| `bun run test:changed` | ~1–8s | Runs the tests that import your changed files. `-- --path <file>` names them explicitly; `-- --deep` adds one hop; `-- --list` prints them; `-- --full` runs the suite. |
| `bun run test -t "<name>"` | ~3s | Filter by test name. Stays one process: under sharding, a file with no matching test exits non-zero and the whole run reads as red. |
| `bun run test` | ~25–35s | 4,600+ tests / 550+ files across 3 shards. Before commit, not per-edit. Prints failures and totals only (about 40 lines when one test fails); `WHETHER_TEST_LOGS=1` adds the app's console output. `BUN_TEST_RANDOMIZE=1` shuffles like the gate; `BUN_TEST_SEED=<n>` replays a gate failure. |
| `bun run test:ahead` | ~40s | The suite with the clock six months on, for a test that would expire. In `check` and CI; not in pre-push or the deploy gate. Takes a path like `test`. When it fails, pin the clock in that test with `setSystemTime`. |
| `bun run typecheck` | ~2s | TypeScript 7 (native), with `noUncheckedIndexedAccess` on. Run after any type-surface change. |
| `bun run lint` | ~2s | oxlint, syntactic. The gate. Config in `.oxlintrc.json`. |
| `bun run lint:types` | ~3s | oxlint type-aware (tsgolint). In `check` and pre-push since 2026-09-16; not in the deploy gate. |
| `bun run check` | ~35s | lint + typecheck + test + test:ahead + assets + audit + preflight + landmarks, concurrently. Pre-merge only. The landmark audit is the long pole. |
| `bun run check <task…>` | varies | Only the named tasks, e.g. `bun run check lint typecheck`. Task names are in `scripts/check-tasks.ts`. |
| `bun run audit` | <1s | `bun audit --audit-level=critical`. Highs are dev-only transitives; see `run-checks.mjs`. |
| `bun run check:dead-exports` | ~3s | Exports nothing references, against a baseline of zero. In `check`, pre-push, and the deploy gate. |
| `bun run check:home-load` | ~1s | The homepage's words, numbers, folds, buttons, fields, score-name mentions, jargon terms, sentences above grade 12 and longest sentence, against a budget that only falls. `tests/app/components/home/homeLoadBudget.test.tsx` holds it in every gate; when that fails, this prints the table and the value to lower the budget to after a cut. |
| `bun run check:agent-docs` | ~0.4s | Every command and relative link in the agent docs resolves, and every guide is indexed. Every backticked file path in a doc that describes the repo as it is exists, unless it is struck through (~~`lib/oldModule.ts`~~) because the file is gone. `tests/scripts/agentDocsFreshness.test.ts` holds it. |
| `bun run secrets:check` | ~5s | Production's secrets against `lib/runtime/deploymentSecrets.ts`: exits 1 when a required one is missing, lists the optional ones unset with what each costs. Needs `npx wrangler login`. `/api/health`'s `missingSecrets` asks the running Worker the same. |
| `bun run check:production-edge` | ~3s | Production `/` and `/api/health`: names a Cloudflare challenge, a 403 or a DNS failure. `check:production-assets` probes every static asset and OG route. |
| `bun run skills:sync` | <1s | After editing `.claude/skills/` or `.codex/skills-overlay/`: regenerates the `.codex/skills/` mirror. |
| `bun run telemetry:retrieval` | varies | Reads the `retrieval` stream (taxonomy fetches by actor class) and prints the frontier report. Needs `CLOUDFLARE_ACCOUNT_ID` and an analytics read token. |

Package manager is `bun`. Dev server: `bun run dev`. Prefer `bun run verify` or a targeted
test while iterating; save `bun run check` for pre-merge. Read these commands' output whole.
Piping one through `tail` or `head` makes the shell report the pipe's exit status, so a
failed run reads as exit code 0. `check` runs its tasks
concurrently and reports every failure in one pass; add `--serial` (or set `CHECK_SERIAL=1`)
for fail-fast sequencing when debugging it.

`check` also runs automatically on `git push` via `.husky/pre-push`, and since 2026-08-22 that
hook is the check gate rather than a mirror of one: the GitHub workflows are manual-only.
They were turned off while the repo was private and its Actions minutes were billed to an
account that had stopped paying; the repo is public now, and no run has tested whether its
minutes are free. Skipping the hook means pushing unverified. Skip it with `SKIP_PREPUSH=1 git push` or
`git push --no-verify`.

**The hook does not rerun what already passed on the same tree.** Every `bun run check`
records which tasks passed against the tree git would write from the files on disk. The hook
runs with `--reuse`: a task with a pass recorded for that exact tree in the last hour prints
`not run again` and is skipped, so `bun run check`, commit, `git push` runs the suite once.
Any changed byte, yours or another session's, is a different tree and runs everything.
`hotspot-preflight` always runs, because it judges the push range. `CHECK_NO_REUSE=1 git push`
runs every task. The deploy gate neither records nor reuses. The argument for why this is the
same verdict is the header of `scripts/check-reuse.ts`.

**The hook clears git's exported environment before running the gate, and must keep doing so.**
Git hands every hook `GIT_DIR`, `GIT_INDEX_FILE`, and friends, and every `git` the gate shells
out to inherits them — which silently redirects those calls at the pushing repository.
`tests/scripts/deployGateWorktree.test.ts` builds a throwaway repo with `git init` and gets this one
instead; `review:hotspot-preflight` resolves its base against the wrong index. Both pass
standalone and fail only under the hook, so the symptom reads as flakiness. Reproduce it with
`GIT_DIR=$PWD/.git bun run test tests/scripts/deployGateWorktree.test.ts`. Note that this worktree is
often shared with other sessions, so a pre-push failure may be someone else's in-flight edit
rather than yours — check `git status` first. The hook runs `run-checks.mjs --preset pre-push`
(lint, lint:types, typecheck, test, assets, suppressions, dead-exports, hotspot-preflight);
every gate's task list is declared once, in `scripts/check-tasks.ts`. The pre-push hook
leaves `test:ahead` to `check` / CI and `landmarks` to `check` / the deploy gate so a small
push does not pay for two full suites and a dev-server boot. It
deliberately omits `audit`, which needs the network — run `bun run check` before a merge to
pick that one up. Cloudflare Workers Builds still builds and deploys every push, which is the
only remote gate left. When it fails, the end of its log is posted on the pull request within
about ten minutes ([the runbook](../cloudflare-deployment-runbook.md) says how).

## Read before you touch

The long reasoning lives in [`lessons/`](lessons/README.md). Open the one file that matches
the task instead of reading them all.

### Rules that catch changes here (one line each; the lesson files hold the why)

- **No `as` casts and no new lint suppressions.** `review:hotspot-preflight` and the suppression census reject both. Narrow, or parse `unknown` with zod.
- **A new export needs a real caller.** The dead-export census is at zero and also flags modules only a test imports.
- **`mock.module` stubs spread the real module** (`{ ...nextNavigation, useRouter }`). It is process-wide; the next file pays.
- **Reader-facing copy comes from `lib/report/`** and the naming table in `lib/report/AGENTS.md`. No engine keys, crawler or infrastructure words.
- **Ask what it publishes on fallback, not only on error.** A loader that degrades gracefully reports success.
- **Check the undrawn fields.** A value computed and rendered nowhere is where invented data survives.
- **Read a default's comment before calling it a defect.** Rendering tells you what a reader sees, not whether someone chose it.
- **Render before asserting** for UI: `whether-ui-loop`, or `renderToStaticMarkup` where the page renders offline.
- **The engine writes no copy and reads no data.** Wording goes in `lib/report/wording/regimeDescription.ts`; Invariant 12 in `tests/repoRules/architectureInvariants.test.ts` rejects engine imports of `lib/report/`, React or `data/`. A scoring change bumps `ENGINE_VERSION` (`tests/lib/engineVersion.test.ts`).
- **Runtime plumbing goes through `lib/runtime/`.** `readSetting` for a binding-or-env value, `getWhetherKv` for KV, `getJson`/`parseStoredJson` for JSON out of KV, `selectStoreByBinding` for a store singleton, `withRetry`/`createCircuitBreaker` for upstream retries. `constantTimeCompare(supplied, expected)`: supplied value first.
- **A send goes through `lib/delivery/` and `renderEmailShell`.** A sender that resolves its own Slack targets or copies the email shell is how the 2026-09-17 `siteUrl` fix missed the alert mail.

### When a check fails and you don't know why

1. `git status` — the worktree is shared; the failure may be someone else's in-flight edit.
2. Run the file alone: `bun run test <path>`.
3. Replay the shuffled order: `BUN_TEST_SEED=<n> bun run test` (the seed prints at the end of a run).
4. Green here and red on Cloudflare: suspect environment (credentials, network, stale `public/`), not the diff. Reproduce the container.
5. Skipping the pre-push hook (`SKIP_PREPUSH=1`) means pushing unverified. Say why in the PR and run `bun run check` yourself.

### Session hygiene

- The SessionStart hook unshallows a shallow clone, so `git log` / `git blame` see real history.
- A PreToolUse hook refuses a bare `git stash` and `WORKERS_CI=1`: both have discarded other sessions' uncommitted work in a shared checkout ([lesson](lessons/toolchain-and-gates.md#shared-checkout-guard-2026-11-12)).
- `bun run agent:route -- "<task>"` before broad searching; it names docs, sections, first files, owning tests, skills and the minimum checks.
- Stale worktrees under `.claude/worktrees` slow every filesystem walk; `bun run agent:worktrees` shows which are clean and old enough to prune.
- Finish or drop a plan, and it moves to `docs/archive/` in the same pull request. Never build from a doc in there.
- When a fix changes documented behaviour, update the matching doc in the same commit
  (`docs/feature-specs-current.md` drifts fastest).

### Agent-workflow tooling (`scripts/agent-workflow.mjs`)

| Command | What it does |
| --- | --- |
| `bun run agent:doctor` | Preflight: branch, dirty-worktree, relevant `AGENTS.md`, task-profile check, owning tests for the changed files. |
| `bun run agent:route -- "<task>"` | Recommends docs, sections, first files, tests, skills, lessons, specialised tools and minimum checks, and shows up to three past commits worded like the task with the files each changed. First files come from the area the words name (`scripts/agent-workflow.areas.ts`); the kind of work from `TASK_PROFILES`, lessons from the table in `docs/agents/lessons/README.md`, sections from `DOC_SECTIONS` and tools from `TOOL_HINTS` (`scripts/agent-workflow.config.ts`). Add `--path <file>` to name the files the task will touch, or `--changed` to read the working tree. When it says no area matched, name the page or the file. |
| `bun run agent:handoff -- --job "<job>"` | Generates a canonical subagent handoff packet with repo defaults. |
| `bun run agent:index` | Refreshes the repo cache under `artifacts/agent/`, including source→test edges. |
| `bun run agent:worktrees` | Lists git worktrees with age, dirty count, ahead/merged and size. `-- --prune --yes` removes clean worktrees older than 14 days; a branch keeps its commits. |

Details: [docs/agents/mcp-and-skills-playbook.md](mcp-and-skills-playbook.md).

### UI capture

| Command | What it does |
| --- | --- |
| `bun run ui:iterate` | Screenshot-driven UI loop — starts dev server if needed, captures targets, writes a gallery to `artifacts/ui/`. Use with `-- --only <targets>` to narrow. |
| `bun run ui:iterate:list` | Lists available capture targets. |
| `bun run ui:frames` | Frame audit: every screen-height frame of each live route at a laptop and a phone, checked for the site, date and conditions and for blocks taller than a frame, with an advisory count of frames that keep a focal point at Slack's preview size. Writes `artifacts/ui/frames/`; `-- --theme light` walks the light theme into `artifacts/ui/frames-light/`; `-- --strict` exits 1 on a failure. ui-ux-standards §XXVIII. |
| `bun run ui:shots` | Raw capture only (skips dev-server management) — use if you already have one running. |

Use the `whether-ui-loop` skill instead of running these ad hoc — it sequences capture, review, and
recapture correctly.

### Review and agent-interface tooling

| Command | What it does |
| --- | --- |
| `bun run pins` | Updates every pinned result, the brief's formats and the homepage's budget, and prints each change once with where it is printed. `--dry-run` only prints. The homepage's budget goes down by itself; `--raise "<why>"` puts it up and records the reason. |
| `bun run review:hotspot-preflight` | Runs as part of `bun run check`; flags decision-logic files changed without tests and added `as` casts, read from the parsed file so prose in a comment, string or JSX text cannot match. One comparison: the working tree against a base, which is the merge-base with `main` (so a branch is judged on everything it changes), `HEAD~1` on `main` itself, or `--base <ref>`. `--head <ref>` names a commit instead of the working tree. On pre-push the hook sets both from git's stdin plan (`scripts/pre-push-range.ts`), so a push is judged on the commits it sends, whichever ref is checked out; one that brings `main` into a branch is judged against the merge-base instead, so `main`'s own changes are not blamed on the branch. |
| `bun run audit:jev-copy` | Advisory, needs a running server and Workers AI credentials: asks Jev (`typesafe/jev`) the 2026-09-22 copy audit's four questions of every sentence on the reader routes; `-- --mode brief` asks whether the generated brief contradicts the latest published call. `-- --model jev,clef-flash` runs Cloudflare's Jev-compatible Clef models alongside and lists the sentences they disagree on. `-- --mode evidence` ranks source-backed candidates for the call; `-- --mode counterevidence` asks the third question — whether a claim would weaken the call — and builds the review packet; `-- --mode eval` scores labeled cases, including counterevidence cases from `bun run reviewed-cases:add`. Exits non-zero if any model call failed. Not in the gate — the suite is offline and a model's answer is not a check. No decision model is ever used for the call itself. |
| `bun run evidence:pool` | Advisory, needs a local Ollama with `embeddinggemma-2:740m`: embeds a recurring passage file and the weekly call's canonical document, and writes the exact input `--mode counterevidence` judges — passages retrieved for the call (side `support`) and for the conditions that would change it (side `challenge`). The sides are retrieval hypotheses Clef verifies; embeddings cache by content hash in `.cache/evidence-pool/`. |
| `bun run audit:near-duplicates` | Advisory, needs a local Ollama with `embeddinggemma-2:740m`: embeds every top-level function under `app/`, `lib/`, `worker/` and lists cross-file pairs at cosine ≥0.93, the helper rewritten under a new name that `rg` and the dead-export census miss. Cached by content hash in `artifacts/near-duplicates/`. A pair is a prompt to read both, not a finding. `-- --copy` (needs a running server too) does the same for reader-route sentences at ≥0.95: the same point said twice in different words, on one page or two. |
| `bun run telemetry:streams` | Rows per Analytics Engine stream over a window, with each stream's consumer. A stream at zero is dead code or a broken emitter. |
| `bun run telemetry:first-acts` | Which section of the brief each visit first used, from `oriented`. One event per visit, so it ranks first acts, not every press. |
| `bun run telemetry:agent-tools` | Calls to each agent tool over HTTP by how they ended, from `agent-tool`: answered, not graded, refused and where the refusal pointed. Counts only; the questions are not recorded. |
| `bun run telemetry:traffic` | Requests by route and user-agent family over the last 7 days (`-- --days N`, at most 7; `-- --json`), as a shaded grid from the zone's request log, with the agents that made most of a route's requests or spent most of theirs on one route named under it. Needs an analytics read token and `CLOUDFLARE_ZONE_ID`; the wrangler OAuth token reads it but cannot look the zone up by host. A user agent is what the client claimed. |
| `bun run review:comment-trends` | Summarizes recurring PR review comment patterns from GitHub. |
| `bun run mcp:whether` | Starts a stdio MCP server (`get_agent_brief`, `list_agent_skills`, `pull_recent_site_info`) — see [docs/agents/agent-interface.md](agent-interface.md). |
| `bun run smoke:prod` | Runs post-deploy synthetic smoke checks against the production site. The words each page must still say live in `scripts/smoke-page-checks.ts`, and the landmark audit asks them of the local worker too, so renaming a heading fails the gate instead of every smoke run after the deploy. |

## Where things live

Canonical modules — extend these before creating new ones:

- **Weekly brief / homepage** — `app/page.tsx`, `app/components/DecisionHero.tsx`,
  `lib/report/homeBrief/homeBriefModel.ts`, `lib/report/data/reportData.ts`, `lib/report/decisions/decisionKnobs.ts`
- **Bounded rules / playbooks** — `lib/playbook.ts`, `lib/report/decisions/operatingCalls.ts`,
  `lib/thresholds.ts`, `lib/regimeEngine.ts`
- **Company calibration (stage, runway)** — `lib/report/company/operatorStage.ts`,
  `lib/report/company/operatorRunway.ts`, `buildScopedVariantDecisionAdjustment` and
  `scaleAdjustmentToRunway` in `lib/report/decisions/boundedDecisionRules.ts`; one cookie each, read by
  `lib/report/company/operatorContext.ts`. A public company fills its figures from a ticker:
  `lib/report/company/companyFiling.ts`, `fetchSecCompanyFiling` in `lib/marketData/secEdgar.ts`
- **Company and role pages** — `app/companies/`, `lib/companies/` (the pilot list, the stored
  filings), `lib/report/company/companySituation.ts` (what a page may say beside a company's name),
  `lib/report/company/companyRoles.ts` (each role's decisions and what it can ask for)
- **Role pages (any company)** — `app/roles/`, `lib/report/company/companyRoles.ts` (`ROLES`),
  `lib/report/company/leadershipQuestions.ts` (what to ask, and what the answer means),
  `lib/report/company/workQuestions.ts` (what comes up under each set of conditions, and which tool helps).
  The stage variants (`/roles/<role>/<stage>`) were deleted on 2026-12-13 and redirect to the role hub
- **Share artifacts** — `/share` owns every copy, file and image format; builders in
  `lib/export/*` (`briefBuilders`, `investorUpdateSnippet`, `portfolioNote`, `meetingSlideExport`,
  `boardSlideDeck`). The page reads `lib/report/brief/weeklyBriefSnapshot.ts`; the slide and image
  routes read `lib/export/exportSnapshot.ts`. Both resolve the stored operating snapshot first,
  so they draw the same week unless report assembly falls back. Every format renders one
  `BriefDocument` (`lib/report/brief/briefArtifact.ts`), built once by `buildBriefDocument` /
  `buildBriefDocumentFromReport` (`lib/report/brief/briefDocument.ts`) from a reading and its
  `WeeklyCallContract`; add a format as `(document) => text`, never from the assessment directly.
  `tests/lib/export/briefFormatsPinned.test.ts` pins every format; `bun run pins` updates them and prints
  what moved, in the commit that means to move a string
- **Alerts between Mondays** — `lib/alert/*`: `alertEvaluator` decides, `flashMoves` judges
  raw-input moves against the previous snapshot, `checkRegimeChange` posts Slack,
  `alertDelivery` mails subscribers
- **Delivery channels** — `lib/delivery/` (`slackChannel` lists, posts and retires webhooks;
  `fanOut` tallies; `onceFor` once-per-week markers, `?force=1` to re-send), `lib/email/emailShell.ts`
  (the one email shell and `escapeHtml`), and `resolveOperatingSnapshot` / `assessReadingReadiness`
  in `lib/operatingState/resolveSnapshot.ts` for which reading a send acts on
- **Regime engine** — `lib/regimeEngineScoring.ts` (`scoreRegime`, codes only),
  `lib/regimeStateMachine.ts`, `lib/regimeEngineCore.ts`; the copy in `lib/report/wording/regimeDescription.ts`;
  `lib/regimeEngine.ts` composes them (`evaluateRegime`). One replay walk:
  `lib/timeMachine/regimeReplay.ts`; the archive generators' cadence logic: `lib/summary/regimeArchiveReplay.ts`, the files they write: `lib/summary/regimeArchiveFiles.ts`
- **Runtime helpers** — `lib/runtime/` (settings, KV and stored JSON, store selection, retry and
  circuit breaker, background work), `lib/crypto.ts`, `lib/constantTimeCompare.ts`
- **Trust / continuity** — `lib/report/data/trustStatus.ts`, `lib/report/wording/reportFormatting.ts`,
  `lib/timeMachine/*`
- **Agent surfaces** — the state (`lib/agentState.ts`, served at `/api/agent?view=state`), and every tool an
  agent can call in `lib/agent/tools.ts`: the two MCP transports (`lib/mcp/`), the `/api/mcp?tool=` shim, the
  manifest and `/llms.txt` all read it, and `tests/lib/agent/agentDiscoveryParity.test.ts` holds them to it. Add a tool
  there, once. The words a tool takes: `lib/agent/inputs.ts`; the mechanism (definitions, parsing,
  refusals, list/call): `lib/agent/registry.ts`; the server for both MCP transports: `lib/mcp/server.ts`;
  the manifest path, start pointers, endpoints and views: `lib/agent/discovery.ts`.
- **Operator-domain catalog** — `lib/decisionDomainCatalog.ts`
- **Navigation IA** — `lib/navigation/informationArchitecture.ts`

Layout: `app/` routes + UI, `lib/` logic, `tests/` suites in the same folders
as the code (`tests/repoRules/` for rules across the repo), `scripts/` tooling, `data/` fallback snapshots, `docs/` specs.

## Nested AGENTS.md — check before editing these

`lib/report/` · `lib/email/` · `lib/alert/` · `lib/export/` · `lib/agent/` · `app/api/` ·
`app/components/home/` · `app/operate/components/` · `app/signals/` · `app/styles/` · `worker/`

## Docs routing

`docs/agents/README.md` routes by task type. Open **one** guide that matches the task rather than
reading the set. Product specs live in `docs/`.

## Repo gotchas

- **Keep the root clean.** One-off QA dumps (`*.png` / `*.yml`, `output/`, `scratch/`,
  `.playwright-cli/`) are gitignored and were purged in Aug 2026 — don't recreate them. Write
  scratch output to a temp dir, not the repo root.
- **Architectural invariants** (read deadlines, cron not self-fetching, materialized history) are
  listed in [invariants.md](invariants.md) and are load-bearing. Don't relax them casually.
- **UI work** has dedicated skills: `whether-ui-loop` (screenshot iteration) and
  `whether-ui-standards`. Use them instead of editing CSS blind.
- **Other repo-local skills** live under `.claude/skills/` — see
  [.claude/skills/README.md](../../.claude/skills/README.md) for the full index (research briefs, feature
  audits, PR hygiene, provenance audits, executive briefs, skill authoring, subagent handoffs).
  `.claude/skills/` is canonical; `bun run skills:sync` regenerates `.codex/skills/` from it plus `.codex/skills-overlay/`. Never edit the mirror;
  `tests/scripts/skillsMirror.test.ts` fails on drift.
- **FRED marks a missing observation with an empty CSV field, not only `"."`.** `Number("")`
  is `0`, so any parser that guards only against the dot reads a market holiday as a zero print.
  Seven month-ends in `data/time_machine_cache.json` carried all-zero yields, and the stress
  veto's trailing VIX mean was pulled down by holiday zeros, until 2026-09-14. Route every FRED
  value through `isMissingFredValue` (`lib/fred.ts`); the archive generators share one parser in
  `lib/summary/regimeArchiveContext.ts` for the same reason.
- **A route cannot fetch its own origin in production.** A Worker's subrequest to its own
  hostname never reached `public/`, so every share card drew Satori's built-in face instead of
  the site's fonts, silently, until 2026-11-12. Read a file under `public/` from server code with
  `fetchStaticAsset` (`lib/runtime/staticAssets.ts`), which goes through the `ASSETS` binding the
  worker entry installs; the dev server cannot show this, because there the fetch works.
- Use `rg` for discovery; avoid `ls -R` and `grep -R`.
