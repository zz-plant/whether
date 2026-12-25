import { ActionLink } from "../ui/actionLink";

/**
 * The two pages a reader most often missed, beside the plan link (2026-12-04): the runway
 * planner, shown on the home page only inside the runway fold, and the answers by area,
 * whose only other route from there was the footer (Guides left the header 2026-11-25).
 * Plain links, so the plan stays the one button. They close the areas section; the plan
 * button moved up to the card's margin, on the first screen, on 2026-12-08.
 */
export function HomeMoreLinks() {
  return (
    <span data-home-more-links className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fluid-sm">
      <ActionLink href="/operate/financial" variant="inline">Runway</ActionLink>
      <ActionLink href="/resources#answers" variant="inline">Answers</ActionLink>
      <ActionLink href="/trust#counterevidence" variant="inline">Counterevidence</ActionLink>
      <ActionLink href="/companies#restructuring-heat-heading" variant="inline">Restructuring heat</ActionLink>
      <ActionLink href="/share#portfolio-studio" variant="inline">Portfolio studio</ActionLink>
    </span>
  );
}
