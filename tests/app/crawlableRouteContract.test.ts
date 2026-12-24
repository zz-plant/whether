import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { metadata as acceptableUseMetadata } from "../../app/acceptable-use-policy/page";
import { metadata as apiDocsMetadata } from "../../app/api-docs/page";
import { metadata as historyMetadata } from "../../app/history/page";
import RootLayout, { metadata as layoutMetadata } from "../../app/layout";
import { SaasMultiplesSection } from "../../app/operate/components/saasMultiplesSection";
import { metadata as adviceMetadata } from "../../app/research/advice-vs-market/page";
import { metadata as shareMetadata } from "../../app/share/page";
import { metadata as termsMetadata } from "../../app/terms-of-service/page";
import { countOf } from "../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../fixtures/renderPage";
import { requestUrl } from "../fixtures/requestTarget";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/*
 * Two properties a crawler depends on, both of which regressed silently before
 * because nothing asserted them: a page's substance has to be in the server-
 * rendered document, and a page has to name itself as its own canonical.
 *
 * The metadata is read as each page exports it. Only `"use client"` is read from
 * the source: it is a module-level fact that no render shows.
 */

const ROUTES_WITH_SELF_CANONICAL = [
  [historyMetadata, "/history"],
  [shareMetadata, "/share"],
  [apiDocsMetadata, "/api-docs"],
  [adviceMetadata, "/research/advice-vs-market"],
] as const;

/**
 * Source minus its comments.
 *
 * Every assertion below is about what a file *does*, and each of these files now
 * carries a comment explaining the defect it used to have — quoting the very
 * strings being searched for. Without this the first version of this suite failed
 * on its own documentation, which is the failure mode that teaches people to
 * loosen the assertion rather than keep it.
 */
const codeOf = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "") // JSX comment blocks
    .replace(/\/\*[\s\S]*?\*\//g, "") //           block comments
    .replace(/^\s*\/\/.*$/gm, ""); //              whole-line comments

/** Next honours the directive only as the first statement, so that is where to look. */
const declaresUseClient = (path: string) => {
  const firstStatement = codeOf(path).split("\n").map((line) => line.trim()).find(Boolean);
  return firstStatement === '"use client";' || firstStatement === "'use client';";
};

describe("crawlable route contract", () => {
  /*
   * The root layout used to set `alternates: { canonical: "/" }`, and Next merges
   * metadata down the segment tree, so every page that did not override it named
   * the homepage as its canonical. These four were in the sitemap while doing so
   * — submitted for indexing by one file and disowned by another.
   */
  it("gives every sitemap-listed page its own canonical rather than inheriting one", () => {
    for (const [metadata, route] of ROUTES_WITH_SELF_CANONICAL) {
      assert.equal(metadata.alternates?.canonical, route, `${route} declares its own canonical instead of inheriting the layout's`);
    }
  });

  it("keeps the root layout from handing every page a canonical or an x-default", async () => {
    assert.equal(layoutMetadata.alternates, undefined, "the root layout does not set a canonical that every page inherits");
    const page = await renderToHtml(RootLayout({ children: null }));
    assert.equal(countOf(page, 'link[rel="canonical"], link[hreflang]'), 0, "the root layout does not point every page's x-default at the homepage");
  });

  /*
   * `/comps` was the app's only page-level client component, fetching `/api/comps`
   * from a `useEffect`. Every number the page exists to show — the medians, the
   * company count — was therefore absent from the server-rendered document, while
   * the page sat in the sitemap at the highest priority of any non-hub route.
   * Reading `fetchSaaSValuations` directly also drops a self-fetch of the origin
   * the page is served from, which is the rule the cron path already follows.
   */
  /* A section of the runway planner since 2026-11-25; the same rules hold for it. */
  it("renders the SaaS comps basket on the server", async () => {
    assert.ok(!declaresUseClient("app/operate/components/saasMultiplesSection.tsx"), "the basket is a server component");

    const upstream = globalThis.fetch;
    const asked: string[] = [];
    const recorded = (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push(requestUrl(input));
      return upstream(input, init);
    };
    globalThis.fetch = Object.assign(recorded, { preconnect: () => {} });
    try {
      const html = await renderToHtml(await SaasMultiplesSection());
      assert.match(html, /can’t reach the market data sources/, "an upstream outage reads as one, not as a basket of zeroes");
      assert.equal(countOf(html, "#saas-multiples"), 1);
    } finally {
      globalThis.fetch = upstream;
    }
    assert.ok(asked.length > 0, "the basket is read from the market data sources directly");
    assert.deepEqual(asked.filter((url) => url.includes("/api/comps")), [], "the basket does not fetch the origin it is served from");
  });

  /*
   * The layout's title template appends " | Whether". A page that also carries the
   * brand renders it twice ("Terms of Service — Whether | Whether").
   */
  it("does not carry the brand in page titles that the title template already suffixes", () => {
    for (const [route, { title }] of [
      ["/share", shareMetadata],
      ["/terms-of-service", termsMetadata],
      ["/acceptable-use-policy", acceptableUseMetadata],
      ["/history", historyMetadata],
    ] as const) {
      assert.ok(typeof title === "string" && title.length > 0, `${route} leaves the suffix to the template, so its title is plain`);
      assert.doesNotMatch(title, /Whether/, `${route} leaves the brand suffix to the layout's title template`);
    }
  });
});
