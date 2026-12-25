import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import RootLayout from "../../../app/layout";
import SharePage from "../../../app/share/page";
import { BoardSlideVersion } from "../../../app/share/shareFiles";
import { siteUrl } from "../../../lib/siteUrl";
import { attributesOf, countOf, textsOf } from "../../fixtures/htmlQuery";
import { renderHome } from "../../fixtures/renderHome";
import { mountRouter, renderToHtml } from "../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
/* The share page's format picker and the brief's subscribe form read the router. */
mountRouter();

/*
 * Until 2026-10-08 the site offered to share one week in five places: the brief's "Do
 * and share" slide and image buttons, the plan's "Share the brief" step, Trust's "Cite
 * this guidance" and "Meeting snippet", /share itself, and each frozen week's own copy
 * panel. /share holds every format now. The brief and Trust (since 2026-11-11) and
 * Decide (since 2026-10-09) reach it through the header and the footer, as every page
 * does. A frozen week keeps its date-pinned panel, because /share carries
 * the current week and cannot copy a past one.
 */

const shareLinksIn = (html: string) => textsOf(html, 'a[href="/share"]');

describe("no reading page repeats the header's way to /share", () => {
  it("the brief reaches /share through the header and the footer, with no closing line of its own", async () => {
    // The closing "Share or embed this →" line went on 2026-11-11: the header and the
    // footer carry the same link a few hundred pixels away, and the card's brief number
    // already links the published brief the line named second.
    for (const options of [{}, { searchParams: { month: "3", year: "2023" } }]) {
      assert.deepEqual(shareLinksIn(await renderHome(options)), []);
    }
    const frame = await renderToHtml(RootLayout({ children: null }));
    assert.equal(countOf(frame, 'header button[aria-label="Share this page"]'), 1);
    assert.equal(countOf(frame, 'footer a[href="/share"]'), 1);
  });

  it("Decide has no share step and no closing share card", async () => {
    const { buildPlanningPageModel } = await import("../../../app/operate/planningPageModel");
    const { reportShellModel } = await buildPlanningPageModel();
    assert.equal(reportShellModel.actions, undefined, "no hero action and no next-step card");
    const { default: OperatePage } = await import("../../../app/operate/page");
    const html = await renderToHtml(await OperatePage({}));
    assert.equal(countOf(html, "#ops-playbook"), 1, "the plan's own steps are drawn");
    assert.equal(countOf(html, "#ops-export-briefs"), 0, "the share step is gone");
    assert.deepEqual(attributesOf(html, "a", "href").filter((href) => /^\/share(?:[?#]|$)/.test(href)), [], "and so is the card");
  });

  it("Why this guidance drops the citation and the meeting snippet, and links /share only through the header and footer", async () => {
    const html = await renderToHtml(await (await import("../../../app/signals/page")).default({}));
    assert.ok(!html.includes('id="sources-freshness"'), "no Cite this guidance section");
    assert.ok(!html.includes('id="meeting-snippet"'), "no Meeting snippet section");
    assert.deepEqual(shareLinksIn(html), [], "the header and the footer link /share; the page does not repeat it");
  });

  it("a frozen week keeps its own date-pinned copy panel and adds no /share link", async () => {
    const { default: BriefPage } = await import("../../../app/brief/[week]/page");
    const html = await renderToHtml(await BriefPage({ params: Promise.resolve({ week: "2026-w45" }) }));
    assert.deepEqual(textsOf(html, "button").filter((label) => label.startsWith("Copy")), ["Copy Slack update", "Copy permanent link"]);
    assert.ok(textsOf(html, "main").join(" ").includes("/brief/2026-w45"), "the text it copies links the week it is about");
    assert.deepEqual(shareLinksIn(html), []);
  });
});

describe("/share holds what the other pages stopped carrying", () => {
  it("offers the citation, and the slide and card clipboard buttons", async () => {
    const share = await renderToHtml(await SharePage());
    assert.equal(countOf(share, "#citation"), 1, "the citation is a format");
    assert.ok(textsOf(share, "button").includes("Copy image"));
    /* The slide's buttons are drawn once a reader picks the board, which no render here does. */
    assert.deepEqual(textsOf(await renderToHtml(<BoardSlideVersion />), "button"), ["Copy as a slide"]);
  });

  it("links the API, MCP and RSS from /share", async () => {
    const hrefs = attributesOf(await renderToHtml(await SharePage()), "main a", "href");
    assert.ok(hrefs.includes("/api-docs"), "the API and MCP docs");
    assert.ok(hrefs.includes(`${siteUrl}/feed.xml`), "the feed");
  });
});
