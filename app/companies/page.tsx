import type { Metadata } from "next";
import Link from "next/link";
import { COMPANIES } from "../../lib/companies/companyRegistry";
import { buildRestructuringHeatIndex } from "../../lib/companies/restructuringIndex";
import { CitationChip } from "../components/agent/CitationChip";
import { CopyMenu } from "../components/agent/CopyMenu";
import { TraceDrawer } from "../components/agent/TraceDrawer";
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
        className="weather-panel weather-section-stack px-6 max-sm:px-0 py-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-1">
            <h2 id="restructuring-heat-heading" className="text-fluid-xl font-semibold text-slate-100">
              Tech Restructuring Heat Index: {heatIndex.heatBand}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
              <p className="max-w-none">
                SEC EDGAR Item 2.05 (8-K) restructuring filings across {heatIndex.trackedCompanies} tracked public tech companies.
              </p>
              <CitationChip
                source={{
                  label: "SEC EDGAR Item 2.05 (8-K) filings",
                  detail: "Restructuring notices across the tracked public tech companies, read from the stored company filings.",
                  quote: heatIndex.hiringSignalLine,
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <Link
              href="/api/companies/restructuring-index"
              prefetch={false}
              className="weather-hit weather-focus-ring underline underline-offset-4 text-[var(--accent-action)]"
            >
              JSON
            </Link>
            <Link
              href="/api/companies/restructuring-index?format=md"
              prefetch={false}
              className="weather-hit weather-focus-ring underline underline-offset-4 text-[var(--accent-action)]"
            >
              Markdown
            </Link>
            <CopyMenu
              compact
              items={[
                { label: "JSON", value: JSON.stringify(heatIndex, null, 2), hint: "The heat-index payload" },
                { label: "Markdown", value: heatIndex.markdown, hint: "The index summary" },
              ]}
            />
          </div>
        </div>
        <dl className="weather-figure-sheet">
          <div>
            <dt className="text-xs text-slate-400">Filers with 8-K restructurings</dt>
            <dd className="type-figure text-slate-100">
              {heatIndex.companiesWithRestructurings} / {heatIndex.trackedCompanies} ({heatIndex.restructuringSharePct}%)
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Peer median revenue growth</dt>
            <dd className="type-figure text-slate-100">
              {heatIndex.peerMedianRevenueGrowthPct !== null
                ? `${heatIndex.peerMedianRevenueGrowthPct > 0 ? "+" : ""}${heatIndex.peerMedianRevenueGrowthPct}% YoY`
                : "Unavailable"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Heat reading</dt>
            <dd className="type-figure text-slate-100">{heatIndex.heatBand}</dd>
          </div>
        </dl>
        <p className="text-sm text-slate-300">{heatIndex.hiringSignalLine}</p>
        <TraceDrawer
          steps={[
            { label: "Read stored SEC EDGAR company filings", detail: `${heatIndex.trackedCompanies} tracked public tech companies` },
            { label: "Counted Item 2.05 restructuring 8-Ks", detail: `${heatIndex.companiesWithRestructurings} filers (${heatIndex.restructuringSharePct}%)` },
            {
              label: "Computed peer median revenue growth",
              detail: heatIndex.peerMedianRevenueGrowthPct !== null ? `${heatIndex.peerMedianRevenueGrowthPct}% YoY` : "Unavailable",
            },
          ]}
        />
        {latestFilings.length > 0 ? (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Latest Item 2.05 restructuring filings
            </h3>
            <ul className="weather-grid gap-x-6 gap-y-1.5 text-sm [--col-min:14rem] [--grid-max:2]">
              {latestFilings.map((item) => (
                <li key={`${item.slug}-${item.filedOn}-${item.secUrl}`} className="flex items-baseline justify-between gap-2">
                  <Link
                    href={item.companyPath}
                    className="weather-hit weather-focus-ring underline underline-offset-4 text-[var(--accent-action)]"
                  >
                    {item.name} ({item.ticker})
                  </Link>
                  <a
                    href={item.secUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="weather-hit weather-focus-ring font-mono text-xs text-slate-400 underline underline-offset-4 hover:text-slate-100"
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
