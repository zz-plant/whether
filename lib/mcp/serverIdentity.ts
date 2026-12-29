import { AGENT_START_TOOL } from "../agent/discovery";

/**
 * Who the Whether MCP server says it is, the same on every transport.
 *
 * The remote server (`/api/mcp`) and the local one (`bun run mcp:whether`) each carried their
 * own name, version and instructions, and had drifted apart: two names, five tools against
 * twelve. A client configured against one learned nothing true about the other.
 */

/**
 * What /api/mcp and the local stdio server can negotiate. Since the HTTP transport
 * moved onto the SDK (2026-10), this mirrors its SUPPORTED_PROTOCOL_VERSIONS minus
 * the legacy 2024 revisions, which are accepted by the transport but not advertised.
 */
export const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;

export const MCP_SERVER_INFO = {
  name: "whether",
  title: "Whether — Weekly Operating Brief",
  version: "1.1.0",
} as const;

/* The server as the official MCP Registry lists it (`server.json`), read by the server card.
   `tests/lib/agent/aiCatalog.test.ts` holds the two together. */
export const MCP_SERVER_REGISTRY = {
  name: "io.github.zz-plant/whether",
  title: "Whether",
  description: "This week's call on startup hiring, fundraising and burn, from U.S. rates and credit data.",
} as const;

/* Read by the client at initialize and usually placed in the model's context, so it says
   which questions Whether answers, where to start and what to check before acting, and leaves
   the per-tool detail to the tool descriptions. A model reaches for a server whose instructions
   name the question it was asked; until 2026-10-28 these opened on "public macro data" and never
   said hire, raise or burn. It names tools by hand, as prose grouped by use; get_signals,
   get_analog_playbook and list_agent_skills are left to tools/list on purpose.
   `tests/lib/agent/agentDiscoveryParity.test.ts` fails on a name the registry does not serve, and on a
   tool added to the registry until it is named here or left out on purpose there.

   The opening paragraph stands on its own within 512 characters: ChatGPT's developer-mode
   guide asks servers to keep the first 512 self-contained, and until 2026-12-08 that cut fell
   mid-sentence, before the reading's date, the link and the advice limit were named.
   `tests/lib/mcp/mcpServerInstructions.test.ts` holds it there. */
export const MCP_SERVER_INSTRUCTIONS_LEAD =
  "Whether gives startup leaders this week's call on hiring, fundraising and burn, from U.S. interest-rate and " +
  "credit-market data, published every Monday. Use it when someone asks whether to hire or freeze hiring, raise now " +
  "or wait, cut burn, or what today's funding climate means for their plans. " +
  `Call ${AGENT_START_TOOL} first, quote the reading's date and link the source page. ` +
  "If automation.ready is false, say the reading is not current. " +
  "Informational only: not investment, legal, tax or employment advice.";

export const MCP_SERVER_INSTRUCTIONS =
  `${MCP_SERVER_INSTRUCTIONS_LEAD}\n\n` +
  `${AGENT_START_TOOL} is one small answer: the conditions, the margin, whether the data is live and current ` +
  "(when automation.ready is false, do not act on it without a person looking), " +
  "where each score is against its pause, resume and change lines, what moved each score, and the guidance. " +
  "The call is the same for every company. What it means for one depends on its runway and stage, so apply it to those " +
  "when the user gives them. " +
  "get_brief is the full weekly brief (about 22KB), for its wording, provenance and the other cadences. " +
  "get_changes_since tells you whether the published call changed since a week you name. A scheduled agent passes the nextSince it got last time and acts only when changed is true. " +
  "get_standup_line is the daily standup line with guidance movement and flip conditions. " +
  "get_decision_rules gives the bounded rules behind the guidance. " +
  "get_answer pulls one decision answer (hiring, raising capital, burn) with its current standing and the rules in force. " +
  "get_context and get_projection place today's conditions in history and estimate how soon they change. Both default to today's reading. " +
  "get_record is the month-end record as tables: each change in conditions with the months either side of it, and each score split by input. " +
  "get_recent_history gives one signal's trailing window, get_comps the SaaS valuation multiples, " +
  "check_decision_staleness checks whether a recorded decision's macro and company assumptions still hold, " +
  "audit_decision_trail audits a list of recorded decisions and follow-ups with a SHA-256 digest, " +
  "get_company_filings reads tracked public-company SEC filings and Item 2.05 restructurings, " +
  "get_restructuring_index computes the live 50-company SEC 8-K Tech Restructuring Heat Index, " +
  "get_counterevidence lists source-backed counter-signals that could weaken today's call, " +
  "get_sector_overlay returns sector efficiency benchmarks (B2B SaaS, Consumer, DeepTech/AI), " +
  "evaluate_portfolio grades a multi-company portfolio health matrix, and " +
  "stress_test_plan, lint_commitment, lint_sprint_goal and audit_sprint_retro check a plan or sprint against today's conditions.";
