import type { RegimeAssessment } from "../../../lib/regimeEngine";
import type { TreasuryData } from "../../../lib/types";
import type { TimeMachineRegimeEntry } from "../../../lib/timeMachine/timeMachineCache";
import { ActionLink } from "../../components/ui/actionLink";
import { UrlDetails } from "../../components/ui/urlDetails";
import { AdvancedThresholdsSection } from "./advancedThresholdsSection";
import { TimeMachinePanel } from "./timeMachinePanel";
import { RegimeTimelinePanel } from "./regimeTimelinePanel";
import type { SignalsPageSearchParams } from "../evidencePageModel";
import type { InstrumentQuestions } from "../signalsQuestions";
import { InstrumentQuestion } from "./instrumentQuestion";
import { ConditionCellsPreview } from "./instrumentPreviews";
import { THRESHOLD_PARAM_KEYS } from "../../../lib/thresholds";
import { hasInputChoiceParams, type InputChoiceModel } from "../../../lib/report/signals/countedInputs";

/**
 * The two instruments for a reader who wants to try the method: other lines or inputs, and an
 * earlier month. Each sits behind one disclosure titled with the question it answers.
 *
 * There were seven until 2026-12-23. The rate charts, the yield curve's year, the two scores'
 * year, the nearest past cycle and the zero-rate habits each answered a question nobody asks on
 * the way to "why this guidance?". The gauge's own page draws the curve, and /history has both
 * scores back to 1990.
 *
 * `/signals?advanced=1#time-machine` opens the month picker: `advanced` is the query key its
 * disclosure carries.
 */

/* No space-y here: Tailwind's space-y puts a bottom margin on every child but
   the last, and the summary is one, so a closed row came out 13px taller than
   its neighbours. Each body spaces itself. */
/* No side inset on a phone, like the section title above the list
   (`px-5 max-sm:px-0`): the rows are unboxed, so their questions align with
   the page column, and an opened chart keeps the full width. */
const DISCLOSURE_CLASS = "weather-auto-chevron weather-panel px-0 py-5";
const SUMMARY_CLASS = "cursor-pointer select-none text-base font-semibold text-slate-100";

export const SignalsInstrumentsSection = ({
  assessment,
  treasury,
  regimeSeries,
  selectedYear,
  selectedMonth,
  isHistorical,
  cacheCoverage,
  cacheMonthsByYear,
  invalidHistoricalSelection,
  monthPickerOpen,
  inputChoice = null,
  questions,
  searchParams,
}: {
  assessment: RegimeAssessment;
  treasury: TreasuryData;
  regimeSeries: TimeMachineRegimeEntry[];
  selectedYear: number;
  selectedMonth: number;
  isHistorical: boolean;
  cacheCoverage: { earliest: string | null; latest: string | null };
  cacheMonthsByYear: Record<number, number[]>;
  invalidHistoricalSelection: boolean;
  monthPickerOpen: boolean;
  /** Which inputs count, for the line settings (`buildInputChoiceModel`); null when the reading offers no choice. */
  inputChoice?: InputChoiceModel | null;
  /** Each closed question and its answer (`buildInstrumentQuestions`), the entries the page's markup carries too. */
  questions: InstrumentQuestions;
  searchParams?: SignalsPageSearchParams;
}) => {
  /* The line settings open when the URL names lines or inputs: a shared link opens on what the
     sender set. Decided here, from the request, so the server and the browser agree. */
  const linesOpen =
    Object.values(THRESHOLD_PARAM_KEYS).some((key) => typeof searchParams?.[key] === "string") || hasInputChoiceParams(searchParams);
  return (
  <section id="instruments" aria-labelledby="instruments-heading" className="space-y-6">
    <h2 id="instruments-heading" className="type-section">
      Try it yourself
    </h2>
    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
      <AdvancedThresholdsSection
        currentThresholds={assessment.thresholds}
        defaultOpen={linesOpen}
        question={questions.lines.question}
        answer={questions.lines.answer ?? ""}
        inputChoice={inputChoice}
      />

      <UrlDetails
        id="past-months"
        queryKey="advanced"
        initialOpen={monthPickerOpen}
        className={DISCLOSURE_CLASS}
        summaryClassName={SUMMARY_CLASS}
        summary={
          <InstrumentQuestion
            question={questions.pastMonths.question}
            answer={questions.pastMonths.answer}
            preview={<ConditionCellsPreview series={regimeSeries} />}
          />
        }
      >
        <TimeMachinePanel
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          isHistorical={isHistorical}
          latestRecordDate={treasury.record_date}
          cacheCoverage={cacheCoverage}
          monthsByYear={cacheMonthsByYear}
          invalidSelection={invalidHistoricalSelection}
          historicalRegime={isHistorical ? assessment.regime : null}
          historicalSummary={isHistorical ? assessment.description : null}
        />
        <RegimeTimelinePanel
          series={regimeSeries}
          selectedYear={selectedYear}
          selectedMonth={selectedMonth}
          searchParams={searchParams}
        />
      </UrlDetails>
    </div>
    <p className="text-fluid-sm text-slate-400">
      Interest rates and the gap between them are on{" "}
      <ActionLink href="/signals/yield-curve-flip-watch" variant="inline">Long vs. short rates</ActionLink>
      , and both scores since 1990 are on{" "}
      <ActionLink href="/history" variant="inline">History</ActionLink>.
    </p>
  </section>
  );
};
