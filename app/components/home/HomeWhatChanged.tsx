import { describeScoreMoveRanges } from "../../../lib/report/scores/marketMoveScale";
import { INPUT_TRAIL_PARAM, buildInputTrails, parseInputTrailSpan } from "../../../lib/report/home/inputTrail";
import { getTimeMachineYieldCurveSeries } from "../../../lib/timeMachine/timeMachineCache";
import type { HomeWeek } from "../../homePageModel";
import { WhatChangedSection } from "./WhatChangedSection";

/**
 * What changed. One table, every signal, each against the earlier
 * reading and against its own lines. It opens on the table: the card
 * says what the week did to the conditions and why, and each area's
 * row says which of its lines moved. Only a read with nothing to
 * compare says so over it.
 */
export function HomeWhatChanged({ week }: { week: HomeWeek }) {
  const {
    homepage, reportData, searchParams, historicalSelection, chosenArea, basis, basisDates,
    comparisonUnavailable, countedReading, signalChangeRows, conditionsTrail, inputHistory, changedTitle,
    homeQuestions,
  } = week;
  /* What the record's months did, drawn around this week: an archived month's reading has no later months to be judged by. */
  const moveRanges = historicalSelection ? null : describeScoreMoveRanges();
  return (
    <WhatChangedSection
      compact
      drawnAbove
      historyOpen={searchParams?.inputs === "1"}
      heading={changedTitle}
      rows={signalChangeRows}
      moveRanges={moveRanges}
      feelsLike={countedReading}
      history={{
        tightness: conditionsTrail.points.map((point) => ({ label: point.label, value: point.tightness })),
        riskAppetite: conditionsTrail.points.map((point) => ({ label: point.label, value: point.riskAppetite })),
      }}
      historyCaveat={conditionsTrail.caveat}
      inputHistory={historicalSelection ? undefined : inputHistory}
      inputTrails={historicalSelection ? undefined : buildInputTrails({
        treasury: reportData.treasury,
        materializedSignals: reportData.materializedSignals,
        rows: signalChangeRows,
        baseRateLine: reportData.assessment.thresholds.baseRateTightness,
        comparedWith: comparisonUnavailable ? null : homepage.weeklyDecisionCardModel.decision.reportDynamics.comparedWith,
        span: parseInputTrailSpan(searchParams?.[INPUT_TRAIL_PARAM]),
        monthEnds: getTimeMachineYieldCurveSeries(Number.MAX_SAFE_INTEGER),
      })}
      followsArea
      chosenArea={chosenArea}
      query={searchParams}
      lead={homeQuestions.changed?.answer}
      comparisonUnavailable={comparisonUnavailable}
      basis={basis} dates={basisDates}
    />
  );
}
