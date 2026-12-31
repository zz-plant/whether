import { clsx, type ClassValue } from "clsx";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

/**
 * The one way the site draws a table of data.
 *
 * Sixteen tables hand-built their `<table>` until 2026-12-16, each with its own
 * scroll wrapper, caption and cell classes, and a few dropped `scope` from their
 * column heads or set the caption after the `<colgroup>`. These parts carry what
 * they share; every class that is particular to a table stays at its call site
 * as a `className`, so moving a table here changes no class it renders.
 *
 * - `DataTable`: the scroll container, the caption (always first, and
 *   screen-reader only, since every table here is introduced by visible prose or
 *   a heading), the `screenReaderOnly` form a chart's data table takes, and the
 *   `stack` layout: a table from `md` up, a stack of blocks below it.
 * - `DataTableHead` / `DataTableBody`: the one header row, and the body.
 * - `DataTableColumnHeader` (`scope="col"`) and `DataTableRowHeader`
 *   (`scope="row"`), so no head cell goes out without its scope.
 * - `DataTableRow` / `DataTableCell`: the named row rules, and figure alignment.
 *
 * Server-safe: no hooks, no context, so a server page and a client island draw
 * the same markup. `AreaTable` (`areaTable.tsx`) draws its frame with these too;
 * its fixed area rows stay its own.
 */

const classOf = (...parts: ClassValue[]) => clsx(parts) || undefined;

/** Where the table scrolls when it is wider than its column. */
const SCROLL = {
  /** Sideways at every width: a ledger wider than a phone. */
  x: "overflow-x-auto",
  /** Sideways from `md` up only: a `stack` table is blocks below `md` and never scrolls there. */
  "x-from-md": "md:overflow-x-auto overscroll-x-contain",
  /** Both ways inside a capped box: a long table opened inside a disclosure. */
  both: "overflow-auto overscroll-contain",
} as const;

/** The table's own frame. */
const VARIANT = {
  /** Full width, collapsed borders, text set from the start edge. */
  ledger: "w-full border-collapse text-left",
} as const;

/** The stacked layout's three parts: the table, its head and its body. */
const STACK = {
  table: "max-md:block",
  head: "max-md:hidden",
  body: "max-md:block",
} as const;

/** The rule under the header row, with the header's muted ink. */
const HEAD_RULE = {
  hairline: "border-b border-[color:var(--border-subtle)] text-slate-400",
} as const;

/** The rule between body rows. */
const ROW_RULE = {
  /** Under each row but the last. */
  hairline: "border-b border-[color:var(--border-faint)] last:border-0",
  "subtle-above": "border-t border-[color:var(--border-subtle)]",
  "subtle-below": "border-b border-[color:var(--border-subtle)]",
  "faint-above": "border-t border-[color:var(--border-faint)]",
} as const;

const ALIGN = { start: undefined, center: "text-center", end: "text-right" } as const;

/** Figures that line up down a column: tabular numerals, or the mono face. */
const FIGURES = { tabular: "tabular-nums", mono: "font-mono" } as const;

type DataTableScroll = keyof typeof SCROLL;
type DataTableRowRule = keyof typeof ROW_RULE;
type Align = keyof typeof ALIGN;
type Figures = keyof typeof FIGURES;

type DataTableProps = Omit<ComponentPropsWithoutRef<"table">, "children"> & {
  /** What the table holds, for a screen reader. Rendered first, as `<caption>` must be. */
  caption?: ReactNode;
  scroll?: DataTableScroll;
  /** Classes for the scroll container (a border, a margin, a height cap). */
  wrapperClassName?: string;
  /**
   * The table is for screen readers only: a chart's data. The wrapper is what
   * hides it, never `sr-only` on the `<table>`: a table cannot shrink below its
   * content, so a 1px one lays out at full width (ui-ux-standards §XXVIII).
   */
  screenReaderOnly?: boolean;
  variant?: keyof typeof VARIANT;
  /** A table from `md` up, a stack of blocks below it; pass `stack` to the head and body too. */
  stack?: boolean;
  children: ReactNode;
};

export function DataTable({
  caption,
  scroll,
  wrapperClassName,
  screenReaderOnly = false,
  variant,
  stack = false,
  className,
  children,
  ...props
}: DataTableProps) {
  const table = (
    <table {...props} className={classOf(variant && VARIANT[variant], stack && STACK.table, className)}>
      {caption === undefined ? null : <caption className={screenReaderOnly ? undefined : "sr-only"}>{caption}</caption>}
      {children}
    </table>
  );
  if (screenReaderOnly) return <div className="sr-only">{table}</div>;
  if (scroll || wrapperClassName) return <div className={classOf(scroll && SCROLL[scroll], wrapperClassName)}>{table}</div>;
  return table;
}

type DataTableHeadProps = Omit<ComponentPropsWithoutRef<"thead">, "children"> & {
  /** Classes for the one header row. */
  rowClassName?: string;
  rule?: keyof typeof HEAD_RULE;
  /** Hidden below `md`, where a `stack` table's cells carry their own labels. */
  stack?: boolean;
  children: ReactNode;
};

/** The header: one row of column heads. */
export function DataTableHead({ rowClassName, rule, stack = false, className, children, ...props }: DataTableHeadProps) {
  return (
    <thead {...props} className={classOf(stack && STACK.head, className)}>
      <tr className={classOf(rule && HEAD_RULE[rule], rowClassName)}>{children}</tr>
    </thead>
  );
}

export function DataTableBody({ stack = false, className, ...props }: ComponentPropsWithoutRef<"tbody"> & { stack?: boolean }) {
  return <tbody {...props} className={classOf(stack && STACK.body, className)} />;
}

/* `align` replaces the obsolete HTML attribute of that name, so it is omitted from the element's props. */
type HeaderCellProps = Omit<ComponentPropsWithoutRef<"th">, "scope" | "align"> & { align?: Align };

/** A column's head: `scope="col"`, always. */
export function DataTableColumnHeader({ align = "start", className, ...props }: HeaderCellProps) {
  return <th scope="col" {...props} className={classOf(ALIGN[align], className)} />;
}

/** A row's head: the cell that names the row, `scope="row"`. */
export function DataTableRowHeader({ align = "start", className, ...props }: HeaderCellProps) {
  return <th scope="row" {...props} className={classOf(ALIGN[align], className)} />;
}

export function DataTableRow({ rule, className, ...props }: ComponentPropsWithoutRef<"tr"> & { rule?: DataTableRowRule }) {
  return <tr {...props} className={classOf(rule && ROW_RULE[rule], className)} />;
}

type CellProps = Omit<ComponentPropsWithoutRef<"td">, "align"> & { align?: Align; figures?: Figures };

export function DataTableCell({ align = "start", figures, className, ...props }: CellProps) {
  return <td {...props} className={classOf(ALIGN[align], figures && FIGURES[figures], className)} />;
}
