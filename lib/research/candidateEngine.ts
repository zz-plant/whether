/**
 * A candidate scoring engine, scored beside the live engine and used for
 * nothing a reader sees. docs/research/candidate-engine-backtest.md is the
 * write-up; scripts/research/candidateEngineBacktest.ts replays both engines.
 *
 * It answers the four problems the live engine has (see that doc, §1):
 *
 * 1. Funding pressure saturates. The live rate ramp spans 0–90 points across
 *    3.5%–4.0% of base rate, so above ~4% the score cannot move. Here the rate
 *    level is one third-ish of the score on a ramp from 0.5% to 6.0%.
 * 2. "Tight" means only "the rate is high". Here it is three equal-ish parts:
 *    the rate level, the rate against its own last five years (how fast money
 *    got dearer), and the Chicago Fed's financial conditions index, which
 *    carries credit spreads, leverage and funding markets.
 * 3. Risk appetite is the 10y−2y curve alone, with capped penalties. Here it is
 *    half market fear (the VIX, averaged over about a month) and half curve.
 * 4. Two engines. The live z-score policy layer never sets the label. This is
 *    one engine: these two scores set the label, nothing else.
 *
 * Every constant was set before any outcome was looked at, at a round value
 * with a stated reading (the comment beside it), not fitted. The quadrant
 * lines sit at the middle of each scale, 50 and 50, and the label goes through
 * the live state machine unchanged, so confirmation and shock rules match.
 *
 * Inputs are only what the bundled month-end cache holds back to 1990: the
 * one- and three-month bills, the 2- and 10-year yields, the VIX and the
 * Chicago Fed NFCI. Inflation and credit-spread history are not bundled, which
 * is why the rate is judged against its own history rather than inflation and
 * why the NFCI stands in for spreads.
 *
 * Pure: every input is an argument (Invariant 12 lists this file).
 */
import {
  MISSING_SLOPE_FALLBACK,
  clamp,
  computeCurveSlope,
  computeRiskAppetiteScore,
  type RegimeKey,
} from "../regimeEngineCore";
import { computeDiagnostics } from "../regimeEngineDiagnostics";
import { advanceRegimeState, type RegimeMachineSnapshot } from "../regimeStateMachine";
import type { TreasuryData } from "../types";

/** Never the live ENGINE_VERSION; a record scored here says so. */
export const CANDIDATE_ENGINE_VERSION = "candidate-2026-12-16";

/** Both quadrant lines at the middle of their scales. */
const CANDIDATE_THRESHOLDS = {
  baseRateTightness: 0,
  tightnessRegime: 50,
  riskAppetiteRegime: 50,
} as const;

/** Rate level: 0.5% (near zero) reads 0, 6.0% (2000, 2007 peaks) reads 100. */
const LEVEL_FROM = 0.5;
const LEVEL_TO = 6.0;
/** Months of month-end bill rates the rate is judged against: five years, one rate cycle. */
export const TRAILING_RATE_MONTHS = 60;
/** One standard deviation above the five-year mean adds 25 points to the 50 midpoint. */
const RELATIVE_POINTS_PER_SD = 25;
/** A floor on the spread so a decade at zero does not make a 0.25% move read as extreme. */
const RELATIVE_MIN_SD = 0.5;
/** NFCI is zero at its long-run average; ±0.5 (looser or tighter) spans the whole scale. */
const CONDITIONS_SPAN = 0.5;
/** The VIX at 12 (calm) reads 100 appetite, at 32 (stress) reads 0: 5 points per VIX point. */
const VIX_CALM = 12;
const VIX_POINTS = 5;
/** Daily closes averaged for the VIX: about one trading month. */
const VIX_WINDOW = 21;
/** Weights: funding pressure parts, then risk appetite parts. */
const WEIGHTS = { level: 0.4, relative: 0.3, conditions: 0.3, fear: 0.5, curve: 0.5 } as const;

/** What the candidate reads on one date. */
export type CandidateInputs = {
  treasury: TreasuryData;
  /** Month-end bill rate (see `billRate`) for each of the months before this one, oldest first. */
  trailingBillRates: readonly number[];
  /** Daily VIX closes up to this date, oldest first; the reading itself if no history. */
  vixCloses: readonly number[];
  /** Chicago Fed NFCI, latest weekly reading. */
  nfci: number | null;
};

/** The mean of the one- and three-month bills, so a debt-ceiling dislocation in one moves half as much. */
export const billRate = (yields: TreasuryData["yields"]): number | null => {
  const values = [yields.oneMonth, yields.threeMonth].filter((value): value is number => typeof value === "number");
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

type CandidateParts = {
  level: number;
  relative: number | null;
  conditions: number | null;
  fear: number | null;
  curve: number;
};

/** Each part on 0–100. A part with no input is null and its weight goes to the others. */
export const readCandidateParts = (inputs: CandidateInputs): CandidateParts | null => {
  const rate = billRate(inputs.treasury.yields);
  if (rate === null) return null;
  const level = clamp(((rate - LEVEL_FROM) / (LEVEL_TO - LEVEL_FROM)) * 100, 0, 100);

  const window = inputs.trailingBillRates.slice(-TRAILING_RATE_MONTHS);
  let relative: number | null = null;
  if (window.length === TRAILING_RATE_MONTHS) {
    const average = mean(window);
    const spread = Math.max(Math.sqrt(mean(window.map((value) => (value - average) ** 2))), RELATIVE_MIN_SD);
    relative = clamp(50 + ((rate - average) / spread) * RELATIVE_POINTS_PER_SD, 0, 100);
  }

  const conditions = inputs.nfci === null ? null : clamp(50 + (inputs.nfci / CONDITIONS_SPAN) * 50, 0, 100);

  const closes = inputs.vixCloses.slice(-VIX_WINDOW);
  const fear = closes.length === 0 ? null : clamp(100 - (mean(closes) - VIX_CALM) * VIX_POINTS, 0, 100);

  const slope = computeCurveSlope(inputs.treasury.yields) ?? MISSING_SLOPE_FALLBACK;
  return { level, relative, conditions, fear, curve: computeRiskAppetiteScore(slope) };
};

const weighted = (parts: ReadonlyArray<readonly [number | null, number]>): number => {
  const present = parts.filter((part): part is readonly [number, number] => part[0] !== null);
  const total = present.reduce((sum, [, weight]) => sum + weight, 0);
  return Math.round(present.reduce((sum, [value, weight]) => sum + value * weight, 0) / total);
};

type CandidateScore = {
  fundingPressure: number;
  riskAppetite: number;
  parts: CandidateParts;
  conditions: RegimeKey;
  machineState: RegimeMachineSnapshot;
};

/**
 * How the two risk-appetite parts combine. "mean" is the registered candidate.
 * "lower" takes the lower of the two (appetite needs calm markets and a normal
 * curve both); it was added after the replay showed the mean reading the 2008
 * crisis as Sunny, because rate cuts steepened the curve while the VIX was at
 * 60, so 2008 is not held out for it.
 */
type RiskAppetiteRule = "mean" | "lower";

/** One reading scored by the candidate, threaded through the live state machine. Null with no bill rate. */
export const scoreCandidate = (
  inputs: CandidateInputs,
  previousMachineState: RegimeMachineSnapshot | null,
  riskAppetiteRule: RiskAppetiteRule = "mean",
): CandidateScore | null => {
  const parts = readCandidateParts(inputs);
  if (parts === null) return null;
  const fundingPressure = weighted([
    [parts.level, WEIGHTS.level],
    [parts.relative, WEIGHTS.relative],
    [parts.conditions, WEIGHTS.conditions],
  ]);
  const riskAppetite =
    riskAppetiteRule === "lower" && parts.fear !== null
      ? Math.round(Math.min(parts.fear, parts.curve))
      : weighted([
          [parts.fear, WEIGHTS.fear],
          [parts.curve, WEIGHTS.curve],
        ]);
  const diagnostics = computeDiagnostics(fundingPressure, riskAppetite, CANDIDATE_THRESHOLDS);
  const step = advanceRegimeState(previousMachineState, {
    tightness: fundingPressure,
    riskAppetite,
    thresholds: CANDIDATE_THRESHOLDS,
    diagnostics,
  });
  return { fundingPressure, riskAppetite, parts, conditions: step.nextState, machineState: step.snapshot };
};
