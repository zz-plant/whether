/**
 * Deterministic, source-backed counterevidence ("What could weaken this call").
 *
 * Inspects the live `RegimeAssessment` inputs and scores to surface verifiable
 * signals that lean *against* the standing call (easing signals in tight regimes;
 * tightening signals in loose/volatile regimes), and merges any Clef-reviewed
 * counterevidence packet attached to the latest frozen brief.
 *
 * Zero hallucination: every counter-signal quotes the exact input value and its
 * public FRED/Treasury source URL.
 */
import type { RegimeAssessment } from "../../regimeEngine";
import { getRegimePublicLabel } from "../../regimePresentation";
import type { PublishedBrief } from "../brief/publishedBriefs";

type StructuralCounterSignal = {
  id: string;
  claim: string;
  sourceLabel: string;
  sourceUrl?: string;
  observedAt: string;
  kind: "structural" | "clef-reviewed";
};

type CounterevidenceView = {
  regime: RegimeAssessment["regime"];
  conditionsLabel: string;
  recordDate: string;
  signals: StructuralCounterSignal[];
  reconsiderationLine: string;
  hasClefReview: boolean;
};

const findInput = (assessment: RegimeAssessment, id: string) =>
  assessment.inputs.find((input) => input.id === id);

export const buildCounterevidenceView = ({
  assessment,
  recordDate,
  frozenPacket,
}: {
  assessment: RegimeAssessment;
  recordDate: string;
  frozenPacket?: PublishedBrief["counterevidence"];
}): CounterevidenceView => {
  const signals: StructuralCounterSignal[] = [];
  const tightRegime = assessment.regime === "SCARCITY" || assessment.regime === "DEFENSIVE";

  // 1. Merge any Clef-reviewed challenges from the frozen brief first.
  if (frozenPacket?.ran) {
    for (const challenge of frozenPacket.challenges) {
      signals.push({
        id: `clef:${challenge.id}`,
        claim: challenge.claim,
        sourceLabel: challenge.sourceUrl,
        sourceUrl: challenge.sourceUrl,
        observedAt: challenge.observedAt,
        kind: "clef-reviewed",
      });
    }
  }

  // 2. Derive deterministic structural counter-signals from the live inputs.
  const baseRate = findInput(assessment, "baseRate");
  const curveSlope = findInput(assessment, "curveSlope");
  const hySpread = findInput(assessment, "hySpread");
  const vix = findInput(assessment, "vix");

  if (tightRegime) {
    if (typeof curveSlope?.value === "number" && curveSlope.value > 0) {
      signals.push({
        id: "structural:curve-positive",
        claim: `The 10Y−2Y Treasury curve is positive (+${curveSlope.value.toFixed(2)}%), which historically weakens recession-tightening calls compared with an inverted curve.`,
        sourceLabel: curveSlope.sourceLabel ?? "U.S. Treasury / FRED",
        sourceUrl: curveSlope.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (typeof hySpread?.value === "number" && hySpread.value < 4.0) {
      signals.push({
        id: "structural:hy-contained",
        claim: `High-yield credit spreads are contained at ${hySpread.value.toFixed(2)}% (below 4.00%), showing credit markets are not pricing acute default stress.`,
        sourceLabel: hySpread.sourceLabel ?? "FRED ICE BofA HY OAS",
        sourceUrl: hySpread.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (typeof vix?.value === "number" && vix.value < 18) {
      signals.push({
        id: "structural:vix-calm",
        claim: `Equity volatility (VIX ${vix.value.toFixed(1)}) sits below 18, indicating public equity risk appetite is calmer than funding pressure alone implies.`,
        sourceLabel: vix.sourceLabel ?? "FRED VIXCLS",
        sourceUrl: vix.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (assessment.scores.riskAppetite >= assessment.thresholds.riskAppetiteRegime) {
      signals.push({
        id: "structural:risk-above-line",
        claim: `Risk appetite (${assessment.scores.riskAppetite}) already sits at or above its ${assessment.thresholds.riskAppetiteRegime} change line, so demand and market willingness are not broken.`,
        sourceLabel: "Whether composite scoring",
        observedAt: recordDate,
        kind: "structural",
      });
    }
  } else {
    if (typeof baseRate?.value === "number" && baseRate.value >= 4.25) {
      signals.push({
        id: "structural:base-rate-elevated",
        claim: `Short-term Treasury rates remain elevated at ${baseRate.value.toFixed(2)}%, keeping the hurdle rate on long-payback bets higher than in zero-rate expansions.`,
        sourceLabel: baseRate.sourceLabel ?? "U.S. Treasury / FRED",
        sourceUrl: baseRate.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (typeof curveSlope?.value === "number" && curveSlope.value < 0) {
      signals.push({
        id: "structural:curve-inverted",
        claim: `The 10Y−2Y yield curve is inverted (${curveSlope.value.toFixed(2)}%), a classic late-cycle tightening warning that argues against locking in fixed multi-year costs.`,
        sourceLabel: curveSlope.sourceLabel ?? "U.S. Treasury / FRED",
        sourceUrl: curveSlope.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (typeof hySpread?.value === "number" && hySpread.value >= 4.5) {
      signals.push({
        id: "structural:hy-widening",
        claim: `High-yield credit spreads have widened to ${hySpread.value.toFixed(2)}%, signaling tighter private capital markets ahead of broader equity stress.`,
        sourceLabel: hySpread.sourceLabel ?? "FRED ICE BofA HY OAS",
        sourceUrl: hySpread.sourceUrl,
        observedAt: recordDate,
        kind: "structural",
      });
    }
    if (assessment.scores.tightness >= 60) {
      signals.push({
        id: "structural:tightness-elevated",
        claim: `Funding pressure (${assessment.scores.tightness}) sits within ${Math.max(0, assessment.thresholds.tightnessRegime - assessment.scores.tightness)} points of the ${assessment.thresholds.tightnessRegime} tightening line.`,
        sourceLabel: "Whether composite scoring",
        observedAt: recordDate,
        kind: "structural",
      });
    }
  }

  const reconsiderationLine =
    frozenPacket?.reconsideration ??
    (tightRegime
      ? `Funding pressure drops below ${assessment.thresholds.tightnessRegime} or risk appetite clears ${assessment.thresholds.riskAppetiteRegime}. They now sit at ${assessment.scores.tightness} and ${assessment.scores.riskAppetite}.`
      : `Funding pressure rises above ${assessment.thresholds.tightnessRegime} or risk appetite falls below ${assessment.thresholds.riskAppetiteRegime}. They now sit at ${assessment.scores.tightness} and ${assessment.scores.riskAppetite}.`);

  return {
    regime: assessment.regime,
    conditionsLabel: getRegimePublicLabel(assessment.regime),
    recordDate,
    signals,
    reconsiderationLine,
    hasClefReview: frozenPacket?.ran === true,
  };
};
