import { resolveSectionTabs } from "../../lib/navigation/globalHeader";
import { toRoute, type Route } from "../../lib/navigation/routeType";
import { TabRow } from "./ui/tabRow";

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
 *
 * It draws as `TabRow`'s underline row, which carries its classes, its sideways scroll on
 * a phone and `SectionTabsActiveInView` since 2026-12-16.
 */
export function SectionTabs({ currentPath, query }: { currentPath: Route; query?: string }) {
  const resolved = resolveSectionTabs(currentPath);
  if (!resolved) return null;

  const tabs = resolved.links.filter((link) => link.placement === "tab");
  const extras = resolved.links.filter((link) => link.placement !== "tab");
  const withQuery = (href: Route) => (query && !href.includes("#") ? toRoute(`${href}?${query}`) : href);

  return (
    <TabRow
      aria-label={`${resolved.group.label} pages`}
      data-section-tabs={resolved.group.key}
      items={tabs.map((link) => ({ href: withQuery(link.href), label: link.label, current: link.isActive }))}
      secondary={extras.map((link) => ({ href: link.href, label: link.label, current: link.isActive }))}
    />
  );
}
