"use client";

import type { ReactNode } from "react";
import { formatMonthShortUtc } from "../../../lib/formatters";

/**
 * The month picker, once. The history explorer, the time-machine dialog, the
 * week title's calendar and the `/signals` time machine each drew their own
 * set of month buttons — one with a 44px target and `aria-pressed`, one with
 * neither and a `Date` built in local time to spell the month, one as
 * `weather-key`s with a lamp, one with no pressed state at all. One grid, four
 * places; what still differs between them is the paint, named below.
 *
 * Buttons, not a radio group (ui-ux-standards §X): picking a month navigates,
 * and a radio group would navigate on every arrow key.
 */
type MonthGridItem = {
  /** 1–12. */
  month: number;
  /** For a grid that spans years (the calendar's known periods). */
  year?: number;
  /** React key, where two items could share a month and year. */
  id?: string;
  /** What the key says; the month's short name by default. */
  label?: string;
  /** A second line under the label (the call the record holds for that month). Drawn by the `key` paint. */
  sublabel?: ReactNode;
  /** On the calendar but not on record: drawn, and not pressable. */
  disabled?: boolean;
};

/**
 * - `tint` (default): small keys that wrap, chosen in the action tint (history, time-machine dialog).
 * - `key`: the instrument key with a lamp (§XXVI `.weather-key`), for the week title's calendar.
 * - `panel`: the `/signals` time machine's popover, cells on the field's ground.
 */
type MonthGridPaint = "tint" | "key" | "panel";

const TINT_BASE =
  "min-h-[44px] min-w-[3.25rem] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors weather-focus-ring";
const TINT_SELECTED = "border-sky-400/50 bg-sky-500/20 text-sky-100";
const TINT_IDLE = "border-[color:var(--border-default)] text-slate-300 hover:bg-[var(--bg-nested)]";

/* Two across is a wide key with room to pad; three across in the same popover is tighter. */
const KEY_BASE =
  "weather-key flex flex-col items-start text-left text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400";
const KEY_PADDING = { 2: "px-2.5 py-1.5", 3: "p-2" } as const;

const PANEL_BASE =
  "inline-flex min-h-[44px] items-center justify-center rounded-md border px-2 py-2 text-fluid-sm font-semibold transition-colors";
const PANEL_SELECTED =
  "border-sky-400/70 bg-sky-500/12 text-slate-100 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.08)]";
const PANEL_IDLE = "border-[color:var(--border-subtle)] bg-[color:var(--bg-nested)] text-slate-300";
const PANEL_AVAILABLE = "hover:border-sky-400/70 hover:text-slate-100";
const PANEL_UNAVAILABLE = "cursor-not-allowed bg-[color:var(--bg-nested-light)] text-slate-400";

/* `min-w-0`: a fieldset's minimum width is its content's, so a grid of truncated second lines
   would widen the popover rather than truncate. */
const GRID = {
  wrap: "flex min-w-0 flex-wrap gap-1.5",
  2: "grid min-w-0 grid-cols-2 gap-1.5",
  3: "grid min-w-0 grid-cols-3 gap-1.5",
  /* The /signals popover spaced its twelve cells at 8px. */
  panel: "grid min-w-0 grid-cols-3 gap-2",
} as const;

const gridClass = (paint: MonthGridPaint, columns: 2 | 3 | undefined) => {
  if (paint === "panel") return GRID.panel;
  if (columns) return GRID[columns];
  return paint === "key" ? GRID[3] : GRID.wrap;
};

const buttonClass = (paint: MonthGridPaint, selected: boolean, disabled: boolean, columns: 2 | 3) => {
  if (paint === "key") return `${KEY_BASE} ${KEY_PADDING[columns]}`;
  if (paint === "panel") {
    return `${PANEL_BASE} ${selected ? PANEL_SELECTED : PANEL_IDLE} ${disabled ? PANEL_UNAVAILABLE : PANEL_AVAILABLE}`;
  }
  return `${TINT_BASE} ${selected ? TINT_SELECTED : TINT_IDLE}`;
};

const toItem = (entry: number | MonthGridItem): MonthGridItem =>
  typeof entry === "number" ? { month: entry } : entry;

export function MonthGrid({
  months,
  selectedMonth,
  selectedYear,
  onSelect,
  label = "Month",
  paint = "tint",
  columns,
}: {
  /** The months to offer, 1–12, or items that carry a year, a label or a second line. */
  months: readonly (number | MonthGridItem)[];
  /** The month currently selected, or nothing. */
  selectedMonth?: number;
  /** With `selectedMonth`, for items that carry a year: only that year's month is selected. */
  selectedYear?: number;
  onSelect: (month: number, year: number | undefined) => void;
  /** Names the group for assistive tech; it is the fieldset's legend. */
  label?: string;
  paint?: MonthGridPaint;
  /** A fixed grid in place of keys that wrap. The `key` paint defaults to three across. */
  columns?: 2 | 3;
}) {
  return (
    <fieldset className={gridClass(paint, columns)}>
      <legend className="sr-only">{label}</legend>
      {months.map((entry) => {
        const item = toItem(entry);
        const selected =
          item.month === selectedMonth &&
          (selectedYear === undefined || item.year === undefined || item.year === selectedYear);
        const disabled = item.disabled ?? false;
        const text = item.label ?? formatMonthShortUtc(item.month);
        return (
          <button
            key={item.id ?? `${item.year ?? ""}-${item.month}`}
            type="button"
            onClick={() => onSelect(item.month, item.year)}
            aria-pressed={selected}
            disabled={disabled || undefined}
            className={buttonClass(paint, selected, disabled, columns ?? 3)}
          >
            {paint === "key" ? (
              <>
                <span className="flex w-full items-center justify-between gap-1">
                  <span className="font-semibold tabular-nums">{text}</span>
                  <span className="weather-segment-lamp" aria-hidden="true" />
                </span>
                {item.sublabel ? (
                  <span className="w-full truncate text-fluid-nano text-slate-400">{item.sublabel}</span>
                ) : null}
              </>
            ) : (
              text
            )}
          </button>
        );
      })}
    </fieldset>
  );
}
