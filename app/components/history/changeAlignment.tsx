import { spreadLabelPositions, type ChangeAlignment, type ChangeAlignmentTrace } from "../../../lib/report/advanceWarning";
import { ScreenshotCaption } from "../screenshotCaption";
import { WarningDiamond } from "./confidenceRecord";

/* Labels at a trace's end are set at the nano size; this is the least room, as a share
   of the plot's height, two of them need to stay apart at the plot's shorter height. */
const LABEL_GAP_SHARE = 9.5;

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");

/**
 * Every change in conditions on one pair of axes (2026-12-01): the score that crossed,
 * as points from its line, from the month-ends before the change through the change
 * month (the rule down the middle) to the month-ends after, the side it left up. One
 * panel per score, on one scale (§XV, small multiples), because the two scores move
 * differently and a reader comparing a risk-appetite change with a funding-pressure one
 * should see that before anything else.
 *
 * The grading table's drawings stop at the change and sit a row apart. Here the traces
 * share an axis, so the changes with advance warning are the ones inside the shaded band
 * before the rule, and where each trace ends says whether the change stuck. Nothing is
 * averaged: seven changes is the whole record, and each trace is named at its end with
 * the diamond the marks above use (filled where the change had warning).
 *
 * A picture, not a control: its changes are links in the marks above and the table
 * below, so nothing here needs a pointer and a crop of it reads whole (§XXVIII). The
 * SVG stretches to its box and carries no text; every label is page text placed by its
 * share of the plot (§XVII). Assistive tech gets the same readings as a list.
 */
export function ChangeAlignmentFigure({ alignment }: { alignment: ChangeAlignment }) {
  const { monthsEachSide, scalePts, nearBandPts } = alignment;
  const xShare = (offset: number) => ((offset + monthsEachSide) / (2 * monthsEachSide)) * 100;
  const yShare = (distance: number) => ((scalePts - distance) / (2 * scalePts)) * 100;
  const pathOf = (trace: ChangeAlignmentTrace) =>
    trace.points.map((point, index) => `${index === 0 ? "M" : "L"}${xShare(point.offset).toFixed(2)} ${yShare(point.distance).toFixed(2)}`).join(" ");

  return (
    <figure className="@container m-0 space-y-3" data-change-alignment>
      <div className="grid gap-x-8 gap-y-6 @[46rem]:grid-cols-2">
        {alignment.panels.map((panel) => {
          const ends = panel.traces.map((trace) => trace.points.at(-1));
          /* Traces that run the whole width are named in the margin, kept off each other;
             one the record cuts short is named above its own end. */
          const closed = panel.traces.flatMap((trace, index) => {
            const end = ends[index];
            return !trace.open && end ? [{ index, top: yShare(end.distance) }] : [];
          });
          const spread = spreadLabelPositions(closed.map((entry) => entry.top), LABEL_GAP_SHARE);
          const labelTop = new Map(closed.map((entry, at) => [entry.index, spread[at] ?? entry.top]));
          return (
            <div key={panel.axis} data-change-alignment-panel={panel.axis} className="min-w-0 space-y-1.5">
              <h4 className="type-eyebrow">
                {panel.name} · {panel.traces.length} {panel.traces.length === 1 ? "change" : "changes"}
              </h4>
              <div className="pr-[4.75rem] pl-9">
                <div className="relative h-44">
                  <div aria-hidden="true" className="absolute inset-y-0 right-full mr-1.5 w-8 text-right text-fluid-nano tabular-nums leading-none text-slate-400">
                    {[scalePts, 0, -scalePts].map((value) => (
                      <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `${yShare(value)}%` }}>
                        {signed(value)}
                      </span>
                    ))}
                  </div>
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 block h-full w-full overflow-visible text-[color:var(--app-text)]">
                    <rect x="0" y="0" width="100" height="100" fill="none" stroke="currentColor" strokeOpacity="0.14" vectorEffect="non-scaling-stroke" />
                    <rect
                      x="0"
                      y={yShare(nearBandPts)}
                      width="100"
                      height={yShare(-nearBandPts) - yShare(nearBandPts)}
                      fill="var(--line-crossed)"
                      fillOpacity="0.2"
                      data-warning-band
                    />
                    <line x1="0" x2="100" y1={yShare(0)} y2={yShare(0)} stroke="currentColor" strokeOpacity="0.55" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
                    <line x1={xShare(0)} x2={xShare(0)} y1="0" y2="100" stroke="currentColor" strokeOpacity="0.3" vectorEffect="non-scaling-stroke" data-change-month-rule />
                    {panel.traces.map((trace) => (
                      <path
                        key={trace.atDate}
                        d={pathOf(trace)}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                        data-change-trace={trace.atDate.slice(0, 7)}
                      />
                    ))}
                  </svg>
                  {/* Which way is up, in the two corners the traces leave empty: before a
                      change the score is on the side it left, after it past its line. */}
                  <span aria-hidden="true" className="absolute top-1 right-1.5 text-fluid-nano leading-none text-slate-400">the side it left</span>
                  <span aria-hidden="true" className="absolute bottom-1 left-1.5 text-fluid-nano leading-none text-slate-400">past its line</span>
                  {panel.traces.map((trace, index) => {
                    const end = ends[index];
                    if (!end) return null;
                    const left = `${xShare(end.offset)}%`;
                    return (
                      <span key={trace.atDate} aria-hidden="true" data-change-trace-end={trace.atDate.slice(0, 7)}>
                        {/* The trace's last month: filled once it has run the width, open while the record is still adding to it. */}
                        <span
                          className={[
                            "absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[color:var(--app-text)]",
                            trace.open ? "bg-[color:var(--bg-panel)]" : "bg-[color:var(--app-text)]",
                          ].join(" ")}
                          style={{ left, top: `${yShare(end.distance)}%` }}
                        />
                        <span
                          className={[
                            "absolute flex items-center gap-1 whitespace-nowrap text-fluid-nano leading-none tabular-nums text-slate-300",
                            trace.open ? "-translate-y-[190%]" : "ml-2 -translate-y-1/2",
                          ].join(" ")}
                          style={{ left, top: `${trace.open ? yShare(end.distance) : (labelTop.get(index) ?? yShare(end.distance))}%` }}
                        >
                          <WarningDiamond warned={trace.signaled} className="size-2" />
                          {trace.monthLabel}
                        </span>
                      </span>
                    );
                  })}
                </div>
                <div aria-hidden="true" className="relative mt-1.5 h-4 text-fluid-nano leading-none tabular-nums text-slate-400">
                  <span className="absolute top-0 left-0">{monthsEachSide} mo before</span>
                  <span className="absolute top-0 left-1/2 -translate-x-1/2">change</span>
                  <span className="absolute top-0 right-0">{monthsEachSide} mo after</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <figcaption className="max-w-prose text-fluid-nano leading-relaxed text-slate-400">
        Each line is one change in conditions, {alignment.rangeLabel}: the score that crossed, in points from its line
        (dashed), at the {monthsEachSide} month-ends before the change, the change month and the {monthsEachSide} after. The
        shaded band is within {nearBandPts} pts of the line. A filled diamond is a change that had advance warning; an open
        dot is a change the record has not yet followed for {monthsEachSide} months.
      </figcaption>
      <ol className="sr-only">
        {alignment.panels.flatMap((panel) =>
          panel.traces.map((trace) => (
            <li key={trace.atDate}>
              {trace.label}. {panel.name}, in points from its line on the side it left: {trace.points.map((point) => signed(point.distance)).join(", ")}.
            </li>
          )),
        )}
      </ol>
      <ScreenshotCaption />
    </figure>
  );
}
