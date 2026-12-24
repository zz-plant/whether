import { buildFlipProximity } from "../../../lib/report/scores/flipProximity";
import { describeMarketMoveScale } from "../../../lib/report/scores/marketMoveScale";
import { anyPauseLineMet } from "../../../lib/report/data/reportEvidence";
import { formatDecisionReversal } from "../../../lib/report/wording/reportFormatting";
import { getTimeMachineYieldCurveSeries } from "../../../lib/timeMachine/timeMachineCache";
import type { HomeWeek } from "../../homePageModel";
import { buildV2HeroSignalData } from "../../viewModel";
import { WhatWouldChangeSection } from "./WhatWouldChangeSection";

/**
 * What would change the guidance: its pause and restart lines, the
 * line where conditions change, and where the reading sits.
 */
export function HomeWhatWouldChange({ week }: { week: HomeWeek }) {
  const {
    homepage, reportData, regime, tightness, riskAppetite, callChangeLines, countedReading,
    reversalTriggerLabel, resumeWhenLabel, guardrailLabel, flipConditionLabels, scoreLadders,
    conditionsTrail, ruleChart, homeQuestions,
  } = week;
  /* The change line in the market's units, line by line in the order the
     "Conditions change if" sentence names them; none on a held week, whose
     sentence is the hold's condition (`buildFlipProximity`). Only the "In
     interest-rate terms" fold under that sentence prints them. */
  const v2HeroSignalData = {
    ...buildV2HeroSignalData(reportData),
    flipProximity: buildFlipProximity(reportData.assessment).map((line) => ({
      ...line,
      /* Each move against a Fed step and the record's own months, so a reader
         can hold a headline against the line (`marketMoveScale.ts`). */
      scale: describeMarketMoveScale({
        input: line.input,
        move: line.inputMove,
        baseRateUsed: reportData.assessment.scores.baseRateUsed,
        series: getTimeMachineYieldCurveSeries(Number.MAX_SAFE_INTEGER),
      }),
    })),
  };
  /* The guidance's restart line: the lead area's, as /trust and every paste print it. */
  const leadItem = homepage.weeklyDecisionCardModel.decision.actionStripItems?.at(0);
  const leadResumeCondition = leadItem?.reversalCondition;
  return (
    <WhatWouldChangeSection
      feelsLike={countedReading}
      ladders={scoreLadders}
      flipProximity={v2HeroSignalData.flipProximity}
      reversalTrigger={reversalTriggerLabel}
      resumeWhen={resumeWhenLabel}
      guardrail={guardrailLabel}
      leadResume={leadResumeCondition ? formatDecisionReversal(leadResumeCondition) : undefined}
      leadHeld={leadItem ? anyPauseLineMet([leadItem], { tightness, riskAppetite }) : undefined}
      flipConditions={flipConditionLabels}
      callChangeLines={callChangeLines}
      regime={regime}
      conditionsTrail={conditionsTrail}
      ruleChart={ruleChart} question={homeQuestions.watch}
    />
  );
}
