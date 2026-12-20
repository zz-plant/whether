import { ScreenshotCaption } from "../components/screenshotCaption";
import Link from "next/link";
import { Tag } from "../components/ui/tag";
import { HistoricalTrendChart } from "../components/historicalTrendChart";
import { UrlDetails } from "../components/ui/urlDetails";
import { isDisclosureOpenInParams } from "../components/ui/disclosureUrlState";
import { RegimePhaseMap } from "../components/history/RegimePhaseMap";
import { ConditionsByYear } from "../components/history/conditionsByYear";
import { PublishedWeeks } from "../components/history/publishedWeeks";
import { RecordPlateCanvas } from "./recordPlateCanvas";
import { findRecordDifferences } from "../../lib/report/recordBand";
import { TrackRecordTable, TrackRecordTiles } from "../components/history/TrackRecord";
import { TrackRecordSection } from "../components/history/TrackRecordSection";
import { ConfidenceRecordSummary } from "../components/history/confidenceRecord";
import { ReportShell } from "../components/reportShell";
import { getTimeMachineRegimeSeries } from "../../lib/timeMachine/timeMachineCache";
import { buildPostureArchivePath, postureArchiveYears } from "../../lib/summary/postureArchiveYears";
import { buildPublishedBriefPath, getPublishedBriefs, listPublishedRecord, publishedBriefDisplay, publishedBriefWeekLabel } from "../../lib/report/publishedBriefs";
import { buildHistoryStructuredData } from "../../lib/seo/pageStructuredData";
import { buildTrackRecord } from "../../lib/report/trackRecord";
import { buildRecordCalendar } from "../../lib/report/recordCalendar";
import { resolvePhaseSpan } from "../../lib/regimePhaseSpace";
import { formatDateUTC } from "../../lib/formatters";
import { getRegimePublicLabel } from "../../lib/regimePresentation";
import { ConditionWord } from "../components/ui/conceptIcons";
import { ExportBoardAnnexButton } from "../components/history/ExportBoardAnnexButton";
import { AdviceStudyTeaser } from "../components/history/AdviceStudyTeaser";
import { CALIBRATION_STUDY_ANCHOR, CalibrationStudy } from "../components/history/calibrationStudy";
import { buildRecentRecordQuestion, describeTrackRecordAnswer } from "../components/history/historyQuestions";
import { BriefWeekTime, BriefRunLabel } from "../components/history/briefWeekTime";
import { buildAdvanceWarningMarks, buildChangeAlignment } from "../../lib/report/advanceWarning";
import { ChangeAlignmentFigure } from "../components/history/changeAlignment";
import { HistoryExplorer } from "./historyExplorer";
import type { Metadata } from "next";
import { buildPageMetadata } from "../../lib/seo";
import { regimeSignalLabel } from "../../lib/report/signalTranslations";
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
    "Every published weekly brief, unedited, and the line that would have changed it. Funding conditions every month since 1990, scored the same way today.",
  path: "/history",
  imageAlt: "Whether history and track record",
  imageParams: { template: "record", eyebrow: "History" },
});

type HistorySearchParams = { month?: string; year?: string; span?: string; explore?: string; months?: string; map?: string };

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

/** The phase map's window rides in the URL, so its links have to preserve the
 *  other params on the page — a reader who has the raw-conditions disclosure open
 *  and the year picker set should not lose either by changing the window. */
const buildSpanHref = (params: HistorySearchParams | undefined, span: string) => {
  const query = new URLSearchParams();
  if (params?.month) query.set("month", params.month);
  if (params?.year) query.set("year", params.year);
  if (params?.explore) query.set("explore", params.explore);
  query.set("span", span);
  return `/history?${query.toString()}#phase-map-heading`;
};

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

  /* The two questions the page summary names, in that order: what the
     guidance said (the month strip with its years, then the published weeks),
     then how it held up (the tiles and their grading). The method (the phase
     map) and the lookup tables follow, closed. The published weeks sat fifth,
     under the phase map, though they are the record a reader cites. The rail
     follows the page. */
  const historySectionLinks = [
    ...(fullSeries.length > 0 ? [{ href: "#call-by-month", label: "Conditions by month" }] : []),
    ...(publishedBriefs.length > 0 ? [{ href: "#published-briefs", label: "Published briefs" }] : []),
    /* The section's question, which the page title asked too from 2026-11-25 to 2026-12-02. */
    ...(recordQuestion ? [{ href: "#track-record", label: recordQuestion.question }] : []),
    /* The calibration study, a section here since 2026-11-25 (it was /calibration). */
    { href: `#${CALIBRATION_STUDY_ANCHOR}`, label: "How often it held near a change" },
    { href: "#regime-map", label: "How the two scores set conditions" },
    ...(trackRecord ? [{ href: "#monthly-calls", label: "Monthly readings" }] : []),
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
          /* The page is the product's one unfalsifiable asset, and the summary
             said what you could look up rather than what the record claims. It
             names the two things a competitor cannot copy: every brief shipped
             with the line that would have changed it, and none edited after
             publication. "Has it been right?" opened it until 2026-11-25; the
             section that answers it asks it now, once, and "The record is
             published below." went with it, the page narrating its layout. */
          pageSummary:
            "Every brief records what would have changed the guidance, and none has been edited since.",
          sectionLinks: historySectionLinks,
          currentPath: "/history",
        },
        trust: { trustStatusTone: "historical" },
        chrome: { sidebarVariant: "full" },
        payloads: { structuredData },
      }}
    >
      {/* The record's answer, legible in a second: every month coloured by the
          call, the changes marked, the current run named. The page used to open
          with the phase map, which a first-time reader has to learn before it
          says anything; the map is drawn below, as the explanation. */}
      {/* The record band above this page opens into its main figure here, and the
          canvas redraws its engraving denser (docs/design/rebuild-covenant.md). */}
      <RecordPlateCanvas />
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
              Since the last month-end, the week of <BriefWeekTime brief={weekAfterRecord} /> was published as{" "}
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
          {/* No pointer to the briefs below and no "Prepare a board decision note" link
              (2026-11-11): the briefs are the next section, and the record's export is the
              Track record's "Copy the record summary". */}
          <p className="max-w-prose text-sm text-slate-300">
            These months are scored with today&rsquo;s formula. They don&rsquo;t show what we said at
            the time or what any company did.
          </p>
        </section>
      ) : null}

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
            <p className="text-sm text-slate-300">We never edit a brief after it&rsquo;s published.</p>
          </div>
          <PublishedWeeks briefs={publishedBriefs} />
          {/* Where the two records name different conditions for one month: both facts,
              beside the briefs they concern, and no cause (2026-11-10). The page showed
              Freezing stamps here and Cloudy on the band above with nothing between them. */}
          {recordDifferences.map((difference) => (
            <p key={`${difference.published}-${difference.recorded}`} className="weather-caveat-mark max-w-[60ch] text-sm leading-relaxed text-caveat-fg" data-record-difference>
              {difference.briefs} {difference.briefs === 1 ? "brief" : "briefs"} published in {formatMonthList(difference.months)} read{" "}
              <ConditionWord regime={difference.published}>{getRegimePublicLabel(difference.published)}</ConditionWord>. Scored today, {difference.months.length === 1 ? "that month-end reads" : "those month-ends read"}{" "}
              <ConditionWord regime={difference.recorded}>{getRegimePublicLabel(difference.recorded)}</ConditionWord>. The {difference.briefs === 1 ? "brief stays" : "briefs stay"} as written.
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
                  <div className="grid gap-x-5 gap-y-1 @[40rem]:grid-cols-[12.5rem_6.5rem_minmax(0,1fr)] @[40rem]:items-baseline">
                    <Link
                      href={buildPublishedBriefPath(newest.slug)}
                      className="weather-hit text-sm font-semibold tabular-nums text-slate-100 underline decoration-slate-600 underline-offset-4"
                    >
                      <BriefRunLabel run={run} />
                    </Link>
                    <Tag regime={newest.regime}>{getRegimePublicLabel(newest.regime)}</Tag>
                    <p className="max-w-[64ch] text-fluid-sm leading-snug text-slate-300">{newest.summary}</p>
                  </div>
                  {run.length > 1 ? (
                    <p className="mt-1.5 flex flex-wrap gap-x-3 text-fluid-sm text-slate-400" data-brief-run-weeks>
                      <span>Each week:</span>
                      {run.map((brief) => (
                        <Link key={brief.slug} href={buildPublishedBriefPath(brief.slug)} className="weather-hit tabular-nums underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
                          <BriefWeekTime brief={brief}>{publishedBriefWeekLabel(brief).replace(/, \d{4}$/, "")}</BriefWeekTime>
                        </Link>
                      ))}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* The tiles, with the confidence record's headline beside them: "how often
          did the call hold" and "how often was the margin right" are the same
          question asked twice. The study itself, table and all, follows the grading
          below (it was /calibration's from 2026-10-09 to 2026-11-25). */}
      <div id="track-record" data-page-section="track-record" tabIndex={-1} className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400">
        {/* The export copies the track record, so it sits in that section's
            header. It had a row of its own between the page intro and the
            first section, belonging to neither. */}
        <TrackRecordTiles
          record={trackRecord}
          question={recordQuestion ?? undefined}
          action={trackRecord ? <ExportBoardAnnexButton record={trackRecord} /> : null}
          figure={
            changeAlignment ? (
              <div className="space-y-3 border-t border-[color:var(--border-subtle)] pt-4" data-change-alignment-block>
                <h3 className="type-eyebrow">Each change, {changeAlignment.monthsEachSide} months either side</h3>
                {changeAlignment.sentences.map((sentence) => (
                  <p key={sentence} className="max-w-prose text-sm text-slate-200">
                    {sentence}
                  </p>
                ))}
                <ChangeAlignmentFigure alignment={changeAlignment} />
              </div>
            ) : null
          }
          aside={
            <div className="space-y-3">
              {/* Named for what the summary counts (2026-11-10). It carried the margin
                  study's title, "How often conditions held near a change", over a count of changes
                  that had advance warning; the study keeps that title, further down this page. */}
              <h3 className="type-eyebrow">Advance warning</h3>
              <ConfidenceRecordSummary warnings={advanceWarnings} countsPrinted={Boolean(recordQuestion)} />
              <p className="text-fluid-sm text-slate-400">
                <a href={`#${CALIBRATION_STUDY_ANCHOR}`} className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
                  Read the calibration study
                </a>
              </p>
            </div>
          }
        />
      </div>

      {/* Grades the record above: which regime changes were visible in the near band
          beforehand, and which were not. */}
      <TrackRecordSection
        series={statsSeries}
        history={fullSeries}
        recordChanges={trackRecord?.regimeChanges}
        question={recentQuestion}
      />

      {/* The calibration study grades the room before a change the way the section above
          grades the calls (2026-11-25). */}
      <CalibrationStudy />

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

      <UrlDetails
        queryKey="explore"
        initialOpen={isDisclosureOpenInParams(resolvedSearchParams, "explore")}
        className="weather-auto-chevron weather-panel px-5 py-4"
        summaryClassName="cursor-pointer select-none text-fluid-sm font-medium text-white/70"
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
