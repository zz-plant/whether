import { DEFAULT_THRESHOLDS } from "../../regimeEngine";
import { formatThresholdNumber } from "../../formatters";
import { buildSignalInfluence } from "../wording/regimeDescription";
import {
  formatRegimeSignalValue,
  formatTrendArrow,
  regimeSignalLabelByKey,
  type RegimeSignalKey,
} from "../wording/reportFormatting";
import { comparisonBasis } from "../changes/comparisonBasis";
import { signalOrder } from "../wording/briefFormatting";
import { normalizeSignalContributions } from "../wording/signalFormatting";
import type { NormalizedSignalContribution } from "../wording/signalFormatting";
import type {
  HomeReportData,
  InputInfluenceItem,
  RegimeSignalIndicator,
} from "./homeBriefModel";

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
      pressureLabel: "No fresh reading",
      effectDetail: "We don't have a fresh reading for this input yet. It isn't affecting the guidance.",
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
          pressureLabel: gap >= 8 ? "Strong reason for caution" : "Reason for caution",
          effectDetail: `Funding pressure is ${rawValue.toFixed(1)}: ${gap.toFixed(1)} points above ${tightnessLine}, where conditions can change. Keep approvals and fixed costs tight.`,
          watchLabel: `Change line ${tightnessLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${gap.toFixed(1)} pts above`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "higher-is-worse",
          tone: "warning",
        }
      : {
          pressureLabel: Math.abs(gap) >= 8 ? "Room to expand" : "Room to loosen",
          effectDetail: `Funding pressure is ${rawValue.toFixed(1)}: ${Math.abs(gap).toFixed(1)} points below ${tightnessLine}, where conditions can change. We'd loosen the guidance if the other inputs improve too.`,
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
          pressureLabel: gap >= 8 ? "Plenty of room to expand" : "Room to expand",
          effectDetail: `Risk appetite is ${rawValue.toFixed(1)}: ${gap.toFixed(1)} points above ${riskLine}, where conditions can change. That leaves room for bigger bets you can undo.`,
          watchLabel: `Change line ${riskLine}`,
          watchValue: threshold,
          watchDistanceLabel: `${gap.toFixed(1)} pts above`,
          watchBuffer,
          chartDomain: { min: 0, max: 100 },
          pressureDirection: "lower-is-worse",
          tone: "positive",
        }
      : {
          pressureLabel: Math.abs(gap) >= 8 ? "Investors are cautious" : "Investors are a little cautious",
          effectDetail: `Risk appetite is ${rawValue.toFixed(1)}: ${Math.abs(gap).toFixed(1)} points below ${riskLine}, where conditions can change. Keep bets small.`,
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
        pressureLabel: "Expensive money",
        effectDetail: `${gap.toFixed(1)} pts above the cost-of-money line. Work with a long payback needs a stronger case.`,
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
        pressureLabel: "Cheaper money",
        effectDetail: `${Math.abs(gap).toFixed(1)} pts below the cost-of-money line. Rates aren't a reason to hold back.`,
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
      pressureLabel: "Rates in between",
      effectDetail: "Rates are near the cost-of-money line and aren't affecting the guidance much either way.",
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
      effectDetail: "The curve is still inverted. That keeps the guidance cautious even if other inputs improve.",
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
      pressureLabel: "Positive curve",
      effectDetail: "With a positive curve, we'd loosen the guidance if funding pressure eases too.",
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
    effectDetail: "The curve is nearly flat and isn't affecting the guidance much either way.",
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
        ? "No weekly change yet."
        : indicator?.trendDeltaLabel ?? "Weekly change unavailable.",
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
