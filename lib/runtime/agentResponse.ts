import { AI_CATALOG_PATH, API_CATALOG_PATH, WHETHER_AGENT_MANIFEST_PATH } from "../agent/discovery";
import { renderUseConstraintMarkdown } from "../report/wording/useConstraint";
import { resolveSiteUrl } from "../siteUrl";
import { pageToMarkdown } from "./pageMarkdown";

/**
 * Two response-level handshakes for agents, applied by worker/index.ts:
 *
 * - Markdown negotiation: an agent that asks for `text/markdown` is answered in it. The
 *   homepage is served the Markdown brief (`/brief.md`): the negotiation rewrites the request,
 *   so `/brief.md`'s own caching and headers are the ones that apply. Every other page is
 *   rendered as usual and its main content converted (`pageMarkdown.ts`). Browsers never send
 *   that Accept header, so HTML readers see no change.
 * - Link headers: the HTTP form of the `<link rel="alternate">` tags the root layout
 *   already emits in <head>, for an agent that reads headers and not HTML. Where an
 *   agent learns the site's machine surfaces, without parsing a page.
 */
const BRIEF_MARKDOWN_PATH = "/brief.md";

/**
 * An Accept header that names no type explicitly (curl's wildcard default, a prefetcher) is
 * deliberately not a request for markdown; only an explicit `text/markdown` is.
 */
const asksForMarkdown = (request: Request): boolean =>
  (request.method === "GET" || request.method === "HEAD") &&
  (request.headers.get("accept") ?? "").toLowerCase().includes("text/markdown");

/**
 * The rewritten request when the client asked for the homepage in markdown, or null when it did
 * not. Only the homepage is rewritten: it is the page whose content *is* the brief, and
 * `/brief.md` is its published Markdown form.
 */
export const negotiateMarkdown = (request: Request): Request | null => {
  if (!asksForMarkdown(request)) return null;
  const url = new URL(request.url);
  if (url.pathname !== "/") return null;
  return new Request(new URL(BRIEF_MARKDOWN_PATH, url), {
    method: request.method,
    headers: request.headers,
  });
};

const isHtml = (response: Response) => (response.headers.get("content-type") ?? "").includes("text/html");

/**
 * The page in the type the client asked for: Markdown when it asked, otherwise the HTML as it is.
 * One address now has two answers, so both say what they vary by. A page with no main content,
 * or one that would not convert, keeps its HTML.
 */
export const inRequestedType = async (request: Request, response: Response): Promise<Response> => {
  const negotiated = isHtml(response) || (response.headers.get("content-type") ?? "").includes("text/markdown");
  if (!negotiated) return response;
  const headers = new Headers(response.headers);
  headers.append("Vary", "Accept");
  const answer = { status: response.status, statusText: response.statusText, headers };
  if (!isHtml(response) || !asksForMarkdown(request)) return new Response(response.body, answer);

  const html = request.method === "HEAD" ? null : await response.text();
  const markdown = html === null ? null : await pageToMarkdown(html, request.url).catch((error: unknown) => {
    console.error("[markdown] a page would not convert", new URL(request.url).pathname, error);
    return null;
  });
  if (html !== null && markdown === null) return new Response(html, answer);
  headers.set("Content-Type", "text/markdown; charset=utf-8");
  headers.delete("Content-Length");
  /* Preloads for the HTML page's fonts. */
  headers.delete("Link");
  return new Response(markdown === null ? null : `${markdown}\n\n---\n\n${renderUseConstraintMarkdown()}\n`, answer);
};

/** Adds the agent discovery links to HTML responses; every other type passes through. */
export const withAgentDiscoveryLinks = (response: Response): Response => {
  if (!isHtml(response)) return response;
  const headers = new Headers(response.headers);
  // appends, not sets: a response that already carries a Link keeps it.
  headers.append("Link", `<${resolveSiteUrl()}${WHETHER_AGENT_MANIFEST_PATH}>; rel="describedby"; type="application/json"`);
  headers.append("Link", `<${resolveSiteUrl()}/llms.txt>; rel="describedby"; type="text/plain"`);
  headers.append("Link", `<${resolveSiteUrl()}${BRIEF_MARKDOWN_PATH}>; rel="alternate"; type="text/markdown"`);
  // RFC 9727 §3: the catalog of this origin's APIs, by the relation registered for it.
  headers.append("Link", `<${resolveSiteUrl()}${API_CATALOG_PATH}>; rel="api-catalog"`);
  headers.append("Link", `<${resolveSiteUrl()}${AI_CATALOG_PATH}>; rel="ai-catalog"`);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};
