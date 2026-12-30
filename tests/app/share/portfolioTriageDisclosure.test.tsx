import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { AskWhether } from "../../../app/components/agent/AskWhether";
import { PortfolioWhiteLabelStudio } from "../../../app/share/portfolioWhiteLabelStudio";

/* Both post what the reader typed to this site. The triage said "Nothing is uploaded" beside the
   button that uploads the rows (2026-12-30), so the words beside each are held to what it does. */
describe("a box that sends what you type says so", () => {
  it("says the portfolio rows go to the server", () => {
    const html = renderToStaticMarkup(<PortfolioWhiteLabelStudio />);
    assert.match(html, /sends these rows to our server to be scored\. They aren\u2019t stored\./);
    assert.doesNotMatch(html, /Nothing is uploaded|Parsed in your browser/);
  });

  it("says a question goes into the page's address", () => {
    assert.match(renderToStaticMarkup(<AskWhether />), /goes into this page\u2019s address, so leave out names and figures/);
  });
});
