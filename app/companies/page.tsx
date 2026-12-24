import type { Metadata } from "next";
import Link from "next/link";
import { COMPANIES } from "../../lib/companies/companyRegistry";
import { buildPageMetadata } from "../../lib/seo";
import { buildHubStructuredData } from "../../lib/seo/pageStructuredData";
import { JsonLdScript } from "../components/jsonLdScript";
import { MondayCallCta } from "../components/mondayCallCta";
import { SectionTabs } from "../components/sectionTabs";
import { ContentPageShell } from "../components/ui/contentPageShell";
import { LinkTileList } from "../components/ui/linkTileList";

const title = "What public tech companies have filed";
const description = "What 50 public tech companies have filed, next to this week's conditions.";

export const metadata: Metadata = buildPageMetadata({
  title,
  description,
  path: "/companies",
  imageAlt: "What public tech companies have filed",
});

export default function CompaniesPage() {
  return (
    <ContentPageShell>
      <JsonLdScript
        data={buildHubStructuredData({
          path: "/companies",
          name: title,
          description,
          items: COMPANIES.map((company) => ({ path: `/companies/${company.slug}`, name: company.name })),
        })}
      />
      <SectionTabs currentPath="/companies" />
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h1 className="text-fluid-2xl font-semibold text-slate-100">What public tech companies have filed</h1>
        <p className="text-sm text-slate-300">
          Each company&apos;s public filings, next to this week&apos;s conditions. We aren&apos;t affiliated with any of them. At a private company?{" "}
          <Link href="/roles" className="underline decoration-slate-600 underline-offset-4 hover:text-slate-100">
            Start with your role
          </Link>
          .
        </p>
        <div className="pt-3">
          <LinkTileList
            links={COMPANIES.map((company) => ({ href: `/companies/${company.slug}`, label: company.name, note: company.ticker }))}
            minWidth="11rem"
          />
        </div>
      </section>
      <MondayCallCta lead="Get this week's conditions and what to do about them every Monday, plus a note the day they change." />
    </ContentPageShell>
  );
}
