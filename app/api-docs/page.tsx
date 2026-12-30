import { Fragment } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ContentPageShell } from "../components/ui/contentPageShell";
import { JsonLdScript } from "../components/jsonLdScript";
import { WHETHER_AGENT_MANIFEST_PATH } from "../../lib/agent/discovery";
import { describeAgentTools } from "../../lib/agent/tools";
import { PLAN_CHECK_PROMPT } from "../../lib/agent/planCheck";
import { WEEKLY_CHECK_PROMPT, WEEKLY_CHECK_SKILL_PATH } from "../../lib/agent/weeklyCheck";
import { CopyTextButton } from "../components/copyTextButton";
import { ToolRunner } from "./ToolRunner";
import { siteUrl } from "../../lib/siteUrl";
import { embedSnippet } from "../../lib/export/embedSnippet";
import { buildApiDocsStructuredData } from "../../lib/seo/pageStructuredData";
import { buildPageMetadata } from "../../lib/seo";
import { publisherContactPath } from "../../lib/publisher";
import { CALL_CHANGE_RULE } from "../../lib/report/history/trackRecordCopy";

/* Through the shared builder, for the reason /share records: without its own
   `openGraph` this page previewed as the homepage when its link was shared. */
export const metadata: Metadata = {
  ...buildPageMetadata({
    title: "API and agent tools",
    description: "Read the weekly brief, the monthly record, SaaS multiples and the decision rules from code: an MCP server, REST endpoints, a CLI and an embeddable widget.",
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
      <code className="block text-fluid-sm font-semibold text-slate-100 [overflow-wrap:anywhere]">{signature}</code>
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
  const tools = describeAgentTools("http");
  const toolNames = tools.map((tool) => tool.name);
  /* A tool that takes a list has no plain-text field to type it in, so it is left to a client. */
  const runnable = tools
    .filter((tool) => !tool.arguments.some((argument) => argument.type === "array"))
    .map(({ name, title, description, arguments: args, example }) => ({ name, title, description, arguments: args.map(({ name: argument, required, type, values }) => ({ name: argument, required, type, values })), example }));
  return (
    <ContentPageShell measure="content">
      <JsonLdScript data={buildApiDocsStructuredData()} />
      <article className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-fluid-2xl font-semibold text-slate-100">API and agent tools</h1>
          <p className="text-fluid-base text-slate-300">
            Read this week&apos;s guidance, the scores, and the pause and restart lines over MCP, REST or the command line. You can embed them as a widget too. It&apos;s free, with no account or key.
          </p>
        </header>

        <section id="run" className="space-y-4">
          <h2 className="type-section">Run a tool</h2>
          <p className="text-fluid-base text-slate-300">
            Pick one, change the inputs and see the live answer. {runnable.length} of the {tools.length} tools run here, and the rest need an MCP client.
          </p>
          <ToolRunner tools={runnable} />
        </section>

        <section id="mcp" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="type-section">Connect Claude, Cursor and AI agents (MCP)</h2>
            <span className="text-fluid-nano font-mono text-emerald-400">Streamable HTTP • No auth required</span>
          </div>
          <p className="text-xs text-slate-300">
            Point any MCP client at <span className="font-semibold text-slate-100">{siteUrl}/api/mcp</span>. Your model can then read the current guidance and score margins, and run scenarios.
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
            For conditions, use Freezing, Cloudy, Stormy or Sunny, in any case. If an argument is wrong, the error lists the values that work.
          </p>
          <div className="space-y-1.5">
            <p className="text-fluid-nano text-slate-400">Once it&apos;s connected, try asking:</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
              <li>Should we hire two more engineers this quarter, or wait?</li>
              <li>Is it a good time to raise our Series A?</li>
              <li>We have 14 months of runway. Should we sign a three-year office lease?</li>
            </ul>
          </div>
          <p className="text-xs text-slate-300">
            The server is read-only. We don&apos;t keep the questions, plans or figures you send it, and the{" "}
            <Link href="/privacy" className="text-sky-300 underline-offset-2 hover:underline">
              privacy page
            </Link>{" "}
            lists what we do keep. For questions or problems, use the{" "}
            <Link href={publisherContactPath} className="text-sky-300 underline-offset-2 hover:underline">
              contact page
            </Link>
            .
          </p>
        </section>

        <section id="weekly-check" className="space-y-4">
          <h2 className="type-section">Have your assistant check every Monday</h2>
          <p className="text-fluid-base text-slate-300">
            Paste this into any assistant that can run on a schedule and open a web page. Most weeks it says nothing changed. When
            something did, it tells you which items in your plan or board update to look at.
          </p>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300 [overflow-wrap:anywhere]">
            {WEEKLY_CHECK_PROMPT}
          </pre>
          <CopyTextButton label="Copy the weekly check" text={WEEKLY_CHECK_PROMPT} targetId="weekly-check" activationCommitment={null} />
          <p className="text-xs text-slate-300">
            In Claude, the Whether plugin includes this as a skill, with more on hiring plans and board updates.{" "}
            <a href={WEEKLY_CHECK_SKILL_PATH} className="text-sky-300 underline-offset-2 hover:underline">
              Read the skill
            </a>
            .
          </p>
        </section>

        <section id="plan-check" className="space-y-4">
          <h2 className="type-section">Check a plan against your own cash</h2>
          <p className="text-fluid-base text-slate-300">
            Fill in your plan at the end of the first line, and paste this into an assistant that has{" "}
            <a href="#mcp" className="text-sky-300 underline-offset-2 hover:underline">
              Whether connected
            </a>
            . It finds your cash and spend in your
            bank or accounting tool, or asks you for them, then checks the plan against this week&apos;s guidance.
          </p>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 text-fluid-sm leading-relaxed text-slate-300 [overflow-wrap:anywhere]">
            {PLAN_CHECK_PROMPT}
          </pre>
          <CopyTextButton label="Copy the plan check" text={PLAN_CHECK_PROMPT} targetId="plan-check" activationCommitment={null} />
          <p className="text-xs text-slate-300">
            We receive three things: your cash, your runway in months, and the plan in figures, such as its cost and headcount, without your wording. We use them to
            work out the answer and don&apos;t store them. Your spend, revenue and transactions stay with your assistant, whose
            provider handles them under its own terms.
          </p>
          <p className="text-xs text-slate-300">
            Mercury is one example, and it isn&apos;t affiliated with Whether.{" "}
            <a href="https://docs.mercury.com/docs/what-is-mercury-mcp" className="text-sky-300 underline-offset-2 hover:underline">
              Mercury&apos;s connection
            </a>{" "}
            reads balances and transactions. It can also make changes if you grant that, and this check only needs to read.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="type-section">MCP tools over plain HTTP</h2>
          <p className="text-xs text-slate-300">
            An agent without an MCP client can call every tool with a plain GET.
          </p>
          <div className="space-y-3">
            <Endpoint
              signature="GET /api/mcp?tool=get_actions"
              tryHref="/api/mcp?tool=get_actions"
              tryLabel="Try it"
            >
              Lists every tool with its parameters.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_brief">
              A summary: current conditions, action, room before a change (the <code className="font-mono">confidence</code> field), record date. Optional weekly, monthly, quarterly or
              yearly view. The MCP tool of the same name returns the full brief.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_context&amp;regime=DEFENSIVE">
              How long these conditions have lasted so far, how long they last on average, and what usually comes next. If you
              don&apos;t give it any conditions, it uses today&apos;s.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_projection&amp;regime=DEFENSIVE&amp;tightness=74&amp;riskAppetite=32">
              Weeks until a score crosses its change line at a pace you give. {CALL_CHANGE_RULE} With no arguments it uses today&apos;s scores and pace.
            </Endpoint>
            <Endpoint signature="GET /api/mcp?tool=get_signals">
              Which months have signal history.
            </Endpoint>
          </div>
          {/* get_state and get_comps had entries here too (until 2026-11-11): the first
              is /api/agent?view=state below, the second /api/comps. */}
          <p className="text-xs text-slate-300">
            The rest work the same way. <code className="font-mono">get_actions</code> lists each with its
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
              Start here if you&apos;re wiring up an agent. The manifest lists the agent endpoints, the MCP tools
              and the supported cadences. It also has the revisable-delegation conformance level and
              the third-party verifier that can check it.
            </Endpoint>
            <Endpoint
              signature="GET /api/posture/current"
              tryHref="/api/posture/current"
              tryLabel="Try it"
            >
              The current guidance in a stable JSON shape: the conditions, funding pressure, direction,
              room before a change (<code className="font-mono">confidence</code>), week, summary, url, and version. Type contract at lib/types.ts.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?view=state"
              tryHref="/api/agent?view=state"
              tryLabel="Try it"
            >
              Everything an agent needs to decide, at about a tenth the size of the full brief: the conditions and the room before they change, how fresh the data is (<code className="font-mono">automation.ready</code>), each score with its pause, restart and change lines and what moved it, and the guidance. Weekly only. Check{" "}
              <code className="font-mono">automation.ready</code> before an agent acts on this without a person checking.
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
              The full structured brief, including the handoff block for another agent. Supports weekly, monthly, quarterly,
              yearly.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?week=2026-w41"
              tryHref="/api/agent?week=2026-w41"
              tryLabel="Try it"
            >
              One published week as it went out, with its permalink. If we didn&apos;t publish that week, you get a
              404 and a list of the weeks we did.
            </Endpoint>
            <Endpoint
              signature="GET /api/agent?period=2024-q1"
              tryHref="/api/agent?period=2024-q1"
              tryLabel="Try it"
            >
              A past quarter or year from the archive (<code className="font-mono">2024-q1</code>,{" "}
              <code className="font-mono">2023</code>), with its permalink. If the period isn&apos;t in the
              archive, you get a 404 and a list of the ones that are.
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
              touches, how hard it is to undo, and whether it&apos;s safer after conditions change. We
              never see the plan. Check <code className="font-mono">automationReady</code> before you
              act on an answer. It&apos;s false when this week&apos;s data isn&apos;t live or isn&apos;t current.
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
              distance to the line where conditions can change, and the score that would cross first.
            </Endpoint>
            <Endpoint
              signature="GET /api/cadence"
              tryHref="/api/cadence"
              tryLabel="Try it"
            >
              Weekly and monthly summaries side by side, with an alignment status that lists the
              constraints where they differ.
            </Endpoint>
            <Endpoint signature="GET /api/company-filing?ticker=DOCU">
              One US-listed company&apos;s latest figures from its SEC filings: cash, long-term investments, debt,
              trailing revenue, operating cash flow and capital spending, and the period they cover. You get the numbers without any interpretation.
            </Endpoint>
            <Endpoint
              signature="GET /api/comps"
              tryHref="/api/comps"
              tryLabel="Try it"
            >
              SaaS valuation multiples and which source they came from. Returns 503 when no market
              data source is available.
            </Endpoint>
            <Endpoint
              signature="GET /api/regime-alerts"
              tryHref="/api/regime-alerts"
              tryLabel="Try it"
            >
              Paginated history of alerts sent when conditions changed. Anyone can read it. Only the Monday run writes to it.
            </Endpoint>
            <Endpoint
              signature="GET /api/integrations/weekly-mandate?target=slack|notion|linear"
              tryHref="/api/integrations/weekly-mandate?target=slack"
              tryLabel="Try it"
            >
              This week&apos;s guidance shaped for one tool: Slack blocks (the default), a Notion page, or a
              Linear issue. The Slack channel and Notion database in it are placeholders. Set your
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
              Paste it into a channel as is.
            </Endpoint>
            <Endpoint
              signature="GET /api/brief/agenda"
              tryHref="/api/brief/agenda"
              tryLabel="Try it"
            >
              The week&apos;s meeting agenda as plain text, for a script that keeps a calendar invite up to
              date. If we don&apos;t have a current reading, <code>ready</code> is false and there&apos;s no text.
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
              <code className="font-mono">month=3&amp;year=2024</code> draws that month-end instead, and{" "}
              <code className="font-mono">stage</code> (<code className="font-mono">seed</code>,{" "}
              <code className="font-mono">series-a</code>, <code className="font-mono">series-b</code> or{" "}
              <code className="font-mono">bootstrapped</code>) adjusts the action to a company stage.{" "}
              <code className="font-mono">ticker</code> and <code className="font-mono">sector</code> only add a
              label.
            </Endpoint>
            <Endpoint signature="GET /api/image/brief-screenshot?date=YYYY-MM-DD|latest">
              The screenshot we take of the homepage&apos;s guidance each Monday, as a PNG.{" "}
              <code className="font-mono">date</code> is the date of the reading, and{" "}
              <code className="font-mono">latest</code>, the default, is the newest. We keep each one for about two
              months. A date we don&apos;t have a screenshot for returns 404.
            </Endpoint>
            <Endpoint
              signature="GET /api/image/slide?stage=seed"
              tryHref="/api/image/slide?stage=seed"
              tryLabel="View slide"
              tryAriaLabel="View slide: the guidance as a meeting slide"
            >
              The guidance as a widescreen meeting slide. It&apos;s an SVG, so it&apos;s sharp on a projector, and you can still edit
              the labels as text in Figma or Keynote. Accepts seed,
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
              <code className="font-mono">brand=</code>) for unbranded advisory or fund decks. Add{" "}
              <code className="font-mono">week</code> for a past brief as we published it. You can&apos;t set a stage
              for a past week, and briefs from before we stored scores don&apos;t show any.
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
              <code className="font-mono">RESILIENT</code> classifications in JSON, Markdown, or CSV. A company with no cash,
              spend, revenue or runway comes back as <code className="font-mono">NO_FIGURES</code> and is counted
              apart. Stores nothing server-side.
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
              This week&apos;s guidance as a bare page you can embed: the conditions, each area&apos;s action with its
              line, the line where conditions can change, and the date of the data, with no site header or footer.
              Paste the address into a Notion or Coda embed block. Without{" "}
              <code className="font-mono">theme</code> it follows the reader&apos;s device setting.
            </Endpoint>
            <Endpoint signature="GET /api/oembed?url=https://whether.work/&format=json">
              oEmbed for <code className="font-mono">/</code>, <code className="font-mono">/share</code> and the
              embed: a <code className="font-mono">rich</code> response whose HTML frames the embed, within{" "}
              <code className="font-mono">maxwidth</code> and <code className="font-mono">maxheight</code>. Any
              other address returns 404, and any format but JSON returns 501. Both pages link to it in their{" "}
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
              For agents that read URLs. It lists every answer page with the
              question it covers, and says how current the data is. Linked from &lt;link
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
            The CLI uses public endpoints, and your scripts can call them directly:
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
              The data behind <code className="font-mono">whether status</code>. Use <code className="font-mono">asOf</code>{" "}
              for a past month, and <code className="font-mono">view=expanded</code> to add what would change the
              guidance and the signals that moved.
            </Endpoint>
            <Endpoint
              signature="GET /api/cli/history?asOf=2026-03&weeks=26"
              tryHref="/api/cli/history"
              tryLabel="Try it"
            >
              One row per month-end, newest first, for the last <code className="font-mono">weeks</code> weeks (at
              most 52, the default). Each row has the trend and room before a change at that month-end.
            </Endpoint>
            <Endpoint
              signature="GET /api/cli/scenario?tightness=74&risk-appetite=32"
              tryHref="/api/cli/scenario?tightness=74&risk-appetite=32"
              tryLabel="Try it"
            >
              The data behind <code className="font-mono">whether scenario</code>: which conditions the scores you give
              would mean, next to this week&apos;s. You can leave either score out.
            </Endpoint>
            <Endpoint signature="GET /api/cli/changes | call | regime | diagnostics">
              What <code className="font-mono">whether changes</code>, <code className="font-mono">call</code>,{" "}
              <code className="font-mono">regime</code> and <code className="font-mono">diagnostics</code> print,
              in JSON. Each takes <code className="font-mono">asOf</code>.
            </Endpoint>
          </div>
          <p className="text-xs text-slate-300">
            The <code className="font-mono text-slate-100">whether</code> CLI ships with the Whether source, and{" "}
            <code className="font-mono text-slate-100">--api-base-url {siteUrl}</code> points it at this site.
            Without it, the CLI uses a local server.
          </p>
          <div className="space-y-3">
            <Endpoint signature="whether status">
              This week&apos;s guidance and the numbers behind it. Add{" "}
              <span className="font-mono text-slate-100">--as-of 2026-03</span> to read any past month.
            </Endpoint>
            <Endpoint signature="whether state --json">
              The short version for an agent, in JSON. Same as{" "}
              <code className="font-mono">/api/agent?view=state</code>.
            </Endpoint>
            <Endpoint signature="whether brief slack | exec | board | investor">
              The same week written for one audience.
            </Endpoint>
            <Endpoint signature="whether export pdf --output brief.pdf">
              Export the brief to json, csv, markdown, pdf, or a full briefing pack.
            </Endpoint>
            <Endpoint signature="whether watch --interval 60 --changes-only">
              Poll for a change in the guidance and print only what changed.
            </Endpoint>
            <Endpoint signature="whether scenario --tightness 74 --risk-appetite 32">
              Try a pair of scores and see which guidance they give.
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
