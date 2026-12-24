import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DecisionHero } from "../../components/DecisionHero";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import { buildTrustStripProps } from "../../../lib/report/signals/evidenceReaderModel";
import { buildDegradedSourceRows } from "../../../lib/report/data/sourceHealth";
import { resolvePublishedConfidence } from "../../../lib/report/scores/confidence";
import { buildPageMetadata } from "../../../lib/seo";
import { buildSignalWatchStructuredData } from "../../../lib/seo/pageStructuredData";
import { JsonLdScript } from "../../components/jsonLdScript";
import { loadReportDataSafe } from "../../../lib/report/data/reportData";
import { isCallStaleForIndexing, isStaleForIndexing } from "../../../lib/seo/freshnessIndexation";
import { findSignalsCluster, isSignalsClusterSlug, signalScenarioTitle, signalsClusterStaticParams } from "../clusterRoutes";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { RatesHistoryChart } from "../components/ratesHistoryChart";
import { SignalReadingPanel } from "../components/signalReadingPanel";
import { buildRatesHistory } from "../../../lib/report/signals/ratesHistory";
import { getTimeMachineYieldCurveSeries } from "../../../lib/timeMachine/timeMachineCache";
import { buildSignalClusterReading, isSignalClusterSlug } from "../../../lib/report/signals/signalClusterReading";
import { Breadcrumbs } from "../../components/ui/breadcrumbs";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../lib/navigation/breadcrumbs";
import Link from "next/link";
import { decisionScenarioDefinitions, signalScenarioRoutes } from "../../seoRouteClusters";
import { toRoute } from "../../../lib/navigation/routeType";
import { isSavedCopy } from "../../../lib/report/data/provenanceStatus";

type Params = { cluster: string };

export const dynamicParams = false;
export const revalidate = 900;

export function generateStaticParams() {
  return signalsClusterStaticParams;
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { cluster } = await params;
  const clusterDefinition = findSignalsCluster(cluster);

  if (!clusterDefinition) return {};

  const reportResult = await loadReportDataSafe(undefined, { route: `/signals/${cluster}:metadata` });
  const reportData = reportResult.ok ? reportResult.data : reportResult.fallback;
  /* Two clocks: the card's reading is withheld when the *read* is old (a cached
     figure must not outlive the page's warning), while indexing follows the
     *call's* record date, which moves weekly and tolerates a missed daily ingest. */
  const readStale = isStaleForIndexing({
    fetchedAtIso: reportData.treasury.fetched_at,
    isFallbackSnapshot: !reportResult.ok || !reportData.treasury.isLive,
  });
  const callStale = isCallStaleForIndexing({
    recordDateIso: reportData.treasury.record_date,
    isFallbackSnapshot: !reportResult.ok || !reportData.treasury.isLive,
  });
  /* This week's reading on the card, where every signals card carried the same
     "EVIDENCE / What moved" box. Only while the reading is live: a stale figure
     on a card that platforms cache for days is the one place it would outlive
     the page's own warning. */
  const reading = !readStale && isSignalClusterSlug(cluster) ? buildSignalClusterReading(cluster, reportData) : null;
  const readingPanel: Record<string, string> = reading?.displayValue
    ? {
        panelLabel: "This week",
        // The card's title already names the measure; the panel leads with the figure.
        panelTitle: `${reading.displayValue}${reading.unit ? ` ${reading.unit}` : ""}`,
        panelBody: reading.distanceLabel,
      }
    : {};

  const metadata = buildPageMetadata({
    /* No "| Evidence" (2026-11-26): the retired name for /signals, which is "Why this guidance?". */
    title: clusterDefinition.title,
    description: clusterDefinition.summary,
    path: `/signals/${cluster}`,
    imageAlt: clusterDefinition.title,
    imageParams: { template: "signals", eyebrow: "Why this guidance?", ...readingPanel },
  });

  /*
   * Indexable while the reading is live.
   *
   * These three were noindex unconditionally, which left the 15 scenario pages
   * beneath them as indexable leaves hanging off a parent that passed no
   * authority and appeared in no crawlable path — an inverted hierarchy. They
   * were also thin enough to deserve it: a heading, a sentence, and the
   * site-wide call. Now that each carries its own signal's reading they clear
   * the bar in docs/agents/product-stance.md (current posture, immediate implication, citeable
   * summary, link back), so the remaining reason to withhold them is staleness,
   * which is the same rule the scenario pages already follow.
   *
   * Gated on the reading's age and on `treasury.isLive`, not on
   * `reportResult.ok`. `loadReportDataSafe` resolves `ok: true` whenever
   * assembly *succeeded*, and assembly succeeds on the bundled snapshot — the
   * exact trap docs/agents/lessons/automation-and-deploy-gate.md records `freezeWeeklyBrief` publishing a ten-week-old
   * week through. An `ok`-only check would have stamped `index: true` on a
   * months-old reading headed "this week", and `dynamicParams = false` bakes
   * these three at build time, so the stale copy would stick. The age window
   * is the one every other live-posture page uses (72h), so a read that is a
   * few hours past its refresh is still indexed and one older than the window
   * is not, whichever store it came from.
   */
  if (callStale) {
    metadata.robots = { index: false, follow: true };
  }

  return metadata;
}

export default async function SignalsClusterPage({ params }: { params: Promise<Params> }) {
  const { cluster } = await params;
  if (!isSignalsClusterSlug(cluster)) notFound();
  const clusterDefinition = findSignalsCluster(cluster);
  if (!clusterDefinition) notFound();

  const reportResult = await loadReportDataSafe(undefined, { route: `/signals/${cluster}` });
  const reportData = reportResult.ok ? reportResult.data : reportResult.fallback;
  const reading = isSignalClusterSlug(cluster) ? buildSignalClusterReading(cluster, reportData) : null;

  const ratesHistory = cluster === "yield-curve-flip-watch"
    ? buildRatesHistory(getTimeMachineYieldCurveSeries(Number.MAX_SAFE_INTEGER), reportData.treasury)
    : null;

  return (
    <ContentPageShell>
      <JsonLdScript
        data={buildSignalWatchStructuredData({
          slug: cluster,
          name: clusterDefinition.title,
          description: clusterDefinition.summary,
          scenarios: decisionScenarioDefinitions.map((scenario) => ({
            path: `/signals/${cluster}/${scenario.slug}`,
            name: `${clusterDefinition.title}: ${scenario.title}`,
          })),
          dateModifiedIso: reportData.treasury.fetched_at,
        })}
      />
      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(`/signals/${cluster}`, [{ name: clusterDefinition.title, path: `/signals/${cluster}` }]),
        )}
      />
      {/* The signal as the card the brief opens on: the week's stamp, the signal's
          name as the heading, this week's call under it, and the lines it holds
          between. This page opened on a bare heading and a summary sentence, with
          the call in a bulleted block further down that put the call-change line
          under an area's resume label. The signal's own reading follows the card. */}
      <DecisionHero
        question={clusterDefinition.title}
        weeklyCall={reportData.actionNowShort}
        callDetail={clusterDefinition.summary}
        regime={reportData.assessment.regime}
        lines={[
          ...(reportData.guardrailThreshold ? [{ label: DECISION_CONTRACT_LABELS.threshold.pauseIf, value: reportData.guardrailThreshold }] : []),
          ...(reportData.flipThreshold ? [{ label: DECISION_CONTRACT_LABELS.watch.postureFlips, value: reportData.flipThreshold }] : []),
        ]}
        trust={buildTrustStripProps({
          recordDateLabel: reportData.recordDateLabel,
          isFallback: isSavedCopy(reportData.treasury),
          degradedSourceCount: buildDegradedSourceRows(reportData.sourceHealth).length,
          confidenceLabel: resolvePublishedConfidence({ assessment: reportData.assessment, record: reportData.treasury }).label,
          assessment: reportData.assessment,
          scoringBasis: reportData.scoringBasis,
        })}
      />
      {reading ? <SignalReadingPanel reading={reading} /> : null}
      {ratesHistory ? (
        <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6" aria-labelledby="rates-history-heading" id="rates-since-1990">
          <h2 id="rates-history-heading" className="text-lg font-semibold text-slate-100">
            Long and short rates since {ratesHistory.points[0]?.date.slice(0, 4)}
          </h2>
          <RatesHistoryChart history={ratesHistory} />
        </section>
      ) : null}
      {/* The five decision pages under this signal. They were in the sitemap
          and linked from nowhere on the site, so the only path to them was the
          sitemap itself — and this page, whose metadata comment calls them its
          children, never named them. */}
      {signalScenarioRoutes.some((route) => route.signalSlug === cluster) ? (
        <nav aria-labelledby="signal-decisions-heading" className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
          <h2 id="signal-decisions-heading" className="text-lg font-semibold text-slate-100">
            What this signal means for each decision area
          </h2>
          <ul className="weather-grid gap-2 [--grid-max:2]">
            {decisionScenarioDefinitions.map((scenario) => (
              <li key={scenario.slug}>
                <Link
                  href={toRoute(`/signals/${cluster}/${scenario.slug}`)}
                  className="text-sm font-medium text-sky-300 underline decoration-slate-600 underline-offset-4 hover:text-sky-200"
                >
                  {signalScenarioTitle(clusterDefinition.name, scenario.title)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </ContentPageShell>
  );
}
