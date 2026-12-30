import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { AskWhether } from "../../../app/components/agent/AskWhether";
import { PortfolioWhiteLabelStudio } from "../../../app/share/portfolioWhiteLabelStudio";

const week = { assessment: { regime: "SCARCITY", scores: { tightness: 90, riskAppetite: 48 } }, recordDate: "2026-12-28" } as const;

/* The triage once said "Nothing is uploaded" beside a button that uploaded the rows (2026-12-30).
   It scores them on the page now, so the words beside each box are held to what the box does. */
describe("a box says where what you type goes", () => {
  it("says the portfolio rows stay in the browser", () => {
    const html = renderToStaticMarkup(<PortfolioWhiteLabelStudio week={week} />);
    assert.match(html, /Scored in your browser\. Nothing is uploaded or stored\./);
    assert.doesNotMatch(html, /our server/);
  });

  it("says a question goes into the page's address", () => {
    assert.match(renderToStaticMarkup(<AskWhether />), /goes into this page\u2019s address, so leave out names and figures/);
  });
});
