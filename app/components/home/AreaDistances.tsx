import type { AreaGroup } from "../../../lib/report/home/homeSectionModel";
import { HOME_SECTIONS } from "../../../lib/report/home/homeSectionModel";
import type { KnownDate } from "../ui/datedText";
import { AreaGroups } from "./AreaGroups";
import { HomeSection } from "./HomeSection";

/**
 * How far each area is from changing and how long earlier holds lasted, inside "Why
 * Freezing?" (2026-12-23). The brief's rows say where each area stands and the line it waits
 * on; this is what they leave out. It was a fold in a section of its own, "What’s on hold?",
 * whose heading and answer named the held areas a fourth time on one page.
 */
export function AreaDistances({ groups, dates }: { groups: readonly AreaGroup[]; dates?: readonly KnownDate[] }) {
  if (groups.length === 0) return null;
  return (
    <HomeSection id={HOME_SECTIONS.distances.id} heading={HOME_SECTIONS.distances.heading}>
      <AreaGroups groups={groups} rulesAbove dates={dates} />
    </HomeSection>
  );
}
