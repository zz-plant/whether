/**
 * The shared pieces the pickers and the slide panels go through (2026-12-16): one month
 * grid with a paint per surface, one labelled segmented row, a clearable segmented
 * control, and one slide panel. The suite has no DOM, so the panel (a portalled Base UI
 * dialog, which renders nothing on the server) is held to its class contract and its
 * consumers to source contracts.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MonthGrid } from "../app/components/history/monthGrid";
import { LabeledSegmentedControl, SegmentedControl } from "../app/components/ui/segmentedControl";
import { SLIDE_PANEL_BACKDROP_CLASS, slidePanelClassName } from "../app/components/ui/slidePanel";

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((match) => match[0]);

describe("MonthGrid", () => {
  it("draws plain month numbers as wrapping tint keys, one pressed", () => {
    const html = renderToStaticMarkup(<MonthGrid months={[1, 2, 3]} selectedMonth={2} onSelect={() => {}} />);
    assert.match(html, /^<fieldset class="flex min-w-0 flex-wrap gap-1\.5"><legend class="sr-only">Month<\/legend>/);
    const keys = buttons(html);
    assert.equal(keys.length, 3);
    assert.deepEqual(keys.map((key) => /aria-pressed="true"/.test(key)), [false, true, false]);
    assert.match(keys[1] ?? "", /bg-sky-500\/20/);
    assert.match(keys[0] ?? "", />Jan</);
  });

  it("draws the calendar's keys with a lamp and a second line, three across", () => {
    const html = renderToStaticMarkup(
      <MonthGrid
        label="2024"
        paint="key"
        months={[
          { month: 5, year: 2024, sublabel: "Tight" },
          { month: 6, year: 2024, sublabel: "Easing" },
        ]}
        selectedMonth={6}
        selectedYear={2024}
        onSelect={() => {}}
      />,
    );
    assert.match(html, /<fieldset class="grid min-w-0 grid-cols-3 gap-1\.5"><legend class="sr-only">2024<\/legend>/);
    const keys = buttons(html);
    for (const key of keys) {
      assert.match(key, /class="weather-key [^"]* p-2"/);
      assert.match(key, /weather-segment-lamp/);
    }
    assert.match(keys[0] ?? "", /May[\s\S]*Tight/);
    assert.match(keys[1] ?? "", /aria-pressed="true"/);
  });

  it("selects across years by month and year, as the known periods need", () => {
    const html = renderToStaticMarkup(
      <MonthGrid
        paint="key"
        columns={2}
        months={[
          { month: 3, year: 2020, label: "Mar 2020" },
          { month: 3, year: 2023, label: "Mar 2023" },
        ]}
        selectedMonth={3}
        selectedYear={2023}
        onSelect={() => {}}
      />,
    );
    assert.match(html, /grid-cols-2/);
    const keys = buttons(html);
    assert.deepEqual(keys.map((key) => /aria-pressed="true"/.test(key)), [false, true]);
    assert.match(keys[0] ?? "", /px-2\.5 py-1\.5/);
    assert.match(keys[0] ?? "", /Mar 2020/);
  });

  it("disables a month off the record in the /signals paint", () => {
    const html = renderToStaticMarkup(
      <MonthGrid
        paint="panel"
        months={[{ month: 1 }, { month: 2, disabled: true }]}
        selectedMonth={1}
        onSelect={() => {}}
      />,
    );
    assert.match(html, /<fieldset class="grid min-w-0 grid-cols-3 gap-2">/);
    const [first, second] = buttons(html);
    assert.match(first ?? "", /aria-pressed="true"/);
    assert.match(first ?? "", /bg-sky-500\/12/);
    assert.doesNotMatch(first ?? "", / disabled=""/);
    assert.match(second ?? "", / disabled=""/);
    assert.match(second ?? "", /cursor-not-allowed/);
  });

  it("is the one month picker: no hand-drawn month buttons in the pickers", () => {
    for (const path of [
      "app/components/TimeMachineCalendarPicker.tsx",
      "app/signals/components/TimeMachineMonthPicker.tsx",
      "app/components/timeMachineDatePicker.tsx",
      "app/history/historyExplorer.tsx",
    ]) {
      const file = source(path);
      assert.match(file, /<MonthGrid\b/, `${path} draws its own months`);
      assert.doesNotMatch(file, /aria-pressed=|<button[^>]*weather-key|<Popover\.Close/, `${path} hand-draws a month key`);
    }
  });
});

describe("LabeledSegmentedControl", () => {
  it("puts the visible name before the radio group on one wrapping row", () => {
    const html = renderToStaticMarkup(
      <LabeledSegmentedControl
        label="Stage"
        rowClassName="extra-row"
        ariaLabel="Company stage"
        options={[{ key: "a", label: "A" }, { key: "b", label: "B" }]}
        value="a"
        onSelect={() => {}}
      />,
    );
    assert.match(html, /^<div class="flex flex-wrap items-center gap-1\.5 extra-row"><span class="type-eyebrow mr-1">Stage<\/span><fieldset/);
    assert.match(html, /<legend class="sr-only">Company stage<\/legend>/);
    assert.equal([...html.matchAll(/type="radio"/g)].length, 2);
  });

  it("is the row the stage, runway and share pickers use", () => {
    for (const path of [
      "app/components/StagePersonaSelector.tsx",
      "app/components/RunwayPersonaSelector.tsx",
      "app/share/sharePageFormats.tsx",
      "app/share/shareImageArtifacts.tsx",
    ]) {
      assert.match(source(path), /<LabeledSegmentedControl\b/, `${path} hand-writes the labelled row`);
    }
  });
});

describe("a segmented control that can be left empty", () => {
  it("starts with nothing chosen and says how to clear in the legend", () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        ariaLabel="Runway band for investor update"
        options={[{ key: "a", label: "A" }, { key: "b", label: "B" }]}
        value={undefined}
        onSelect={() => {}}
        onClear={() => {}}
        ordinal
      />,
    );
    assert.equal([...html.matchAll(/ checked=""/g)].length, 0);
    assert.match(html, /<legend class="sr-only">Runway band for investor update<span>\. Press the chosen option again to clear it\.<\/span><\/legend>/);
  });

  it("keeps the share page's runway band optional, on the shared control", () => {
    const share = source("app/share/sharePageFormats.tsx");
    assert.match(share, /ariaLabel="Runway band for investor update"[\s\S]*?onClear=\{\(\) => setRunwayBand\(null\)\}/);
    assert.doesNotMatch(share, /setRunwayBand\(active \? null/, "the hand-rolled toggle buttons are back");
  });
});

describe("SlidePanel", () => {
  it("is a fixed, self-scrolling panel at the right in both placements", () => {
    for (const placement of ["corner", "sheet"] as const) {
      const classes = slidePanelClassName(placement);
      for (const part of ["weather-slide-panel", "fixed", "right-0", "z-[var(--z-modal)]", "overflow-y-auto", "overscroll-contain", "bg-[color:var(--bg-panel)]"]) {
        assert.ok(classes.split(" ").includes(part), `${placement} lacks ${part}`);
      }
    }
    assert.equal(SLIDE_PANEL_BACKDROP_CLASS, "fixed inset-0 z-[var(--z-overlay)] bg-black/40");
  });

  it("keeps the time machine a card under the header and the share rail a sheet on a phone", () => {
    const corner = slidePanelClassName("corner").split(" ");
    const sheet = slidePanelClassName("sheet").split(" ");
    for (const part of ["top-0", "mt-14", "sm:w-[20rem]", "rounded-lg"]) assert.ok(corner.includes(part), part);
    for (const part of ["bottom-0", "rounded-t-2xl", "pb-[max(1rem,env(safe-area-inset-bottom))]", "sm:top-0", "sm:w-[22rem]"]) {
      assert.ok(sheet.includes(part), part);
    }
  });

  it("closes through the site's close key, and both panels go through it", () => {
    const panel = source("app/components/ui/slidePanel.tsx");
    assert.match(panel, /<Dialog\.Close className=\{CLOSE_CONTROL_CLASS\} aria-label=\{closeLabel\}>\s*<CloseIcon \/>/);
    assert.match(panel, /onOpenChange=\{\(nextOpen\) => \{\s*if \(!nextOpen\) onClose\(\);/);
    for (const path of ["app/components/shareRail.tsx", "app/components/timeMachineDatePicker.tsx"]) {
      const file = source(path);
      assert.match(file, /<SlidePanel\b/, `${path} builds its own panel`);
      assert.doesNotMatch(file, /Dialog\.(Backdrop|Popup)|weather-slide-panel/, `${path} hand-builds the dialog again`);
    }
  });
});
