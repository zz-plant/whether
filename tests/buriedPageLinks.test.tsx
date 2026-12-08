import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeMoreLinks } from "../app/components/home/HomeMoreLinks";

/* Pages that sat footer-only or inside a fold from the home page (2026-12-04, PR 1902). */
describe("pages that sat too many clicks deep", () => {
  it("the home page links the runway planner and the answers beside the plan button", () => {
    const html = renderToStaticMarkup(<HomeMoreLinks />);
    assert.match(html, /href="\/operate\/financial"/);
    assert.match(html, /href="\/resources#answers"/);
    const source = readFileSync("app/page.tsx", "utf8");
    assert.ok(
      source.indexOf("<HomeMoreLinks") > source.indexOf("Build this week’s plan →"),
      "the links follow the plan button (the card's next step), which stays the one button",
    );
  });

  it("/share#embed, where /embed and the API page point, is a section the page draws", () => {
    assert.match(readFileSync("app/share/page.tsx", "utf8"), /<section id="embed"/);
    assert.match(readFileSync("app/api-docs/page.tsx", "utf8"), /id="embed"/);
  });
});
