import { comparisonBasis, describeGuidanceStands } from "../changes/comparisonBasis";
import { getWeeklyPostureHistory } from "../../summary/weeklyPostureHistory";
import { formatThresholdNumber } from "../../formatters";
import { REGIME_LABELS } from "../../regimePresentation";
import { formatBoundaryDistance, joinSentences, regimeSignalLabelByKey } from "../wording/reportFormatting";
import { isImprovingSignalDelta } from "../data/reportData";
import type {
  FlipRiskMeterState,
  HistoricalTimelineItem,
  HomeBriefTrustWarning,
  HomeReportData,
  MemoryRailItem,
  Regime,
  SignalChange,
  WhyThisCallItem,
} from "./homeBriefModel";
import type { WeeklyDecisionCardViewModel } from "./homeBriefModel";
import { regimeSignalLabel } from "../wording/signalTranslations";

export const buildMemoryRail = (
  recordDateLabel: string | undefined,
  currentRegime: Regime,
): MemoryRailItem[] => {
  const priorEntries = getWeeklyPostureHistory()
    .filter((entry) => (recordDateLabel ? entry.record_date !== recordDateLabel : true))
    .slice(-3)
    .map((entry) => ({
      label: entry.record_date,
      posture: REGIME_LABELS[entry.regime],
    }));

  return [
    ...priorEntries,
    {
      label: recordDateLabel ?? "Current",
      posture: REGIME_LABELS[currentRegime],
    },
  ].slice(-4);
};

export const buildHistoricalTimeline = ({
  currentRegime,
  regimeSeries,
  historicalSelection,
}: {
  currentRegime: Regime;
  regimeSeries?: HomeReportData["regimeSeries"];
  historicalSelection?: HomeReportData["historicalSelection"];
}): HistoricalTimelineItem[] => {
  const selectedYear = historicalSelection?.year;
  const selectedMonth = historicalSelection?.month;
  const fallback = [
    { label: "Current", posture: REGIME_LABELS[currentRegime], isCurrent: true },
  ];

  if (!regimeSeries || regimeSeries.length === 0) {
    return fallback;
  }

  const scopedSeries = regimeSeries
    .filter((entry) => {
      if (!selectedYear || !selectedMonth) {
        return true;
      }

      if (entry.year < selectedYear) {
        return true;
      }

      return entry.year === selectedYear && entry.month <= selectedMonth;
    })
    .slice(-8);

  if (scopedSeries.length === 0) {
    return fallback;
  }

  const currentKey =
    selectedYear && selectedMonth
      ? `${selectedYear}-${selectedMonth}`
      : `${scopedSeries[scopedSeries.length - 1]?.year}-${scopedSeries[scopedSeries.length - 1]?.month}`;

  return scopedSeries.map((entry) => {
    const labelDate = new Date(entry.recordDate);
    const isValidDate = !Number.isNaN(labelDate.valueOf());
    const label = isValidDate
      ? labelDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "UTC",
        })
      : entry.recordDate;

    return {
      label,
      posture: REGIME_LABELS[entry.regime],
      month: entry.month,
      year: entry.year,
      recordDate: entry.recordDate,
      summary: entry.summary,
      isCurrent: `${entry.year}-${entry.month}` === currentKey,
    };
  });
};

/**
 * "Freezing for 5 months", or the weather word alone.
 *
 * This replaced a stage word ("Freezing — Late (Fragile)") that the engine
 * derived from direction and distance to the line, and that a reader could only
 * decode on the glossary. A duration needs no definition. It is counted in
 * month-end readings, the only history the page has, and only while the latest
 * month-end agrees with this week's call: the monthly series can trail the
 * weekly call by up to five weeks, and a run of Sunny months printed beside a
 * Freezing call would contradict it. Under two months the count says nothing a
 * reader can use, so the word stands alone.
 */
export const formatRegimeWithDuration = ({
  label,
  currentRegime,
  regimeSeries,
  historicalSelection,
}: {
  label: string;
  currentRegime: Regime;
  regimeSeries?: HomeReportData["regimeSeries"];
  historicalSelection?: HomeReportData["historicalSelection"];
}): string => {
  const selectedYear = historicalSelection?.year;
  const selectedMonth = historicalSelection?.month;
  const scoped = (regimeSeries ?? []).filter(
    (entry) =>
      !selectedYear ||
      !selectedMonth ||
      entry.year < selectedYear ||
      (entry.year === selectedYear && entry.month <= selectedMonth),
  );
  let months = 0;
  for (let index = scoped.length - 1; index >= 0; index -= 1) {
    if (scoped[index]?.regime !== currentRegime) break;
    months += 1;
  }
  return months >= 2 ? `${label} for ${months} months` : label;
};

const describeSignalDirection = (
  signal: SignalChange,
): "improved" | "got worse" | "didn't move" => {
  if (signal.delta === 0) {
    return "didn't move";
  }

  return isImprovingSignalDelta(signal.key, signal.delta) ? "improved" : "got worse";
};

/**
 * Written as a clause that reads correctly both after "…, and" and on its own
 * as a sentence, so the same string can carry the momentum line and the
 * top-driver fallback without a carrier phrase gluing a verb onto a verb.
 */
const overallDirectionCopy: Record<string, string> = {
  improving: "the other inputs improved overall",
  deteriorating: "the other inputs got worse overall",
  mixed: "the other inputs were mixed",
  stable: "nothing else moved much",
  /* Unreachable while a signal is named beside it — a week with no comparison
     has no changed signals — and present so the map cannot answer "nothing else
     moved much" for a week nothing was compared. */
  unavailable: "there's no earlier reading to compare the other inputs with",
};

export const buildWhyThisCall = ({
  tightnessGap,
  riskGap,
  tightnessThreshold,
  riskThreshold,
  tightnessDirection,
  riskDirection,
  reportDynamics,
  transitionWatch,
  pendingFlipDetail,
}: {
  tightnessGap: number;
  riskGap: number;
  tightnessNow: number;
  riskNow: number;
  tightnessThreshold: number;
  riskThreshold: number;
  tightnessDirection: "riseAbove" | "fallToOrBelow";
  riskDirection: "riseAbove" | "fallToOrBelow";
  reportDynamics: HomeReportData["reportDynamics"];
  transitionWatch: "ON" | "OFF";
  /** Set when the regime state machine already holds a pending quadrant change: replaces the
   *  distance line, which would otherwise measure a boundary the readings have already crossed. */
  pendingFlipDetail?: string;
}): WhyThisCallItem[] => {
  const nearestIsTightness = tightnessGap <= riskGap;
  const nearestGap = nearestIsTightness ? tightnessGap : riskGap;
  const boundaryLabel = nearestIsTightness ? regimeSignalLabel.tightness : regimeSignalLabel.riskAppetite;
  const boundaryThreshold = nearestIsTightness ? tightnessThreshold : riskThreshold;
  const boundaryDirection = (nearestIsTightness ? tightnessDirection : riskDirection) === "riseAbove"
    ? "rises above"
    : "falls to or below";
  const boundaryConsequence = nearestIsTightness
    ? "take another look at the fixed costs you've approved"
    : "take another look at the hiring and expansion you've approved";
  const changedSignal = reportDynamics?.changedSignals[0];

  return [
    {
      key: "distance-to-regime-change",
      label: "How close conditions are to changing",
      detail: pendingFlipDetail ?? `${formatBoundaryDistance({ label: boundaryLabel, points: nearestGap, threshold: boundaryThreshold })} If it ${boundaryDirection} ${formatThresholdNumber(boundaryThreshold)}, ${boundaryConsequence}.`,
    },
    {
      key: "momentum",
      label: "What moved this week",
      detail:
        changedSignal
          ? `${regimeSignalLabelByKey[changedSignal.key]} ${describeSignalDirection(changedSignal)}, and ${overallDirectionCopy[reportDynamics?.directionLabel ?? "stable"]}.`
          : "Nothing moved much. This week's guidance is based on where the scores already were.",
    },
    {
      key: "signal-reliability",
      label: "Change watch",
      detail:
        transitionWatch === "ON"
          ? "On. Hold off on new headcount, multi-quarter vendor contracts and roadmap work you can't undo until next week's live reading is in and the guidance is confirmed."
          : "Off. You can make this week's decisions on this reading. The pause lines in the current guidance still apply.",
    },
  ];
};

export const buildFlipRiskMeterState = (
  regimeDistance?: WeeklyDecisionCardViewModel["diagnostics"]["regimeDistance"],
): FlipRiskMeterState => {
  if (!regimeDistance || !Number.isFinite(regimeDistance.pointsToFlip)) {
    return {
      progressPercent: 8,
      urgencyLabel: "Unknown",
      detailLabel: "We need one more live reading to tell how close conditions are to changing.",
      triggerLabel: "There's no fresh reading to measure from.",
    };
  }

  const pointsToFlip = Math.max(0, Math.round(regimeDistance.pointsToFlipNormalized));
  const clampedDistance = Math.min(pointsToFlip, 12);
  const progressPercent = Math.max(10, Math.round(((12 - clampedDistance) / 12) * 100));
  const triggerLabel = `${regimeDistance.dimensionLabel} ${regimeDistance.thresholdDirection === "riseAbove" ? "above" : "to or below"} ${formatThresholdNumber(regimeDistance.thresholdValue)}.`;

  /* Urgency is measured on the tightness-equivalent scale the published margin
     cuts at (`pointsToFlipNormalized`), at the margin's own 5/12 boundaries —
     inverted, so this meter and the "Room before a change" line can never give
     one geometry two verdicts. On a raw-points scale the risk axis's bands
     would fire 4.5x early: risk appetite 3 points from its line is 13.5
     tightness-equivalent, which the margin rightly calls clear. */

  /* The bands are the published margin's own: HIGH margin (more than 12) is
     Low urgency, MED (to 12) Medium, LOW (to 5) High. */
  if (pointsToFlip <= 5) {
    return {
      progressPercent,
      urgencyLabel: "High",
      detailLabel: "Conditions are close to changing. Take another look at big commitments before you lock in the spend.",
      triggerLabel,
    };
  }

  if (pointsToFlip <= 12) {
    return {
      progressPercent,
      urgencyLabel: "Medium",
      detailLabel: "Conditions could change within weeks. Only commit to what you can undo, and check back weekly.",
      triggerLabel,
    };
  }

  return {
    progressPercent,
    urgencyLabel: "Low",
    detailLabel: "Conditions aren't close to changing. Keep this week’s pace unless the scores turn.",
    triggerLabel,
  };
};

export const buildStartRouteDeltaBlock = ({
  currentRegime,
  regimeAlert,
  reportDynamics,
  evidenceItems,
  guardrail,
  reversalTrigger,
  failureModes,
  trendLabel,
  historicalTimeline,
  heldDecision,
}: {
  currentRegime: Regime;
  regimeAlert: HomeReportData["regimeAlert"];
  reportDynamics: HomeReportData["reportDynamics"];
  evidenceItems: NonNullable<HomeReportData["reportEvidenceItems"]>;
  guardrail: string;
  reversalTrigger: string;
  failureModes: HomeBriefTrustWarning[];
  trendLabel: string;
  historicalTimeline: HistoricalTimelineItem[];
  heldDecision: string;
}) => {
  const isReturningUser = historicalTimeline.length >= 2;
  const changedSignals = reportDynamics?.changedSignals ?? [];
  const hasMeaningfulDelta = Boolean(regimeAlert) || changedSignals.length > 0;

  if (!isReturningUser) {
    return {
      isReturningUser: false,
      hasMeaningfulDelta: false,
      fallbackCopy:
        "This is your first review this cycle. Read this week's guidance, then make your first decision from it.",
      items: [],
    };
  }

  if (!hasMeaningfulDelta) {
    return {
      isReturningUser: true,
      hasMeaningfulDelta: false,
      fallbackCopy:
        `Nothing much moved. ${describeGuidanceStands(comparisonBasis(reportDynamics?.comparedWith))} ${heldDecision} Re-check when: ${reversalTrigger}`,
      items: [],
    };
  }

  const topDriver = changedSignals[0];
  const topDriverEvidence = topDriver
    ? evidenceItems.find((item) => item.key === topDriver.key)
    : evidenceItems[0];
  const topFailureMode = failureModes[0]?.warning;
  const items = [];

  if (regimeAlert) {
    items.push({
      id: "posture-shift" as const,
      label: "Conditions changed",
      detail: `Conditions moved from ${REGIME_LABELS[regimeAlert.previousRegime]} to ${REGIME_LABELS[currentRegime]}. Re-check this week's guidance before committing anything you can't undo.`,
      href: "/operate" as const,
    });
  }

  if (topDriver) {
    items.push({
      id: "top-driver" as const,
      label: "What moved most",
      detail: joinSentences(
        `${regimeSignalLabelByKey[topDriver.key]} ${describeSignalDirection(topDriver)}`,
        topDriverEvidence?.immediateImplication
          ?? overallDirectionCopy[trendLabel.toLowerCase()]
          ?? overallDirectionCopy.stable,
      ),
      href: "/signals" as const,
    });
  }

  items.push({
    id: "trigger-risk" as const,
    label: "What could pause or change it",
    detail: joinSentences(
      topFailureMode,
      `The pause line: ${guardrail}`,
      `Conditions change if: ${reversalTrigger}`,
    ),
    href: "/operate" as const,
  });

  return {
    isReturningUser: true,
    hasMeaningfulDelta: true,
    fallbackCopy: "",
    items: items.slice(0, 3),
  };
};
