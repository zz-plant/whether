import { ReportSection } from "../reportSection";
import { JsonLdScript } from "../jsonLdScript";
import { ConfidenceRecordSection } from "./confidenceRecord";
import { PremiseOutcomeScatterChart } from "./premiseOutcomeScatterChart";
import { describePremiseAnswer } from "./calibrationQuestions";
import { buildCalibrationStudyStructuredData } from "../../../lib/seo/pageStructuredData";
import { loadPremiseTestBacktestModel } from "../../../lib/research/premiseBacktestModel";
import { confidenceCalibration, confidenceCalibrationTotals } from "../../../lib/report/scores/confidenceCalibration";
import { countRecord } from "../../../lib/report/history/trackRecord";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { formatMonthYearShortFromValue } from "../../../lib/formatters";

/** Where the study starts on /history: the table's section. `/calibration` redirects here. */
export const CALIBRATION_STUDY_ANCHOR = "confidence-record";

/**
 * The calibration study, as sections of /history (2026-11-25).
 *
 * It had a URL of its own, /calibration, from 2026-09-17: it was a section of /trust, which
 * is about freshness and sources, and could not be linked or cited. History is where the
 * record is graded, and its "Has it been right?" tiles summarised this study and linked
 * away to it, so the study sits under them now and the old address redirects to its first
 * section. The Highwire `citation_*` tags went with the page: they describe a standalone
 * report, and /history is not one. The `ScholarlyArticle` and `Dataset` markup stays,
 * pointed at the section.
 *
 * The finding: the published room before a change understates how often conditions held
 * in every band, and across the two nearest bands it orders the outcome backwards. A
 * negative result about the site's own number, published rather than re-fitted.
 */
export function CalibrationStudy() {
  const totals = confidenceCalibrationTotals();
  /* The heading asks about being close, so the answer is the closest group's own count. */
  const nearest = confidenceCalibration()[0];
  /* The record's own counts (`countRecord`), the ones the rest of /history and /about
     print, so the study cannot say "six" while they say seven. */
  const record = countRecord(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER));
  const since = record ? formatMonthYearShortFromValue(record.firstRecordDate) : "2012";
  const premiseModel = loadPremiseTestBacktestModel();
  const premiseQuestion = describePremiseAnswer(premiseModel);

  return (
    <>
      <JsonLdScript data={buildCalibrationStudyStructuredData({ totals, questions: [premiseQuestion] })} />

      <ConfidenceRecordSection
        description={
          nearest?.to && nearest.months > 0
            ? `${nearest.held * 2 > nearest.months ? "Usually not by the next month." : "Often, by the next month."} A score was less than ${nearest.to} points from a change in ${nearest.months} months since 1990, and conditions were the same a month later in ${nearest.held} of them.`
            : `We checked ${totals.months} months since 1990 against the month that followed.`
        }
      />

      {/* The question, asked as one, and its answer first (2026-11-25). */}
      <ReportSection id="premise-test" title={premiseQuestion.question} description={premiseQuestion.answer}>
        <PremiseOutcomeScatterChart model={premiseModel} className="max-w-xl" />
      </ReportSection>

      <ReportSection id="calibration-method" title="How the study was measured">
        <div className="weather-switch items-start gap-x-8 gap-y-6 [--col-min:20rem]">
          <ul className="space-y-2 text-base text-slate-300">
            <li>
              <span className="text-slate-100">Sample.</span> {totals.months} months, each compared with the one after it.
              {record ? (
                <>
                  {" "}The full record is {record.readings} months, {since} to {formatMonthYearShortFromValue(record.latestRecordDate)}.
                </>
              ) : null}
            </li>
            <li>
              <span className="text-slate-100">Outcome.</span> Whether conditions were the same a month later. Every month counts equally, and that&rsquo;s the only thing we scored.
            </li>
            <li>
              <span className="text-slate-100">Bands.</span> We sorted months by how far the nearest score was from changing conditions, using cutoffs set beforehand. Risk appetite points are converted to funding pressure points.
            </li>
            <li>
              <span className="text-slate-100">Sources.</span> Rates from the{" "}
              <a
                href="https://fred.stlouisfed.org/"
                className="underline decoration-slate-600 underline-offset-4 hover:text-slate-100"
              >
                St. Louis Fed (FRED) Treasury series
              </a>{" "}
              (DGS1MO, DGS3MO, DGS2, DGS10).
            </li>
          </ul>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">What it doesn&rsquo;t show</h3>
            <ul className="space-y-2 text-base text-slate-300">
              {/* No count here: the "Has it been right?" tiles above print the changes in
                  conditions, and a page prints each count once. */}
              <li>
                Conditions haven&rsquo;t changed often enough since {since} to put a probability on each distance. A fitted curve would come out around 97% every week, however close the scores were.
              </li>
              <li>
                We only tested one month ahead. A whole quarter is untested.
              </li>
              <li>
                It&rsquo;s one model built on U.S. rates, and the result applies to this score alone.
              </li>
            </ul>
          </div>
        </div>
      </ReportSection>
    </>
  );
}
