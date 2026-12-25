import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/*
 * /trust/inputs: one row per input with its newest figure, where it came from and a
 * stale flag, then what moved since Monday and how far each move shifted the scores.
 * With no stored readings (as here) every row falls back to the copy the site ships.
 */

const render = async () => {
  const page = await import("../../../app/trust/inputs/page");
  return renderToStaticMarkup(await page.default());
};

describe("/trust/inputs", () => {
  it("draws both sections the rail points at, in order", async () => {
    const html = await render();
    const freshness = html.indexOf('id="input-freshness"');
    const moves = html.indexOf('id="week-moves"');
    assert.ok(freshness !== -1 && moves !== -1, "both sections render");
    assert.ok(freshness < moves, "freshness comes first");
  });

  it("gives every input a row with a status, and flags stale ones", async () => {
    const html = await render();
    const rows = html.match(/data-input-row=/g) ?? [];
    assert.equal(rows.length, 16, "ten stored series and the six startup-market series");
    assert.match(html, /data-input-status="stale"/, "the hand-updated startup series are older than their window");
    assert.match(html, /data-stale-flag/, "a stale input raises the callout at the top");
  });

  it("names where FRED comes from before using the abbreviation", async () => {
    const html = await render();
    const fullName = html.indexOf("Federal Reserve Economic Data");
    assert.ok(fullName !== -1 && fullName < html.indexOf("FRED"), "FRED is spelled out first");
  });

  it("links back to the source summary on /trust", async () => {
    const html = await render();
    assert.match(html, /href="\/signals#source-board"/);
  });
});
