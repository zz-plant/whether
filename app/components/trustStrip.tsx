import { DefinedTerm } from "./ui/definedTerm";
import Link from "next/link";
import { MARGIN_LABEL, NEXT_CHANGE_LABEL, formatMarginBand, formatMarginReading, type MarginReading } from "../../lib/report/wording/reportFormatting";
import { NOT_COUNTED_REASON, SCORING_BASIS_LABEL, type ScoringBasisKey } from "../../lib/report/scores/scoringBasis";
import { MarkReadout } from "./ui/markReadout";
import { DatedText } from "./ui/datedText";

/**
 * Freshness and confidence, once, in the same place on every reading route.
 *
 * They were a chip in the homepage toolbar with a popover, a five-cell strip
 * on /trust, a provenance strip on several /operate and /signals panels, and a
 * stamp line at the bottom of every export. Trust information is a
 * precondition to acting, so it sits directly under the h1 on every route
 * that renders a reading, read once, and /trust keeps the full explanation
 * below its own copy of it.
 */
/** One month-end behind the base rate: its month, whether conditions held a month later, and that month in the time machine. */
export type BaseRateMark = { asOf: string; held: boolean; label: string; href: string };

export type TrustStripProps = {
  recordDateLabel: string;
  /** True when every source answered live for this reading. */
  sourcesLive: boolean;
  /** One phrase for the sources cell, e.g. "All sources live" or "Saved copy from Sep 12". */
  sourcesLabel: string;
  /** The published band (the API's `confidence`); it sets the margin cell's tone. */
  confidenceLabel: "HIGH" | "MED" | "LOW";
  /**
   * The margin in the nearer score's own points (`resolveNearestLineMargin`);
   * null when an input was imputed, which the cell says instead of a distance.
   * Absent where the caller holds no scores, and the cell prints the band.
   */
  margin?: MarginReading | null;
  /** Whether the call could change at the next reading; said in the margin cell, after the distance. */
  couldChangeNextWeek: boolean;
  /** Why it could, when the distance does not already say: "a change is waiting on a second reading". */
  changeReason?: string;
  /** The reading is a saved copy, not this week's: the margin cell says nothing about next week. */
  savedCopy?: boolean;
  /**
   * The card this strip sits on already says how current the sources are and which inputs are
   * left out (`describeHeroConfidence`'s "Before you act"), so the strip doesn't say it again.
   */
  caveatsOnCard?: boolean;
  /** The report intro on a task page keeps freshness and scoring warnings. */
  sourceSummary?: boolean;
  /**
   * How often conditions held at this distance, from the month-end record
   * (`calibrationForDistance`). A historical count, not a probability: the brief
   * quotes its own base rate rather than leaving the reader to find /calibration.
   * `marks` are the same months, oldest first, drawn as one square each beside the
   * count (2026-11-18).
   */
  baseRate?: { held: number; months: number; marks?: readonly BaseRateMark[] } | null;
  /**
   * Which inputs set the scores (`resolveScoringBasis`): the cell's value, and
   * after it what the inputs left out would do to a line, where they would
   * move one ("Startup-market inputs would put risk appetite at 49, below its
   * change line"). `note` is the one place a page says why its conditions
   * differ from the published week's, where the basis is the reason.
   */
  basis: {
    key: ScoringBasisKey;
    value: string;
    warning: string | null;
    /** The warning in four words, for the phone line (`ScoringBasis.warningShort`). */
    warningShort?: string | null;
    /** What counting the left-out inputs would change (`ScoringBasis.consequence`). */
    consequence?: string | null;
    /** The card states what counting them would change, so the strip names the inputs and stops there. */
    consequenceOnCard?: boolean;
    note?: string | null;
    omitReason?: boolean;
  };
  /** Where the full explanation lives. Omit on /signals, which holds it. */
  href?: "/signals#source-board";
  /** How the strip sits below `sm`. "grid" (the default) is the two-column
   *  grid, label over value. "line" runs the pairs as one wrapped line and,
   *  when the strip links to /trust, leaves out the sources cell while every
   *  source is live: the report intro's job on a phone is to orient, and
   *  /trust is one tap away. The margin cell always prints, because it says
   *  whether the call could change next week. */
  phoneLayout?: "grid" | "line";
  /** On a phone artifact, the values explain themselves; retain secondary labels for assistive tech. */
  compactLabels?: boolean;
  /** The reading's regime. With it, the margin names the conditions across the nearer line. */
  regime?: string;
  className?: string;
};

const upperFirst = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

/** What the margin cell prints: the nearer score and its points, or why there is no distance to print. */
const describeMarginCell = (
  margin: TrustStripProps["margin"],
  confidenceLabel: TrustStripProps["confidenceLabel"],
  regime: string | undefined,
) => {
  if (margin === null) return "Can't tell: an input is missing";
  return margin ? formatMarginReading(margin, regime) : formatMarginBand(confidenceLabel);
};

/* "Not expected", not "No": the boolean says nothing is near its line *this*
   reading, which is an expectation, not a promise. */
const describeNextWeek = (couldChangeNextWeek: boolean, changeReason: string | undefined) =>
  couldChangeNextWeek
    ? (changeReason ? `Could change next week: ${changeReason}` : "Could start to change next week")
    : "Not expected to change next week";

export function TrustStrip({
  recordDateLabel,
  sourcesLive,
  sourcesLabel,
  confidenceLabel,
  margin,
  couldChangeNextWeek,
  changeReason,
  savedCopy = false,
  sourceSummary = false,
  caveatsOnCard = false,
  baseRate,
  basis,
  href,
  phoneLayout = "grid",
  compactLabels = false,
  regime,
  className = "",
}: TrustStripProps) {
  /* The warning carries its reason: which inputs were left out is not useful
     without why (2026-10-14). When omitReason is true (e.g. hero when publishedNotice already explains it),
     we keep warning but avoid duplicate repetition. */
  /* A strip that links to /trust says what the left-out inputs would change, not how
     (2026-11-03): "Counted, conditions would be Freezing." beside "Startup-market inputs
     left out". The arithmetic and the reason are /trust's, one tap away. */
  const consequenceFirst = Boolean(href && (basis.consequence || basis.consequenceOnCard) && basis.warningShort);
  const basisDetail = (
    consequenceFirst
      ? [basis.consequenceOnCard ? null : basis.consequence, basis.note]
      : [basis.warning, basis.warning && !basis.omitReason ? NOT_COUNTED_REASON : null, basis.note]
  )
    .filter((part): part is string => Boolean(part))
    .join(" ");
  /* On the phone line, with /trust a tap away and no note to carry, the warning's short
     form: the full sentence and its reason ran four lines of a report intro under a
     15px title (2026-10-27), so the intro was mostly caveat. The diamond stays on it. */
  const basisShort =
    !consequenceFirst && phoneLayout === "line" && href && basis.warningShort && !basis.note ? basis.warningShort : null;
  /* `routine`: the fact is in the state a reader does not need to act on.
     Only the phone line leaves those out, and only when the strip links to
     the page that states them; an exception (cached sources, Low confidence)
     always prints. */
  const cells: {
    label: string;
    value: string;
    detail?: string;
    /** Which fact the detail is, for a reader of the markup: the next-week forecast, or the basis's warning. */
    detailKind?: "next-week" | "basis";
    /** A historical count at the margin's distance, printed after the detail. */
    baseRate?: string;
    /** The months that count is made of, drawn beside it. */
    baseRateMarks?: readonly BaseRateMark[];
    /** `caveat`: read this reading with care (the caveat diamond); `easing`: in the state it should be (a filled dot, lit). Never the crossed red, which is for lines. */
    tone?: "caveat" | "easing";
    routine?: boolean;
    /** The distance to a change, under whichever of its two labels fits the value. */
    isMargin?: boolean;
  }[] = [
    /* "Data as of": the date the guidance rests on. The report intro's other date
       is when the sources were last checked, and it says so (2026-10-09). */
    { label: "Data as of", value: recordDateLabel },
    { label: "Sources", value: sourcesLabel, tone: sourcesLive ? "easing" : "caveat", routine: sourcesLive },
    /* The margin, in points, where "Confidence: Low" stood: the number was always a
       distance from the change line, never a probability (/calibration). Whether
       the call could change next week is the same distance read as a forecast, so
       it is said in this cell, after the points, rather than as a fourth cell
       answering "Yes" beside "1 pt from its change line" (2026-10-09). It always
       prints, because whether the call holds is the fact a phone reader needs. */
    {
      label: margin ? NEXT_CHANGE_LABEL : MARGIN_LABEL,
      isMargin: true,
      value: describeMarginCell(margin, confidenceLabel, regime),
      ...(savedCopy ? {} : { detail: describeNextWeek(couldChangeNextWeek, changeReason), detailKind: "next-week" as const }),
      ...(baseRate
        ? {
            baseRate: `At this distance, conditions stayed the same in ${baseRate.held} of ${baseRate.months} months`,
            ...(baseRate.marks?.length === baseRate.months ? { baseRateMarks: baseRate.marks } : {}),
          }
        : {}),
      tone: confidenceLabel === "LOW" || couldChangeNextWeek ? "caveat" : undefined,
    },
    /* Which inputs set the scores, on every call (2026-10-09). Routine on the
       record's own inputs with nothing left out that would move a line: the
       phone line folds it like live sources, and /trust is one tap away. A
       warning, a stored reading scored on more inputs than the record, or the
       note on why the published week differs always prints. */
    {
      label: SCORING_BASIS_LABEL,
      value: consequenceFirst && basis.warningShort ? upperFirst(basis.warningShort) : basis.value,
      ...(basisDetail ? { detail: basisDetail, detailKind: "basis" as const } : {}),
      tone: basisDetail || basis.consequenceOnCard || basis.key === "extended" ? "caveat" : undefined,
      routine: !basisDetail && !basis.consequenceOnCard && basis.key === "record",
    },
  ];
  /* A phone wraps the four pairs, and a label told from a value only by its
     shade then reads into the next pair: "Confidence High Could change next
     week Not expected". Below `sm` each pair is a cell of a two-column grid,
     label over value; from `sm` they run on one line, a pair kept tighter than
     the gap between pairs.

     The "line" layout keeps the pairs apart with a dot instead, which each
     cell after the first draws before itself. No space sits on either side of
     the dot, so a wrap can only fall inside a label or a value and never
     strands a dot at the start of a line (the defect the footer's separators
     had). A space between label and value keeps the copied text readable. */
  const line = phoneLayout === "line";
  /* Routine cells leave a strip that links to /trust at every width (2026-11-03), not
     only on the phone line: "Sources: Live" and "Based on: The same data we used for
     past months" are method a reader cannot act on, and /trust states them. */
  const foldRoutine = Boolean(href);
  const layout = line
    ? "text-xs max-sm:leading-5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-1"
    : "grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-1";
  const cellLayout = line
    ? "max-sm:inline max-sm:not-first:before:mx-1.5 max-sm:not-first:before:text-slate-600 max-sm:not-first:before:content-['·'] sm:flex sm:flex-row sm:items-baseline sm:gap-1.5"
    : "flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-1.5";
  /* A note on why the published week differs is said nowhere else, so its cell stays. */
  const saidOnCard = (label: string) =>
    caveatsOnCard && (label === "Sources" || (label === SCORING_BASIS_LABEL && !basis.note));
  const termLayout = line ? "max-sm:inline " : "";
  return (
    <div className={`${layout} ${className}`.trim()} data-trust-strip>
      <dl className="contents">
        {cells.filter((cell) => !(foldRoutine && cell.routine) && !saidOnCard(cell.label) && !(sourceSummary && cell.isMargin)).map((cell) => (
          /* The margin cell carries two facts, so on the phone grid it takes the
             row the could-change cell used to share with it. */
          <div
            key={cell.label}
            className={`${cellLayout}${!line && cell.detail ? " max-sm:col-span-2" : ""}`}
          >
            {/* On the one-line phone layout the label and value are told apart by shade
                alone, so "Could change next week Risk appetite is 2 pts" ran together. */}
            {/* A label never wraps: beside a long value ("Scored on" before a warning) it
                broke onto two lines and read as two labels. */}
            <dt className={`${compactLabels && line && cell.label !== "Data as of" ? "max-sm:sr-only " : ""}${termLayout}${line ? "max-sm:after:content-[':'] " : ""}text-slate-500 sm:shrink-0 sm:whitespace-nowrap`}>
              {/* Tap-to-define on a strip that links to /trust (2026-11-03): the label is a coined term. */}
              {href && cell.isMargin ? <DefinedTerm term="confidence">{cell.label}</DefinedTerm> : cell.label}
            </dt>
            {line ? " " : null}
            {/* A state carries a mark as well as its ink (a lit dot when live, the
                caveat diamond when not), so "Some sources saved" and
                "2 pts from its line" read as flags at a glance and survive a
                greyscale screenshot. Each shape has one meaning across the site
                (§XIV's mark vocabulary); a pseudo-element, so the cell's text is
                still only its value. */}
            <dd
              className={`${termLayout}${
                cell.tone === "caveat"
                  /* The diamond is a 7px square turned 45°, so it overhangs its box by
                     about 1.5px each side; inline on the phone line that ate the space
                     after the label and printed "Sources:◇". */
                  ? `weather-caveat-mark font-medium text-caveat-fg ${line ? "max-sm:before:ml-0.5" : ""}`
                  : cell.tone === "easing"
                    ? "font-medium text-semantic-easing-fg before:mr-1.5 before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:bg-current before:align-middle before:content-['']"
                    : "font-medium text-slate-200"
              }`}
            >
              {cell.label === "Data as of" ? <DatedText text={cell.value} /> : cell.value}
              {cell.detail ? (
                <span
                  className="font-normal text-slate-400"
                  data-next-week={cell.detailKind === "next-week" ? "" : undefined}
                  data-basis-warning={cell.detailKind === "basis" ? "" : undefined}
                >
                  {/* The dot is bound on both sides (2026-10-29): as a text
                      separator it wrapped onto the phone line's value and left
                      "·" at the end of the line, the one place a separator dot
                      reads as a typo. NBSP keeps it with its word, so a wrap
                      falls before "value · detail" or inside the detail, never
                      between the dot and either side. */}
                  {"\u00A0·\u00A0"}
                  {cell.detailKind === "basis" && basisShort ? (
                    <>
                      <span className="sm:hidden" data-basis-short>
                        {basisShort}
                      </span>
                      <span className="max-sm:hidden">{cell.detail}</span>
                    </>
                  ) : (
                    cell.detail
                  )}
                </span>
              ) : null}
              {cell.baseRate ? (
                <span className="font-normal text-slate-500" data-base-rate>
                  {cell.baseRateMarks ? (
                    /* The squares lead the count, held on one line with the dot before them
                       and the count's first word. After the count, a full phone line broke
                       after the squares (a box is a break on either side) and stranded the
                       next cell's dot at the head of the line below. */
                    <>
                      <span className="whitespace-nowrap">
                        {"\u00A0·\u00A0"}
                        <BaseRateMarks marks={cell.baseRateMarks} />
                        {"\u00A0"}
                        {cell.baseRate.split(" ")[0]}
                      </span>
                      {cell.baseRate.slice(cell.baseRate.indexOf(" "))}
                    </>
                  ) : (
                    <>
                      {"\u00A0·\u00A0"}
                      {cell.baseRate}
                    </>
                  )}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {href ? (
        <>
          {line ? (
            <span aria-hidden="true" className="mx-1.5 text-slate-600 sm:hidden">
              ·
            </span>
          ) : null}
          <Link
            href={href}
            className={`weather-hit ${line ? "" : "col-span-2 justify-self-start "}text-slate-400 underline decoration-slate-600 underline-offset-4 hover:text-slate-200`}
          >
            How we work this out
          </Link>
        </>
      ) : null}
    </div>
  );
}

/* Past this many squares a row wraps; the top band holds 89 month-ends. */
const MARKS_PER_ROW = 30;

/**
 * The base rate drawn (2026-11-18): one square per month-end at this distance,
 * oldest first, filled where conditions held the next month and hollow where they
 * changed. "Held 7 of 10" is a fraction a reader has to picture; ten squares with
 * three open show it, and say when the three were. Each square names its month and
 * what happened, on hover, focus or a tap (`MarkReadout`), and opens that month in
 * the time machine. Ink only: held and changed are neither a condition nor a line.
 *
 * Text height and em-sized, so it sits in the sentence at every size the strip is
 * set in. A square's hit area reaches up and down to 44px; across, it is the
 * square and its gap, which is why a tap chooses the nearest square and opens nothing:
 * its words show with a 44px link that opens it (2026-11-25).
 *
 * Each square carries its month (`data-month`, `lib/monthCursor.ts`): pointing at one
 * shows that month on the record band, and a month read on the band, or stepped to
 * with `[` and `]`, rings its square here (month-active.css).
 */
export function BaseRateMarks({ marks }: { marks: readonly BaseRateMark[] }) {
  const firstYear = marks[0]?.asOf.slice(0, 4);
  const oneRow = marks.length <= MARKS_PER_ROW;
  return (
    <MarkReadout
      as="span"
      label={`The ${marks.length} months at this distance${firstYear ? ` since ${firstYear}` : ""}, oldest first. Filled means conditions were the same the next month`}
      className="inline-flex max-w-[24em] flex-wrap items-center gap-[0.2em] align-[-0.05em] whitespace-normal text-slate-400"
    >
      {marks.map((mark, index) => (
        <a
          key={mark.asOf}
          href={mark.href}
          tabIndex={index === 0 ? 0 : -1}
          aria-label={mark.label}
          data-mark={mark.label}
          data-base-rate-mark={mark.held ? "held" : "changed"}
          data-month={mark.asOf.slice(0, 7)}
          className={`relative block size-[0.6em] rounded-[1px] border-[1.5px] border-current hover:text-slate-200 after:absolute after:-inset-x-[0.1em] after:content-[''] ${
            oneRow ? "after:-inset-y-[calc(22px-0.3em)]" : "after:-inset-y-[0.1em]"
          } ${mark.held ? "bg-current" : "bg-transparent"}`}
        />
      ))}
    </MarkReadout>
  );
}
