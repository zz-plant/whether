import type { AnswerPageData } from "../answerContentSource";
import type { RegimeAssessment } from "../regimeEngine";
import type { ScopedVariantDecisionAdjustment } from "../report/decisions/boundedDecisionRules";
import { isRegimeKey, getRegimePublicLabel } from "../regimePresentation";
import { BASE_RATE_SOURCE_LABELS } from "../report/wording/regimeDescription";
import { describeSpellLengths, describeWhatFollowed } from "../report/history/lastTimeCallChanged";
import { stageRunwayBand } from "../report/company/runwayPlanner";
import type { TimeMachineRegimeEntry } from "../timeMachine/timeMachineCache";
import { formatThresholdNumber } from "../formatters";

/**
 * Which part of the week's reading an answer page prints under its answer (2026-12-15).
 *
 * The four pages added for search questions the site answered only in passing ("when will the
 * VC market recover", "what do interest rates mean for startups", "is now a good time to start a
 * company", "is it a good time to raise a Series A") each print one block the other pages do
 * not, read from data the site already publishes, so no two answer pages say the same thing:
 *
 * - `conditions-run`: how long earlier stretches of this week's conditions lasted, and what came
 *   after them, from the month-end record the home page's "Has this happened before?" reads.
 * - `rates`: the short rate, the 2-year and 10-year yields and the gap between them, as the
 *   engine read them, and which score each feeds.
 * - `seed` / `series-a`: the stage's guidance from the Weekly Brief's stage switch, and the
 *   runway planner's safe band for that stage in this week's conditions.
 */
type AnswerReadingKind = NonNullable<AnswerPageData["liveSection"]>;

export type AnswerReading = {
  kind: AnswerReadingKind;
  heading: string;
  /** Plain sentences, each standing alone, so the copied brief and `get_answer` can carry them as they are. */
  lines: string[];
};

/** Only the parts of the engine's assessment the reading prints. */
type ReadingAssessment = {
  regime: RegimeAssessment["regime"];
  scores: Pick<RegimeAssessment["scores"], "tightness" | "riskAppetite" | "baseRate" | "baseRateUsed">;
  thresholds: Pick<RegimeAssessment["thresholds"], "tightnessRegime" | "riskAppetiteRegime" | "baseRateTightness">;
  inputs: ReadonlyArray<Pick<RegimeAssessment["inputs"][number], "id" | "value">>;
};

type ReadingAdjustment = Pick<
  ScopedVariantDecisionAdjustment,
  "label" | "description" | "doNowAdjustments" | "avoidAdjustments" | "watchAdjustments" | "reversalTriggerDiscipline"
>;

type ReadingInputs = {
  kind: AnswerReadingKind;
  assessment: ReadingAssessment;
  recordDateLabel: string;
  /** Every month-end on record, oldest first. */
  series: readonly TimeMachineRegimeEntry[];
  startupVariantPolicy: { adjustmentsByMode: Partial<Record<"seed" | "series-a", ReadingAdjustment>> };
};

const percent = (value: number) => `${value.toFixed(2)}%`;
const points = (value: number) => {
  const rounded = Math.abs(value).toFixed(2);
  return `${rounded} percentage ${rounded === "1.00" ? "point" : "points"}`;
};

const conditionsRun = ({ assessment, recordDateLabel, series }: ReadingInputs): AnswerReading | null => {
  if (!isRegimeKey(assessment.regime)) return null;
  const label = getRegimePublicLabel(assessment.regime);
  const spells = describeSpellLengths({ series, currentRegime: assessment.regime, runwayBand: null });
  if (!spells) return null;
  const followed = describeWhatFollowed({ series, currentRegime: assessment.regime });
  return {
    kind: "conditions-run",
    heading: `How long ${label} conditions lasted before`,
    lines: [
      `Conditions are ${label} as of ${recordDateLabel}.`,
      spells.lead,
      ...(followed ? [followed] : []),
      spells.rest,
    ],
  };
};

const inputValue = (assessment: ReadingInputs["assessment"], id: string) => {
  const value = assessment.inputs.find((input) => input.id === id)?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

const rates = ({ assessment, recordDateLabel }: ReadingInputs): AnswerReading | null => {
  const { scores, thresholds } = assessment;
  const twoYear = inputValue(assessment, "two-year");
  const tenYear = inputValue(assessment, "ten-year");
  const lines: string[] = [];
  if (scores.baseRateUsed !== "MISSING") {
    lines.push(
      `${BASE_RATE_SOURCE_LABELS[scores.baseRateUsed]} yields ${percent(scores.baseRate)} as of ${recordDateLabel}. ` +
        `We use it as the cost of money, and it adds to funding pressure when it's above ${percent(thresholds.baseRateTightness)}.`,
    );
  }
  if (twoYear !== null && tenYear !== null) {
    const gap = tenYear - twoYear;
    const shape = gap >= 0
      ? `the 10-year is ${points(gap)} above the 2-year`
      : `the 10-year is ${points(gap)} below the 2-year (an inverted curve)`;
    lines.push(
      `The 2-year Treasury yields ${percent(twoYear)} and the 10-year ${percent(tenYear)}, so ${shape}. ` +
        "We use that gap in the risk appetite score. A wider gap means investors are more willing to take risk.",
    );
  }
  if (lines.length === 0) return null;
  lines.push(
    `Funding pressure is ${Math.round(scores.tightness)} of 100 (conditions change at ${formatThresholdNumber(thresholds.tightnessRegime)}) ` +
      `and risk appetite is ${Math.round(scores.riskAppetite)} (conditions change at ${formatThresholdNumber(thresholds.riskAppetiteRegime)}), ` +
      `which makes conditions ${getRegimePublicLabel(assessment.regime)}.`,
  );
  return { kind: "rates", heading: "Where rates are now", lines };
};

const stage = ({ kind, assessment, startupVariantPolicy }: ReadingInputs): AnswerReading | null => {
  if (kind !== "seed" && kind !== "series-a") return null;
  const adjustment = startupVariantPolicy.adjustmentsByMode[kind];
  if (!adjustment) return null;
  const label = getRegimePublicLabel(assessment.regime);
  const band = isRegimeKey(assessment.regime) ? stageRunwayBand(assessment.regime, kind) : null;
  const lines = [
    `${adjustment.label} guidance in ${label} conditions: ${adjustment.description}`,
    ...adjustment.doNowAdjustments.slice(0, 2),
    ...adjustment.avoidAdjustments.slice(0, 1),
    ...adjustment.watchAdjustments.slice(0, 1),
    adjustment.reversalTriggerDiscipline,
    ...(band
      ? [
          `The runway planner's safe band for a ${adjustment.label} company in ${label} conditions is ${band.minMonths} to ${band.maxMonths} months, before any adjustment for your sector and growth rate.`,
        ]
      : []),
  ].filter((line) => line.trim().length > 0);
  return { kind, heading: `What ${label} conditions mean at ${adjustment.label}`, lines };
};

/** The block a page's `liveSection` names, or null when the page has none or the week's data can't build it. */
export const buildAnswerReading = (inputs: Omit<ReadingInputs, "kind"> & { kind: AnswerReadingKind | undefined }): AnswerReading | null => {
  const { kind } = inputs;
  if (!kind) return null;
  const withKind = { ...inputs, kind };
  switch (kind) {
    case "conditions-run":
      return conditionsRun(withKind);
    case "rates":
      return rates(withKind);
    case "seed":
    case "series-a":
      return stage(withKind);
  }
};
