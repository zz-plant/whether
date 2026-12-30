import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import GlobalError from "../../app/global-error";

describe("a failure in the layout", () => {
  it("draws the site's own error page inside a document of its own", () => {
    const html = renderToStaticMarkup(<GlobalError error={new Error("Minified React error #418")} reset={() => undefined} />);
    assert.match(html, /^<html lang="en"[^>]*data-theme="(light|dark)"/);
    assert.match(html, /This page did not load/);
    assert.match(html, /Try again/);
  });
});
