import { yearLabels, type MonthAxis as MonthAxisModel } from "../../../lib/report/history/latitudeChart";

/**
 * What sits under a plot of the month-end record: each month's conditions as a strip,
 * a run at a time, in the cell fill and pattern the page's other condition cells use
 * (§XXX), then the years. A row of runs rather than placed boxes: the cell class
 * positions itself (record-band.css), and the runs are contiguous anyway.
 *
 * As many years print as each width has room for (`yearLabels`); the newest sits flush
 * right so its label never runs past the plot. The room-to-move chart on
 * /history drew this inline until 2026-12-01, when /trust's month-by-month split
 * needed the same axis under a second plot.
 */
export function MonthAxis({ axis, months }: { axis: MonthAxisModel; months: number }) {
  const lastYear = axis.years.at(-1)?.year;
  return (
    <>
      <div aria-hidden="true" className="mt-1.5 flex h-3" data-month-conditions>
        {axis.runs.map((run) => (
          <span
            key={run.start}
            data-regime={run.regime}
            className="record-week-cell block h-full shrink-0 after:hidden"
            style={{ width: `${(run.length / months) * 100}%` }}
          />
        ))}
      </div>
      <div aria-hidden="true" className="relative mt-1 h-4 text-fluid-nano leading-none tabular-nums text-slate-400">
        {yearLabels(axis.years, months).map(({ year, index, shownAt: [phone, wide, widest] }) =>
          year === lastYear ? (
            <span key={year} className="absolute top-0 right-0">
              {year}
            </span>
          ) : (
            <span
              key={year}
              className={`absolute top-0 border-l border-current pl-1 ${phone ? "" : "hidden"} ${wide ? "@[40rem]:inline" : "@[40rem]:hidden"} ${widest ? "@[64rem]:inline" : "@[64rem]:hidden"}`}
              style={{ left: `${(index / months) * 100}%` }}
            >
              {year}
            </span>
          ),
        )}
      </div>
    </>
  );
}
