import type { Metadata } from "next";
import Link from "next/link";
import { ROLES } from "../../lib/report/companyRoles";
import { conditionQuestions } from "../../lib/report/workQuestions";
import { buildPageMetadata } from "../../lib/seo";
import { buildHubStructuredData } from "../../lib/seo/pageStructuredData";
import { WeekConditionsLines } from "../companies/companyPageSections";
import { loadWeekConditions } from "../companies/loadCompanyPage";
import { JsonLdScript } from "../components/jsonLdScript";
import { MondayCallCta } from "../components/mondayCallCta";
import { SectionTabs } from "../components/sectionTabs";
import { ContentPageShell } from "../components/ui/contentPageShell";
import { LinkTileList } from "../components/ui/linkTileList";
import { ConditionQuestionsSection } from "./workQuestionsSections";

export const revalidate = 3600;

const title = "What each role can ask for this week";
const description = "What each role can ask for this week at any tech company: the questions to ask leadership, the general rules, and the conversations that come up.";

export async function generateMetadata(): Promise<Metadata> {
  const { stale } = await loadWeekConditions();
  const metadata = buildPageMetadata({
    title,
    description,
    path: "/roles",
    imageAlt: title,
  });
  if (stale) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function RolesPage() {
  const { conditions, regime } = await loadWeekConditions();
  return (
    <ContentPageShell>
      <JsonLdScript
        data={buildHubStructuredData({
          path: "/roles",
          name: title,
          description,
          items: ROLES.map((role) => ({ path: `/roles/${role.slug}`, name: role.title })),
        })}
      />
      <SectionTabs currentPath="/roles" />
      <section className="weather-page-sky space-y-3" data-regime={regime}>
        <h1 className="text-fluid-2xl font-semibold text-slate-100">What each role can ask for this week</h1>
        <p className="text-sm text-slate-300">
          What to ask for this week and what to ask leadership, at any tech company. If yours is public,{" "}
          <Link href="/companies" className="underline decoration-slate-600 underline-offset-4 hover:text-slate-100">
            see what it has filed
          </Link>
          .
        </p>
        <WeekConditionsLines conditions={conditions} />
      </section>
      <section className="weather-panel py-2" aria-label="Roles">
        <LinkTileList links={ROLES.map((role) => ({ href: `/roles/${role.slug}`, label: role.title }))} minWidth="16rem" />
      </section>
      <ConditionQuestionsSection regime={regime} questions={conditionQuestions(regime)} pagePath="/roles" />
      {/* "Sample conversations about pause rules" went (2026-11-11): five exchanges a leader
          has about a paused hire or roadmap, drawn from the stakeholder guides on /resources,
          where they still print. Beside the questions above they were a second list of what
          might come up, written for the other side of the table. */}
      <MondayCallCta lead="Every Monday: these conditions, the action they call for in each area, and a note the day they change." />
    </ContentPageShell>
  );
}
