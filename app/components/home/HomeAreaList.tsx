import type { HomeWeek } from "../../homePageModel";
import { DecisionPicker } from "./DecisionPicker";

/**
 * The five areas on a page with no rows in the brief: a saved copy, whose lines are
 * an old reading's, and an archived month. A live week's rows are the one list of
 * them on the page (2026-12-23), where this printed the held areas again.
 */
export function HomeAreaList({ week }: { week: HomeWeek }) {
  const {
    decisionPickerOptions, chosenArea, regime, stageLabel, activeRunway, savedReadingDate,
    historicalSelection, homeQuestions, basisDates, areaGroups,
  } = week;
  return (
    <DecisionPicker
      options={decisionPickerOptions}
      initialSelected={chosenArea}
      regime={regime}
      stageLabel={stageLabel}
      activeRunway={activeRunway}
      savedReadingDate={savedReadingDate}
      isHistorical={Boolean(historicalSelection)}
      question={homeQuestions.areas} dates={basisDates}
      groups={areaGroups}
    />
  );
}
