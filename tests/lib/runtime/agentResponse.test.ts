import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { inRequestedType, negotiateMarkdown, withAgentDiscoveryLinks } from "../../../lib/runtime/agentResponse";
import { siteUrl } from "../../../lib/siteUrl";

/*
 * The two response-level handshakes worker/index.ts applies (lib/runtime/agentResponse.ts):
 * the homepage's markdown negotiation and the discovery Link headers on HTML responses.
 * The worker's own wiring is three lines; what can drift silently lives here.
 */

const htmlResponse = () =>
  new Response("<!doctype html><html><head></head></html>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  });

describe("markdown negotiation", () => {
  const get = (accept?: string, method = "GET", pathname = "/") =>
    new Request(`https://whether.work${pathname}`, {
      method,
      headers: accept ? { accept } : undefined,
    });

  it("rewrites the homepage to the Markdown brief when the client asks for text/markdown", () => {
    const rewritten = negotiateMarkdown(get("text/markdown"));
    assert.equal(rewritten?.url, "https://whether.work/brief.md");
    assert.equal(rewritten?.method, "GET");
  });

  it("negotiates when markdown is one type among several", () => {
    for (const accept of [
      "text/markdown, text/html;q=0.9",
      "text/html;q=0.1, text/markdown;q=0.9",
      "application/json, text/markdown",
    ]) {
      assert.equal(negotiateMarkdown(get(accept))?.url, "https://whether.work/brief.md", accept);
    }
  });

  it("leaves browsers, curl and prefetchers on the HTML homepage", () => {
    for (const accept of [undefined, "*/*", "text/html", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"]) {
      assert.equal(negotiateMarkdown(get(accept)), null, accept ?? "(no accept header)");
    }
  });

  it("rewrites only the homepage: other pages are converted after they render", () => {
    assert.equal(negotiateMarkdown(get("text/markdown", "GET", "/history")), null);
    assert.equal(negotiateMarkdown(get("text/markdown", "GET", "/answers/should-we-freeze-hiring")), null);
  });

  it("leaves writes alone", () => {
    assert.equal(negotiateMarkdown(get("text/markdown", "POST")), null);
  });

  it("carries the method and the rest of the headers through", () => {
    const rewritten = negotiateMarkdown(
      new Request("https://whether.work/", { method: "HEAD", headers: { accept: "text/markdown", "user-agent": "probe" } }),
    );
    assert.equal(rewritten?.method, "HEAD");
    assert.equal(rewritten?.headers.get("user-agent"), "probe");
    assert.equal(rewritten?.headers.get("accept"), "text/markdown");
  });
});

describe("a page in the type the client asked for", () => {
  const url = "https://whether.work/history/2018-q4";
  const page = () =>
    new Response("<html><head><title>Q4 2018</title></head><body><nav>Menu</nav><main><h1>Q4 2018</h1><p>Mostly Sunny.</p></main></body></html>", {
      headers: { "content-type": "text/html; charset=utf-8", "content-length": "9", Link: "</font.woff2>; rel=preload", Vary: "RSC" },
    });
  const ask = (accept: string, method = "GET") => new Request(url, { method, headers: { accept } });

  it("answers Markdown with the page's words, its address and the use constraint", async () => {
    const response = await inRequestedType(ask("text/markdown, text/html, */*"), page());
    const text = await response.text();
    assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
    assert.equal(response.headers.get("content-length"), null);
    assert.equal(response.headers.get("link"), null);
    assert.equal(response.headers.get("vary"), "RSC, Accept");
    assert.ok(text.includes(`url: "${url}"`), text);
    assert.ok(text.includes("# Q4 2018\n\nMostly Sunny."), text);
    assert.ok(text.includes("Not investment, legal, tax or employment advice"), text);
    assert.ok(!text.includes("Menu"), text);
  });

  it("leaves a browser its HTML, and says the address varies", async () => {
    const response = await inRequestedType(ask("text/html,application/xhtml+xml,*/*;q=0.8"), page());
    assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
    assert.equal(response.headers.get("vary"), "RSC, Accept");
    assert.ok((await response.text()).startsWith("<html>"));
  });

  it("keeps the status of a page that isn't there", async () => {
    const response = await inRequestedType(ask("text/markdown"), new Response("<main><h1>Page not found</h1></main>", { status: 404, headers: { "content-type": "text/html" } }));
    assert.equal(response.status, 404);
    assert.ok((await response.text()).includes("# Page not found"));
  });

  it("answers HEAD with the headers alone", async () => {
    const response = await inRequestedType(ask("text/markdown", "HEAD"), new Response(null, { headers: { "content-type": "text/html" } }));
    assert.equal(response.headers.get("content-type"), "text/markdown; charset=utf-8");
    assert.equal(await response.text(), "");
  });

  it("falls back to HTML for a page with no main content, and leaves data alone", async () => {
    const bare = await inRequestedType(ask("text/markdown"), htmlResponse());
    assert.equal(bare.headers.get("content-type"), "text/html; charset=utf-8");
    assert.ok((await bare.text()).startsWith("<!doctype html>"));
    const json = new Response("{}", { headers: { "content-type": "application/json" } });
    assert.equal(await inRequestedType(ask("text/markdown"), json), json);
  });
});

describe("discovery Link headers", () => {
  it("points an HTML response at the manifest, llms.txt and the Markdown brief", () => {
    const link = withAgentDiscoveryLinks(htmlResponse()).headers.get("Link") ?? "";
    assert.ok(link.includes(`<${siteUrl}/.well-known/whether-agent.json>; rel="describedby"`), link);
    assert.ok(link.includes(`<${siteUrl}/llms.txt>; rel="describedby"`), link);
    assert.ok(link.includes(`<${siteUrl}/.well-known/api-catalog>; rel="api-catalog"`), link);
    assert.ok(link.includes(`<${siteUrl}/.well-known/ai-catalog.json>; rel="ai-catalog"`), link);
    assert.ok(link.includes(`<${siteUrl}/brief.md>; rel="alternate"; type="text/markdown"`), link);
  });

  it("appends to a Link header the response already carries", () => {
    const response = new Response("<html></html>", {
      headers: { "content-type": "text/html", Link: '</other>; rel="prefetch"' },
    });
    const link = withAgentDiscoveryLinks(response).headers.get("Link") ?? "";
    assert.ok(link.includes('</other>; rel="prefetch"'), "the existing link survives");
    assert.ok(link.includes("/brief.md"), "the discovery links are added");
  });

  it("leaves non-HTML responses untouched", () => {
    const json = new Response("{}", { headers: { "content-type": "application/json" } });
    assert.equal(withAgentDiscoveryLinks(json).headers.get("Link"), null);
    const markdown = new Response("# b", { headers: { "content-type": "text/markdown" } });
    assert.equal(withAgentDiscoveryLinks(markdown).headers.get("Link"), null);
  });

  it("preserves status and body", async () => {
    const response = withAgentDiscoveryLinks(new Response("<html>x</html>", { status: 201, headers: { "content-type": "text/html" } }));
    assert.equal(response.status, 201);
    assert.equal(await response.text(), "<html>x</html>");
  });
});
