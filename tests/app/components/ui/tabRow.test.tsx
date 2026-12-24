/**
 * The one tab row (app/components/ui/tabRow.tsx, 2026-12-16): the section tabs under the
 * header and the pill rows that switch a block's view are one piece, so the current tab is
 * marked one way, the others muted one way, and a new row cannot draw its own.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TabRow } from "../../../../app/components/ui/tabRow";
import { SectionTabs } from "../../../../app/components/sectionTabs";

const links = (html: string) => [...html.matchAll(/<a [^>]*>[\s\S]*?<\/a>/g)].map((match) => match[0]);

describe("the underline row", () => {
  const html = renderToStaticMarkup(
    <TabRow
      aria-label="Plan pages"
      data-section-tabs="plan"
      items={[
        { href: "/operate", label: "Plan", current: true },
        { href: "/operate/financial", label: "Runway planner", current: false },
      ]}
      secondary={[{ href: "/signals#sources", label: "Sources", current: false }]}
    />,
  );

  it("is a nav of links, named, with its hook", () => {
    assert.match(html, /^<nav aria-label="Plan pages" data-section-tabs="plan" class="[^"]*border-b[^"]*">/);
    assert.equal(links(html).length, 3);
    assert.doesNotMatch(html, /role="tab/, "links with aria-current, not a tablist");
  });

  it("marks the page shown, once, and rules it in the ink", () => {
    const current = links(html).filter((link) => /aria-current="page"/.test(link));
    assert.equal(current.length, 1);
    assert.match(current[0] ?? "", /href="\/operate"/);
    assert.match(current[0] ?? "", /border-\[var\(--app-text\)\] font-semibold/);
    for (const link of links(html).filter((link) => !/aria-current/.test(link))) {
      assert.match(link, /border-transparent/);
      assert.match(link, /text-\[var\(--app-text-muted\)\]/);
    }
  });

  it("scrolls sideways on a phone, bringing the current tab into view", () => {
    assert.match(html, /max-sm:overflow-x-auto/);
    assert.match(html, /<span hidden=""><\/span><\/nav>$/, "SectionTabsActiveInView closes the row");
  });

  it("sets secondary tabs after a rule, a size down and at the regular weight", () => {
    const rule = /<span class="flex shrink-0 items-center gap-4 border-l[^"]*">([\s\S]*?)<\/span>/.exec(html);
    assert.ok(rule, "the rule renders");
    assert.match(rule[1] ?? "", /href="\/signals#sources"/);
    assert.match(rule[1] ?? "", /text-fluid-sm/);
    assert.doesNotMatch(rule[1] ?? "", /font-medium/);
    assert.match(links(html)[1] ?? "", /text-sm[^"]*font-medium/, "a primary tab not shown keeps its medium weight");
  });

  it("draws no rule without secondary tabs", () => {
    const bare = renderToStaticMarkup(<TabRow items={[{ href: "/a", label: "A", current: true }, { href: "/b", label: "B", current: false }]} />);
    assert.doesNotMatch(bare, /border-l/);
  });
});

describe("the pill row", () => {
  const html = renderToStaticMarkup(
    <TabRow
      variant="pill"
      aria-labelledby="window-heading"
      className="gap-2 max-sm:hidden"
      items={[
        { key: "5y", href: "/history?span=5y", label: "5 years", current: true, scroll: false, "aria-label": "Show five years" },
        { key: "all", href: "/history?span=all", label: "All", current: false, "data-span": "all" },
      ]}
    />,
  );

  it("wraps, takes the row's own spacing and passes the link's props through", () => {
    assert.match(html, /^<nav aria-labelledby="window-heading" class="flex flex-wrap gap-2 max-sm:hidden">/);
    assert.match(html, /aria-label="Show five years"/);
    assert.match(html, /data-span="all"/);
  });

  it("marks the view shown the way `.weather-pill[aria-current]` draws it, and mutes the rest", () => {
    const [shown, other] = links(html);
    assert.match(shown ?? "", /class="weather-pill[^"]*"/);
    assert.match(shown ?? "", /aria-current="page"/);
    assert.doesNotMatch(shown ?? "", /text-slate-300/);
    assert.match(other ?? "", /text-slate-300/);
    assert.doesNotMatch(other ?? "", /aria-current/);
  });

  it("draws a plain anchor where the row's script reads the URL, keeping a tab's own classes", () => {
    const plain = renderToStaticMarkup(
      <TabRow
        variant="pill"
        linkKind="anchor"
        items={[
          { key: "a", href: "/?decision=hiring", label: "Hiring", current: false, className: "gap-1.5", scroll: false },
          { key: "b", href: "/?decision=product-tempo", label: "Product", current: true, className: "gap-1.5" },
        ]}
      />,
    );
    assert.match(plain, /^<nav class="flex flex-wrap gap-1\.5">/);
    assert.doesNotMatch(plain, /scroll=/, "next/link's scroll stays off a plain anchor");
    const [idle, shown] = links(plain);
    assert.match(idle ?? "", /class="weather-pill[^"]* gap-1\.5 text-slate-300"/);
    assert.match(shown ?? "", /class="weather-pill[^"]* gap-1\.5"/);
  });
});

describe("SectionTabs", () => {
  it("draws its group's pages as the underline row, carrying a page's query to its tabs", () => {
    const html = renderToStaticMarkup(<SectionTabs currentPath="/operate/financial" query="month=2024-03" />);
    assert.match(html, /^<nav aria-label="[^"]+ pages" data-section-tabs="[^"]+"/);
    const current = links(html).filter((link) => /aria-current="page"/.test(link));
    assert.equal(current.length, 1);
    assert.match(current[0] ?? "", /href="\/operate\/financial\?month=2024-03"/);
  });
});

/* Every pill row with a current item goes through TabRow: a file that sets a pill and an
   `aria-current` side by side is drawing its own. */
describe("no hand-built tab rows", () => {
  const appDir = fileURLToPath(new URL("../../../../app", import.meta.url));
  const files = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== "mockups") files(full, out);
      } else if (name.endsWith(".tsx")) out.push(full);
    }
    return out;
  };

  it("leaves pills with aria-current to TabRow", () => {
    const offenders = files(appDir)
      .filter((file) => !file.endsWith("ui/tabRow.tsx"))
      .filter((file) => {
        const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        return /variant="pill"[\s\S]{0,400}?aria-current=|aria-current=[\s\S]{0,400}?variant="pill"/.test(source);
      })
      .map((file) => relative(appDir, file));
    assert.deepEqual(offenders, [], "draw the row with TabRow (app/components/ui/tabRow.tsx)");
  });
});
