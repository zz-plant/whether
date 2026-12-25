import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "bun:test";
import SearchPage, { metadata } from "../../../app/search/page";
import { resolveSearchCommandHref } from "../../../app/search/searchCommand";
import { searchIndex } from "../../../lib/search/searchIndex";
import { isSearchTelemetryEvent, trackSearch } from "../../../lib/searchTelemetry";
import { noindexRobots } from "../../../lib/seo/indexationPolicy";
import { requestUrl } from "../../fixtures/requestTarget";
import { attributesOf, countOf, textsOf } from "../../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../../fixtures/renderPage";

mountRouter("/search");

const originalFetch = globalThis.fetch;

/** Records what would leave the browser or the server, and answers it. */
const recordRequests = () => {
  const requests: { url: string; body: unknown }[] = [];
  const answer = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: requestUrl(input), body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
    return new Response("{}");
  };
  globalThis.fetch = Object.assign(answer, { preconnect: () => {} });
  return requests;
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const search = async (q?: string, job?: string) =>
  renderToHtml(await SearchPage({ searchParams: Promise.resolve({ ...(q ? { q } : {}), ...(job ? { job } : {}) }) }));

/*
 * /search answered every request with a 308: to the toolkit library on an empty
 * query, and otherwise to whichever hub the top match belonged to. A reader
 * never saw what matched or whether anything had, and the intent behind the
 * search left no trace anywhere.
 */
describe("/search", () => {
  it("renders results instead of redirecting", async () => {
    const matches = searchIndex("hiring");
    assert.ok(matches.length > 1);
    const html = await search("hiring");
    assert.deepEqual(textsOf(html, "main output"), [`${matches.length} results`]);
    const hrefs = attributesOf(html, "main li a", "href");
    for (const match of matches) assert.ok(hrefs.includes(match.href), `${match.title} is not on the page`);

    assert.match(textsOf(await search(), "main").join(" "), /Start from what you're deciding/, "an empty query is a page too");
    assert.match(textsOf(await search("zzzz"), "main").join(" "), /Nothing matched “zzzz”/, "and so is one that matches nothing");
  });

  /*
   * Recorded from the browser, not from this render. A render is not an action:
   * a prefetch, a retry after an error boundary, or a crawler following the
   * page each add a row to the zero-result rate the stream exists to measure.
   */
  it("records the shape of a search from the client, not during the render", async () => {
    const requests = recordRequests();
    await search("hiring");
    await search("zzzz");
    assert.deepEqual(requests, [], "the route writes no telemetry while rendering");

    trackSearch({ routedJob: null, resultCount: 0, filtered: false, zeroResults: true });
    assert.deepEqual(requests, [
      { url: "/api/telemetry/search", body: { type: "search", routedJob: null, resultCount: 0, filtered: false, zeroResults: true } },
    ]);
  });

  it("refuses a payload carrying any key beyond the four it promises to hold", () => {
    const valid = { type: "search", routedJob: "check", resultCount: 3, filtered: false, zeroResults: false };

    assert.ok(isSearchTelemetryEvent(valid));
    assert.ok(!isSearchTelemetryEvent({ ...valid, query: "should we hire" }));
    assert.ok(!isSearchTelemetryEvent({ ...valid, resultCount: -1 }));
    assert.ok(!isSearchTelemetryEvent({ ...valid, type: "other" }));
  });

  it("keeps the redirect target as an offered action rather than a forced one", async () => {
    for (const query of ["rollback", "confidence", "hiring"]) {
      const html = await search(query);
      assert.equal(textsOf(html, "#search-command-heading")[0], "Go straight there");
      assert.deepEqual(
        attributesOf(html, "[aria-labelledby=search-command-heading] a", "href"),
        [resolveSearchCommandHref(query, searchIndex(query))],
        `${query}: the link goes where the redirect used to`,
      );
    }
  });

  /*
   * The form keeps its `action` and its submit button, so a browser with no
   * JavaScript still gets the GET form the page always was — and the page still
   * renders `?q=` on the server. Typing is the improvement, not the mechanism.
   */
  it("still works as a plain GET form", async () => {
    const html = await search(" hiring ", "check");
    const form = 'form[action="/search"]:not([method])';
    assert.equal(countOf(html, `${form} button[type=submit]`), 1);
    assert.deepEqual(attributesOf(html, `${form} input[name=q]`, "value"), ["hiring"], "the server still resolves the query it was given");
    assert.deepEqual(attributesOf(html, `${form} input[name=job]`, "value"), ["check"], "and keeps the filter it was given");
  });

  /*
   * The two below are timers and navigations in effects, which run in a browser
   * alone, so they are read from the source.
   *
   * The trap instant search sets for this stream. It measures a zero-result
   * *rate*, and every prefix of every word is a zero-result, so recording per
   * keystroke would make "hirin" count as someone failing to find anything and
   * the denominator meaningless.
   */
  const results = readFileSync(new URL("../../../app/search/searchResults.tsx", import.meta.url), "utf8");

  it("records a settled query rather than a keystroke", () => {
    assert.match(results, /<SearchTelemetry\s+query=\{settledQuery\}/);
    assert.match(results, /setTimeout\(\(\) => setSettledQuery/);
    assert.doesNotMatch(results, /<SearchTelemetry\s+query=\{query\}/);
  });

  /* A history entry per keystroke turns the back button into a rubout key, and
     a search nobody can send anyone is not a result. */
  it("keeps the URL as the result, without a history entry per keystroke", () => {
    assert.match(results, /router\.replace\(/);
    assert.doesNotMatch(results, /router\.push\(/);
  });

  it("stays out of the index", () => {
    assert.deepEqual(metadata.robots, noindexRobots);
  });
});
