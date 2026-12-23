import { ScreenshotCaption } from "../screenshotCaption";
import { ReportSection } from "../reportSection";
import {
  confidenceCalibration,
  confidenceCalibrationTotals,
  formatCalibrationGroup,
} from "../../../lib/report/confidenceCalibration";
import { calculateCalibrationDrift } from "../../../lib/report/calibrationDrift";
import { resolveConfidencePercentFromDistance } from "../../../lib/report/confidence";
import { describeCalibrationRescore } from "../../../lib/report/trackRecordCopy";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { buildAdvanceWarningMarks } from "../../../lib/report/advanceWarning";
import { formatMonthYearShortFromValue } from "../../../lib/formatters";
import { HistoryReadout } from "./historyReadout";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../ui/dataTable";

/**
 * What the confidence percent has been worth, against the record.
 *
 * /trust explains how the number is computed. This says whether it has
 * predicted anything, which until now nothing on the site did — and the
 * honest answer is that it has not, in the sense its name implies. Published as
 * a count of months rather than folded back into the number, because seven changes
 * in conditions since 2012 cannot support re-fitting it, and a curve fitted to
 * the base rate would report ~97% for every week and discriminate nothing.
 *
 * /calibration is the study's own URL and wraps the body in a section. /history
 * sets its headline beside the track-record tiles (`ConfidenceRecordSummary`),
 * because "how often did the call hold" and "how often was the margin right" are
 * the same question asked twice, and a reader judging the record should meet
 * both answers in one place. It drew the whole study there until 2026-10-09,
 * table and all, one link away from the page that owns it; the summary is the
 * study's own first sentence, so the two cannot drift.
 */

/* The margin is what the API calls `confidence` (2026-10-09); the study grades it under its display name. */
const CONFIDENCE_RECORD_TITLE = "How often conditions held near a change";

const percentFormat = (value: number) => `${Math.round(value)}%`;

/* "0 to 5", "37 or more": the wording /trust's choice of distances prints too. */
const bandLabel = (from: number, to: number | null) => formatCalibrationGroup({ from, to });

/** "2 of 2", "8 of 9" — with "and" before the last item when there is more than one. */
const listClauses = (clauses: string[]) => {
  if (clauses.length === 1) return clauses[0] ?? "";
  return `${clauses.slice(0, -1).join(", ")}, and ${clauses.at(-1) ?? ""}`;
};

/** One band as its row prints and draws it: one derivation for both (§XV). */
type BandRow = { from: number; label: string; published: number; held: number; heldMonths: number; months: number };

const toRows = (bands: ReturnType<typeof confidenceCalibration>): BandRow[] =>
  bands.map((band) => ({
    from: band.from,
    label: bandLabel(band.from, band.to),
    published: resolveConfidencePercentFromDistance(band.from, false),
    held: (band.held / band.months) * 100,
    heldMonths: band.held,
    months: band.months,
  }));

/**
 * The study's finding as the table that states it: a bar a band, from 0 to 100%, for how often
 * conditions held, and a mark on it for the percent the site published at that distance.
 *
 * It was a dot a band on a published-against-held square, beside a table of the same figures
 * (until 2026-12-23). A reader had to learn what the diagonal meant to see the finding, which is
 * two plain facts: conditions nearly always held, and every bar runs past its mark. The months
 * are printed as counts, because the thinnest band is 14 of them.
 */
function HeldByDistanceTable({ rows }: { rows: readonly BandRow[] }) {
  const share = (value: number) => `${Math.round(value * 10) / 10}%`;
  /* On a phone each row's bar takes a line of its own under its figures: beside them it had 90px. */
  const rowGrid = "@max-[32rem]:grid @max-[32rem]:grid-cols-[minmax(0,1fr)_auto_4.5rem] @max-[32rem]:items-baseline";
  const barCell = "@max-[32rem]:order-last @max-[32rem]:col-span-full";
  return (
    <figure className="@container m-0 max-w-3xl space-y-2 pb-2" data-held-by-distance>
      <DataTable
        className="w-full text-sm text-slate-200 @max-[32rem]:block @max-[32rem]:[&>tbody]:block @max-[32rem]:[&>thead]:block"
        caption="How often conditions held, by distance from the nearest change line"
      >
        <DataTableHead rowClassName={`type-eyebrow text-slate-400 ${rowGrid}`}>
          <DataTableColumnHeader className="w-[1%] whitespace-nowrap py-1 pr-4 text-left font-normal">Points from the line</DataTableColumnHeader>
          <DataTableColumnHeader className={`py-1 text-left font-normal ${barCell}`}>Held the next month</DataTableColumnHeader>
          <DataTableColumnHeader align="end" className="w-[1%] py-1 pl-3 font-normal">Months</DataTableColumnHeader>
          <DataTableColumnHeader align="end" className="w-[1%] py-1 pl-3 font-normal">Published</DataTableColumnHeader>
        </DataTableHead>
        <DataTableBody>
          {rows.map((row) => (
            <DataTableRow key={row.from} rule="subtle-above" className={`@max-[32rem]:py-2 ${rowGrid}`}>
              <DataTableRowHeader className="whitespace-nowrap py-2.5 pr-4 text-left font-normal @max-[32rem]:py-0">{row.label}</DataTableRowHeader>
              <DataTableCell figures="tabular" className={`py-2.5 @max-[32rem]:pb-0.5 @max-[32rem]:pt-2 ${barCell}`}>
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="relative h-4 min-w-0 flex-1 bg-[color:var(--bg-nested)]"
                    data-held={Math.round(row.held)}
                    data-published={Math.round(row.published)}
                  >
                    <span className="absolute inset-y-0 left-0" style={{ background: "color-mix(in srgb, var(--app-text) 45%, var(--bg-body))", width: share(row.held) }} />
                    {/* Edged in the ground's colour, so the mark shows over the bar and past it. */}
                    <span
                      className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-[color:var(--app-text)] outline-1 outline-[color:var(--bg-body)]"
                      style={{ left: share(row.published) }}
                    />
                  </span>
                  <span className="w-9 shrink-0 text-right font-semibold text-slate-100">{percentFormat(row.held)}</span>
                </span>
              </DataTableCell>
              <DataTableCell align="end" figures="tabular" className="whitespace-nowrap py-2.5 pl-3 text-slate-400 @max-[32rem]:py-0">{row.heldMonths} of {row.months}</DataTableCell>
              <DataTableCell align="end" figures="tabular" className="py-2.5 pl-3 text-slate-400 @max-[32rem]:py-0">{percentFormat(row.published)}</DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
      <figcaption className="text-fluid-sm text-slate-400">
        A full bar is 100%. The upright mark is the percent we published for that distance.
      </figcaption>
      <ScreenshotCaption />
    </figure>
  );
}

/** How far one month moves the thinnest band, so a reader weighs its bar as the few months it is. */
const describeThinnestBand = (rows: readonly BandRow[]): string | null => {
  const thinnest = rows.reduce<BandRow | null>((least, row) => (least === null || row.months < least.months ? row : least), null);
  return thinnest && thinnest.months < 30
    ? `The ${thinnest.label} band has only ${thinnest.months} months in it, so a single change is worth ${Math.round(100 / thinnest.months)} points there.`
    : null;
};

/** The bands and the base rate, or null when the archive holds nothing to grade. */
const loadRecord = () => {
  const bands = confidenceCalibration().filter((band) => band.months > 0);
  const totals = confidenceCalibrationTotals();
  if (bands.length === 0 || totals.months === 0) return null;
  return { bands, totals, baseRate: (totals.held / totals.months) * 100 };
};

/** The study's headline: how often conditions held from one month-end to the next. */
const BaseRateSentence = ({ totals, baseRate }: Pick<NonNullable<ReturnType<typeof loadRecord>>, "totals" | "baseRate">) => (
  <>
    Across {totals.months} month-to-month comparisons, conditions were the same the following
    month {totals.held} times, or {percentFormat(baseRate)}.
  </>
);

/* A change with advance warning is a filled diamond, one without an open one: the open
   diamond is the caveat mark the "How the record held up" table sets beside "none"
   (`weather-caveat-mark`), so "no warning" is drawn one way on the page. Drawn in CSS:
   the text face has no ◆ or ◇ (ui-ux-standards §XXII). */
export const WarningDiamond = ({ warned, className = "" }: { warned: boolean; className?: string }) => (
  <span
    aria-hidden="true"
    className={["inline-block size-2.5 shrink-0 rotate-45 border-[1.5px] border-current", warned ? "bg-current" : "", className].filter(Boolean).join(" ")}
  />
);

/**
 * Advance warning summary for /history: leads with how many changes had advance warning
 * and how many were missed, keeping the stability-by-distance calibration study on /calibration.
 *
 * Beside the count, a mark for each change, oldest first (2026-11-18): filled where the
 * change had warning. The sentence said "4 of 7" and nothing said which four, or that
 * the three without were the latest. Each mark links to its month in the time machine
 * (there is no compare view to open: `/history/compare` redirects here), named and read
 * out with the words the grading table uses (`describeAdvanceWarning`); the count and
 * the marks are one object (`buildAdvanceWarningMarks`). On touch a tap shows a mark's
 * words with a 44px link that opens it (`HistoryReadout`, 2026-11-25), so the warning
 * the line names is read before the month opens.
 */
export function ConfidenceRecordSummary({
  warnings,
  countsPrinted = false,
}: {
  /** The marks and their counts (`buildAdvanceWarningMarks` over the whole record), where the page built them. */
  warnings?: ReturnType<typeof buildAdvanceWarningMarks>;
  /**
   * The section's answer above already says how many changes had warning (/history's "Has it
   * been right?", 2026-11-25), so the count sentences are not printed a second time.
   */
  countsPrinted?: boolean;
} = {}) {
  const fullSeries = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const { total, warned, marks } = warnings ?? buildAdvanceWarningMarks(fullSeries);
  const missed = total - warned;
  const since = fullSeries.at(0)?.recordDate;

  return (
    <div className="space-y-1.5" data-confidence-record-summary>
      {countsPrinted ? null : (
        <p className="text-sm text-slate-200">
          {/* "Changes", the tiles' noun beside it; it said "shifts" (2026-11-10). */}
          <span className="font-semibold text-slate-100">{warned} of {total}</span> changes had
          advance warning.
        </p>
      )}
      {marks.length > 0 ? (
        <figure className="m-0 space-y-1" data-advance-warning-marks data-readout-scope>
          <ol
            className="flex flex-wrap"
            aria-label={`Each change in conditions${since ? ` since ${formatMonthYearShortFromValue(since)}` : ""}, oldest first`}
          >
            {marks.map((mark) => (
              <li key={mark.atDate}>
                <a
                  href={mark.href}
                  aria-label={mark.label}
                  data-readout-text={mark.label}
                  data-warned={mark.signaled ? "" : undefined}
                  data-month={mark.atDate.slice(0, 7)}
                  className="group flex min-h-11 min-w-11 touch-manipulation flex-col items-center gap-1.5 px-0.5 pt-2.5 pb-1 text-[color:var(--app-text)] no-underline"
                >
                  <WarningDiamond warned={mark.signaled} />
                  <time dateTime={mark.atDate.slice(0, 7)} className="text-center text-fluid-nano leading-tight tabular-nums text-slate-400 group-hover:text-slate-200">
                    {mark.monthLabel.slice(0, 3)}
                    <span className="block">{mark.monthLabel.slice(-4)}</span>
                  </time>
                </a>
              </li>
            ))}
          </ol>
          {/* The key at rest; the change under the pointer or the focus while it is read. */}
          <p data-readout aria-hidden="true" className="min-h-[2.5rem] text-xs leading-snug text-slate-400">
            <span data-readout-rest className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <WarningDiamond warned className="text-[color:var(--app-text)]" />
              <span>warning</span>
              <WarningDiamond warned={false} className="ml-2 text-[color:var(--app-text)]" />
              <span>none · a mark per change, oldest first</span>
            </span>
            <span data-readout-live hidden className="text-slate-200" />
          </p>
          <HistoryReadout />
        </figure>
      ) : null}
      {countsPrinted ? null : (
        <p className="text-xs text-slate-400">
          {missed} changes had no advance warning when scores moved across the line in a single month.
        </p>
      )}
    </div>
  );
}

/**
 * The paragraph, the table and the footnote. The footnote closed on `CALL_CHANGE_RULE`
 * while the body was /calibration's; on /history (2026-11-25) the track-record tiles
 * above state the rule, and it is printed once per page (lib/report/AGENTS.md).
 */
function ConfidenceRecordBody() {
  const record = loadRecord();
  if (!record) return null;
  const { bands, totals, baseRate } = record;
  const rows = toRows(bands);
  const thinnest = describeThinnestBand(rows);

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-200">
        <BaseRateSentence totals={totals} baseRate={baseRate} /> Every band below held more often than its
        published percent, and the two closest bands are out of order. Treat room before a change as a
        distance from the change line, not a probability.{thinnest ? ` ${thinnest}` : null}
      </p>

      <HeldByDistanceTable rows={rows} />

      <RecentYearParagraph />

      <p className="text-fluid-sm text-slate-400">A held month means conditions did not change.</p>
      <p className="text-fluid-sm text-slate-400" data-record-rescore>
        {describeCalibrationRescore({ held: totals.held, comparisons: totals.months })}
      </p>
    </div>
  );
}

/**
 * The recent year, graded under the same rule as the table, so the finding cannot quietly
 * become an old average. Unmeasured renders nothing: a year too thin to grade is a gap, not
 * a guess — the same rule the scheduled-runs section holds itself to.
 */
function RecentYearParagraph() {
  const drift = calculateCalibrationDrift();
  if (drift.status === "unmeasured") return null;

  const clause = (band: (typeof drift.bands)[number]) =>
    `${band.held} of ${band.months} in the ${bandLabel(band.from, band.to)} band against a published ${band.publishedPercent}%`;

  if (drift.status === "stable") {
    return (
      <p className="text-sm text-slate-200">
        The finding holds in the recent year too. Across the most recent twelve month-end readings,
        every band with a comparison still held more often than the percent said:{" "}
        {listClauses(drift.bands.map(clause))}.
      </p>
    );
  }

  return (
    <p className="text-sm text-slate-200">
      The most recent twelve month-end readings break the pattern above:{" "}
      {listClauses(drift.bands.filter((band) => !band.percentUnderstates).map(clause))}. The finding covers the whole record and doesn&rsquo;t hold for this year.
    </p>
  );
}

/**
 * The calibration study's table, a section of /history since 2026-11-25 (`CalibrationStudy`).
 * It had its own URL, /calibration, whose intro said what the room measures; on /history
 * the section says it itself, in `description`.
 */
export function ConfidenceRecordSection({ description }: { description?: string } = {}) {
  if (!loadRecord()) return null;

  return (
    <ReportSection id="confidence-record" title={CONFIDENCE_RECORD_TITLE} description={description}>
      <ConfidenceRecordBody />
    </ReportSection>
  );
}
