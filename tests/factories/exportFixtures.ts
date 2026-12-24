/**
 * Shared export-builder fixtures.
 *
 * These were defined inline in `tests/lib/export/briefBuilders.test.ts`. Extracted so a
 * second suite can exercise the same inputs without a 90-line copy drifting out
 * of step with the first.
 */
import type { RegimeAssessment } from "../../lib/regimeEngine";
import type { MacroSeriesReading, SensorReading, TreasuryData } from "../../lib/types";
import type { PreviousReading } from "../../lib/export/scoreReference";
import { buildBriefDocument } from "../../lib/report/brief/briefDocument";
import { buildHomeBriefModel } from "../../lib/report/homeBrief/homeBriefModel";
import { buildWeeklyCallContract, type WeeklyCallContract } from "../../lib/report/brief/weeklyCallContract";
import { buildAssessmentFixture } from "../fixtures/reportFixtures";

export const assessment: RegimeAssessment = buildAssessmentFixture({
  regime: "EXPANSION",
  regimeTransition: null,
  scores: { tightness: 12, riskAppetite: 68, baseRate: 3.75, curveSlope: 0.55 },
  diagnostics: { tightnessVsThreshold: 0, riskAppetiteVsThreshold: 0, nearestThresholdDelta: 0, confidence: "MEDIUM", transitionWatch: false },
  description: "Capital is available and risk appetite is healthy. The weekly guidance sets the tempo inside that window.",
  constraints: ["Constraint one", "Constraint two", "Constraint three"],
  policyAssessment: {
    version: "v1",
    posture: "RISK_ON",
    governanceParameters: {
      hiringThreshold: "MODERATE",
      paybackWindowTolerance: "LONGER",
      rollbackRequirement: "STANDARD",
      approvalVelocity: "FASTER",
      expansionScope: "BROAD",
      experimentationTolerance: "HIGH",
    },
  },
});

export const treasury: TreasuryData = {
  source: "https://fred.stlouisfed.org",
  record_date: "2026-03-04",
  fetched_at: "2026-03-04T00:00:00.000Z",
  isLive: true,
  yields: { oneMonth: 3.75, threeMonth: 3.8, twoYear: 4.1, tenYear: 4.65 },
};

const rateSensor = (id: SensorReading["id"], label: string, value: number): SensorReading => ({
  id,
  label,
  value,
  unit: "%",
  explanation: "",
  category: "Rates",
  group: { id: "Rates", label: "Financial conditions", description: "Core funding conditions" },
  availableTimeWindows: ["1M", "3M", "6M", "12M"],
  sourceLabel: "FRED",
  sourceUrl: "https://fred.stlouisfed.org",
  formulaUrl: "",
  record_date: "2026-03-04",
  fetched_at: "2026-03-04T00:00:00.000Z",
  isLive: true,
});

export const sensors: SensorReading[] = [rateSensor("BASE_RATE", "Base rate", 3.75), rateSensor("CURVE_SLOPE", "Curve slope", 0.55)];

export const macros: MacroSeriesReading[] = [
  {
    id: "CHICAGO_FCI",
    label: "Chicago Fed National Financial Conditions Index",
    value: -0.52,
    unit: "index",
    explanation: "",
    sourceLabel: "FRED",
    sourceUrl: "https://fred.stlouisfed.org/series/NFCI",
    formulaUrl: "",
    record_date: "2026-02-27",
    fetched_at: "2026-03-04T00:00:00.000Z",
    isLive: true,
  },
  {
    id: "BBB_CREDIT_SPREAD",
    label: "BBB credit spread (OAS)",
    value: 174,
    unit: "bps",
    explanation: "",
    sourceLabel: "FRED",
    sourceUrl: "https://fred.stlouisfed.org/series/BAA10Y",
    formulaUrl: "",
    record_date: "2026-03-04",
    fetched_at: "2026-03-04T00:00:00.000Z",
    isLive: true,
  },
];

/** The weekly call for a fixture reading, through the contract every production caller passes. */
export const fixtureWeeklyCall = (reading: RegimeAssessment = assessment): WeeklyCallContract =>
  buildWeeklyCallContract({
    assessment: reading,
    homeBriefModel: buildHomeBriefModel({ assessment: reading, stopItems: reading.constraints, regimeAlert: null }),
  });

/**
 * The fixture reading as the document every export renders. The builders took
 * the assessment, the treasury record, the sensors and the macro series apart;
 * the document carries them, under the call contract's slots.
 */
export const fixtureBriefDocument = ({
  reading = assessment,
  weeklyCall,
  previousScores = null,
}: {
  reading?: RegimeAssessment;
  weeklyCall?: WeeklyCallContract;
  previousScores?: PreviousReading | null;
} = {}) =>
  buildBriefDocument(
    {
      assessment: reading,
      treasury,
      macroSeries: macros,
      sensors,
      recordDateLabel: "Mar 4, 2026",
      sourceLabel: "Federal Reserve Economic Data (FRED)",
      previousScores,
    },
    weeklyCall ?? fixtureWeeklyCall(reading),
  );
