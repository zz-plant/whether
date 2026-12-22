import { DEFAULT_THRESHOLDS, type RegimeThresholds } from "../regimeEngineCore";
import { getRegimePublicLabel } from "../regimePresentation";
import { formatMonthYearShortFromValue } from "../formatters";
import { buildTimeMachineHref } from "../timeMachine/timeMachineSelection";
import {
  buildRegimeTrackRecord,
  regimeSide,
  type FlippedAxis,
  type RegimeTransitionRecord,
} from "../summary/regimeTrackRecord";
import { regimeSignalLabel } from "./signalTranslations";

/**
 * Advance warning, per change in conditions, from one place (2026-11-18).
 *
 * /history states it three ways: the count beside the track record ("4 of 7 changes
 * had advance warning"), a mark for each change beside that count, and a row per
 * change in "How the record held up" with a small drawing of how the score that
 * crossed approached its line. The words of each row and the label of each mark
 * come from `describeAdvanceWarning`, and the drawing from `buildChangeApproach`,
 * which reads the same transition the words are graded from (§XV: a graphic and its
 * caption from one source).
 *
 * A fourth (2026-12-01): every change on one pair of axes, lined up at the month it
 * happened and carried six months past it (`buildChangeAlignment`), with the two
 * sentences it bears out. It reads the same grading, so a change that is filled in the
 * marks is filled there.
 */

type Observation = {
  recordDate: string;
  regime: string;
  tightness: number;
  riskAppetite: number;
  shock?: boolean;
};

/**
 * The table's "Advance warning" cell, and the tail of each mark's label: "within 5
 * pts of its line 2 mo before", "none: it crossed from 5+ pts away in one month"
 * (a shock crossing, which the replay walk flags), or "none".
 */
export const describeAdvanceWarning = (
  transition: Pick<RegimeTransitionRecord, "signaled" | "leadMonths">,
  nearBandPts: number,
  shock: boolean,
) =>
  transition.signaled
    ? `within ${nearBandPts} pts of its line ${transition.leadMonths} mo before`
    : shock
      ? `none: it crossed from ${nearBandPts}+ pts away in one month`
      : "none";

type AdvanceWarningMark = {
  atDate: string;
  from: string;
  to: string;
  signaled: boolean;
  /** "Sep 2022". */
  monthLabel: string;
  /** "Sep 2022 · Stormy → Freezing · within 5 pts of its line 2 mo before". */
  label: string;
  /** The month of the change in the time machine. There is no compare view to send it to (`/history/compare` redirects here). */
  href: string;
};

/**
 * Every change on the record, oldest first, graded once. The count the summary
 * prints is `warned` of `total` from this object, and the marks beside it are its
 * `marks`, so the sentence and the drawing cannot disagree.
 */
export const buildAdvanceWarningMarks = (series: readonly Observation[]) => {
  const ordered = [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const record = buildRegimeTrackRecord(ordered);
  const shockByDate = new Map(ordered.map((entry) => [entry.recordDate, entry.shock === true]));
  const marks: AdvanceWarningMark[] = record.transitions.map((transition) => {
    const monthLabel = formatMonthYearShortFromValue(transition.atDate);
    const warning = describeAdvanceWarning(transition, record.nearBandPts, shockByDate.get(transition.atDate) === true);
    return {
      atDate: transition.atDate,
      from: transition.from,
      to: transition.to,
      signaled: transition.signaled,
      monthLabel,
      label: `${monthLabel} · ${getRegimePublicLabel(transition.from)} → ${getRegimePublicLabel(transition.to)} · ${warning}`,
      href: buildTimeMachineHref("/", { year: Number(transition.atDate.slice(0, 4)), month: Number(transition.atDate.slice(5, 7)) }),
    };
  });
  return {
    total: record.transitions.length,
    warned: record.signaledCount,
    nearBandPts: record.nearBandPts,
    marks,
  };
};

/** Month-ends drawn before the change, beside the change month itself. */
export const CHANGE_APPROACH_MONTHS_BEFORE = 6;

/**
 * Every approach drawing runs this many points either side of the line, so a change
 * that hugged its line and one that jumped from far off look different on one scale.
 * A reading further out leaves the drawing; the table's footnote says so.
 */
export const CHANGE_APPROACH_SCALE_PTS = 25;

export type ChangeApproach = {
  axis: FlippedAxis;
  /** The axis's change line, on its 0–100 scale. */
  line: number;
  nearBandPts: number;
  /**
   * Oldest first; the last is the change month. `distance` is points from the line,
   * positive on the side the score left and negative past it, so every change reads
   * the same way up: it starts above and ends below.
   */
  points: { recordDate: string; value: number; distance: number }[];
};

type ChangeLines = Pick<RegimeThresholds, "tightnessRegime" | "riskAppetiteRegime">;

const lineOf = (axis: FlippedAxis, thresholds: ChangeLines) =>
  axis === "tightness" ? thresholds.tightnessRegime : thresholds.riskAppetiteRegime;

/**
 * The score a change is drawn by. Where a change crossed both lines (none on the record
 * has), it is the one nearer its line the month before, which is the one that could have
 * warned.
 */
const crossingAxis = (before: Observation, flippedAxes: readonly FlippedAxis[], thresholds: ChangeLines): FlippedAxis | undefined =>
  [...flippedAxes].sort(
    (left, right) => Math.abs(before[left] - lineOf(left, thresholds)) - Math.abs(before[right] - lineOf(right, thresholds)),
  )[0];

/**
 * How the score that crossed approached its line: the six month-ends before a change
 * and the change month, as distance from the line. A change that had warning sits
 * inside the band for the months the row's words count; one that had none runs
 * outside it and drops through in one step.
 *
 * Where a change crossed both lines (none on the record has), the axis drawn is the
 * one nearer its line the month before, which is the one that could have warned.
 * Null when the change is not on `history` or has no month before it.
 */
export const buildChangeApproach = (
  history: readonly Observation[],
  change: Pick<RegimeTransitionRecord, "atDate" | "from" | "flippedAxes">,
  {
    monthsBefore = CHANGE_APPROACH_MONTHS_BEFORE,
    thresholds = DEFAULT_THRESHOLDS,
    nearBandPts,
  }: {
    monthsBefore?: number;
    thresholds?: ChangeLines;
    nearBandPts: number;
  },
): ChangeApproach | null => {
  const ordered = [...history].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const index = ordered.findIndex((entry) => entry.recordDate === change.atDate);
  const before = ordered[index - 1];
  if (index < 1 || !before || change.flippedAxes.length === 0) return null;
  const axis = crossingAxis(before, change.flippedAxes, thresholds);
  if (!axis) return null;
  const line = lineOf(axis, thresholds);
  const leftAbove = regimeSide(change.from, axis);
  return {
    axis,
    line,
    nearBandPts,
    points: ordered.slice(Math.max(0, index - monthsBefore), index + 1).map((entry) => ({
      recordDate: entry.recordDate,
      value: entry[axis],
      distance: leftAbove ? entry[axis] - line : line - entry[axis],
    })),
  };
};

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");

/**
 * The drawing's accessible name: "Funding pressure, in points from its line at 70 on
 * the side it left, Mar 2022 to Aug 2022: +70, +70, +44, +10, −1, −5; at the change,
 * Sep 2022: −9."
 */
export const describeChangeApproach = (approach: ChangeApproach) => {
  const before = approach.points.slice(0, -1);
  const change = approach.points.at(-1);
  const firstBefore = before.at(0);
  const lastBefore = before.at(-1);
  if (!change || !firstBefore || !lastBefore) return "";
  return (
    `${regimeSignalLabel[approach.axis]}, in points from its line at ${approach.line} on the side it left, ` +
    `${formatMonthYearShortFromValue(firstBefore.recordDate)} to ${formatMonthYearShortFromValue(lastBefore.recordDate)}: ` +
    `${before.map((point) => signed(point.distance)).join(", ")}; at the change, ` +
    `${formatMonthYearShortFromValue(change.recordDate)}: ${signed(change.distance)}.`
  );
};

/** Month-ends drawn either side of the change month when every change shares one drawing. */
const CHANGE_ALIGNMENT_MONTHS_EACH_SIDE = 6;

/** The drawing's scale grows in steps of this many points, so its ends are round numbers. */
const CHANGE_ALIGNMENT_SCALE_STEP_PTS = 25;

export type ChangeAlignmentTrace = {
  atDate: string;
  /** The conditions the change left and reached, as engine keys. */
  from: string;
  to: string;
  /** "Sep 2022". */
  monthLabel: string;
  signaled: boolean;
  /** The month of the change in the time machine. */
  href: string;
  /** The mark's words, then where the score stood at the end of the drawing: "Sep 2022 · Stormy → Freezing · within 5 pts of its line 2 mo before · 6 mo later, 30 pts past its line". */
  label: string;
  /**
   * Oldest first. `offset` is month-ends from the change (0 is the change month);
   * `distance` is points from the line, positive on the side the score left, as in
   * `ChangeApproach`. A month the record does not hold is absent, never filled in.
   */
  points: { offset: number; recordDate: string; distance: number }[];
  /** True when the record ends before the drawing's last month, so the trace is still running. */
  open: boolean;
};

type ChangeAlignmentPanel = {
  axis: FlippedAxis;
  /** "Risk appetite". */
  name: string;
  /** The score's change line, on its 0–100 scale. */
  line: number;
  /** Oldest change first. */
  traces: ChangeAlignmentTrace[];
  warned: number;
};

export type ChangeAlignment = {
  monthsEachSide: number;
  /** Every panel runs this many points either side of the line: the furthest reading drawn, rounded up. */
  scalePts: number;
  nearBandPts: number;
  total: number;
  /** One per score that has changed conditions, risk appetite first. */
  panels: ChangeAlignmentPanel[];
  /** What the drawing bears out, as the sentences beside it: which score crossed and how often with warning, then where it stood at the end. */
  sentences: string[];
  /** The counts in the second sentence: changes with every month after them on record, and how many still had the score past its line at the end. */
  settled: { followed: number; past: number };
  /** "Jan 2012 – Oct 2026". */
  rangeLabel: string;
};

const changesWord = (count: number) => (count === 1 ? "change" : "changes");

const describeEndDistance = (distance: number) =>
  distance === 0 ? "at its line" : `${Math.abs(distance)} pts ${distance < 0 ? "past its line" : "back on the side it left"}`;

/** "6 mo later, 30 pts past its line"; a trace the record cuts short says how far it runs. */
const describeTraceEnd = (trace: Pick<ChangeAlignmentTrace, "points">) => {
  const end = trace.points.at(-1);
  if (!end || end.offset <= 0) return null;
  return `${end.offset} mo later, ${describeEndDistance(end.distance)}`;
};

/**
 * Every change on the record, lined up at the month it happened: the score that
 * crossed, as points from its line, from six month-ends before the change to six after.
 *
 * The grading table draws each change's approach in its own row, which shows one change
 * at a time and stops at the change. Laid over each other and carried on, the same
 * readings answer two things no row does: whether the changes with warning share a
 * shape (they sit in the band before they cross; the others arrive from far off), and
 * whether a change sticks (where the score stands six months on). The changes are split
 * by the score that crossed, since the two move differently: funding pressure is set by
 * the short-term rate and moves in steps, risk appetite by the curve and drifts.
 *
 * Seven changes is the whole record, so nothing here is averaged: every trace is one
 * change, named at its end. Null when the record holds no change that can be drawn.
 */
export const buildChangeAlignment = (
  series: readonly Observation[],
  {
    monthsEachSide = CHANGE_ALIGNMENT_MONTHS_EACH_SIDE,
    thresholds = DEFAULT_THRESHOLDS,
  }: { monthsEachSide?: number; thresholds?: ChangeLines } = {},
): ChangeAlignment | null => {
  const ordered = [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const record = buildRegimeTrackRecord(ordered);
  const marks = new Map(buildAdvanceWarningMarks(ordered).marks.map((mark) => [mark.atDate, mark]));
  const byAxis = new Map<FlippedAxis, ChangeAlignmentTrace[]>();

  for (const change of record.transitions) {
    const index = ordered.findIndex((entry) => entry.recordDate === change.atDate);
    const before = ordered[index - 1];
    const mark = marks.get(change.atDate);
    if (index < 1 || !before || !mark) continue;
    const axis = crossingAxis(before, change.flippedAxes, thresholds);
    if (!axis) continue;
    const line = lineOf(axis, thresholds);
    const leftAbove = regimeSide(change.from, axis);
    const first = Math.max(0, index - monthsEachSide);
    const points = ordered.slice(first, index + monthsEachSide + 1).map((entry, at) => ({
      offset: first + at - index,
      recordDate: entry.recordDate,
      distance: leftAbove ? entry[axis] - line : line - entry[axis],
    }));
    const end = describeTraceEnd({ points });
    const traces = byAxis.get(axis) ?? [];
    traces.push({
      atDate: change.atDate,
      from: change.from,
      to: change.to,
      monthLabel: mark.monthLabel,
      signaled: change.signaled,
      href: mark.href,
      label: end ? `${mark.label} · ${end}` : mark.label,
      points,
      open: (points.at(-1)?.offset ?? 0) < monthsEachSide,
    });
    byAxis.set(axis, traces);
  }

  const axes: FlippedAxis[] = ["riskAppetite", "tightness"];
  const panels = axes.flatMap((axis) => {
    const traces = byAxis.get(axis);
    return traces
      ? [{ axis, name: regimeSignalLabel[axis], line: lineOf(axis, thresholds), traces, warned: traces.filter((trace) => trace.signaled).length }]
      : [];
  });
  const traces = panels.flatMap((panel) => panel.traces);
  const firstMonth = ordered.at(0);
  const lastMonth = ordered.at(-1);
  if (traces.length === 0 || !firstMonth || !lastMonth) return null;

  const furthest = Math.max(...traces.flatMap((trace) => trace.points.map((point) => Math.abs(point.distance))), record.nearBandPts);
  const scalePts = Math.ceil(furthest / CHANGE_ALIGNMENT_SCALE_STEP_PTS) * CHANGE_ALIGNMENT_SCALE_STEP_PTS;

  const crossed = panels.map(
    (panel) =>
      `${panel.name} crossed its line in ${panel.traces.length} ${changesWord(panel.traces.length)}; ${panel.warned === 0 ? "none" : panel.warned} had advance warning.`,
  );
  /* Where the score stood at the drawing's last month, for the changes that have one. */
  const settled = traces.flatMap((trace) => {
    const end = trace.points.at(-1);
    return end && end.offset === monthsEachSide ? [{ trace, distance: end.distance }] : [];
  });
  const back = settled.filter((entry) => entry.distance >= 0);
  const span = `${monthsEachSide} ${monthsEachSide === 1 ? "month" : "months"}`;
  const after =
    settled.length === 0
      ? null
      : `${span} after a change, the score that crossed was still past its line in ${
          back.length > 0
            ? `${settled.length - back.length} of the ${settled.length} ${changesWord(settled.length)}`
            : settled.length === 1
              ? "the 1 change"
              : `all ${settled.length} changes`
        } with ${span} on record.${
          back.length === 1 && back[0]
            ? ` After the ${back[0].trace.monthLabel} change it was ${back[0].distance === 0 ? "back at its line" : "back on the side it left"}.`
            : back.length > 1
              ? ` After the other ${back.length} it was back at its line or on the side it left.`
              : ""
        }`;

  return {
    monthsEachSide,
    scalePts,
    nearBandPts: record.nearBandPts,
    total: traces.length,
    panels,
    sentences: [crossed.join(" "), ...(after ? [after] : [])],
    settled: { followed: settled.length, past: settled.length - back.length },
    rangeLabel: `${formatMonthYearShortFromValue(firstMonth.recordDate)} – ${formatMonthYearShortFromValue(lastMonth.recordDate)}`,
  };
};

/**
 * Label positions that do not sit on each other: each wanted position (a share of the
 * plot's height, 0 at the top) is kept where it is unless a neighbour is closer than
 * `minGap`, in which case the pair is spread about its midpoint and the result is held
 * inside 0–100. Returned in the order given.
 */
export const spreadLabelPositions = (wanted: readonly number[], minGap: number): number[] => {
  const order = wanted.map((position, index) => ({ position, index })).sort((a, b) => a.position - b.position);
  /* Clusters of labels that have to move together, each laid out about its mean. */
  const clusters: { members: typeof order; centre: number }[] = [];
  for (const item of order) {
    clusters.push({ members: [item], centre: item.position });
    for (;;) {
      const last = clusters.at(-1);
      const previous = clusters.at(-2);
      if (!last || !previous) break;
      const previousBottom = previous.centre + ((previous.members.length - 1) * minGap) / 2;
      const lastTop = last.centre - ((last.members.length - 1) * minGap) / 2;
      if (lastTop - previousBottom >= minGap) break;
      const members = [...previous.members, ...last.members];
      clusters.splice(-2, 2, { members, centre: members.reduce((sum, member) => sum + member.position, 0) / members.length });
    }
  }
  const placed = wanted.map(() => 0);
  for (const cluster of clusters) {
    const span = (cluster.members.length - 1) * minGap;
    const top = Math.min(Math.max(cluster.centre - span / 2, 0), Math.max(100 - span, 0));
    cluster.members.forEach((member, at) => {
      placed[member.index] = top + at * minGap;
    });
  }
  return placed;
};
