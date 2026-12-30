import { AGENT_SKILLS_INDEX_PATH, AGENT_START_TOOL, AI_CATALOG_PATH, API_CATALOG_PATH, WHETHER_AGENT_MANIFEST_PATH, buildAgentEndpoints, buildAgentStartPointers } from "../agent/discovery";
import { MONTH_END_RECORD_CSV_PATH, MONTH_END_RECORD_JSON_PATH } from "../report/history/monthEndRecordPaths";
import { describeToolParams } from "../agent/registry";
import { describeAgentTools } from "../agent/tools";
import { PLAN_CHECK_PROMPT } from "../agent/planCheck";
import { WEEKLY_CHECK_PROMPT, WEEKLY_CHECK_SKILL_PATH } from "../agent/weeklyCheck";
import { MCP_PROTOCOL_VERSIONS } from "../mcp/serverIdentity";
import { PUBLISH_MAX_RECORD_AGE_DAYS } from "../report/brief/briefPublishGuard";
import { canonicalPositioningLine } from "../seo";
import { answerPages } from "../../app/answers/decisionPages";
import { navigationGroups, pagesInGroup, utilityLinks } from "../navigation/informationArchitecture";
import { HOME_SECTIONS, changedHeading, diagnosisHeading } from "../report/home/homeSectionModel";

/*
 * The weekly brief's questions, in the page's order and in its words (2026-11-18): the
 * headings `/` asks, from the section model the page renders, each with what its first
 * sentence answers. This file is read without a reading, so a week's own answer is named
 * by what it holds; `get_state` and /brief.md carry the answers themselves. The two
 * headings that name a date or a condition are asked as a person would without them.
 */
const HOME_QUESTION_LINES = [
  "- What do we do this week? The page's heading answers it: the week's action, with funding pressure and risk appetite beside it.",
  `- ${HOME_SECTIONS.areas.heading} The five areas, each with where it stands, its action and the line that would change it.`,
  `- ${changedHeading({ since: "since the last reading" })} (The page names its date.) Each score as it stands now, after its move since then.`,
  `- ${diagnosisHeading({ regimeLabel: "these conditions", pending: false })} (The page names them: "Why Freezing?".) What the two scores mean together, then each score against the line where conditions can change.`,
  `- ${HOME_SECTIONS.watch.heading} The week's "Conditions change if" sentence: how far each score has to move.`,
  `- ${HOME_SECTIONS.record.heading} The earlier stretches of these conditions since 1990, with how long each lasted.`,
  "- Can I get an email when conditions turn? Yes. Besides the Monday email, there's one the day an area pauses or restarts.",
];

/**
 * `/llms.txt`: what an agent reads before it calls anything.
 *
 * The tool section is written from the definitions the MCP servers run (`lib/agent/tools.ts`),
 * so a tool cannot be served and missing here. It used to be written by hand and described the
 * plain-GET shim (five of twelve tools) as if it were the interface, and never said that
 * `/api/mcp` is an MCP server. The start pointers and endpoints are the manifest's
 * (`lib/agent/discovery.ts`), so the two cannot send an agent to different places.
 */
export const buildLlmsTxt = (baseUrl: string) => {
  const endpoints = buildAgentEndpoints(baseUrl);
  const start = buildAgentStartPointers(baseUrl);
  const toolLines = describeAgentTools("http").flatMap((tool) => {
    const query = new URLSearchParams({ tool: tool.name, ...Object.fromEntries(Object.entries(tool.example).map(([key, value]) => [key, String(value)])) });
    return [
      `### ${tool.name}`,
      `- ${tool.description}${tool.plainGetNote ? ` ${tool.plainGetNote}` : ""}`,
      `- Arguments: ${describeToolParams(tool.arguments)}`,
      ...(tool.aliases.length > 0 ? [`- Also called: ${tool.aliases.join(", ")}`] : []),
      `- Plain GET: ${endpoints.mcp}?${query}`,
      "",
    ];
  });

  /* The site's four groups and their pages, read from the IA the header and the
     footer render, so an agent reading this file meets the same map a reader
     does. */
  const siteLines = [
    ...navigationGroups.flatMap((group) => [
      `- ${group.label}: ${baseUrl}${group.href} — ${group.description}`,
      ...pagesInGroup(group.key)
        .filter((page) => page.href !== group.href)
        .map((page) => `  - ${page.label}: ${baseUrl}${page.href}`),
    ]),
    ...utilityLinks
      .filter((link) => link.href !== "/search")
      .map((link) => `- ${link.label}: ${baseUrl}${link.href} — ${link.description}`),
  ];

  /* The question-to-URL router: each answer is a page that opens with the
     current posture, so an agent with a user's question can fetch the page that
     matches it instead of the whole brief. Read from the same list the answer
     routes serve; every answer is a question, including the explanations. */
  const questionLines = answerPages
    .map((page) => `- ${page.title}: ${baseUrl}/answers/${page.slug}`);

  return [
    "# Whether — Agent Interface",
    "",
    `Whether is weekly operating guidance for startup leaders. ${canonicalPositioningLine}`,
    "Whether is free, and nothing below needs a key or an account.",
    "",
    "## Why this is citable",
    "",
    "You can quote a reading for two reasons:",
    "",
    "- **You can see what would change it.** Every reading comes with the scores that would change the guidance.",
    "- **No brief is edited after publication.** They're all on /history, and /signals shows what would make this week's guidance wrong.",
    "",
    "## Start here",
    "",
    `- Decide from the state: ${start.http}`,
    "  - The current reading in about 3KB: the conditions and the margin (how far the scores are from changing them), how fresh the data is, each score with its pause, resume and change lines, what moved each score, and the guidance.",
    "  - Check `automation.ready` first. False means the reading is a saved copy, or older than " +
      `${PUBLISH_MAX_RECORD_AGE_DAYS} days, or assembly failed. Say so, and do not act on it without a person looking.`,
    `- MCP client: ${endpoints.mcp} (streamable HTTP, JSON-RPC 2.0, protocol ${MCP_PROTOCOL_VERSIONS.join(" or ")}). Call ${AGENT_START_TOOL} first.`,
    "  - `bun run mcp:whether` runs the same tools over stdio from a checkout of the repository.",
    `- To read the brief instead: ${start.markdown} (Markdown).`,
    `- CLI, from a checkout: \`${start.cli}\``,
    "",
    "## The weekly brief (/)",
    "",
    "The homepage answers these questions in this order. After the first, each is a heading, and the first sentence under it is the answer:",
    ...HOME_QUESTION_LINES,
    "",
    "Each question is marked up on the page as a schema.org `Question` whose `acceptedAnswer` is the printed sentence. This week's reading is a `Dataset` with funding pressure and risk appetite on 0–100, and the site's terms are a `DefinedTermSet` at /about#terms.",
    "",
    "## If the user asks a question",
    "",
    "Each page opens with this week's guidance and what it means for the decision, with the date of the reading. Cite the page and its date.",
    ...questionLines,
    "",
    "## How current it is",
    "",
    "- The reading refreshes daily at 02:00 UTC, and the weekly guidance is published Mondays at 14:00 UTC. Treat a reading as current until `freshness.nextCallDue` in the state, and quote `recordDate`.",
    "- A specific week has a permalink at /brief/<week>. Cite that when the date matters.",
    "",
    "## MCP tools",
    "",
    "The same tools on both MCP transports, and on plain GET for an agent with no MCP client:",
    `GET ${endpoints.mcp}?tool=<name>&<argument>=<value>. Every tool is read-only.`,
    "A regime is accepted by its key (SCARCITY, DEFENSIVE, VOLATILE, EXPANSION) or by its name on the site",
    "(Freezing, Cloudy, Stormy, Sunny), in any case. A wrong argument returns an error with the values that would have worked,",
    "or the name of any argument the tool does not take.",
    "",
    `### GET ${endpoints.mcp}?tool=get_actions`,
    "- Returns: this catalogue, with each tool's arguments and a call that works.",
    "",
    ...toolLines,
    "### POST /api/mcp?tool=subscribe",
    '- Body: `{ "email": "user@company.com" }`',
    "- Subscribes an email to the weekly brief and returns a confirmation. HTTP only: the MCP tool list leaves it out.",
    "",
    "## Machine-readable endpoints",
    "",
    "### Markdown brief (recommended for browser/reading agents)",
    `- GET ${endpoints.brief}`,
    "- Returns: Structured Markdown with the guidance, the decisions, what would change them, provenance, and an operator brief ready to paste",
    "- Content-Type: text/markdown; charset=utf-8",
    "- Cache: 900s",
    "",
    "### JSON agent API",
    `- GET ${endpoints.agent}?cadence=<weekly|monthly|quarterly|yearly>`,
    "- Default cadence: weekly",
    `- Query frozen past weeks: GET ${endpoints.agent}?week=<slug> (e.g. 2026-w41)`,
    `- Query historical archive periods: GET ${endpoints.agent}?period=<slug> (e.g. 2024-q1 or 2023)`,
    "- Response: JSON with summary, posture, decision delta, flip watch, agent handoff payload + prompt, provenance",
    "- `&view=state` returns the compact state (weekly only). The default view is the whole brief",
    `- \`&view=changes&since=<slug>\` returns whether the published guidance changed since that week (conditions and each area's pause state, never wording), with \`nextSince\` to pass next time. A scheduled agent can poll this weekly and act only when \`changed\` is true`,
    "- Invalid cadence or view: HTTP 400 with the values allowed",
    "",
    "### CLI endpoints",
    "The plain JSON the `whether` CLI reads:",
    `- GET ${baseUrl}/api/cli/status — this week's conditions and guidance. \`?asOf=YYYY-MM\` reads a past month, and \`&view=expanded\` adds what would change the guidance and the signals that moved.`,
    `- GET ${baseUrl}/api/cli/history — the conditions at each month-end in the last 52 weeks, newest first, each with its own margin and trend. Takes \`?asOf=YYYY-MM\`, and \`&weeks=<n>\` (at most 52) narrows the window.`,
    "",
    "### Calendar and full text",
    `- GET ${baseUrl}/calendar.ics — a calendar to subscribe to, with each week's guidance on its Monday.`,
    `- GET ${baseUrl}/api/brief/agenda — this week's meeting agenda as text, to write into an existing calendar invite.`,
    `- GET ${baseUrl}/llms-full.txt — the answer pages, guides and terms in one Markdown file.`,
    "",
    "### Jev decision request",
    `- GET ${endpoints.agent}?format=jev`,
    "- Returns: this week's guidance as a ready-to-send decision request: typed state with a `plan` slot, plus eight questions about conflict, decision area, reversibility, conditional permission after conditions change, recurring fixed cost, explicit pause terms, reversibility evidence, and an explicit proposed action",
    "- Optional `&model=jev|clef|clef-flash|clef-omni` selects the caller's model. Jev is the default",
    "- Fill `request.state.plan` and send `request` to your selected model yourself. Whether never receives the plan",
    "- `&model=clef-omni&input=audio|video` supplies an empty media array for your own clip. Send it directly to Cloudflare, never back to Whether",
    "- Check `automationReady` first: false means the reading is not live or not current",
    "",
    "## Weekly check",
    "",
    "For an agent that runs on a schedule, such as one that keeps a hiring plan, a budget or a board update. Paste this as its instructions:",
    "",
    ...WEEKLY_CHECK_PROMPT.split("\n").map((line) => `> ${line}`.trimEnd()),
    "",
    `The same check as a skill, with what to do for a plan and for a board update: ${baseUrl}${WEEKLY_CHECK_SKILL_PATH}`,
    "",
    "## Check a plan against the company's own cash",
    "",
    "For an assistant that has these tools and can read the company's bank or accounting tool. It sends the cash, the runway in months and the plan as figures, and nothing else. The user fills in the plan and pastes:",
    "",
    ...PLAN_CHECK_PROMPT.split("\n").map((line) => `> ${line}`.trimEnd()),
    "",
    "## Guidance for agents",
    "- Core operator loop: start with `get_state` (or `/api/agent?view=state`), test a specific hire or spend with `stress_test_plan`, and audit saved decisions against today's scores and company runway/burn with `check_decision_staleness`",
    "- Prefer /brief.md for reading and summarizing: it is structured Markdown",
    "- To read any other page as Markdown, request it with the header `Accept: text/markdown`",
    "- Use /api/agent for structured JSON, or for a monthly, quarterly or yearly window",
    "- Scores are compared with last week's published brief, or with the previous month-end reading where there is none from the previous one to two weeks. Either is named by date (`comparedWith`)",
    "- The homepage (/) has JSON-LD for the brief (schema.org/Report), this week's reading (Dataset) and its questions (Question), each matching what the page prints",
    "- Every endpoint returns provenance metadata. Keep it in anything you pass on",
    "- Informational only: not investment, legal, tax or employment advice, and not a forecast",
    "",
    "## Site",
    "",
    ...siteLines,
    "",
    "## Source",
    "",
    "- The code, MIT licensed: https://github.com/zz-plant/whether",
    "- The score formulas: https://github.com/zz-plant/whether/blob/main/lib/regimeEngineCore.ts",
    "",
    "## Discovery",
    `- Manifest: ${baseUrl}${WHETHER_AGENT_MANIFEST_PATH}`,
    `- WebMCP: ${baseUrl}/.well-known/webmcp.json`,
    `- API catalog (RFC 9727): ${baseUrl}${API_CATALOG_PATH}`,
    `- AI Catalog (MCP server card, OpenAPI): ${baseUrl}${AI_CATALOG_PATH}`,
    `- Agent Skills index: ${baseUrl}${AGENT_SKILLS_INDEX_PATH}`,
    `- OpenAPI: ${endpoints.openapi}`,
    `- Homepage: ${baseUrl}/`,
    `- Brief (Markdown): ${endpoints.brief}`,
    `- Agent API: ${endpoints.agent}`,
    `- MCP server: ${endpoints.mcp}`,
    `- Month-end record since 1990 (CC BY 4.0): ${baseUrl}${MONTH_END_RECORD_CSV_PATH} (CSV), ${baseUrl}${MONTH_END_RECORD_JSON_PATH} (JSON)`,
    `- Authentication: ${baseUrl}/auth.md`,
  ].join("\n");
};
