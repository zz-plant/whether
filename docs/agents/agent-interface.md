# Agent interface: MCP + skill-aligned handoff

This repo exposes a dedicated interface for agentic LLM workflows, with these paths:

1. **The state** (`GET /api/agent?view=state`, MCP `get_state`, CLI `whether state`) — the small answer to decide from.
2. **HTTP endpoint** for generic tool-calling agents (the full brief).
3. **MCP server**, remote (`/api/mcp`) and local (`bun run mcp:whether`), for Model Context Protocol-compatible runtimes.
4. **A plain-GET shim** on `/api/mcp?tool=<name>` for an agent with no MCP client.

From a terminal, hook or CI step, `whether check "<proposal>"` runs `lint_commitment` against the
current reading and `whether standup` prints `get_standup_line`'s answer. The recipes for wiring
them into another repository's agent instructions, git hooks and GitHub Actions are in
[ide-policy-integration.md](ide-policy-integration.md).

For Claude Code, [the Whether plugin](../../plugins/whether/README.md) bundles the remote server
with a skill for hiring, fundraising, burn and board-update questions, and one for a scheduled weekly
check. The same check is one paste for any other assistant (`lib/agent/weeklyCheck.ts`), on `/api-docs`
and in `/llms.txt`. It reads `get_changes_since`, so nothing on Whether's side runs per user. Beside it on both,
`lib/agent/planCheck.ts` is a paste that checks a plan against the company's own cash, for an assistant that can
also read a bank or accounting tool. It sends `stress_test_plan` the cash, the runway in months and the plan as
`commitments`, and without the connector it sends no figures, because a plain GET puts them in the request logs. The marketplace lives in
`.claude-plugin/marketplace.json`; the MCP Registry declaration is `server.json`. Committing either file
publishes nothing. The server has been listed in the official MCP Registry as `io.github.zz-plant/whether`
since 2026-11-26 (version 1.1.0). A change to `server.json` reaches the registry only when someone runs
`mcp-publisher login github` as `zz-plant`, then `mcp-publisher publish` from the repository root. The
registry refuses a version it already has, so bump `version` first.
`tests/lib/agent/agentDiscoveryParity.test.ts` checks their server URL and the tools the skill names.

## Start here: the state

The full brief answers "everything Whether says this week" in about 22KB (twice that over MCP, which
returns the object as text and as structured content), of which the part an agent acts on is under 2KB.
`GET /api/agent?view=state` is that part, in about 3KB, built by `lib/agentState.ts` from the same context
as the full brief:

| Field | What it is |
| --- | --- |
| `headline` | The state in one sentence, for an agent that only quotes. |
| `automation` | `{ ready, refusal }`: whether the data is live and current. **Check `ready` before acting without a person looking.** False for a saved copy, a record older than 10 days, or failed assembly; `refusal` says which. It says nothing about what the guidance is. This is `publishReadiness`, not `degraded`. |
| `freshness` | `fetchedAt`, `recordAgeDays`, `live`, `fallback`, `nextCallDue` (the next Monday 14:00 UTC publication; the call is current until then). |
| `conditions` / `confidence` | The weather word and its stable `key`; the published confidence (`HIGH`/`MED`/`LOW`, percent) — the same one the page, `/api/scores` and the CLI carry. Pages print it as the margin ("Clear of / Within reach of / Close to the line"); see the field-to-label table in `docs/developer/api-reference.md`. |
| `scores.tightness` / `scores.riskAppetite` | `value`, `meaning`, and against each line: `pause`, `resume` (each `{ line, distance, side, met }`; `met` on the pause line means the pause applies) and `change` (where the conditions themselves change). Then `previous`, `delta`, `perWeek` (the pace to hand a projection) and `moved` (what the delta is made of, signed, adding up to it). |
| `change` | `direction`, `regimeChanged`, `comparedWith` (the earlier reading, dated: the previous month-end snapshot, **not last week**), `days` and a `note` where part of `moved` is an input the earlier score never had. |
| `guidance` | `call`, `doNow`, `avoidNow`, `flipConditions`. |
| `use` / `links` | The use limits every guidance-carrying response carries; where to read more. |

Its shape is a zod schema (`agentStateSchema`) published as the `outputSchema` of the MCP tool `get_state`,
so a client can read the contract without making a call, and `tests/lib/agentState.test.ts` holds the numbers in
it to the page's own. It takes no cadence other than weekly (`?view=state&cadence=monthly` is a 400, not the
weekly state under another name) and cannot be combined with `format=jev`.

Spreadsheets read it too: [`=WHETHER(key, [score])`](../developer/spreadsheets/README.md) for Google Sheets
and a Power Query table for Excel. Each key names a field of this payload; `tests/app/api/spreadsheetFunction.test.ts`
runs the Apps Script file against the state the route builds, so renaming a field here fails that test.

## One confidence

`/api/agent`'s root `confidence` (`{ label, percent }`), the legacy `?tool=get_brief` answer and the RSS item
all carry the published confidence. `summary.confidence` and the prose sentence beside it on this route are
set to it too. They read the engine's own label (its confirmation gate, not a published fact) until
2026-09-29, and said MEDIUM on a week the page called High (`tests/lib/agent/agentConfidenceAgreement.test.ts`).
`/api/weekly`, `/api/monthly`, `/api/cadence` and `/api/summary-delta` carry it as well since 2026-10-06: the
summary builders read the published confidence themselves (`resolveSummaryConfidence`, handed the record
the reading came from). The archived summaries switch on their next regeneration.

## Why this approach

Based on the repo playbook (`mcp-and-skills-playbook.md`) and MCP guidance, the practical baseline is:

- keep the interface read-mostly,
- reuse existing summaries and provenance,
- provide structured outputs that map to explicit agent skills,
- avoid introducing parallel business logic.

The implementation therefore wraps existing report pipelines (`weekly/monthly/quarterly/yearly`) and the existing `agentHandoff` payload.

## Option A: HTTP interface

Route: `GET /api/agent?cadence=<weekly|monthly|quarterly|yearly>`

- Defaults to `weekly`.
- Returns summary copy, provenance, and `agentHandoff` (`payload` + `prompt`).
- The payload now includes `decision_rules`, `decision_delta`, and `flip_watch` so agents can explain what changed, what should change now, and what would flip the call without reconstructing their own regime logic.
- Returns HTTP 400 for invalid cadence values, and for an unknown `view` (`allowedViews`).
- `?week=<slug>` (e.g. `2026-w41`) answers that specific frozen week's published brief with its decisions, scores, and provenance. Returns HTTP 404 with `availableWeeks` if unknown.
- `?period=<slug>` (e.g. `2024-q1` or `2023`) answers that specific posture archive period. Returns HTTP 404 if unknown.
- `?view=state` answers the compact state above instead of the full brief (default view: `full`).
- `?view=changes&since=<week>` answers whether the published call changed since that week (`lib/agent/publishedChanges.ts`, tests in `tests/lib/agent/agentPublishedChanges.test.ts`). It reads the frozen weekly records, oldest first, and compares each week with the one published before it on two things only: the conditions (the regime), and each area's state against that week's own numeric lines (`areaStateAt`, the rule the brief's decision movement uses). Wording is never compared, because the records were reworded between weeks without the call changing. It returns `changed` (null with no `since`, or one before the first published week), a `summary` sentence, `weeks` with their `changes` and any `correction`, `unpublishedWeeks`, `correctedSince` (weeks the caller already saw whose record was corrected after the baseline was published), `awaitingThisWeek`, `overdue` (this week's brief was due Monday 14:00 UTC and is not published: check again daily, since `nextCallDue` is already next Monday), and `nextSince` to pass next time. This is the poll for a scheduled agent that should act only when the call changes. `get_state`'s `change` cannot do that, because it compares with the previous month-end rather than with the caller's last visit. A `since` that is not a week slug is a 400; so are `cadence` other than weekly, `format=jev`, and `week` or `period` with any view but `full` (they answer one frozen record and are read first, so they used to override the view silently). There is no push: no webhook, no stored subscriber.
- The payload's `confidence` is the published confidence; `decision_delta.compared_with` names the reading the changes are measured against.
- Includes read-only CORS headers for browser-based tool clients.
- Supports `OPTIONS /api/agent` preflight with `204`.
- Returns `publishReadiness` — the judgment the Monday Slack post and email refuse on
  (`lib/report/brief/briefPublishGuard.ts`). `degraded` is not a freshness signal; this is.
- `?format=jev` returns the week as a ready-to-send request for TypeSafe's Jev decision model
  (`typesafe/jev`, `lib/jev/jevHandoff.ts`): the agent payload's call as typed state with an empty
  `plan` slot, and eight questions about a plan against the call. The caller fills the plan and calls
  the model; Whether never receives it, which is why this is a format and not an endpoint that takes a
  plan. `automationReady` carries `publishReadiness`. Any other `format` is a 400.

  Optional `model=jev|clef|clef-flash|clef-omni` selects the request template (Jev remains
  the default). `input=audio|video` requires Omni and returns an empty media array for the
  caller to fill and send directly to Cloudflare; text is the default. See
  [decision models and advisory audits](../developer/decision-models.md) for transport,
  missing-evidence handling, media limits, and the brief/screenshot/evidence/evaluation commands.

  **Reader text is never sent to Jev (decided 2026-09-23).** Routing `/search` queries or recorded
  decisions through Jev was considered and declined. `/privacy` says the search payload has no field
  that could hold the query, and that everything but recorded decisions stays in the browser. A
  server-side Jev call on that text would make both statements false, and a third-party model reading it
  would need its own section there. The site's use of Jev stays where it is: the handoff format above,
  where the caller sends their own plan, and `audit:jev-copy`, which reads only the site's own copy
  (with Jev, or Cloudflare's Jev-compatible Clef models via `--model`). The audit's file
  modes are explicit local contributor workflows; they do not change this reader-data policy.

Machine-discovery routes:

- `GET /llms.txt` provides a plain-text integration guide for autonomous agents.
- `GET /.well-known/whether-agent.json` provides a machine-readable JSON manifest (endpoints, cadences, MCP tools).
- `GET /.well-known/api-catalog` is the RFC 9727 catalog: it points to `/openapi.json` (OpenAPI 3.1 for the HTTP reads) and `/api-docs`, and to the manifest for the MCP server. Served by `worker/index.ts` from `lib/agent/apiCatalog.ts`.
  It is served from `worker/index.ts`, not from a route under `app/` — vinext enumerates App Router
  files with Node's `glob`, where `*` skips a leading dot, so a route in a `.well-known` folder under `app/` is
  never registered and 404s. It did, in production, for as long as it existed. The manifest body
  lives in `lib/agentManifest.ts`; Invariant 10 in `tests/repoRules/architectureInvariants.test.ts` fails if
  any route file reappears under a dot-directory.
- `GET /.well-known/ai-catalog.json` is the AI Catalog (specVersion 1.0): the MCP server, by its
  card, and the HTTP reads, by `/openapi.json`. Every HTML response names it in a `Link: rel="ai-catalog"`
  header. `GET /api/mcp/server-card` is that card (SEP-2127): the registry name and description from
  `server.json`, the endpoint and the protocol versions, and no tools, which the specification leaves to
  `tools/list`. `GET /.well-known/agent-skills/index.json` (Agent Skills Discovery 0.2.0) names the
  plugin's skills, `hire-raise-spend` and `weekly-check`, each linked under `/skills/` with its SHA-256. All three are served by
  the Worker from `lib/agent/aiCatalog.ts`. After editing a skill, copy it to
  `public/skills/` and update its digest; `tests/lib/agent/aiCatalog.test.ts` fails until both match.
  Not published, because they would describe something the site does not have: OAuth metadata (there is
  no sign-in), an A2A agent card (no A2A endpoint) and a Web Bot Auth key directory (no request is signed).
- `GET /auth.md` answers "what does it take to sign in here" in one page: nothing, for every
  endpoint the agent surface advertises. The authenticated routes are named so an agent does
  not hunt for a login that does not exist. `/llms.txt`'s discovery section points at it
  (`tests/lib/agent/agentDiscoveryParity.test.ts` holds the list).
- robots.txt declares a Content-Signal line (`contentsignals.org`) in every crawler group:
  `search=yes, ai-input=yes, ai-train=yes`, the same on-record decision the named training
  crawlers carry. The rules live in `lib/seo/robotsTxt.ts` and render through
  `app/robots.txt/route.ts` — the line is not expressible in Next's `MetadataRoute.Robots`.
  Cloudflare's managed robots.txt (Bot Preference Sync) stays off: with every AI bot policy
  set to allow it publishes nothing, and set to block it would prepend Disallow rules for
  exactly the crawlers the groups below serve. Every group closes `/signals?`: the month
  archive and focus tabs link to each other, so crawlers walked thousands of URLs whose
  canonical is `/signals`.
- Markdown negotiation: `GET /` with `Accept: text/markdown` answers the Markdown brief
  (`/brief.md`) instead of HTML, and every HTML response carries `Link` headers naming the
  manifest, `/llms.txt` and `/brief.md` — the HTTP form of the alternates the root layout
  emits (`lib/runtime/agentResponse.ts`, applied in `worker/index.ts`).
- Every other page answers the same header with its own main content as Markdown, under its
  title, canonical address and description, and closing on the use constraint. It is converted
  from the HTML the page already sends (`lib/runtime/pageMarkdown.ts`), so a new page has it
  without being told and it can't say something the page doesn't. Navigation, forms and buttons
  are left out, and a drawing is its label. React streams the slower parts of a page after
  `</main>`; the converter puts them back, and `tests/lib/runtime/pageMarkdown.test.tsx` streams
  a page with the installed React so an upgrade that changes that format fails there.
- The manifest's path, the `start` pointers, the `endpoints` and the `views` are written once, in
  `lib/agent/discovery.ts`, and read by the manifest, `/llms.txt`, `/llms-full.txt`,
  `lib/seo/robotsTxt.ts`, the root layout's `<link rel="mcp-manifest">`, `/api-docs` and
  `/api/agent` itself.
  `tests/lib/agent/agentDiscoveryParity.test.ts` holds `/llms.txt` to the manifest's start pointers and endpoints,
  and every advertised endpoint to a route that serves it.

### Example

```bash
curl "http://localhost:3000/api/agent?cadence=weekly"
```

## Option B: local MCP interface (stdio)

Script entrypoint:

```bash
bun run mcp:whether
```

This starts the **same MCP server as `/api/mcp`** (`lib/mcp/server.ts`, built for either transport) over
stdio, with the same tools from the same definitions (`lib/agent/tools.ts`), plus one that only makes
sense on a local checkout:

- `pull_recent_site_info(cadence?, siteUrl?)`
  - fetches the latest `/api/agent` payload from the site so an agent can pull recent live context
- `get_agent_brief` still answers, as an alias of `get_brief`, for clients configured before the two
  servers were merged. It was one of five tools here (against twelve remote) under another server name
  (`whether-agent-interface`); both are now `whether` (`lib/mcp/serverIdentity.ts`).

What a client of the old local server will see differently: `get_recent_history` answers
`{ signal_key, history }` (it answered the bare history); `get_decision_rules` for one regime answers
`{ "DEFENSIVE": [...] }` (it answered the array); a refusal is a plain sentence in a result with `isError`
(it was JSON, `{ "error": ... }`) that lists what would have worked; a regime is accepted by key or by the
site's weather word in any case; and the server's name is `whether`, not `whether-agent-interface`.

### Example MCP client config (shape)

```json
{
  "mcpServers": {
    "whether": {
      "command": "bun",
      "args": ["run", "mcp:whether"]
    }
  }
}
```

## Option C: remote MCP endpoint

`https://whether.work/api/mcp` is an MCP streamable-HTTP server (JSON-RPC 2.0; `initialize`,
`ping`, `tools/list`, `tools/call`, `prompts/*`, `resources/*`; protocol revisions 2025-06-18 and 2025-03-26). No checkout, no
key. Transport: `lib/mcp/httpMcpServer.ts`, a fresh `lib/mcp/server.ts` per request; transport tests:
`tests/lib/mcp/mcpStreamableTransport.test.ts`.
A POST body over 4 MiB, the SDK's default limit, is refused with 413 and a JSON-RPC error
(code -32000), whether its `Content-Length` says so or the bytes arriving pass the limit.
The `initialize` result carries instructions that say where to start (`lib/mcp/serverIdentity.ts`).
They are prose and name fifteen of the eighteen tools by use; `get_signals`, `get_analog_playbook` and
`list_agent_skills` are left to `tools/list` on purpose, since none changes where an agent starts or
what it checks before acting. `tests/lib/agent/agentDiscoveryParity.test.ts` fails on a name the registry does not
serve, and on a tool added to the registry until the instructions name it or the test leaves it out.
They open with a lead paragraph that stands alone within 512 characters (what Whether answers, call
`get_state` first, quote the date and link the page, check `automation.ready`, not advice), because ChatGPT
asks servers to keep the first 512 self-contained; `tests/lib/mcp/mcpServerInstructions.test.ts` holds it there.
Connecting from claude.ai, the Claude desktop app and ChatGPT is in the README (Connect an agent).

Tools (all read-only, and annotated so: `readOnlyHint`, `idempotentHint`):

- `get_state` — **start here.** The compact state above; publishes an `outputSchema`.
- `get_brief` — the full brief for a cadence (about 22KB). Alias: `get_agent_brief`.
- `get_changes_since` — whether the published call changed since a week (`since`, e.g. `2026-w41`); the same answer as `/api/agent?view=changes` (below).
- `get_standup_line` — one line for a team's daily standup: whether guidance moved and what would change it.
- `get_decision_rules` — the bounded rules by regime. Keyed by regime, one key for one regime.
- `get_answer` — one decision answer's guidance, current standing and rules in force, by slug or natural-language question ("should I hire a second engineer?"); the answer pages are the same ones `/llms.txt` routes questions to. `leadAnswer` is the sentence the page prints under its question: this week's standing for the page's area, then `shortAnswer`, the page's rule for any week ("No, not this week: hiring is open until risk appetite falls below 44; it is 52. Freeze hiring when …"). On the three pages about when to raise it opens on the reader's runway instead, and the week comes after ("Raise now if you're down to 12 months of runway. …"). `attributionSnippet` quotes it. Both come from `buildAnswerLead` (`lib/answers/thisWeeksAnswer.ts`) through `buildAnswerObject`, and `tests/app/answers/answerLeadParity.test.tsx` holds the page and the tool to it in a week the area is open and one it is on hold. Titles, keywords and curated `askedAs` phrases in `content/answers/pages.json` match their declared page before weighted topic matching. A question no page answers is refused with where to go next: to `stress_test_plan` when it names a decision the stress test grades ("should we sign a three-year lease"), to the nearest answer, named as the nearest, when the stress test already sends that decision to one ("should I take venture debt"), and otherwise to the available answer titles and slugs (`routePlanText` in `lib/decisionShield.ts`). The refusal's `problems[].next` names the tool to call, for a caller that branches on fields.
- `get_context`, `get_projection` — history and projection for a regime; both default to today's reading. `get_context` counts **months** of month-end snapshots (`monthsActive`, `historicalAvgMonths`), through the `latestSnapshot` it names, because the record is monthly; it was `weeksActive` / `historicalAvgWeeks` over the same monthly series, so an agent told "8 weeks" was being told 8 months. A regime newer than the last month-end has `monthsActive` 0 and a `note` saying so.
- `get_comps`, `get_signals`, `get_recent_history` — SaaS multiples, data coverage, one signal's trailing window.
- `get_record` — the month-end record as the tables behind two charts (2026-12-01): every change in conditions with the score that crossed, whether it had advance warning and that score's distance from its line at the six month-ends either side (`/history`'s "Each change, 6 months either side"), and each score split by input across the record (`/trust?split-record=1`). `findings` are the sentences the pages print beside the charts, from the same models (`buildChangeAlignment`, `buildScoreCompositionHistory`), so an agent quotes the page. `detail: "months"` adds every month-end's scores and split (about 30KB). Counts of past months, never a forecast. Builder: `lib/agent/recordTables.ts`.
- `stress_test_plan`, `check_decision_staleness`, `lint_commitment`, `lint_sprint_goal`, `audit_sprint_retro`, `get_analog_playbook` — a plan, recorded decision, or sprint retro checked against today's conditions. `check_decision_staleness` compares a recorded decision's macro scores and optional company assumptions (`runwayFloorMonths`, `recordedMonthlyBurnUsd`, `paybackCapMonths`) against today's reading and current company figures, returning `RECONSIDER`, `WATCH`, or `STAND` with the assumptions that moved. A plan naming no decision the matrix has a row for (a price rise, money coming in, ad spend) comes back with `verdict: null` (`"not_graded"` from `lint_sprint_goal`), a `nextStep` and the `answer` that covers it, if one does; until 2026-11-03 it was graded as a hire. The first three also take `category`, to grade what the wording could not, and `cashUsd`, `monthlySpendUsd`, `monthlyRevenueUsd`, `runwayMonths` and `businessModel`, because an agent has no browser profile and every plan it sent was graded on conditions alone. `cashUsd: 0` is an answer: with spending above revenue, or revenue not given, a new cost is `DANGEROUS` in any conditions. Over the plain-GET shim those figures sit in the URL, which reaches the request logs; send them over MCP. Since 2026-11-25 a plan naming several commitments ("Pause 2 SDR reqs and allocate $80k to an annual Datadog commit while deferring SOC-2 to Q3") is read clause by clause (`segmentPlanClauses` / `parsePlanClauses` in `lib/planCommitment.ts`, `extractPlanCommitments` in `lib/decisionShield.ts`, all deterministic and offline). Every result from the first three carries `commitments`: one entry per clause with `text`, `direction` (`COMMIT` or `REDUCE` for a pause, deferral or cut), `category`, `action`, `verdict`, `headline`, `commitment` (amount, cadence, first-year cost and its basis), `headcountDelta` and `department`. A one-clause plan has one entry and grades exactly as before. In a plan of several, pauses and clauses with no rules carry `verdict: null` and add nothing to the cost; the top-level `verdict` is the harshest graded commitment's on conditions, then sized on `totalAnnualUsd`, the first-year cost of every graded commitment together; `commitment` is the largest of them, and `detectedCategory` / `detectedAction` name the clause behind the verdict. `category` fills in only a clause the wording names no row for. `audit_sprint_retro` audits each graded commitment as its own decision. Since 2026-12-23 `stress_test_plan` also takes `commitments` in place of `planText` (#1778): a caller reads a private document with its own model and sends only what it found, one entry per commitment (`category`, and optionally `direction`, `amountUsd`, `cadence`, `months`, `headcount`, `perPerson`, `department`, `reversible`, `replacement`). `replacement` marks hiring that only replaces people who left, which a held week allows; a plan sent as text says so in its words. Every graded plan also carries `heldArea`, `limit` (what to hold a plan to that goes ahead because it can be undone) and `whatWouldChange` (the terms, size or week that would move the verdict; null when it already fits). An entry has no field for the plan's wording, and an unknown field is refused, so the document never reaches Whether. It is graded by the same code as a sentence (`stressTestCommitments` and `stressTestDecisionPlan` share `gradeClauses`), and `text` on each result is a name Whether gives it ("Hiring, sales, 2 people"). A cut on its own is not graded here, where a one-clause sentence that cuts still is. Whether runs no model for this: an extraction on the server would need the plan's text.
- `get_company_filings`, `get_restructuring_index`, `get_counterevidence`, `audit_decision_trail`, `get_sector_overlay`, `evaluate_portfolio` — tracked SEC EDGAR company filings and Item 2.05 restructurings, the 50-company Tech Restructuring Heat Index, source-backed counterevidence to today's call, compliance-ready Decision Memory follow-up trail audits with SHA-256 digests, sector efficiency benchmarks (`b2b-saas`, `consumer`, `deeptech-ai`), and multi-company portfolio health matrices.
- `list_agent_skills` — the skill contract.

### Prompts and resources (2026-11-12)

Tools are for a model to call. Prompts and resources are for the person using the client, who sees
prompts as commands and resources as things to attach. Both are in `lib/mcp/promptsAndResources.ts`,
are served on both transports, and only run tools from the registry. A resource or prompt is
counted in `agent-tool` telemetry as the tool it ran. Tests: `tests/lib/mcp/mcpPromptsAndResources.test.ts`.

| Prompt | Arguments | Carries |
| --- | --- | --- |
| `check-plan` | `plan`, `runway_months` (optional) | `stress_test_plan`'s answer and the state |
| `answer-question` | `question` | `get_answer`'s answer, or its refusal |
| `should-we-hire`, `should-we-raise`, `should-we-cut-burn` | none | `get_answer`'s answer for one fixed answer page (`should-we-freeze-or-selectively-hire`, `should-startups-raise-capital-now`, `when-should-startups-cut-burn`), so a client can show it as one tap (2026-12-04) |
| `share-this-week` | none | `get_standup_line` and the state, for a note of four lines at most |
| `what-changed` | `since` (optional) | `get_changes_since`'s answer, or its refusal, and the state, for a weekly digest that ends on the `nextSince` to pass next time (2026-12-04) |

A prompt runs its tools before the model sees anything. The verdict and the lines arrive as data,
so the prompt works in a client that does not let the model call tools. Every prompt ends on the
same rules: quote the date, link the page, flag a reading that is not current, and presume no
team or board.

| Resource | Same answer as |
| --- | --- |
| `whether://state` | `get_state` |
| `whether://brief/weekly` | `get_brief` |
| `whether://weeks/{week}` (template; the newest eight are listed) | `get_brief` with `week` |

There are no subscriptions: the remote transport is stateless and has nowhere to hold one. A
client that wants to know when the call changes comes back at `freshness.nextCallDue`.

Client config (shape):

```json
{
  "mcpServers": {
    "whether": { "url": "https://whether.work/api/mcp" }
  }
}
```

### Results

`tools/call` answers `content[0].text` as **compact** JSON (no indentation: a quarter shorter) and the
same object as `structuredContent`, which is always an object (`get_decision_rules` for one regime used
to answer an array, which the SDK client rejects). A refusal or a failure is a result with `isError`
and plain words; it carries no `structuredContent`, which a client validating against an `outputSchema`
would reject. Only an unknown tool is a protocol error (`-32602`), and it lists the tools there are.

### Inputs

Every tool takes named arguments from `lib/agent/inputs.ts`, read by `lib/agent/registry.ts`, and refuses
what it cannot take with the values that would have worked:

- A **regime** is accepted by key (`SCARCITY`, `DEFENSIVE`, `VOLATILE`, `EXPANSION`) or by the word
  the site prints (`Freezing`, `Cloudy`, `Stormy`, `Sunny`), in any case, and answered on the key.
  `get_context` with `SUNNY` used to answer zero weeks and no history, as a success.
- An argument that is `null`, empty or whitespace is an argument not sent.
- A number may be sent as text, and zero is a value (`riskAppetite=0` was refused as missing).
- A cadence, lifecycle stage or signal key is matched in any case; an unknown one is refused rather than
  becoming weekly.
- An argument the tool does not take is **named**, not ignored: with defaults, `regim` would otherwise
  be a plausible answer to a question nobody asked.
- `get_context` and `get_projection` fill what is left out from today's reading, and their `inputs`
  says which of `given`, `today` or `assumed` each value was. A what-if (any score given) assumes 0
  pace rather than borrowing today's for other scores. `tightnessDelta`/`riskAppetiteDelta` are
  points **per week**; `get_state`'s `perWeek` is that number.
- `get_projection` steps the scores by their pace and asks the engine's own regime table
  (`classifyRegimeQuadrant`) where they land, so a score moving away from its line does not cross it,
  and it names the regime they would then be in. The scores decide, not the label: when they sit in
  another regime than the one given (a change waiting for confirmation, or a regime that does not match
  them) the result carries a `note`. It replaced a projection that divided the nearest line's distance
  by the fastest pace whichever way either score moved: on the Sep 25 read, with both scores deeper into
  the regime, it reported a crossing within a week. That function still drives the Slack "conditions could
  change soon" alert (§ below); see the spec, §6.9.

### From a browser

CORS is open on `/api/mcp` (`lib/agentApiCors.ts`): the preflight a JSON-RPC POST triggers is answered, and the reads and the transport carry `Access-Control-Allow-Origin: *`, as `/api/agent` always has. Before, a page could not call the remote server at all. `?tool=subscribe` stays closed (it sends an email): its preflight is unanswered, so a page's POST is never sent.

### In the reader's browser (WebMCP)

Every page offers the same tools to an AI agent working in the reader's browser, through the browser's
WebMCP API. `app/components/webMcpBridge.tsx`, in the root layout, starts it; `lib/agent/webMcp.ts` does it:
it asks `/api/mcp` for `tools/list`, registers each tool that only reads, and sends each call back to
`/api/mcp`. There is no second list to keep, and `?tool=subscribe` is not a tool, so it is never offered.

- It registers on `window.toolManager` (the draft of 2026-12-18) where there is one, and otherwise on
  `document.modelContext` with the flat shape Chrome takes. The API is still an origin trial in Chrome:
  a reader needs Chrome's experimental web platform flag, unless the site joins the trial and
  serves its token, which it does not.
- A browser without WebMCP gets no request and no object in its place. Until 2026-12-22 the page put its own
  object at `document.modelContext` and `window.modelContext` and never called `registerTool`, so no browser
  was offered a tool.
- WebMCP drops the message of a call that throws, so a refusal is an answer, `{ refused: "…" }`, and every
  `outputSchema` given to the browser allows it.

`tests/lib/agent/webMcpTools.test.ts` stands in for the browser in both shapes and answers from the real MCP server.

### Plain GET

Every tool also answers `GET /api/mcp?tool=<name>&<argument>=<value>` for an agent without an MCP client
(`tool=get_actions` lists them with their arguments and a working call). Four keep the answer shape they
had before the registry (`get_context` under `context`, `get_projection` under `projection`, `get_comps`,
`get_signals`); `get_brief` answers a summary (regime, action, confidence) and says so; any other tool
answers `{ ok, tool, result, use }`. An unknown tool, or a wrong argument, is a 400 with `available` or
`problems[].allowed`. It was a 200 with the brief.

### Measured

Each call over HTTP writes one `agent-tool` row: the tool, how it ended (`answered`, `not_graded`,
`refused`, `failed`) and a label from a closed set (`describeAgentToolCall`). The label is the answer's
slug, the decision category, or where a refusal pointed. Arguments are never written, so this says how
many questions were refused and not which ones; `/privacy` §2.5 says so. A call that reaches the GET
shim's own answer shape through `checkAgentToolArguments` is not counted. `bun run telemetry:agent-tools`
reads it. Stdio writes nothing.

### Adding a tool

Add one `defineTool` in `lib/agent/tools.ts`: name, description, a zod input shape, a `run`. A tool is
read-only (and annotated so) unless its definition passes `readOnly: false`. The mechanism under it, which
knows nothing about Whether, is `lib/agent/registry.ts`: the definition, the argument parsing and the
refusals, and the list and call paths. An input with a fixed set of values says how they read in a refusal
with `labelChoices` (the regime input lists `SCARCITY (Freezing)`), so the refusal builder names no
argument. The remote
server, the local one, the GET shim and its catalogue, `/.well-known/whether-agent.json` (`mcp.tools`),
`/llms.txt` and the `/api-docs` page pick it up. `tests/lib/agent/agentDiscoveryParity.test.ts` fails if a place
that names the tools is missing one, and requires this guide to name it.

## Skills contract alignment

The returned payload includes `skills` from `lib/agentSkills.ts`, so agent runtimes can:

- map expected outputs by skill id,
- preserve output order for deterministic downstream processing,
- keep prompting concise while maintaining structure.

Current app-level skills in the payload:

- `regime-summary`
- `decision-delta`
- `constraint-translation`
- `flip-watch`
- `pm-questions`

Each skill is written once in `lib/agentSkills.ts` together with its step in the briefing: the action
`pm_handoff.briefing_actions` lists and the numbered ask in `agentHandoff.prompt`. Both lists are read
from it, in the skills' order, so the three cannot drift apart (`tests/lib/agentHandoff.test.ts` pins the
words).

## Recommended usage pattern for agent builders

1. Call `get_state`. If `automation.ready` is false, say so and stop; the reading is a saved copy or too old to name this week.
2. Decide from `scores.*.pause` / `resume` / `change` and `guidance`; use `moved` and `change.comparedWith` when explaining why a number moved.
3. Call `get_brief` only for the wording, the record, or a cadence other than weekly; call `list_agent_skills` once per session (or cache by commit hash) when working from it.
4. Generate outputs in the order declared by `skills`, using `decision_delta` for “what changed / what changes now” and `flip_watch` for bounded reversal monitoring.
5. Keep provenance and source URLs attached in any user-facing response.

## Place in the revisable delegation loop

Whether holds the **act** step in the [STD-07 Revisable Delegation Record](https://ethotechnics.org/standards/std-07-revisable-delegation-record) loop. It turns changed conditions into weekly operating guidance, and the operator acts. It authorizes nothing and takes no action itself.

- **Export:** none since 2026-11-15, when `/api/decision-memory` was removed with the server-side decision ledger. [`/.well-known/whether-agent.json`](https://whether.work/.well-known/whether-agent.json) says so with `records: null` and declares no conformance level.
- **Siblings:** [Ambit](https://github.com/zz-plant/ambit) (capability and authorization), [Refract](https://github.com/refract-org/refract) (discrepancy), [NextConsensus](https://nextconsensus.com) (belief), [Ethotechnics](https://ethotechnics.org) (record shape and vocabulary).

## Production monitoring endpoints

- `GET /api/health` exposes monitor-friendly service status for synthetic probes.
  - Returns `200` for `ok` and `503` for `degraded`/`down`.
  - Includes treasury data freshness metadata (`fetchedAt`, `ageHours`, `staleAfterHours`).
- `scripts/prod-synthetic-smoke.mjs` runs baseline route + schema assertions against a deployed site.
  - Run manually with `bun run smoke:prod`, or from any external scheduler that can invoke repo commands.
