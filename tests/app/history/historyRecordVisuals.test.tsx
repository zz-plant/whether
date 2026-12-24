import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { buildRecordCalendar, describeMonthReading } from "../../../lib/report/history/recordCalendar";
import {
  CHANGE_APPROACH_SCALE_PTS,
  buildAdvanceWarningMarks,
  buildChangeAlignment,
  buildChangeApproach,
  describeAdvanceWarning,
  describeChangeApproach,
  spreadLabelPositions,
} from "../../../lib/report/history/advanceWarning";
import { buildLatitudeChart } from "../../../lib/report/history/latitudeChart";
import { buildTrackRecord } from "../../../lib/report/history/trackRecord";
import { describeLatitudeAgainstConditions, latitudeConditionLine } from "../../../lib/report/history/trackRecordCopy";
import { buildRegimeTrackRecord } from "../../../lib/summary/regimeTrackRecord";
import { getTimeMachineRegimeSeries, type TimeMachineRegimeEntry } from "../../../lib/timeMachine/timeMachineCache";
import { REGIME_LABELS, isRegimeKey } from "../../../lib/regimePresentation";
import { ChangeAlignmentFigure } from "../../../app/components/history/changeAlignment";
import { ConditionsByYear } from "../../../app/components/history/conditionsByYear";
import { ConfidenceRecordSummary } from "../../../app/components/history/confidenceRecord";
import { TrackRecordSection } from "../../../app/components/history/TrackRecordSection";
import { TrackRecordTable } from "../../../app/components/history/TrackRecord";

/*
 * /history's record drawings (2026-11-18): the month grid, the advance-warning
 * marks, the approach drawings beside the grading table, and the room-to-move chart;
 * and, since 2026-12-01, every change laid over the others at the month it happened.
 * Each is held to the words beside it: the same model, the same counts, the same links.
 * Observations are handwritten where a number is checked, so every expected value is
 * checkable by eye; the bundled record is used where the page's own agreement is.
 */
type Regime = TimeMachineRegimeEntry["regime"];
const entry = (recordDate: string, regime: Regime, tightness: number, riskAppetite: number, shock?: boolean): TimeMachineRegimeEntry => ({
  year: Number(recordDate.slice(0, 4)),
  month: Number(recordDate.slice(5, 7)),
  recordDate,
  regime,
  summary: "",
  tightness,
  riskAppetite,
  ...(shock ? { shock } : {}),
});

const record = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
const textOf = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("the month grid reads the record by calendar", () => {
  const series = [
    entry("2024-11-29", "SCARCITY", 90, 42),
    entry("2024-12-31", "SCARCITY", 90, 53),
    entry("2025-01-31", "SCARCITY", 90, 54),
    entry("2025-02-28", "DEFENSIVE", 90, 61),
    entry("2025-03-31", "DEFENSIVE", 90, 60),
    entry("2025-04-30", "EXPANSION", 43, 68),
  ];

  it("lays a row per year, newest first, with a slot per month and none invented", () => {
    const calendar = buildRecordCalendar(series);
    assert.ok(calendar);
    assert.deepEqual(calendar.years.map((row) => row.year), [2025, 2024]);
    for (const row of calendar.years) assert.equal(row.months.length, 12);
    const [y2025, y2024] = calendar.years;
    assert.deepEqual(y2025?.months.map((cell) => cell?.regime ?? null).slice(0, 5), ["SCARCITY", "DEFENSIVE", "DEFENSIVE", "EXPANSION", null]);
    assert.equal(y2024?.months.filter(Boolean).length, 2, "only the two months on record in 2024");
    assert.equal(calendar.rangeLabel, "Nov 2024 – Apr 2025");
  });

  it("marks where a stretch starts within its row, so the glyph names each row", () => {
    const calendar = buildRecordCalendar(series);
    const y2025 = calendar?.years[0]?.months ?? [];
    assert.deepEqual(y2025.slice(0, 4).map((cell) => cell?.runStart), [true, true, false, true], "a new row restarts the stretch");
  });

  it("names each month with both scores and opens it in the time machine", () => {
    const cell = buildRecordCalendar(series)?.years[0]?.months[1];
    assert.equal(cell?.label, "Feb 2025 · Cloudy · funding pressure 90, risk appetite 61");
    assert.equal(cell?.label, describeMonthReading(series[3]!));
    assert.equal(cell?.href, "/?month=2&year=2025");
  });

  it("counts the months under each condition, mildest first", () => {
    assert.deepEqual(buildRecordCalendar(series)?.totals, [
      { regime: "EXPANSION", months: 1 },
      { regime: "DEFENSIVE", months: 2 },
      { regime: "SCARCITY", months: 3 },
    ]);
  });

  it("folds older years behind one disclosure while keeping every month server-rendered", () => {
    const calendar = buildRecordCalendar(record);
    assert.ok(calendar);
    const html = renderToStaticMarkup(
      <ConditionsByYear calendar={calendar} yearHref={(year) => `/history/${year}`} visibleYears={10} />,
    );
    assert.match(html, new RegExp(`Show all ${calendar.years.length} years`));
    assert.equal((html.match(/data-date=/g) ?? []).length, record.length);
  });

  it("draws every month on the record as a link, with one stop in the tab order", () => {
    const calendar = buildRecordCalendar(record);
    assert.ok(calendar);
    const html = renderToStaticMarkup(<ConditionsByYear calendar={calendar} yearHref={(year) => `/history/${year}`} />);
    const cells = [...html.matchAll(/<a href="(\/\?month=\d+&amp;year=\d+)" aria-label="([^"]+)" data-readout-text="([^"]+)"[^>]*tabindex="(-?\d)"/g)];
    assert.equal(cells.length, record.length, "a link per month-end");
    assert.ok(cells.every(([, , label, readout]) => label === readout), "the readout prints the link's own name");
    assert.equal(cells.filter(([, , , , tab]) => tab === "0").length, 1);
    const latest = record.at(-1);
    assert.ok(latest);
    assert.match(html, new RegExp(`data-date="${latest.recordDate}"[^>]*tabindex="0"`), "the newest month is the stop");
    /* Each condition in a cell carries its fill and pattern from the published weeks' class. */
    assert.equal((html.match(/class="record-week-cell flex h-\[1\.875rem\]/g) ?? []).length, record.length);
    for (const { regime, months } of calendar.totals) {
      assert.equal(record.filter((month) => month.regime === regime).length, months);
    }
    /* A glyph only where a stretch starts in its row, and every glyph drawn is named in the key. */
    const runStarts = calendar.years.flatMap((row) => row.months).filter((cell) => cell?.runStart);
    const glyphs = [...html.matchAll(/<svg[^>]*data-regime="([A-Z]+)"[^>]*data-calendar-run-glyph=""/g)];
    assert.equal(glyphs.length, runStarts.length);
    const key = html.slice(html.indexOf('aria-label="Months under each condition"'));
    for (const [, regime = ""] of glyphs) {
      assert.ok(isRegimeKey(regime));
      assert.match(key, new RegExp(`data-condition-word=""[^>]*>${REGIME_LABELS[regime]}<`));
    }
  });
});

describe("advance warning comes from one grading", () => {
  it("words a warned change, a shock and a plain miss as the table always did", () => {
    assert.equal(describeAdvanceWarning({ signaled: true, leadMonths: 2 }, 5, false), "within 5 pts of its line 2 mo before");
    assert.equal(describeAdvanceWarning({ signaled: false, leadMonths: 0 }, 5, true), "none: still 5+ pts away the month before");
    assert.equal(describeAdvanceWarning({ signaled: false, leadMonths: 0 }, 5, false), "none");
  });

  it("gives the summary's count and its marks from the same object", () => {
    const marks = buildAdvanceWarningMarks(record);
    const graded = buildRegimeTrackRecord(record);
    assert.equal(marks.total, graded.transitions.length);
    assert.equal(marks.warned, graded.signaledCount);
    assert.equal(marks.marks.filter((mark) => mark.signaled).length, marks.warned);
    const dates = marks.marks.map((mark) => mark.atDate);
    assert.deepEqual(dates, [...dates].sort(), "oldest first");
  });

  it("labels a mark with its month, its change and the table's words, and links its month", () => {
    const { marks } = buildAdvanceWarningMarks([
      entry("2026-01-30", "EXPANSION", 60, 62),
      entry("2026-02-27", "EXPANSION", 66, 61),
      entry("2026-03-31", "DEFENSIVE", 73, 58),
    ]);
    assert.equal(marks[0]?.label, "Mar 2026 · Sunny → Cloudy · within 5 pts of its line 1 mo before");
    assert.equal(marks[0]?.href, "/?month=3&year=2026");
  });

  it("renders the sentence and one mark per change, filled where warned", () => {
    const html = renderToStaticMarkup(<ConfidenceRecordSummary />);
    const { total, warned, marks } = buildAdvanceWarningMarks(record);
    assert.match(textOf(html), new RegExp(`${warned} of ${total} changes had advance warning`));
    const links = [...html.matchAll(/<a href="([^"]+)" aria-label="([^"]+)" data-readout-text="([^"]+)"( data-warned="")?/g)];
    assert.equal(links.length, total);
    assert.equal(links.filter((link) => link[4]).length, warned);
    assert.deepEqual(links.map((link) => link[2]), marks.map((mark) => mark.label.replace(/&/g, "&amp;")));
    assert.ok(links.every(([, href]) => /^\/\?month=\d+&amp;year=\d+$/.test(href ?? "")), "each mark opens its month in the time machine");
  });
});

describe("each graded change draws how its score came to the line", () => {
  /* Funding pressure walks into the band and over its line at 70: up is the side it left. */
  const walk = [
    entry("2025-01-31", "EXPANSION", 40, 60),
    entry("2025-02-28", "EXPANSION", 50, 60),
    entry("2025-03-31", "EXPANSION", 60, 60),
    entry("2025-04-30", "EXPANSION", 66, 60),
    entry("2025-05-30", "EXPANSION", 68, 60),
    entry("2025-06-30", "EXPANSION", 72, 60),
    entry("2025-07-31", "EXPANSION", 74, 60),
    entry("2025-08-29", "DEFENSIVE", 80, 60),
  ];
  const [transition] = buildRegimeTrackRecord(walk).transitions;

  it("orients the distance so the side it left is up, over six months and the change", () => {
    assert.ok(transition);
    const approach = buildChangeApproach(walk, transition, { nearBandPts: 5 });
    assert.ok(approach);
    assert.equal(approach.axis, "tightness");
    assert.equal(approach.line, 70);
    assert.deepEqual(approach.points.map((point) => point.distance), [20, 10, 4, 2, -2, -4, -10]);
    assert.equal(approach.points.at(-1)?.recordDate, transition.atDate);
    assert.equal(
      describeChangeApproach(approach),
      "Funding pressure, points short of its line at 70 (minus means past it), Feb 2025 to Jul 2025: +20, +10, +4, +2, −2, −4; at the change, Aug 2025: −10.",
    );
  });

  it("flips the sign for a score that crossed upward, so every drawing reads the same way up", () => {
    const easing = [entry("2026-01-30", "SCARCITY", 90, 44), entry("2026-02-27", "SCARCITY", 90, 48), entry("2026-03-31", "DEFENSIVE", 90, 58)];
    const [change] = buildRegimeTrackRecord(easing).transitions;
    assert.ok(change);
    assert.deepEqual(buildChangeApproach(easing, change, { nearBandPts: 5 })?.points.map((point) => point.distance), [6, 2, -8]);
  });

  it("is null for a change it cannot find on the series it is given", () => {
    assert.ok(transition);
    assert.equal(buildChangeApproach(walk.slice(0, 3), transition, { nearBandPts: 5 }), null);
  });

  it("puts a drawing in every row, beside the row's own words, on one stated scale", () => {
    const window = record.slice(-60);
    const html = renderToStaticMarkup(<TrackRecordSection series={window} history={record} />);
    const rows = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
    const rowCount = (rows.match(/<tr/g) ?? []).length;
    assert.ok(rowCount > 0);
    assert.equal((rows.match(/data-change-approach/g) ?? []).length, rowCount, "a drawing per row");
    assert.match(textOf(html), new RegExp(`Anything more than ${CHANGE_APPROACH_SCALE_PTS} pts from the line runs off the edge`), "the scale is stated");
    const graded = buildRegimeTrackRecord(window);
    const shock = new Map(window.map((month) => [month.recordDate, month.shock === true]));
    for (const change of graded.transitions) {
      assert.ok(textOf(rows).includes(describeAdvanceWarning(change, graded.nearBandPts, shock.get(change.atDate) === true)));
    }
  });
});

describe("every change shares one drawing, lined up at the month it happened", () => {
  /* Funding pressure walks to its line at 70 and over it; then risk appetite drops through 50 in one month. */
  const walk = [
    entry("2025-01-31", "EXPANSION", 40, 60),
    entry("2025-02-28", "EXPANSION", 68, 60),
    entry("2025-03-31", "DEFENSIVE", 80, 60),
    entry("2025-04-30", "DEFENSIVE", 85, 62),
    entry("2025-05-30", "DEFENSIVE", 90, 70),
    entry("2025-06-30", "SCARCITY", 90, 30),
    entry("2025-07-31", "SCARCITY", 90, 28),
  ];

  it("places each month by its distance from the change, the side the score left up", () => {
    const alignment = buildChangeAlignment(walk, { monthsEachSide: 2 });
    assert.ok(alignment);
    assert.deepEqual(alignment.panels.map((panel) => [panel.axis, panel.line, panel.traces.length, panel.warned]), [
      ["riskAppetite", 50, 1, 0],
      ["tightness", 70, 1, 1],
    ]);
    const [appetite, pressure] = alignment.panels.map((panel) => panel.traces[0]);
    assert.deepEqual(pressure?.points.map((point) => [point.offset, point.distance]), [[-2, 30], [-1, 2], [0, -10], [1, -15], [2, -20]]);
    assert.equal(pressure?.open, false);
    assert.deepEqual(appetite?.points.map((point) => [point.offset, point.distance]), [[-2, 12], [-1, 20], [0, -20], [1, -22]]);
    assert.equal(appetite?.open, true, "the record ends a month after it, so it is still running");
    assert.equal(alignment.scalePts, 50, "the furthest reading drawn is 30, and the scale ends on the next 25");
  });

  it("says what the drawing bears out, from the same traces", () => {
    const alignment = buildChangeAlignment(walk, { monthsEachSide: 2 });
    assert.deepEqual(alignment?.sentences, [
      "Risk appetite set off 1 change, none with advance warning. Funding pressure set off 1 change, 1 with advance warning.",
      "2 months after a change, the score that set it off was still past its line in the 1 change old enough to check.",
    ]);
    assert.equal(alignment?.panels[1]?.traces[0]?.label, "Mar 2025 · Sunny → Cloudy · within 5 pts of its line 1 mo before · 2 mo later, 20 pts past its line");
  });

  it("names a change whose score came back, and counts only changes the record has followed the whole way", () => {
    const back = [
      entry("2025-01-31", "EXPANSION", 40, 53),
      entry("2025-02-28", "VOLATILE", 40, 44),
      entry("2025-03-31", "VOLATILE", 40, 50),
    ];
    assert.equal(
      buildChangeAlignment(back, { monthsEachSide: 1 })?.sentences[1],
      "1 month after a change, the score that set it off was still past its line in 0 of the 1 change old enough to check. After the Feb 2025 change it was back at its line.",
    );
    assert.equal(buildChangeAlignment(back, { monthsEachSide: 6 })?.sentences.length, 1, "no change has six months after it, so nothing is said of where they ended");
  });

  it("is null for a record with no change", () => {
    assert.equal(buildChangeAlignment(walk.slice(0, 2)), null);
  });

  it("agrees with the marks on the bundled record: the same changes, the same warned count", () => {
    const alignment = buildChangeAlignment(record);
    const marks = buildAdvanceWarningMarks(record);
    assert.ok(alignment);
    assert.equal(alignment.total, marks.total);
    assert.equal(alignment.panels.reduce((sum, panel) => sum + panel.warned, 0), marks.warned);
    const traces = alignment.panels.flatMap((panel) => panel.traces);
    assert.deepEqual(traces.map((trace) => trace.atDate).sort(), marks.marks.map((mark) => mark.atDate).sort());
    for (const trace of traces) {
      const mark = marks.marks.find((candidate) => candidate.atDate === trace.atDate);
      assert.equal(trace.signaled, mark?.signaled);
      assert.ok(trace.label.startsWith(mark?.label ?? "missing"), "a trace is named with its mark's words");
      assert.equal(trace.points.find((point) => point.offset === 0)?.recordDate, trace.atDate);
      for (const point of trace.points) assert.ok(Math.abs(point.distance) <= alignment.scalePts, "no reading leaves the drawing");
    }
  });

  it("draws a trace and a named end for every change, a diamond filled where it had warning", () => {
    const alignment = buildChangeAlignment(record);
    assert.ok(alignment);
    const html = renderToStaticMarkup(<ChangeAlignmentFigure alignment={alignment} />);
    assert.equal((html.match(/data-change-trace="/g) ?? []).length, alignment.total);
    assert.equal((html.match(/data-change-trace-end="/g) ?? []).length, alignment.total);
    const ends = html.split("data-change-trace-end=").slice(1);
    const filled = ends.filter((end) => /rotate-45[^"]*bg-current/.test(end.slice(0, end.indexOf("</span></span></span>")))).length;
    assert.equal(filled, buildAdvanceWarningMarks(record).warned);
    assert.equal((html.match(/data-change-alignment-panel="/g) ?? []).length, alignment.panels.length);
    const text = textOf(html);
    assert.match(text, new RegExp(`the shaded band is within ${alignment.nearBandPts} pts of it`), "the band is stated");
    assert.ok(text.includes(`+${alignment.scalePts}`) && text.includes(`−${alignment.scalePts}`), "the scale's ends are printed");
    for (const trace of alignment.panels.flatMap((panel) => panel.traces)) assert.ok(text.includes(trace.label), "each trace is read out");
  });

  it("keeps end labels apart without reordering them or leaving the plot", () => {
    assert.deepEqual(spreadLabelPositions([10, 50, 90], 9), [10, 50, 90], "labels with room stay where they are");
    const crowded = spreadLabelPositions([70, 73, 78], 9);
    assert.deepEqual(crowded.map((value, index) => (index === 0 ? 9 : Math.round((value - (crowded[index - 1] ?? 0)) * 100) / 100)), [9, 9, 9]);
    assert.ok(Math.abs(crowded.reduce((sum, value) => sum + value, 0) / 3 - (70 + 73 + 78) / 3) < 1e-9, "a crowd spreads about its own middle");
    assert.deepEqual(spreadLabelPositions([99, 98], 9), [100, 91], "given order is kept, and the edge holds");
    assert.deepEqual(spreadLabelPositions([1, 2, 3], 9), [0, 9, 18]);
  });
});

describe("room to move is drawn from the rows the table prints", () => {
  it("names the line the paragraph names", () => {
    assert.equal(latitudeConditionLine(), 44);
    assert.ok(describeLatitudeAgainstConditions().includes(`always ${latitudeConditionLine()} or higher`));
  });

  it("puts every row on the chart, oldest first, with its month's link and conditions", () => {
    const track = buildTrackRecord(record);
    assert.ok(track);
    const chart = buildLatitudeChart(track.allRows);
    assert.ok(chart);
    assert.equal(chart.points.length, track.allRows.length);
    assert.deepEqual(chart.points.map((point) => point.value), [...track.allRows].reverse().map((row) => row.boldness));
    assert.equal(chart.line, latitudeConditionLine());
    assert.equal(chart.runs.reduce((sum, run) => sum + run.length, 0), chart.points.length, "the strip covers every month once");
    assert.equal(chart.years[0]?.index, 0);
    const first = chart.points[0];
    assert.equal(first?.href, `/?month=${Number(first?.recordDate.slice(5, 7))}&year=${first?.recordDate.slice(0, 4)}`);
    assert.match(first?.readout ?? "", /^\w{3} \d{4} · Room to move \d+ · (Sunny|Cloudy|Stormy|Freezing)$/);
  });

  it("draws the chart above the folded table, its months as links, its domain stated", () => {
    const track = buildTrackRecord(record);
    assert.ok(track);
    const html = renderToStaticMarkup(<TrackRecordTable record={track} />);
    assert.ok(html.indexOf("data-latitude-chart") < html.indexOf("<details"), "the chart, then the fold");
    assert.equal((html.match(/<a href="\/\?month=\d+&amp;year=\d+" tabindex="-1" aria-label="[^"]+" data-index=/g) ?? []).length, track.allRows.length);
    assert.match(html, /data-latitude-line="44"/);
    assert.match(textOf(html), /Room to move at the end of each month, Jan 1990 – \w{3} \d{4}, from 0 to 100\. The dashed line is at 44/);
  });
});
