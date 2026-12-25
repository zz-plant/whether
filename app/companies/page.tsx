import type { Metadata } from "next";
import Link from "next/link";
import { COMPANIES } from "../../lib/companies/companyRegistry";
import { buildRestructuringHeatIndex } from "../../lib/companies/restructuringIndex";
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

export const revalidate = 3600;

export default async function CompaniesPage() {
  const heatIndex = await buildRestructuringHeatIndex();
  const latestFilings = heatIndex.recentRestructurings.slice(0, 8);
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
      <section
        aria-labelledby="restructuring-heat-heading"
        className="weather-panel space-y-4 px-6 max-sm:px-0 py-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              SEC EDGAR Item 2.05 (8-K) · Empirical Talent Signal
            </p>
            <h2 id="restructuring-heat-heading" className="text-fluid-xl font-semibold text-slate-100">
              Tech Restructuring Heat Index: {heatIndex.heatBand}
            </h2>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <Link
              href="/api/companies/restructuring-index"
              prefetch={false}
              className="underline underline-offset-4 text-[var(--accent-action)]"
            >
              JSON
            </Link>
            <Link
              href="/api/companies/restructuring-index?format=md"
              prefetch={false}
              className="underline underline-offset-4 text-[var(--accent-action)]"
            >
              Markdown
            </Link>
          </div>
        </div>
        <div className="weather-grid gap-3 text-sm [--col-min:13rem] [--grid-max:3]">
          <div className="rounded-md border border-[var(--border-subtle)] p-3">
            <div className="text-xs text-slate-400">Filers with 8-K restructurings</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
              {heatIndex.companiesWithRestructurings} / {heatIndex.trackedCompanies} ({heatIndex.restructuringSharePct}%)
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-3">
            <div className="text-xs text-slate-400">Peer median revenue growth</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
              {heatIndex.peerMedianRevenueGrowthPct !== null
                ? `${heatIndex.peerMedianRevenueGrowthPct > 0 ? "+" : ""}${heatIndex.peerMedianRevenueGrowthPct}% YoY`
                : "Unavailable"}
            </div>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] p-3">
            <div className="text-xs text-slate-400">Heat reading</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-100">
              {heatIndex.heatBand}
            </div>
          </div>
        </div>
        <p className="text-sm text-slate-300">{heatIndex.hiringSignalLine}</p>
        {latestFilings.length > 0 ? (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Latest Item 2.05 restructuring filings
            </h3>
            <ul className="weather-grid gap-x-6 gap-y-1.5 text-sm [--col-min:14rem] [--grid-max:2]">
              {latestFilings.map((item) => (
                <li key={`${item.slug}-${item.filedOn}-${item.secUrl}`} className="flex items-baseline justify-between gap-2">
                  <Link href={item.companyPath} className="underline underline-offset-4 text-[var(--accent-action)]">
                    {item.name} ({item.ticker})
                  </Link>
                  <a
                    href={item.secUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-slate-400 underline underline-offset-4 hover:text-slate-100"
                  >
                    {item.filedOn}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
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
