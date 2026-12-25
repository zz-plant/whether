import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { CadenceCallCard } from "../../../../app/components/CadenceCallCard";
import { CadenceSelector } from "../../../../app/components/cadenceSelector";
import { CommandPalette } from "../../../../app/components/commandPalette";
import { DecisionHero } from "../../../../app/components/DecisionHero";
import { GlobalHeaderActionsClient } from "../../../../app/components/globalHeaderActionsClient";
import { ShareBriefButton } from "../../../../app/components/shareBriefButton";
import { ShareRail } from "../../../../app/components/shareRail";
import { navigationGroups, navigationPages } from "../../../../lib/navigation/informationArchitecture";
import { decisionAreaOrder } from "../../../../lib/report/decisions/boundedDecisionRules";
import { formatBriefArtifact, resolveSharedBriefUrl } from "../../../../lib/report/brief/briefArtifact";
import { siteUrl } from "../../../../lib/siteUrl";
import { attributesOf, countOf, documentOrder, textsOf } from "../../../fixtures/htmlQuery";
import { homeElements, publishedArtifact, renderHome } from "../../../fixtures/renderHome";
import { renderOverlay } from "../../../fixtures/renderOverlay";
import { propsHandedTo } from "../../../fixtures/renderPage";
import { visibleTextOf } from "../../../fixtures/questionMarkup";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

const archivedMonth = { searchParams: { month: "3", year: "2023" } };
const COPY_BRIEF = '[data-testid="copy-slack-brief-button"]';

/** The one element a page hands a component, for a component it mounts exactly once. */
const only = <Props,>(mounts: Props[], name: string): Props => {
  const [first] = mounts;
  assert.ok(first && mounts.length === 1, `${name} is mounted ${mounts.length} times`);
  return first;
};

describe("home route render contract", () => {
  it("folds the horizon control with stage and runway, after the call", async () => {
    // Set once, so it lives with the other settings (2026-11-03): beside Copy
    // Brief every reading of the call passed a control nobody changes weekly.
    const page = await renderHome();
    assert.equal(textsOf(page, "legend").filter((name) => name === "Planning horizon").length, 1);
    assert.deepEqual(textsOf(page, "#company-calibration details legend"), ["Company stage", "Cash runway band", "Planning horizon"], "inside the calibration fold, with the other two settings");
    const order = ["#weekly-call-title", "[data-plan-horizon]"];
    assert.deepEqual(documentOrder(page, order), order, "the call must precede its secondary horizon control");
    assert.doesNotMatch(renderToStaticMarkup(<GlobalHeaderActionsClient showPresentMode />), /Planning horizon/, "and none in the header");
  });

  it("hands the client cadence selector data, never a function", async () => {
    // `app/page.tsx` renders on the server. A function prop crossing into the
    // client control is not a warning: React refuses the whole render and the
    // homepage shows "This brief isn't rendering right now". This suite renders
    // both sides in one process, so the crossing is checked on the props.
    const props = only(propsHandedTo(await homeElements(), CadenceSelector), "CadenceSelector");
    for (const [name, value] of Object.entries(props ?? {})) {
      assert.notEqual(typeof value, "function", `${name} is a function crossing the server/client boundary`);
    }
    assert.equal(countOf(await renderHome(), "#weekly-call"), 1, "the call region still anchors the page");
  });

  /*
   * The order (2026-10-22): the verdict, the five areas, whose lines they are,
   * what the conditions are made of, what changed, what would change the
   * guidance, how unusual this is, and the closing share line. It
   * follows the four questions a reader arrives with — what is happening, what
   * do I do, what would change it, how far can I trust it — and keeps the plan
   * before the evidence.
   *
   * Since 2026-12-08 the stage and runway open from the card's "Rules for" line
   * (inside DecisionHero), and the evidence is one block under the call, ahead of
   * the areas' own section: the brief's five rows above it are the plan, and the
   * section below the evidence is where an area's full rule opens.
   *
   * Since 2026-12-13 a founder can check a hire or spend before reading what the
   * conditions are made of, and since 2026-12-23 there is one place to: the
   * decision box, which sizes the plan against their cash too.
   *
   * The whole list, so a section that returns, moves or is drawn twice fails here
   * whatever its component is called.
   */
  it("mounts the homepage's sections once each, in the reader's order", async () => {
    const live = await renderHome();
    assert.deepEqual(attributesOf(live, "main section[id]", "id"), [
      "share-ready-artifact",
      "what-it-changes",
      "company-calibration",
      /* Decision before evidence: the box that checks one, then what changed this
         week and what the reading is made of. */
      "ask-decision",
      "weather-map",
      "what-changed",
      "why-conditions",
      "what-would-change",
      "how-close",
      "has-this-happened-before",
    ]);

    /* A saved copy's and an archived month's list of the areas closes the page; a live
       week's rows under the call are the one list, so it draws no second. */
    for (const options of [{ savedCopy: true }, archivedMonth]) {
      const ids = attributesOf(await renderHome(options), "main section[id]", "id");
      assert.equal(ids.at(-1), "what-it-changes");
      assert.equal(ids.filter((id) => id === "what-it-changes").length, 1);
    }

    /* The distances (live) and the picker (archived) group the same five areas, each once. */
    const sorted = (ids: string[]) => ids.toSorted();
    const archived = await renderHome(archivedMonth);
    assert.deepEqual(sorted(attributesOf(archived, "#what-it-changes [data-area-groups] [id^=area-]", "id")), sorted(decisionAreaOrder.map((area) => `area-${area}`)));
    const grouped = textsOf(live, "#how-close [data-group-areas]").join(" ").match(/Hiring|Roadmap|Fundraising|New bets|Spending/g) ?? [];
    assert.deepEqual(sorted(grouped), ["Fundraising", "Hiring", "New bets", "Roadmap", "Spending"]);

    // CSS must not reorder what the document says: nothing carries an order class.
    for (const page of [live, archived]) {
      const classes = attributesOf(page, "main [class]", "class").flatMap((value) => value.split(/\s+/));
      assert.deepEqual(classes.filter((name) => /(?:^|:)-?order-/.test(name)), []);
    }

    // The hero is the state tier: every number it used to carry is a section's now.
    const hero = Object.keys(only(propsHandedTo(await homeElements(), DecisionHero), "DecisionHero"));
    for (const prop of ["tightness", "riskAppetite", "boldnessScore", "signalData", "boundedConditions"]) {
      assert.ok(!hero.includes(prop), `the hero no longer takes ${prop}`);
    }
    assert.equal(countOf(live, "[data-trust-strip]"), 1, "trust is the one strip under the call, not a duplicate summary card");
  });

  it("gives the section headings in that order, from one table", async () => {
    const { HOME_SECTIONS } = await import("../../../../lib/report/home/homeSectionModel");
    assert.deepEqual(
      [HOME_SECTIONS.areas, HOME_SECTIONS.watch, HOME_SECTIONS.changed, HOME_SECTIONS.distances, HOME_SECTIONS.record].map(
        (section) => section.heading,
      ),
      /* The questions a reader would ask, said as they would say them (2026-11-18). */
      [
        "What’s on hold?",
        "What would change this guidance?",
        "What’s changed since last week?",
        "How close each area is to changing",
        "Has this happened before?",
      ],
    );
  });

  it("keeps one canonical copy action in the homepage body", async () => {
    // One one-tap `Copy Brief`, under `DecisionHero`. The header `Export` menu is the format picker and
    // `StickyCallStrip` is its on-scroll persistence — no third in-body copy button. The standup
    // and three-bullet copies beside it went on 2026-11-11: the bullets were the Copy Brief
    // block's own lines, and formats are the header panel's job.
    //
    // It sits directly under the call card (2026-09-30): on the first screen,
    // outside the card people screenshot. The hero is the state tier and carries
    // no controls, and the act section no longer repeats it — one button, one place.
    const live = await renderHome();
    assert.deepEqual(textsOf(live, `main ${COPY_BRIEF}`), ["Copy brief"], "one canonical copy action on the route");
    assert.equal(countOf(live, `#share-ready-artifact ${COPY_BRIEF}`), 0, "no copy action inside the screenshot card");
    const order = ["#weekly-call-title", COPY_BRIEF, "#ask-decision"];
    assert.deepEqual(documentOrder(live, order), order, "Copy Brief follows the call card, ahead of the sections");
    // The cadence lead copies a different artifact — the month's or quarter's call, not the
    // week's — so it earns its own control. What DD-005 rules out is a second button under
    // the hero's name, which is why this one has to pass its own label.
    assert.deepEqual(textsOf(await renderHome({ searchParams: { cadence: "monthly" } }), `main ${COPY_BRIEF}`), ["Copy brief", "Copy monthly guidance"]);
  });

  it("copies the brief the reader is previewing, not a blurb about the product", async () => {
    // The panel copied a fixed marketing sentence plus a URL under both format
    // names, and its third control read the decision card out of
    // `[data-share-section="decision"]` — an attribute nothing in this app sets,
    // so it only ever copied its own not-found string.
    const artifact = publishedArtifact(await renderHome());
    const panel = renderOverlay(<ShareRail onClose={() => {}} />, { artifact });
    const preview = visibleTextOf(panel);
    assert.ok(preview.includes(visibleTextOf(formatBriefArtifact(artifact, "slack", siteUrl))), "the preview is the brief the page publishes, as the paste formats it");
    assert.ok(preview.includes(artifact.recordDateLabel) && preview.includes(resolveSharedBriefUrl(artifact, siteUrl)), "dated, with the week's own link");
  });

  it("pastes the same artifact the share panel does, from the same formatter", async () => {
    // Copy Brief assembled its own block: an undated title over
    // `window.location.href`, which on `/` is the page that re-renders every week.
    // The panel beside it copied `formatBriefArtifact` — dated, with the signal and
    // provenance lines, and linking the frozen record. Two pastes of one artifact,
    // and the one on the card was the only one that could not be cited (2026-11-02).
    const artifact = publishedArtifact(await renderHome());
    const button = only(propsHandedTo(await homeElements(), ShareBriefButton), "ShareBriefButton");
    assert.equal(button.slackBlock, formatBriefArtifact(artifact, "slack", siteUrl), "the paste is the panel's own, to the byte");
    assert.ok(button.slackBlock?.includes(artifact.recordDateLabel), "so it is dated");
    /* Its link is the paste's own, built by the same formatter from the same origin, so the
       share sheet and the area it carries (2026-11-18) never fall back to the host it was
       made on, or to the page's address with every view of the page in it. */
    assert.equal(button.url, resolveSharedBriefUrl(artifact, siteUrl));
    assert.ok(button.slackBlock?.includes(button.url ?? "no link"), "the share link is the link in the paste");
    /* What a press writes is decided in the click handler, which nothing here can press. */
    assert.match(readFileSync("app/components/shareBriefButton.tsx", "utf8"), /slackBlock \?\?/, "the button copies the whole block when it is given one");
  });

  it("gives every copy path a dated title and an address that outlives the host", async () => {
    // The horizon card copied `*Whether Monthly Guidance*` over the request host,
    // so a paste was undated and its link became a different month's call. No
    // record freezes a horizon derived at render, so the model dates the title
    // and names the view instead (2026-11-02).
    for (const cadence of ["monthly", "quarterly"]) {
      const { model } = only(propsHandedTo(await homeElements({ searchParams: { cadence } }), CadenceCallCard), "CadenceCallCard");
      const copy = only(propsHandedTo(CadenceCallCard({ model }), ShareBriefButton), "the horizon card's copy button");
      const url = new URL(copy.url ?? "");
      assert.equal(url.origin, new URL(siteUrl).origin, "built off the canonical origin, not the request host");
      assert.equal(url.searchParams.get("cadence"), cadence, "and pointing at the view that reproduces the card");
      assert.ok(model.periodLabel);
      assert.ok(copy.title?.endsWith(` — ${model.periodLabel}`), "with the period in the title, which is the only thing that dates a paste with no frozen record");
    }
  });

  it("keeps transition forecasting internal and off the hero surface", async () => {
    const hero = Object.keys(only(propsHandedTo(await homeElements(), DecisionHero), "DecisionHero"));
    assert.deepEqual(hero.filter((prop) => /transition|probability/i.test(prop)), [], "the route passes no transition forecast into the hero");
    assert.doesNotMatch(textsOf(await renderHome(), "#share-ready-artifact").join(" "), /\d\s?%|probability/i, "a bare probability cannot be appended to the flip condition");
  });

  it("keeps every page reachable from the command palette, with no route rail on the brief", () => {
    // Every group and page stays reachable on demand: the command palette mounts
    // the IA's groups and pages and its own history shortcut. (The brief's own section
    // list, above, is what keeps a peer-route rail off it.)
    const rows = textsOf(renderOverlay(<CommandPalette onClose={() => {}} />), "nav li button");
    const lists = (label: string) => rows.some((row) => row.startsWith(label));
    const hubs = new Set(navigationGroups.map((group) => group.href));
    for (const { label } of [...navigationGroups, ...navigationPages.filter((page) => !hubs.has(page.href))]) {
      assert.ok(lists(label), `the palette does not list ${label}`);
    }
    assert.ok(lists("View history & track record"), "command palette keeps the history deep link");
  });

  it("keeps the 2026-09-15 declutter: one control per job, one timeline, one plan CTA", async () => {
    // Each block that left restated something the hero already carries, or recreated a
    // downstream page inline. The restatement it resolved is recorded in
    // docs/feature-specs-current.md; the section list above fails if one returns.
    const live = await renderHome();

    /* One control per axis at every width: the card's "Rules for · change" line opens the
       calibration (folded out of sight under that line since 2026-11-25), so the header
       asks nothing and the calibration is the one control, in the legend of a shared link too. */
    const shared = await renderHome({ searchParams: { ref: "share" } });
    assert.equal(countOf(shared, "[data-weather-first-run-orientation]"), 1);
    for (const page of [live, shared]) {
      const legends = textsOf(page, "legend");
      for (const axis of ["Company stage", "Cash runway band"]) assert.equal(legends.filter((name) => name === axis).length, 1, `${axis} is asked once`);
    }

    // One planning CTA: the card's next step, on the first screen (2026-12-08).
    const planLinks = textsOf(live, 'main a[href="/operate"]');
    assert.deepEqual(planLinks, ["Build this week’s plan →"], "no second plan CTA above the handoff");

    // The record date prints once, in the hero's trust line.
    const { recordDateLabel } = publishedArtifact(live);
    assert.equal(textsOf(live, "main").join(" ").split(recordDateLabel).length - 1, 1, "nothing restates the record date");
    assert.match(textsOf(live, "[data-trust-strip]").join(" "), new RegExp(recordDateLabel));

    // The sticky strip is the desktop floating pill; phones have the tab bar. It draws
    // nothing until the reader scrolls, which no render here does, so this reads its source.
    const stripSource = readFileSync("app/components/StickyCallStrip.tsx", "utf8");
    assert.match(stripSource, /className="[^"]*\bhidden\b[^"]*\bmd:block\b/, "the strip renders from md up");
    assert.ok(!stripSource.includes("h-[4.75rem]"), "no spacer reserved for a strip phones no longer show");
  });

  it("opens the shared command palette from the header search button", () => {
    assert.equal(countOf(renderToStaticMarkup(<GlobalHeaderActionsClient />), 'button[aria-label="Search"]'), 1, "header has a search button");
    assert.deepEqual(attributesOf(renderOverlay(<CommandPalette onClose={() => {}} />), "dialog", "aria-label"), ["Command palette"], "command palette is accessible");
    // What the press does is an event the palette's owner listens for; nothing here can press it.
    const actionsSource = readFileSync("app/components/globalHeaderActionsClient.tsx", "utf8");
    assert.ok(actionsSource.includes('new CustomEvent("whether-open-command-palette")'), "header uses the same palette as mobile and keyboard shortcuts");
  });
});
