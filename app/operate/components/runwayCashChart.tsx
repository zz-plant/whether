import { formatCommitmentUsd } from "../../../lib/planCommitment";
import type { RunwayCashChart as RunwayCashChartModel } from "../../../lib/report/company/runwayCashChart";
import { linePath } from "../../components/charts/linePath";
import { PlotScaleLabels } from "../../components/charts/plotScaleLabels";
import { HRule } from "../../components/charts/rules";
import { ScreenshotCaption } from "../../components/screenshotCaption";

/* The drawing stretches to its box and carries no text; every word is page text placed on it (§XVII). */
const W = 1000;
const H = 100;

/**
 * Cash falling to zero, with the date to start raising by marked on it and the months of runway to hold
 * as a bar under the same months (2026-12-23).
 *
 * This chart sat in a fold under the answer, with past conditions shaded behind it and no raise
 * date, while the answer itself drew the range to hold on a scale of its own. One drawing now
 * says all three. Ink only: none of it is a condition or a crossed line.
 *
 * Hidden from a screen reader: the figure above it and the sentences under it say every part.
 */
export function RunwayCashChart({ chart }: { chart: RunwayCashChartModel }) {
  const { domain, cashUsd, end, runsOut, raise, start, hold, ticks } = chart;
  const share = (month: number) => Math.min(100, Math.max(0, (month / domain) * 100));
  const x = (month: number) => (share(month) / 100) * W;
  const y = (cash: number) => H - (cash / cashUsd) * H;
  /* A label slides back by its own share of its width, so neither end can hang off the plot. */
  const at = (month: number) => ({ left: `${share(month)}%`, transform: `translateX(-${share(month)}%)` });
  const line = [[0, y(cashUsd)], [x(end.month), y(end.cashUsd)]] as const;
  /* Clear of the raise date on a short runway, and over the line on a long one. */
  const cashOutAt = share(runsOut.month) < 50 ? { left: `${share(runsOut.month)}%` } : at(runsOut.month);

  return (
    <figure aria-hidden="true" className="m-0 space-y-2" data-runway-cash-chart data-cash-out={Math.round(runsOut.month * 10) / 10}>
      <div className="pl-12 text-fluid-nano tabular-nums">
        {raise ? (
          <div className="relative h-5">
            {raise.label ? (
              <span className="absolute bottom-0.5 whitespace-nowrap font-semibold text-slate-100" style={at(raise.month)} data-raise-label>
                {raise.label}
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="relative h-40">
          <PlotScaleLabels values={[cashUsd, cashUsd / 2, 0]} top={y} label={(cash) => (cash === 0 ? "$0" : formatCommitmentUsd(cash))} width="w-10" />
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible text-[color:var(--app-text)]">
            {[cashUsd, cashUsd / 2].map((cash) => (
              <HRule key={cash} y={y(cash)} x2={W} stroke="currentColor" strokeOpacity="0.14" vectorEffect="non-scaling-stroke" />
            ))}
            <HRule y={y(0)} x2={W} stroke="currentColor" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />
            <path d={`${linePath(line)} V${H} H0 Z`} fill="currentColor" fillOpacity="0.07" />
            <path d={linePath(line)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {raise ? (
            <>
              <span
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-[color:var(--app-text)]"
                style={{ left: `${share(raise.month)}%` }}
                data-raise-date={Math.round(raise.month * 10) / 10}
              />
              <span
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[color:var(--app-text)] ring-2 ring-[color:var(--bg-panel)]"
                style={{ left: `${share(raise.month)}%`, top: `${Math.min(100, (raise.month / runsOut.month) * 100)}%` }}
              />
            </>
          ) : null}
          {runsOut.onPlot ? (
            <>
              <span className="absolute bottom-0 h-[62%] w-px -translate-x-1/2 bg-[color:var(--app-text)] opacity-40" style={{ left: `${share(runsOut.month)}%` }} />
              <span className="absolute bottom-0 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-[color:var(--app-text)] ring-2 ring-[color:var(--bg-panel)]" style={{ left: `${share(runsOut.month)}%` }} />
              <span className="absolute bottom-[63%] whitespace-nowrap font-semibold text-slate-100" style={cashOutAt} data-cash-out-label>
                {runsOut.label ? `Cash runs out ${runsOut.label}` : "Cash runs out"}
              </span>
            </>
          ) : null}
        </div>
        <div className="relative mt-2.5 h-4 text-slate-400">
          {/* A day at the start is wider than "now", and on a phone it runs into the next month's number. */}
          {ticks.map((tick, index) => (
            <span
              key={tick}
              className={`absolute top-0 whitespace-nowrap ${tick === 0 ? "" : "-translate-x-1/2"} ${index === 1 && start !== "now" ? "max-sm:hidden" : ""}`}
              style={{ left: `${share(tick)}%` }}
            >
              {tick === 0 ? start : tick}
            </span>
          ))}
        </div>
        <div className="relative mt-2 h-2 bg-[color:var(--bg-nested)]">
          <span
            className="absolute inset-y-0 bg-[color:var(--border-strong)]"
            style={{ left: `${share(hold.from)}%`, width: `${share(hold.to) - share(hold.from)}%` }}
            data-runway-to-hold
          />
          {runsOut.onPlot ? (
            <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-sm bg-[color:var(--app-text)]" style={{ left: `${share(runsOut.month)}%` }} />
          ) : null}
        </div>
        <div className="relative mt-1 h-5 text-slate-400">
          <span className="absolute whitespace-nowrap" style={at((hold.from + hold.to) / 2)}>
            {hold.from}–{hold.to} month range
          </span>
        </div>
      </div>
      <ScreenshotCaption />
    </figure>
  );
}
