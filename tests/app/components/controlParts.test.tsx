/**
 * The controls rationalized on 2026-11-06 (spec 1.1.104): one close key, one segmented
 * control, a selected pill that draws as selected, and buttons the size of a finger.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { RegimePhaseMap } from "../../../app/components/history/RegimePhaseMap";
import { BriefFormatPicker } from "../../../app/components/briefFormatPicker";
import { ShareRail } from "../../../app/components/shareRail";
import { TimeMachineCalendarPicker } from "../../../app/components/TimeMachineCalendarPicker";
import { TimeMachineDatePicker } from "../../../app/components/timeMachineDatePicker";
import { CLOSE_CONTROL_CLASS } from "../../../app/components/ui/closeControl";
import { BRIEF_FORMATS } from "../../../lib/report/brief/briefArtifact";
import { attributesOf, countOf, textsOf } from "../../fixtures/htmlQuery";
import { renderOverlay } from "../../fixtures/renderOverlay";

const source = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

const shareRail = () => renderOverlay(<ShareRail onClose={() => {}} />);
/* The time machine, open on the live week or on an archived month. */
const timeMachine = (search = "") => renderOverlay(<TimeMachineDatePicker onClose={() => {}} />, { search });
const calendar = renderOverlay(
  <TimeMachineCalendarPicker currentDateLabel="Month-end Mar 31, 2023" isHistorical history={[{ record_date: "2023-03-31", regime: "SCARCITY" }]} />,
  { search: "month=3&year=2023" },
);

describe("the phase map's window", () => {
  /* It set aria-current="true", which `.weather-pill[aria-current="page"]` never matches,
     and its sky utilities lost to the pill's unlayered paint: the window on show looked
     like the others. */
  it("marks the window on show the way the pill draws a selection", () => {
    const html = renderToStaticMarkup(
      <RegimePhaseMap
        series={[
          { recordDate: "2025-03-31", tightness: 90, riskAppetite: 51, regime: "SCARCITY" },
          { recordDate: "2025-04-30", tightness: 90, riskAppetite: 55, regime: "SCARCITY" },
        ]}
        activeSpan="5y"
        spanHref={(span) => `/history?span=${span}`}
        totalMonths={2}
        open
      />,
    );
    const current = [...html.matchAll(/<a [^>]*aria-current="([^"]+)"[^>]*>/g)];
    assert.equal(current.length, 1);
    assert.equal(current[0]?.[1], "page");
    assert.match(current[0]?.[0] ?? "", /span=5y/);
    assert.match(current[0]?.[0] ?? "", /weather-pill/);
  });
});

describe("pick-one choices", () => {
  it("draws the share formats as the site's segmented control, one chosen", () => {
    const [firstFormat] = BRIEF_FORMATS;
    assert.ok(firstFormat);
    const html = renderToStaticMarkup(
      <BriefFormatPicker
        format="slack"
        activeFormat={firstFormat}
        briefText="text"
        copiedTarget={null}
        onSelect={() => {}}
        onCopy={() => {}}
      />,
    );
    const radios = [...html.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((match) => match[0]);
    assert.equal(radios.length, BRIEF_FORMATS.length);
    assert.equal(radios.filter((radio) => / checked=""/.test(radio)).length, 1);
    assert.match(html, /weather-segment-option/);
    assert.doesNotMatch(html, /bg-sky-500\/12/, "the hand-drawn sky tint is gone");
  });

  it("keeps the share presets and the time machine's years on it too", () => {
    for (const [name, html] of [["Preset", shareRail()], ["Year", timeMachine()]] as const) {
      const fields = [...html.matchAll(/<fieldset[\s\S]*?<\/fieldset>/g)].map((match) => match[0]);
      const field = fields.find((candidate) => textsOf(candidate, "legend")[0] === name);
      assert.ok(field, `no ${name} control`);
      assert.ok(countOf(field, 'input[type="radio"]') > 1);
      assert.equal(countOf(field, 'input[type="radio"][checked]'), 1, `${name}: one chosen, and said to a screen reader`);
      assert.equal(countOf(field, ".weather-segment-option"), countOf(field, 'input[type="radio"]'));
    }
  });
});

describe("one close key", () => {
  /* Ten were written by hand, on three radii, with three hover fills; the help modal's
     was shadcn's 28px icon button. */
  const closers = [
    "app/components/toastProviderRoot.tsx",
    /* The share rail and the time machine draw theirs through the slide panel (2026-12-16). */
    "packages/ui/src/slidePanel.tsx",
    "app/components/globalHeaderNavClient.tsx",
    "app/components/commandPalette.tsx",
    "app/components/presentationFrames.tsx",
    "app/components/ui/definedTerm.tsx",
    "packages/ui/src/dialog.tsx",
    "app/components/home/SinceLastVisit.tsx",
    "app/components/home/ConditionsLegend.tsx",
  ];

  it("closes both slide panels with the panel's own close key", () => {
    for (const [name, label, html] of [["the share rail", "Close share panel", shareRail()], ["the time machine", "Close", timeMachine()]] as const) {
      assert.equal(countOf(html, "dialog.weather-slide-panel"), 1, `${name} builds its own panel again`);
      assert.deepEqual(attributesOf(html, `button[aria-label="${label}"]`, "class"), [CLOSE_CONTROL_CLASS], name);
    }
  });

  it("gives every close button the shared class", () => {
    for (const path of closers) {
      assert.match(source(path), /CLOSE_CONTROL_CLASS/, `${path} draws its own close button`);
    }
  });

  it("is a 44px key on the control radius", () => {
    assert.match(CLOSE_CONTROL_CLASS, /\bmin-h-11 min-w-11\b/);
    assert.match(CLOSE_CONTROL_CLASS, /\brounded-lg\b/);
    assert.doesNotMatch(CLOSE_CONTROL_CLASS, /\brounded-md\b/);
  });
});

describe("buttons the size of a finger", () => {
  it("makes the share panel's switch rows the target, not the 20px switch", () => {
    const rail = shareRail();
    /* One row component since 2026-12-16, drawn for both settings. */
    assert.equal(countOf(rail, "[role=switch]"), 2);
    assert.equal(countOf(rail, "label.min-h-11.cursor-pointer [role=switch]"), 2, "a switch drawn outside the row");
  });
});

describe("links that go somewhere", () => {
  it("leaves no router push behind 'Back to this week'", () => {
    for (const [name, html] of [["the time machine", timeMachine("month=3&year=2023")], ["the calendar picker", calendar]] as const) {
      const links = attributesOf(html, "a", "href").map((href, index) => [textsOf(html, "a")[index], href]);
      assert.ok(links.some(([label, href]) => label === "Back to this week" && href === "/"), `${name}'s way home is a link`);
      assert.ok(!textsOf(html, "button").includes("Back to this week"), `${name} still pushes the router to go home`);
    }
  });

  it("names History by its own name", () => {
    const picker = textsOf(timeMachine(), "a");
    assert.ok(picker.includes("Open History →"), picker.join(", "));
    assert.ok(!picker.some((label) => /Dashboard/.test(label)));
  });
});
