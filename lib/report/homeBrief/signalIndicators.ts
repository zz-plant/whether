import { DEFAULT_THRESHOLDS } from "../../regimeEngine";
import { formatThresholdNumber } from "../../formatters";
import { buildSignalInfluence } from "../regimeDescription";
import {
  formatRegimeSignalValue,
  formatTrendArrow,
  regimeSignalLabelByKey,
  type RegimeSignalKey,
} from "../reportFormatting";
import { comparisonBasis } from "../comparisonBasis";
import { signalOrder } from "../briefFormatting";
import { normalizeSignalContributions } from "../signalFormatting";
import type { NormalizedSignalContribution } from "../signalFormatting";
import type {
  HomeReportData,
  InputInfluenceItem,
  RegimeSignalIndicator,
} from "../homeBriefModel";

export const buildRegimeSignalIndicators = ({
  assessment,
  reportDynamics,
}: {
  assessment: HomeReportData["assessment"];
  reportDynamics: HomeReportData["reportDynamics"];
}): RegimeSignalIndicator[] => {
  /* Each signal is moved against the week's comparison reading (last week's
     brief, or the previous month-end), and says so by its date. */
  const versusPrevious = comparisonBasis(reportDynamics?.comparedWith).versus;
  /* A move past its sanity threshold lands in `anomalySignals`, not
     `changedSignals`; reading only the first printed such a week as "No weekly
     delta". */
  const recordedDelta = (key: RegimeSignalKey): number | null =>
    reportDynamics?.changedSignals?.find((signal) => signal.key === key)?.delta
    ?? reportDynamics?.anomalySignals?.find((signal) => signal.key === key)?.delta
    ?? null;

  const scoreFor = (key: RegimeSignalKey): number | null => {
    if (key === "tightness") return assessment.scores.tightness;
    if (key === "riskAppetite") return assessment.scores.riskAppetite;
    const value = key === "baseRate" ? assessment.scores.baseRate : assessment.scores.curveSlope;
    return typeof value === "number" ? value : null;
  };

  const sparklineFor = (key: RegimeSignalKey, rawValue: number | null): number[] => {
    if (key === "tightness") return [assessment.thresholds.tightnessRegime, assessment.scores.tightness];
    if (key === "riskAppetite") return [assessment.thresholds.riskAppetiteRegime, assessment.scores.riskAppetite];
    if (rawValue === null) return [];
    return [key === "baseRate" ? DEFAULT_THRESHOLDS.baseRateTightness : 0, rawValue];
  };

  return signalOrder.map((key) => {
    const rawValue = scoreFor(key);
    const delta = recordedDelta(key);
    return {
      key,
      label: regimeSignalLabelByKey[key],
      valueLabel: formatRegimeSignalValue(rawValue, key),
      rawValue,
      trendArrow: formatTrendArrow(delta),
      trendDeltaLabel: delta === null ? "No weekly delta" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)} ${versusPrevious}`,
      sparkline: sparklineFor(key, rawValue),
      isFallback: rawValue === null || delta === null,
    };
  });
};

const buildInputInfluenceFallback = ({
  assessment,
}: {
  assessment: HomeReportData["assessment"];
}) =>
  normalizeSignalContributions(
    buildSignalInfluence({
      tightness: assessment.scores.tightness,
      riskAppetite: assessment.scores.riskAppetite,
      baseRate: typeof assessment.scores.baseRate === "number" ? assessment.scores.baseRate : null,
      curveSlope:
        typeof assessment.scores.curveSlope === "number" ? assessment.scores.curveSlope : null,
      thresholds: {
        ...DEFAULT_THRESHOLDS,
        ...assessment.thresholds,
      },
    }),
  );

const buildInputInfluenceDescription = ({
  key,
  rawValue,
  assessment,
}: {
  key: RegimeSignalKey;
  rawValue: number | null;
  assessment: HomeReportData["assessment"];
}): Pick<
  InputInfluenceItem,
  | "pressureLabel"
  | "effectDetail"
  | "watchLabel"
  | "watchValue"
  | "watchDistanceLabel"
  | "watchBuffer"
  | "chartDomain"
  | "pressureDirection"
  | "tone"
> => {
  if (typeof rawValue !== "number") {
    return {
      pressureLabel: "Waiting on a fresh read",
      effectDetail: "This input is not carrying a current directional push into the guidance yet.",
      watchLabel: "Refresh pending",
      watchValue: null,
      watchDistanceLabel: "Distance unavailable",
      watchBuffer: null,
      chartDomain: null,
      pressureDirection: "higher-is-worse",
      tone: "neutral",
    };
  }

  const buildChartDomain = ({
    current,
    threshold,
    buffer,
    minClamp,
    maxClamp,
  }: {
    current: number;
    threshold: number;
    buffer: number;
    minClamp?: number;
    maxClamp?: number;
  }) => {
    const padding = Math.max(buffer * 1.5, Math.abs(current - threshold) * 0.7, 0.1);
    const min = Math.min(current, threshold) - padding;
    const max = Math.max(current, threshold) + padding;
    return {
      min: typeof minClamp === "number" ? Math.min(min, minClamp) : min,
      max: typeof maxClamp === "number" ? Math.max(max, maxClamp) : max,
    };
  };

  if (key === "tightness") {
    const gap = rawValue - assessment.thresholds.tightnessRegime;
    const tightnessLine = formatThresholdNumber(assessment.thresholds.tightnessRegime);
    const threshold = assessment.thresholds.tightnessRegime;
    const watchBuffer = 8;
    return gap >= 0
      ? {
          pressureLabel: gap >= 8 ? "Strong defensive pull" : "Defensive pull",
          effectDetail: `Funding pressure is ${rawValue.toFixed(1)}: ${gap.toFixed(1)} points above ${tightnessLine}, where conditions change. Approvals and fixed-cost tolerance stay tighter.`,
          watchLabel: `Change line ${tightnessLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${gap.toFixed(1)} pts above`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "higher-is-worse",
          tone: "warning",
        }
      : {
          pressureLabel: Math.abs(gap) >= 8 ? "Expansion support" : "Room to loosen",
          effectDetail: `Funding pressure is ${rawValue.toFixed(1)}: ${Math.abs(gap).toFixed(1)} points below ${tightnessLine}, where conditions change. The guidance has room to loosen if other inputs confirm.`,
          watchLabel: `Change line ${tightnessLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${Math.abs(gap).toFixed(1)} pts below`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "higher-is-worse",
          tone: "positive",
        };
  }

  if (key === "riskAppetite") {
    const gap = rawValue - assessment.thresholds.riskAppetiteRegime;
    const riskLine = formatThresholdNumber(assessment.thresholds.riskAppetiteRegime);
    const threshold = assessment.thresholds.riskAppetiteRegime;
    const watchBuffer = 8;
    return gap >= 0
      ? {
          pressureLabel: gap >= 8 ? "Strong expansion support" : "Expansion support",
          effectDetail: `Risk appetite is ${rawValue.toFixed(1)}: ${gap.toFixed(1)} points above ${riskLine}, where conditions change. The guidance can carry larger reversible bets.`,
          watchLabel: `Change line ${riskLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${gap.toFixed(1)} pts above`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "lower-is-worse",
          tone: "positive",
        }
      : {
          pressureLabel: Math.abs(gap) >= 8 ? "Risk-off pressure" : "Capping risk-taking",
          effectDetail: `Risk appetite is ${rawValue.toFixed(1)}: ${Math.abs(gap).toFixed(1)} points below ${riskLine}, where conditions change. Bet size and expansion appetite stay capped.`,
          watchLabel: `Change line ${riskLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${Math.abs(gap).toFixed(1)} pts below`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "lower-is-worse",
          tone: "warning",
        };
  }

  if (key === "baseRate") {
    const gap = rawValue - DEFAULT_THRESHOLDS.baseRateTightness;
    const threshold = DEFAULT_THRESHOLDS.baseRateTightness;
    const watchBuffer = 0.25;
    const chartDomain = buildChartDomain({
      current: rawValue,
      threshold,
      buffer: 0.35,
      minClamp: 0,
    });
    if (gap > 0.25) {
      return {
        pressureLabel: "Payback pressure",
        effectDetail: `${gap.toFixed(1)} pts above the cost-of-money line, so long-payback work needs harder proof.`,
        watchLabel: `Cost-of-money line ${threshold.toFixed(1)}%`,
        watchValue: threshold,
        watchDistanceLabel: `${gap.toFixed(2)}% above`,
        watchBuffer,
        chartDomain,
        pressureDirection: "higher-is-worse",
        tone: "warning",
      };
    }
    if (gap < -0.25) {
      return {
        pressureLabel: "Rate relief",
        effectDetail: `${Math.abs(gap).toFixed(1)} pts below the cost-of-money line, so rates are not the main drag on approvals.`,
        watchLabel: `Cost-of-money line ${threshold.toFixed(1)}%`,
        watchValue: threshold,
        watchDistanceLabel: `${Math.abs(gap).toFixed(2)}% below`,
        watchBuffer,
        chartDomain,
        pressureDirection: "higher-is-worse",
        tone: "positive",
      };
    }
    return {
      pressureLabel: "Neutral rate read",
      effectDetail: "Rates are near the cost-of-money line, so they are not giving the model a strong directional shove.",
      watchLabel: `Cost-of-money line ${threshold.toFixed(1)}%`,
      watchValue: threshold,
      watchDistanceLabel: `${Math.abs(gap).toFixed(2)}% away`,
      watchBuffer,
      chartDomain,
      pressureDirection: "higher-is-worse",
      tone: "neutral",
    };
  }

  const threshold = 0;
  const watchBuffer = 0.1;
  const chartDomain = buildChartDomain({
    current: rawValue,
    threshold,
    buffer: 0.12,
  });
  if (rawValue < -0.1) {
    return {
      pressureLabel: "Recession caution",
      effectDetail: "The curve is still inverted, so expansion confidence stays capped even if other inputs improve.",
      watchLabel: "Below 0.0% = inversion",
      watchValue: threshold,
      watchDistanceLabel: `${Math.abs(rawValue - threshold).toFixed(2)}% below`,
      watchBuffer,
      chartDomain,
      pressureDirection: "lower-is-worse",
      tone: "warning",
    };
  }
  if (rawValue > 0.1) {
    return {
      pressureLabel: "Expansion confidence",
      effectDetail: "A positive curve supports looser guidance if funding pressure also eases.",
      watchLabel: "Below 0.0% = inversion",
      watchValue: threshold,
      watchDistanceLabel: `${Math.abs(rawValue - threshold).toFixed(2)}% above`,
      watchBuffer,
      chartDomain,
      pressureDirection: "lower-is-worse",
      tone: "positive",
    };
  }
  return {
    pressureLabel: "Near the line",
    effectDetail: "The curve is near flat, so it is not giving the model a strong directional push yet.",
    watchLabel: "Below 0.0% = inversion",
    watchValue: threshold,
    watchDistanceLabel: `${Math.abs(rawValue - threshold).toFixed(2)}% away`,
    watchBuffer,
    chartDomain,
    pressureDirection: "lower-is-worse",
    tone: "neutral",
  };
};

export const buildInputInfluenceItems = ({
  assessment,
  reportDynamics,
  regimeSignalIndicators,
}: {
  assessment: HomeReportData["assessment"];
  reportDynamics: HomeReportData["reportDynamics"];
  regimeSignalIndicators: RegimeSignalIndicator[];
}): InputInfluenceItem[] => {
  const signalContributions = reportDynamics?.signalContributions?.length
    ? reportDynamics.signalContributions
    : buildInputInfluenceFallback({ assessment });
  const contributionByKey = new Map(
    signalContributions.map((item: NormalizedSignalContribution) => [
      item.key,
      item,
    ] as const),
  );
  const indicatorByKey = new Map(regimeSignalIndicators.map((item) => [item.key, item]));

  return signalOrder.map((key) => {
    const indicator = indicatorByKey.get(key);
    const contribution = contributionByKey.get(key);
    const influencePercent = contribution ? Math.round(contribution.normalized * 100) : 0;
    const description = buildInputInfluenceDescription({
      key,
      rawValue: indicator?.rawValue ?? null,
      assessment,
    });

    return {
      key,
      label: indicator?.label ?? regimeSignalLabelByKey[key],
      valueLabel: indicator?.valueLabel ?? "—",
      currentValue: indicator?.rawValue ?? null,
      pressureLabel: description.pressureLabel,
      effectDetail: description.effectDetail,
      influencePercent,
      influencePercentLabel: contribution?.normalizedPercentLabel ?? `${influencePercent}%`,
      trendArrow: indicator?.trendArrow ?? "→",
      trendLabel: indicator?.isFallback
        ? "No fresh weekly delta yet."
        : indicator?.trendDeltaLabel ?? "Weekly delta unavailable.",
      watchLabel: description.watchLabel,
      watchValue: description.watchValue,
      watchDistanceLabel: description.watchDistanceLabel,
      watchBuffer: description.watchBuffer,
      chartDomain: description.chartDomain,
      pressureDirection: description.pressureDirection,
      sparkline: indicator?.sparkline ?? [],
      tone: description.tone,
    };
  });
};
