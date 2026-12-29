import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { buildPageMetadata, withUpdatedMarker } from "../../../lib/seo";
import {
  findDecisionPage,
  highValueAnswerStaticParams,
  highValueStaticAnswerSlugs,
  isRetiredAnswerSlug,
} from "../decisionPages";
import { DecisionAnswerPageContent } from "../decisionAnswerPageContent";
import { buildSeoDecisionPayload } from "../../../lib/report/signals/seoDecisionPayload";
import { loadWeeklyBriefSnapshot } from "../../../lib/report/brief/weeklyBriefSnapshot";
import { isIndexableAnswerSlug, noindexRobots } from "../../../lib/seo/indexationPolicy";
import type { RegimeKey } from "../../../lib/regimeEngine";

type DecisionPageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamicParams = true;
/* The reading refreshes daily and the call weekly; `revalidateTag("report-data")`
   invalidates on ingest, so this timer is only a fallback. Fifteen minutes was
   96 renders a day for data that changes once. */
export const revalidate = 3600;

export function generateStaticParams() {
  return highValueAnswerStaticParams;
}

export const buildDecisionAnswerMetadata = ({
  title,
  slug,
  payload,
  shortAnswer,
  searchDescription,
  readingDateIso,
  regime,
}: {
  title: string;
  slug: string;
  payload: ReturnType<typeof buildSeoDecisionPayload>;
  /** The page's own one-line answer. See the description note below. */
  shortAnswer?: string;
  /** The page's own line for a search result, where it has one; `shortAnswer` otherwise. */
  searchDescription?: string;
  /** The date of the reading the page's call comes from; the title's "(updated …)" month. */
  readingDateIso?: string;
  /** The week's condition, for the card's sky. A degraded reading names none. */
  regime?: RegimeKey;
}): Metadata => {
  /*
   * The page's own answer, and nothing that moves week to week.
   *
   * The description was `${currentCall} Action: ${immediateAction}` — both drawn
   * from the live posture filtered by the page's decision areas, so any two
   * pages leading with the same area shipped byte-identical snippets. "Should
   * startups hire engineers right now?" and "Should we expand sales headcount
   * now?" were indistinguishable in results, while each page's hand-written
   * `shortAnswer` — the one field that differs — never reached the SERP at all.
   * A later revision led with `shortAnswer` and kept the live action as a tail,
   * which still rewrote the snippet every week; the live call belongs on the
   * page and in the social card, not in a description a crawler caches.
   */
  const metadata = buildPageMetadata({
    title: withUpdatedMarker(title, readingDateIso),
    description: searchDescription ?? shortAnswer ?? `${payload.currentCall} Action: ${payload.immediateAction}`,
    path: `/answers/${slug}`,
    imageAlt: title,
    /*
     * The answers template, not the shared `solutions` lens. That lens draws a
     * fixed right-hand panel — "SOLUTIONS LENS / Decision support / Turn
     * climate calls into role-based operating guardrails" — so every answer
     * page unfurled with the same three lines and neither the question nor the
     * week's call reached the card. Here the question leads, the page's own
     * short answer sits under it, and the panel carries the live call and
     * action.
     */
    imageParams: {
      template: "answers",
      title,
      subtitle: shortAnswer ?? payload.currentCall,
      call: payload.currentCall,
      action: payload.immediateAction,
      ...(regime && !payload.degraded ? { regime } : {}),
    },
  });

  if (payload.noindex || !isIndexableAnswerSlug(slug)) {
    metadata.robots = {
      ...noindexRobots,
    };
  }

  return metadata;
};

export async function generateMetadata({ params }: DecisionPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (isRetiredAnswerSlug(slug)) {
    return {
      ...buildPageMetadata({
        title: "Operator answer moved",
        description: "This answer was retired. Current answers are on Guides.",
        path: "/resources",
        imageAlt: "Whether: operator answer moved",
        imageParams: { template: "solutions", title: "Operator answer moved" },
      }),
      robots: {
        ...noindexRobots,
      },
    };
  }
  const page = findDecisionPage(slug);
  if (!page) {
    return buildPageMetadata({
      title: "Operator decision answer",
      description: "Answers to the hiring, spending and fundraising questions startup leaders ask.",
      path: "/answers",
      imageAlt: "Whether operator answer",
      imageParams: { template: "solutions", title: "Operator decision answer" },
    });
  }

  const route = highValueStaticAnswerSlugs.includes(slug) ? "/answers/[slug]" : "/answers/[slug]:isr";
  const { reportData, degraded, snapshot } = await loadWeeklyBriefSnapshot(undefined, { route });
  const homeBriefModel = snapshot.homeBriefModel;
  const mappedRules = homeBriefModel.decisionRules.filter((rule) => page.mappedDecisionAreas.includes(rule.area));
  const payload = buildSeoDecisionPayload({
    assessment: reportData.assessment,
    mappedRules,
    mappedDecisionAreas: page.mappedDecisionAreas,
    fallbackCurrentCall: page.shortAnswer,
    fallbackImmediateAction: page.directAnswer,
    reportEvidenceItems: reportData.reportEvidenceItems,
    freshnessLabel: reportData.fetchedAtLabel,
    recordDateLabel: reportData.recordDateLabel,
    confidenceLabel: homeBriefModel.confidenceLabel,
    transitionWatch: homeBriefModel.transitionWatch,
    isFallbackSnapshot: degraded,
    provenanceStatusLabel: reportData.treasuryProvenance?.statusLabel,
    fetchedAtIso: reportData.treasury.fetched_at,
    recordDateIso: reportData.treasury.record_date,
    pageKey: `/answers/${page.slug}`,
    provenanceLinks: [reportData.treasury.source, reportData.macroSeries[0]?.sourceUrl].filter((link): link is string => Boolean(link)),
  });

  return buildDecisionAnswerMetadata({
    title: page.title,
    slug: page.slug,
    payload,
    shortAnswer: page.shortAnswer,
    searchDescription: page.searchDescription,
    readingDateIso: reportData.treasury.record_date,
    regime: reportData.assessment.regime,
  });
}

export default async function DecisionAnswerPage({ params }: DecisionPageProps) {
  const { slug } = await params;
  if (isRetiredAnswerSlug(slug)) {
    permanentRedirect("/resources#answers");
  }

  return <DecisionAnswerPageContent slug={slug} route={highValueStaticAnswerSlugs.includes(slug) ? "/answers/[slug]" : "/answers/[slug]:isr"} />;
}
