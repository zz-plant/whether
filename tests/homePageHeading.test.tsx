import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../app/components/DecisionHero";
import * as nextNavigation from "next/navigation";

const mockAny: any = mock;

/* The hero's descendants read the app router; renderToStaticMarkup mounts none.
   Installed here so the file answers for its own dependencies rather than
   passing on another suite's ordering luck. */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * The homepage used to carry a visually hidden `h1` reading "Weekly Brief"
 * while the sentence stating the week's call was an `h2` inside the hero. The
 * one heading a crawler and a screen-reader user meet first said nothing this
 * week that it did not say every week.
 *
 * Asserted against rendered markup wherever the markup is reachable. The first
 * version of this file matched every claim with a regex over `page.tsx` and
 * `DecisionHero.tsx`, and its own comment recorded what that costs: one
 * assertion "failed when the ternary became a `??`, with the rendered heading
 * unchanged". A test that breaks on a refactor and passes on a regression is
 * answering a different question from the one in its name.
 *
 * Two claims are still read from source, and they are the ones about the route
 * rather than a component: `app/page.tsx` renders only a shell in this suite,
 * because the suite serves no upstreams and the data boundary suspends. Those
 * two say so where they sit.
 */
const heroProps = {
  tightness: 64,
  tightnessDelta: 3,
  boldnessScore: 58,
  boldnessDelta: -2,
  regime: "DEFENSIVE" as const,
  postureLabel: "Contraction",
  recordDate: "2026-08-14",
  fetchedAt: "2026-08-15",
  signalData: { tightnessThreshold: 68 },
};

const headingFor = (html: string, id: string) =>
  html.match(new RegExp(`<(h[1-6])[^>]*id="${id}"`))?.[1] ?? null;

describe("homepage heading contract", () => {
  const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");

  it("makes the hero's weekly call an h1 by default", () => {
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} />);
    assert.equal(headingFor(html, "weekly-call-title"), "h1");
  });

  it("prints what the weather word means under the call, not on the stamp line", () => {
    /* The stamp line ran the meaning, the week's direction and the earlier
       conditions together ahead of the call; the meaning is the line under it. */
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} weeklyCall="Freeze new commitments." direction="Tightening this week" />);
    const call = html.indexOf('id="weekly-call-title"');
    const meaning = html.indexOf("data-regime-meaning");
    assert.ok(call > 0 && meaning > call, "the meaning follows the call");
    assert.match(html, /data-regime-meaning="true">Money is available but pricey\.</);
    assert.ok(html.indexOf("Tightening this week") < call, "the week's direction stays on the stamp line");
  });

  it("anchors the share-ready artifact on the card that is the artifact", () => {
    const html = renderToStaticMarkup(<DecisionHero {...heroProps} />);
    assert.match(html, /id="share-ready-artifact"/);
    assert.doesNotMatch(page, /id="share-ready-artifact"/, "the route no longer carries the anchor");
  });

  /* Route-level, and `app/page.tsx` renders only a shell here — see the note above. */
  it("leaves no competing h1 or heading above the call in the route", () => {
    assert.doesNotMatch(page, /<h1\b/, "the route renders no h1 of its own");
    assert.doesNotMatch(page, /weekly-call-heading/, "the sr-only label is an aria-label now");
    assert.match(page, /aria-label="This week’s operating guidance"/);
  });

  /* Also route-level. Matches the fallback label, not the operator that selects it:
     this once asserted `: "Weekly Brief"` and so failed when the ternary became a
     `??` against a shared cadence label, with the rendered heading unchanged. */
  it("still names the horizon on the copied artifact", () => {
    const artifact = readFileSync(new URL("../app/homePageArtifact.ts", import.meta.url), "utf8");
    assert.match(artifact, /title: cadenceTitle \?\? "Whether Weekly Brief"/);
    assert.match(artifact, /cadenceCall\.cadenceLabel, cadenceCall\.periodLabel/);
  });

  it("keeps the hero's h1 at every horizon; the cadence card takes an h2 below it", () => {
    /* 2026-10-29: the weekly call leads on every view, so the route no longer
       picks a heading level for either component. */
    assert.match(page, /<CadenceCallCard model=\{cadenceCall\} \/>/);
    assert.doesNotMatch(page, /titleLevel/);
    assert.ok(
      page.indexOf("<DecisionHero") < page.indexOf("<CadenceCallCard") &&
        page.indexOf("<CadenceCallCard") < page.indexOf("<DecisionPicker"),
      "the horizon card renders below the call, before the areas",
    );
  });

  /* The week picker printed "Week of Oct 7, 2026" as an h2 above the h1 (site review,
     2026-10-09), so the outline opened on a date. Every heading the route mounts
     above the sections is the verdict now, and the sections are h2s under it. */
  it("puts no heading above the verdict: the week picker and the legend are labels", () => {
    const picker = readFileSync("app/components/TimeMachineCalendarPicker.tsx", "utf8");
    const legend = readFileSync("app/components/home/ConditionsLegend.tsx", "utf8");
    assert.doesNotMatch(picker, /<h[1-6]\b/, "the week label is not a heading");
    assert.doesNotMatch(legend, /<h[1-6]\b|<details/, "the legend is one line, with no heading or fold");
    // A live week is named by its Monday; an archived view by its month-end,
    // since the archive steps a month at a time (2026-10-14). Under a selected
    // horizon the stepper still names the week (2026-10-29): the horizon band
    // names its own period on its card below the call.
    assert.match(page, /currentDateLabel=\{periodLabel\}/, "the stepper names the week at every horizon");
    const timeMachineContext = readFileSync("lib/report/home/homeTimeMachineContext.ts", "utf8");
    assert.match(page, /resolveHomeTimeMachineContext\(/, "the homepage derives periodLabel from resolveHomeTimeMachineContext");
    assert.match(
      timeMachineContext,
      /const periodLabel = historicalSelection\s*\?\s*`Month-end \$\{formatDateUTC\(historicalSelection\.asOf\)\}`\s*:\s*weekOfLabel/,
      "a live week is named by its Monday, an archived one by its month-end",
    );
  });
});
