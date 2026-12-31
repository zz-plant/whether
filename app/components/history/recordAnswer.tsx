import type { ChangeAlignment, buildAdvanceWarningMarks } from "../../../lib/report/history/advanceWarning";
import { UrlDetails } from "../ui/urlDetails";
import { CALIBRATION_STUDY_ANCHOR } from "./calibrationStudy";
import { ChangeAlignmentFigure } from "./changeAlignment";
import { ConfidenceRecordSummary } from "./confidenceRecord";
import type { HistoryQuestion, RecordCheck } from "./historyQuestions";

/** The query key that opens "every change", and the fold's id, so a link can do both without a script. */
export const CHANGES_QUERY_KEY = "changes";
export const CHANGES_ANCHOR = "every-change";

const linkClassName = "weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200";

/**
 * "Has it been right?", the page's first section (2026-12-22): the answer, what it is an answer
 * about, a mark for every change with the misses drawn beside the hits, and the three other
 * things a reader can mean by "right", each with its own count and a link to what it rests on.
 *
 * It sat third, under a grid of every month and the list of published briefs, about three
 * screens down on a laptop and four on a phone, and opened on the size of the record.
 *
 * What the answer is about comes straight after it, before any second figure: these are past
 * months scored with today's formula, and only the briefs were written at the time. A reader
 * who stops at the first count must not take it for a record of calls.
 *
 * "Conditions were the same a month later" is not here. It is true of nearly every month
 * because conditions rarely change, so it says little about whether the guidance was right;
 * the calibration study, which grades exactly that, prints it.
 */
export function RecordAnswer({
  question,
  firstWeek,
  warnings,
  alignment,
  checks,
  changesOpen = false,
}: {
  /** The heading and the lead, the words the page's markup carries (`describeTrackRecordAnswer`). */
  question: HistoryQuestion;
  /** The Monday of the oldest published brief, "Jul 27, 2026"; null with none. */
  firstWeek: string | null;
  warnings: ReturnType<typeof buildAdvanceWarningMarks>;
  alignment: ChangeAlignment | null;
  checks: readonly RecordCheck[];
  changesOpen?: boolean;
}) {
  return (
    <section
      id="track-record"
      data-page-section="track-record"
      tabIndex={-1}
      aria-labelledby="track-record-heading"
      className="weather-panel space-y-6 px-5 max-sm:px-0 py-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
    >
      <div className="weather-switch gap-x-10 gap-y-5 [--col-min:22rem]">
        <div className="space-y-3">
          <h2 className="type-section" id="track-record-heading">{question.question}</h2>
          <p className="max-w-prose text-fluid-lg font-medium leading-snug text-slate-100" data-section-answer>
            {question.answer}
          </p>
          <p className="max-w-prose text-sm text-slate-300" data-record-basis>
            We scored these past months with today&rsquo;s formula. They aren&rsquo;t what we said at the time.
            {firstWeek ? <> Our first brief came out the week of {firstWeek}.</> : null}
          </p>
          {alignment ? (
            <p className="max-w-prose text-sm text-slate-300" data-record-split>
              {alignment.sentences[0]}
            </p>
          ) : null}
        </div>
        {warnings.marks.length > 0 ? (
          <div className="min-w-0 space-y-2">
            <h3 className="type-eyebrow">Advance warning</h3>
            <ConfidenceRecordSummary warnings={warnings} countsPrinted />
            {/* Defines the marks' own words, where they first appear (2026-12-22); it was under the
                five-year table, two sections after the first count that used it. */}
            <p className="max-w-prose text-fluid-nano leading-relaxed text-slate-400">
              &ldquo;Advance warning&rdquo; means the score had been within {warnings.nearBandPts} pts of its
              line, on either side, for at least a month before it crossed.
            </p>
          </div>
        ) : null}
      </div>

      {checks.length > 0 ? (
        <div className="weather-switch gap-x-8 gap-y-5 border-t border-[color:var(--border-subtle)] pt-5 [--col-min:15rem]" data-record-checks>
          {checks.map((check) => (
            <div key={check.id} className="space-y-1.5" data-record-check={check.id}>
              <h3 className="text-sm font-semibold text-slate-100">{check.question}</h3>
              <p className="max-w-prose text-sm text-slate-300">{check.answer}</p>
              <p className="text-fluid-sm">
                <a href={check.link.href} className={linkClassName}>
                  {check.link.label}
                </a>
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {alignment ? (
        <UrlDetails
          id={CHANGES_ANCHOR}
          queryKey={CHANGES_QUERY_KEY}
          initialOpen={changesOpen}
          className="weather-auto-chevron"
          summaryClassName="cursor-pointer select-none rounded-lg border border-[color:var(--border-subtle)] bg-[color:var(--bg-nested-light)] px-3 py-2 text-fluid-sm font-medium text-slate-300"
          summary={<span>Every change, {alignment.monthsEachSide} months either side</span>}
        >
          <div className="mt-4" data-change-alignment-block>
            <ChangeAlignmentFigure alignment={alignment} />
          </div>
        </UrlDetails>
      ) : null}

      <p className="text-fluid-sm text-slate-400">
        <a href={`#${CALIBRATION_STUDY_ANCHOR}`} className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
          Read the calibration study
        </a>
      </p>
    </section>
  );
}
