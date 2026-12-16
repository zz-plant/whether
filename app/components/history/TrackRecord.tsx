import type { ReactNode } from "react";
import Link from "next/link";
import type {
  TrackRecord as TrackRecordModel,
  TrackRecordRow,
} from "../../../lib/report/trackRecord";
import { formatDateUTC, formatMonthYearShortFromValue } from "../../../lib/formatters";
import { OPERATING_LATITUDE_LABEL } from "../../../lib/report/reportCopy";
import { OPERATING_LATITUDE_RISK_WEIGHT } from "../../../lib/report/weeklyLeadershipBrief";
import { CALL_CHANGE_RULE, describeLatitudeAgainstConditions } from "../../../lib/report/trackRecordCopy";
import { Fact, FactList } from "../ui/factList";
import { UrlDetails } from "../ui/urlDetails";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
} from "../ui/dataTable";
import { ConditionWord } from "../ui/conceptIcons";
import { buildLatitudeChart } from "../../../lib/report/latitudeChart";
import { LatitudeChart } from "./latitudeChart";
import type { HistoryQuestion } from "./historyQuestions";
import { MONTH_END_RECORD_CSV_PATH, MONTH_END_RECORD_JSON_PATH } from "../../../lib/report/monthEndRecordPaths";
import { publishedDataLicenseUrl } from "../../../lib/publisher";

/**
 * The record of what this product has called, framed as evidence rather than as
 * mechanism. A `RegimeStats` panel used to derive the same numbers a second time
 * inside the raw-conditions disclosure, under "Current streak" and "Longest run";
 * it was one record on three layers of the page, and it is gone.
 *
 * This panel makes no accuracy claim. The engine does not forecast, so it cannot
 * be scored on being right; what it can be scored on is holding a call and
 * showing its work, which is what the numbers below say.
 *
 * Two pieces, because /history reads in the order a reader asks: the record's
 * answer (the tiles, with the confidence record beside them) comes before the
 * phase map that explains the mechanism, and the month-by-month table — the
 * evidence for the tiles — comes after it. One component rendered them as one
 * block, which put the mechanism either above the answer or below its evidence.
 */
const renderDelta = (delta: number | null) => {
  if (delta === null) {
    return <span className="text-slate-600">—</span>;
  }

  const tone = delta > 0 ? "text-emerald-300" : delta < 0 ? "text-rose-300" : "text-slate-400";

  return (
    <span className={tone}>
      {delta > 0 ? "+" : ""}
      {delta.toLocaleString("en-US")}
    </span>
  );
};

/**
 * One table, rendered twice: the recent window the panel leads with, and the
 * remainder behind a disclosure. Extracted rather than duplicated so the two can
 * never drift into two different tables of the same thing.
 */
const RecordTable = ({ rows, caption }: { rows: TrackRecordRow[]; caption: string }) => (
  <DataTable variant="ledger" className="max-w-3xl table-fixed text-fluid-sm" caption={caption}>
    <colgroup>
      <col className="w-[26%]" />
      <col className="w-[32%]" />
      <col className="w-[21%]" />
      <col className="w-[21%]" />
    </colgroup>
    <DataTableHead rule="hairline">
      <DataTableColumnHeader className="py-2 pr-3 font-medium">Month</DataTableColumnHeader>
      <DataTableColumnHeader className="py-2 pr-3 font-medium">Conditions</DataTableColumnHeader>
      {/* The label alone (2026-11-10): the section's intro, directly above the
          disclosure, defines the score, and this header printed the gloss a
          second and third time, once per table. */}
      <DataTableColumnHeader align="end" className="py-2 pr-3 font-medium">
        {OPERATING_LATITUDE_LABEL} (0–100)
      </DataTableColumnHeader>
      <DataTableColumnHeader align="end" className="hidden py-2 font-medium sm:table-cell">Change</DataTableColumnHeader>
    </DataTableHead>
    <DataTableBody>
      {/* A changed row is the only event in a run of held ones, so it is
          marked as one. Twelve rows reading "Sunny" with a grey badge on
          the seventh made the transition the least visible thing in a
          table whose subject is transitions. */}
      {rows.map((row) => (
        <DataTableRow
          key={row.recordDate}
          rule="hairline"
          className={row.changed ? "bg-slate-900/40" : undefined}
        >
          {/* "Jul 31, 2026" wraps onto two lines in a 26% column at phone
              width; the month alone is the fact the row is keyed on. */}
          <DataTableCell figures="mono" className="py-2 pr-3 text-slate-400">
            <time dateTime={row.recordDate.slice(0, 10)} className="sm:hidden">{formatMonthYearShortFromValue(row.recordDate)}</time>
            <time dateTime={row.recordDate.slice(0, 10)} className="hidden sm:inline">{formatDateUTC(row.recordDate)}</time>
          </DataTableCell>
          <DataTableCell className="py-2 pr-3 text-slate-200">
            {/* A flex row, not inline text: with no break opportunity the
                "changed" badge ran past the conditions cell and into the
                latitude column at 320px. */}
            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <ConditionWord regime={row.regime} className={row.changed ? "font-semibold" : undefined}>
                {row.regimeLabel}
              </ConditionWord>
              {row.changed ? (
                <span className="type-badge text-fluid-nano rounded-sm border border-slate-600/60 px-1.5 py-0.5 text-slate-100">
                  changed
                </span>
              ) : null}
            </span>
          </DataTableCell>
          <DataTableCell align="end" figures="mono" className="py-2 pr-3 text-slate-200">
            {row.boldness.toLocaleString("en-US")}
            <span className="ml-2 sm:hidden">{renderDelta(row.boldnessDelta)}</span>
          </DataTableCell>
          <DataTableCell align="end" figures="mono" className="hidden py-2 sm:table-cell">
            {renderDelta(row.boldnessDelta)}
          </DataTableCell>
        </DataTableRow>
      ))}
    </DataTableBody>
  </DataTable>
);

/**
 * The record's answer: three facts and the rule that makes a change rare, with
 * room beside them for the confidence record (`aside`), which grades the same
 * months on the other question a reader asks of a record. The facts are a
 * definition list in the text's own size, beside the rule they qualify; they
 * were three bordered tiles with a bold figure each (2026-10-09).
 *
 * Each fact once (2026-10-09). A "Record starts" tile printed the date the two
 * count tiles already carry as their window, and a sentence under the tiles
 * ("Through Sep 30, 2026, month-end conditions had been Cloudy since Sep 30,
 * 2026") restated the held tile and the page intro's stamp.
 */
export function TrackRecordTiles({
  record,
  aside,
  action,
  question,
  figure,
}: {
  record: TrackRecordModel | null;
  aside?: ReactNode;
  /** A drawing that bears the answer out, under the facts and across the section's width: /history's changes laid over each other. */
  figure?: ReactNode;
  /** A control for the record as a whole — /history's "Copy the record summary" — drawn beside the heading. */
  action?: ReactNode;
  /**
   * The question the section answers and its answer (`describeTrackRecordAnswer`), the heading
   * and the lead under it; the page's markup carries the same words. Without one the section
   * is headed "Track record", as it was before 2026-11-25.
   */
  question?: HistoryQuestion;
}) {
  if (!record) {
    return null;
  }

  const yearsCovered = record.monthsCovered / 12;
  /* Each number carries its window (2026-10-09): the count since the record began,
     with the yearly rate beside it, where this tile printed "0.5 per year" alone
     under the same label as the grading section's trailing-window count. */
  const since = `since ${formatMonthYearShortFromValue(record.firstRecordDate)}`;
  const changeRate = yearsCovered >= 1
    ? `${since} · ${(Math.round((record.regimeChanges / yearsCovered) * 10) / 10).toLocaleString("en-US")} a year`
    : since;

  return (
    <section className="weather-panel space-y-4 px-5 max-sm:px-0 py-5" aria-labelledby="track-record-heading">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        {/* The question the page's title asks, asked once, here (2026-11-25): the intro opened
            on it too. An intro said the readings are scored with the published formula until
            2026-11-11, which /history's first section and the record band say. */}
        <h2 className="type-section" id="track-record-heading">{question?.question ?? "Track record"}</h2>
        {action}
      </div>
      {/* The answer first, the facts and the marks that bear it out after it. */}
      {question ? (
        <p className="max-w-prose text-sm text-slate-200" data-section-answer>
          {question.answer}
        </p>
      ) : null}

      <div className={aside ? "weather-switch gap-6 [--col-min:20rem]" : ""}>
        <div className="space-y-3">
          <FactList>
            <Fact label="Months on record" value={record.monthsCovered.toLocaleString("en-US")} unit={since} />
            <Fact
              label="Current conditions held"
              value={record.currentHoldMonths.toLocaleString("en-US")}
              unit="mo"
            />
            <Fact label="Changes in conditions" value={record.regimeChanges.toLocaleString("en-US")} unit={changeRate} />
          </FactList>

          {/* The rule alone (2026-11-11): "One noisy month can't change them" said it again,
              and "most months nothing changes" is the yearly rate beside it. */}
          <p className="text-fluid-sm text-slate-400">{CALL_CHANGE_RULE}</p>
        </div>

        {aside ? <div className="min-w-0">{aside}</div> : null}
      </div>
      {figure}
    </section>
  );
}

/**
 * The evidence for the tiles: every monthly call, one disclosure away. Leading
 * with twelve rows of the same word pushed the phase map — the graphic that
 * shows where the call sits — under a screen of table. URL-carried per §XII.
 */
export function TrackRecordTable({
  record,
  allMonthsOpen = false,
}: {
  record: TrackRecordModel | null;
  allMonthsOpen?: boolean;
}) {
  if (!record) {
    return null;
  }

  const earlierRows = record.allRows.slice(record.rows.length);
  /* The range is the earlier table's own ends, newest first like its rows. It
     ended at the oldest row of the table *above* — "Jan 31, 2012 to Sep 30,
     2025" over a table starting at Aug 29, 2025, with Sep 2025 already the last
     of the twelve recent rows — so one month was claimed by both tables. */
  const earlierNewestDate = earlierRows[0]?.recordDate;
  const earlierOldestDate = earlierRows[earlierRows.length - 1]?.recordDate;
  const latitudeChart = buildLatitudeChart(record.allRows);

  return (
    <section className="weather-panel space-y-4 px-5 max-sm:px-0 py-5" aria-labelledby="monthly-calls-heading">
      <div>
        <h2 className="type-section" id="monthly-calls-heading">Monthly readings</h2>
        {/* Defined where it first appears (2026-10-09): the homepage reads two
            scores and never introduces a third, so a reader met this one cold.
            It is kept rather than replaced by the two, because it is not
            equivalent to them: it is a weighted blend, and the month-to-month
            change column is a move in that blend. */}
        <p className="max-w-prose text-sm text-slate-300">
          {OPERATING_LATITUDE_LABEL} (0–100): {Math.round(OPERATING_LATITUDE_RISK_WEIGHT * 100)}% risk appetite +{" "}
          {Math.round((1 - OPERATING_LATITUDE_RISK_WEIGHT) * 100)}% inverse funding pressure. Higher means more room to commit.{" "}
          <Link href="/trust#formula-reference" className="text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
            How the scores are worked out
          </Link>
        </p>
      </div>

      {/* The score across every month, above the rows it draws (2026-11-18); the table
          stays in its fold for copying and citing. */}
      {latitudeChart ? <LatitudeChart chart={latitudeChart} /> : null}

      {/* The whole record as a file (2026-12-04): the table below folds 178 rows behind a
          disclosure, and a writer charting or citing them should not have to copy them out. */}
      <p className="max-w-prose text-fluid-sm text-slate-400" data-record-download>
        Download every month-end reading:{" "}
        <a href={MONTH_END_RECORD_CSV_PATH} download className="weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
          CSV
        </a>{" "}
        ·{" "}
        <a href={MONTH_END_RECORD_JSON_PATH} className="weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
          JSON
        </a>
        . Free to reuse with credit (
        <a href={publishedDataLicenseUrl} rel="license" className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
          CC BY 4.0
        </a>
        ).
      </p>

      <UrlDetails
        queryKey="months"
        initialOpen={allMonthsOpen}
        className="weather-auto-chevron"
        summaryClassName="cursor-pointer select-none rounded-lg border border-slate-800/60 bg-slate-950/30 px-3 py-2 text-fluid-sm font-medium text-slate-300"
        summary={
          <span>
            Monthly readings ({record.allRows.length.toLocaleString("en-US")}) ·{" "}
            <time dateTime={record.firstRecordDate.slice(0, 10)}>{formatDateUTC(record.firstRecordDate)}</time> to{" "}
            <time dateTime={record.latestRecordDate.slice(0, 10)}>{formatDateUTC(record.latestRecordDate)}</time>
          </span>
        }
      >
        {/* No min-width and no horizontal scroll: the delta folds into the
            latitude cell below sm rather than sitting off-screen. */}
        <div className="mt-3 space-y-4">
          <p className="max-w-prose text-xs text-slate-400">{describeLatitudeAgainstConditions()}</p>
          <RecordTable
            rows={record.rows}
            caption={`The ${record.rows.length} most recent monthly readings, newest first, with ${OPERATING_LATITUDE_LABEL} for each one.`}
          />
          {earlierNewestDate && earlierOldestDate ? (
            <div>
              <p className="mb-2 text-fluid-nano type-eyebrow text-slate-500">
                Earlier months ({earlierRows.length.toLocaleString("en-US")}) ·{" "}
                <time dateTime={earlierOldestDate.slice(0, 10)}>{formatDateUTC(earlierOldestDate)}</time> to{" "}
                <time dateTime={earlierNewestDate.slice(0, 10)}>{formatDateUTC(earlierNewestDate)}</time>
              </p>
              <RecordTable
                rows={earlierRows}
                caption="The remainder of the monthly readings, newest first."
              />
            </div>
          ) : null}
        </div>
      </UrlDetails>
    </section>
  );
}
