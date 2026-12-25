import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findCompany, type CompanyEntry } from "../../../lib/companies/companyRegistry";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../lib/navigation/breadcrumbs";
import { toRoute } from "../../../lib/navigation/routeType";
import { buildPageMetadata } from "../../../lib/seo";
import { ContentMeasurementTracker } from "../../components/contentMeasurementTracker";
import { JsonLdScript } from "../../components/jsonLdScript";
import { buildCompanyPageStructuredData } from "../../../lib/seo/pageStructuredData";
import { Breadcrumbs } from "../../components/ui/breadcrumbs";
import { ActionLink } from "../../components/ui/actionLink";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { MondayCallCta } from "../../components/mondayCallCta";
import { CompanyCalendarSection, CompanyPositionSection, WeekConditionsLines } from "../companyPageSections";
import { loadCompanyPage } from "../loadCompanyPage";

type Params = { company: string };

export const dynamicParams = true;
export const revalidate = 3600;

const companyDescription = (company: CompanyEntry) =>
  `When ${company.name} sets next year's budgets and files its next report, plus its latest filed revenue, R&D, cash flow and debt.`;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const company = findCompany((await params).company);
  if (!company) return {};
  const { indexable } = await loadCompanyPage(company);
  const metadata = buildPageMetadata({
    /* The filings are the source, not a speaker (tests/repoRules/titleSubjects.test.ts). */
    title: `${company.name}: hiring and spending in its filings`,
    description: companyDescription(company),
    path: `/companies/${company.slug}`,
    imageAlt: `${company.name}: hiring and spending in its filings`,
  });
  if (!indexable) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function CompanyPage({ params }: { params: Promise<Params> }) {
  const company = findCompany((await params).company);
  if (!company) notFound();

  const { conditions, regime, situation } = await loadCompanyPage(company);
  const path = `/companies/${company.slug}`;
  return (
    <ContentPageShell data-content-measurement-root={path}>
      <ContentMeasurementTracker pagePath={path} cluster="authority" intent="vp-product" />
      <JsonLdScript
        data={buildCompanyPageStructuredData({
          path: `/companies/${company.slug}`,
          title: `${company.name}: this week's conditions and its latest filings`,
          description: companyDescription(company),
          company: company.name,
          ticker: company.ticker,
          cik: company.cik,
          dateModifiedIso: conditions.recordDateIso,
          trail: [
            { name: "Companies", path: "/companies" },
            { name: company.name, path: `/companies/${company.slug}` },
          ],
        })}
      />
      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(toRoute(path), [
            { name: company.name, path: toRoute(path) },
          ]),
        )}
      />
      {/* The title promises the week's conditions first, so the lead gives them (2026-12-22),
          on the week's sky; they were the third section down, under the calendar. */}
      <section className="weather-page-sky space-y-3" data-regime={regime}>
        <h1 className="text-fluid-2xl font-semibold text-slate-100">{company.name}: this week&apos;s conditions and its latest filings</h1>
        <p className="text-sm text-slate-300">
          {company.name}&apos;s latest filings, next to this week&apos;s conditions. Whether isn&apos;t affiliated with {company.name}.
        </p>
        <WeekConditionsLines conditions={conditions} />
      </section>
      {situation ? <CompanyCalendarSection company={company} situation={situation} /> : null}
      {situation ? <CompanyPositionSection company={company} situation={situation} /> : null}
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6" data-testid="company-operating-bridge">
        <h2 className="text-lg font-semibold text-slate-100">Apply these conditions to your own plan</h2>
        <p className="text-sm text-slate-300">
          {company.name}&apos;s filings show how it spends and hires. To plan your own, check your runway, look at past conditions or take a slide to this week&apos;s meeting.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionLink href="/operate/financial" variant="pill">
            Runway planner &rarr;
          </ActionLink>
          <ActionLink href="/history" variant="pill">
            Past conditions &rarr;
          </ActionLink>
          <ActionLink href="/share#board-slide" variant="pill">
            Board slide &rarr;
          </ActionLink>
          <ActionLink href="/share#portfolio-note" variant="pill">
            Portfolio note &rarr;
          </ActionLink>
        </div>
      </section>
      <MondayCallCta lead="Get these conditions and what to do about them every Monday, plus a note the day they change." />
    </ContentPageShell>
  );
}
