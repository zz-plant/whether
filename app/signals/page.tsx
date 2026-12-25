import type { Metadata } from "next";
import { buildPageMetadata } from "../../lib/seo";
import { ReportShell } from "../components/reportShell";
import { HistoricalBanner } from "../components/historicalBanner";
import { formatDateUTC } from "../../lib/formatters";
import { ReturningVisitorDeltaStrip } from "../components/changeSinceLastRead/visitorStrip";
import { OperatorWorkflowRouteTracker } from "../components/operatorWorkflowRouteTracker";
import { regimeSignalLabel } from "../../lib/report/wording/signalTranslations";
import type { RegimeSignalKey } from "../../lib/report/wording/reportFormatting";
import { buildSignalsPageModel, focusLabelByTab, type SignalsPageSearchParams } from "./evidencePageModel";
import { signalsEvidenceSections } from "./components/evidencePageBody";
import { SIGNALS_PAGE_QUESTION } from "./signalsQuestions";

export const revalidate = 900;

/* The description answers the page's question in two spoken sentences (2026-11-25). It listed
   what the page holds: "The interest rates, yield curve and funding-market numbers behind this
   week's startup guidance, and each one's move since last time." */
export const metadata: Metadata = buildPageMetadata({
  /* Both inside a result line since 2026-11-26: the title ran 69 characters with the suffix,
     the description 199. */
  title: "Why this guidance? The rates and funding data behind it",
  description:
    "It's based on two scores, funding pressure and risk appetite, built from public rates and market data. See what moved this week, how each score is worked out and how current the data is.",
  path: "/signals",
  imageAlt: "Why this guidance? The evidence behind this week",
  imageParams: {
    template: "signals",
    title: SIGNALS_PAGE_QUESTION,
    subtitle: "The evidence behind this week's guidance.",
  },
});

export default async function SignalsPage({
  searchParams,
}: {
  searchParams?: Promise<SignalsPageSearchParams>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const model = await buildSignalsPageModel(resolvedSearchParams);
  const visibleRowKeys = new Set(model.changedSignalRows.map((row) => row.key));
  const rowHref = (key: RegimeSignalKey) => (visibleRowKeys.has(key) ? `#${key}` : `/signals#${key}`);

  return (
    <ReportShell
      model={{
        status: {
          statusLabel: model.statusLabel,
          regime: model.assessment.regime,
          recordDateLabel: model.recordDateLabel,
          fetchedAtLabel: model.fetchedAtLabel,
        },
        page: {
          /* The nav's question, and its answer first: the guidance follows two scores, and
             this is how they moved. */
          pageTitle: model.pageQuestion,
          pageSummary: model.pageAnswer,
          sectionLinks: model.sectionLinks,
          currentPath: "/signals",
        },
        trust: {
          trustStatusTone: model.trust.trustStatusTone,
          degradedSourceRows: model.degradedSourceRows,
          showOfflineBadge: model.isFallback && !model.historicalSelection,
          // No link, since it points at this page, and no months held: "What would make this
          // guidance wrong?" counts them for this distance and every other.
          strip: { ...model.trustStrip, baseRate: null },
        },
        // No closing "Open the plan" card (2026-10-09): Decide is a header tab.
        payloads: {
          structuredData: model.structuredData,
          historicalBanner: model.historicalSelection ? (
            <HistoricalBanner
              year={model.historicalSelection.year}
              month={model.historicalSelection.month}
              asOfLabel={formatDateUTC(model.historicalSelection.asOf)}
              liveHref="/signals"
            />
          ) : null,
        },
      }}
    >
      <OperatorWorkflowRouteTracker />
      {/* Renders nothing on a first visit. Its links land on the rows of the
          changed-signals table below, whose ids are the signal keys — when
          the focus filter shows that row; otherwise on the unfiltered page,
          since a fragment for a row the filter removed lands nowhere. */}
      <ReturningVisitorDeltaStrip
        assessment={model.assessment}
        recordDate={model.treasury.record_date}
        impactLinks={[
          { label: regimeSignalLabel.tightness, href: rowHref("tightness"), metric: "tightness" },
          { label: regimeSignalLabel.riskAppetite, href: rowHref("riskAppetite"), metric: "riskAppetite" },
          { label: regimeSignalLabel.baseRate, href: rowHref("baseRate"), metric: "baseRate" },
        ]}
        openPanelHref="#what-changed"
      />
      {/* The sections, in the reader's order, as an array: the shell
          wraps each array entry in its own divided row. */}
      {signalsEvidenceSections({
        model,
        focusLabelByTab,
        searchParams: resolvedSearchParams,
      })}
    </ReportShell>
  );
}
