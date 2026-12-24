/**
 * The shared pieces the pickers and the slide panels go through (2026-12-16): one month
 * grid with a paint per surface, one labelled segmented row, a clearable segmented
 * control, and one slide panel. The suite has no DOM, so the panels and the calendars (which
 * are portalled, and render nothing on the server) are drawn through `renderOverlay`.
 */
import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MonthGrid } from "../../../app/components/history/monthGrid";
import { LabeledSegmentedControl, SegmentedControl } from "../../../app/components/ui/segmentedControl";
import { SLIDE_PANEL_BACKDROP_CLASS, SlidePanel, slidePanelClassName } from "../../../app/components/ui/slidePanel";
import { Dialog } from "@base-ui/react/dialog";
import { RunwayPersonaSelector } from "../../../app/components/RunwayPersonaSelector";
import { ShareRail } from "../../../app/components/shareRail";
import { StagePersonaSelector } from "../../../app/components/StagePersonaSelector";
import { TimeMachineCalendarPicker } from "../../../app/components/TimeMachineCalendarPicker";
import { TimeMachineDatePicker } from "../../../app/components/timeMachineDatePicker";
import { CLOSE_CONTROL_CLASS } from "../../../app/components/ui/closeControl";
import { CloseIcon } from "../../../app/components/uiIcons";
import { HistoryExplorer } from "../../../app/history/historyExplorer";
import SharePage from "../../../app/share/page";
import { BriefPicture } from "../../../app/share/shareFiles";
import { SharePageFormats } from "../../../app/share/sharePageFormats";
import { TimeMachineMonthPicker } from "../../../app/signals/components/TimeMachineMonthPicker";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { attributesOf, textsOf } from "../../fixtures/htmlQuery";
import { renderOverlay } from "../../fixtures/renderOverlay";
import { mountRouter, propsHandedTo } from "../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();
mountRouter();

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
    const history = [{ record_date: "2026-01-30", regime: "EXPANSION" }, { record_date: "2026-02-27", regime: "DEFENSIVE" }];
    const series = getTimeMachineRegimeSeries(24);
    const pickers = {
      "the calendar over the call": renderOverlay(<TimeMachineCalendarPicker currentDateLabel="Week of Mar 2, 2026" isHistorical={false} history={history} />),
      "the formula's month picker": renderOverlay(
        <TimeMachineMonthPicker
          calendarMonths={[1, 2]}
          calendarYear={2026}
          errorId="month-error"
          isInvalid={false}
          maxYear={2026}
          minYear={2025}
          month={1}
          monthOptions={[{ value: 1, label: "January" }, { value: 2, label: "February" }, { value: 3, label: "March" }]}
          monthRef={{ current: null }}
          onCalendarYearChange={() => {}}
          onSelectMonth={() => {}}
          onUnavailableSelection={() => {}}
          selectedLabel="January 2026"
          year={2026}
        />,
      ),
      "the time machine": renderOverlay(<TimeMachineDatePicker onClose={() => {}} />),
      "History's explorer": renderOverlay(<HistoryExplorer initialMonth={0} initialYear={0} regimeSeries={series} />),
    };
    /* MonthGrid's keys say whether they are pressed, in a fieldset; no month key stands outside one. */
    const monthKey = /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?![a-z])/;
    for (const [name, html] of Object.entries(pickers)) {
      assert.ok(textsOf(html, "fieldset button[aria-pressed]").some((text) => monthKey.test(text)), `${name} draws its own months`);
      const outside = textsOf(html.replace(/<fieldset[\s\S]*?<\/fieldset>/g, ""), "button");
      assert.deepEqual(outside.filter((text) => monthKey.test(text)), [], `${name} hand-draws a month key`);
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

  it("is the row the stage, runway and share pickers use", async () => {
    const [formats] = propsHandedTo(await SharePage(), SharePageFormats);
    assert.ok(formats);
    const pickers = {
      Stage: renderToStaticMarkup(<StagePersonaSelector activeStage="series-a" />),
      "Cash runway": renderToStaticMarkup(<RunwayPersonaSelector />),
      As: renderToStaticMarkup(<SharePageFormats {...formats} />),
      Shape: renderToStaticMarkup(<BriefPicture />),
    };
    /* The visible name, then the group it names, in the one wrapping row. */
    for (const [label, html] of Object.entries(pickers)) {
      const row = new RegExp(`<div class="flex flex-wrap items-center gap-1\\.5[^"]*"><span class="type-eyebrow mr-1">${label}<\\/span><fieldset`);
      assert.match(html, row, `${label} hand-writes the labelled row`);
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

  it("keeps the share page's runway band optional, on the shared control", async () => {
    const [formats] = propsHandedTo(await SharePage(), SharePageFormats);
    const investor = formats?.options.find((option) => option.kind === "investor");
    assert.ok(formats && investor);
    /* Handed the investor update alone, the page opens on it. */
    const html = renderToStaticMarkup(<SharePageFormats {...formats} options={[investor]} />);
    const band = [...html.matchAll(/<fieldset[\s\S]*?<\/fieldset>/g)].map((match) => match[0]).find((field) => field.includes("Runway band for investor update"));
    assert.ok(band);
    assert.match(band, /Press the chosen option again to clear it\./);
    assert.doesNotMatch(band, / checked=""/, "nothing chosen for the reader");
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
    let closed = 0;
    const panel = <SlidePanel title="Share" ariaLabel="Share this page" closeLabel="Close share panel" onClose={() => { closed += 1; }}>Body</SlidePanel>;
    const html = renderOverlay(panel);
    assert.ok(html.includes(renderToStaticMarkup(<button type="button" className={CLOSE_CONTROL_CLASS} aria-label="Close share panel"><CloseIcon /></button>)));
    /* Escape, the backdrop and the key all reach the dialog as a change to closed. */
    const [root] = propsHandedTo(SlidePanel(panel.props), Dialog.Root);
    const report = root?.onOpenChange;
    assert.ok(report);
    Reflect.apply(report, undefined, [true]);
    assert.equal(closed, 0);
    Reflect.apply(report, undefined, [false]);
    assert.equal(closed, 1);
    for (const [name, placement, overlay] of [
      ["the share rail", "sheet", <ShareRail key="rail" onClose={() => {}} />],
      ["the time machine", "corner", <TimeMachineDatePicker key="picker" onClose={() => {}} />],
    ] as const) {
      assert.deepEqual(attributesOf(renderOverlay(overlay), "dialog", "class"), [slidePanelClassName(placement)], `${name} hand-builds the dialog again`);
    }
  });
});
