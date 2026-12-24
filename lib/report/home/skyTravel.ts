import { findTimeMachineGovernedAssessment, getTimeMachineRegimeSeries } from "../../timeMachine/timeMachineCache";
import { getPublishedBriefs } from "../brief/publishedBriefs";
import { encodeRecordBandMonth } from "../history/recordBandCodec";
import { buildOperatingStanceLine } from "../homeBrief/decisionNarrative";
import { REGIME_SEVERITY_RANK } from "../../regimePresentation";
import { describePolicyHold } from "../wording/regimeDescription";
import { buildReportDynamics } from "../data/reportEvidence";

/**
 * Every month on the record as the homepage's sky can show it (2026-12-22): its conditions, its
 * two scores and its headline, for the drag back to 1990 (`app/components/home/SkyTravel.tsx`).
 *
 * The headline comes from the functions that month's own page uses, on the same assessment and
 * against the same earlier month, so the sky and the page it opens cannot say two things
 * (tests/lib/report/home/skyTravel.test.tsx holds them together). They are month-end readings scored with
 * today's formula. None is a call made at the time.
 */
export type SkyTravelRecord = {
  /** The first month-end, which places the rest. */
  first: string;
  /** A token a month (`recordBandCodec.ts`): conditions, funding pressure, risk appetite. */
  months: string;
  /** The headlines the record uses, each once. */
  calls: string[];
  /** Which headline each month reads: a character a month, its place in `calls` in base 36. */
  callOf: string;
  /** The month the first published brief came out, before which every reading is a rescoring. */
  firstBrief: { key: string; label: string };
};

const headlineOf = (recordDate: string, previousDate: string | undefined) => {
  const assessment = findTimeMachineGovernedAssessment(recordDate);
  if (!assessment) return "";
  const { refusal } = assessment.policyAssessment;
  if (refusal.refused) return describePolicyHold(refusal).actionNow.trim();
  const previous = previousDate ? findTimeMachineGovernedAssessment(previousDate) : null;
  return buildOperatingStanceLine({
    severityDelta: previous ? REGIME_SEVERITY_RANK[assessment.regime] - REGIME_SEVERITY_RANK[previous.regime] : 0,
    directionLabel: buildReportDynamics({ current: assessment, previous }).directionLabel,
    currentRegime: assessment.regime,
  });
};

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

const firstBriefMonth = () => {
  const date = getPublishedBriefs().reduce((oldest, brief) => (brief.recordDate < oldest ? brief.recordDate : oldest), "9999-12-31");
  return { key: date.slice(0, 7), label: MONTH.format(new Date(`${date}T00:00:00Z`)) };
};

let built: SkyTravelRecord | null = null;

/** Built once a process: the record is bundled and changes only with a deploy. */
export const buildSkyTravelRecord = (): SkyTravelRecord | null => {
  if (built) return built;
  const series = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const [first] = series;
  if (!first) return null;
  const headlines = series.map((entry, index) => headlineOf(entry.recordDate, series[index - 1]?.recordDate) );
  const calls = [...new Set(headlines)];
  built = {
    first: first.recordDate,
    months: series.map(encodeRecordBandMonth).join(""),
    calls,
    firstBrief: firstBriefMonth(),
    callOf: headlines.map((headline) => calls.indexOf(headline).toString(36)).join(""),
  };
  return built;
};
