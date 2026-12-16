import { clsx } from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../../lib/utils";
import { SectionTabsActiveInView } from "../sectionTabsActiveInView";
import { ActionLink, PlainActionLink } from "./actionLink";

/** `data-*` hooks a row or a tab carries through to its element. */
type DataHooks = { [hook: `data-${string}`]: string | number | undefined };

/**
 * One tab: a link to a page, a section or a view, and whether it is the one shown
 * (`aria-current="page"`). The rest goes to the link as written: `data-*` hooks, an
 * `aria-label` for a listener who meets the label alone, the handlers a view chooser
 * takes a plain click with, and `scroll={false}` for a view that should not jump the page.
 */
export type TabRowItem = {
  /** The React key; the href when omitted. */
  key?: string;
  href: string;
  label: ReactNode;
  current: boolean;
  /** Classes added to this tab's link (`gap-1.5` for a label that leads with a glyph). */
  className?: string;
  /** `next/link`'s scroll; not passed to a plain anchor. */
  scroll?: boolean;
} & Pick<ComponentProps<"a">, "aria-label" | "onClick" | "onMouseEnter" | "onMouseLeave" | "onFocus" | "onBlur"> &
  DataHooks;

type TabRowProps = {
  items: readonly TabRowItem[];
  /**
   * "underline" (default): text tabs over a hairline, the current one ruled in the ink, on
   * one line below `sm` that scrolls sideways with its ends faded (`SectionTabsActiveInView`).
   * The row under the header on every page of a group (`SectionTabs`).
   *
   * "pill": pills that wrap, the current one drawn by `.weather-pill[aria-current="page"]`.
   * For a row that switches the view of one block in place — the phase map's window, the
   * signal filters, the conditions chart's area and reading — where each choice is still a
   * URL, so it works before any script and a copied link opens on the same view.
   */
  variant?: "underline" | "pill";
  /** Underline rows only: lighter tabs after a rule (a group's secondary pages and cross-links). */
  secondary?: readonly TabRowItem[];
  /**
   * "next" (default): `next/link`. "anchor": a plain `<a>`, for a row whose script reads the
   * URL it lands on (`PlainActionLink`).
   */
  linkKind?: "next" | "anchor";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  /** Classes added to the row (pill rows: its spacing, or hiding it on a phone). */
  className?: string;
} & DataHooks;

/* SectionTabs' classes, moved here unchanged (2026-12-16). A secondary tab is set a size
   down and keeps the regular weight when it is not the page shown. */
const UNDERLINE_ROW =
  "flex items-center gap-5 border-b border-[color:var(--border-subtle)] max-sm:-mx-4 max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:px-4 max-sm:[scrollbar-width:none] sm:flex-wrap";
const underlineTabClass = (size: "text-sm" | "text-fluid-sm", current: boolean, idle: string) =>
  `weather-focus-ring -mb-px inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-0.5 ${size} no-underline transition-colors duration-150 motion-reduce:transition-none ${
    current ? "border-[var(--app-text)] font-semibold text-[var(--app-text)]" : idle
  }`;
const UNDERLINE_IDLE = "border-transparent font-medium text-[var(--app-text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--app-text)]";
const UNDERLINE_IDLE_SECONDARY = "border-transparent text-[var(--app-text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--app-text)]";

/**
 * The one row of tabs: links that switch between pages, sections or views, the one shown
 * marked `aria-current="page"`.
 *
 * Until 2026-12-16 seven rows drew their own: the section tabs under the header, and six
 * pill rows — the home brief's view choices, the conditions chart's area and reading, the
 * phase map's window, the signal filters and /trust's distances — each repeating the same
 * `nav`, the same pill and the same muted ink for the ones not shown. A pick-one control that changes the page
 * without a URL of its own is a radio group, `SegmentedControl`, not this; a row of
 * neighbours (previous, next) or a trail is not a tab row either.
 *
 * Links with `aria-current`, not `role="tablist"`: each tab is an address, and a tablist
 * promises panels in the page that the next tab would show.
 */
export function TabRow({
  items,
  variant = "underline",
  secondary = [],
  linkKind = "next",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  ...hooks
}: TabRowProps) {
  if (variant === "pill") {
    return (
      <nav aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} {...hooks} className={cn("flex flex-wrap gap-1.5", className)}>
        {items.map(({ key, href, label, current, className: tabClass, scroll, ...rest }) => {
          const tabClassName = clsx(tabClass, !current && "text-slate-300") || undefined;
          return linkKind === "anchor" ? (
            <PlainActionLink key={key ?? href} href={href} variant="pill" aria-current={current ? "page" : undefined} className={tabClassName} {...rest}>
              {label}
            </PlainActionLink>
          ) : (
            <ActionLink key={key ?? href} href={href} scroll={scroll} variant="pill" aria-current={current ? "page" : undefined} className={tabClassName} {...rest}>
              {label}
            </ActionLink>
          );
        })}
      </nav>
    );
  }

  const underlineTab = (
    { key, href, label, current, className: tabClass, scroll, ...rest }: TabRowItem,
    size: "text-sm" | "text-fluid-sm",
    idle: string,
  ) => (
    <Link
      key={key ?? href}
      href={href}
      scroll={scroll}
      aria-current={current ? "page" : undefined}
      className={clsx(underlineTabClass(size, current, idle), tabClass)}
      {...rest}
    >
      {label}
    </Link>
  );

  return (
    /* One line below sm (2026-10-14): wrapping put Decide's fourth tab on a row
       of its own, ~48px of a phone's first screen spent on one link. The row
       scrolls sideways instead, like the section chips under the intro. */
    <nav aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} {...hooks} className={clsx(UNDERLINE_ROW, className)}>
      {items.map((item) => underlineTab(item, "text-sm", UNDERLINE_IDLE))}
      {secondary.length > 0 ? (
        <span className="flex shrink-0 items-center gap-4 border-l border-[color:var(--border-subtle)] pl-4 sm:flex-wrap">
          {secondary.map((item) => underlineTab(item, "text-fluid-sm", UNDERLINE_IDLE_SECONDARY))}
        </span>
      ) : null}
      <SectionTabsActiveInView />
    </nav>
  );
}
