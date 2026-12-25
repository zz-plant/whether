import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

const mockAny: any = mock;

mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: () => {},
    replace: () => {},
    prefetch: () => {},
  }),
}));

mockAny.module("next/link", () => ({
  __esModule: true,
  default: ({ children, href, ...props }: any) => {
    return <a href={href} {...props}>{children}</a>;
  },
}));

import { CommandCenterNavBlock, ReportShell } from "../../../app/components/reportShell";
import { RecordPlateCanvas } from "../../../app/history/recordPlateCanvas";
import { attributesOf, countOf, textsOf } from "../../fixtures/htmlQuery";
import { renderToHtml } from "../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";
import * as nextNavigation from "next/navigation";

serveUnreachableUpstreams();

describe("ReportShell extracted sections", () => {
  it("renders the intro block: kicker, status line, title, summary, stamp, actions", () => {
    const html = renderToStaticMarkup(
      <CommandCenterNavBlock
        pageTitle="Weekly Operating Posture Brief"
        pageSummary="Decision summary"
        recordDateLabel="Mar 5"
        primaryCta={{ href: "/share", label: "Start" }}
        exportCta={{ href: "/operate", label: "Export" }}
        statusLabel="DEFENSIVE"
        trustStatusLabel="HIGH"
        fetchedAtLabel="Mar 6"
        showOfflineBadge={false}
        offlineBadgeLabel="Cached"
      />,
    );

    // No kicker. "Weekly brief" above every H1 restated the route the header
    // tab and the bottom bar already name; the status word leads instead.
    assert.doesNotMatch(html, />Weekly brief</);
    // The status word is the route's stamp: it prints first, as the week's
    // placard; the trust headline and the record date follow it in the meta
    // half of the same line.
    assert.match(html, /class="type-stamp weather-tag-placard[^"]*">DEFENSIVE<\/span>/);
    assert.match(html, /HIGH • Data as of Mar 5/);
    assert.match(html, /Decision summary/);
    // The refresh stamp is labelled for what it is — the pipeline's fetch,
    // distinct from the reading's record date in the status line above.
    assert.match(html, /Checked Mar 6/);
    assert.match(html, /Start/);
    assert.match(html, /Export/);
  });

  it("omits the refresh stamp when the route has no fetch time", () => {
    // /history describes a record, not a live read, and passes no fetch time.
    // The block printed "Updated " with nothing after it.
    const html = renderToStaticMarkup(
      <CommandCenterNavBlock
        pageTitle="History"
        pageSummary="Past calls, as they were published."
        recordDateLabel="Jul 31, 2026"
        statusLabel="Sunny"
        trustStatusLabel="Historical snapshot"
        fetchedAtLabel=""
        showOfflineBadge={false}
        offlineBadgeLabel="Cached"
      />,
    );

    assert.doesNotMatch(html, /Updated/);
    assert.match(html, /Data as of Jul 31, 2026/);
  });

  it("renders no hero button unless a route asks for one", () => {
    // The shell used to default a primary action to "#weekly-action-summary",
    // an anchor no route renders, so /history shipped a dead button.
    const html = renderToStaticMarkup(
      <ReportShell
        model={{
          status: {
            statusLabel: "DEFENSIVE",
            recordDateLabel: "Mar 5, 2026",
            fetchedAtLabel: "Mar 6, 2026",
          },
          page: {
            pageTitle: "Signals",
            pageSummary: "Deep evidence appendix.",
            sectionLinks: [
              { href: "#current-scores", label: "Current scores" },
              { href: "#thresholds", label: "Thresholds" },
            ],
          },
          trust: {
            trustStatusTone: "stable",
            degradedSourceRows: [],
          },
        }}
      >
        <section>Body</section>
      </ReportShell>,
    );

    assert.doesNotMatch(html, /weekly-action-summary/);
    assert.doesNotMatch(html, /This week/);
    assert.doesNotMatch(html, /weather-cta-primary/);
    assert.match(html, /Deep evidence appendix\./);
    // The outline still carries the anchors the hero no longer duplicates.
    assert.match(html, /href="#current-scores"/);
    assert.match(html, /href="#thresholds"/);
  });

  it("keeps a hero action a real link when a route passes one", () => {
    const html = renderToStaticMarkup(
      <ReportShell
        model={{
          status: {
            statusLabel: "DEFENSIVE",
            recordDateLabel: "Mar 5, 2026",
            fetchedAtLabel: "Mar 6, 2026",
          },
          page: {
            pageTitle: "Signals",
            pageSummary: "Deep evidence appendix.",
            sectionLinks: [{ href: "#current-scores", label: "Current scores" }],
          },
          trust: {
            trustStatusTone: "stable",
            degradedSourceRows: [],
          },
          actions: {
            primaryCta: { href: "/history/compare", label: "Compare periods" },
          },
        }}
      >
        <section>Body</section>
      </ReportShell>,
    );

    assert.match(html, /href="\/history\/compare"/);
    assert.match(html, /Compare periods/);
    assert.doesNotMatch(html, /Copy aligned brief/);
  });

  it("renders the home brief share action in the header and keeps the body CTA rail quiet", () => {
    const html = renderToStaticMarkup(
      <ReportShell
        model={{
          status: {
            statusLabel: "DEFENSIVE",
            recordDateLabel: "Mar 5, 2026",
            fetchedAtLabel: "Mar 6, 2026",
          },
          page: {
            pageTitle: "Weekly Brief",
            pageSummary: "This week's call and the share-ready path.",
            sectionLinks: [],
          },
          trust: {
            trustStatusTone: "stable",
            degradedSourceRows: [],
          },
          actions: {
            exportCta: {
              href: "#share-ready-artifact",
              label: "Copy weekly brief",
              copyText: "WEEKLY BRIEF\nAction: Hold posture.",
              copyTarget: "Weekly brief",
            },
          },
        }}
      >
        <section>Body</section>
      </ReportShell>,
    );

    assert.match(html, /Copy weekly brief/);
    // A copy action is a button (ui-ux-standards §IV): it used to be an anchor
    // to the share section whose click was intercepted, so the markup promised
    // a destination the click never followed.
    assert.match(html, /<button type="button"[^>]*>Copy weekly brief<\/button>/);
    assert.doesNotMatch(html, /href="#share-ready-artifact"/);
    assert.match(html, /share-ready path\./);
    assert.doesNotMatch(html, /Review order/);
  });

  /* No closing "Next" card (2026-10-09): every one pointed at a header tab or at
     /share, which the header and the footer already reach. */
  it("ends on the page's own last section, with no next-step card", () => {
    const html = renderToStaticMarkup(
      <ReportShell
        model={{
          status: {
            statusLabel: "DEFENSIVE",
            recordDateLabel: "Mar 5, 2026",
            fetchedAtLabel: "Mar 6, 2026",
          },
          page: {
            pageTitle: "Plan",
            pageSummary: "Prepare for this week's conditions.",
            sectionLinks: [],
          },
          trust: {
            trustStatusTone: "stable",
            degradedSourceRows: [],
          },
        }}
      >
        <section>Body</section>
      </ReportShell>,
    );

    assert.doesNotMatch(html, /next-step-card|aria-label="Next step"/);
    assert.match(html, /<section>Body<\/section>/);
  });
});

/*
 * The intro summary states the page's job; the "On this page" index beneath it
 * names the sections (editorial-guardrails.md -> Headings, ui-ux-standards XI).
 * The 2026-10-04 audit found three summaries that were the index read aloud;
 * these pins keep them from sliding back to enumeration.
 */
describe("report route page summaries", () => {
  /** What the intro prints under the h1, and the sections the page's own index lists. */
  const introOf = (html: string) => ({
    title: textsOf(html, "main h1"),
    lines: textsOf(html.slice(html.indexOf("</h1>"), html.indexOf("</div>", html.indexOf("</h1>"))), "p"),
    sections: attributesOf(html, "main section[id]", "aria-labelledby").flatMap((id) => textsOf(html, `#${id}`)),
  });

  it("state the page's job, not the outline beneath them", async () => {
    const { default: SignalsPage } = await import("../../../app/signals/page");
    const signals = introOf(await renderToHtml(await SignalsPage({})));
    /* The title asks the page's question and the summary answers it (2026-11-25):
       "It follows two scores…", from the model, not a list of the sections. */
    assert.deepEqual(signals.title, ["Why this guidance?"]);
    assert.match(signals.lines.at(-1) ?? "", /^It(?:'s| is) based on two scores\. .*funding pressure .*risk appetite /);

    const { default: HistoryPage } = await import("../../../app/history/page");
    const historyHtml = await renderToHtml(await HistoryPage({ searchParams: Promise.resolve({}) }));
    const history = introOf(historyHtml);
    // No summary (2026-12-22): the page's first section is its answer, and a sentence in the
    // intro pushed it down the first screen. What the summary claimed heads the briefs.
    assert.deepEqual(history.title, ["History"]);
    assert.equal(history.lines.length, 1, `only the status line: ${history.lines.join(" / ")}`);
    assert.match(textsOf(historyHtml, "#published-briefs").join(" "), /Every brief includes what would have changed the guidance\. We never edit one after it’s published/);

    const { default: OperatePage } = await import("../../../app/operate/page");
    const plan = introOf(await renderToHtml(await OperatePage({})));
    assert.deepEqual(plan.title, ["This week's plan"]);
    for (const { lines, sections } of [signals, plan]) {
      const summary = (lines.at(-1) ?? "").toLowerCase();
      const named = sections.filter((section) => summary.includes(section.toLowerCase()));
      assert.ok(named.length < 2, `the summary reads out the index: ${named.join(", ")}`);
    }
  });
});

describe("ReportShell section rows", () => {
  /* /history mounts a hidden marker as a section (`RecordPlateCanvas`). `empty:hidden`
     does not match a row holding a hidden element, so the row drew its padding and its
     rule: an empty band under the intro in every screenshot of the page's top. */
  it("take no room when all they hold is hidden", async () => {
    const html = renderToStaticMarkup(
      <ReportShell
        model={{
          status: { statusLabel: "Sunny", recordDateLabel: "Mar 5, 2026" },
          page: { pageTitle: "History", sectionLinks: [] },
          trust: { trustStatusTone: "historical", degradedSourceRows: [] },
        }}
      >
        <RecordPlateCanvas />
      </ReportShell>,
    );
    assert.equal(countOf(html, ".weather-report-section-row > [data-record-plate][hidden]"), 1, "the marker the rule exists for is a hidden element in a row of its own");
    const css = await readFile("app/styles/layout-shells.css", "utf8");
    assert.match(css, /\.weather-report-section-row:not\(:has\(> :not\(\[hidden\]\)\)\) \{\s*display: none;/);
  });
});
