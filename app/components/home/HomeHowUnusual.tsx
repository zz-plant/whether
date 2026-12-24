import { isRegimeKey } from "../../../lib/regimePresentation";
import { COMPARE_PARAM, findCallChangeComparisons, findRecentCallChanges, parseCompareMonth } from "../../../lib/report/history/lastTimeCallChanged";
import { formatMonthLabel } from "../../../lib/timeMachine/monthFormatting";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { buildTimeMachineHref } from "../../../lib/timeMachine/timeMachineSelection";
import type { HomeWeek } from "../../homePageModel";
import { RecordSection } from "./RecordSection";

/** How unusual is this? */
export function HomeHowUnusual({ week }: { week: HomeWeek }) {
  const {
    searchParams, historicalSelection, regime, previousRegime, tightness, riskAppetite, callChangeLines,
    recordSeries, spellLengths, homeQuestions,
  } = week;
  /* Every change the card offers to compare with, each from the same walk, so a choice
     shows in place; the one drawn first is `?compare=`'s, else the last one the same way. */
  const changeComparisons = historicalSelection || !isRegimeKey(regime)
    ? null
    : findCallChangeComparisons({
        series: getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER),
        currentRegime: regime,
        previousRegime: previousRegime && isRegimeKey(previousRegime) ? previousRegime : null,
        currentScores: { tightness, riskAppetite },
      });
  const compareKey = parseCompareMonth(searchParams?.[COMPARE_PARAM]);
  /* Only on a week the call moved: the last time it moved the same way, and
     what the scores did over the three months after. Null otherwise, and the
     section renders nothing rather than reaching for the nearest analogue. */
  const lastTimeCallChanged = changeComparisons
    ? (compareKey ? changeComparisons.byKey[compareKey] : undefined) ?? changeComparisons.byKey[changeComparisons.defaultKey] ?? null
    : null;
  const turningPoints = findRecentCallChanges(recordSeries, 4).map((change) => ({
    label: `${formatMonthLabel(change.year, change.month)}, ${change.fromLabel} to ${change.toLabel}`,
    href: buildTimeMachineHref("/", { month: change.month, year: change.year }),
  }));
  return (
    <RecordSection
      lastTime={lastTimeCallChanged}
      comparisons={changeComparisons}
      callChangeLines={callChangeLines}
      query={searchParams}
      /* The card's links name every change, so "Last changes:" would repeat them. */
      turningPoints={lastTimeCallChanged ? [] : turningPoints}
      spellLengths={spellLengths}
      record={historicalSelection ? undefined : recordSeries} question={homeQuestions.record}
    />
  );
}
