/**
 * Homepage route (`/`) — the canonical Whether Weekly Brief.
 * DO NOT add `export const runtime = "edge"` or convert the monthly regime history reader to async.
 * ALWAYS read `app/components/home/AGENTS.md` and run `bun run agent:brief -- app/page.tsx` before editing.
 */
import { Suspense } from "react";
import type { Metadata } from "next";
import { RouteLoadingShell } from "./components/routeLoadingShell";
import { buildHomeMetadata, type HomePageSearchParams } from "../lib/report/home/homeMetadata";
import { BriefArtifactScript } from "./components/briefArtifactScript";
import { deriveBriefCallFields } from "../lib/report/homeBrief/briefArtifactBuilder";
import { loadHomePageAssembly } from "../lib/report/home/homePageAssemblyLoader";
import { Shell } from "./components/Shell";
import { ActivationTracker } from "./components/activationTracker";
import { OperatorWorkflowRouteTracker } from "./components/operatorWorkflowRouteTracker";
import { CadenceCallCard } from "./components/CadenceCallCard";
import { formatMarginBand, formatMarginReading } from "../lib/report/wording/reportFormatting";
import { getMonthlyRegimeHistory, primeMonthlyRegimeHistoryForRead } from "../lib/summary/monthlyRegimeHistory";
import { withHomeQuestions } from "../lib/report/home/structuredData";
import { buildHomePageModel } from "./homePageModel";
import { HomeBriefLoadError } from "./components/home/HomeBriefLoadError";
import { HomeWeeklyCall } from "./components/home/HomeWeeklyCall";
import { RuleChartProvider } from "./components/home/RuleRegionsChart";
import { AskDecision } from "./components/home/AskDecision";
import { WeatherMapSection } from "./components/home/WeatherMapSection";
import { QuietWeekFold } from "./components/home/QuietWeekFold";
import { HomeWhatChanged } from "./components/home/HomeWhatChanged";
import { HomeWhyConditions } from "./components/home/HomeWhyConditions";
import { HomeWhatWouldChange } from "./components/home/HomeWhatWouldChange";
import { AreaDistances } from "./components/home/AreaDistances";
import { HomeHowUnusual } from "./components/home/HomeHowUnusual";
import { HomeAreaList } from "./components/home/HomeAreaList";
import { HomeCloseLinks } from "./components/home/HomeCloseLinks";
import { HomePageTail } from "./components/home/HomePageTail";

export const revalidate = 300;

export const generateMetadata = async ({
  searchParams,
}: {
  searchParams?: Promise<HomePageSearchParams>;
}): Promise<Metadata> => {
  const resolved = searchParams ? await searchParams : undefined;
  const data = await loadHomePageAssembly(resolved);
  return buildHomeMetadata(searchParams, data.reportData, { call: deriveBriefCallFields(data.homepage.weeklyDecisionCardModel, data.homepage.weeklyCall).headline.action, assessment: data.reportData.assessment });
};

export default function Page({
  searchParams,
}: {
  searchParams?: Promise<HomePageSearchParams>;
}) {
  /* Stream the route shell immediately inside a Suspense boundary while the
     dynamic request-bound island resolves `searchParams`, cookies, and the
     primed monthly regime history. */
  return (
    <Suspense fallback={<RouteLoadingShell currentPath="/" pageTitle="Weekly brief" />}>
      <ResolvedHomePage searchParams={searchParams} />
    </Suspense>
  );
}

async function ResolvedHomePage({
  searchParams,
}: {
  searchParams?: Promise<HomePageSearchParams>;
}) {
  const resolved = searchParams ? await searchParams : undefined;
  /* Start the assembly before waiting on the prime so the prime's KV read overlaps the
     report path's own reads; the loader awaits the same in-flight prime before it builds
     the forecast. */
  const assemblyPromise = loadHomePageAssembly(resolved);
  // PageContent awaits this promise and renders its failure; keep an early rejection
  // while the prime is awaited from surfacing as unhandled.
  void assemblyPromise.catch(() => undefined);
  /* Primed here, not left to the report read: that primes inside the home
     page's cached loader, which a cache hit skips, so a new isolate served
     from the cache drew the conditions trail from the bundled months alone. */
  await primeMonthlyRegimeHistoryForRead();
  const regimeHistory = getMonthlyRegimeHistory();

  /* PageContent mounts the Shell itself so the page's atmosphere is keyed to
     the week the hero states. */
  return <PageContent searchParams={resolved} regimeHistory={regimeHistory} assemblyPromise={assemblyPromise} />;
}

async function PageContent({
  searchParams,
  regimeHistory,
  assemblyPromise,
}: {
  searchParams?: HomePageSearchParams;
  regimeHistory: ReturnType<typeof getMonthlyRegimeHistory>;
  assemblyPromise?: ReturnType<typeof loadHomePageAssembly>;
}) {
  let data: Awaited<ReturnType<typeof loadHomePageAssembly>>;

  try {
    data = await (assemblyPromise ?? loadHomePageAssembly(searchParams));
  } catch {
    return (
      <Shell measure="wide">
        <HomeBriefLoadError />
      </Shell>
    );
  }

  const week = buildHomePageModel({ data, searchParams, regimeHistory });
  const {
    homepage, reportData, historicalSelection, regime, publicRegimeLabel, confidenceLabel, primaryCall,
    briefShareLines, signalDirection, areaStripModel, areaDecisions, areaGroups, basisDates,
    trustStripProps, quietWeek, cadenceCall, briefArtifact, ruleChart, markedUpQuestions,
  } = week;

  return (
    <Shell regime={regime} measure="wide">
      <BriefArtifactScript artifact={briefArtifact} />
      <ActivationTracker path="/" />
      {/* `/` was always one of the routes the tracker accepts and never mounted
          it, so a move from the brief to `/signals`, `/operate` or `/resolve`
          went unrecorded and read the same as closing the tab. */}
      <OperatorWorkflowRouteTracker />
      <div className="mx-auto weather-brief-measure space-y-4 sm:space-y-8">
        <div className="weather-brief-flow">
            <HomeWeeklyCall week={week} />

            {/* The selected horizon's guidance, under the call (2026-10-29): the
                weekly call leads at every horizon, so a longer horizon joins the
                brief as a band below it rather than taking the page's lead. The
                `?cadence=` link a reader shared still opens this card — it opens
                under this week's call. */}
            {cadenceCall ? <CadenceCallCard model={cadenceCall} /> : null}

            {/* The reading body takes the brief's full measure, the call's and the
                rail's (2026-12-02). It kept a narrower 72rem reading column while the
                sections were bare on the page ground; as paper sheets, a stack that
                stopped 12rem short of the call above it read as a different document.
                The prose inside still caps itself at 60–64ch, so the wider sheet buys
                the tables room, not longer lines. It keeps the call's left edge, so
                the page reads down one axis. */}
            <RuleChartProvider defaultArea={ruleChart.defaultArea} initialArea={ruleChart.initialArea} initialReading={ruleChart.initialReading} areas={ruleChart.areas.map((entry) => entry.area)} query={ruleChart.query}>
            <div className="weather-brief-flow w-full">
              {/* The reader's own decision, answered by the rules above it. */}
              {areaStripModel ? <AskDecision assessment={reportData.assessment} areas={areaStripModel.cells} decisions={areaDecisions} recordDate={reportData.treasury.record_date} /> : null}

              {/* The two scores as a place, open on the page: the year's path, and a point to drag. */}
              {ruleChart.map ? <WeatherMapSection {...ruleChart.map} /> : null}

              {/* The evidence, as one block right under the call (2026-12-08): what
                  changed, why these conditions, what would change them and the record.
                  It followed the areas' section and the settings, so the gauges and the
                  table that explain the call sat a long scroll from it. */}
              <QuietWeekFold
                quiet={quietWeek}
                regimeLabel={publicRegimeLabel}
                preview={ruleChart.quietWeekPreview}
              >
                <HomeWhatChanged week={week} />
                <HomeWhyConditions week={week} />
                <HomeWhatWouldChange week={week} />

                {/* How far each area is from changing, and how long earlier holds lasted. The rows
                    in the brief say where each stands and its line, so this is the rest. */}
                {areaStripModel ? <AreaDistances groups={areaGroups} dates={basisDates} /> : null}

                <HomeHowUnusual week={week} />
              </QuietWeekFold>

              {areaStripModel ? null : <HomeAreaList week={week} />}
              {historicalSelection ? null : <HomeCloseLinks week={week} />}
            </div>
            </RuleChartProvider>

        </div>
      </div>

      {/*
        * The assembled graph, not a second one built here.
        *
        * This tag used to hold a hand-rolled Article/Report node while
        * `buildHomeStructuredData()` — Organization, WebSite, CollectionPage,
        * Dataset, BreadcrumbList — was assembled on every request and
        * dropped, because nothing on this page read `reportShell.structuredData`.
        * So the site's only brand-entity anchors were missing from the one URL
        * search engines resolve them from, and the node that did ship carried
        * display-string dates and a `result` object using no schema.org term.
        *
        * `serializeJsonLd` rather than `JSON.stringify`: the payload interpolates
        * the headline and posture labels, and this was the only JSON-LD call site
        * in the repo that skipped the escaper written for exactly that.
        */}
      <HomePageTail
        structuredData={withHomeQuestions(homepage.reportShell.structuredData, markedUpQuestions)}
        call={primaryCall}
        direction={signalDirection}
        weatherWord={publicRegimeLabel}
        marginLabel={trustStripProps.margin ? formatMarginReading(trustStripProps.margin, regime) : formatMarginBand(confidenceLabel ?? "HIGH")}
        shareLines={briefShareLines}
      />
    </Shell>
  );
}
