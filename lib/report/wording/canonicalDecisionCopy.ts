import type { PostureStateContract } from "../brief/postureStateContract";
import type { buildHomeBriefModel } from "../homeBrief/homeBriefModel";
import type { WeeklyCallContract } from "../brief/weeklyCallContract";

export type CanonicalDecisionCopy = {
  currentRegimeLabel: string;
  operatingCall: string;
  doNowLines: string[];
  flipTrigger: string;
  flipConditions: string[];
};

export const buildFlipConditionsWithoutTriggerDuplication = ({
  flipTrigger,
  flipConditions,
  maxItems = 4,
}: {
  flipTrigger: string;
  flipConditions: string[];
  maxItems?: number;
}) => {
  const normalizedTrigger = flipTrigger.trim();

  return flipConditions
    .map((condition) => condition.trim())
    .filter((condition) => condition.length > 0)
    .filter((condition, index, conditions) => conditions.indexOf(condition) === index)
    .filter((condition) => condition !== normalizedTrigger)
    .slice(0, maxItems);
};

type HomeBriefModel = ReturnType<typeof buildHomeBriefModel>;

const FALLBACK_DO_NOW_LINE = "Keep last week's rules until the scores move.";
const FALLBACK_FLIP_TRIGGER = "Check the scores again at the next reading.";

export const buildCanonicalDecisionCopy = ({
  homeBriefModel,
  postureState,
  weeklyCall,
}: {
  homeBriefModel: HomeBriefModel;
  postureState: PostureStateContract;
  weeklyCall?: WeeklyCallContract;
}): CanonicalDecisionCopy => {
  const doNowLines = [
    weeklyCall?.actionNow,
    homeBriefModel.actionNowShort,
    ...homeBriefModel.actionStripItems.map((item) => item.areaActionNow),
    weeklyCall?.pauseIf,
    homeBriefModel.guardrail,
  ]
    .map((line) => line?.trim())
    .filter((line): line is string => Boolean(line && line.length > 0))
    .filter((line, index, lines) => lines.indexOf(line) === index)
    .slice(0, 3);

  const compactFlipConditions = homeBriefModel.canonicalFlipConditions
    .map((condition) => condition.label.trim())
    .filter((label) => label.length > 0);
  /* The posture state's lines are the two halves of the trigger, so listing
     them in the watch list restated the change line printed beside it. */
  const flipConditions = [
    ...compactFlipConditions,
    ...homeBriefModel.compactFlipConditionLabels,
  ]
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .filter((line, index, lines) => lines.indexOf(line) === index)
    .slice(0, 4);
  const resolvedFlipTrigger =
    (weeklyCall?.callChangesIf ?? postureState.whatFlipsNext.flipTrigger.trim())
    || flipConditions[0]
    || FALLBACK_FLIP_TRIGGER;

  return {
    currentRegimeLabel: weeklyCall?.regimeStage ?? homeBriefModel.postureWithStageLabel ?? homeBriefModel.postureLabel,
    operatingCall: weeklyCall?.currentCall ?? homeBriefModel.operatingStanceLine,
    doNowLines: doNowLines.length > 0 ? doNowLines : [FALLBACK_DO_NOW_LINE],
    flipTrigger: resolvedFlipTrigger,
    flipConditions: weeklyCall?.flipConditionLabels?.length
      ? weeklyCall.flipConditionLabels
      : flipConditions.length > 0
        ? flipConditions
        : [FALLBACK_FLIP_TRIGGER],
  };
};
