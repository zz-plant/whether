"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { RatesHistory } from "../../../lib/report/signals/ratesHistory";
import { formatDateUTC, formatMonthYearShortFromValue } from "../../../lib/formatters";
import { linePath } from "../../components/charts/linePath";
import { PlotScaleLabels } from "../../components/charts/plotScaleLabels";
import { HRule } from "../../components/charts/rules";
import { ScreenshotCaption } from "../../components/screenshotCaption";

/* Both drawings stretch to their boxes and carry no text; the words are page text beside them (§XVII). */
const W = 1000;
const H = 100;

const two = (value: number) => value.toFixed(2);
const TEN_YEAR = "var(--app-text)";
const TWO_YEAR = "color-mix(in srgb, var(--app-text) 45%, var(--bg-body))";

/**
 * The gap between the 10-year and 2-year rates over the two rates themselves, on one time axis
 * (2026-12-23): the gap first, since it is what the page is named for, with the months below zero
 * in the crossed-line red, then the rates it is worked out from, told apart by ink and named in a key.
 *
 * Pointing at either drawing, or the arrow keys, reads one month out in the line above them, as the
 * brief's input trails do; at rest the line gives the page's own reading.
 */
export function RatesHistoryChart({ history }: { history: RatesHistory }) {
  const { points, rates, gap, years, rangeLabel, summary } = history;
  const [active, setActive] = useState<number | null>(null);
  const clipId = useId();
  const last = points.length - 1;
  const shown = points[active ?? last] ?? points[last];
  if (!shown) return null;

  const x = (index: number) => (index / last) * W;
  const topIn = ({ low, high }: { low: number; high: number }) => (value: number) => ((high - value) / (high - low)) * 100;
  const rateTop = topIn(rates);
  const gapTop = topIn(gap);
  const path = (top: (value: number) => number, pick: (point: (typeof points)[number]) => number) =>
    linePath(points.map((point, index) => [x(index), top(pick(point))] as const), { digits: 1 });
  const gapPath = path(gapTop, (point) => point.gap);
  const zero = gapTop(0);
  /* The page's own reading is a day; every other point is a month-end. */
  const dateOf = (index: number) => (index === last ? formatDateUTC(points[index]?.date ?? "") : formatMonthYearShortFromValue(points[index]?.date ?? ""));
  const words = `10-year rate ${two(shown.tenYear)}%, 2-year rate ${two(shown.twoYear)}%, gap ${two(shown.gap)}`;

  const onPointerMove = (event: PointerEvent<HTMLLabelElement>) => {
    if (event.pointerType !== "mouse") return;
    const plot = event.currentTarget.getBoundingClientRect();
    if (plot.width <= 0) return;
    setActive(Math.round(Math.min(1, Math.max(0, (event.clientX - plot.left) / plot.width)) * last));
  };

  const cursor =
    active === null ? null : (
      <span className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-[color:var(--app-text)] opacity-60" style={{ left: `${(active / last) * 100}%` }} data-rates-cursor />
    );
  const yearLabels = years.map(({ year, index, wideOnly }, position) => (
    <span
      key={year}
      className={position === years.length - 1 ? "absolute right-0 top-0" : `absolute top-0 border-l border-current pl-1 ${wideOnly ? "hidden @[32rem]:inline" : ""}`}
      style={position === years.length - 1 ? undefined : { left: `${(index / last) * 100}%` }}
    >
      {year}
    </span>
  ));

  return (
    <figure className="@container m-0 max-w-3xl space-y-3" data-rates-history>
      <p className="text-fluid-base text-slate-200">{summary}</p>
      <p aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-1 text-fluid-sm tabular-nums text-slate-300" data-rates-readout>
        <span className="flex gap-x-5">
          <span className="min-w-[6.5rem] font-semibold text-slate-100">{dateOf(active ?? last)}</span>
          <span className="min-w-[4.5rem]">Gap {two(shown.gap)}</span>
        </span>
        <span className="flex flex-wrap gap-x-5 gap-y-1">
          {[
            { name: "10-year rate", value: shown.tenYear, ink: TEN_YEAR },
            { name: "2-year rate", value: shown.twoYear, ink: TWO_YEAR },
          ].map(({ name, value, ink }) => (
            <span key={name} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="inline-block h-0.5 w-4" style={{ background: ink }} />
              {name} {two(value)}%
            </span>
          ))}
        </span>
      </p>
      <div className="pl-8">
        {/* The plots are one native slider, so a press, a drag and the arrow keys come with it. */}
        <label
          className="relative block cursor-crosshair space-y-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-[color:var(--accent-action)]"
          onPointerMove={onPointerMove}
          onPointerLeave={(event) => {
            /* A finger "leaves" when it lifts: its month stays until the reader presses elsewhere. */
            if (event.pointerType === "mouse") setActive(null);
          }}
        >
          <span aria-hidden="true" className="-ml-8 mb-2 block text-fluid-nano text-slate-400">The gap, in percentage points</span>
          <span aria-hidden="true" className="relative block h-36">
            <PlotScaleLabels values={gap.ticks} top={gapTop} />
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible text-[color:var(--app-text)]">
              <defs>
                <clipPath id={`${clipId}-above`}><rect x="0" y={-H} width={W} height={H + zero} /></clipPath>
                <clipPath id={`${clipId}-below`}><rect x="0" y={zero} width={W} height={2 * H} /></clipPath>
              </defs>
              {gap.ticks.map((tick) => (
                <HRule key={tick} y={gapTop(tick)} x2={W} stroke="currentColor" strokeOpacity={tick === 0 ? 0.7 : 0.14} vectorEffect="non-scaling-stroke" />
              ))}
              <path d={`${gapPath} V${zero} H0 Z`} fill="var(--line-crossed)" fillOpacity="0.28" clipPath={`url(#${clipId}-below)`} data-gap-below-zero />
              <path d={gapPath} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${clipId}-above)`} />
              <path d={gapPath} fill="none" stroke="var(--line-crossed)" strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${clipId}-below)`} />
            </svg>
            {cursor}
          </span>
          <span aria-hidden="true" className="-ml-8 mb-2 mt-6 block text-fluid-nano text-slate-400">The two rates, in percent</span>
          <span aria-hidden="true" className="relative block h-36">
            <PlotScaleLabels values={rates.ticks} top={rateTop} />
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible text-[color:var(--app-text)]">
              {rates.ticks.map((tick) => (
                <HRule key={tick} y={rateTop(tick)} x2={W} stroke="currentColor" strokeOpacity={tick === 0 ? 0.5 : 0.14} vectorEffect="non-scaling-stroke" />
              ))}
              <path d={path(rateTop, (point) => point.twoYear)} fill="none" style={{ stroke: TWO_YEAR }} strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <path d={path(rateTop, (point) => point.tenYear)} fill="none" style={{ stroke: TEN_YEAR }} strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {cursor}
          </span>
          <input
            type="range"
            min={0}
            max={last}
            step={1}
            value={active ?? last}
            aria-label="Month"
            aria-valuetext={`${dateOf(active ?? last)}: ${words}`}
            className="absolute inset-0 m-0 h-full w-full cursor-crosshair opacity-0"
            style={{ touchAction: "pan-y" }}
            onChange={(event) => setActive(Number(event.currentTarget.value))}
            onFocus={() => setActive((current) => current ?? last)}
            onBlur={() => setActive(null)}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === "Escape") setActive(null);
            }}
          />
        </label>
        <div aria-hidden="true" className="relative mt-2 h-4 text-fluid-nano leading-none tabular-nums text-slate-400">{yearLabels}</div>
      </div>
      <figcaption className="text-fluid-nano leading-relaxed text-slate-400">
        The end of each month, {rangeLabel}, then the latest reading. Red marks months when the 2-year rate was higher than the 10-year.
      </figcaption>
      <ScreenshotCaption />
    </figure>
  );
}
