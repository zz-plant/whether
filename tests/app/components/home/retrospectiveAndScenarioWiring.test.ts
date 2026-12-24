import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { DecisionHero } from "../../../../app/components/DecisionHero";
import { PeriodControl } from "../../../../app/components/home/PeriodControl";
import { SinceLastVisit } from "../../../../app/components/home/SinceLastVisit";
import { WeekStepper } from "../../../../app/components/home/WeekStepper";
import { WhatChangedSection } from "../../../../app/components/home/WhatChangedSection";
import { TimeMachineCalendarPicker } from "../../../../app/components/TimeMachineCalendarPicker";
import { getMonthlyRegimeHistory } from "../../../../lib/summary/monthlyRegimeHistory";
import { homeElements, publishedArtifact, renderHome } from "../../../fixtures/renderHome";
import { mountOrder, propsHandedTo } from "../../../fixtures/renderPage";
import { serveUnreachableUpstreams } from "../../../fixtures/unreachableUpstreams";

serveUnreachableUpstreams();

/**
 * Pins for two review findings whose defect class is wiring: what mounts, and
 * what a picker receives. Neither shows in the page's HTML (the strip draws
 * nothing until it has read the browser, the calendar nothing until it opens),
 * so both are read from the props the route hands them.
 *
 * 1. `SinceLastVisit`'s effect is the only writer of `whether.lastSeenCall`.
 *    It once mounted behind the "visit" tab of a retrospective card, which
 *    stopped recording ordinary homepage visits entirely, so the later
 *    comparison compared against a much older visit — or none. The card is gone
 *    (2026-09-15 declutter: its hindsight panel restated the hero's own delta),
 *    and the strip mounts directly under the call with no tab or ternary
 *    between it and the page — on live briefs only, for the same reason as the
 *    runway notes: an archived month must not become the "last seen" call.
 * 2. The period picker is navigation coverage and must receive the full
 *    regime history; only the chart is scoped to the selected month.
 */

const archivedMonth = { searchParams: { month: "3", year: "2023" } };

describe("weekly retrospective recording", () => {
  it("mounts SinceLastVisit once, directly under the call, on live briefs", async () => {
    const { recordDateLabel, regimeLabel, call } = publishedArtifact(await renderHome());
    for (const options of [{}, { searchParams: { cadence: "monthly" } }, { searchParams: { ref: "share" } }]) {
      const page = await homeElements(options);
      const [strip, ...others] = propsHandedTo(page, SinceLastVisit);
      assert.ok(strip && others.length === 0, "one strip, one writer of lastSeenCall");
      assert.deepEqual(
        { recordDateLabel: strip.current.recordDateLabel, regimeLabel: strip.current.regimeLabel, call: strip.current.call },
        { recordDateLabel, regimeLabel, call },
        "the strip receives the current call",
      );
      const order = [DecisionHero, SinceLastVisit, WhatChangedSection];
      assert.deepEqual(mountOrder(page, order), order, "under the call it compares against, before the signals it precedes");
    }
    assert.equal(propsHandedTo(await homeElements(archivedMonth), SinceLastVisit).length, 0, "an archived month is not the last call seen");
  });
});

describe("period picker coverage", () => {
  it("receives the unfiltered regime history, not the aligned chart series", async () => {
    const everyMonth = getMonthlyRegimeHistory();
    assert.ok(everyMonth.some((month) => month.record_date > "2023-04"), "the record has months after the archived one");
    // The page hands the stepper the unfiltered series; the stepper's own component passes
    // its props straight to the picker. The extraction moved the mount, not the rule.
    const [control] = propsHandedTo(await homeElements(archivedMonth), PeriodControl);
    assert.ok(control);
    const [stepper] = propsHandedTo(PeriodControl(control), WeekStepper);
    assert.ok(stepper);
    const [picker] = propsHandedTo(WeekStepper(stepper), TimeMachineCalendarPicker);
    assert.deepEqual(picker?.history, everyMonth, "the calendar still reaches every month from an archived one");
  });
});
