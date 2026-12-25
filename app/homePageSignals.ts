import { ruleMetricLabel } from "../lib/report/decisions/boundedDecisionRules";
import { buildSignalChangeRows } from "../lib/report/home/homeSectionModel";
import { buildHomeHistoryModels } from "./homePageHistory";
import type { HomeReading } from "./homePageReading";

/**
 * The signals behind the call: a row for each against its own lines, the two scores as
 * ladders, and the months that led here. "What changed", "Why these conditions" and
 * "What would change our mind?" draw them.
 */
export function buildHomeSignals(reading: HomeReading) {
  const {
    homepage, reportData, alignedRegimeHistory, boundedConditions, callChangeLines, previousScores,
    tightness, tightnessPressure, tightnessSaturated, riskAppetite, tightnessDelta, riskAppetiteDelta,
  } = reading;
  const metricLines = {
    tightness: {
      pause: boundedConditions?.pause.find((condition) => condition.metric === "tightness")?.value,
      resume: boundedConditions?.resume.find((condition) => condition.metric === "tightness")?.value,
      callChange: callChangeLines.tightness,
    },
    riskAppetite: {
      pause: boundedConditions?.pause.find((condition) => condition.metric === "riskAppetite")?.value,
      resume: boundedConditions?.resume.find((condition) => condition.metric === "riskAppetite")?.value,
      callChange: callChangeLines.riskAppetite,
    },
  };
  const signalChangeRows = buildSignalChangeRows({
    indicators: homepage.weeklyDecisionCardModel.diagnostics.regimeSignalIndicators,
    dynamics: homepage.weeklyDecisionCardModel.decision.reportDynamics,
    lines: metricLines,
    tightnessPressure,
    tightnessSaturated,
  });
  const scoreLadders = [
    {
      metric: "tightness" as const,
      label: ruleMetricLabel.tightness,
      value: tightness,
      previous: previousScores ? Number((tightness - tightnessDelta).toFixed(1)) : null,
      lines: signalChangeRows.find((row) => row.key === "tightness")?.lines ?? [
        { kind: "callChange" as const, value: callChangeLines.tightness },
      ],
    },
    {
      metric: "riskAppetite" as const,
      label: ruleMetricLabel.riskAppetite,
      value: riskAppetite,
      previous: previousScores ? Number((riskAppetite - riskAppetiteDelta).toFixed(1)) : null,
      lines: signalChangeRows.find((row) => row.key === "riskAppetite")?.lines ?? [
        { kind: "callChange" as const, value: callChangeLines.riskAppetite },
      ],
    },
  ];
  const { conditionsTrail, inputHistory } = buildHomeHistoryModels({ reportData, alignedRegimeHistory });

  return { signalChangeRows, scoreLadders, conditionsTrail, inputHistory };
}
