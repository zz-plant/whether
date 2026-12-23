import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";

describe("home route render contract", () => {
  it("folds the horizon control with stage and runway, after the call", () => {
    // Set once, so it lives with the other settings (2026-11-03): beside Copy
    // Brief every reading of the call passed a control nobody changes weekly.
    const source = readFileSync("app/page.tsx", "utf8");
    assert.equal(source.split("<CadenceSelector").length - 1, 1);
    assert.ok(
      source.indexOf("<CadenceSelector") > source.indexOf("<DecisionHero"),
      "the call must precede its secondary horizon control",
    );
    assert.match(
      source,
      /horizon=\{\{ control: <CadenceSelector \/>, current: activeCadence \}\}/,
      "the control is CompanyCalibration's horizon slot, with the horizon in force for its folded line",
    );
    assert.ok(
      source.indexOf("<CadenceSelector") > source.indexOf("<CompanyCalibration"),
      "the horizon renders inside the calibration fold",
    );
    const header = readFileSync("app/components/globalHeaderRouteGate.tsx", "utf8");
    assert.ok(!header.includes("<CadenceSelector"));
  });

  it("hands the client cadence selector data, never a function", () => {
    // `app/page.tsx` renders on the server. A function prop crossing into the
    // client control is not a warning: React refuses the whole render and the
    // homepage shows "This brief isn't rendering right now".
    const source = readFileSync("app/page.tsx", "utf8");
    const tag = source.slice(source.indexOf("<CadenceSelector"), source.indexOf("/>", source.indexOf("<CadenceSelector")) + 2);
    assert.doesNotMatch(tag, /=\{\s*(async\s*)?\(/, "no inline function crosses the server/client boundary");
    assert.doesNotMatch(tag, /onNavigate=/, "the callback form is for client callers only");
    /* The reveal prop is gone with the distance that required it. A control
       adjacent to its target has nothing to scroll to. */
    assert.doesNotMatch(tag, /revealTargetId/, "a control beside its target needs no reveal");
    assert.ok(source.includes('id="weekly-call"'), "the call region still anchors the page");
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
   * Since 2026-12-13 the runway and commitment test opens the brief, ahead of the
   * evidence: a founder can stress-test a hire or spend against their own cash
   * before reading what the conditions are made of.
   *
   * A source read, and it has to be: the claim is about which file mounts what, in
   * what order, and this page suspends at its data boundary in this suite.
   */
  it("mounts the homepage's sections once each, in the reader's order", () => {
    const routeSource = readFileSync("app/page.tsx", "utf8");
    const order = [
      "<DecisionHero",
      "<CompanyCalibration",
      /* Decision before evidence: the runway and commitment test first, then what
         changed this week and what the reading is made of. */
      "<RunwayFold",
      "<WhatChangedSection",
      "<WhyConditionsSection",
      "<WhatWouldChangeSection",
      "<AreaDistances",
      "<RecordSection",
      /* A saved copy's and an archived month's alone: a live week's rows are the one list of areas. */
      "<DecisionPicker",
    ];
    for (const section of order) {
      assert.equal(routeSource.split(section).length - 1, 1, `${section} is mounted exactly once`);
    }
    const positions = order.map((tag) => routeSource.indexOf(tag));
    assert.deepEqual([...positions].sort((a, b) => a - b), positions, "the sections read in the reader's order");
    assert.match(routeSource, /\{areaStripModel \? null : \(\s*<DecisionPicker/, "no second list of the areas under the brief's own rows");
    assert.equal(routeSource.split("groups={areaGroups}").length - 1, 2, "the picker and the distances are handed the same groups");
    /* The runway planner and commitment test open the brief, ahead of the evidence
       they read against and before the areas' full rules (2026-12-13). */
    assert.ok(routeSource.indexOf("<RunwayFold") < routeSource.indexOf("<WhatChangedSection"), "the runway planner opens the brief ahead of the evidence");
    for (const retired of ["<WhatItChangesSection", "<DoAndShareSection", "<FirstVisitExplainer", "offersFirstVisitFold", "<ShareLinks", "<CopyStandupButton", "<CopyExecSummaryButton", "<AlertSection", "<HeroScoreFigures"]) {
      assert.ok(!routeSource.includes(retired), `${retired} has no place on /`);
    }

    // CSS must not reorder what the document says: no section carries an order class.
    for (const file of ["WhatChangedSection", "WhatWouldChangeSection", "DecisionPicker", "AreaDistances", "RecordSection"]) {
      const source = readFileSync(`app/components/home/${file}.tsx`, "utf8");
      assert.doesNotMatch(source, /className="[^"]*\border-\d/, `${file} carries an order class`);
    }

    // The hero is the state tier: every number it used to carry is a section's now.
    const heroSource = readFileSync("app/components/DecisionHero.tsx", "utf8");
    for (const prop of ["tightness", "riskAppetite", "boldnessScore", "signalData", "boundedConditions"]) {
      assert.ok(!heroSource.includes(`${prop}?:`), `the hero no longer takes ${prop}`);
    }
    assert.ok(!routeSource.includes("<DeltaTrustStrip"), "trust is the one strip under the call, not a duplicate summary card");
    assert.ok(!routeSource.includes("<FlipMeter"), "what would change the call is a section, not a barometer card");
  });

  it("gives the section headings in that order, from one table", async () => {
    const { HOME_SECTIONS } = await import("../lib/report/home/homeSectionModel");
    assert.deepEqual(
      [HOME_SECTIONS.areas, HOME_SECTIONS.watch, HOME_SECTIONS.changed, HOME_SECTIONS.distances, HOME_SECTIONS.record].map(
        (section) => section.heading,
      ),
      /* The questions a reader would ask, said as they would say them (2026-11-18). */
      [
        "What’s on hold?",
        "What would change our mind?",
        "What’s changed since last week?",
        "How close each area is to changing",
        "Has this happened before?",
      ],
    );
  });

  it("keeps one canonical copy action in the homepage body", () => {
    // One one-tap `Copy Brief`, under `DecisionHero`. The header `Export` menu is the format picker and
    // `StickyCallStrip` is its on-scroll persistence — no third in-body copy button. The standup
    // and three-bullet copies beside it went on 2026-11-11: the bullets were the Copy Brief
    // block's own lines, and formats are the header panel's job.
    const cadenceSource = readFileSync("app/components/CadenceCallCard.tsx", "utf8");

    // It sits directly under the call card (2026-09-30): on the first screen,
    // outside the card people screenshot. The hero is the state tier and carries
    // no controls, and the act section no longer repeats it — one button, one place.
    const routeSource = readFileSync("app/page.tsx", "utf8");
    assert.equal(routeSource.split("<ShareBriefButton").length - 1, 1, "one canonical copy action on the route");
    const heroIndex = routeSource.indexOf("<DecisionHero");
    const copyIndex = routeSource.indexOf("<ShareBriefButton");
    assert.ok(heroIndex > -1 && copyIndex > heroIndex, "Copy Brief follows the call card");
    const heroSource = readFileSync("app/components/DecisionHero.tsx", "utf8");
    assert.ok(!heroSource.includes("<ShareBriefButton"), "no copy action inside the screenshot card");
    // The cadence lead copies a different artifact — the month's or quarter's call, not the
    // week's — so it earns its own control. What DD-005 rules out is a second button under
    // the hero's name, which is why this one has to pass its own label.
    assert.ok(
      cadenceSource.includes("label={model.shareLabel}"),
      "cadence lead must name the artifact it copies rather than reusing 'Copy Brief'",
    );
  });

  it("copies the brief the reader is previewing, not a blurb about the product", () => {
    const railSource = readFileSync("app/components/shareRail.tsx", "utf8");
    const routeSource = readFileSync("app/page.tsx", "utf8");
    // The panel copied a fixed marketing sentence plus a URL under both format
    // names, and its third control read the decision card out of
    // `[data-share-section="decision"]` — an attribute nothing in this app sets,
    // so it only ever copied its own not-found string.
    assert.ok(
      !railSource.includes("data-share-section"),
      "no copy control may scrape a selector the app does not render",
    );
    assert.ok(railSource.includes("formatBriefArtifact"), "the panel formats the real brief");
    assert.ok(
      railSource.includes("{briefText}"),
      "the preview renders the same string the copy button writes",
    );
    assert.ok(
      routeSource.includes("<BriefArtifactScript"),
      "the route publishes the brief the globally-mounted panel reads",
    );
  });

  it("pastes the same artifact the share panel does, from the same formatter", () => {
    const railSource = readFileSync("app/components/shareRail.tsx", "utf8");
    const routeSource = readFileSync("app/page.tsx", "utf8");
    const artifactSource = readFileSync("app/homePageArtifact.ts", "utf8");
    const buttonSource = readFileSync("app/components/shareBriefButton.tsx", "utf8");

    // Copy Brief assembled its own block: an undated title over
    // `window.location.href`, which on `/` is the page that re-renders every week.
    // The panel beside it copied `formatBriefArtifact` — dated, with the signal and
    // provenance lines, and linking the frozen record. Two pastes of one artifact,
    // and the one on the card was the only one that could not be cited (2026-11-02).
    assert.ok(
      artifactSource.includes(`formatBriefArtifact(briefArtifact, "slack", siteUrl)`),
      "the page's artifact builder formats the paste with the panel's own formatter",
    );
    assert.ok(routeSource.includes("slackBlock={briefSlackBlock}"), "and hands it to the copy control");
    assert.ok(buttonSource.includes("slackBlock"), "the copy control accepts a whole-artifact block");
    const copyCall = routeSource.slice(routeSource.indexOf("<ShareBriefButton")).split("/>")[0] ?? "";
    assert.ok(copyCall.includes("slackBlock="), "the canonical copy action passes the block");
    /* Its link is the paste's own, built by the same formatter from the same origin, so the
       share sheet and the area it carries (2026-11-18) never fall back to the host it was
       made on, or to the page's address with every view of the page in it. */
    assert.ok(
      artifactSource.includes("resolveSharedBriefUrl(briefArtifact, siteUrl)"),
      "the share link is the paste's link, from the canonical origin",
    );
    assert.ok(!/\burl=\{(?!briefShareUrl\})/.test(copyCall), "so it never falls back to the host it was made on");
    assert.ok(
      railSource.includes("formatBriefArtifact(artifact, format, siteUrl)"),
      "the panel and the card must agree on the origin the paste points at",
    );
  });

  it("gives every copy path a dated title and an address that outlives the host", () => {
    const cadenceSource = readFileSync("app/components/CadenceCallCard.tsx", "utf8");
    const modelSource = readFileSync("lib/report/cadenceCallModel.ts", "utf8");

    // The horizon card copied `*Whether Monthly Guidance*` over the request host,
    // so a paste was undated and its link became a different month's call. No
    // record freezes a horizon derived at render, so the model dates the title
    // and names the view instead (2026-11-02).
    assert.ok(cadenceSource.includes("url={model.shareUrl}"), "the horizon card cites the model's address");
    assert.ok(modelSource.includes("siteUrl"), "built off the canonical origin, not the request host");
    assert.ok(
      modelSource.includes('url.searchParams.set("cadence", horizon)'),
      "and pointing at the view that reproduces the card",
    );
    assert.ok(
      modelSource.includes("shareTitle: periodLabel ? `${copy.shareTitle} — ${periodLabel}` : copy.shareTitle"),
      "with the period in the title, which is the only thing that dates a paste with no frozen record",
    );
  });

  it("keeps transition forecasting internal and off the hero surface", () => {
    const routeSource = readFileSync("app/page.tsx", "utf8");
    const heroSource = readFileSync("app/components/DecisionHero.tsx", "utf8");

    assert.ok(!routeSource.includes("transitionForecast="), "the route no longer passes a transition forecast into the hero");
    assert.ok(!heroSource.includes("transitionForecast"), "the hero no longer renders the transition forecast");
    assert.ok(!heroSource.includes("transitionProbability"), "a bare probability cannot be appended to the flip condition");
  });

  it("keeps the lower home handoff to the one-screen loop without a peer-route rail", () => {
    const routeSource = readFileSync("app/page.tsx", "utf8");
    const paletteSource = readFileSync("app/components/commandPalette.tsx", "utf8");

    assert.ok(!routeSource.includes("<DecisionRouteRail"), "home route no longer mounts a peer-route handoff rail");
    assert.ok(!routeSource.includes("<StageSwitcher"), "the interpretation-layer switch is gone from /");
    assert.ok(!routeSource.includes("<ViewSelector"), "the view selector is gone from /");

    // Every group and page stays reachable on demand: the command palette mounts
    // the IA's groups and pages and its own history shortcut.
    assert.ok(paletteSource.includes("navigationGroups") && paletteSource.includes("navigationPages"), "command palette mounts the IA groups and pages");
    assert.ok(paletteSource.includes('navigateTo("/history")'), "command palette keeps the history deep link");
  });

  it("keeps the 2026-09-15 declutter: one control per job, one timeline, one plan CTA", () => {
    const routeSource = readFileSync("app/page.tsx", "utf8");

    // Each of these restated something the hero already carries, or recreated a
    // downstream page inline. The restatement it resolved is recorded in
    // docs/feature-specs-current.md; a render site returning here is a regression.
    for (const tag of [
      "<TimelineBar",
      "<SwipeableWeek",
      "<StressTestQuickCard",
      "<DirectAnswersStrip",
      "<WeeklyRetrospectiveCard",
      "<SectionSignpost",
      "<BriefSectionNav",
    ]) {
      assert.ok(!routeSource.includes(tag), `${tag} has no render site on /`);
    }

    /* One control per axis at every width: the card's "Rules for · change" line opens the
       calibration (folded out of sight under that line since 2026-11-25), so the header
       asks nothing and the calibration is the one control. */
    const calibrationSource = readFileSync("app/components/home/CompanyCalibration.tsx", "utf8");
    assert.match(
      calibrationSource,
      /<details[\s\S]*?className=\{`group [^`]*`\}[\s\S]*?>[\s\S]*?<StagePersonaSelector[^>]*\/>\s*<RunwayPersonaSelector/,
      "the sm+ tablists lead the areas they reshape, folded under the line that names them",
    );
    const explainerSource = readFileSync("app/components/home/ConditionsLegend.tsx", "utf8");
    assert.ok(!explainerSource.includes("OPERATOR_STAGE_OPTIONS"), "the legend does not ask the stage a third time");

    // One planning CTA: the card's next step, on the first screen (2026-12-08).
    assert.equal(routeSource.split("Build this week’s plan →").length - 1, 1);
    assert.ok(!routeSource.includes("Open in Planning"), "no second plan CTA above the handoff");

    // The record date prints once, in the hero's trust line.
    assert.ok(!routeSource.includes("Data through {"), "the meta row does not restate the record date");

    // The sticky strip is the desktop floating pill; phones have the tab bar.
    const stripSource = readFileSync("app/components/StickyCallStrip.tsx", "utf8");
    assert.match(stripSource, /className="[^"]*\bhidden\b[^"]*\bmd:block\b/, "the strip renders from md up");
    assert.ok(!stripSource.includes("h-[4.75rem]"), "no spacer reserved for a strip phones no longer show");
  });

  it("opens the shared command palette from the header search button", () => {
    const actionsSource = readFileSync("app/components/globalHeaderActionsClient.tsx", "utf8");
    const paletteSource = readFileSync("app/components/commandPalette.tsx", "utf8");

    assert.ok(actionsSource.includes('aria-label="Search"'), "header has a search button");
    assert.ok(actionsSource.includes('new CustomEvent("whether-open-command-palette")'), "header uses the same palette as mobile and keyboard shortcuts");
    assert.ok(paletteSource.includes("aria-label=\"Command palette\""), "command palette is accessible");
  });
});
