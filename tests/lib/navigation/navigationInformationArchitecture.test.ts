import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { createElement } from "react";
import { ShareRail } from "../../../app/components/shareRail";
import RootLayout from "../../../app/layout";
import sitemap from "../../../app/sitemap";
import { resolveGlobalHeaderRouteLabel } from "../../../lib/navigation/globalHeader";
import {
  contentSections,
  headerNavigationGroups,
  headerUtilityLinks,
  navigationGroupByKey,
  navigationGroups,
  navigationLabelByPath,
  navigationPages,
  pagesInGroup,
  utilityLinks,
} from "../../../lib/navigation/informationArchitecture";
import { pathMatchesLink } from "../../../lib/navigation/pathMatching";
import { siteUrl } from "../../../lib/siteUrl";
import { attributesOf, textsOf } from "../../fixtures/htmlQuery";
import { renderOverlay } from "../../fixtures/renderOverlay";
import { mountRouter, renderToHtml } from "../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

/*
 * The 2026-10-08 regrouping: four groups in the header, each with a hub and its
 * own pages, and the utility links beside them rather than in a More menu. The
 * groups were "This week, Decide, Record, Guides" then and are "This week, Plan,
 * History, Guides" since 2026-10-28; the code keys kept the first names.
 */
describe("navigation groups", () => {
  it("keeps four groups, in this order, each on its hub", () => {
    assert.deepEqual(
      navigationGroups.map((group) => [group.label, group.href]),
      [
        ["This week", "/"],
        ["Plan", "/operate"],
        ["History", "/history"],
        ["Guides", "/resources"],
      ],
    );
  });

  /* 2026-11-25: the weekly habit is in the header; Guides, which search brings readers
     to, is in the footer, the Menu sheet and the palette. */
  it("puts three of them in the header and leaves Guides out", () => {
    assert.deepEqual(headerNavigationGroups.map((group) => group.label), ["This week", "Plan", "History"]);
    assert.equal(navigationGroupByKey.guides.inHeader, false);
  });

  it("gives every group a distinct one-key jump that no other shortcut binds", () => {
    const keys = navigationGroups.map((group) => group.shortcut);
    assert.equal(new Set(keys).size, keys.length);
    // C copies the brief, F toggles focus, J and K move between sections, S (with
    // shift) opens the share rail, / and ? are search and help.
    for (const key of keys) {
      assert.ok(!["c", "f", "j", "k", "s", "/", "?"].includes(key), `${key} is already bound`);
    }
  });

  it("keeps each group's pages in order, hub first", () => {
    assert.deepEqual(
      Object.fromEntries(navigationGroups.map((group) => [group.key, pagesInGroup(group.key).map((page) => page.href)])),
      {
        "this-week": ["/", "/signals"],
        decide: ["/operate", "/operate/financial"],
        record: ["/history"],
        guides: ["/resources", "/roles", "/companies", "/research/advice-vs-market"],
      },
    );
    for (const group of navigationGroups) {
      assert.equal(pagesInGroup(group.key)[0]?.href, group.href, `${group.label}'s first page is its hub`);
    }
  });

  it("names a group's hub page by the group's name, so one address has one name", () => {
    for (const group of navigationGroups) {
      const hub = navigationPages.find((page) => page.href === group.href);
      assert.equal(hub?.label, group.label, `${group.href} is "${group.label}" in the header and "${hub?.label}" below it`);
    }
  });

  it("calls /signals 'Why this guidance?', the one page for what the two before it answered", () => {
    assert.equal(navigationLabelByPath["/signals"], "Why this guidance?");
    assert.ok(!navigationPages.some((page) => page.href === "/trust"), "/trust redirects here");
  });

  /* Under History until 2026-11-25. It studies what others advised, not the product's own
     past calls, so it is a longer answer (Guides) rather than the record (History). */
  it("files Advice vs. market under Guides as a secondary page, not a primary tab", () => {
    const concepts = navigationPages.find((page) => page.href === "/research/advice-vs-market");
    assert.equal(concepts?.group, "guides");
    assert.equal(concepts?.placement, "secondary");
    assert.ok(!utilityLinks.some((link) => String(link.href) === "/research/advice-vs-market"), "not a utility link");
  });

  it("keeps Roles and Companies as secondary pages under Guides, not primary tabs", () => {
    assert.deepEqual(
      pagesInGroup("guides").map((page) => [page.href, page.label, page.placement]),
      [
        ["/resources", "Guides", "tab"],
        ["/roles", "Roles", "secondary"],
        ["/companies", "Companies", "secondary"],
        ["/research/advice-vs-market", "Advice vs. market", "secondary"],
      ],
    );
    // Their pages under them are the group's through the page, not a member prefix or a content section.
    const owned = new Set<string>(["/roles", "/companies"]);
    assert.ok(!navigationGroupByKey.guides.memberPrefixes.some((prefix) => owned.has(prefix)));
    assert.ok(!contentSections.some((section) => owned.has(section.prefix)));
  });

  /* 2026-11-25: the SaaS basket and the calibration study are sections now, of the runway
     planner and of History, and their old addresses redirect to them. */
  it("lists the basket and the calibration study as sections, not pages", () => {
    const hrefs = new Set<string>(navigationPages.map((page) => page.href));
    assert.ok(!hrefs.has("/comps") && !hrefs.has("/calibration"));
    /* History is one page, so its footer column names its sections, the study among them. */
    assert.deepEqual(
      navigationGroupByKey.record.footerLinks.map((link) => link.href),
      ["/history#published-briefs", "/history#confidence-record"],
    );
  });

  it("reaches the sources and the score derivation on /signals from History", () => {
    assert.deepEqual(
      navigationGroupByKey.record.crossLinks.map((link) => link.href),
      ["/signals#source-board", "/signals#formula-reference"],
    );
  });

  /*
   * One URL, one name. `/history/compare` was "Compare periods" in the loop and
   * "Macro Analogs" in the utility row, and later "Compare" and "Compare periods"
   * side by side in the footer.
   */
  it("gives each route exactly one label across every navigation surface", () => {
    const labelsByPath = new Map<string, Set<string>>();
    for (const entry of [...navigationGroups, ...navigationPages, ...utilityLinks]) {
      const path = entry.href.split(/[#?]/)[0];
      if (path === undefined) continue;
      let labels = labelsByPath.get(path);
      if (!labels) {
        labels = new Set();
        labelsByPath.set(path, labels);
      }
      labels.add(entry.label);
    }

    const conflicts = [...labelsByPath.entries()]
      .filter(([, labels]) => labels.size > 1)
      .map(([path, labels]) => `${path} is called ${[...labels].map((l) => `"${l}"`).join(" and ")}`);

    assert.deepEqual(conflicts, [], `\n${conflicts.join("\n")}\n`);
  });

  it("lists no page twice", () => {
    const hrefs = navigationPages.map((page) => page.href);
    assert.equal(new Set(hrefs).size, hrefs.length);
  });

  it("matches legacy aliases for the active tab", () => {
    assert.ok(pathMatchesLink("/signals", "/evidence"));
    assert.ok(pathMatchesLink("/signals", "/evidence/capital-tightness-watch"));
    assert.ok(pathMatchesLink("/operate", "/planning"));
    assert.ok(pathMatchesLink("/operate", "/planning/financial"));
    assert.ok(!pathMatchesLink("/resources", "/resolve"), "Resolve is a redirect, not an alias");
  });
});

describe("utility links", () => {
  it("draws About in the header utility row and routes Share through the single Share action", () => {
    assert.deepEqual(
      headerUtilityLinks.map((link) => [link.label, link.href]),
      [["About", "/about"]],
    );
    const share = utilityLinks.find((link) => link.href === "/share");
    assert.ok(share, "/share remains in the utility links for footer, mobile sheet, and palette");
    assert.equal(share.header, null, "Share is not duplicated beside the masthead Share button");
    const rail = renderOverlay(createElement(ShareRail, { onClose: () => {} }));
    assert.ok(attributesOf(rail, "a", "href").includes("/share"), "ShareRail links directly to /share");
  });

  /* Until 2026-10-23 no page, nav or palette linked /contact — only the sitemap
     named it. The footer brand row, the phone's More sheet and the palette all
     render this array, so membership is reachability. */
  it("keeps Contact reachable from the footer, the sheet and the palette", () => {
    const contact = utilityLinks.find((link) => link.href === "/contact");
    assert.ok(contact, "/contact is in the utility links");
    assert.equal(contact.header, null, "the header's text row does not carry it");
  });

  it("leaves no page in a utility link that a group already owns", () => {
    const grouped = new Set<string>(navigationPages.map((page) => page.href));
    for (const link of utilityLinks) {
      assert.ok(!grouped.has(link.href), `${link.href} is a grouped page and a utility link`);
    }
  });
});

/*
 * The footer used to hand-list its own copy of the utility row. The copies
 * drifted, and a utility page ended up in the IA but not in the footer,
 * reachable solely from a header dropdown.
 */
describe("footer mirrors the groups and the utility links", () => {
  /* The footer only: the header draws the same groups, and it has tests of its own. */
  const linksIn = (page: string, nav: string) => {
    const labels = textsOf(page, `footer nav[${nav}] a`);
    return attributesOf(page, `footer nav[${nav}] a`, "href").map((href, index) => [labels[index], href]);
  };

  it("renders the compact 2-column footer and utility links from the IA", async () => {
    const page = await renderToHtml(RootLayout({ children: null }));
    assert.deepEqual(
      linksIn(page, 'aria-label="About Whether"').slice(0, utilityLinks.length),
      utilityLinks.map((link) => [link.label, link.href]),
    );
    assert.deepEqual(
      attributesOf(page, "footer nav[aria-labelledby]", "aria-labelledby"),
      ["footer-product-heading", "footer-more-heading"],
    );
    assert.deepEqual(
      linksIn(page, 'aria-labelledby="footer-product-heading"'),
      navigationGroups.map((group) => [group.label, group.href]),
    );
    assert.deepEqual(
      linksIn(page, 'aria-labelledby="footer-more-heading"'),
      pagesInGroup("guides").slice(0, 4).map((link) => [link.label, link.href]),
    );
  });

  it("keeps every indexable linked page in the sitemap", async () => {
    const submitted = new Set((await sitemap({ programmaticEligible: true })).map((entry) => entry.url));
    // /search is deliberately noindex, so it is deliberately not in the sitemap, and
    // /decisions is one browser's own record with nothing to submit.
    const indexable = [...utilityLinks, ...navigationPages]
      .map((entry) => entry.href)
      .filter((href) => href !== "/search" && href !== "/decisions" && href !== "/");

    for (const href of indexable) {
      assert.ok(submitted.has(`${siteUrl}${href}`), `${href} is linked in the navigation but missing from the sitemap`);
    }
  });
});

/*
 * The header used to keep a private list of route families that no layer or
 * utility link claimed, which is how it came to read "Whether · Page" on the
 * citable weekly record. The IA module owns that list now.
 */
describe("content sections", () => {
  it("names every routed content family the pages and utilities do not", () => {
    const named = new Set<string>(contentSections.map((section) => section.prefix));
    for (const prefix of ["/answers", "/brief"]) {
      assert.ok(named.has(prefix), `${prefix} must be a named content section`);
    }
    // The advice study is a secondary page under Guides (at /research/advice-vs-market since
    // 2026-11-25), so the IA names it as a page rather than as an unclaimed content family.
    assert.ok(!named.has("/research/advice-vs-market"), "the advice study is claimed by a navigation page");
    // Contact is a utility link since 2026-10-23, so it reaches the footer, the
    // phone sheet and the palette from the one array instead of being named
    // only in the header's sublabel.
    assert.ok(!named.has("/contact"), "/contact is a utility link, not a content section");
  });

  it("does not overlap a page or a utility link", () => {
    const claimed = new Set<string>([...navigationPages.map((page) => page.href), ...utilityLinks.map((link) => link.href)]);
    for (const section of contentSections) {
      assert.equal(claimed.has(section.prefix), false, `${section.prefix} is claimed twice`);
    }
  });

  it("keeps the header out of the business of naming routes", () => {
    for (const section of contentSections) {
      assert.equal(resolveGlobalHeaderRouteLabel(section.prefix), section.label, `the header has a private name for ${section.prefix}`);
    }
  });
});
