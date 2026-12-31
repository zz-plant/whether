import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GlobalHeaderActionsClient } from "../../../app/components/globalHeaderActionsClient";
import { GlobalHeaderRouteGate } from "../../../app/components/globalHeaderRouteGate";
import { hasVisibleActiveNavLink, resolveGlobalHeaderRouteLabel } from "../../../lib/navigation/globalHeader";
import { attributesOf, textsOf } from "../../fixtures/htmlQuery";
import { mountRouter, renderToHtml } from "../../fixtures/renderPage";

/**
 * The header may drop the route label beside the wordmark only where a group
 * tab marks the route. Every grouped page and route family does; utility and
 * legal routes — `/about`, `/share`, `/api-docs` — sit outside the groups, so the
 * label comes back for those.
 */

describe("route context in the global header", () => {
  it("reports a visible active link for every route in a header group, nested routes included", () => {
    for (const pathname of ["/", "/signals", "/signals/capital-tightness-watch", "/operate", "/trust/inputs", "/history", "/history/compare", "/brief/2026-w31"]) {
      assert.equal(hasVisibleActiveNavLink(pathname), true, pathname);
    }
  });

  /* Guides has no header tab since 2026-11-25, so its pages keep the label beside the wordmark. */
  it("reports none for Guides, utility and unlisted routes, which then keep their label", () => {
    for (const pathname of ["/resources", "/resources/some-article", "/answers/x", "/roles", "/companies", "/research/advice-vs-market", "/about", "/share", "/api-docs"]) {
      assert.equal(hasVisibleActiveNavLink(pathname), false, pathname);
      // Whatever the header falls back to must actually name something.
      const label = resolveGlobalHeaderRouteLabel(pathname);
      assert.ok(label && label !== "Page", `${pathname} resolves a label`);
    }
  });

  it("renders that fallback in the header, gated on the same helper", async () => {
    /* The label under the wordmark: on a phone always, from `md` only where no tab marks the route. */
    for (const pathname of ["/", "/signals", "/history/compare", "/brief/2026-w31", "/about", "/share", "/api-docs", "/resources", "/roles"]) {
      mountRouter(pathname);
      const html = await renderToHtml(createElement(GlobalHeaderRouteGate));
      const [wordmark, label] = textsOf(html, 'header a[href="/"] span');
      assert.equal(wordmark, "Whether");
      assert.equal(label, resolveGlobalHeaderRouteLabel(pathname), pathname);
      const phoneOnly = attributesOf(html, 'header a[href="/"] span', "class")[1]?.split(/\s+/).includes("md:hidden");
      assert.equal(phoneOnly, hasVisibleActiveNavLink(pathname), `${pathname}: the label shows on a desktop exactly where no tab marks the route`);
    }
  });
});

describe("the header action group does not clip its children", () => {
  it("renders flat Forecast ink controls without a clipping dark cage or sky chrome", () => {
    const html = renderToStaticMarkup(GlobalHeaderActionsClient());
    const classes = attributesOf(html, "*", "class").join(" ");

    assert.doesNotMatch(classes, /overflow-hidden/);
    assert.doesNotMatch(classes, /bg-slate-900|border-slate-800|sky-400/);
    const controls = attributesOf(html, "button", "class");
    assert.equal(controls.length, 3, "Search, Share, and Theme");
    for (const control of controls) assert.match(control, /weather-focus-ring/, "controls carry the shared focus treatment");
  });
});
