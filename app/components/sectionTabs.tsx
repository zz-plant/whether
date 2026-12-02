import Link from "next/link";
import { resolveSectionTabs } from "../../lib/navigation/globalHeader";
import { toRoute, type Route } from "../../lib/navigation/routeType";
import { SectionTabsActiveInView } from "./sectionTabsActiveInView";

/**
 * The group's pages as a row of text tabs, under the header on every page of a
 * group that has more than one: This week (the brief, why it changed, the
 * method), Plan (the plan, the runway planner, scenarios, SaaS multiples),
 * History (the record, calibration, compare periods) and Guides (the guides,
 * roles, companies).
 *
 * It replaces two rows that each did half the job. /operate drew a "Planning
 * views" switcher for its three pages and nothing else did; /signals, /operate
 * and /trust drew a "Signals · Conditions · Plan · Share" strip beside the
 * intro, which read as tabs, named none of the pages it sat on, and linked to
 * nothing.
 *
 * Secondary pages (Advice vs. market under History) and cross-links (History's
 * reach into the sources and the score derivation on /trust) follow the tabs
 * after a rule, in lighter type. `query` carries a page's own selection (the
 * month an archived plan is read for) across the group's pages.
 */
export function SectionTabs({ currentPath, query }: { currentPath: Route; query?: string }) {
  const resolved = resolveSectionTabs(currentPath);
  if (!resolved) return null;

  const tabs = resolved.links.filter((link) => link.placement === "tab");
  const extras = resolved.links.filter((link) => link.placement !== "tab");
  const withQuery = (href: Route) => (query && !href.includes("#") ? toRoute(`${href}?${query}`) : href);

  return (
    /* One line below sm (2026-10-14): wrapping put Decide's fourth tab on a row
       of its own, ~48px of a phone's first screen spent on one link. The row
       scrolls sideways instead, like the section chips under the intro. */
    <nav
      aria-label={`${resolved.group.label} pages`}
      data-section-tabs={resolved.group.key}
      className="flex items-center gap-1 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:overscroll-x-contain max-sm:px-4 max-sm:[scrollbar-width:none] sm:inline-flex sm:w-fit sm:flex-wrap sm:rounded-lg sm:border sm:border-[color:var(--border-faint)] sm:bg-[var(--bg-nested)] sm:p-1"
    >
      {tabs.map((link) => (
        <Link
          key={link.href}
          href={withQuery(link.href)}
          aria-current={link.isActive ? "page" : undefined}
          className={`weather-focus-ring inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium no-underline transition-[color,background-color,transform] duration-150 active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0 ${
            link.isActive
              ? "bg-[var(--bg-panel)] font-semibold text-[var(--app-text)] shadow-[var(--elev-control)]"
              : "text-[var(--app-text-muted)] hover:bg-[var(--bg-panel)]/60 hover:text-[var(--app-text)]"
          }`}
        >
          {link.label}
        </Link>
      ))}
      {extras.length > 0 ? (
        <span className="flex shrink-0 items-center gap-1 border-l border-[color:var(--border-subtle)] pl-2 sm:flex-wrap">
          {extras.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.isActive ? "page" : undefined}
              className={`weather-focus-ring inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md px-2.5 text-fluid-sm no-underline transition-[color,background-color,transform] duration-150 active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0 ${
                link.isActive
                  ? "bg-[var(--bg-panel)] font-semibold text-[var(--app-text)] shadow-[var(--elev-control)]"
                  : "text-[var(--app-text-muted)] hover:bg-[var(--bg-panel)]/60 hover:text-[var(--app-text)]"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </span>
      ) : null}
      <SectionTabsActiveInView />
    </nav>
  );
}
