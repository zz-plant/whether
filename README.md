# Whether

Weekly operating guidance for startup leaders. Every Monday, Whether reads public U.S. interest-rate and
credit data and says whether to push or hold back on hiring, spending and fundraising, with the exact
lines that would change that advice. It is free at [whether.work](https://whether.work), with a weekly email
and an MCP server for AI agents.

[![whether.work is live](https://img.shields.io/website?url=https%3A%2F%2Fwhether.work&label=whether.work&up_message=live)](https://whether.work)
[![MCP server, no key needed](https://img.shields.io/badge/MCP-no%20key%20needed-4b5563)](#connect-an-agent)
[![MIT license](https://img.shields.io/github/license/zz-plant/whether)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/screens/weekly-brief-light.png" />
  <img src="docs/assets/screens/weekly-brief-dark.png" alt="The weekly brief at whether.work for the week of Nov 9, 2026: Freezing conditions, the week's guidance, and the two scores against their pause and restart lines" width="820" />
</picture>

## Contents

- [Use it](#use-it)
- [How it works](#how-it-works)
- [Run it locally](#run-it-locally)
- [Common commands](#common-commands)
- [Project layout](#project-layout)
- [Deployment](#deployment)
- [Connect an agent](#connect-an-agent)
- [Other ways to use it](#other-ways-to-use-it)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Use it

Nothing to install and no account needed:

| Want | Do this |
| :--- | :--- |
| Read this week's brief | Open [whether.work](https://whether.work) |
| Get it every Monday | [Subscribe to the email](https://whether.work/share#subscribe-email) |
| Read it in a terminal | `curl https://whether.work/brief.md` |
| Read it as JSON (about 3KB) | `curl "https://whether.work/api/agent?view=state"` |
| Ask an AI agent | `claude mcp add --transport http whether https://whether.work/api/mcp` (other apps: [Connect an agent](#connect-an-agent)) |

## How it works

Each Monday, Whether computes two scores from public U.S. market data:

- **Funding pressure (0–100):** how hard it is for companies to raise and borrow money. Higher is worse.
- **Risk appetite (0–100):** how willing investors and buyers are to back new products, hires and growth. Higher is better.

The two scores put the week in one of four conditions: **Sunny**, **Cloudy**, **Stormy** or **Freezing**.
The inputs are interest rates, the yield curve, how fast rates are rising, stock-market volatility and the
Chicago Fed financial conditions index.

For each area (hiring, spending, fundraising) the brief gives an action for this week, a **pause line**
that would hold it back, and a separate **restart line**. The gap between the two lines means one noisy week
can't flip the decision back and forth. From the brief for the week of Nov 9, 2026 (Freezing):

| Area | This week | Pause if | Restart when |
| :--- | :--- | :--- | :--- |
| Hiring | Only replace people who leave, and hire for roles you can't deliver without | Funding pressure above 76 or risk appetite below 44 | Funding pressure below 66 and risk appetite above 54 |
| Spending | Before approving optional spend, work out how long it takes to pay back | Funding pressure above 76 | Funding pressure below 66 and the payback figures still hold |
| Fundraising | If you plan to raise, get materials ready now so you choose when to go out | Funding pressure above 76 or risk appetite below 44 | Funding pressure below 66 and risk appetite above 54 |

The live brief adjusts these actions to a company's stage and cash runway. Every number is traced to its
formula and data source on [whether.work/trust](https://whether.work/trust).

The same scoring has been run back over every month-end since 2012. Weekly briefs started in 2026, so
earlier months are a reconstruction, not advice anyone read at the time. [whether.work/history](https://whether.work/history)
lists every change in conditions and how each held up.

<details>
<summary>More screenshots</summary>

| | |
| :--- | :--- |
| <img src="docs/assets/screens/decide.png" alt="The Plan page: this week's rule for each area, with its pause and restart lines" /> | <img src="docs/assets/screens/why-it-changed.png" alt="Why it changed: each signal since the last reading, against its lines" /> |
| **Plan** (`/operate`): this week's rule for each area, what to stop and start, and a runway planner. | **Why it changed** (`/signals`): each reading since the last brief, against the lines it controls. |
| <img src="docs/assets/screens/trust.png" alt="How much to trust this week: the scores built step by step from public data" /> | <img src="docs/assets/screens/record.png" alt="History: conditions by month since 2012 and every published weekly brief" /> |
| **Trust** (`/trust`): how each score is built, where each data feed comes from and when it last updated. | **History** (`/history`): conditions by month since 2012, every published brief, and how past readings held up. |
| <img src="docs/assets/screens/share.png" alt="Share: this week's guidance as a Slack post, email, slide, ticket or investor update" /> | <picture><source media="(prefers-color-scheme: light)" srcset="docs/assets/screens/weekly-brief-mobile-light.png" /><img src="docs/assets/screens/weekly-brief-mobile-dark.png" alt="The weekly brief on a phone" width="260" /></picture> |
| **Share** (`/share`): the week's guidance as a Slack post, email, meeting slide, ticket or investor update. | **On a phone:** the same brief at 430px wide. |

Captured from whether.work on Nov 17, 2026. [docs/assets/README.md](docs/assets/README.md) explains how to recapture them.

</details>

## Run it locally

**Prerequisites:** [Bun](https://bun.sh) 1.3.14 or later and Node.js 22.18 or later. If you use
[mise](https://mise.jdx.dev), `mise install` sets up both.

```bash
git clone https://github.com/zz-plant/whether.git
cd whether
bun install
bun run dev
```

Then open [http://localhost:3000](http://localhost:3000).

No environment variables or accounts are needed to run it. If the live data feeds can't be reached, the
brief uses the saved data in `data/` and labels the reading with its date. `.env.example` lists the
optional settings (API keys, Slack, deploy credentials).

## Common commands

| Command | What it does |
| :--- | :--- |
| `bun run dev` | Start the dev server at http://localhost:3000 with hot reload |
| `bun run test` | Run the full test suite |
| `bun run test tests/homeBriefModel.test.ts` | Run one test file |
| `bun run verify` | Lint, type-check and run only the tests affected by your uncommitted changes (fast) |
| `bun run lint` | Lint with oxlint |
| `bun run typecheck` | Type-check with TypeScript |
| `bun run build` | Build the production bundle |
| `bun run check` | Everything above plus asset, security and page checks. Run before you open a PR |

Use `bun run test`, not bare `bun test`: the wrapper sets a clean environment so results don't depend on
your shell. Tests run offline.

`git push` runs the same checks as `bun run check` (minus the network-dependent security audit) through a
Git hook, so a push fails if a check fails. GitHub Actions only run when started by hand.

[docs/agents/toolchain.md](docs/agents/toolchain.md) lists every script and what it costs.

## Project layout

```text
whether/
├── app/              # Pages, UI and API routes (the weekly brief is app/page.tsx)
│   └── api/          # JSON API, MCP server, images and scheduled-job handlers
├── lib/
│   ├── regimeEngine.ts   # Turns the data into the two scores and the week's condition
│   ├── macroSnapshot.ts  # Fetches Treasury and FRED data, with fallback
│   ├── report/           # Builds the brief and holds every sentence readers see
│   ├── export/           # Slack, email, slide and investor-update formats
│   ├── alert/            # Mid-week alerts by email and Slack
│   └── agent/            # Tool definitions shared by the MCP server, API and /llms.txt
├── worker/           # Cloudflare Worker entry point and scheduled jobs
├── data/             # Saved data used when live feeds fail
├── scripts/          # CLI, MCP server, checks and maintenance scripts
├── tests/            # Test suite
└── docs/             # Specs, guides and runbooks (start at docs/README.md)
```

The site is a Next.js-style app built with [vinext](https://github.com/cloudflare/vinext) and run as a
single Cloudflare Worker. [docs/architecture.md](docs/architecture.md) covers how the pieces fit.

## Deployment

Production runs on Cloudflare Workers. Cloudflare Workers Builds deploys `main` automatically, about
two minutes after a merge, and only if `bun run check:vinext` (the deploy checks) passes. Nothing in
GitHub Actions deploys.

To deploy by hand from your machine, sign in once with `npx cf auth login`, then run `bun run deploy`.
Configuration is in `cloudflare.config.ts`. Secrets, previews and troubleshooting are in
[docs/cloudflare-deployment-runbook.md](docs/cloudflare-deployment-runbook.md).

## Connect an agent

Whether's MCP server is at `https://whether.work/api/mcp`. It needs no key or sign-in, and every tool
only reads. Agents should call `get_state` first.

- **Claude Code:** `claude mcp add --transport http whether https://whether.work/api/mcp`. Or install the
  plugin, which adds the server plus a skill telling Claude when this week's guidance applies (hiring,
  raising, burn, runway, a board update): `claude plugin install whether --marketplace zz-plant/whether`
- **claude.ai or the Claude desktop app:** Customize → Connectors → Add custom connector, paste the URL,
  and choose no sign-in. (The desktop app's `claude_desktop_config.json` only starts local servers, so use
  Connectors for this one.)
- **ChatGPT (web, on a plan that allows custom MCP servers):** Plugins → + → Add custom MCP server, paste
  the URL, choose No authentication, create and install it, then type `@` in a chat and pick Whether.
  Because the tools are marked read-only, ChatGPT doesn't ask you to confirm each call.
- **Cursor or VS Code:** [Add to Cursor](https://cursor.com/install-mcp?name=whether&config=eyJ1cmwiOiJodHRwczovL3doZXRoZXIud29yay9hcGkvbWNwIn0%3D) · [Add to VS Code](https://vscode.dev/redirect/mcp/install?name=whether&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fwhether.work%2Fapi%2Fmcp%22%7D)
- **Any other MCP client:**

  ```json
  {
    "mcpServers": {
      "whether": { "url": "https://whether.work/api/mcp" }
    }
  }
  ```

- **Locally over stdio:** `bun run mcp:whether` from a clone.

Then ask something like "should we hire this quarter?". The tool list, the manifest at
[/.well-known/whether-agent.json](https://whether.work/.well-known/whether-agent.json) and
[/llms.txt](https://whether.work/llms.txt) are all generated from `lib/agent/tools.ts`.
[docs/agents/agent-interface.md](docs/agents/agent-interface.md) has the details, and
[docs/developer/api-reference.md](docs/developer/api-reference.md) covers the REST endpoints
(public version: [whether.work/api-docs](https://whether.work/api-docs)).

## Other ways to use it

**Command line.** From a clone, after `bun install`:

```bash
bun run cli:whether -- status --api-base-url https://whether.work          # this week's conditions and guidance
bun run cli:whether -- brief slack --api-base-url https://whether.work     # the week's Slack post
bun run cli:whether -- watch --changes-only --api-base-url https://whether.work  # wait until a score moves
```

Leave out `--api-base-url` to read your local dev server instead. All commands:
[docs/cli-command-reference.md](docs/cli-command-reference.md).

**Embed in Notion, Coda or any page.** Paste `https://whether.work/embed/call-strip` into a Notion
`/embed` block or a Coda embed. It shows the current conditions, each area's action and the line that would
change it, and it refreshes each time the doc opens. Add `?theme=light` or `?theme=dark` to match the doc.
Elsewhere, use an iframe:

```html
<iframe src="https://whether.work/embed/call-strip" width="640" height="720" style="border:0;max-width:100%" title="Whether: this week's guidance"></iframe>
```

Editors that read oEmbed (Notion through Iframely, among others) also accept a plain `https://whether.work/`
link.

## Documentation

- [docs/README.md](docs/README.md): index of all docs, sorted by what you're trying to do
- [docs/architecture.md](docs/architecture.md): modules and data flow
- [docs/developer/quickstart.md](docs/developer/quickstart.md): building on the API
- [docs/one-screen-weekly-brief-spec.md](docs/one-screen-weekly-brief-spec.md): what the weekly brief must show
- [docs/editorial-guardrails.md](docs/editorial-guardrails.md): wording and tone rules
- [docs/use-cases/operator-playbooks.md](docs/use-cases/operator-playbooks.md): workflows by role

## Contributing

Whether is in maintenance mode: it is kept running and fixed when something breaks, but new features
aren't being added. Bug fixes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow;
AI agents should read [AGENTS.md](AGENTS.md). Report security issues as described in
[SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
