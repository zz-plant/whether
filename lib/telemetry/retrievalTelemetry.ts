import { z } from "zod";
import { clientKeyFor } from "../runtime/rateLimit";
import { readSetting } from "../runtime/settings";
import { writeAnalytics } from "./analyticsEngine";

/**
 * Retrieval telemetry: which taxonomy leaves AI systems fetch, without ever recording
 * the prompt, the full User-Agent or the caller's address.
 *
 * AI answers happen in private chat windows, so the public pages a retrieval fetcher
 * pulls are one of the few aggregate views into what people are asking about. The
 * signal is only useful when actor class is kept separate: training crawlers walk the
 * whole tree evenly, while live retrieval is uneven and deep-linked. Provider claims
 * are only trusted when the caller's address matches the configured CIDR ranges.
 *
 * The stream holds a closed, small event shape:
 *   path / family / kind / actor / provider / ipVerified / status / markdown / method / hourUtc
 * Live user-fetchers are kept separate from search-index crawlers and training crawlers:
 * an indexing crawler walking the tree is not the same demand as a user-triggered fetch.
 * No query string, no raw IP, no raw User-Agent and no prompt text.
 */

const RETRIEVAL_TAXONOMY_FAMILIES = ["answers", "signals", "companies"] as const;
export type RetrievalFamily = (typeof RETRIEVAL_TAXONOMY_FAMILIES)[number];

type RetrievalTaxonomyNode = {
  path: string;
  family: RetrievalFamily;
  kind: "hub" | "leaf";
};

type RetrievalActor = "human" | "live-fetcher" | "search-index" | "training" | "monitor" | "unknown";

type RetrievalActorClaim = {
  actor: RetrievalActor;
  provider: string | null;
};

const SEGMENT = /^[a-z0-9][a-z0-9-]*$/;

const isRetrievalFamily = (value: string | undefined): value is RetrievalFamily =>
  value !== undefined && RETRIEVAL_TAXONOMY_FAMILIES.some((family) => family === value);

/**
 * Normalize a public taxonomy path. Only stable public pages under the three families
 * are instrumented; API routes, assets, query variants and unknown paths return null.
 */
export const classifyRetrievalPath = (pathname: string): RetrievalTaxonomyNode | null => {
  const trimmed = pathname.split(/[?#]/, 1)[0] ?? "";
  const path = trimmed.replace(/\/+$/, "");
  if (path.length === 0 || path.length > 160) return null;
  const segments = path.split("/").filter(Boolean);
  if (segments.length === 0) return null;
  const [family, ...rest] = segments;
  if (!isRetrievalFamily(family)) return null;
  if (segments.some((segment) => !SEGMENT.test(segment))) return null;
  if (family !== "signals" && rest.length > 1) return null;
  if (rest.length > 2) return null;
  return {
    path: `/${segments.join("/")}`,
    family,
    kind: rest.length === 0 ? "hub" : "leaf",
  };
};

const LIVE_FETCHER_AGENTS = [
  "ChatGPT-User",
  "Claude-User",
  "Perplexity-User",
] as const;

const SEARCH_INDEX_AGENTS = [
  "OAI-SearchBot",
  "Claude-SearchBot",
  "ClaudeBot",
  "PerplexityBot",
  "Amazonbot",
  "Googlebot",
  "Bingbot",
  "DuckDuckBot",
] as const;

const TRAINING_AGENTS = [
  "GPTBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "anthropic-ai",
  "meta-externalagent",
  "Bytespider",
] as const;

const MONITOR_AGENTS = [
  "UptimeRobot",
  "Pingdom",
  "BetterStack",
  "StatusCake",
  "Site24x7",
  "Datadog",
  "NewRelic",
  "Healthchecks.io",
] as const;

const lowerAgents = (agents: readonly string[]) => agents.map((agent) => agent.toLowerCase());
const LIVE_FETCHER_AGENTS_LOWER = lowerAgents(LIVE_FETCHER_AGENTS);
const SEARCH_INDEX_AGENTS_LOWER = lowerAgents(SEARCH_INDEX_AGENTS);
const TRAINING_AGENTS_LOWER = lowerAgents(TRAINING_AGENTS);
const MONITOR_AGENTS_LOWER = lowerAgents(MONITOR_AGENTS);

const matchAgent = (lowerUserAgent: string, agents: readonly string[]): string | null => {
  for (let index = 0; index < agents.length; index += 1) {
    if (lowerUserAgent.includes(agents[index] ?? "")) return agents[index] ?? null;
  }
  return null;
};

/** Classify a User-Agent into the closed actor set; the provider token is only a claim until IP-verified. */
export const classifyRetrievalActor = (userAgent: string | null): RetrievalActorClaim => {
  const ua = userAgent?.trim() ?? "";
  if (ua.length === 0) return { actor: "unknown", provider: null };
  const lower = ua.toLowerCase();

  const liveFetcher = matchAgent(lower, LIVE_FETCHER_AGENTS_LOWER);
  if (liveFetcher) return { actor: "live-fetcher", provider: LIVE_FETCHER_AGENTS[LIVE_FETCHER_AGENTS_LOWER.indexOf(liveFetcher)] ?? liveFetcher };

  const searchIndex = matchAgent(lower, SEARCH_INDEX_AGENTS_LOWER);
  if (searchIndex) return { actor: "search-index", provider: SEARCH_INDEX_AGENTS[SEARCH_INDEX_AGENTS_LOWER.indexOf(searchIndex)] ?? searchIndex };

  const training = matchAgent(lower, TRAINING_AGENTS_LOWER);
  if (training) return { actor: "training", provider: TRAINING_AGENTS[TRAINING_AGENTS_LOWER.indexOf(training)] ?? training };

  const monitor = matchAgent(lower, MONITOR_AGENTS_LOWER);
  if (monitor) return { actor: "monitor", provider: MONITOR_AGENTS[MONITOR_AGENTS_LOWER.indexOf(monitor)] ?? monitor };

  if (/mozilla\/5\.0/i.test(ua) && !/\b(?:bot|crawler|spider|headless|scraper)\b/i.test(ua)) {
    return { actor: "human", provider: null };
  }
  return { actor: "unknown", provider: null };
};

type ParsedIp = { version: 4 | 6; value: bigint };
type ParsedCidr = { version: 4 | 6; network: bigint; mask: bigint };

const parseIpv4 = (value: string): ParsedIp | null => {
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  let result = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const number = Number(part);
    if (number < 0 || number > 255) return null;
    result = (result << 8n) | BigInt(number);
  }
  return { version: 4, value: result };
};

const parseIpv6 = (value: string): ParsedIp | null => {
  if (!value.includes(":") || value.includes(".")) return null;
  const halves = value.toLowerCase().split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  if (halves.length === 1 && left.length !== 8) return null;
  if (left.length + right.length > 8) return null;
  const missing = halves.length === 2 ? 8 - left.length - right.length : 0;
  const groups = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  let result = 0n;
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    result = (result << 16n) | BigInt(Number.parseInt(group, 16));
  }
  return { version: 6, value: result };
};

const parseIp = (value: string): ParsedIp | null =>
  value.includes(":") ? parseIpv6(value) : parseIpv4(value);

const parseCidr = (cidr: string): ParsedCidr | null => {
  const [address, prefixText] = cidr.trim().split("/");
  if (!address) return null;
  const ip = parseIp(address);
  if (!ip) return null;
  const bits = ip.version === 4 ? 32 : 128;
  const prefix = prefixText === undefined ? bits : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > bits) return null;
  const hostBits = BigInt(bits - prefix);
  const allBits = (1n << BigInt(bits)) - 1n;
  const mask = allBits ^ ((1n << hostBits) - 1n);
  return { version: ip.version, network: ip.value & mask, mask };
};

/** Whether an IP falls inside a CIDR range (IPv4 or IPv6). Invalid input returns false. */
export const ipMatchesCidr = (ip: string, cidr: string): boolean => {
  const parsedIp = parseIp(ip.trim());
  const parsedCidr = parseCidr(cidr);
  if (!parsedIp || !parsedCidr || parsedIp.version !== parsedCidr.version) return false;
  return (parsedIp.value & parsedCidr.mask) === parsedCidr.network;
};

const providerCidrSchema = z.record(z.string(), z.array(z.string()));

type CompiledProviderRanges = Record<string, ParsedCidr[]>;

let cachedCidrRaw: string | null | undefined;
let cachedCompiledRanges: CompiledProviderRanges = {};

const compileProviderRanges = (map: Record<string, readonly string[]>): CompiledProviderRanges => {
  const compiled: CompiledProviderRanges = {};
  for (const [provider, ranges] of Object.entries(map)) {
    compiled[provider] = ranges.map(parseCidr).filter((range): range is ParsedCidr => range !== null);
  }
  return compiled;
};

/**
 * Optional operator config: `WHETHER_RETRIEVAL_PROVIDER_CIDRS` as a JSON object mapping
 * a provider token to its CIDR list, e.g. {"ChatGPT-User":["203.0.113.0/24"]}.
 * Unset or malformed means no provider claim is verified, which is the safe default.
 * Parsed ranges are cached by the raw setting so the hot taxonomy path does not re-parse
 * JSON and CIDRs on every request.
 */
const loadCompiledProviderRanges = (): CompiledProviderRanges => {
  const raw = readSetting("WHETHER_RETRIEVAL_PROVIDER_CIDRS");
  if (raw === cachedCidrRaw) return cachedCompiledRanges;
  cachedCidrRaw = raw;
  if (!raw) {
    cachedCompiledRanges = {};
    return cachedCompiledRanges;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = providerCidrSchema.safeParse(parsed);
    cachedCompiledRanges = result.success ? compileProviderRanges(result.data) : {};
  } catch {
    cachedCompiledRanges = {};
  }
  return cachedCompiledRanges;
};

const verifyCompiledIp = (ip: string, provider: string, ranges: CompiledProviderRanges): boolean => {
  const parsedIp = parseIp(ip.trim());
  if (!parsedIp) return false;
  const entries = Object.entries(ranges).filter(([name]) => name.toLowerCase() === provider.toLowerCase());
  return entries.some(([, cidrs]) =>
    cidrs.some((cidr) => parsedIp.version === cidr.version && (parsedIp.value & cidr.mask) === cidr.network),
  );
};

export const verifyProviderIp = (
  ip: string,
  provider: string,
  ranges: Record<string, readonly string[]>,
): boolean => verifyCompiledIp(ip, provider, compileProviderRanges(ranges));

const retrievalEventSchema = z
  .object({
    path: z.string().regex(/^\/[a-z0-9][a-z0-9/-]*$/).max(160),
    family: z.enum(RETRIEVAL_TAXONOMY_FAMILIES),
    kind: z.enum(["hub", "leaf"]),
    actor: z.enum(["human", "live-fetcher", "search-index", "training", "monitor", "unknown"]),
    provider: z.string().min(1).max(40).nullable(),
    ipVerified: z.boolean(),
    status: z.number().int().min(100).max(599),
    markdown: z.boolean(),
    method: z.enum(["GET", "HEAD"]),
    hourUtc: z.number().int().min(0).max(23),
  })
  .strict();

export type RetrievalEvent = z.infer<typeof retrievalEventSchema>;

export const isRetrievalEvent = (value: unknown): value is RetrievalEvent =>
  retrievalEventSchema.safeParse(value).success;

/**
 * Write one taxonomy request to the `retrieval` stream. Never throws into the request path.
 * Call after the response is produced; only public taxonomy GET/HEAD requests are recorded.
 */
export const recordRetrievalRequest = (request: Request, response: Response, pathname?: string): void => {
  try {
    const node = classifyRetrievalPath(pathname ?? new URL(request.url).pathname);
    if (!node) return;
    const method = request.method.toUpperCase();
    if (method !== "GET" && method !== "HEAD") return;
    const claim = classifyRetrievalActor(request.headers.get("user-agent"));
    const ip = clientKeyFor(request);
    const ipVerified = claim.provider !== null && verifyCompiledIp(ip, claim.provider, loadCompiledProviderRanges());
    const event: RetrievalEvent = {
      path: node.path,
      family: node.family,
      kind: node.kind,
      actor: claim.actor,
      provider: claim.provider,
      ipVerified,
      status: response.status,
      markdown: /text\/markdown/i.test(request.headers.get("accept") ?? ""),
      method: method === "HEAD" ? "HEAD" : "GET",
      hourUtc: new Date().getUTCHours(),
    };
    writeAnalytics("retrieval", event, { doubles: [ipVerified ? 1 : 0, response.status] });
  } catch {
    // Telemetry must never affect the response.
  }
};
