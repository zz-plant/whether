import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import ApiDocsPage from "../../app/api-docs/page";
import SharePage from "../../app/share/page";
import { countOf, documentOrder } from "../fixtures/htmlQuery";
import { renderHome } from "../fixtures/renderHome";
import { mountRouter, renderToHtml } from "../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/* Pages that sat footer-only or inside a fold from the home page (2026-12-04, PR 1902). */
describe("pages that sat too many clicks deep", () => {
  it("the home page links the runway planner and the answers beside the plan button", async () => {
    const page = await renderHome();
    const order = [
      "main .weather-button-primary",
      '[data-home-close] a[href="/operate/financial"]',
      '[data-home-close] a[href="/resources#answers"]',
    ];
    assert.deepEqual(documentOrder(page, order), order, "the links follow the plan button (the card's next step)");
    assert.equal(countOf(page, "main .weather-button-primary"), 1, "which stays the one button");
    assert.equal(countOf(page, 'details:not([open]) a[href="/operate/financial"]'), 0, "and they are not inside a fold");
  });

  it("/share#embed, where /embed and the API page point, is a section the page draws", async () => {
    assert.equal(countOf(await renderToHtml(await SharePage()), "section#embed"), 1);
    assert.equal(countOf(await renderToHtml(ApiDocsPage()), "#embed"), 1);
  });
});
