import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import ApiDocsPage from "../../app/api-docs/page";
import SharePage from "../../app/share/page";
import { countOf } from "../fixtures/htmlQuery";
import { renderHome } from "../fixtures/renderHome";
import { mountRouter, renderToHtml } from "../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

describe("pages that sat too many clicks deep", () => {
  it("keeps the home page free of redundant pre-footer shortcut rails while keeping one primary plan button", async () => {
    const page = await renderHome();
    assert.equal(countOf(page, "main .weather-button-primary"), 1, "one primary button on /");
    assert.equal(countOf(page, "[data-home-close]"), 0, "no redundant pre-footer shortcut bar above the footer");
  });

  it("/share#embed, where /embed and the API page point, is a section the page draws", async () => {
    assert.equal(countOf(await renderToHtml(await SharePage()), "section#embed"), 1);
    assert.equal(countOf(await renderToHtml(ApiDocsPage()), "#embed"), 1);
  });
});
