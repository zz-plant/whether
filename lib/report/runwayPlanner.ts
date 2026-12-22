import { getPlaybookGuidance } from "../playbook";
import { formatCommitmentUsd } from "../planCommitment";
import { formatMonthAfter } from "../timeMachine/monthFormatting";
import type { RegimeKey } from "../regimeEngine";
import { buildCanonicalBoundedDecisionRules } from "./boundedDecisionRules";
import { deriveDecisionKnobs } from "./decisionKnobs";
import type { EngineeringPaybackLines } from "./projectPayback";

export type PlannerSector = "b2b-saas" | "consumer" | "infrastructure";
export type PlannerStage = "seed" | "series-a" | "growth" | "public";
export type PlannerPosture = "RISK_ON" | "TRANSITION" | "SAFETY_MODE";

export type RunwayPlannerRequest = {
  runway: number;
  burn: number;
  revenue: number;
  growthRate: number;
  sector: PlannerSector;
  stage: PlannerStage;
};

type RunwayPlannerActionOutput = {
  runwayRisk: {
    level: "low" | "moderate" | "high" | "critical";
    score: number;
    macroRiskBase: number;
    macroRiskDownsideFlip: number;
    summary: string;
  };
  raiseTimingRecommendation: {
    startMonth: number;
    endMonth: number;
    timeToSafeRunwayTargetMonths: number;
    summary: string;
  };
  burnAdjustment: {
    recommendedDeltaPercent: number;
    floorPercent: number;
    ceilingPercent: number;
    summary: string;
  };
};

type RunwayPlannerInput = RunwayPlannerRequest & {
  regime: RegimeKey;
  posture: PlannerPosture;
  tightnessScore?: number;
  riskAppetiteScore?: number;
};

type RunwayPlannerOutput = {
  runwayRisk: RunwayPlannerActionOutput["runwayRisk"];
  safeRunwayBand: {
    minMonths: number;
    maxMonths: number;
    summary: string;
  };
  raiseTimingWindow: RunwayPlannerActionOutput["raiseTimingRecommendation"];
  burnAdjustmentRange: RunwayPlannerActionOutput["burnAdjustment"];
  boundedRules: {
    burnDiscipline: string;
    capitalRaising: string;
  };
  decisionKnobs: {
    /** The knob's level as the number the plan was sized on — the label repeats it, the level is the fact. */
    paybackStrictnessLevel: number;
    paybackStrictnessLabel: string;
    approvalVelocityLevel: number;
    approvalVelocityLabel: string;
  };
};

const SAFE_RUNWAY_BAND_BY_REGIME: Record<RegimeKey, { min: number; max: number }> = {
  SCARCITY: { min: 18, max: 30 },
  DEFENSIVE: { min: 15, max: 24 },
  VOLATILE: { min: 12, max: 20 },
  EXPANSION: { min: 9, max: 18 },
};

const STAGE_BAND_DELTA: Record<PlannerStage, number> = {
  seed: 3,
  "series-a": 2,
  growth: 0,
  public: -1,
};

const SECTOR_BAND_DELTA: Record<PlannerSector, number> = {
  infrastructure: 2,
  "b2b-saas": 0,
  consumer: -1,
};

const POSTURE_RISK_DELTA: Record<PlannerPosture, number> = {
  SAFETY_MODE: 8,
  TRANSITION: 4,
  RISK_ON: -4,
};

const BURN_RANGE_BY_REGIME: Record<RegimeKey, { min: number; max: number }> = {
  SCARCITY: { min: -30, max: -15 },
  DEFENSIVE: { min: -20, max: -8 },
  VOLATILE: { min: -12, max: 0 },
  EXPANSION: { min: -5, max: 10 },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number) => Math.round(value * 10) / 10;

const POSTURE_LABELS: Record<PlannerPosture, string> = {
  RISK_ON: "risk-on",
  TRANSITION: "transition",
  SAFETY_MODE: "safety mode",
};

const STAGE_LABELS: Record<PlannerStage, string> = {
  seed: "seed-stage",
  "series-a": "Series A",
  growth: "growth-stage",
  public: "public",
};

const SECTOR_LABELS: Record<PlannerSector, string> = {
  "b2b-saas": "B2B SaaS",
  consumer: "consumer",
  infrastructure: "infrastructure",
};

/** Strips the `2 · ` ordinal prefix off a knob level label for use in prose. */
const knobLevelWords = (levelLabel: string) => levelLabel.replace(/^\d+\s*·\s*/, "").toLowerCase();

const strictnessLabel = (level: number) => {
  if (level <= 0) return "Relaxed";
  if (level === 1) return "Cautious";
  if (level === 2) return "Strict";
  return "Maximum strictness";
};

const growthToDecimal = (growthRate: number) => growthRate / 100;

const GROWTH_HIGH_THRESHOLD = 20;
const GROWTH_MODERATE_THRESHOLD = 12;
const GROWTH_LOW_THRESHOLD = 4;
const GROWTH_HIGH_DELTA = -2;
const GROWTH_MODERATE_DELTA = -1;
const GROWTH_LOW_DELTA = 1;

const RUNWAY_RISK_CRITICAL = 80;
const RUNWAY_RISK_HIGH = 65;
const RUNWAY_RISK_MODERATE = 45;

const BURN_MULTIPLE_DEFAULT = 4;

/*
 * The runway floor is the profile's own (`resolveProfileRunway` never reports
 * under a tenth of a month), so the plan scores the runway its dated lines
 * print. It was 1 until 2026-10-01: 0.3 months was scored as a month and
 * printed as 0.3, and the raise window was sized for cash that was not there.
 * The 60-month ceiling only bounds the score; no line prints the clamped value.
 */
const MIN_PLANNER_RUNWAY_MONTHS = 0.1;
const MAX_PLANNER_RUNWAY_MONTHS = 60;
/* The profile's own ceiling. It was $100M, which capped a public company's filed spend. */
const MAX_PLANNER_MONTHLY_USD = 1e11;

const sanitize = (input: RunwayPlannerInput): RunwayPlannerInput => ({
  ...input,
  runway: clamp(Number.isFinite(input.runway) ? input.runway : 0, MIN_PLANNER_RUNWAY_MONTHS, MAX_PLANNER_RUNWAY_MONTHS),
  burn: clamp(Number.isFinite(input.burn) ? input.burn : 0, 0, MAX_PLANNER_MONTHLY_USD),
  revenue: clamp(Number.isFinite(input.revenue) ? input.revenue : 0, 0, MAX_PLANNER_MONTHLY_USD),
  growthRate: clamp(Number.isFinite(input.growthRate) ? input.growthRate : 0, -40, 80),
});

const inferRiskLevel = (score: number): RunwayPlannerOutput["runwayRisk"]["level"] => {
  if (score >= RUNWAY_RISK_CRITICAL) return "critical";
  if (score >= RUNWAY_RISK_HIGH) return "high";
  if (score >= RUNWAY_RISK_MODERATE) return "moderate";
  return "low";
};

const buildSafeBand = (input: RunwayPlannerInput) => {
  const base = SAFE_RUNWAY_BAND_BY_REGIME[input.regime];
  const growthDelta = input.growthRate >= GROWTH_HIGH_THRESHOLD ? GROWTH_HIGH_DELTA : input.growthRate >= GROWTH_MODERATE_THRESHOLD ? GROWTH_MODERATE_DELTA : input.growthRate <= GROWTH_LOW_THRESHOLD ? GROWTH_LOW_DELTA : 0;
  const minMonths = clamp(base.min + STAGE_BAND_DELTA[input.stage] + SECTOR_BAND_DELTA[input.sector] + growthDelta, 6, 36);
  const maxMonths = clamp(base.max + STAGE_BAND_DELTA[input.stage] + SECTOR_BAND_DELTA[input.sector] + growthDelta, minMonths + 4, 42);
  return { minMonths, maxMonths };
};

/**
 * The planner's safe band for a stage, before sector and growth move it: the band an answer
 * page can print for "how much runway does a seed company need" without asking for numbers.
 * Same table and the same clamps as `buildSafeBand`, so the page and the planner agree for a
 * company in a neutral sector growing at a middling rate.
 */
export const stageRunwayBand = (regime: RegimeKey, stage: PlannerStage) => {
  const base = SAFE_RUNWAY_BAND_BY_REGIME[regime];
  const minMonths = clamp(base.min + STAGE_BAND_DELTA[stage], 6, 36);
  const maxMonths = clamp(base.max + STAGE_BAND_DELTA[stage], minMonths + 4, 42);
  return { minMonths, maxMonths };
};

/**
 * The planner's own band before any money is entered (2026-12-22): it rests on conditions, stage,
 * sector and growth, never on cash, so the planner can print the range to hold while it waits for
 * the figures. `buildSafeBand` itself, so the range does not move when the figures arrive.
 */
export const plannerSafeBand = ({
  regime,
  stage,
  sector,
  growthRate,
}: Pick<RunwayPlannerInput, "regime" | "stage" | "sector" | "growthRate">) => {
  const band = buildSafeBand(sanitize({ regime, stage, sector, growthRate, posture: "TRANSITION", runway: 0, burn: 0, revenue: 0 }));
  return { ...band, summary: describeSafeBand(stage, sector, band) };
};

const describeSafeBand = (stage: PlannerStage, sector: PlannerSector, band: { minMonths: number; maxMonths: number }) =>
  `A ${STAGE_LABELS[stage]} ${SECTOR_LABELS[sector]} company should hold ${round(band.minMonths)}–${round(band.maxMonths)} months of runway.`;

const projectRunwayTrajectory = (input: RunwayPlannerInput) => {
  const growth = growthToDecimal(input.growthRate);
  const projectedRevenueInSixMonths = input.revenue * Math.pow(1 + growth, 6);
  const netBurnNow = Math.max(input.burn - input.revenue, 0);
  const netBurnInSixMonths = Math.max(input.burn - projectedRevenueInSixMonths, 0);
  const burnImprovementPct =
    netBurnNow === 0 ? 0 : ((netBurnNow - netBurnInSixMonths) / netBurnNow) * 100;

  return {
    netBurnNow,
    netBurnInSixMonths,
    burnImprovementPct,
    /* Capped at the no-revenue reading. Uncapped, $1k of revenue against $150k of
       spend read as a 150x multiple and scored critical, where the same company
       with no revenue scored moderate: earning anything made the plan riskier. */
    burnMultiple: input.revenue > 0 ? Math.min(input.burn / input.revenue, BURN_MULTIPLE_DEFAULT) : BURN_MULTIPLE_DEFAULT,
  };
};

/** The knob's level and its display label, read off the numeric value the engine already holds. */
const getKnobLevel = (
  input: RunwayPlannerInput,
  runwayGap: number,
  key: "approvalVelocity" | "payback",
): { level: number; label: string } => {
  const knobs = deriveDecisionKnobs({
    committedState: input.regime,
    transition: {
      pending: false,
      committed: false,
      candidateState: input.regime,
      transitionReason: "Runway planner uses committed baseline state.",
    },
    nearestThresholdGap: Math.abs(runwayGap) * 3,
    weakSignalCount: 0,
    tightnessScore: input.tightnessScore ?? 70,
    riskAppetiteScore: input.riskAppetiteScore ?? 50,
  });
  const knob = knobs.find((item) => item.key === key);
  if (!knob) {
    return key === "approvalVelocity" ? { level: 1, label: "1 · Slow" } : { level: 1, label: "1 · Cautious" };
  }
  return { level: knob.value, label: knob.levelLabels[knob.value] ?? knob.levelLabels[1] };
};

const deriveRaiseWindow = (
  runwayRisk: RunwayPlannerOutput["runwayRisk"]["level"],
  runwayGap: number,
  runwayMonths: number,
  safeMinMonths: number,
) => {
  if (runwayRisk === "critical") {
    return { startMonth: 0, endMonth: 2 };
  }
  if (runwayRisk === "high") {
    return { startMonth: 1, endMonth: 3 };
  }

  const urgencyBoost = runwayGap > 0 ? 1 : 0;
  const runwayCoverage = runwayMonths / safeMinMonths;
  if (runwayRisk === "moderate" || runwayCoverage < 1.1) {
    return { startMonth: 2 - urgencyBoost, endMonth: 5 - urgencyBoost };
  }

  return { startMonth: 4, endMonth: 8 };
};

/*
 * A window never outlasts the cash. Critical risk opened the raise at months
 * 0–2 whatever the runway, so 1.5 months of cash printed "the window closes
 * around Dec 2026. Cash runs out around Nov 2026." (2026-10-01). The window
 * closes at the runway at the latest (in tenths, rounded down, so it never
 * lands after it), and opens now when that leaves nothing before it.
 */
const capRaiseWindowToRunway = (
  window: { startMonth: number; endMonth: number },
  runwayMonths: number,
): { startMonth: number; endMonth: number } => {
  const endMonth = Math.min(window.endMonth, Math.floor(runwayMonths * 10) / 10);
  return { startMonth: window.startMonth < endMonth ? window.startMonth : 0, endMonth };
};

const deriveDownsidePosture = (posture: PlannerPosture): PlannerPosture => {
  if (posture === "RISK_ON") return "TRANSITION";
  return "SAFETY_MODE";
};

export const buildRunwayPlan = (rawInput: RunwayPlannerInput): RunwayPlannerOutput => {
  const input = sanitize(rawInput);
  const safeBand = buildSafeBand(input);
  const runwayGap = safeBand.minMonths - input.runway;
  const trajectory = projectRunwayTrajectory(input);

  const runwayGapPenalty = runwayGap > 0 ? runwayGap * 5.5 : runwayGap * 1.5;
  const burnMultiplePenalty = (trajectory.burnMultiple - 1) * 10;
  const trajectoryRelief = clamp(trajectory.burnImprovementPct, -20, 35) * -0.35;
  const growthPenalty = input.growthRate < 4 ? 4 : 0;

  const macroRiskBase = clamp(
    44 + runwayGapPenalty + burnMultiplePenalty + POSTURE_RISK_DELTA[input.posture] + trajectoryRelief + growthPenalty,
    0,
    100,
  );
  const macroRiskDownsideFlip = clamp(macroRiskBase + 8 + (input.regime === "EXPANSION" ? 4 : 0), 0, 100);
  const riskLevel = inferRiskLevel(macroRiskBase);

  const raiseWindow = capRaiseWindowToRunway(deriveRaiseWindow(riskLevel, runwayGap, input.runway, safeBand.minMonths), input.runway);
  const netBurnForTarget = Math.max(input.burn - input.revenue, 0);
  const timeToSafeRunwayTargetMonths =
    netBurnForTarget === 0
      ? 0
      : round(Math.max(0, ((safeBand.minMonths - input.runway) * netBurnForTarget) / Math.max(input.burn, 1)));

  const baseBurnRange = BURN_RANGE_BY_REGIME[input.regime];
  const riskTightening = riskLevel === "critical" ? -8 : riskLevel === "high" ? -5 : riskLevel === "moderate" ? -2 : 0;
  const growthOffset = input.growthRate >= GROWTH_HIGH_THRESHOLD && input.regime === "EXPANSION" ? 4 : 0;
  const burnMinPercent = clamp(baseBurnRange.min + riskTightening, -45, 10);
  const burnMaxPercent = clamp(baseBurnRange.max + growthOffset, burnMinPercent + 4, 20);
  const recommendedDeltaPercent = round((burnMinPercent + burnMaxPercent) / 2);

  const rules = buildCanonicalBoundedDecisionRules({
    regime: input.regime,
    thresholds: {
      tightnessRegime: 70,
      riskAppetiteRegime: 50,
    },
    scores: {
      tightness: 70,
      riskAppetite: 50,
    },
  });
  const burnRule = rules.find((rule) => rule.area === "burn-discipline");
  const capitalRule = rules.find((rule) => rule.area === "capital-raising");

  const playbook = getPlaybookGuidance(input.regime);
  const approvalVelocity = getKnobLevel(input, runwayGap, "approvalVelocity");
  const paybackStrictness = getKnobLevel(input, runwayGap, "payback");
  const downsidePosture = deriveDownsidePosture(input.posture);

  return {
    runwayRisk: {
      score: round(macroRiskBase),
      level: riskLevel,
      macroRiskBase: round(macroRiskBase),
      macroRiskDownsideFlip: round(macroRiskDownsideFlip),
      summary: `Runway risk is ${riskLevel} at ${round(macroRiskBase)}/100, and would climb to ${round(macroRiskDownsideFlip)}/100 if conditions slipped to ${POSTURE_LABELS[downsidePosture]}.`,
    },
    safeRunwayBand: {
      minMonths: round(safeBand.minMonths),
      maxMonths: round(safeBand.maxMonths),
      summary: describeSafeBand(input.stage, input.sector, safeBand),
    },
    raiseTimingWindow: {
      ...raiseWindow,
      timeToSafeRunwayTargetMonths,
      summary: `Open the raise between month ${raiseWindow.startMonth} and ${raiseWindow.endMonth}. Safe runway is ${timeToSafeRunwayTargetMonths} months out, with decisions moving at a ${knobLevelWords(approvalVelocity.label)} pace.`,
    },
    burnAdjustmentRange: {
      recommendedDeltaPercent,
      floorPercent: burnMinPercent,
      ceilingPercent: burnMaxPercent,
      summary: `Move burn by ${recommendedDeltaPercent}%, anywhere between ${burnMinPercent}% and ${burnMaxPercent}%, holding payback ${strictnessLabel(paybackStrictness.level).toLowerCase()}. Reverse once two weekly reads hold steady and runway clears ${round(safeBand.minMonths)} months.`,
    },
    decisionKnobs: {
      paybackStrictnessLevel: paybackStrictness.level,
      paybackStrictnessLabel: paybackStrictness.label,
      approvalVelocityLevel: approvalVelocity.level,
      approvalVelocityLabel: approvalVelocity.label,
    },
    boundedRules: {
      burnDiscipline: burnRule
        ? `${burnRule.recommendation} ${burnRule.pauseTrigger} ${burnRule.resumeTrigger} What to stop: ${playbook.stopItems[0] ?? "Avoid unbudgeted bets."}`
        : "Gate discretionary burn and resume only after threshold improvement.",
      capitalRaising: capitalRule
        ? `${capitalRule.recommendation} ${capitalRule.pauseTrigger} ${capitalRule.resumeTrigger} What to start: ${playbook.startItems[0] ?? "Invest in margin-positive moves."}`
        : "Stage fundraising with explicit pause and resume conditions.",
    },
  };
};

type RunwayPlanInYourNumbers = {
  /** The runway the plan was sized on. */
  runwayMonths: number;
  /** "Cash runs out around Dec 2027 at today's net burn." Null when nothing is being spent down. */
  runsOut: string | null;
  /** The raise window as calendar months. */
  raiseWindow: string;
  /** The burn adjustment as dollars a month, and what it does to runway. Null when it holds spend. */
  burnChange: string | null;
  /** How far below the safe band's floor, in cash and in net burn. Null at or above the floor. */
  floorGap: string | null;
  /** `floorGap`'s second half alone, for the planner, which prints the first beside the figure. */
  floorClose: string | null;
  /** The company's own runway lines, each with the month it arrives. Empty when none are set. */
  ownLines: string[];
};

/** The company's own lines on its own runway (`OperatorProfile`), set before they are needed. */
type OwnRunwayLines = {
  raiseAtRunwayMonths?: number;
  hiringPauseAtRunwayMonths?: number;
};

const OWN_RUNWAY_LINES: ReadonlyArray<{ key: keyof OwnRunwayLines; action: string }> = [
  { key: "raiseAtRunwayMonths", action: "Start raising" },
  { key: "hiringPauseAtRunwayMonths", action: "Pause hiring" },
];

const roundTenth = (value: number) => Math.round(value * 10) / 10;

/** Where a runway sits against the range to hold, in one short sentence. */
export const describeRunwayAgainstBand = (
  runwayMonths: number,
  { minMonths, maxMonths }: { minMonths: number; maxMonths: number },
): { standing: "under" | "inside" | "over"; text: string } => {
  if (runwayMonths < minMonths) {
    const gap = roundTenth(minMonths - runwayMonths);
    return { standing: "under", text: `${gap} ${gap === 1 ? "month" : "months"} under the ${minMonths}-month floor.` };
  }
  return runwayMonths <= maxMonths
    ? { standing: "inside", text: `Inside the ${minMonths}–${maxMonths} months to hold.` }
    : { standing: "over", text: `Above the ${minMonths}–${maxMonths} months to hold.` };
};

/**
 * The plan in the units a founder plans in: calendar months and dollars.
 *
 * The planner speaks in "month 2 to 5" and "-12%", which leaves the reader to
 * do the step a finance lead would — count months forward from today, take a
 * percentage of spend, divide cash by the new burn. This does that arithmetic
 * and nothing else: every figure comes from the plan or the reader's own
 * inputs, with cash held constant at runway × net burn. `now` is passed in so
 * a server render and the browser cannot print different months.
 *
 * The company's own lines ("start raising at 12 months of runway") get the same
 * treatment: runway falls a month a month at today's net burn, so the month a
 * line arrives is runway minus the line, counted from today. That is the step
 * that turns a line agreed in a meeting into a date on a calendar.
 */
export const describeRunwayPlanInYourNumbers = (
  plan: RunwayPlannerOutput,
  request: RunwayPlannerRequest,
  now: Date,
  lines: OwnRunwayLines = {},
): RunwayPlanInYourNumbers => {
  const netBurn = Math.max(request.burn - request.revenue, 0);
  const cash = request.runway * netBurn;
  const month = (months: number) => formatMonthAfter(now, months);

  const { startMonth, endMonth } = plan.raiseTimingWindow;
  const raiseWindow = startMonth <= 0
    ? `Start the raise now; the window closes around ${month(endMonth)}.`
    : `Start the raise between ${month(startMonth)} and ${month(endMonth)}.`;

  const runsOut = netBurn > 0 ? `Cash runs out around ${month(request.runway)} at today's net burn.` : null;

  const deltaUsd = (request.burn * plan.burnAdjustmentRange.recommendedDeltaPercent) / 100;
  let burnChange: string | null = null;
  if (Math.abs(deltaUsd) >= 1) {
    const spendAfter = request.burn + deltaUsd;
    const dollars = deltaUsd < 0
      ? `About ${formatCommitmentUsd(-deltaUsd)} a month off spend, to ${formatCommitmentUsd(spendAfter)}`
      : `About ${formatCommitmentUsd(deltaUsd)} a month more spend, to ${formatCommitmentUsd(spendAfter)}`;
    const netBurnAfter = spendAfter - request.revenue;
    if (netBurn <= 0) {
      burnChange = `${dollars}.`;
    } else if (netBurnAfter <= 0) {
      burnChange = `${dollars}. Revenue would then cover it.`;
    } else {
      burnChange = `${dollars}: runway goes from ${roundTenth(request.runway)} to ${roundTenth(cash / netBurnAfter)} months.`;
    }
  }

  const floor = plan.safeRunwayBand.minMonths;
  const floorClose = netBurn > 0 && request.runway < floor
    ? `About ${formatCommitmentUsd((floor - request.runway) * netBurn)} more cash closes the gap at today's net burn, or net burn of ` +
      `${formatCommitmentUsd(cash / floor)} a month stretches what you have to ${floor} months.`
    : null;
  const floorGap = floorClose ? `${describeRunwayAgainstBand(request.runway, plan.safeRunwayBand).text} ${floorClose}` : null;

  const ownLines = netBurn > 0
    ? OWN_RUNWAY_LINES.flatMap(({ key, action }) => {
        const at = lines[key];
        if (at === undefined) return [];
        return [
          request.runway <= at
            ? `${action} at ${at} months of runway: that line is here now, with ${roundTenth(request.runway)} months left.`
            : `${action} at ${at} months of runway: around ${month(request.runway - at)}.`,
        ];
      })
    : [];

  return { runwayMonths: roundTenth(request.runway), runsOut, raiseWindow, burnChange, floorGap, floorClose, ownLines };
};

export const formatRunwayPlanCompactBlock = (
  plan: RunwayPlannerOutput,
  inYourNumbers?: RunwayPlanInYourNumbers | null,
  engineering?: EngineeringPaybackLines | null,
) =>
  [
    /* The answer first, as the page prints it (2026-12-22): the paste opened on the risk score, with
       the months, the dates and the dollars under seven lines of the engine's own units. */
    ...(inYourNumbers
      ? [
          `Our runway: ${inYourNumbers.runwayMonths} months.`,
          ...[inYourNumbers.runsOut, inYourNumbers.raiseWindow, inYourNumbers.burnChange, inYourNumbers.floorGap]
            .filter((line): line is string => line !== null)
            .map((line) => `• ${line}`),
          ...(inYourNumbers.ownLines.length > 0
            ? ["Our own runway lines:", ...inYourNumbers.ownLines.map((line) => `• ${line}`)]
            : []),
        ]
      : []),
    "Financial implications:",
    `• Runway risk: ${plan.runwayRisk.level} at ${plan.runwayRisk.score}/100, rising to ${plan.runwayRisk.macroRiskDownsideFlip}/100 on a downside flip.`,
    `• Safe runway band: ${plan.safeRunwayBand.minMonths}–${plan.safeRunwayBand.maxMonths} months.`,
    `• Raise window: month ${plan.raiseTimingWindow.startMonth} to ${plan.raiseTimingWindow.endMonth}, with safe runway ${plan.raiseTimingWindow.timeToSafeRunwayTargetMonths} months out.`,
    `• Burn adjustment: ${plan.burnAdjustmentRange.recommendedDeltaPercent}%, anywhere between ${plan.burnAdjustmentRange.floorPercent}% and ${plan.burnAdjustmentRange.ceilingPercent}%.`,
    `• Capital-raising guardrail: ${plan.boundedRules.capitalRaising}`,
    `• Burn-discipline guardrail: ${plan.boundedRules.burnDiscipline}`,
    ...(engineering
      ? ["Engineering work against the payback bar:", `• ${engineering.bar}`, ...engineering.projects.map((line) => `• ${line}`)]
      : []),
  ].join("\n");
