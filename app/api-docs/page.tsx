import { Fragment } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ContentPageShell } from "../components/ui/contentPageShell";
import { JsonLdScript } from "../components/jsonLdScript";
import { WHETHER_AGENT_MANIFEST_PATH } from "../../lib/agent/discovery";
import { describeAgentTools } from "../../lib/agent/tools";
import { siteUrl } from "../../lib/siteUrl";
import { embedSnippet } from "../../lib/export/embedSnippet";
import { buildApiDocsStructuredData } from "../../lib/seo/pageStructuredData";
import { buildPageMetadata } from "../../lib/seo";
import { publisherContactPath } from "../../lib/publisher";

/* Through the shared builder, for the reason /share records: without its own
   `openGraph` this page previewed as the homepage when its link was shared. */
export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "API and agent tools",
    description: "The weekly brief, the monthly record, SaaS multiples and the decision rules, programmatically: an MCP server, REST endpoints, a CLI and an embeddable widget.",
    path: "/api-docs",
    imageAlt: "Whether API and agent tools",
  }),
  robots: { index: true, follow: true },
};

type EndpointProps = {
  signature: string;
  children: React.ReactNode;
  tryHref?: string;
  tryLabel?: string;
  tryAriaLabel?: string;
};

function Endpoint({ signature, children, tryHref, tryLabel, tryAriaLabel }: EndpointProps) {
  return (
    <div className="weather-surface px-4 py-3 space-y-1">
      <code className="block text-fluid-sm font-semibold text-slate-100">{signature}</code>
      <p className="text-fluid-sm text-slate-300">{children}</p>
      {tryHref ? (
        <a
          href={tryHref}
          /* Twenty links read "Try it": the endpoint tells them apart out of context. An
             18px line on its own at the foot of the card; `weather-hit` takes the tap area
             to 44px without moving it. */
          aria-label={tryAriaLabel ?? `${tryLabel}: ${signature}`}
          className="weather-hit inline-flex text-fluid-nano text-sky-200 underline decoration-sky-600"
        >
          {tryLabel} →
        </a>
      ) : null}
    </div>
  );
}

const mcpClientConfig = `{
  "mcpServers": {
    "whether": {
      "url": "${siteUrl}/api/mcp"
    }
  }
}`;

/*
 * One click from this page to a connected client. Each editor publishes an
 * install link that opens it with the server filled in and asks the reader to
 * confirm; Claude Code takes one command. The config is the same address the
 * JSON above names, so a reader who prefers to paste loses nothing.
 */
const mcpUrl = `${siteUrl}/api/mcp`;
const cursorInstallHref = `cursor://anysphere.cursor-deeplink/mcp/install?${new URLSearchParams({
  name: "whether",
  config: btoa(JSON.stringify({ url: mcpUrl })),
}).toString()}`;
const vscodeInstallHref = `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "whether", type: "http", url: mcpUrl }))}`;
const claudeCodeCommand = `claude mcp add --transport http whether ${mcpUrl}`;


export default function ApiDocsPage() {
  // Named from the definitions the servers run, so a tool cannot be served and missing from this page.
  const toolNames = describeAgentTools("http").map((tool) => tool.name);
  return (
    <ContentPageShell measure="content">
      <JsonLdScript data={buildApiDocsStructuredData()} />
      <article className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-fluid-2xl font-semibold text-slate-100">API and agent tools</h1>
          <p className="text-fluid-base text-slate-300">
            Free, no-auth access to this week&apos;s guidance, scores, and pause/restart lines via MCP, REST, CLI, or an embeddable widget.
          </p>
        </header>

        <section id="mcp" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="type-section">Connect Claude, Cursor and AI agents (MCP)</h2>
            <span className="text-fluid-nano font-mono text-emerald-400">Streamable HTTP • No auth required</span>
          </div>
          <p className="text-xs text-slate-300">
            Connect any MCP client to <span className="font-semibold text-slate-100">{siteUrl}/api/mcp</span> so your model can query current guidance, score margins, and scenarios directly.
          </p>
          <div className="flex flex-wrap items-center gap-2" aria-label="Install the MCP server">
            <a href={cursorInstallHref} className="weather-button inline-flex items-center text-fluid-sm">
              Add to Cursor
            </a>
            <a href={vscodeInstallHref} className="weather-button inline-flex items-center text-fluid-sm">
              Add to VS Code
            </a>
          </div>
          <div className="space-y-1.5">
            <p className="text-fluid-nano text-slate-400">Claude Code:</p>
            <pre className="overflow-x-auto rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
              {claudeCodeCommand}
            </pre>
            <p className="text-fluid-nano text-slate-400">
              Claude (web or desktop app): Customize → Connectors → Add custom connector, paste the address above, no sign-in.
            </p>
            <p className="text-fluid-nano text-slate-400">
              ChatGPT (web, on plans that allow custom MCP servers): Plugins → + → Add custom MCP server, paste the address above,
              choose No authentication, then pick Whether with @ in a chat.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-fluid-nano text-slate-400">
              <span>Cursor Settings → MCP, or any client that takes a server address in its config:</span>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
              {mcpClientConfig}
            </pre>
          </div>
          <p className="text-xs text-slate-300">
            Start with <span className="font-mono text-slate-100">get_state</span> (conditions, margin, freshness, scores, guidance). Read-only tools:{" "}
            {toolNames.map((name, index) => (
              <Fragment key={name}>
                {index > 0 ? ", " : ""}
                <span className="font-mono text-slate-100">{name}</span>
              </Fragment>
            ))}
            . Local/CI stdio: <span className="font-mono text-slate-100">bun run mcp:whether</span>.
          </p>
          <p className="text-xs text-slate-300">
            Conditions accept Freezing, Cloudy, Stormy, or Sunny (case-insensitive); invalid arguments return the allowed values.
          </p>
          <div className="space-y-1.5">
            <p className="text-fluid-nano text-slate-400">Once it is connected, try asking:</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
              <li>Should we hire two more engineers this quarter, or wait?</li>
              <li>Is it a good time to raise our Series A?</li>
              <li>We have 14 months of runway. Does signing a three-year office lease hold up?</li>
            </ul>
          </div>
          <p className="text-xs text-slate-300">
            The server only reads, needs no account and keeps none of the questions, plans or figures sent to it; the{" "}
            <Link href="/privacy" className="text-sky-300 underline-offset-2 hover:underline">
              privacy page
            </Link>{" "}
            lists what it does keep. Questions and problems go through the{" "}
            <Link href={publisherContactPath} className="text-sky-300 underline-offset-2 hover:underline">
              contact page
            </Link>
            .
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="type-section">MCP tools over plain HTTP</h2>
          <p className="text-xs text-slate-300">
            Every MCP tool also answers a plain GET, for agents without an MCP client.
          </p>
          <div className="space-y-3">
            <Endpoint
              signature="GET /api/mcp?tool=get_actions"
              tryHref="/api/mcp?tool=get_actions"
              tryLabel="Try it"
            >
              Discovery. Lists every available tool with its parameters.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_brief">
              A summary: current conditions, action, room before a change (the <code className="font-mono">confidence</code> field), record date. Optional weekly, monthly, quarterly or
              yearly view. The MCP tool of the same name returns the full brief.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_context&amp;regime=DEFENSIVE">
              How long these conditions have held, how long they have lasted on average, and what usually comes next. With no
              conditions given it uses today&apos;s.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_projection&amp;regime=DEFENSIVE&amp;tightness=74&amp;riskAppetite=32">
              Weeks until a score crosses its change line at a pace you give, or, with no arguments, at today&apos;s scores and pace.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_signals">
              Coverage map of which months have signal history available.
            </Endpoint>
          </div>
          {/* get_state and get_comps had entries here too (until 2026-11-11): the first
              is /api/agent?view=state below, the second /api/comps. */}
          <p className="text-xs text-slate-300">
            The rest take the same form; <code className="font-mono">get_actions</code> lists each with its
            arguments and a call that works.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="type-section">For developers</h2>
          <div className="space-y-3">
            <Endpoint
              signature={`GET ${WHETHER_AGENT_MANIFEST_PATH}`}
              tryHref={WHETHER_AGENT_MANIFEST_PATH}
              tryLabel="Try it"
            >
              Discovery manifest. Where an agent starts, the agent endpoints and MCP tools, the
              supported cadences, and the revisable-delegation conformance level with the
              third-party verifier that can check it. Start here if you are wiring up an agent.
            </Endpoint>
            <Endpoint
              signature="GET /api/posture/current"
              tryHref="/api/posture/current"
              tryLabel="Try it"
            >
              Stable JSON endpoint for the current guidance. Returns the conditions, funding pressure, direction,
              room before a change (<code className="font-mono">confidence</code>), week, summary, url, and version. Type contract at lib/types.ts.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?view=state"
              tryHref="/api/agent?view=state"
              tryLabel="Try it"
            >
              The state to decide from, about a tenth the size of the full brief: the conditions and the room before they change, the data's freshness (<code className="font-mono">automation.ready</code>), each score against its pause, restart and change lines with the moves behind it, and the guidance. Weekly only. Check{" "}
              <code className="font-mono">automation.ready</code> before acting without a person looking.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?view=changes&since=2026-w41"
              tryHref="/api/agent?view=changes&since=2026-w41"
              tryLabel="Try it"
            >
              Whether the published guidance changed since a week: the conditions and each area&apos;s pause or restart state, compared week by week from the frozen records. Returns{" "}
              <code className="font-mono">changed</code>, a one-sentence <code className="font-mono">summary</code>, and{" "}
              <code className="font-mono">nextSince</code> to pass next time. Weekly only.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?cadence=weekly"
              tryHref="/api/agent?cadence=weekly"
              tryLabel="Try it"
            >
              The full structured brief, with the block an agent hands on. Supports weekly, monthly, quarterly,
              yearly.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?week=2026-w41"
              tryHref="/api/agent?week=2026-w41"
              tryLabel="Try it"
            >
              One published week, unchanged since it went out, with its permalink. A week not on the record
              answers 404 and lists the weeks that are.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?period=2024-q1"
              tryHref="/api/agent?period=2024-q1"
              tryLabel="Try it"
            >
              A past quarter or year from the archive (<code className="font-mono">2024-q1</code>,{" "}
              <code className="font-mono">2023</code>), with its permalink. A period not in the archive answers
              404 and lists the ones that are.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?format=jev"
              tryHref="/api/agent?format=jev"
              tryLabel="Try it"
            >
              This week&apos;s guidance as a ready-to-send request for TypeSafe&apos;s Jev decision model
              (<code className="font-mono">typesafe/jev</code> on Cloudflare Workers AI). Put a short
              description of your plan in <code className="font-mono">request.state.plan</code> and send
              the request yourself. Jev answers whether the plan goes against the guidance, which decision it
              touches, how hard it is to undo, and whether it is safer after conditions change. Whether
              never sees the plan. Check <code className="font-mono">automationReady</code> before you
              act on an answer: it is false when this week&apos;s reading is not live or not current.
            </Endpoint>
            <Endpoint
              signature="GET /api/decision"
              tryHref="/api/decision"
              tryLabel="Try it"
            >
              This week&apos;s guidance in one JSON object: the action, each area&apos;s action with its pause
              and restart lines, the decisions to revisit, and the lines that would change the guidance.
            </Endpoint>
            <Endpoint
              signature="GET /api/scores"
              tryHref="/api/scores"
              tryLabel="Try it"
            >
              The two headline numbers on their own: funding pressure, risk appetite, both deltas, the
              distance to the line where conditions change, and the score that would cross first.
            </Endpoint>
            <Endpoint
              signature="GET /api/cadence"
              tryHref="/api/cadence"
              tryLabel="Try it"
            >
              Weekly and monthly summaries side by side, with an alignment status naming any
              constraints where the two cadences disagree.
            </Endpoint>
            <Endpoint signature="GET /api/company-filing?ticker=DOCU">
              One US-listed company&apos;s latest figures from its SEC filings: cash, long-term investments, debt,
              trailing revenue, operating cash flow and capital spending, and the period they cover. Numbers only, with no reading of them.
            </Endpoint>
            <Endpoint
              signature="GET /api/comps"
              tryHref="/api/comps"
              tryLabel="Try it"
            >
              SaaS valuation multiples, with the source that answered. Returns 503 when no market
              data source answers, rather than an empty basket.
            </Endpoint>
            <Endpoint
              signature="GET /api/regime-alerts"
              tryHref="/api/regime-alerts"
              tryLabel="Try it"
            >
              Paginated history of alerts sent when conditions changed. Read access is open; only the Monday run writes.
            </Endpoint>
            <Endpoint
              signature="GET /api/integrations/weekly-mandate?target=slack|notion|linear"
              tryHref="/api/integrations/weekly-mandate?target=slack"
              tryLabel="Try it"
            >
              This week&apos;s guidance shaped for one tool: Slack blocks (the default), a Notion page, or a
              Linear issue. The Slack channel and the Notion database it names are placeholders; set your
              own before you send it.
            </Endpoint>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="type-section">Artifacts to paste and embed</h2>
          <div className="space-y-3">
            <Endpoint
              signature="GET /api/brief/slack"
              tryHref="/api/brief/slack"
              tryLabel="Try it"
            >
              The week&apos;s guidance preformatted for Slack: action, pause line, restart line.
              Post it to a channel without reformatting.
            </Endpoint>
            <Endpoint
              signature="GET /api/image/brief?layout=landscape|square|portrait&theme=light"
              tryHref="/api/image/brief"
              tryLabel="View image"
              tryAriaLabel="View image: the brief as a PNG card"
            >
              The brief as a PNG card for decks and threads, 1200×800 by default.{" "}
              <code className="font-mono">layout</code> draws it <code className="font-mono">landscape</code>{" "}
              (1200×675), <code className="font-mono">square</code> (1080×1080) or{" "}
              <code className="font-mono">portrait</code> (1080×1350), and <code className="font-mono">theme=light</code> draws it on a light ground.{" "}
              <code className="font-mono">month=3&amp;year=2024</code> draws that month-end&apos;s reading, and{" "}
              <code className="font-mono">stage</code> (<code className="font-mono">seed</code>,{" "}
              <code className="font-mono">series-a</code>, <code className="font-mono">series-b</code> or{" "}
              <code className="font-mono">bootstrapped</code>) calibrates the action to a company stage.{" "}
              <code className="font-mono">ticker</code> and <code className="font-mono">sector</code> add a label
              and leave the reading unchanged.
            </Endpoint>
            <Endpoint signature="GET /api/image/brief-screenshot?date=YYYY-MM-DD|latest">
              The screenshot of the homepage&apos;s guidance taken each Monday, as a PNG.{" "}
              <code className="font-mono">date</code> is a reading&apos;s date, and{" "}
              <code className="font-mono">latest</code>, the default, is the newest. Each is kept about two
              months; a date with none stored answers 404.
            </Endpoint>
            <Endpoint
              signature="GET /api/image/slide?stage=seed"
              tryHref="/api/image/slide?stage=seed"
              tryLabel="View slide"
              tryAriaLabel="View slide: the guidance as a meeting slide"
            >
              The guidance as a widescreen meeting slide. It is hand-written SVG, so it stays sharp at projector
              size and the labels are still editable text in Figma or Keynote. Accepts seed,
              series-a, series-b, or growth.
            </Endpoint>
            <Endpoint
              signature="GET /api/export/board-slide?format=pptx|pdf&stage=seed&whiteLabel=1&brand=Northstar"
              tryHref="/api/export/board-slide?format=pptx&stage=seed"
              tryLabel="Download PPTX"
              tryAriaLabel="Download PPTX: the board slide as a PowerPoint file"
            >
              The same slide as a file: a one-slide native PPTX with every box editable, or a
              one-page widescreen PDF for a pre-read. Served as an attachment. Takes the same stage
              values as the SVG. Pass <code className="font-mono">whiteLabel=1</code> (and optional{" "}
              <code className="font-mono">brand=</code>) for unbranded advisory or fund decks. With{" "}
              <code className="font-mono">week</code>, the slide is the frozen brief as published.
            </Endpoint>
            <Endpoint
              signature="GET /api/export/board-memo?format=md|pdf&stage=seed&runway=balanced&whiteLabel=1"
              tryHref="/api/export/board-memo?format=md"
              tryLabel="Download Memo MD"
              tryAriaLabel="Download Memo MD: the 2-page board pre-read memo"
            >
              A structured 2-page board pre-read memo (Markdown or PDF) pairing the executive call and
              reversal lines on page 1 with operating rules by area on page 2. Supports{" "}
              <code className="font-mono">stage</code>, <code className="font-mono">runway</code>, and{" "}
              <code className="font-mono">whiteLabel=1</code>.
            </Endpoint>
            <Endpoint signature="POST /api/export/portfolio-matrix?format=json|md|csv">
              Stateless multi-company portfolio health triage. Accepts a JSON{" "}
              <code className="font-mono">companies</code> array (stage, sector, cash, spend, revenue, headcount)
              and returns per-company runway, capped burn multiple, ARR/employee, and{" "}
              <code className="font-mono">CRITICAL</code> / <code className="font-mono">WATCH</code> /{" "}
              <code className="font-mono">RESILIENT</code> classifications in JSON, Markdown, or CSV. Stores nothing server-side.
            </Endpoint>
            <Endpoint
              signature="GET /api/companies/restructuring-index?format=json|md"
              tryHref="/api/companies/restructuring-index"
              tryLabel="View index JSON"
              tryAriaLabel="View index JSON: the 50-company SEC 8-K Tech Restructuring Heat Index"
            >
              The live Tech Restructuring Heat Index (<code className="font-mono">ELEVATED</code> /{" "}
              <code className="font-mono">MODERATE</code> / <code className="font-mono">CALM</code>) derived from
              SEC EDGAR Item 2.05 restructuring 8-K filings across 50 tracked public tech companies, with peer median revenue growth.
            </Endpoint>
            <Endpoint
              signature="GET /embed/call-strip?theme=light|dark"
              tryHref="/embed/call-strip"
              tryLabel="View embed"
              tryAriaLabel="View embed: this week's guidance as a frame for a doc"
            >
              This week&apos;s guidance as a page for a frame: the conditions, each area&apos;s action with its
              line, the line where conditions change, and the reading&apos;s date, with no site header or footer.
              Paste the address into a Notion or Coda embed block. Without{" "}
              <code className="font-mono">theme</code> it follows the reader&apos;s device setting.
            </Endpoint>
            <Endpoint signature="GET /api/oembed?url=https://whether.work/&format=json">
              oEmbed for <code className="font-mono">/</code>, <code className="font-mono">/share</code> and the
              embed: a <code className="font-mono">rich</code> response whose HTML frames the embed, within{" "}
              <code className="font-mono">maxwidth</code> and <code className="font-mono">maxheight</code>. Any
              other address answers 404, and any format but JSON 501. Both pages name it in their{" "}
              <code className="font-mono">&lt;head&gt;</code>.
            </Endpoint>
            <Endpoint
              signature="GET /brief.md"
              tryHref="/brief.md"
              tryLabel="View brief.md"
              tryAriaLabel="View brief.md: the current brief in Markdown"
            >
              The current brief in Markdown, cached for 15 minutes.
            </Endpoint>
            <Endpoint
              signature="GET /llms.txt"
              tryHref="/llms.txt"
              tryLabel="View llms.txt"
              tryAriaLabel="View llms.txt: the agent discovery document"
            >
              Agent discovery document, for an agent that reads URLs. It lists every answer page against the
              question it answers and states how current the reading is. Linked from &lt;link
              rel=&quot;llm&quot;&gt; in the page head.
            </Endpoint>
            <Endpoint
              signature="GET /llms-full.txt"
              tryHref="/llms-full.txt"
              tryLabel="View llms-full.txt"
              tryAriaLabel="View llms-full.txt: the answer pages, guides and terms in one Markdown file"
            >
              The answer pages, guides and terms in one Markdown file, for a model that reads the site&apos;s
              text in one fetch.
            </Endpoint>
            <Endpoint
              signature="GET /feed.xml"
              tryHref="/feed.xml"
              tryLabel="View feed.xml"
              tryAriaLabel="View feed.xml: the RSS feed"
            >
              RSS feed for the weekly brief. Subscribe in any RSS reader.
            </Endpoint>
            <Endpoint
              signature="GET /calendar.ics"
              tryHref="/calendar.ics"
              tryLabel="View calendar.ics"
              tryAriaLabel="View calendar.ics: the calendar feed"
            >
              Subscribe by URL in any calendar app for all-day Monday events with each week&apos;s conditions and guidance (last 6 months).
            </Endpoint>
          </div>
          <div id="embed" className="weather-surface px-4 py-3 space-y-2">
            <p className="text-fluid-sm font-semibold text-slate-100">Embeddable widget</p>
            <p className="text-xs text-slate-300">
              Self-updating weekly badge for dashboards or wikis. Optional:{" "}
              <span className="font-mono text-slate-100">data-whether-stage</span> or{" "}
              <span className="font-mono text-slate-100">data-whether-ticker</span>.
            </p>
            <pre className="overflow-x-auto rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
              {embedSnippet}
            </pre>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="type-section">Command line</h2>
          <p className="text-xs text-slate-300">
            The CLI&apos;s commands read public endpoints, so a script can make the same requests without it:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
            curl {siteUrl}/api/cli/status
          </pre>
          <div className="space-y-3">
            <Endpoint
              signature="GET /api/cli/status?asOf=2026-03&view=expanded"
              tryHref="/api/cli/status"
              tryLabel="Try it"
            >
              What <code className="font-mono">whether status</code> reads. <code className="font-mono">asOf</code>{" "}
              reads a past month; <code className="font-mono">view=expanded</code> adds what would change the
              guidance and the signals that moved.
            </Endpoint>
            <Endpoint
              signature="GET /api/cli/history?asOf=2026-03&weeks=26"
              tryHref="/api/cli/history"
              tryLabel="Try it"
            >
              One row per month-end, newest first, going back <code className="font-mono">weeks</code> weeks (at
              most 52, the default). Each row carries that month-end&apos;s own trend and room before a change.
            </Endpoint>
            <Endpoint
              signature="GET /api/cli/scenario?tightness=74&risk-appetite=32"
              tryHref="/api/cli/scenario?tightness=74&risk-appetite=32"
              tryLabel="Try it"
            >
              What <code className="font-mono">whether scenario</code> reads: the conditions the scores you give
              would read as, against this week&apos;s. Either score may be left out.
            </Endpoint>
            <Endpoint signature="GET /api/cli/changes | call | regime | diagnostics">
              What <code className="font-mono">whether changes</code>, <code className="font-mono">call</code>,{" "}
              <code className="font-mono">regime</code> and <code className="font-mono">diagnostics</code> print,
              in JSON. Each takes <code className="font-mono">asOf</code>.
            </Endpoint>
          </div>
          <p className="text-xs text-slate-300">
            The <code className="font-mono text-slate-100">whether</code> CLI ships with the Whether source, and{" "}
            <code className="font-mono text-slate-100">--api-base-url {siteUrl}</code> makes it read this site
            rather than a local server.
          </p>
          <div className="space-y-3">
            <Endpoint signature="whether status">
              This week&apos;s guidance and the numbers behind it. Add{" "}
              <span className="font-mono text-slate-100">--as-of 2026-03</span> to read any past month.
            </Endpoint>
            <Endpoint signature="whether state --json">
              The state an agent decides from, in JSON: the answer{" "}
              <code className="font-mono">/api/agent?view=state</code> gives.
            </Endpoint>
            <Endpoint signature="whether brief slack | exec | board | investor">
              The same week rewritten for a specific audience.
            </Endpoint>
            <Endpoint signature="whether export pdf --output brief.pdf">
              Export the brief to json, csv, markdown, pdf, or a full briefing pack.
            </Endpoint>
            <Endpoint signature="whether watch --interval 60 --changes-only">
              Poll for a change in the guidance and print only what changed.
            </Endpoint>
            <Endpoint signature="whether scenario --tightness 74 --risk-appetite 32">
              Model a hypothetical and see which guidance it produces.
            </Endpoint>
            <Endpoint signature="whether explain flip">
              What would have to move, and by how much, to change this week&apos;s guidance.
            </Endpoint>
          </div>
          <p className="text-xs text-slate-300">
            Also available: <span className="font-mono text-slate-100">diagnostics</span>,{" "}
            <span className="font-mono text-slate-100">history compare</span>,{" "}
            <span className="font-mono text-slate-100">company</span>,{" "}
            <span className="font-mono text-slate-100">share</span>,{" "}
            <span className="font-mono text-slate-100">doctor</span>, and shell completions.
          </p>
        </section>

        <section id="github-action-sdk" className="space-y-4">
          <h2 className="type-section">CI/CD policy gate (GitHub Action) &amp; TypeScript SDK</h2>
          <p className="text-fluid-sm text-slate-300">
            Lint pull requests, Terraform reservations, or hiring RFCs against live pause lines in CI with{" "}
            <code className="font-mono">zz-plant/whether/.github/actions/whether-check@main</code>, or call the
            API from Node/Workers with <code className="font-mono">@whether/sdk</code>.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300">
{`- uses: zz-plant/whether/.github/actions/whether-check@main
  with:
    proposal: \${{ github.event.pull_request.title }}
    comment_on_pr: "true"
    fail_on_dangerous: "false"`}
          </pre>
        </section>

        <p className="text-fluid-nano text-slate-400">Data is provided for informational purposes.</p>
      </article>
    </ContentPageShell>
  );
}
