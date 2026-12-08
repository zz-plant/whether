import { navigationGroups } from "../lib/navigation/informationArchitecture";
import { BeeScene } from "../lib/image/beeMascot";
import { loadCurrentRegime } from "../lib/report/currentRegime";
import { SecondaryPageHeader } from "./components/secondaryPageShell";
import { ActionLink } from "./components/ui/actionLink";
import { ContentPageShell } from "./components/ui/contentPageShell";

/* The header's groups, read from the IA. This page hand-listed its own copy and
   kept "Planning" and "Decision Tools" after the header renamed both.
   The bee above the heading is posed by this week's label (2026-12-08); on a
   failed read the page goes without it rather than guess a condition. */
export default async function NotFound() {
  const regime = await loadCurrentRegime("/404");
  return (
    <ContentPageShell measure="content">
      <SecondaryPageHeader
        title="Page not found"
        description="There is no page at this address. The weekly brief and the pages behind it are still here."
        media={regime ? <BeeScene regime={regime} size={128} motion /> : null}
        actions={(
          <>
            {navigationGroups.map((group, index) => (
              <ActionLink key={group.key} href={group.href} variant={index === 0 ? "primary" : "ghost"}>
                {group.label}
              </ActionLink>
            ))}
          </>
        )}
      />
    </ContentPageShell>
  );
}
