import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildPageMetadata } from "../../../../lib/seo";
import { buildSignalScenarioStructuredData } from "../../../../lib/seo/pageStructuredData";
import { JsonLdScript } from "../../../components/jsonLdScript";
import { readProgrammaticPayload } from "../../../../lib/seo/programmaticPayloadBuilder";
import { shouldNoindexPayload } from "../../../../lib/seo/freshnessIndexation";
import type { SeoDecisionPayload } from "../../../../lib/report/signals/seoDecisionPayload";
import { publicDecisionLabels } from "../../../../lib/report/wording/reportFormatting";
import { pauseConditionOnly } from "../../../../lib/export/exportTerms";
import {
  DATA_CURRENCY_ACTION,
  DATA_CURRENCY_ACTION_HREF,
  buildDataCurrencyNotice,
} from "../../../../lib/report/signals/dataCurrencyNotice";
import { DECISION_CONTRACT_LABELS } from "../../../../lib/report/wording/reportCopy";
import { findSignalsCluster, signalScenarioTitle } from "../../clusterRoutes";
import { findDecisionScenario, signalScenarioRoutes } from "../../../seoRouteClusters";
import { findLeadAnswerForArea } from "../../../answers/decisionPages";
import { ContentMeasurementTracker } from "../../../components/contentMeasurementTracker";
import { ReportCta } from "../../../components/reportCta";
import { ContentPageShell } from "../../../components/ui/contentPageShell";
import { Breadcrumbs } from "../../../components/ui/breadcrumbs";
import { ActionLink } from "../../../components/ui/actionLink";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../../lib/navigation/breadcrumbs";
import { toRoute } from "../../../../lib/navigation/routeType";
import { compositeSignalScales } from "../../../../lib/report/wording/signalTranslations";
import { ruleMetricLabel } from "../../../../lib/report/decisions/boundedDecisionRules";

const signalScenarioIntentBySlug = {
  hiring: "cfo",
  "product-tempo": "vp-product",
  "capital-raising": "board",
  "burn-discipline": "cfo",
  "expansion-bets": "vp-product",
} as const;

const buildSignalDecisionBrief = ({
  pageTitle,
  payload,
}: {
  pageTitle: string;
  payload: SeoDecisionPayload;
}) =>
  [
    pageTitle,
    `${publicDecisionLabels.call}: ${payload.currentCall}`,
    `${DECISION_CONTRACT_LABELS.action.actionNow}: ${payload.immediateAction}`,
    `${DECISION_CONTRACT_LABELS.threshold.pauseIf}: ${pauseConditionOnly(payload.triggerThreshold)}`,
    `${DECISION_CONTRACT_LABELS.reversal.resumeWhen}: ${payload.reversalCondition}`,
    ...(payload.holdLimit ? [payload.holdLimit] : []),
    `Freshness: ${payload.freshness}`,
    `Trust: ${payload.trustSummary}`,
    `Citation: ${payload.citationMeta}`,
    "",
    "Evidence",
    ...payload.evidence.map((item) => `- ${item.title}: ${item.summary} (${item.confidenceLabel})`),
  ].join("\n");

type Params = { cluster: string; "decision-scenario": string };

export const dynamicParams = true;
/* Payloads regenerate weekly; the tag invalidation covers a new read. */
export const revalidate = 3600;

export function generateStaticParams() {
  return signalScenarioRoutes.map((route) => ({ cluster: route.signalSlug, "decision-scenario": route.decisionScenario }));
}


export const buildSignalDecisionScenarioMetadata = ({
  cluster,
  decisionScenario,
  signalName,
  signalSummary,
  scenarioTitle,
  payload,
}: {
  cluster: string;
  decisionScenario: string;
  /** The signal mid-sentence (`name` in clusterRoutes.ts). */
  signalName: string;
  signalSummary: string;
  scenarioTitle: string;
  payload?: Pick<SeoDecisionPayload, "currentCall" | "immediateAction" | "degraded" | "noindex" | "noindexReasons">;
}) => {
  const title = signalScenarioTitle(signalName, scenarioTitle);
  const metadata = buildPageMetadata({
    title,
    /*
     * Distinct on both axes, which is what these 15 URLs vary along, and fixed.
     *
     * `${currentCall} Action: ${immediateAction}` was a function of the decision
     * scenario alone, so the same scenario under all three signals shipped one
     * description, and it changed every week. Leading with the signal's own
     * summary varies it by watch and naming the scenario varies it by scenario.
     * The live action used to trail it; that belongs on the page, where it is
     * dated, not in a snippet a crawler caches.
     */
    // The scenario leads, so the five pages under one watch differ in their
    // first words, and the snippet fits: the old tail ("What it means for …
    // decisions, and the line where conditions change.") ran the curve watch's
    // pages to 191 characters and printed "new bets decisions".
    description: `For ${scenarioTitle.toLowerCase()}: ${signalSummary.charAt(0).toLowerCase()}${signalSummary.slice(1)}`,
    path: `/signals/${cluster}/${decisionScenario}`,
    imageAlt: title,
    /* This week's action for this decision on the card, as the answer cards
       carry theirs — only from a current, publishable payload, so a card that
       platforms cache never advertises a stale call. */
    imageParams: {
      template: "signals",
      eyebrow: "Why this guidance?",
      ...(payload?.immediateAction && !shouldNoindexPayload(payload)
        ? { panelLabel: "This week", panelTitle: payload.immediateAction, panelBody: payload.currentCall }
        : {}),
    },
  });

  if (shouldNoindexPayload(payload)) {
    metadata.robots = { index: false, follow: true };
  }

  return metadata;
};

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { cluster, "decision-scenario": decisionScenario } = await params;
  const signal = findSignalsCluster(cluster);
  const scenario = findDecisionScenario(decisionScenario);

  if (!signal || !scenario) return {};

  const payloadRecord = await readProgrammaticPayload(`/signals/${cluster}/${decisionScenario}`).catch(() => undefined);

  return buildSignalDecisionScenarioMetadata({
    cluster,
    decisionScenario,
    signalName: signal.name,
    signalSummary: signal.summary,
    scenarioTitle: scenario.title,
    payload: payloadRecord?.payload,
  });
}

export default async function SignalDecisionScenarioPage({ params }: { params: Promise<Params> }) {
  const { cluster, "decision-scenario": decisionScenario } = await params;
  const signal = findSignalsCluster(cluster);
  const scenario = findDecisionScenario(decisionScenario);
  if (!signal || !scenario) notFound();

  const pagePath = `/signals/${cluster}/${decisionScenario}`;
  const payloadRecord = await readProgrammaticPayload(`/signals/${cluster}/${decisionScenario}`);
  const payload = payloadRecord.payload;
  const leadAnswer = findLeadAnswerForArea(scenario.slug);
  const contentIntent =
    signalScenarioIntentBySlug[decisionScenario as keyof typeof signalScenarioIntentBySlug] ?? "board";
  const pageTitle = signalScenarioTitle(signal.name, scenario.title);
  const copyText = buildSignalDecisionBrief({ pageTitle, payload });
  /* The indexation decision is not the reader's to act on; the age of the reading is. */
  const dataCurrency = buildDataCurrencyNotice(payload.noindexReasons);

  return (
    <ContentPageShell
      data-content-measurement-root={pagePath}
    >
      <ContentMeasurementTracker pagePath={pagePath} cluster="authority" intent={contentIntent} />
      <JsonLdScript
        data={buildSignalScenarioStructuredData({
          slug: cluster,
          signalTitle: signal.title,
          area: scenario.slug,
          name: pageTitle,
          description: signal.summary,
          dateModifiedIso: payloadRecord.snapshot.fetchedAtIso,
        })}
      />
      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(toRoute(`/signals/${cluster}/${scenario.slug}`), [
            { name: signal.title, path: toRoute(`/signals/${cluster}`) },
            { name: scenario.title, path: toRoute(`/signals/${cluster}/${scenario.slug}`) },
          ]),
        )}
      />
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h1 className="text-fluid-2xl font-semibold text-slate-100">{pageTitle}</h1>
        <p className="text-sm text-slate-300">{signal.summary}</p>
        {/* A fact about the reading, not a control. A "Freshness" entry beside it
            printed the check time the trust line already carries in brackets. */}
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          <div className="flex gap-1.5">
            <dt className="text-slate-500">Trust</dt>
            <dd className="font-medium text-slate-200">{payload.trustSummary}</dd>
          </div>
        </dl>
        {dataCurrency ? (
          <p className="weather-caveat-band weather-caveat-mark px-4 py-3 text-xs">
            {dataCurrency.summary} {DATA_CURRENCY_ACTION}{" "}
            <Link href={DATA_CURRENCY_ACTION_HREF} className="underline decoration-slate-600 underline-offset-4">
              Source dates
            </Link>
          </p>
        ) : null}
      </section>
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">This week&apos;s guidance</h2>
        <ul className="space-y-2 text-sm text-slate-200">
          <li>• <span className="font-semibold text-slate-100">{publicDecisionLabels.call}:</span> {payload.currentCall}</li>
          <li>• <span className="font-semibold text-slate-100">{publicDecisionLabels.action}:</span> {payload.immediateAction}</li>
          <li>• <span className="font-semibold text-slate-100">{publicDecisionLabels.threshold}:</span> {pauseConditionOnly(payload.triggerThreshold)}</li>
          <li>• <span className="font-semibold text-slate-100">{publicDecisionLabels.reversal}:</span> {payload.reversalCondition}</li>
          {payload.holdLimit ? <li>• {payload.holdLimit}</li> : null}
        </ul>
        {/* These lines are stated in score points, on a page most readers reach cold
            from a search result. The scale is printed here rather than behind a link,
            because a reader who has to leave to decode "above 76" never comes back to
            the call. Both scales, since a pause line can name either score. */}
        <dl className="space-y-0.5 text-fluid-nano text-slate-400">
          {(["tightness", "riskAppetite"] as const).map((key) => (
            <div key={key} className="flex flex-wrap gap-x-1.5">
              <dt>{ruleMetricLabel[key]}, out of 100:</dt>
              <dd>{compositeSignalScales[key].directionLabel}</dd>
            </div>
          ))}
        </dl>
        {/* The copy and the two places worth going next, under the guidance they
            act on. They were a "Copy this decision brief" section of one button
            and a "Where to go next" row of five; the signal's own page is the
            breadcrumb's, and the CEO guide and the plan are a tab away under
            Guides and Plan (2026-11-11). Each link is named for where it goes,
            as a screen reader's link list reads it. */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
          <ReportCta
            href={pagePath}
            label="Copy decision brief"
            copyText={copyText}
            copyTarget="Decision brief"
            telemetryEvent={{
              pagePath,
              cluster: "authority",
              intent: contentIntent,
              ctaId: "copy_signal_brief",
            }}
            className="weather-button-primary inline-flex items-center justify-center px-4 py-2 text-xs font-semibold"
          />
          <ActionLink href="/" variant="inline">This week&apos;s full brief</ActionLink>
          {leadAnswer ? (
            <ActionLink href={`/answers/${leadAnswer.slug}`} variant="inline">{leadAnswer.title}</ActionLink>
          ) : null}
        </div>
      </section>
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Trust and evidence</h2>
        <p className="text-sm text-slate-300">{payload.citationMeta}</p>
        <div className="weather-grid gap-3 [--col-min:13rem]">
          {payload.evidence.map((item) => (
            <article key={item.title} className="rounded-lg border border-[color:var(--border-default)] bg-[color:var(--bg-nested)] px-4 py-4">
              <p className="type-eyebrow">{item.confidenceLabel}</p>
              <p className="mt-2 text-sm font-semibold text-slate-100">{item.title}</p>
              <p className="mt-2 text-sm text-slate-300">{item.summary}</p>
            </article>
          ))}
        </div>
      </section>
    </ContentPageShell>
  );
}
