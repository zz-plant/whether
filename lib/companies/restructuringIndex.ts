/**
 * Live Tech Restructuring Heat Index derived from SEC EDGAR Item 2.05 (8-K)
 * restructuring filings across the 50 tracked public tech/enterprise companies.
 * Reads KV with bundled fallback (zero live SEC fetches on the read path).
 */
import { COMPANIES } from "./companyRegistry";
import { pilotPeerGrowth, readCompanyRecord } from "./companyFilingStore";

type RestructuringHeatBand = "ELEVATED" | "MODERATE" | "CALM";

type RecentRestructuringEntry = {
  name: string;
  ticker: string;
  slug: string;
  filedOn: string;
  secUrl: string;
  companyPath: string;
};

type RestructuringHeatIndex = {
  trackedCompanies: number;
  companiesWithRestructurings: number;
  restructuringSharePct: number;
  heatBand: RestructuringHeatBand;
  peerMedianRevenueGrowthPct: number | null;
  hiringSignalLine: string;
  recentRestructurings: RecentRestructuringEntry[];
  markdown: string;
};

const heatBandFor = (sharePct: number): RestructuringHeatBand =>
  sharePct >= 25 ? "ELEVATED" : sharePct >= 10 ? "MODERATE" : "CALM";

const hiringSignalFor = (band: RestructuringHeatBand, count: number, total: number, pct: number): string => {
  if (band === "ELEVATED") {
    return `${count} of ${total} tracked public tech companies (${pct}%) have filed SEC Item 2.05 restructuring 8-Ks — talent supply is loose, but peer budget scrutiny is high; keep net-new reqs strictly gated on payback.`;
  }
  if (band === "MODERATE") {
    return `${count} of ${total} tracked public tech companies (${pct}%) have filed SEC Item 2.05 restructuring 8-Ks — selective restructuring is active; backfill critical roles carefully and avoid speculative headcount.`;
  }
  return `${count} of ${total} tracked public tech companies (${pct}%) have filed SEC Item 2.05 restructuring 8-Ks — public-company restructuring is calm; calibrate hiring pacing primarily to your own runway and macro conditions.`;
};

export const buildRestructuringHeatIndex = async (): Promise<RestructuringHeatIndex> => {
  const peerGrowth = pilotPeerGrowth();
  const records = await Promise.all(
    COMPANIES.map(async (company) => ({ company, filing: await readCompanyRecord(company) })),
  );

  let companiesWithRestructurings = 0;
  const recentRestructurings: RecentRestructuringEntry[] = [];

  for (const { company, filing } of records) {
    const filings = filing?.restructurings ?? [];
    if (filings.length > 0) {
      companiesWithRestructurings += 1;
      for (const item of filings) {
        recentRestructurings.push({
          name: company.name,
          ticker: company.ticker,
          slug: company.slug,
          filedOn: item.filedOn,
          secUrl: item.url,
          companyPath: `/companies/${company.slug}`,
        });
      }
    }
  }

  recentRestructurings.sort((a, b) => b.filedOn.localeCompare(a.filedOn));

  const trackedCompanies = COMPANIES.length;
  const restructuringSharePct = trackedCompanies > 0
    ? Math.round((companiesWithRestructurings / trackedCompanies) * 100)
    : 0;
  const heatBand = heatBandFor(restructuringSharePct);
  const peerMedianRevenueGrowthPct = peerGrowth
    ? Number((peerGrowth.median * 100).toFixed(1))
    : null;
  const hiringSignalLine = hiringSignalFor(heatBand, companiesWithRestructurings, trackedCompanies, restructuringSharePct);

  const topFilings = recentRestructurings.slice(0, 10);
  const markdown = [
    `# Tech Restructuring Heat Index — ${heatBand}`,
    "",
    `- **SEC Item 2.05 8-K share:** ${companiesWithRestructurings} / ${trackedCompanies} tracked public companies (${restructuringSharePct}%)`,
    ...(peerMedianRevenueGrowthPct !== null
      ? [`- **Peer median revenue growth:** ${peerMedianRevenueGrowthPct > 0 ? "+" : ""}${peerMedianRevenueGrowthPct}% YoY`]
      : []),
    `- **Hiring pacing read:** ${hiringSignalLine}`,
    "",
    ...(topFilings.length > 0
      ? [
          "## Latest Item 2.05 Restructuring Filings",
          ...topFilings.map((item) => `- **${item.filedOn}** — ${item.name} (${item.ticker}): ${item.secUrl}`),
        ]
      : ["No recent Item 2.05 restructuring filings recorded across the tracked cohort."]),
  ].join("\n");

  return {
    trackedCompanies,
    companiesWithRestructurings,
    restructuringSharePct,
    heatBand,
    peerMedianRevenueGrowthPct,
    hiringSignalLine,
    recentRestructurings,
    markdown,
  };
};
