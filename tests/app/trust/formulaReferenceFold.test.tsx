import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FormulaReference } from "../../../app/trust/formulaReference";

/*
 * The method is one fold on /signals (2026-12-23). It keeps three properties: the summary names
 * what is behind it, everything in it is server-rendered, so search and find-in-page reach it,
 * and the URL can open it (`?derivation=1` gives the `open` attribute on first paint).
 */
const render = (props: Partial<Parameters<typeof FormulaReference>[0]> = {}) =>
  renderToStaticMarkup(<FormulaReference {...props} />);

describe("the method's fold", () => {
  it("folds behind a summary that names what is behind it, content still server-rendered", () => {
    const html = render();
    assert.match(html, /<details[^>]*class="[^"]*weather-auto-chevron/, "a chevron details carries the fold");
    assert.match(html, /The method: four steps, then the exact arithmetic/);
    assert.match(html, /1\. Take two things from public U\.S\. market data\./);
    assert.match(html, /4\. Turn the two scores into conditions\./);
    assert.doesNotMatch(html, /<details[^>]*\bopen\b/, "closed unless the link asks");
  });

  it("opens from the URL on first paint", () => {
    assert.match(render({ methodOpen: true }), /<details[^>]*\bopen\b/);
  });
});
