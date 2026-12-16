import Link from "next/link";
import type { ReactNode } from "react";
import { UrlDetails } from "../ui/urlDetails";
import { HomeSection } from "./HomeSection";
import { Sparkline, interquartileRange, sparklineDomain, type SparklinePoint } from "../ui/sparkline";
import { ScoreLadder } from "../ui/scoreLadder";
import { GovernedAreas } from "../ui/governedAreas";
import { SignalContextDetails } from "../ui/plainLanguage";
import { signalPlainEnglish } from "../../../lib/report/signalTranslations";
import type { ScoreMoveRanges } from "../../../lib/report/marketMoveScale";
import type { RegimeKey } from "../../../lib/types";
import { TrendGlyph, trendToneClass } from "../illustrations/TrendGlyph";
import { HOME_DECISION_PARAM, HOME_SECTIONS, buildHomeViewHref, changedHeading, type SignalChangeRow } from "../../../lib/report/home/homeSectionModel";
import { comparisonBasis, type ComparisonBasis } from "../../../lib/report/comparisonBasis";
import { describeSignalMoveMeaning, type SignalMoveMeaning } from "../../../lib/report/signalMoveMeaning";
import { INPUT_TRAIL_PARAM, type InputTrail, type InputTrailKey, type InputTrailSpan } from "../../../lib/report/home/inputTrail";
import { areasMovedBy } from "../../../lib/report/signalFlow";
import type { DecisionArea } from "../../../lib/report/boundedDecisionRules";
import { InputTrailChart } from "../ui/inputTrail";
import { DatedText, type KnownDate } from "../ui/datedText";
import { ChosenAreaScope, MovesChosenArea } from "./homeView";
import { quietUnlessMoves } from "./chosenAreaInk";
import { DefinedTerm, type DefinedTermKey } from "../ui/definedTerm";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../ui/dataTable";

/* The table inside the scope that carries the open area, where the rows follow one. */
const TableScope = ({ follows, initial, children }: { follows: boolean; initial: DecisionArea | null; children: ReactNode }) =>
  follows ? <ChosenAreaScope param={HOME_DECISION_PARAM} initial={initial}>{children}</ChosenAreaScope> : <>{children}</>;

/* The rows whose plain name needs its market name beside it, tap to read. */
const SIGNAL_ROW_TERMS: Partial<Record<SignalChangeRow["key"], DefinedTermKey>> = {
  baseRate: "base-rate",
  curveSlope: "curve-slope",
};

const SIGNAL_ROW_IDS: Record<SignalChangeRow["key"], string> = {
  tightness: "signal-funding-pressure",
  riskAppetite: "signal-risk-appetite",
  baseRate: "signal-base-rate",
  curveSlope: "signal-curve-slope",
};

/**
 * Movement: one row per signal, each opening on what the move means in everyday
 * words and, for the two composite scores, the score on its ladder. The hero's
 * three readout cells and the Key drivers card both drew these same four
 * readings; this is the one drawing. The section opens on the table
 * (2026-10-09): its lead sentence restated the card ("Since Sep 30, conditions
 * changed from Cloudy to Freezing"), and the areas' own rows say which lines
 * each move crossed. A read with no previous week still gets one sentence saying
 * so, instead of four empty rows saying nothing.
 *
 * Every term defines itself in its row (the scale note, what the score means
 * at its level, the line names on the ladder), so the section no longer ends
 * by sending a reader to a glossary.
 *
 * The row leads with the meaning (2026-11-03): "Money got easier to raise.",
 * "Borrowing got slightly cheaper.", "No real change." (`signalMoveMeaning.ts`
 * sets the size words). It was a column of from-chips ("from 40 ↘") beside the
 * ladder, which a reader without macro background could not turn into anything,
 * and which repeated the ladder's own hollow-dot key ("Sep 29: 40"). The numbers
 * stay, second: on the ladder for a score, in the value cell for a market input.
 * The ladders' hollow dot and an input's earlier value name the reading they
 * compare with: last week's published brief, or the previous month-end where
 * there is none.
 */
const meaningOf = (row: SignalChangeRow, basis: ComparisonBasis) =>
  describeSignalMoveMeaning({
    key: row.key,
    value: row.value,
    delta: row.delta,
    saturated: row.saturatedPressure !== undefined,
    basis,
  });

const MoveMeaning = ({ row, meaning, quiet = "" }: { row: SignalChangeRow; meaning: SignalMoveMeaning; quiet?: string }) => {
  /* A score held at the top of its scale is not "unchanged": it cannot show a
     rise (2026-10-14). A flat "No change" said "no move" a row before the note
     that said the move was hidden, at the moment conditions were most extreme. */
  if (meaning.capped) {
    return (
      <p className="weather-caveat-mark text-sm font-medium text-caveat-fg" data-delta-capped data-move-meaning={row.key}>
        {meaning.text}
      </p>
    );
  }
  return (
    <p
      className={`flex items-baseline gap-1.5 text-sm font-medium ${trendToneClass(meaning.direction, row.increaseIsPositive)} ${quiet}`.trim()}
      data-move-meaning={row.key}
    >
      {meaning.direction === "flat" ? null : <TrendGlyph direction={meaning.direction} className="h-3 w-3 shrink-0 self-center" />}
      <span>{meaning.text}</span>
    </p>
  );
};

/** A history is a shape only with at least three actual readings. */
function MonthEndHistory({ points, label, showLabel = false }: { points?: readonly SparklinePoint[]; label: string; showLabel?: boolean }) {
  if (!points || points.length < 3) return null;
  return (
    <figure className="weather-signal-history mt-4 whitespace-normal text-slate-400">
      {showLabel ? <p className="mb-2 text-fluid-sm text-slate-300">{label}</p> : null}
      <Sparkline
        points={points}
        label={`${label}, month-end history`}
        domain={[0, 100]}
        band={interquartileRange(points.map((point) => point.value))}
        widthEm={9}
      />
      <figcaption className="mt-2 text-fluid-nano">Month-end · 0–100</figcaption>
    </figure>
  );
}

/** Compact small-multiples grid of the raw inputs behind the scores, autoscaled per series. */
function InputHistoryGrid({ series }: { series: readonly { key: string; label: string; term?: string; points: readonly SparklinePoint[] }[] }) {
  const usable = series.filter((entry) => entry.points.length >= 3);
  if (usable.length === 0) return null;
  return (
    <div className="weather-input-history mt-4" data-testid="input-history-grid">
      <p className="mb-2 text-fluid-sm font-medium text-slate-300">Inputs over the last ~90 days</p>
      <ul className="weather-grid gap-x-4 gap-y-3 [--col-min:10rem]">
        {usable.map((entry) => (
          <li key={entry.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-fluid-nano text-slate-300" title={entry.term}>
                {entry.label}
              </span>
            </div>
            <Sparkline
              points={entry.points}
              label={`${entry.label}, trailing ~90 days`}
              widthEm={8}
              tone="unchanged"
            />
            <p className="mt-1 text-fluid-nano tabular-nums text-slate-400">
              Range {sparklineDomain(entry.points.map((point) => point.value))
                .map((value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value))
                .join("–")}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function WhatChangedSection({
  moveRanges,
  feelsLike,
  rows,
  lead,
  comparisonUnavailable,
  basis = comparisonBasis(),
  heading,
  history,
  historyCaveat,
  inputHistory,
  inputTrails,
  compact = false,
  historyOpen = false,
  drawnAbove = false,
  followsArea = false,
  chosenArea,
  query,
  dates,
}: {
  /** The guidance block above draws both scores on their ladders from `md` up; this table keeps its ladders for a phone, where the block draws one. */
  drawnAbove?: boolean;
  /**
   * On `/` (2026-11-18), the rows follow the area open on the brief: a row that moves it
   * says so in its own line, the area's name in full ink, and a row that does not is set
   * in the lower ink. Nothing is hidden and no heading is added. The picker can open
   * another area after the page loads, so the ink is read off `ChosenAreaScope`, not
   * decided here. The two trails switch their reach in place there too (`?trail=`).
   */
  followsArea?: boolean;
  /** The area open when the page was rendered (`resolveHomeDecision`). */
  chosenArea?: DecisionArea;
  /** The page's query, so the trails' "Last 3 months · Since 2012" links keep the rest of the view. */
  query?: Readonly<Record<string, string | undefined>>;
  /** How far the record's months moved each score, for its ladder. */
  moveRanges?: ScoreMoveRanges | null;
  /** The reading with the left-out inputs counted, where its conditions differ. */
  feelsLike?: { regime: RegimeKey; tightness: number; riskAppetite: number } | null;
  rows: readonly SignalChangeRow[];
  compact?: boolean;
  historyOpen?: boolean;
  /** Month-end history on a shared 0–100 scale; never presented as weekly observations. */
  history?: Partial<Record<SignalChangeRow["key"], readonly SparklinePoint[]>>;
  historyCaveat?: string | null;
  /** Trailing ~90-day history of the raw inputs behind the scores, autoscaled per series. */
  inputHistory?: readonly { key: string; label: string; term?: string; points: readonly SparklinePoint[] }[];
  /** The two market inputs' daily readings, each ending at the value its row prints (`buildInputTrails`). */
  inputTrails?: Partial<Record<InputTrailKey, InputTrail>>;
  /**
   * The answer to the heading's question, over the table (2026-11-18): how the two scores
   * moved (`describeScoreChanges`), or that there was nothing to compare with.
   */
  lead?: string;
  comparisonUnavailable: boolean;
  /** The earlier reading the rows are compared with; "last week" when the week does not date it. */
  basis?: ComparisonBasis;
  /** "What’s changed since Aug 31?": the heading names the reading the move is measured from. */
  heading?: string;
  /** The earlier reading's date as the page prints it ("Aug 31"), with its ISO date, for `<time>`. */
  dates?: readonly KnownDate[];
}) {
  const meanings = new Map(rows.map((row) => [row.key, meaningOf(row, basis)] as const));
  /* A score that moved enough to say so goes first; one whose row says "No real
     change." keeps its place, or the table opened on a row with nothing to say. */
  /* The two scores always print: their ladders are the page's drawing of the lines. A
     raw input that did not move has nothing to say this week (2026-11-05). */
  const movingRows = rows.filter((row) => row.key === "tightness" || row.key === "riskAppetite" || row.delta !== 0);
  const displayRows = compact
    ? [...movingRows].sort((a, b) => {
        const priority = (row: SignalChangeRow) =>
          row.key === "tightness" || row.key === "riskAppetite"
            ? (meanings.get(row.key)?.direction ?? "flat") === "flat" ? 1 : 0
            : 2;
        return priority(a) - priority(b);
      })
    : movingRows;
  const hasHistory = Object.values(history ?? {}).some((points) => points.length >= 3)
    || (inputHistory ?? []).some((entry) => entry.points.length >= 3);
  /* The second column carries the two scores' ladders and the inputs' trails. From
     `md` up the rail draws the scores, so on a week where no input moved (a quiet
     week keeps only the two scores) no row would use it: the header and its column
     go with the cells rather than reserving a gutter over nothing. */
  const hasReadingColumn = displayRows.some((row) => !(drawnAbove && (row.key === "tightness" || row.key === "riskAppetite")));
  /* The areas each row moves, by the feeds the /signals diagram draws. */
  const movedBy = (row: SignalChangeRow) => areasMovedBy(row.key, typeof row.value === "number" ? row.value : null);
  /* Each reach's link lands on the row it was pressed in, keeping the rest of the view. */
  const trailHrefs = (key: SignalChangeRow["key"]): Record<InputTrailSpan, string> => ({
    daily: buildHomeViewHref(query, { [INPUT_TRAIL_PARAM]: null }, SIGNAL_ROW_IDS[key]),
    "since-2012": buildHomeViewHref(query, { [INPUT_TRAIL_PARAM]: "since-2012" }, SIGNAL_ROW_IDS[key]),
  });
  return (
    <HomeSection
      id={HOME_SECTIONS.changed.id}
      heading={heading ?? changedHeading(basis)}
      lead={lead}
      dates={dates}
      surface="sheet"
      /* In the reader's order: first what moved (the evidence), then what
         that changes (the consequences by area). Keeps DOM and visual order aligned. */
    >
      {/* On phones each signal, its meaning and its ladder get the full measure.
          The meaning sits under the name, not in a column of its own, so it
          leads the row at every width: as a middle column it printed after the
          score's fold on a phone. */}
      <TableScope follows={followsArea} initial={chosenArea ?? null}>
        <DataTable
          scroll="x-from-md"
          variant="ledger"
          stack
          className="weather-signal-table text-sm md:min-w-[42rem] md:table-fixed"
          data-testid="what-changed-table"
          caption={`How each signal compares with ${basis.reference}, and where it stands now`}
        >
          {/* The signal column carries the meaning, the scale note and what the
              score means at its level, so it needs room: left to itself the
              browser gave it the width of its longest word and wrapped the notes
              one word per line. */}
          <colgroup className="max-md:hidden">
            <col />
            {/* The reading column is the width its trail needs (11em chart plus its
                pills); the signal column takes the rest, so the meaning lines stop
                wrapping into a narrow gutter and the table stops reserving a wide
                empty cell beside the scores, which the call already draws. */}
            {hasReadingColumn ? <col className="w-[18rem]" /> : null}
          </colgroup>
          <DataTableHead stack rowClassName="border-b-2 border-[color:var(--border-default)] text-xs text-[var(--app-text-muted)]">
            <DataTableColumnHeader className="py-2 pr-3 font-medium">Signal</DataTableColumnHeader>
            {hasReadingColumn ? <DataTableColumnHeader className="py-2 font-medium">Where it stands</DataTableColumnHeader> : null}
          </DataTableHead>
          <DataTableBody stack>
            {displayRows.map((row) => {
              const moves = movedBy(row);
              const isScore = row.key === "tightness" || row.key === "riskAppetite";
              /* From `md` up the call's rail draws both scores on their ladders, so a
                 score row has nothing to put in the reading column. It spans the table
                 instead of reserving a wide empty cell beside a header ("Where it
                 stands") that names a drawing the row does not carry (2026-12-02). The
                 phone keeps the cell: the table is a stack there and the ladder is the
                 only drawing of the score. */
              const merged = drawnAbove && isScore;
              /* The lower ink, whenever the open area is one this row does not move. */
              const quiet = followsArea ? quietUnlessMoves(moves) : "";
              /* A clipped score cannot move, so its row would read flat at the moment
                 conditions are most extreme. The note says why, with the uncapped
                 number. On the phone the ladder's key already reads "Uncapped 128, past
                 100"; it belongs in the row's text at `md` up, where the rail draws the
                 score and this table's ladder is gone. */
              const saturationNote = row.saturatedPressure !== undefined ? (
                <p
                  className={`weather-caveat-mark max-w-[48ch] text-xs text-caveat-fg ${merged ? "max-md:hidden" : ""}`.trim()}
                >
                  {/* The meaning beside it already says the score is at its top when it
                      held there (2026-11-11), so the note gives only the uncapped number. */}
                  {!comparisonUnavailable && (meanings.get(row.key) ?? meaningOf(row, basis)).capped
                    ? null
                    : "This is as high as the score goes. "}
                  Uncapped it would be {row.saturatedPressure.toFixed(0)}, so a further rise can&rsquo;t show here.
                </p>
              ) : null;
              return (
              <DataTableRow
                key={row.key}
                id={SIGNAL_ROW_IDS[row.key]}
                className="border-b border-[color:var(--border-faint)] align-top last:border-b-0 max-md:grid max-md:grid-cols-1 max-md:gap-y-3 max-md:py-4"
                data-signal={row.key}
                data-input={compact && !isScore ? "" : undefined}
                data-moves={followsArea ? moves.join(" ") : undefined}
              >
                <DataTableRowHeader colSpan={merged && hasReadingColumn ? 2 : undefined} className={`py-2.5 pr-4 align-top font-semibold text-slate-100 max-md:p-0 ${quiet}`.trim()}>
                  {/* A reading measure, so a row that spans the table keeps its fold key
                      beside the text it opens instead of at the far edge of the sheet. */}
                  <div className="max-w-[64ch] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <Link
                        href={`/signals#${row.key}`}
                        className={`weather-hit text-base font-semibold text-slate-100 hover:text-sky-300 underline decoration-slate-600 hover:decoration-sky-400 underline-offset-2 transition-colors ${quiet}`.trim()}
                        title={`View ${row.label} evidence and historical charts`}
                      >
                        {row.label}
                      </Link>
                      {(() => {
                        /* On the home page the row says what the signal is in its own line,
                           so the popover would say it twice. */
                        const term = compact ? undefined : SIGNAL_ROW_TERMS[row.key];
                        return term ? (
                          <span className="text-xs font-normal text-slate-400">
                            <DefinedTerm term={term} label={`What is the ${row.label.toLowerCase()}?`}>
                              What is this?
                            </DefinedTerm>
                          </span>
                        ) : null;
                      })()}
                      {compact && isScore && (history?.[row.key]?.length ?? 0) >= 3 ? (() => {
                        const points = history?.[row.key] ?? [];
                        const refLine = row.lines?.find((line) => line.kind === "pause") ?? row.lines?.find((line) => line.kind === "callChange");
                        const latestValue = typeof row.value === "number" ? row.value : points[points.length - 1]?.value;
                        const crossed = refLine !== undefined && typeof latestValue === "number"
                          ? (row.increaseIsPositive ? latestValue < refLine.value : latestValue > refLine.value)
                          : false;
                        return (
                          <span
                            className="inline-flex items-center gap-1.5 text-slate-400"
                            data-inline-signal-sparkline={row.key}
                            title={`${row.label} month-end trend (0–100)`}
                          >
                            <Sparkline
                              points={points}
                              label={`${row.label}, month-end trend`}
                              domain={[0, 100]}
                              widthEm={6.5}
                              tone={crossed ? "caution" : "unchanged"}
                              reference={refLine ? { value: refLine.value, crossed } : undefined}
                              decorative
                            />
                          </span>
                        );
                      })() : null}
                    </div>
                    {/* What the signal is, in one line under its name (2026-12-08): on the
                        home page it sat in a fold ("What the score means") on the score rows
                        and behind a popover on the inputs, a press away on every row. */}
                    {compact ? (
                      <p className="text-fluid-nano font-normal text-slate-400" data-signal-in-brief={row.key}>
                        {signalPlainEnglish[row.key].inBrief}
                      </p>
                    ) : null}
                    {/* With nothing to compare, the lead over the table says so once. */}
                    {comparisonUnavailable ? null : <MoveMeaning row={row} meaning={meanings.get(row.key) ?? meaningOf(row, basis)} quiet={quiet} />}
                    {/* An input that moves the open area says so in its own line, through the
                        score it feeds; a score's own "Affects:" line names its areas already. */}
                    {followsArea && !isScore ? (
                      <MovesChosenArea param={HOME_DECISION_PARAM} initial={chosenArea ?? null} areas={moves} />
                    ) : null}
                    {row.key === "tightness" || row.key === "riskAppetite" ? (
                      <GovernedAreas metric={row.key} target="table" followsChosen={followsArea} />
                    ) : !compact && row.key === "baseRate" ? (
                      <span className="block text-fluid-nano font-normal text-slate-400">
                        Feeds into <a href="#signal-funding-pressure" className="weather-hit underline decoration-slate-600 underline-offset-2 hover:text-sky-300">Funding pressure</a>
                      </span>
                    ) : !compact && row.key === "curveSlope" ? (
                      <span className="block text-fluid-nano font-normal text-slate-400">
                        Feeds into <a href="#signal-risk-appetite" className="weather-hit underline decoration-slate-600 underline-offset-2 hover:text-sky-300">Risk appetite</a>, and{" "}
                        <a href="#signal-funding-pressure" className="weather-hit underline decoration-slate-600 underline-offset-2 hover:text-sky-300">Funding pressure</a> once inverted
                      </span>
                    ) : null}
                    {/* Which inputs took the score from the earlier reading to
                        this one. The meaning above says which way and how far;
                        without this a 27-point move reads as the market having
                        moved 27 points, when part of a score's move can be an
                        input the earlier score never had. */}
                    {row.movement ? (
                      <p className="text-fluid-sm font-normal leading-relaxed text-slate-300" data-movement={row.key}>
                        <span className="text-slate-400">What moved it: </span>
                        {row.movement}
                      </p>
                    ) : null}
                    {/* What the score captures and what this reading means, folded so the
                        table scans. */}
                    {!compact ? <SignalContextDetails
                      signalKey={row.key}
                      score={typeof row.value === "number" ? row.value : undefined}
                      scaleLabel={row.scaleLabel}
                    /> : null}
                    {merged ? saturationNote : null}
                  </div>
                </DataTableRowHeader>
                <DataTableCell className={`py-2.5 max-md:p-0 md:min-w-[14rem] ${merged ? "md:hidden" : ""}`.trim()}>
                  {row.lines && typeof row.value === "number" ? (
                    <div className="space-y-2">
                      {/* The ladder opens what the name beside it opens (2026-11-03): a
                          bar reads as something to press. Out of the tab order, since
                          the name is the same link. */}
                      <Link href={`/signals#${row.key}`} tabIndex={-1} className="block no-underline hover:brightness-110">
                        <ScoreLadder
                          label={<span className="sr-only">{row.label}</span>}
                          value={row.value}
                          previous={comparisonUnavailable ? null : row.previous}
                          previousLabel={basis.label}
                          lines={row.lines}
                          monthRange={row.key === "tightness" || row.key === "riskAppetite" ? moveRanges?.[row.key] : null}
                          feelsLike={
                            feelsLike && (row.key === "tightness" || row.key === "riskAppetite") && feelsLike[row.key] !== row.value
                              ? { value: feelsLike[row.key], regime: feelsLike.regime }
                              : null
                          }
                          /* The note under it gives the number; the ladder puts it on the scale. */
                          uncapped={row.saturatedPressure ?? null}
                        />
                      </Link>
                      {saturationNote}
                    </div>
                  ) : (
                    /* An input, not a score: this week's value, and the earlier one
                       where it moved, in the hollow-dot key's words ("Sep 29: 4.11").
                       The guidance is decided on the two scores it feeds. "No line of
                       its own" was false for the base rate, which funding pressure
                       judges against a line. */
                    <div className="space-y-1 text-xs text-slate-500">
                      {(() => {
                        const trail = row.key === "baseRate" || row.key === "curveSlope" ? inputTrails?.[row.key] : undefined;
                        const showPrevious = !comparisonUnavailable && row.delta !== null && row.delta !== 0 && row.previousLabel;
                        return (
                          <>
                            {/* The figure and the earlier reading are the trail's label; the
                                hollow ring before the earlier one keys its tick on the line. */}
                            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums">
                              <span className={`text-sm text-slate-200 ${quiet}`.trim()}>{row.valueLabel}</span>
                              {showPrevious ? (
                                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                                  {trail?.comparison ? (
                                    <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full border-[1.5px] border-slate-400" />
                                  ) : null}
                                  <span><DatedText text={`${basis.label}: ${row.previousLabel}`} dates={dates} /></span>
                                </span>
                              ) : null}
                            </span>
                            {trail ? (
                              <InputTrailChart
                                trail={trail}
                                label={row.label}
                                param={followsArea ? INPUT_TRAIL_PARAM : undefined}
                                spanHrefs={trailHrefs(row.key)}
                              />
                            ) : null}
                          </>
                        );
                      })()}
                      {compact ? null : (
                        <span className="block">
                          {row.key === "baseRate"
                            ? "Feeds into funding pressure, so it counts through that score."
                            : "Feeds into both scores, so it counts through them."}
                        </span>
                      )}
                    </div>
                  )}
                  {!compact ? <MonthEndHistory points={history?.[row.key]} label={row.label} /> : null}
                </DataTableCell>
              </DataTableRow>
              );
            })}
          </DataTableBody>
        </DataTable>
      </TableScope>
      {compact && hasHistory ? (
        <UrlDetails queryKey="inputs" initialOpen={historyOpen}
          summary="Score history and market inputs" summaryClassName="weather-hit text-fluid-sm text-slate-300">
          <div className="space-y-4 pt-3">
            <div className="flex flex-wrap gap-8">
              {rows.map((row) => <MonthEndHistory showLabel key={row.key} points={history?.[row.key]} label={row.label} />)}
            </div>
            {historyCaveat ? <p className="text-fluid-sm text-slate-400">{historyCaveat}</p> : null}
            {inputHistory ? <InputHistoryGrid series={inputHistory} /> : null}
          </div>
        </UrlDetails>
      ) : <>
        {historyCaveat && Object.values(history ?? {}).some((points) => points.length >= 3) ? (
          <p className="text-fluid-sm text-slate-400">{historyCaveat}</p>
        ) : null}
        {inputHistory ? <InputHistoryGrid series={inputHistory} /> : null}
      </>}
    </HomeSection>
  );
}
