import type { Metadata } from "next";

import { buildPageMetadata } from "../../../lib/seo";
import { buildProductCanonStructuredData } from "../../../lib/seo/pageStructuredData";
import { SecondaryPageHeader, SecondaryPageSection } from "../../components/secondaryPageShell";
import { JsonLdScript } from "../../components/jsonLdScript";
import { ActionLink } from "../../components/ui/actionLink";
import { Tag } from "../../components/ui/tag";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { buildPostureArchivePath, postureArchiveYears } from "../../../lib/summary/postureArchiveYears";
import { getOrderedRegimeLegend } from "../../../lib/regimePresentation";
import { formatDateUTC } from "../../../lib/formatters";
import { ADVICE_STANCE_DEFINITIONS, ADVICE_STANCE_RUBRIC, ADVICE_STANCES } from "../../../lib/adviceStance";
import {
  buildCanonBaseRate,
  buildCanonTimeline,
  canonChangeLines,
  canonEssays,
  describeCanonBaseRate,
  formatCanonAuthors,
  formatCanonPublished,
  formatCanonShare,
  type CanonReading,
} from "../../../lib/productCanon";
import {
  buildAdvicePairs,
  buildCapitalAdviceLag,
  buildScoreAlignment,
  describeAdvicePairs,
  describeCapitalAdviceLag,
  describeScoreAlignment,
} from "../../../lib/productCanonMeasures";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { SectionTabs } from "../../components/sectionTabs";
import { AdvicePlane, type AdvicePlanePoint } from "./advicePlane";
import { AdviceCorpusSection } from "./adviceCorpusSection";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../../components/ui/dataTable";

/**
 * Widely read writing on products and capital, against the month-end record.
 *
 * Restored on 2026-09-23 after six months as a redirect to /trust, and turned
 * into a test on 2026-10-09: does advice on money and headcount move with the
 * conditions while advice on method does not? What changed from the first
 * version, and why, is recorded at the top of `lib/productCanon.ts`. The short
 * form: every month-specific claim on this page is one the record varies by,
 * every share sits beside the share of months, and the page says what the
 * sample shows even where that is less than the question hopes.
 */
/* The title is the search: "product management reading list" is what people type,
   and the whole tag has to fit a result line (~60 characters with the site suffix).
   The H1 asks the page's question; the title stays the phrase people search. Sentence
   case and no "Best" since 2026-11-26 (docs/editorial-guardrails.md); it read "Best
   Product Management Books and Articles". */
export const metadata: Metadata = buildPageMetadata({
  title: "Product management reading list",
  description:
    `${canonEssays.length} product management essays, books, articles and investor memos, from Cagan to Sequoia, each dated and placed on the month it came out.`,
  path: "/research/advice-vs-market",
  imageAlt: "Product management reading list, dated by market conditions",
  /* Without these the share card is the live weekly-guidance card, so a link to a
     reading list previewed as this week's numbers. */
  imageParams: {
    template: "reading",
    eyebrow: "Product management reading list",
    title: "Does startup advice follow the market?",
    subtitle: `${canonEssays.length} essays, books, articles and investor memos, each placed on the record at the month it came out since 2012.`,
    kicker: "Whether — weekly operating guidance",
  },
});

const monthsLabel = (months: number) => (months === 1 ? "1 month" : `${months} months`);

/* The archive publishes a page per completed year; the current year has none yet,
   so a reading from it stays plain text rather than linking to a 404. */
const archivedYears = new Set(postureArchiveYears.map((year) => year.slug));

/* The conditions the month an essay came out, as the regime's stamp, then how
   long they had held. It was grey 14px text after "Conditions that month:", so
   the one fact the page exists to add read as the smallest thing in each entry. */
function ReadingLabel({ reading, recordStart }: { reading: CanonReading; recordStart: string | null }) {
  if (reading.kind === "before-record") {
    return (
      <span className="text-xs text-slate-400">
        Before the record{recordStart ? ` starts on ${recordStart}` : ""}
      </span>
    );
  }
  if (reading.kind === "after-record") {
    return <span className="text-xs text-slate-400">After the latest month on record</span>;
  }
  return (
    <>
      <Tag regime={reading.regime}>{reading.conditions}</Tag>
      <span className="text-xs text-slate-400">
        {reading.heldSinceRecordStart
          ? `at least ${monthsLabel(reading.heldMonths)} running, since the record starts`
          : reading.heldMonths === 1
            ? "the first month of it"
            : `${monthsLabel(reading.heldMonths)} running`}
      </span>
    </>
  );
}

type TimelineEssay = ReturnType<typeof buildCanonTimeline>[number];

/*
 * Where the list falls by year: one column per year from the oldest essay to
 * the newest, one square per essay, filled in the conditions the month it came
 * out and hollow outside the record. This is the one view of the list that
 * shows the clusters and the colours at once. Drawn from the same timeline the
 * entries print; aria-hidden, with the same facts in a sentence for a screen
 * reader, which also has the list itself.
 */
function EssayYearStrip({ timeline, recordStart }: { timeline: readonly TimelineEssay[]; recordStart: string | null }) {
  if (timeline.length === 0) return null;
  const firstEssay = timeline[0];
  const lastEssay = timeline.at(-1);
  if (firstEssay === undefined || lastEssay === undefined) return null;
  const firstYear = firstEssay.published.year;
  const lastYear = lastEssay.published.year;
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);
  const byYear = new Map<number, TimelineEssay[]>();
  for (const essay of timeline) byYear.set(essay.published.year, [...(byYear.get(essay.published.year) ?? []), essay]);
  /* The key lists only what the strip draws (ui-ux-standards §XVI), in the
     order the table above lists the conditions. */
  const drawn = new Set(timeline.flatMap((essay) => (essay.reading.kind === "reading" ? [essay.reading.regime] : [])));
  const legend = getOrderedRegimeLegend().filter((entry) => drawn.has(entry.regime));
  const beforeRecord = timeline.some((essay) => essay.reading.kind === "before-record");
  const afterRecord = timeline.some((essay) => essay.reading.kind === "after-record");
  const labelled = (year: number) => year === firstYear || year === lastYear || (year % 5 === 0 && year - firstYear > 2 && lastYear - year > 2);
  return (
    <figure className="max-w-2xl space-y-2" data-essay-year-strip>
      <p className="sr-only">
        {`${timeline.length} texts by year of first publication, ${firstYear} to ${lastYear}, each marked with the conditions the month it came out.`}
      </p>
      <div aria-hidden="true" className="grid grid-flow-col auto-cols-fr items-end gap-px border-b border-[color:var(--border-default)] pb-1">
        {years.map((year) => (
          <div key={year} className="flex flex-col-reverse items-center gap-0.5">
            {(byYear.get(year) ?? []).map((essay) =>
              essay.reading.kind === "reading" ? (
                <span
                  key={essay.slug}
                  data-regime={essay.reading.regime}
                  title={`${essay.title}, ${formatCanonPublished(essay)}: ${essay.reading.conditions}`}
                  className="block size-2.5 rounded-sm bg-[var(--regime-accent)] sm:size-3"
                />
              ) : (
                <span
                  key={essay.slug}
                  title={`${essay.title}, ${formatCanonPublished(essay)}`}
                  className="block size-2.5 rounded-sm border border-[color:var(--app-text-muted)] sm:size-3"
                />
              ),
            )}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="grid grid-flow-col auto-cols-fr text-fluid-nano tabular-nums text-slate-400">
        {years.map((year) => (
          /* A year is wider than its column on a phone. Flex alignment, not
             text-align, so it overflows both ways about the column's centre
             (text that does not fit is start-aligned whatever text-align says),
             and the end labels hang inward instead of past the gutter. */
          <span
            key={year}
            className={`flex whitespace-nowrap ${year === firstYear ? "justify-start" : year === lastYear ? "justify-end" : "justify-center"}`}
          >
            {labelled(year) ? year : ""}
          </span>
        ))}
      </div>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
        {legend.map((entry) => (
          <li key={entry.regime} className="flex items-center gap-1.5">
            <span aria-hidden="true" data-regime={entry.regime} className="inline-block size-2.5 rounded-sm bg-[var(--regime-accent)]" />
            {entry.label}
          </li>
        ))}
        {[
          beforeRecord ? `Before the record${recordStart ? ` starts on ${recordStart}` : ""}` : null,
          afterRecord ? "After the latest month on record" : null,
        ].map((label) =>
          label ? (
            <li key={label} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block size-2.5 rounded-sm border border-[color:var(--app-text-muted)]" />
              {label}
            </li>
          ) : null,
        )}
      </ul>
    </figure>
  );
}

/* One side of a pair: the advice, the text, its month and the record that month. */
function PairSide({ essay }: { essay: TimelineEssay }) {
  return (
    <div className="weather-sidebar-start gap-x-4 gap-y-1 [--aside:6rem] [--main-min:20rem]">
      <p className="type-eyebrow">{ADVICE_STANCE_DEFINITIONS[essay.stance].label}</p>
      <div className="min-w-0 space-y-1">
        <p className="text-base text-slate-300">
          <a href={`#${essay.slug}`} className="text-slate-100 underline decoration-slate-600 underline-offset-4 hover:text-white">
            {essay.title}
          </a>{" "}
          — {formatCanonAuthors(essay)}, {formatCanonPublished(essay)}
        </p>
        {essay.reading.kind === "reading" ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-slate-400">
            <Tag regime={essay.reading.regime}>{essay.reading.conditions}</Tag>
            <span>
              Funding pressure {essay.reading.fundingPressure} · Risk appetite {essay.reading.riskAppetite}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function ProductCanonPage() {
  const series = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const timeline = buildCanonTimeline(series);
  const baseRate = buildCanonBaseRate(series, timeline);
  const lag = buildCapitalAdviceLag(timeline);
  const alignment = buildScoreAlignment(series, timeline);
  const pairs = buildAdvicePairs(timeline);
  const firstSeries = series[0];
  const recordStart = firstSeries !== undefined ? formatDateUTC(firstSeries.recordDate) : null;
  const planePoints: AdvicePlanePoint[] = timeline.flatMap((essay) =>
    essay.reading.kind === "reading"
      ? [
          {
            slug: essay.slug,
            title: essay.title,
            published: formatCanonPublished(essay),
            stance: essay.stance,
            regime: essay.reading.regime,
            conditions: essay.reading.conditions,
            fundingPressure: essay.reading.fundingPressure,
            riskAppetite: essay.reading.riskAppetite,
          },
        ]
      : [],
  );

  return (
    <ContentPageShell measure="wide">
      <JsonLdScript data={buildProductCanonStructuredData({ essays: timeline })} />
      <SectionTabs currentPath="/research/advice-vs-market" />

      <SecondaryPageHeader
        title="Does startup advice follow the market?"
        description={describeCanonBaseRate(baseRate)}
      />

      <SecondaryPageSection title="What the record shows">
        <div className="weather-sidebar-start gap-8 [--aside:26rem] [--main-min:24rem]">
          <AdvicePlane points={planePoints} lines={canonChangeLines} />
          <div className="min-w-0 space-y-6">
            <div className="overflow-x-auto">
              {/* Nowrap and a smaller face below `sm`: at 390px a wrapped cell split each count from its share. */}
              <DataTable
                className="w-full whitespace-nowrap text-left text-xs text-slate-300 sm:text-sm"
                caption="Texts of each kind published in each set of conditions, against months on record"
              >
                <DataTableHead className="type-eyebrow">
                  <DataTableColumnHeader className="py-2 pr-3 font-medium sm:pr-4">Conditions</DataTableColumnHeader>
                  <DataTableColumnHeader className="py-2 pr-3 font-medium sm:pr-4">Months</DataTableColumnHeader>
                  {ADVICE_STANCES.map((stance) => (
                    <DataTableColumnHeader key={stance} className="py-2 pr-3 font-medium last:pr-0 sm:pr-4">
                      {ADVICE_STANCE_DEFINITIONS[stance].label}
                    </DataTableColumnHeader>
                  ))}
                </DataTableHead>
                <DataTableBody>
                  {baseRate.rows.map((row) => (
                    <DataTableRow key={row.regime} rule="subtle-above">
                      <DataTableRowHeader className="py-2 pr-3 font-normal text-slate-100 sm:pr-4">{row.conditions}</DataTableRowHeader>
                      <DataTableCell figures="tabular" className="py-2 pr-3 sm:pr-4">
                        {row.months} ({formatCanonShare(row.monthShare)})
                      </DataTableCell>
                      {ADVICE_STANCES.map((stance) => (
                        <DataTableCell key={stance} figures="tabular" className="py-2 pr-3 last:pr-0 sm:pr-4">
                          {row.byStance[stance].count} ({formatCanonShare(row.byStance[stance].share)})
                        </DataTableCell>
                      ))}
                    </DataTableRow>
                  ))}
                  <DataTableRow rule="subtle-above" className="text-slate-400">
                    <DataTableRowHeader className="py-2 pr-3 font-normal sm:pr-4">On the record</DataTableRowHeader>
                    <DataTableCell figures="tabular" className="py-2 pr-3 sm:pr-4">{baseRate.monthsOnRecord}</DataTableCell>
                    {ADVICE_STANCES.map((stance) => (
                      <DataTableCell key={stance} figures="tabular" className="py-2 pr-3 last:pr-0 sm:pr-4">
                        {baseRate.placed[stance]}
                      </DataTableCell>
                    ))}
                  </DataTableRow>
                </DataTableBody>
              </DataTable>
              {baseRate.beforeRecord > 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  {baseRate.beforeRecord === 1
                    ? "One text predates the record and is left out of the shares."
                    : `${baseRate.beforeRecord} texts predate the record and are left out of the shares.`}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100">How soon after the record moved</h3>
              <ul className="space-y-1.5 text-base text-slate-300">
                {describeCapitalAdviceLag(lag).map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-100">Funding pressure or risk appetite</h3>
              <ul className="space-y-1.5 text-base text-slate-300">
                {describeScoreAlignment(alignment).map((sentence) => (
                  <li key={sentence}>{sentence}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </SecondaryPageSection>

      <AdviceCorpusSection />

      {pairs.length > 0 ? (
        <SecondaryPageSection
          title="Same decision, opposite advice"
          description={`Each pair is two widely read texts on one decision, pointing opposite ways. ${describeAdvicePairs(pairs)}`}
        >
          <ul className="space-y-5">
            {pairs.map((pair) => (
              <li key={pair.decision} data-frame-block="" className="space-y-3 border-t border-[color:var(--border-subtle)] pt-4 first:border-t-0 first:pt-0">
                <h3 className="text-base font-semibold text-slate-100">{pair.decision}</h3>
                <PairSide essay={pair.expand} />
                <PairSide essay={pair.conserve} />
              </li>
            ))}
          </ul>
        </SecondaryPageSection>
      ) : null}

      <SecondaryPageSection
        title="The list, oldest first"
        description="The date is first publication. If an essay later became a book, the note identifies which version the date refers to."
      >
        <EssayYearStrip timeline={timeline} recordStart={recordStart} />
        {/* A jump rail for a list that runs to ten thousand pixels: the strip
            above says where the years are, this takes a reader to one. On a phone it
            wraps to three rows; each year reaches up only across the 8px row gap
            (`--weather-hit-up`, controls.css), so a row is 24px and a tap on a year opens
            that year. At 14px over a 4px gap the row below took the lower half of each
            year above it (2026-11-12). */}
        <nav aria-label="Jump to a year" className="mt-3 flex flex-wrap gap-x-3 gap-y-2 text-xs [--weather-hit-up:8px]">
          {[...new Set(timeline.map((essay) => essay.published.year))].sort((a, b) => a - b).map((year) => {
            const first = timeline.find((essay) => essay.published.year === year);
            return first ? (
              <a key={year} href={`#${first.slug}`} className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
                {year}
              </a>
            ) : null;
          })}
        </nav>
        {/* From `sm` each entry has a rail: when it came out and the conditions
            that month, as a stamp. Down the page the rail reads as a timeline
            and the stamps as the record's colours, so the list can be scanned
            for either without reading every entry. On a phone the rail is the
            entry's first line. The date opens that year in the archive. */}
        <ol className="@container mt-6 space-y-5">
          {timeline.map((essay) => {
            const year = String(essay.published.year);
            const published = (
              <time dateTime={`${year}-${String(essay.published.month).padStart(2, "0")}`}>
                {formatCanonPublished(essay)}
              </time>
            );
            return (
              <li
                key={essay.slug}
                id={essay.slug}
                /* Off-screen entries skip their rendering until approached
                   (2026-10-22): this list is the longest surface on the site
                   and every entry was fully laid out on load. The intrinsic
                   size is the estimate the scrollbar uses before an entry
                   renders; `auto` remembers the real one after. Anchor links
                   from the pairs above still land: the browser renders a
                   targeted entry even while it is skipped. */
                className="grid gap-x-8 gap-y-2 border-t border-[color:var(--border-subtle)] pt-4 first:border-t-0 first:pt-0 [content-visibility:auto] [contain-intrinsic-size:auto_260px] @xl:grid-cols-[10rem_minmax(0,1fr)]"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 @xl:flex-col @xl:items-start">
                  <p className="type-eyebrow">
                    {archivedYears.has(year) ? (
                      <a
                        href={buildPostureArchivePath(year)}
                        className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200"
                      >
                        {published}
                      </a>
                    ) : (
                      published
                    )}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 @max-xl:contents">
                    <span className="sr-only">Conditions that month: </span>
                    <ReadingLabel reading={essay.reading} recordStart={recordStart} />
                  </p>
                </div>
                <div className="min-w-0 max-w-[68ch]">
                  <h3 className="text-base font-semibold text-slate-100">
                    <a
                      href={essay.sourceUrl}
                      rel="noopener noreferrer"
                      className="underline decoration-slate-600 underline-offset-4 hover:text-white"
                    >
                      {essay.title}
                    </a>
                  </h3>
                  <p className="text-sm text-slate-400">
                    {formatCanonAuthors(essay)}
                    {essay.kind === "investorMemo" ? " · investor memo" : null}
                  </p>
                  <p className="mt-2 text-base text-slate-300">{essay.argument}</p>
                  <p className="mt-1 text-xs text-slate-400" data-advice={essay.stance}>
                    <span className="font-semibold text-slate-200">{ADVICE_STANCE_DEFINITIONS[essay.stance].label}.</span>{" "}
                    {essay.stanceBasis}
                  </p>
                  {essay.publishedNote ? <p className="mt-1 text-xs text-slate-400">{essay.publishedNote}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      </SecondaryPageSection>

      <SecondaryPageSection
        title="What this does not show"
        description="Every number above carries its limit. None of them is a forecast."
      >
        <ul className="space-y-2 text-base text-slate-300">
          <li>
            <span className="text-slate-100">A small, chosen sample.</span> These texts were picked because they
            were widely read; counting every post in the archives above checks that choice.
          </li>
          <li>
            <span className="text-slate-100">Publication, not adoption.</span> Each date is when a text came out. Advice
            can spread years later, or be drafted months before.
          </li>
          <li>
            <span className="text-slate-100">Texts that share a month.</span> Several memos came out within weeks of each
            other in 2020 and 2022. They count separately here, though they are closer to one observation.
          </li>
          <li>
            <span className="text-slate-100">Co-occurrence, not cause.</span> The record shows the conditions a text came
            out in. It cannot show why its author wrote it.
          </li>
          <li>
            <span className="text-slate-100">Nothing before the record.</span> Texts published before the record starts stay
            on the list but aren&apos;t counted in any share.
          </li>
          <li>
            <span className="text-slate-100">Tags are judgment calls.</span> Each entry prints the line its tag rests on.
            The rule: {ADVICE_STANCE_RUBRIC}
          </li>
        </ul>
      </SecondaryPageSection>

      {/* Two sections went on 2026-11-11. "Written in conditions like this week's"
          listed the texts in this week's conditions: the table's row for them,
          again. "What the four conditions mean" glossed the weather words with the
          brief's do-more and do-less lists, which /trust#formula-reference and the
          brief carry; the plane above draws the four on their two lines. */}
      <SecondaryPageSection title="Sources">
        <ul className="space-y-2 text-base text-slate-300">
          <li>
            Conditions and scores each month: the month-end record on{" "}
            <ActionLink href="/history" variant="inline">
              the history page
            </ActionLink>
            , computed by the same method behind this week&rsquo;s guidance. Each text&rsquo;s date links to that year&rsquo;s page in the archive.
          </li>
          <li>
            Texts: each title links to its author, firm or original publisher, wherever it is still online.
          </li>
        </ul>
      </SecondaryPageSection>
    </ContentPageShell>
  );
}
