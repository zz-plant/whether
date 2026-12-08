# Whether

<p align="center">
  <img src="docs/assets/whether-badge.png" alt="Whether" width="180" />
</p>

<h3 align="center">Weekly operating guidance for startup leaders</h3>

<p align="center">
  The interest-rate and credit lines that pause or resume your hiring, spend and raise. Checked every Monday, with an email the day one is crossed. Whether is free.
</p>

<p align="center">
  <a href="https://whether.work"><img src="https://img.shields.io/website?url=https%3A%2F%2Fwhether.work&label=whether.work&up_message=live" alt="whether.work is live" /></a>
  <a href="#connect-an-agent"><img src="https://img.shields.io/badge/MCP-no%20key%20needed-4b5563" alt="MCP server, no key needed" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/zz-plant/whether" alt="MIT license" /></a>
  <a href="https://github.com/zz-plant/whether/commits/main"><img src="https://img.shields.io/github/last-commit/zz-plant/whether" alt="Last commit" /></a>
</p>

<p align="center">
  <a href="https://whether.work"><strong>This week's brief</strong></a> ·
  <a href="https://whether.work/share#subscribe-email">Monday email</a> ·
  <a href="#try-it">Try it in one command</a> ·
  <a href="#connect-an-agent">MCP &amp; agent API</a> ·
  <a href="docs/README.md">Documentation</a>
</p>

---

## Try it

This week's reading, with no key or account:

```bash
curl https://whether.work/brief.md
```

Shortened, for the week of Nov 2, 2026:

```markdown
# Whether Weekly Brief — 2026-11-02

> **Conditions:** Cloudy (money is available but pricey)

## This Week's Guidance

Conditions are tightening. Protect the revenue you already have, and hold off on new bets until money gets cheaper.

**Pause if:** Funding pressure is above 76 or risk appetite falls below 44. Funding pressure is 90 now.

**Restart when:** Funding pressure falls below 66 and risk appetite is above 54
```

To ask from an agent instead, add the MCP server. In Claude Code:

```bash
claude mcp add --transport http whether https://whether.work/api/mcp
```

[Cursor, VS Code, claude.ai and other clients](#connect-an-agent) use the same URL. For scripts, the same reading comes as about 3KB of JSON, with each score against its lines:

```bash
curl "https://whether.work/api/agent?view=state"
```

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/screens/weekly-brief-light.png" />
    <img src="docs/assets/screens/weekly-brief-dark.png" alt="The weekly brief at whether.work for the week of Nov 9, 2026: Freezing conditions, the week's guidance, and the two scores against their pause and restart lines" width="820" />
  </picture>
</p>

---

## How it works

Whether scores two things from public U.S. market data every Monday:

- **Funding pressure (0–100):** how hard it is for U.S. companies to raise and borrow money. Higher is worse.
- **Risk appetite (0–100):** how willing investors and buyers are to back new products, hires and growth. Higher is better.

Together the two scores place the week in one of four conditions: `Sunny`, `Cloudy`, `Stormy` or `Freezing`. Interest rates, the yield curve, the pace of rate rises, stock-market volatility and the Chicago Fed financial conditions index move the scores, because the record holds each of them at every month-end since 2012. Inflation, labor, the high-yield credit spread and startup-market inputs are shown beside them and move nothing.

Each decision area gets an action for this week, a **pause line** that holds it back and a **restart line**, set apart from the pause line so one noisy week cannot undo the decision. Three rows from the brief for the week of Nov 9, 2026, in Freezing conditions:

| Area | This week | Pause line | Restart line |
| :--- | :--- | :--- | :--- |
| **Hiring** | Only replace people who leave, and hire for roles you can't deliver without | Funding pressure &gt; 76 or risk appetite &lt; 44 | Funding pressure &lt; 66 and risk appetite &gt; 54 |
| **Spending** | Before you approve any optional spend, work out how long it takes to pay back | Funding pressure &gt; 76 | Funding pressure &lt; 66 and the payback figures still hold |
| **Fundraising** | If you're planning to raise, get your materials ready now so you decide when to go out | Funding pressure &gt; 76 or risk appetite &lt; 44 | Funding pressure &lt; 66 and risk appetite &gt; 54 |

The live brief at `/` fits the actions to a company's stage and cash runway. Every number traces to its formula and source on `/trust`.

---

## How the record holds up

The engine behind the live brief has scored every month-end since 2012. Weekly briefs began in 2026, so the earlier months are a reconstruction, not guidance anyone read at the time. Through Sep 2026:

| Measure | Result |
| :--- | :--- |
| Conditions the same a month later | 169 of 176 comparisons (96%) |
| Changes in conditions, last 60 months | 5 |
| Of those, warned a month ahead | 2 of 5 |
| Of those, changed back within a month | 0 |

Predicting "no change" every month would also score 96%, so that figure shows how rarely conditions move, not foresight. The record grades conditions, not companies: it cannot show that following the lines improved any company's results. [`/history`](https://whether.work/history) lists each change, and [the calibration study](https://whether.work/history#confidence-record) has the study behind the 96%.

---

## The product

| | |
| :--- | :--- |
| <img src="docs/assets/screens/decide.png" alt="The Plan page: this week's rule for each area, with its pause and restart lines" /> | <img src="docs/assets/screens/why-it-changed.png" alt="Why it changed: each signal since the last reading, against its lines" /> |
| **Plan** (`/operate`): this week's rule for each area, the work to stop and start, and a runway planner. | **Why it changed** (`/signals`): each reading since the last brief, measured against the lines it governs. |
| <img src="docs/assets/screens/trust.png" alt="How much to trust this week: the scores built step by step from public data" /> | <img src="docs/assets/screens/record.png" alt="History: conditions by month since 2012 and every published weekly brief" /> |
| **Trust** (`/trust`): how each score is built, where each feed comes from and when it last updated. | **History** (`/history`): conditions by month since 2012, every published brief, and how past readings held up. |
| <img src="docs/assets/screens/share.png" alt="Share: this week's guidance as a Slack post, email, slide, ticket or investor update" /> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/assets/screens/weekly-brief-mobile-light.png" /><img src="docs/assets/screens/weekly-brief-mobile-dark.png" alt="The weekly brief on a phone" width="260" /></picture> |
| **Share** (`/share`): the week's guidance as a Slack post, email, meeting slide, ticket or investor update. | **On a phone:** the same brief at 430px. |

Captured from whether.work on Nov 17, 2026. [docs/assets/README.md](docs/assets/README.md) says how to recapture them.

---

## Other ways to use it

### Connect an agent

In Claude Code, the plugin adds the connector and a skill that tells Claude when this week's guidance
applies (hiring, raising, burn, runway, a board update):

```bash
claude plugin install whether --marketplace zz-plant/whether
```

The connector alone:

```bash
claude mcp add --transport http whether https://whether.work/api/mcp
```

In claude.ai or the Claude desktop app: **Customize → Connectors → Add custom connector**, paste
`https://whether.work/api/mcp`, and choose no sign-in. Then ask "should we hire this quarter?" and Claude calls `get_state`.
(The desktop app's `claude_desktop_config.json` only starts local servers; a remote address goes through Connectors.)

In ChatGPT on the web, on a plan that allows custom MCP servers: **Plugins → + → Add custom MCP server**, paste the same
address, choose **No authentication**, create it, install it, then type `@` in a chat and pick Whether. Every Whether tool only
reads, and is marked read-only, so ChatGPT runs them without asking you to confirm each call.

In Cursor or VS Code, one click: [Add to Cursor](https://cursor.com/install-mcp?name=whether&config=eyJ1cmwiOiJodHRwczovL3doZXRoZXIud29yay9hcGkvbWNwIn0%3D) · [Add to VS Code](https://vscode.dev/redirect/mcp/install?name=whether&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fwhether.work%2Fapi%2Fmcp%22%7D)

Any other MCP client takes the same URL:

```json
{
  "mcpServers": {
    "whether": {
      "url": "https://whether.work/api/mcp"
    }
  }
}
```

Or run the server locally over stdio with `bun run mcp:whether`. Agents should call `get_state` first. The tools, the manifest at [`/.well-known/whether-agent.json`](https://whether.work/.well-known/whether-agent.json) and [`/llms.txt`](https://whether.work/llms.txt) are all generated from `lib/agent/tools.ts`; [docs/agents/agent-interface.md](docs/agents/agent-interface.md) covers the rest.

The REST endpoints, their parameters and the ones that need a header are in [docs/developer/api-reference.md](docs/developer/api-reference.md); [whether.work/api-docs](https://whether.work/api-docs) is the public version.

### Use the CLI

From a clone, after `bun install`:

```bash
bun run cli:whether -- status --api-base-url https://whether.work
bun run cli:whether -- brief slack --api-base-url https://whether.work
bun run cli:whether -- watch --changes-only --api-base-url https://whether.work
```

`status` prints this week's conditions and guidance, `brief slack` prints the Slack post, and `watch` refreshes until a score moves. Leave out `--api-base-url` to read a local dev server. [docs/cli-command-reference.md](docs/cli-command-reference.md) lists every command.

### Embed in Notion / Coda

Paste this address into a Notion `/embed` block, a Coda embed, or any page that takes an iframe:

```text
https://whether.work/embed/call-strip
```

The frame shows the conditions, the guidance, each area's action with the line that would change it, the line where conditions change, and the reading's date, with a link out to the weekly brief. It reads the brief each time the doc opens, so a recurring agenda never carries last Monday's screenshot. Add `?theme=light` or `?theme=dark` to match the doc; without it the frame follows the reader's device setting.

Pasting `https://whether.work/` itself also works in editors that read oEmbed (Notion through Iframely, among others): [`/api/oembed`](https://whether.work/api/oembed?url=https://whether.work/&format=json) answers for `/`, `/share` and the embed with the same frame. Elsewhere, an iframe works:

```html
<iframe src="https://whether.work/embed/call-strip" width="640" height="720" style="border:0;max-width:100%" title="Whether: this week's guidance"></iframe>
```

### Run locally

```bash
git clone https://github.com/zz-plant/whether.git
cd whether
bun install
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Without network access the brief falls back to the snapshots in `data/` and says so.

---

## Under the hood

- **One registry, every agent surface.** Each tool is defined once in `lib/agent/tools.ts`. The HTTP and stdio MCP servers, the plain-GET shim, the manifest and `/llms.txt` all read from it, and `tests/agentDiscoveryParity.test.ts` fails if any of them drifts.
- **An engine that reads no data and writes no words.** `lib/regimeEngineScoring.ts` turns inputs into codes. Every sentence a reader sees comes from `lib/report/`, and an architecture test rejects any engine import of copy, React or data files. A change to scoring bumps `ENGINE_VERSION`.
- **Fallback that says so.** If a feed fails or goes stale, the brief draws from the snapshots in `data/` and labels the reading with its date and the reason.
- **A record you can audit.** Conditions are scored at every month-end since 2012 by the same engine the live brief runs, so a past reading can be checked against what followed.
- **Fast, strict gates.** The 4,300+ tests run in about 35 seconds on Bun. The pre-push gate rejects new `as` casts, new lint suppressions and exports with no caller.

---

## Development

| Command | What it runs | Time |
| :--- | :--- | :--- |
| `bun run dev` | Dev server with hot reload (Vinext on Cloudflare Workers) | — |
| `bun run test <path>` | One test file | ~0.2s |
| `bun run test` | The full suite, 4,300+ tests | ~35s |
| `bun run typecheck` | TypeScript 7 (native) | ~5s |
| `bun run lint` | oxlint, warnings denied | ~1s |
| `bun run build` | The production Worker bundle | — |
| `bun run check` | Lint, types, tests, assets, audit and landmark checks, concurrently | ~50s |

`check` also runs on `git push` through `.husky/pre-push`, and that hook is the gate: the GitHub workflows run only by hand. [docs/agents/toolchain.md](docs/agents/toolchain.md) lists every command and what each costs; [AGENTS.md](AGENTS.md) holds the rules a change has to meet.

---

## Codebase map

```
whether/
├── app/                  # Routes and UI
│   ├── page.tsx          # The weekly brief
│   ├── operate/          # Plan: rules per area, runway planner, scenarios
│   ├── signals/          # Why it changed: the evidence behind the scores
│   ├── trust/            # Sources, freshness and formulas
│   ├── history/          # The record: conditions by month, published briefs
│   ├── share/            # Every copy, file and image format of the brief
│   └── api/              # JSON API, MCP server, images and cron handlers
├── lib/
│   ├── regimeEngine.ts   # Scores the week and names its condition
│   ├── macroSnapshot.ts  # Treasury and FRED ingestion, with fallback
│   ├── report/           # Brief assembly and every reader-facing sentence
│   ├── export/           # Slack, email, slide, deck and investor-update builders
│   ├── alert/            # Alerts between Mondays, by email and Slack
│   └── agent/            # The tools every agent surface reads
├── data/                 # Fallback snapshots
├── docs/                 # Product specs, editorial rules and agent guides
└── tests/                # The suite
```

---

## Documentation

- [docs/README.md](docs/README.md): the documentation hub, routed by task
- [docs/use-cases/operator-playbooks.md](docs/use-cases/operator-playbooks.md): workflows by role
- [docs/editorial-guardrails.md](docs/editorial-guardrails.md): vocabulary, decision contracts and tone
- [docs/one-screen-weekly-brief-spec.md](docs/one-screen-weekly-brief-spec.md): the weekly brief's specification
- [docs/developer/quickstart.md](docs/developer/quickstart.md): integrating with the API
- [docs/agents/agent-interface.md](docs/agents/agent-interface.md): the MCP and HTTP interface, and how saved decisions export as records
- [ROADMAP.md](ROADMAP.md): what has shipped and what is next
- [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md): how changes are made here
