import { ScreenshotCaption } from "../components/screenshotCaption";
import Link from "next/link";
import { Tag } from "../components/ui/tag";
import { HistoricalTrendChart } from "../components/historicalTrendChart";
import { UrlDetails } from "../components/ui/urlDetails";
import { isDisclosureOpenInParams } from "../components/ui/disclosureUrlState";
import { RegimePhaseMap } from "../components/history/RegimePhaseMap";
import { ConditionsByYear } from "../components/history/conditionsByYear";
import { PublishedWeeks } from "../components/history/publishedWeeks";
import { MONTH_END_RECORD_CSV_PATH } from "../../lib/report/history/monthEndRecordPaths";
import { siteUrl } from "../../lib/siteUrl";
import { DecisionReplayPanel } from "./decisionReplayPanel";
import { RecordPlateCanvas } from "./recordPlateCanvas";
import { countPublishedAgainstRecord, findRecordDifferences } from "../../lib/report/history/recordBand";
import { TrackRecordFacts, TrackRecordTable } from "../components/history/TrackRecord";
import { TrackRecordSection } from "../components/history/TrackRecordSection";
import { CHANGES_ANCHOR, CHANGES_QUERY_KEY, RecordAnswer } from "../components/history/recordAnswer";
import { ReportShell } from "../components/reportShell";
import { getTimeMachineRegimeSeries } from "../../lib/timeMachine/timeMachineCache";
import { buildPostureArchivePath, postureArchiveYears } from "../../lib/summary/postureArchiveYears";
import { buildPublishedBriefPath, getPublishedBriefs, listPublishedRecord, publishedBriefDisplay, publishedBriefWeekLabel } from "../../lib/report/brief/publishedBriefs";
import { buildHistoryStructuredData } from "../../lib/seo/pageStructuredData";
import { buildTrackRecord } from "../../lib/report/history/trackRecord";
import { buildRecordCalendar } from "../../lib/report/history/recordCalendar";
import { resolvePhaseSpan } from "../../lib/regimePhaseSpace";
import { formatDateUTC } from "../../lib/formatters";
import { getRegimePublicLabel } from "../../lib/regimePresentation";
import { ConditionWord } from "../components/ui/conceptIcons";
import { AdviceStudyTeaser } from "../components/history/AdviceStudyTeaser";
import { CalibrationStudy } from "../components/history/calibrationStudy";
import { buildRecentRecordQuestion, buildRecordChecks, describeTrackRecordAnswer } from "../components/history/historyQuestions";
import { BriefCoverArt } from "../components/briefCoverArt";
import { buildBriefCover } from "../../lib/report/brief/briefCover";
import { BriefWeekTime, BriefRunLabel } from "../components/history/briefWeekTime";
import { buildAdvanceWarningMarks, buildChangeAlignment } from "../../lib/report/history/advanceWarning";
import { loadPremiseTestBacktestModel } from "../../lib/research/premiseBacktestModel";
import { HistoryExplorer } from "./historyExplorer";
import type { Metadata } from "next";
import { buildPageMetadata } from "../../lib/seo";
import { regimeSignalLabel } from "../../lib/report/wording/signalTranslations";
import { RISK_APPETITE_REGIME_THRESHOLD, TIGHTNESS_REGIME_THRESHOLD } from "../../lib/regimeEngine";

/*
 * /history had no `metadata` export at all, so it inherited the root layout's
 * title, description and (until that was removed) its canonical — shipping the
 * homepage's three identity tags on the hub that 81 archive-period URLs hang
 * off, the largest single cluster in the sitemap.
 */
/* "Has it been right?" until 2026-12-02: in a tab or a result the "it" had nothing to refer
   to, and the page's heading and header tab say History. The section that answers the question
   still asks it. */
export const metadata: Metadata = buildPageMetadata({
  title: "Guidance history and track record since 1990",
  description:
    "Every weekly brief we've published, unedited, with what would have changed it. Funding conditions for every month since 1990, all scored with today's formula.",
  path: "/history",
  imageAlt: "Whether history and track record",
  imageParams: { template: "record", eyebrow: "History" },
});

type HistorySearchParams = {
  month?: string;
  year?: string;
  span?: string;
  explore?: string;
  months?: string;
  map?: string;
  years?: string;
  changes?: string;
  replay?: string;
};

/** "Sep and Oct 2026", or "Dec 2025 and Jan 2026" across a year's end. */
const formatMonthList = (months: readonly string[]) => {
  const parts = months.map((month) => {
    const date = new Date(`${month}-01T00:00:00Z`);
    return {
      month: date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      year: date.getUTCFullYear(),
    };
  });
  const firstYear = parts.at(0)?.year;
  const sameYear = parts.every((part) => part.year === firstYear);
  const labels = parts.map((part, index) => (sameYear && index < parts.length - 1 ? part.month : `${part.month} ${part.year}`));
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1) ?? ""}`;
};

const KEPT_PARAMS = ["month", "year", "span", "explore", "months", "map", "years", "changes", "replay"] as const;

/** A link back to this page that sets one parameter and keeps the rest: a reader who has a
 *  fold open and the year picker set should not lose either by pressing it. */
const buildHistoryHref = (params: HistorySearchParams | undefined, key: (typeof KEPT_PARAMS)[number], value: string, anchor: string) => {
  const query = new URLSearchParams();
  for (const kept of KEPT_PARAMS) {
    const current = params?.[kept];
    if (current) query.set(kept, current);
  }
  query.set(key, value);
  return `/history?${query.toString()}#${anchor}`;
};

/** The phase map's window rides in the URL. */
const buildSpanHref = (params: HistorySearchParams | undefined, span: string) =>
  buildHistoryHref(params, "span", span, "phase-map-heading");

export default async function HistoryPage({
  searchParams,
}: {
  searchParams?: Promise<HistorySearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const regimeSeries = getTimeMachineRegimeSeries();
  const statsSeries = getTimeMachineRegimeSeries(60);
  // The whole record, not a trailing window. "Months on record: 60" next to
  // "Record starts Aug 2021" beside a year strip that reached 2010 was three
  // answers to one question. The grading section below still reads 60 months.
  const fullSeries = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  /* Thirteen month-ends for a twelve-month move. Twelve read "Risk appetite
     fell 6 over 12 months to 56" across Sep 2025 to Aug 2026, which is eleven
     months; from Aug 2025 (66) it fell 10. */
  const tightnessTrend = regimeSeries.slice(-13).map((entry) => ({ date: entry.recordDate, value: entry.tightness }));
  const riskAppetiteTrend = regimeSeries.slice(-13).map((entry) => ({ date: entry.recordDate, value: entry.riskAppetite }));
  const publishedBriefs = getPublishedBriefs();
  const trackRecord = buildTrackRecord(fullSeries);
  const recordDifferences = findRecordDifferences(fullSeries, publishedBriefs);
  const recordCalendar = buildRecordCalendar(fullSeries);
  /* Each closed year's page, from the row that draws that year. */
  const archivePaths = new Map(postureArchiveYears.map((year) => [Number(year.slug), buildPostureArchivePath(year.slug)]));
  const archiveYearHref = (year: number) => archivePaths.get(year) ?? null;
  /* The two questions the record's sections ask, with the answers they print first: built once,
     for the headings, the marks and the markup. */
  const advanceWarnings = buildAdvanceWarningMarks(fullSeries);
  /* The same changes on one pair of axes, with the sentences that drawing bears out. */
  const changeAlignment = buildChangeAlignment(fullSeries);
  const recordQuestion = trackRecord ? describeTrackRecordAnswer(advanceWarnings, fullSeries[0]?.recordDate) : null;
  const recentQuestion = buildRecentRecordQuestion(statsSeries);
  const oldestBrief = publishedBriefs.reduce<(typeof publishedBriefs)[number] | undefined>(
    (oldest, brief) => (!oldest || brief.recordDate < oldest.recordDate ? brief : oldest),
    undefined,
  );
  const firstBriefWeek = oldestBrief ? publishedBriefWeekLabel(oldestBrief) : null;
  /* The other things a reader means by "right", each from the model the page draws lower down. */
  const recordChecks = buildRecordChecks({
    alignment: changeAlignment,
    premise: loadPremiseTestBacktestModel(),
    published: firstBriefWeek ? { ...countPublishedAgainstRecord(fullSeries, publishedBriefs), firstWeek: firstBriefWeek } : null,
    changesHref: buildHistoryHref(resolvedSearchParams, CHANGES_QUERY_KEY, "1", CHANGES_ANCHOR),
  });
  const phaseSpan = resolvePhaseSpan(resolvedSearchParams?.span);
  const phaseSeries = fullSeries.slice(-phaseSpan.months);
  /* The month strip ends at the last month-end, and its "held since" line was
     where a predicted-attention pass (2026-09-30) put the eye first, while every
     other route showed the week's call — Sunny here, Freezing there, with
     nothing saying why. The newest published week bridges the two, from the
     record rather than a live read, and only when it is newer than the strip. */
  const latestWeek = publishedBriefs.reduce<(typeof publishedBriefs)[number] | undefined>(
    (latest, brief) => (!latest || brief.recordDate > latest.recordDate ? brief : latest),
    undefined,
  );
  const weekAfterRecord =
    latestWeek && trackRecord && latestWeek.recordDate > trackRecord.latestRecordDate ? latestWeek : undefined;

  /* The answer first (2026-12-22): whether it has been right, with the last five years graded
     row by row under it, then what a reader checks it against, nearest to the claim first:
     what was published at the time, every month as scored today, the calibration study, how
     the scores work, and the lookup tables. Until then the page opened on the month grid and
     the briefs, and its own question sat third. The rail follows the page. */
  const historySectionLinks = [
    ...(publishedBriefs.length > 0 ? [{ href: "#published-briefs", label: "Published briefs" }] : []),
    ...(fullSeries.length > 0 ? [{ href: "#call-by-month", label: "Conditions by month" }] : []),
    { href: "#grading", label: "Grading & calibration" },
    { href: "#regime-map", label: "How the two scores set conditions" },
    ...(trackRecord ? [{ href: "#monthly-calls", label: "Monthly readings" }] : []),
    { href: "#past-decisions", label: "Your past decisions" },
  ];

  /*
   * The hub's markup: a CollectionPage over the regime-history Dataset, with an
   * ItemList naming the 82 archive periods and every published week that hang
   * off it. Until now the largest cluster in the sitemap had no declared parent.
   */
  const firstSeries = fullSeries[0];
  const lastSeries = fullSeries.at(-1);
  const coverage =
    firstSeries !== undefined && lastSeries !== undefined
      ? { from: firstSeries.recordDate, to: lastSeries.recordDate }
      : null;
  const structuredData = buildHistoryStructuredData({
    /* The year strip below is what this page links; the quarters are reachable
       from their parent year. Declaring them here would name URLs the rendered
       page does not contain. */
    periods: postureArchiveYears.map((year) => ({ slug: year.slug, title: year.title, kind: "year" as const })),
    publishedBriefs,
    coverage,
    questions: [recordQuestion, recentQuestion].filter((entry) => entry !== null),
  });

  return (
    <ReportShell
      model={{
        // The newest month the record actually covers. This was an empty string,
        // which rendered a dangling "As of" on the one page whose subject is dates.
        // The line describes the record, not the live brief: every other page
        // fills this slot from the live read, and with a "stable" tone this page
        // printed "Live" beside the archive's latest month — two different
        // current calls one click apart. The historical tone names what the
        // numbers are.
        status: {
          /* Qualified, because the status line is the largest type in the
             intro and the intro is what a phone screenshot of this page
             catches. A bare "Sunny" there, with "As of Aug 31" in small print
             beside it, reads as the current call on a week the brief may be
             calling something else. */
          statusLabel: trackRecord ? trackRecord.currentRegimeLabel : "Historical",
          statusPrefix: trackRecord ? "Latest archived month" : undefined,
          /* The word alone takes the archive's condition ink (2026-11-10); the
             page accent stays neutral, for the reason below. */
          statusRegime: trackRecord?.currentRegime,
          /* Deliberately no regime. This field is only the page accent — the hue
             the whole chrome, every section rule and the mobile outline draw in
             — and it is the site saying "this is the weather". Fed the month-end
             regime, /history rendered its entire chrome Sunny on a week the
             brief was calling Freezing, so the site changed its mind one click
             apart. The status line above still names the archive's own regime,
             which is the part that describes the numbers on the page; the accent
             is neutral, because this page is about every regime on record rather
             than one. */
          recordDateLabel: trackRecord ? formatDateUTC(trackRecord.latestRecordDate) : "",
          fetchedAtLabel: "",
        },
        /* "History", the group this page is the hub of (`navigationGroups`): the
           header tab, the sub-tab and the breadcrumb all name it so. */
        page: {
          pageTitle: "History",
          /* No summary (2026-12-22): the first section is the page's answer, and a sentence
             here pushed it down the first screen. What it said, that every brief records what
             would have changed the guidance and none has been edited, heads the briefs. */
          sectionLinks: historySectionLinks,
          currentPath: "/history",
        },
        trust: { trustStatusTone: "historical", degradedSourceRows: [] },
        chrome: { sidebarVariant: "full" },
        payloads: { structuredData },
      }}
    >
      {/* The record band above this page is redrawn denser here (docs/design/rebuild-covenant.md). */}
      <RecordPlateCanvas />

      {publishedBriefs.length > 0 ? (
        <section
          id="published-briefs"
          data-page-section="published-briefs"
          tabIndex={-1}
          aria-labelledby="published-briefs-heading"
          className="weather-panel space-y-4 px-5 max-sm:px-0 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
        >
          <div>
            <h2 id="published-briefs-heading" className="type-section">Published weekly briefs</h2>
            {/* Say what the archive holds, not what it aspires to. With one entry,
                "permanent, immutable calls cited in board documents" promised a
                record the page could not show. The count is the honest claim; the
                append-only rule is the guarantee worth stating. The readings go
                unnumbered (2026-10-09): their count and window are the track
                record's "Months on record" tile, and this line printed them a
                second time ("177 month-end readings, Jan 2012 to Sep 2026"). The count of
                briefs went too (2026-11-11): the record band above prints it, and the rows
                below list them. */}
            <p className="text-sm text-slate-300">
              Every brief includes what would have changed the guidance. We never edit one after it&rsquo;s published, and you can check that on its page.
            </p>
          </div>
          <PublishedWeeks briefs={publishedBriefs} />
          {/* Where the two records name different conditions for one month: both facts,
              beside the briefs they concern, and no cause (2026-11-10). The page showed
              Freezing stamps here and Cloudy on the band above with nothing between them. */}
          {recordDifferences.map((difference) => (
            <p key={`${difference.published}-${difference.recorded}`} className="weather-caveat-mark max-w-[60ch] text-sm leading-relaxed text-caveat-fg" data-record-difference>
              We called {formatMonthList(difference.months)}{" "}
              <ConditionWord regime={difference.published}>{getRegimePublicLabel(difference.published)}</ConditionWord> in {difference.briefs}{" "}
              {difference.briefs === 1 ? "brief" : "briefs"}. With today&rsquo;s formula, {difference.months.length === 1 ? "that month comes" : "those months come"} out{" "}
              <ConditionWord regime={difference.recorded}>{getRegimePublicLabel(difference.recorded)}</ConditionWord>. We&rsquo;ve left the {difference.briefs === 1 ? "brief" : "briefs"} as written.
            </p>
          ))}
          {/* A link card, not a pill coerced into one: the `pill` variant is a
              control, and it was carrying a border, a fill and a column layout
              it does not own. The title is the anchor's first paragraph, which
              is where decision-flow.css puts the one underline. */}
          {/* One card per run of the same guidance, each saying the week once and the
              conditions once (2026-10-27). A card printed "Freezing — week of Oct 6,
              2026", then "Oct 6, 2026", then a FREEZING stamp, and four weeks of the
              same two sentences took four cards. The run links its newest week and
              lists every week under it, since each still has its own page. */}
          {/* Ruled rows, not cards (2026-11-10): the week, the conditions as published,
              and the guidance, with each week of a run linked under it. The last row
              drops its hairline: the section's own divider sits 24px under it, and the
              two read as a double rule over Track record. */}
          {/* Between two runs, one line for the weeks with no brief (2026-11-11): no link and
              no tag, so it reads as the record's own note rather than a brief. */}
          <ul className="@container border-t border-[color:var(--border-default)]">
            {listPublishedRecord(publishedBriefs).map((row) => {
              if (row.kind === "unpublished") {
                return (
                  <li key={row.weeks.join()} data-unpublished-weeks={row.weeks.join(" ")} className="max-w-none border-b border-[color:var(--border-default)] py-3 last:border-b-0">
                    <p className="max-w-[64ch] text-fluid-sm leading-snug text-slate-400">{row.line}</p>
                  </li>
                );
              }
              const { run } = row;
              const [newest] = run;
              if (!newest) return null;
              return (
                <li key={newest.slug} data-frame-block="" className="max-w-none border-b border-[color:var(--border-default)] py-3 last:border-b-0">
                  {/* The week is the link; the conditions and the guidance are what it said. */}
                  <div className="grid gap-x-5 gap-y-1 @[40rem]:grid-cols-[12.5rem_6.5rem_minmax(0,1fr)] @[40rem]:items-baseline @[60rem]:grid-cols-[12.5rem_6.5rem_minmax(0,1fr)_18rem] @[60rem]:items-center">
                    <Link
                      href={buildPublishedBriefPath(newest.slug)}
                      className="weather-hit text-sm font-semibold tabular-nums text-slate-100 underline decoration-slate-600 underline-offset-4"
                    >
                      <BriefRunLabel run={run} />
                    </Link>
                    <Tag regime={newest.regime}>{getRegimePublicLabel(newest.regime)}</Tag>
                    <p className="max-w-[64ch] text-fluid-sm leading-snug text-slate-300">{newest.summary}</p>
                    {/* Every week of the run by its cover, which is drawn from that week's own record. */}
                    <p className="mt-2 flex max-w-none flex-wrap gap-4 @[40rem]:col-span-full @[60rem]:col-span-1 @[60rem]:mt-0" data-brief-run-weeks>
                      {run.map((brief) => (
                        <Link key={brief.slug} href={buildPublishedBriefPath(brief.slug)} className="brief-cover-link text-fluid-sm tabular-nums text-slate-400 hover:text-slate-200">
                          <span className="brief-cover" data-regime={brief.regime}>
                            <BriefCoverArt small cover={buildBriefCover(brief, publishedBriefs.filter((other) => other.recordDate < brief.recordDate))} />
                          </span>
                          <span className={run.length > 1 ? undefined : "sr-only"}>
                            <BriefWeekTime brief={brief}>{publishedBriefWeekLabel(brief).replace(/, \d{4}$/, "")}</BriefWeekTime>
                          </span>
                        </Link>
                      ))}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {fullSeries.length > 0 ? (
        <section
          id="call-by-month"
          data-page-section="call-by-month"
          tabIndex={-1}
          aria-labelledby="call-by-month-heading"
          className="weather-panel space-y-4 px-5 max-sm:px-0 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
        >
          <h2 id="call-by-month-heading" className="type-section">Conditions by month</h2>
          {weekAfterRecord ? (
            <p className="text-sm text-slate-300">
              Our latest brief, for the week of <BriefWeekTime brief={weekAfterRecord} />, was{" "}
              <ConditionWord regime={weekAfterRecord.regime} className="font-semibold">{publishedBriefDisplay(weekAfterRecord).conditions}</ConditionWord>.{" "}
              {/* Inline with vertical padding, not the 44px inline-flex box: on a
                  phone the box wrapped onto its own line and opened the paragraph
                  to twice its leading. */}
              <Link
                href={buildPublishedBriefPath(weekAfterRecord.slug)}
                className="weather-hit py-3 font-semibold text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200"
              >
                Read that week's brief
              </Link>
            </p>
          ) : null}
          {/* The months by calendar (2026-11-18): a row per year, a cell per month-end.
              It replaced the key above a missing strip (the band at the top of the page
              is that strip) and a line of one word per year, which hid every change
              inside a year; its key carries the count under each condition, and each
              row's year still opens that year's page. */}
          {recordCalendar ? (
            <ConditionsByYear
              calendar={recordCalendar}
              yearHref={archiveYearHref}
              visibleYears={10}
              olderYearsOpen={isDisclosureOpenInParams(resolvedSearchParams, "years")}
            />
          ) : null}
          <p className="max-w-prose text-sm text-slate-300">
            These months are scored with today&rsquo;s formula. They aren&rsquo;t what we said at the time or what any company did.
          </p>
          <TrackRecordFacts record={trackRecord} />
        </section>
      ) : null}

      {/* Statistical grading, five-year table, and calibration study folded behind one disclosure
          so /history leads with the record itself instead of 9,000px of repeated charts. */}
      <div id="grading" data-page-section="grading" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
        <UrlDetails
          queryKey="grading"
          initialOpen={isDisclosureOpenInParams(resolvedSearchParams, "grading") || isDisclosureOpenInParams(resolvedSearchParams, CHANGES_QUERY_KEY)}
          className="weather-auto-chevron weather-panel px-5 py-4"
          summaryClassName="cursor-pointer select-none text-fluid-sm font-medium text-slate-300"
          summary={<span>How it has done — grading and calibration</span>}
        >
          <div className="mt-4 space-y-6">
            {recordQuestion ? (
              <RecordAnswer
                question={recordQuestion}
                firstWeek={firstBriefWeek}
                warnings={advanceWarnings}
                alignment={changeAlignment}
                checks={recordChecks}
                changesOpen={isDisclosureOpenInParams(resolvedSearchParams, CHANGES_QUERY_KEY)}
              />
            ) : null}
            <TrackRecordSection
              series={statsSeries}
              history={fullSeries}
              recordChanges={trackRecord?.regimeChanges}
              question={recentQuestion}
            />
            <CalibrationStudy />
          </div>
        </UrlDetails>
      </div>

      <div id="regime-map" data-page-section="regime-map" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
        <RegimePhaseMap
          series={phaseSeries}
          activeSpan={phaseSpan.key}
          spanHref={(span) => buildSpanHref(resolvedSearchParams, span)}
          totalMonths={fullSeries.length}
          /* A window link sets `span`, and lands on a chart it just changed. */
          open={isDisclosureOpenInParams(resolvedSearchParams, "map") || Boolean(resolvedSearchParams?.span)}
        />
      </div>

      <div id="monthly-calls" data-page-section="monthly-calls" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
        <TrackRecordTable
          record={trackRecord}
          allMonthsOpen={isDisclosureOpenInParams(resolvedSearchParams, "months")}
        />
      </div>

      <div id="past-decisions" data-page-section="past-decisions" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
        <UrlDetails
          queryKey="replay"
          initialOpen={isDisclosureOpenInParams(resolvedSearchParams, "replay")}
          className="weather-auto-chevron weather-panel px-5 py-4"
          summaryClassName="cursor-pointer select-none text-fluid-sm font-medium text-slate-300"
          summary={<span>Check your past decisions against the record</span>}
        >
          <DecisionReplayPanel recordUrl={`${siteUrl}${MONTH_END_RECORD_CSV_PATH}`} />
        </UrlDetails>
      </div>

      <UrlDetails
        queryKey="explore"
        initialOpen={isDisclosureOpenInParams(resolvedSearchParams, "explore")}
        className="weather-auto-chevron weather-panel px-5 py-4"
        summaryClassName="cursor-pointer select-none text-fluid-sm font-medium text-slate-300"
        summary={<span>Explore past months and score trends</span>}
      >
        <div className="mt-4 space-y-5">
          {/* The whole record, not the trailing 24 months `regimeSeries` holds
              for the trend sparklines: the explorer offers every month back to
              2012, and handing it a shorter series left most of them selectable
              but unresolvable. */}
          <HistoryExplorer
            initialMonth={Number(resolvedSearchParams?.month) || 0}
            initialYear={Number(resolvedSearchParams?.year) || 0}
            regimeSeries={fullSeries}
          />
          <div className="weather-grid gap-6 [--col-min:18rem] [--grid-max:2]">
            <HistoricalTrendChart label={regimeSignalLabel.tightness} color="var(--color-semantic-tightening-border)" points={tightnessTrend} periodLabel="months" changeLine={TIGHTNESS_REGIME_THRESHOLD} />
            <HistoricalTrendChart label={regimeSignalLabel.riskAppetite} color="var(--color-semantic-easing-border)" points={riskAppetiteTrend} increaseIsPositive periodLabel="months" changeLine={RISK_APPETITE_REGIME_THRESHOLD} />
            <ScreenshotCaption className="col-span-full" />
          </div>
        </div>
      </UrlDetails>

      <AdviceStudyTeaser />
    </ReportShell>
  );
}
