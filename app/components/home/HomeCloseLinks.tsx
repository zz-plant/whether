import { ROLE_FORMAT_LINKS } from "../../../lib/report/home/homeSectionModel";
import type { HomeWeek } from "../../homePageModel";
import { ActionLink } from "../ui/actionLink";
import { BoardSlidePreviewLink } from "./BoardSlidePreviewLink";
import { HomeMoreLinks } from "./HomeMoreLinks";

/**
 * The page's last line: the formats a reader with one of these roles came for, and
 * the two pages readers missed. A wrapped row reaches up only across the 4px gap
 * (`--weather-hit-up`, controls.css).
 */
export function HomeCloseLinks({ week }: { week: HomeWeek }) {
  const { activeStage } = week;
  return (
    <div data-home-close className="flex flex-wrap items-center gap-x-4 gap-y-1 text-fluid-sm text-[var(--app-text-muted)] [--weather-hit-up:4px]">
      <HomeMoreLinks />
      <span className="sm:ml-auto">Share as:</span>
      {ROLE_FORMAT_LINKS.map((format) =>
        format.href === "/share#board-slide" ? (
          <BoardSlidePreviewLink key={format.href} href={format.href} label={format.label} stage={activeStage} />
        ) : (
          <ActionLink key={format.href} href={format.href} variant="inline">
            {format.label}
          </ActionLink>
        ),
      )}
    </div>
  );
}
