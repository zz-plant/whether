#!/usr/bin/env bun
/**
 * Who asks for what: requests by route and by user agent, as one grid.
 *
 * In November 2026 a month of `/signals` pageviews turned out to be two crawlers
 * walking its month and year links back to 1995. It took a hand-written GraphQL query
 * to see, because every reader this repo has counts one thing at a time: page metrics
 * count paths, the telemetry census counts streams, and neither says who was asking.
 * A route's total cannot tell a reader from a loop; a route against the agents that
 * requested it can, at a glance: a loop is one dark cell in a row that is otherwise
 * empty.
 *
 * This reads the zone's request log (Cloudflare's `httpRequestsAdaptiveGroups`, the
 * requests that reached the edge from outside, not the Worker's own fetches), folds
 * paths to routes and user agents to families, and prints the grid with the rows worth
 * a look named under it. User agents are what the client claimed; the free zone exposes
 * no network to check a claim against, so "Googlebot" here means "said it was".
 *
 * Needs a token that can read zone analytics (CLOUDFLARE_ANALYTICS_READ_TOKEN or
 * CLOUDFLARE_API_TOKEN; the wrangler OAuth token works) and the zone, as
 * CLOUDFLARE_ZONE_ID or, failing that, looked up by the site's host.
 *
 * Usage:
 *   bun run telemetry:traffic                 # last 7 days
 *   bun run telemetry:traffic -- --days 2
 *   bun run telemetry:traffic -- --json
 */
import { z } from "zod";
import { siteUrl } from "../lib/siteUrl";

const GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const DEFAULT_WINDOW_DAYS = 7;
/** The zone answers at most a week of this dataset in one query. */
const MAX_WINDOW_DAYS = 7;
const CELL_LIMIT = 10_000;
const TOP_ROUTES = 16;
const TOP_AGENTS = 8;
/** A route this quiet has no pattern to name. */
const FLAG_MIN_REQUESTS = 40;
/** One agent that is not a browser, making at least this share of a route's requests, is worth a look. */
const FLAG_MIN_SHARE = 0.5;
/** An agent this quiet has no pattern to name either. */
const AGENT_FLAG_MIN_REQUESTS = 200;
/** One route, other than the homepage, taking at least this share of an agent's requests is worth a look. */
const AGENT_FLAG_MIN_SHARE = 0.35;
/** How many of an agent's routes a line names before it counts the rest. */
const FLAG_ROUTES_NAMED = 4;

export type TrafficCell = { path: string; userAgent: string; count: number };

export type AgentKind = "browser" | "bot" | "script" | "other";

const SCRIPT_CLIENT = /^(curl|wget|python-requests|python-httpx|python-urllib|go-http-client|axios|node-fetch|node|undici|okhttp|java|libwww-perl|bun|deno|ruby|php|aiohttp|httpx|postmanruntime)\b/i;
/* A token that names itself a crawler: "Googlebot", "PetalBot", "serpstatbot", "AhrefsBot", "bingbot", "YandexBot". */
const BOT_TOKEN = /([A-Za-z0-9_.-]*(?:bot|crawler|spider|crawl|slurp|scraper|archiver)[A-Za-z0-9_-]*)/i;
/* Fetchers that do not: link previews, monitors and feed readers. */
const NAMED_FETCHER = /(facebookexternalhit|WhatsApp|Discordbot|TelegramBot|HeadlessChrome|Lighthouse|Pingdom|UptimeRobot|Feedly|Perplexity-User|ChatGPT-User|Claude-User|OAI-SearchBot|Google-InspectionTool|GoogleOther|Mediapartners-Google)/i;
const BROWSER = /^Mozilla\/5\.0 .*(Chrome|Safari|Firefox|Edg|OPR)\//;

/** A user agent as the family the grid counts it under, and what kind of client that is. */
export const classifyAgent = (userAgent: string): { family: string; kind: AgentKind } => {
  const trimmed = userAgent.trim();
  if (!trimmed) return { family: "(no user agent)", kind: "other" };
  const script = trimmed.match(SCRIPT_CLIENT);
  if (script?.[1]) return { family: script[1].toLowerCase(), kind: "script" };
  const fetcher = trimmed.match(NAMED_FETCHER);
  if (fetcher?.[1]) return { family: fetcher[1], kind: "bot" };
  const bot = trimmed.match(BOT_TOKEN);
  if (bot?.[1]) return { family: bot[1], kind: "bot" };
  if (BROWSER.test(trimmed)) return { family: "browsers", kind: "browser" };
  /* A client that names itself without calling itself a bot: "Cloudflare-AI-Search-External (…)",
     "SiteLinkDiscovery/0.1", or the name in "Mozilla/5.0 (compatible; site-audit)". */
  const named = trimmed.match(/^Mozilla\/5\.0 \(compatible; ([A-Za-z][\w.-]*)/)?.[1] ?? (trimmed.startsWith("Mozilla/") ? undefined : trimmed.match(/^([A-Za-z][\w.-]*)/)?.[1]);
  if (named) return { family: named, kind: "bot" };
  return { family: "(unnamed)", kind: "other" };
};

/**
 * A path as its route: the first segment, with what follows folded to `*`, so the 82
 * archive periods are one row and a crawl through them is one cell. A single-segment
 * path keeps its name (`/signals`, `/robots.txt`, `/llms.txt`).
 */
export const routeOf = (path: string): string => {
  const [first, ...rest] = path.split("?")[0]?.split("/").filter(Boolean) ?? [];
  if (!first) return "/";
  return rest.length > 0 ? `/${first}/*` : `/${first}`;
};

/** One agent family that is not a browser, and the routes it made most of the requests on. */
type RouteFlag = { agent: string; routes: { route: string; requests: number; routeRequests: number; share: number }[] };
/** One agent family, and the single route that took most of what it asked for. */
type AgentFlag = { agent: string; route: string; requests: number; agentRequests: number; share: number };

export type TrafficGrid = {
  /** Rows, busiest first; the last may be the routes folded together. */
  routes: { route: string; total: number; cells: number[] }[];
  /** Columns: browsers first, then the busiest families; the last may be the families folded together. */
  agents: { agent: string; kind: AgentKind | "folded"; total: number }[];
  /** Every request counted in the cells. */
  counted: number;
  /** Requests by what kind of client asked. */
  byKind: Record<AgentKind, number>;
  /** Agents that are not browsers and made most of the requests on some route, the agent with the most such requests first. */
  routeFlags: RouteFlag[];
  /**
   * Agents, browsers included, that spent most of their requests on one route other
   * than the homepage: a walk through one page's links looks like this whatever the
   * client calls itself.
   */
  agentFlags: AgentFlag[];
};

const OTHER_ROUTES = "(other routes)";
const OTHER_AGENTS = "(other agents)";

export const buildTrafficGrid = (
  cells: readonly TrafficCell[],
  { topRoutes = TOP_ROUTES, topAgents = TOP_AGENTS }: { topRoutes?: number; topAgents?: number } = {},
): TrafficGrid => {
  const byRoute = new Map<string, Map<string, number>>();
  const agentTotals = new Map<string, number>();
  const agentKinds = new Map<string, AgentKind>();
  const byKind: Record<AgentKind, number> = { browser: 0, bot: 0, script: 0, other: 0 };
  let counted = 0;

  for (const cell of cells) {
    if (!(cell.count > 0)) continue;
    const route = routeOf(cell.path);
    const { family, kind } = classifyAgent(cell.userAgent);
    const row = byRoute.get(route) ?? new Map<string, number>();
    row.set(family, (row.get(family) ?? 0) + cell.count);
    byRoute.set(route, row);
    agentTotals.set(family, (agentTotals.get(family) ?? 0) + cell.count);
    agentKinds.set(family, kind);
    byKind[kind] += cell.count;
    counted += cell.count;
  }

  const routeTotal = (row: Map<string, number>) => [...row.values()].reduce((sum, count) => sum + count, 0);
  const rankedRoutes = [...byRoute].map(([route, row]) => ({ route, row, total: routeTotal(row) })).sort((a, b) => b.total - a.total);
  /* Browsers lead whatever their rank: they are the column every other one is read against. */
  const rankedAgents = [...agentTotals]
    .map(([agent, total]) => ({ agent, total, kind: agentKinds.get(agent) ?? "other" }))
    .sort((a, b) => Number(b.kind === "browser") - Number(a.kind === "browser") || b.total - a.total);

  const keptAgents = rankedAgents.slice(0, topAgents);
  const foldedAgents = rankedAgents.slice(topAgents);
  const keptRoutes = rankedRoutes.slice(0, topRoutes);
  const foldedRoutes = rankedRoutes.slice(topRoutes);

  const cellsOf = (rows: readonly Map<string, number>[]) => {
    const sum = (agent: string) => rows.reduce((total, row) => total + (row.get(agent) ?? 0), 0);
    return [
      ...keptAgents.map((entry) => sum(entry.agent)),
      ...(foldedAgents.length > 0 ? [foldedAgents.reduce((total, entry) => total + sum(entry.agent), 0)] : []),
    ];
  };

  /* Both judged on every route and every family, before any folding: a loop on the seventeenth route is still a loop. */
  const flaggedRoutes = new Map<string, RouteFlag["routes"]>();
  for (const { route, row, total } of rankedRoutes) {
    if (total < FLAG_MIN_REQUESTS) continue;
    const [agent, requests] = [...row].filter(([family]) => agentKinds.get(family) !== "browser").sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!agent || requests === undefined || requests / total < FLAG_MIN_SHARE) continue;
    flaggedRoutes.set(agent, [...(flaggedRoutes.get(agent) ?? []), { route, requests, routeRequests: total, share: requests / total }]);
  }
  const flaggedRequests = (routes: RouteFlag["routes"]) => routes.reduce((sum, entry) => sum + entry.requests, 0);
  const routeFlags = [...flaggedRoutes].map(([agent, routes]) => ({ agent, routes })).sort((a, b) => flaggedRequests(b.routes) - flaggedRequests(a.routes));

  const agentFlags = rankedAgents
    .flatMap(({ agent, total }): AgentFlag[] => {
      if (total < AGENT_FLAG_MIN_REQUESTS) return [];
      const top = rankedRoutes.map(({ route, row }) => ({ route, requests: row.get(agent) ?? 0 })).sort((a, b) => b.requests - a.requests)[0];
      return top && top.route !== "/" && top.requests / total >= AGENT_FLAG_MIN_SHARE
        ? [{ agent, route: top.route, requests: top.requests, agentRequests: total, share: top.requests / total }]
        : [];
    })
    .sort((a, b) => b.requests - a.requests);

  return {
    routes: [
      ...keptRoutes.map(({ route, row, total }) => ({ route, total, cells: cellsOf([row]) })),
      ...(foldedRoutes.length > 0
        ? [{ route: `${OTHER_ROUTES}, ${foldedRoutes.length}`, total: foldedRoutes.reduce((sum, entry) => sum + entry.total, 0), cells: cellsOf(foldedRoutes.map((entry) => entry.row)) }]
        : []),
    ],
    agents: [
      ...keptAgents.map(({ agent, kind, total }) => ({ agent, kind, total })),
      ...(foldedAgents.length > 0
        ? [{ agent: `${OTHER_AGENTS}, ${foldedAgents.length}`, kind: "folded" as const, total: foldedAgents.reduce((sum, entry) => sum + entry.total, 0) }]
        : []),
    ],
    counted,
    byKind,
    routeFlags,
    agentFlags,
  };
};

const COUNT = new Intl.NumberFormat("en-US");
const PERCENT = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });
/* Five steps of ink, lightest first: a cell's share of the largest cell, on a square-root
   scale so a route with a tenth of the largest cell's requests is still visibly not empty. */
const SHADES = [" ", "░", "▒", "▓", "█"] as const;

const shadeOf = (count: number, largest: number) => {
  if (!(count > 0) || !(largest > 0)) return SHADES[0];
  const step = Math.ceil(Math.sqrt(count / largest) * (SHADES.length - 1));
  return SHADES[Math.min(Math.max(step, 1), SHADES.length - 1)] ?? SHADES[0];
};

type TrafficReport = {
  grid: TrafficGrid;
  windowDays: number;
  /** Requests in the window, from the zone's own total; null when it was not returned. */
  zoneTotal: number | null;
  /** True when the cells stopped at the query's limit, so the grid is the busiest combinations only. */
  truncated: boolean;
};

/** The grid as fixed-width text: a row a route, a column an agent family, each cell its count beside its shade. */
export const describeTrafficGrid = ({ grid, windowDays, zoneTotal, truncated }: TrafficReport): string => {
  if (grid.counted === 0) return `telemetry:traffic — no requests in the last ${windowDays} days.`;
  const largest = Math.max(...grid.routes.flatMap((row) => row.cells));
  const routeWidth = Math.max(...grid.routes.map((row) => row.route.length), "route".length);
  const columns = grid.agents.map((entry) => ({ label: entry.agent.length > 16 ? `${entry.agent.slice(0, 15)}…` : entry.agent }));
  const cellWidth = (index: number) => Math.max(columns[index]?.label.length ?? 0, COUNT.format(largest).length + 2);
  const header = `  ${"route".padEnd(routeWidth)}  ${"total".padStart(8)}  ${columns.map((column, index) => column.label.padStart(cellWidth(index))).join("  ")}`;
  const lines = grid.routes.map((row) => {
    const cells = row.cells.map((count, index) => `${count > 0 ? COUNT.format(count) : "·"} ${shadeOf(count, largest)}`.padStart(cellWidth(index)));
    return `  ${row.route.padEnd(routeWidth)}  ${COUNT.format(row.total).padStart(8)}  ${cells.join("  ")}`;
  });
  const totals = `  ${"total".padEnd(routeWidth)}  ${COUNT.format(grid.counted).padStart(8)}  ${grid.agents.map((entry, index) => `${COUNT.format(entry.total)}  `.padStart(cellWidth(index))).join("  ")}`;
  const kinds = (["browser", "bot", "script", "other"] as const)
    .filter((kind) => grid.byKind[kind] > 0)
    .map((kind) => `${kind === "browser" ? "browsers" : kind === "bot" ? "crawlers and named clients" : kind === "script" ? "scripts" : "unnamed"} ${PERCENT.format(grid.byKind[kind] / grid.counted)}`);
  const coverage =
    zoneTotal !== null && zoneTotal > 0
      ? `The grid counts ${COUNT.format(grid.counted)} of the zone's ${COUNT.format(zoneTotal)} requests${truncated ? `: the query stops at its ${COUNT.format(CELL_LIMIT)} busiest path and agent pairs` : ""}.`
      : truncated
        ? `The query stopped at its ${COUNT.format(CELL_LIMIT)} busiest path and agent pairs, so quieter pairs are missing.`
        : null;

  return [
    `telemetry:traffic — requests by route and user agent, last ${windowDays} days`,
    header,
    ...lines,
    totals,
    "",
    `  Shade is a cell against the largest cell (${COUNT.format(largest)} requests), on a square-root scale. A user agent is what the client said it was.`,
    `  By kind: ${kinds.join(", ")}.`,
    ...(coverage ? [`  ${coverage}`] : []),
    "",
    ...(grid.agentFlags.length > 0
      ? [
          "  Most of one agent's requests went to one route:",
          ...grid.agentFlags.map((flag) => `    ${flag.agent}  ${flag.route}, ${COUNT.format(flag.requests)} of its ${COUNT.format(flag.agentRequests)} (${PERCENT.format(flag.share)})`),
        ]
      : [`  No agent with ${AGENT_FLAG_MIN_REQUESTS} or more requests spent ${PERCENT.format(AGENT_FLAG_MIN_SHARE)} of them on one route other than the homepage.`]),
    "",
    ...(grid.routeFlags.length > 0
      ? [
          "  One agent that is not a browser made most of a route's requests:",
          ...grid.routeFlags.map((flag) => {
            const named = flag.routes.slice(0, FLAG_ROUTES_NAMED).map((entry) => `${entry.route} ${COUNT.format(entry.requests)} of ${COUNT.format(entry.routeRequests)} (${PERCENT.format(entry.share)})`);
            const more = flag.routes.length - named.length;
            return `    ${flag.agent}  ${named.join(", ")}${more > 0 ? `, and ${more} more ${more === 1 ? "route" : "routes"}` : ""}`;
          }),
        ]
      : [`  No route with ${FLAG_MIN_REQUESTS} or more requests had one crawler or script making most of them.`]),
  ].join("\n");
};

const QUERY = `
  query TrafficGrid($zone: String!, $since: Time!, $until: Time!, $limit: Int!) {
    viewer {
      zones(filter: { zoneTag: $zone }) {
        cells: httpRequestsAdaptiveGroups(
          filter: { datetime_geq: $since, datetime_leq: $until, requestSource: "eyeball" }
          limit: $limit
          orderBy: [count_DESC]
        ) {
          count
          dimensions { clientRequestPath userAgent }
        }
        total: httpRequestsAdaptiveGroups(
          filter: { datetime_geq: $since, datetime_leq: $until, requestSource: "eyeball" }
          limit: 1
        ) {
          count
        }
      }
    }
  }
`;

/* Validated rather than asserted: an error body would otherwise read as an empty week. */
const responseSchema = z.object({
  errors: z.array(z.object({ message: z.string() })).nullable().optional(),
  data: z
    .object({
      viewer: z.object({
        zones: z.array(
          z.object({
            cells: z.array(z.object({ count: z.number(), dimensions: z.object({ clientRequestPath: z.string().nullable(), userAgent: z.string().nullable() }) })),
            total: z.array(z.object({ count: z.number() })),
          }),
        ),
      }),
    })
    .nullable()
    .optional(),
});

type TrafficResult = ({ status: "ok" } & TrafficReport) | { status: "skipped"; reason: string } | { status: "failed"; reason: string };

const readSetting = (name: string) => {
  const value = process.env[name]?.trim();
  return value ? value : null;
};

/** The one call shape this reader makes, so a test serves a response with a plain function. */
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const lookUpZone = async (token: string, fetcher: Fetcher): Promise<string | null> => {
  const host = new URL(siteUrl).host;
  const response = await fetcher(`https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(host)}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return null;
  const parsed = z.object({ result: z.array(z.object({ id: z.string() })).nullable().optional() }).safeParse(await response.json());
  return parsed.success ? (parsed.data.result?.[0]?.id ?? null) : null;
};

export const loadTrafficGrid = async ({
  days = DEFAULT_WINDOW_DAYS,
  now = new Date(),
  fetcher = fetch,
}: { days?: number; now?: Date; fetcher?: Fetcher } = {}): Promise<TrafficResult> => {
  const token = readSetting("CLOUDFLARE_ANALYTICS_READ_TOKEN") ?? readSetting("CLOUDFLARE_API_TOKEN");
  if (!token) {
    return { status: "skipped", reason: "no analytics read token (CLOUDFLARE_ANALYTICS_READ_TOKEN or CLOUDFLARE_API_TOKEN) is set." };
  }
  if (!Number.isFinite(days) || days <= 0 || days > MAX_WINDOW_DAYS) {
    return { status: "failed", reason: `--days must be between 1 and ${MAX_WINDOW_DAYS}: the zone answers at most a week of this dataset at once.` };
  }

  try {
    const zone = readSetting("CLOUDFLARE_ZONE_ID") ?? (await lookUpZone(token, fetcher));
    if (!zone) return { status: "failed", reason: "the zone could not be looked up by host; set CLOUDFLARE_ZONE_ID." };

    const response = await fetcher(GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: QUERY,
        variables: { zone, since: new Date(now.getTime() - days * 86_400_000).toISOString(), until: now.toISOString(), limit: CELL_LIMIT },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) return { status: "failed", reason: `the analytics API answered ${response.status}.` };
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success) return { status: "failed", reason: "the analytics API answered in a shape this reader does not know." };
    if (parsed.data.errors?.length) return { status: "failed", reason: parsed.data.errors.map((error) => error.message).join("; ") };
    const answer = parsed.data.data?.viewer.zones[0];
    if (!answer) return { status: "failed", reason: "the analytics API returned no zone; the token may not be able to read it." };

    const cells = answer.cells.map((cell) => ({
      path: cell.dimensions.clientRequestPath ?? "",
      userAgent: cell.dimensions.userAgent ?? "",
      count: cell.count,
    }));
    return {
      status: "ok",
      grid: buildTrafficGrid(cells),
      windowDays: days,
      zoneTotal: answer.total[0]?.count ?? null,
      truncated: answer.cells.length >= CELL_LIMIT,
    };
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : "the analytics read failed." };
  }
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const daysAt = args.indexOf("--days");
  const result = await loadTrafficGrid({ days: daysAt >= 0 ? Number(args[daysAt + 1]) : DEFAULT_WINDOW_DAYS });

  if (result.status !== "ok") {
    console.error(`telemetry:traffic — ${result.status === "skipped" ? "skipped: " : ""}${result.reason}`);
    process.exitCode = 1;
  } else if (args.includes("--json")) {
    console.log(JSON.stringify({ windowDays: result.windowDays, zoneTotal: result.zoneTotal, truncated: result.truncated, ...result.grid }, null, 2));
  } else {
    console.log(describeTrafficGrid(result));
  }
}
