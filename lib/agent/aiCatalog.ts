import { MCP_PROTOCOL_VERSIONS, MCP_SERVER_INFO, MCP_SERVER_REGISTRY } from "../mcp/serverIdentity";
import { resolveSiteUrl } from "../siteUrl";
import {
  AGENT_SKILLS_INDEX_PATH,
  AI_CATALOG_PATH,
  MCP_SERVER_CARD_PATH,
  OPENAPI_PATH,
  buildAgentEndpoints,
} from "./discovery";
import { WEEKLY_CHECK_SKILL_PATH } from "./weeklyCheck";

/**
 * Three small documents an agent reads before it connects to anything:
 *
 * - `/.well-known/ai-catalog.json` (AI Catalog 1.0) lists what this origin offers agents.
 * - `/api/mcp/server-card` (MCP Server Card, SEP-2127) says where the MCP server is and which
 *   protocol versions it takes. It names no tools: the specification leaves those to `tools/list`.
 * - `/.well-known/agent-skills/index.json` (Agent Skills Discovery 0.2.0) names the plugin's
 *   skills, each with a digest of the file it links.
 *
 * Every entry is something the site already serves. There is no A2A agent and no sign-in here,
 * so neither is listed. Served by the Worker ahead of the app, like the manifest, because a
 * route under `app/.well-known/` is never registered (`lib/agentManifest.ts`).
 */

const SERVER_CARD_TYPE = "application/mcp-server-card+json";

/* Served from `public/`, a copy of the plugin's files. Each digest is of those bytes;
   `tests/lib/agent/aiCatalog.test.ts` fails when a copy or a digest falls behind the plugin. */
const SKILLS = [
  {
    name: "hire-raise-spend",
    path: "/skills/hire-raise-spend/SKILL.md",
    description:
      "This week's call on whether a startup should hire or freeze hiring, raise now or wait, cut burn or keep spending, from U.S. interest-rate and credit-market data.",
    digest: "sha256:14b8a40e89b7b4c9c0e1f7aa51fa8718d88a319a68bb1d4dd3e4ef42a07ab0e8",
  },
  {
    name: "weekly-check",
    path: WEEKLY_CHECK_SKILL_PATH,
    description:
      "A scheduled weekly check for a hiring plan, budget, board update or investor update: whether startup hiring, spending and fundraising guidance changed since last time, and what the change touches.",
    digest: "sha256:0bed9057c8361ab2a9aa5e742dae4ef1397d37681de5dcdc5bfe86f87187c542",
  },
] as const;

const buildServerCard = (baseUrl: string) => ({
  $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: MCP_SERVER_REGISTRY.name,
  title: MCP_SERVER_REGISTRY.title,
  description: MCP_SERVER_REGISTRY.description,
  version: MCP_SERVER_INFO.version,
  websiteUrl: baseUrl,
  remotes: [
    {
      type: "streamable-http",
      url: buildAgentEndpoints(baseUrl).mcp,
      supportedProtocolVersions: [...MCP_PROTOCOL_VERSIONS],
    },
  ],
});

const buildAiCatalog = (baseUrl: string) => {
  /* The publisher's domain in every identifier is the site's own, on a preview host too. */
  const { hostname } = new URL(baseUrl);
  return {
    specVersion: "1.0",
    host: { displayName: "Whether", documentationUrl: buildAgentEndpoints(baseUrl).llms },
    entries: [
      {
        identifier: `urn:air:${hostname}:whether:mcp`,
        displayName: "Whether MCP server",
        description: MCP_SERVER_REGISTRY.description,
        version: MCP_SERVER_INFO.version,
        type: SERVER_CARD_TYPE,
        url: `${baseUrl}${MCP_SERVER_CARD_PATH}`,
        representativeQueries: [
          "Should my startup freeze hiring this week?",
          "Is now a good time to raise a round?",
          "What would have to change before we can spend more?",
        ],
      },
      {
        identifier: `urn:air:${hostname}:whether:openapi`,
        displayName: "Whether HTTP API",
        description: "The public reads as plain GETs: the week's guidance, its scores and the record behind them.",
        type: "application/vnd.oai.openapi+json;version=3.1",
        url: `${baseUrl}${OPENAPI_PATH}`,
        representativeQueries: [
          "Get this week's startup funding conditions as JSON",
          "Has the hiring guidance changed since a given week?",
        ],
      },
    ],
  };
};

const buildAgentSkillsIndex = (baseUrl: string) => ({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: SKILLS.map(({ name, path, description, digest }) => ({
    name,
    type: "skill-md",
    description,
    url: `${baseUrl}${path}`,
    digest,
  })),
});

const DOCUMENTS = new Map<string, { contentType: string; build: (baseUrl: string) => object }>([
  [AI_CATALOG_PATH, { contentType: "application/ai-catalog+json", build: buildAiCatalog }],
  [MCP_SERVER_CARD_PATH, { contentType: SERVER_CARD_TYPE, build: buildServerCard }],
  [AGENT_SKILLS_INDEX_PATH, { contentType: "application/json; charset=utf-8", build: buildAgentSkillsIndex }],
]);

/** The document at this path, or null for the app to answer. GET and HEAD only, and readable from any origin. */
export const agentCatalogResponse = (request: Request): Response | null => {
  const document = DOCUMENTS.get(new URL(request.url).pathname);
  if (!document) return null;
  const headers = {
    "Content-Type": document.contentType,
    "Cache-Control": "public, max-age=3600",
    "Access-Control-Allow-Origin": "*",
  };
  if (request.method === "HEAD") return new Response(null, { headers });
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  return new Response(JSON.stringify(document.build(resolveSiteUrl())), { headers });
};
