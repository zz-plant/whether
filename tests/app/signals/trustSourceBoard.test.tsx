import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { MethodSection } from "../../../app/about/methodSection";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/* /signals mounts a month picker that reads the router, which renderToStaticMarkup never mounts.
   Without this the file passed only when a suite that installs the same mock ran first. */
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

/*
 * The sources were folded at the foot of /trust, then led it. /signals holds them now
 * (2026-12-23), open, right after how the scores are worked out.
 */

/** True when `index` sits inside an open-tag-to-close-tag span of some <details>. */
const insideDetails = (html: string, index: number) => {
  const before = html.slice(0, index);
  return (before.match(/<details/g) ?? []).length > (before.match(/<\/details>/g) ?? []).length;
};

const renderPage = async () => {
  const page = await import("../../../app/signals/page");
  return renderToStaticMarkup(await page.default({}));
};

describe("/signals shows its open source board", () => {
  it("puts one row per source after how the scores are worked out, outside any fold", async () => {
    const html = await renderPage();
    const formula = html.indexOf('id="formula-reference"');
    const board = html.indexOf('id="source-board"');
    const method = html.indexOf('href="/about#method"');

    assert.ok(formula !== -1 && formula < board, "the sources follow the score derivation");
    assert.ok(board < html.lastIndexOf('href="/about#method"'), "and comes before the one-line link to the method");
    assert.ok(method !== -1, "/signals links to the method on /about");
    assert.doesNotMatch(html, /id="framework"/, "the method itself lives on /about");
    assert.equal(insideDetails(html, board), false, "the board is not behind a disclosure");
    assert.equal((html.match(/data-source-row=/g) ?? []).length, 5, "every source has a row");
    for (const source of ["Treasury", "Market stress", "Inflation", "Labor", "Startup/private markets"]) {
      assert.match(html, new RegExp(`data-source-row="${source}"`));
    }
    // The verdict stays in the strip; the board says what it was judged from.
    assert.doesNotMatch(html, /Detailed verification &amp; sources/);
  });

  it("lists the rail in the order the page draws its sections", async () => {
    const { buildSignalsPageModel } = await import("../../../app/signals/evidencePageModel");
    const { sectionLinks } = await buildSignalsPageModel();
    const html = await renderPage();
    const positions = sectionLinks.map((link) => ({
      label: link.label,
      at: html.indexOf(`id="${link.href.slice(1)}"`),
    }));

    for (const { label, at } of positions) assert.ok(at !== -1, `${label} renders the section it points at`);
    for (let index = 1; index < positions.length; index += 1) {
      const previous = positions[index - 1];
      const current = positions[index];
      assert.ok(previous && current);
      assert.ok(
        previous.at < current.at,
        `${previous.label} comes before ${current.label} on the page, as in the rail`,
      );
    }
  });
});

describe("/about folds the method's essay and the blank form", () => {
  it("keeps the worked example open and the essay and form behind disclosures", () => {
    const html = renderToStaticMarkup(<MethodSection />);

    assert.equal(insideDetails(html, html.indexOf("In practice")), false, "the worked example is open");
    for (const folded of ["write down when you would pause", "check your cash position", "When you will check", "No signup or data collection"]) {
      const at = html.indexOf(folded);
      assert.ok(at !== -1, `${folded} still renders, for find-in-page and the redirects`);
      assert.equal(insideDetails(html, at), true, `${folded} is folded`);
    }
  });

  it("puts the /template anchor on the form's own disclosure, so a link opens it", () => {
    const html = renderToStaticMarkup(<MethodSection />);
    assert.match(html, /<details[^>]*id="template"/);
  });
});
