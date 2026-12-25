import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { buildBreadcrumbList, buildPageMetadata } from "../../../lib/seo";
import { buildWorkstreamStructuredData, graph } from "../../../lib/seo/pageStructuredData";
import { ReportShell } from "../../components/reportShell";
import { loadWeeklyBriefSnapshot } from "../../../lib/report/brief/weeklyBriefSnapshot";
import { RunwayPlannerPanel } from "../components/runwayPlannerPanel";
import { splitPlanFromQuery } from "../components/runwayPlanLink";
import { PlainActionLink } from "../../components/ui/actionLink";
import { SaasMultiplesSection } from "../components/saasMultiplesSection";
import { operationsSectionLinks } from "../../../lib/navigation/planningNavigation";
import { buildGroupBreadcrumbs } from "../../../lib/navigation/breadcrumbs";

import { WORKSTREAMS, isWorkstream, workstreamSlugs } from "../workstreams";
import { buildDegradedSourceRows, summarizeSourcesBehind } from "../../../lib/report/data/sourceHealth";
import { isSavedCopy } from "../../../lib/report/data/provenanceStatus";

type Params = { workstream: string };

export const generateStaticParams = () => workstreamSlugs.map((workstream) => ({ workstream }));

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { workstream } = await params;
  if (!isWorkstream(workstream)) return {};
  const entry = WORKSTREAMS[workstream];
  return buildPageMetadata({
    title: entry.title,
    description: entry.description,
    path: `/operate/${entry.slug}`,
    imageAlt: entry.imageAlt,
    imageParams: {
      template: "operations",
      title: entry.pageTitle,
      subtitle: entry.pageSummary,
    },
  });
}

export default async function OperateWorkstreamPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { workstream } = await params;
  if (!isWorkstream(workstream)) notFound();
  const entry = WORKSTREAMS[workstream];
  const currentPath = `/operate/${entry.slug}` as const;

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const { reportData, snapshot } = await loadWeeklyBriefSnapshot(resolvedSearchParams, { route: "/operate" });
  const { assessment, sensors, macroSeries, recordDateLabel, fetchedAtLabel, statusLabel, treasury } = reportData;
  const isFallback = isSavedCopy(treasury);
  const { trustStatusTone } = snapshot.trustStatus;

  return (
    <ReportShell
      model={{
        status: { statusLabel, regime: assessment.regime, recordDateLabel, fetchedAtLabel },
        page: {
          pageTitle: entry.pageTitle,
          pageSummary: entry.pageSummary,
          sectionLinks: operationsSectionLinks[entry.slug] ?? operationsSectionLinks.plan,
          currentPath,
          // Without a plan's figures: the browser fetches the tabs ahead, which would send an old link's again.
          tabsQuery: splitPlanFromQuery(
            new URLSearchParams(
              Object.entries(resolvedSearchParams ?? {}).flatMap(([key, value]) => (value ? [[key, value]] : [])),
            ).toString(),
          ).rest || undefined,
        },
        trust: {
          trustStatusTone,
          degradedSourceRows: buildDegradedSourceRows(reportData.sourceHealth),
          sourcesNote: isFallback || reportData.historicalSelection ? null : summarizeSourcesBehind(reportData.sourceHealth).detail,
          showOfflineBadge: isFallback && !reportData.historicalSelection,
        },
        /* The trail as structured data only. A visible "Decide / Runway planner"
           sat under the sub-tab row that names the same two pages and marks the
           same one current (2026-10-09). */
        payloads: {
          structuredData: graph([
            buildWorkstreamStructuredData({
              path: currentPath,
              name: entry.pageTitle,
              alternateName: entry.alternateName,
              description: entry.description,
              applicationCategory: entry.applicationCategory,
            }),
            buildBreadcrumbList(buildGroupBreadcrumbs(currentPath)),
          ]),
        },
      }}
    >
      <div className="space-y-6">
        <div id="ops-runway-planner">
          <RunwayPlannerPanel assessment={assessment} sensors={sensors} macroSeries={macroSeries} recordDateLabel={recordDateLabel} />
        </div>
        {/* The page's one next step (2026-12-23). The decision box reads the cash, spend and
            revenue saved here, so a figure typed above sizes the answer there. */}
        <section aria-labelledby="runway-next-heading" className="space-y-3" data-next-step>
          <h2 id="runway-next-heading" className="type-section">Thinking about a hire or a contract?</h2>
          <p className="max-w-prose text-sm text-slate-300">
            Type it in and get this week&rsquo;s rule for it, sized to the figures you entered here.
          </p>
          <PlainActionLink href="/operate#ops-decision-shield" variant="ghost">Check a decision &rarr;</PlainActionLink>
        </section>
        {/* The public SaaS basket, beside the raise date it informs (2026-11-25; it was
            /comps). Behind its own boundary: a slow quote source never holds the planner. */}
        <Suspense fallback={null}>
          <SaasMultiplesSection />
        </Suspense>
      </div>
    </ReportShell>
  );
}
