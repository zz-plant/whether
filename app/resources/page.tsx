import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { buildPageMetadata } from "../../lib/seo";
import { buildHubStructuredData } from "../../lib/seo/pageStructuredData";
import { buildResourceHubEntries } from "../../lib/resourceHub";
import { resourceSupportingPages } from "../../lib/resourcesContent";
import { PageShell } from "../components/pageShell";
import { SectionTabs } from "../components/sectionTabs";
import { ActionLink } from "../components/ui/actionLink";
import type { Route } from "../../lib/navigation/routeType";
import { loadWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import { buildHomeAreaRows, describePauseLineCount } from "../../lib/report/home/homeSectionModel";
import { describeAnswerStanding } from "../../lib/report/decisions/answerStanding";
import { decisionAreaLabel, decisionAreaOrder } from "../../lib/report/decisions/boundedDecisionRules";
import { getRegimePublicLabel } from "../../lib/regimePresentation";
import { situationUseCaseDefinitions, toolkitDefinitions } from "../../lib/decisionDomainCatalog";
import { featuredAnswerPages } from "../answers/selectors";
import { stakeholderGuides } from "../guides/stakeholderGuides";
import { stageGuides } from "../guides/stageGuides";
import { AnswerStandingStamp } from "./components/answerStandingStamp";
import { AreaIcon } from "../components/ui/conceptIcons";
import {
  buildGuidedTranslationHref,
  GuidedTranslationPanels,
  type GuidedTranslationSearchParams,
} from "./components/guidedTranslationPanels";
import { ToolkitLibraryPanels } from "./components/toolkitLibraryPanels";
import { OperatorWorkflowRouteTracker } from "../components/operatorWorkflowRouteTracker";
import { AskWhether } from "../components/agent/AskWhether";
import { Fold } from "../components/ui/fold";
import { UrlDetails } from "../components/ui/urlDetails";
import { isDisclosureOpenInParams } from "../components/ui/disclosureUrlState";

/* Sentence case and inside a result line with the suffix (2026-11-26); it read "Startup
   Decision Guides: Hiring, Fundraising, Runway and Spending". */
const title = "Startup guides: hiring, fundraising, runway, spending";
const description =
  "Guides to the decisions startup leaders ask about most: when to hire, when to raise, how much runway to keep, and what to cut when money gets expensive.";

export const metadata: Metadata = buildPageMetadata({
  title,
  description,
  path: "/resources",
  imageAlt: "Whether guides",
});

/** Typed route for a direct-answer page; the dynamic segment is `[slug]`. */
const answerPageHref = (slug: string): Route => `/answers/${slug}`;

const ROW_CLASS = "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3 hover:bg-[color:var(--bg-nested-light)]";

/*
 * Guides: the answers and the long-form guides for each decision area, the
 * frameworks behind them, and the tools that sit outside the five areas.
 *
 * Until 2026-10-08 these were three places. The eleven direct answers (fourteen since the runway, downturn-prep and first-sales pages joined) were the
 * body of /resolve, the guides were this page, and neither had a header tab —
 * both were reachable only from Plan or Resolve. The answers keep this week's
 * standing beside each question, as /resolve printed it, so the page states the
 * current posture before the click. The browse-by-role, stage, situation and
 * toolkit paths sit at the foot under "Worksheets": they answer questions the
 * product's promise (hiring, roadmap, fundraising, spending, new bets) does not.
 */
export default async function ResourcesHubPage({
  searchParams,
}: {
  searchParams?: Promise<GuidedTranslationSearchParams & { toolkitQuery?: string; ask?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const entries = buildResourceHubEntries();
  const frameworks = entries.filter((entry) => entry.kind !== "article");
  const articles = entries.filter((entry) => entry.kind === "article");
  const templates = [
    resourceSupportingPages.capitalPostureTemplate,
    resourceSupportingPages.reversalTriggerChecklist,
    resourceSupportingPages.quarterlyCapitalPostureMemoExample,
    resourceSupportingPages.decisionShieldOverview,
  ];

  const { reportData, snapshot } = await loadWeeklyBriefSnapshot(undefined, { route: "/resources" });
  const { weeklyDecisionCardModel } = snapshot;
  /* Each answer's standing this week, from the area rows the homepage's "What
     are you deciding?" choices print, fed the way app/homePageAreas.ts feeds them. No
     reader calibration: the answer page a row opens reads the published lines
     too, so the row and the page it leads to say the same thing. */
  const { currentScores } = weeklyDecisionCardModel.diagnostics;
  const areaRows = buildHomeAreaRows({
    actionStripItems: weeklyDecisionCardModel.decision.actionStripItems,
    decisionRules: weeklyDecisionCardModel.decision.decisionRules ?? [],
    movement: weeklyDecisionCardModel.decision.decisionMovement,
    scores: { tightness: currentScores.tightness, riskAppetite: currentScores.riskAppetite },
  });
  const pauseLineCount = describePauseLineCount(areaRows);
  const regime = reportData.assessment.regime;
  const conditionsLabel = getRegimePublicLabel(regime);

  /* One group per area, in the order every surface lists the five. An answer
     files under the area it argues first (`findLeadAnswerForArea` reads it the
     same way); a guide under the area it is about. */
  const areaGroups = decisionAreaOrder
    .map((area) => ({
      area,
      answers: featuredAnswerPages.filter((page) => page.mappedDecisionAreas[0] === area),
      guides: articles.filter((entry) => entry.decisionArea === area),
    }))
    .filter((group) => group.answers.length > 0 || group.guides.length > 0);

  /* A team or stage choice opens the browse controls it came from. A toolkit
     query does not: its results draw beside the worksheet list, outside them. */
  const hasSelection = Boolean(
    resolvedSearchParams?.stakeholder
    || resolvedSearchParams?.stage
    || resolvedSearchParams?.library,
  );

  return (
    <PageShell
      backdropVariant="hub"
      structuredData={buildHubStructuredData({
        path: "/resources",
        name: title,
        description,
        /* What this page renders, in its order: the answers and guides by area, then the frameworks. */
        items: [
          ...areaGroups.flatMap((group) => [
            ...group.answers.map((page) => ({ path: answerPageHref(page.slug), name: page.title })),
            ...group.guides.map((entry) => ({ path: entry.href, name: entry.title })),
          ]),
          ...frameworks.map((entry) => ({ path: entry.href, name: entry.title })),
        ],
      })}
    >
      <OperatorWorkflowRouteTracker />
      {/* The group's tabs, as on every grouped working page: Guides has three pages
          since Roles and Companies joined it (2026-11-06), so its trail gave way to them. */}
      <SectionTabs currentPath="/resources" />
      {/* No inline padding of its own: the tabs above start on the shell's edge, and the
          title and the lists under them start there too. With `px-5` the page sat 20px
          right of its own tabs from `sm` up. */}
      <article className="weather-panel space-y-8 px-0 py-5">
        {/* No emblem: the "Governance Pillars" glyph beside the title was
            decoration from when the page was "Governance resources", and the
            only image on the page said nothing about guides (2026-10-09). */}
        <section id="answers" aria-labelledby="resources-answers-heading" className="space-y-4">
          <h1 id="resources-answers-heading" className="text-fluid-2xl font-semibold text-slate-100">Guides</h1>
          {pauseLineCount ? (
            <p data-pause-line-count className="text-fluid-sm font-medium text-slate-200">{pauseLineCount}</p>
          ) : null}

          <div className="@container weather-grid items-start gap-6 [--col-min:26rem] [--grid-max:2]">
          {areaGroups.map((group, index) => {
            /* The area's standing once, beside its name (2026-10-09). Every decision
               answer in a group argues that area first, so each of its rows printed
               the same stamp: "Pause line crossed" three times under Hiring. A row
               keeps a stamp only when it says something else, the conditions word
               on a climate answer. */
            const areaStanding = group.answers
              .map((page) => describeAnswerStanding({ page, areaRows, conditionsLabel }))
              .find((standing) => standing?.kind === "area");
            const spansFull = index === areaGroups.length - 1 && areaGroups.length % 2 === 1;
            const answerLabel = `${group.answers.length} ${group.answers.length === 1 ? "answer" : "answers"}${group.guides.length > 0 ? ` · ${group.guides.length} ${group.guides.length === 1 ? "guide" : "guides"}` : ""}`;
            return (
              <section key={group.area} id={`area-${group.area}`} aria-labelledby={`area-${group.area}-heading`} className={`weather-surface min-w-0 space-y-2 p-5 ${spansFull ? "@[52rem]:col-span-2" : ""}`.trim()}>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <h3 id={`area-${group.area}-heading`} className="flex items-center gap-1.5 text-sm font-semibold text-slate-200">
                    <AreaIcon area={group.area} />
                    {decisionAreaLabel(group.area)}
                  </h3>
                  {areaStanding ? <AnswerStandingStamp standing={areaStanding} regime={regime} className="" /> : null}
                </div>
                <UrlDetails
                  queryKey={`area-${group.area}`}
                  initialOpen={isDisclosureOpenInParams(resolvedSearchParams, `area-${group.area}`)}
                  className="weather-auto-chevron group"
                  summaryClassName="flex min-h-11 cursor-pointer list-none items-center gap-2 text-fluid-sm font-semibold text-sky-200 hover:text-slate-100"
                  summary={answerLabel}
                >
                <ul className={`${spansFull ? "@container weather-grid gap-x-8 [--col-min:22rem] [--grid-max:2] border-t border-[color:var(--border-default)]" : "@container divide-y divide-[color:var(--border-default)] border-y border-[color:var(--border-default)]"} mt-2`}>
                  {group.answers.map((page) => {
                    const answerStanding = describeAnswerStanding({ page, areaRows, conditionsLabel });
                    const standing = answerStanding?.kind === "conditions" ? answerStanding : undefined;
                    return (
                      /* `max-w-none`: the base layer holds a list item of prose to 60ch, and it
                         reads a row whose one child is a link as prose. The row then stopped at
                         60ch, and its rule with it, short of the group's rule above and the
                         list's below, with the chevron adrift in the column (2026-11-17). */
                      <li key={page.slug} className={`max-w-none ${spansFull ? "border-b border-[color:var(--border-default)]" : ""}`.trim()}>
                        {/* The title is the anchor's own first child, not nested in a
                            wrapper, because that is what the underline rule in
                            decision-flow.css keys on: `a:has(p)` clears the inherited
                            underline and `a:has(p) > :first-child` puts it back on the
                            title alone. The week's standing sits under the title on a
                            phone and in a column of its own from `sm`. */}
                        <Link
                          href={answerPageHref(page.slug)}
                          className={`${ROW_CLASS} ${standing ? "@lg:grid-cols-[minmax(0,1fr)_auto_auto]" : ""}`}
                        >
                          <p className="col-start-1 row-start-1 text-sm font-semibold text-slate-100">{page.title}</p>
                          {standing ? (
                            <AnswerStandingStamp
                              standing={standing}
                              regime={regime}
                              className="col-start-1 row-start-2 justify-self-start @lg:col-start-2 @lg:row-span-2 @lg:row-start-1 @lg:justify-self-end"
                            />
                          ) : null}
                          <span
                            aria-hidden="true"
                            className={`col-start-2 row-start-1 shrink-0 text-slate-500 ${
                              standing ? "row-span-3 @lg:col-start-3 @lg:row-span-2" : "row-span-2"
                            }`}
                          >
                            ›
                          </span>
                          <p className={`col-start-1 text-xs text-slate-400 ${standing ? "row-start-3 @lg:row-start-2" : "row-start-2"}`}>
                            {page.shortAnswer}
                          </p>
                        </Link>
                      </li>
                    );
                  })}
                  {group.guides.map((entry) => (
                    <li key={entry.href} className={`max-w-none ${spansFull ? "border-b border-[color:var(--border-default)]" : ""}`.trim()}>
                      <Link href={entry.href} className={ROW_CLASS}>
                        <p className="col-start-1 row-start-1 text-sm font-semibold text-slate-100">{entry.title}</p>
                        <span aria-hidden="true" className="col-start-2 row-span-2 row-start-1 shrink-0 text-slate-500">›</span>
                        <p className="col-start-1 row-start-2 text-xs text-slate-400">{entry.description}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
                </UrlDetails>
              </section>
            );
          })}
          </div>

          {/* Two references the answers lean on, linked under the list they serve. Stacked
              on a phone, the second reaches up only across the gap (`--weather-hit-up`). */}
          <nav aria-label="Context for these answers" className="flex flex-wrap items-center gap-x-5 gap-y-2 [--weather-hit-up:8px]">
            <ActionLink href="/operate/financial#saas-multiples" variant="inline">SaaS valuation multiples</ActionLink>
          </nav>
        </section>

        <AskWhether initialQuestion={resolvedSearchParams?.ask} />

        <section aria-labelledby="resources-pillars-heading" className="space-y-3">
          <h2 id="resources-pillars-heading" className="type-section">Planning and decision frameworks</h2>
          <ul className="weather-grid gap-3 [--grid-max:2]">
            {frameworks.map((entry) => (
              <li key={entry.href} className="max-w-none">
                <Link href={entry.href} className="weather-surface block space-y-1 px-4 py-4 text-sm text-slate-100 hover:border-sky-500/50">
                  <p className="font-semibold">{entry.title}</p>
                  <p className="text-fluid-sm text-slate-400">{entry.description}</p>
                </Link>
              </li>
            ))}
          </ul>
          {/* The four templates the plan page listed under "Resource templates and
              guides" until 2026-10-08; that block repeated this page. */}
          <div className="flex flex-wrap gap-2">
            {templates.map((resource) => (
              <ActionLink key={resource.path} href={resource.path} variant="pill">
                {resource.title}
              </ActionLink>
            ))}
          </div>
        </section>

        {/* Moved down from /resolve, where they sat beside the direct answers.
            Help by role and by situation ("Measure PMF", "Pricing Change",
            "AI Claims") answer questions outside the five areas; their pages
            keep their addresses. Open when a link arrives with a selection. */}
        <section id="more-tools" aria-labelledby="resources-more-tools-heading" className="space-y-3">
          <h2 id="resources-more-tools-heading" className="type-section">Worksheets</h2>
          {/* The role and company pages are Guides' own tabs since 2026-11-06, at the
              top of this page; the two links that stood here were the one way in. */}
          {/* The worksheets by name, outside the fold (2026-10-27). They were
              listed only inside the closed disclosure below, so a reader who
              did not open it never learned the site had them. Since 2026-11-11
              this line is the one list of them: the disclosure's "Recommended
              tools" cards listed the same worksheets again, so the panel now
              draws only when a search sends a query (`?toolkitQuery=`). */}
          <div id="toolkit-library" className="space-y-3">
            <p className="max-w-none text-sm text-slate-300">
              Worksheets for a single decision:{" "}
              {toolkitDefinitions.map((toolkit, index) => (
                <Fragment key={toolkit.slug}>
                  {index > 0 ? <span aria-hidden="true"> · </span> : null}
                  <Link href={`/resources?toolkitQuery=${encodeURIComponent(toolkit.slug)}#toolkit-library`} className="text-[var(--accent-action)] underline underline-offset-4">
                    {toolkit.title.replace(/ toolkit$/i, "")}
                  </Link>
                </Fragment>
              ))}
            </p>
            <ToolkitLibraryPanels query={resolvedSearchParams?.toolkitQuery} />
          </div>
          <GuidedTranslationPanels searchParams={resolvedSearchParams} />
          {/* No side inset (2026-11-10): the panel's default 24px put this row's title
              right of every heading on the page. Roles is a tab of this page, so the
              disclosure no longer sends a reader there twice (2026-11-11). */}
          <Fold className="weather-panel px-0 py-4" open={hasSelection} summaryClassName="select-none text-base font-semibold text-slate-100" summary="Browse by team, company stage or situation">
            <div className="mt-4">
              <section className="weather-switch gap-4 [--col-min:20rem]">
                <nav id="guided-translation" aria-labelledby="guided-translation-title" className="space-y-3">
                  <h3 id="guided-translation-title" className="text-sm type-eyebrow text-slate-300">By role and stage</h3>
                  <ul className="divide-y divide-[color:var(--border-default)] border-y border-[color:var(--border-default)]">
                    {stakeholderGuides.map((guide) => (
                      <li key={guide.slug} className="max-w-none">
                        <Link
                          href={buildGuidedTranslationHref({ stakeholder: guide.slug, stage: resolvedSearchParams?.stage })}
                          className="grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 hover:bg-[color:var(--bg-nested-light)]"
                        >
                          <p className="text-sm font-semibold text-slate-100">{guide.title}</p>
                          <span aria-hidden="true" className="row-span-2 shrink-0 text-slate-500">›</span>
                          <p className="text-xs text-slate-400">{guide.tagline}</p>
                        </Link>
                      </li>
                    ))}
                    {stageGuides.map((stage) => (
                      <li key={stage.slug} className="max-w-none">
                        <Link
                          href={buildGuidedTranslationHref({ stage: stage.slug, stakeholder: resolvedSearchParams?.stakeholder })}
                          className="grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 hover:bg-[color:var(--bg-nested-light)]"
                        >
                          <p className="text-sm font-semibold text-slate-100">{stage.title}</p>
                          <span aria-hidden="true" className="row-span-2 shrink-0 text-slate-500">›</span>
                          <p className="text-xs text-slate-400">{stage.primaryValue}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
                <div className="space-y-3">
                  <h3 className="text-sm type-eyebrow text-slate-300">Help by situation</h3>
                  <div className="flex flex-wrap gap-2">
                    {situationUseCaseDefinitions.map((situation) => (
                      <Link key={situation.slug} href={`/resources?toolkitQuery=${encodeURIComponent(situation.title)}#toolkit-library`} className="weather-hub-chip">
                        {situation.title}
                      </Link>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </Fold>
        </section>
      </article>
    </PageShell>
  );
}
