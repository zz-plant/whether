import type { ReactElement } from "react";
import type { SignalsPageModel, SignalsPageSearchParams } from "../evidencePageModel";
import type { FocusTab } from "../evidenceQueryState";
import { SignalsWhatChangedSection } from "./evidenceReaderSections";
import { SignalsInstrumentsSection } from "./evidenceInstruments";
import { GuidancePageFoot, guidanceCheckSections } from "./guidanceChecks";

/**
 * "Why this guidance?", in the order a reader asks: what changed, how the scores that moved are
 * worked out, whether the data behind them is current, what would make the guidance wrong, and
 * the two instruments for trying it with other lines or another month.
 *
 * Returned as an array, and called rather than rendered. `ReportShell` wraps each child in a
 * divided, padded row, and `Children.toArray` flattens arrays but not a component's output, so a
 * component returning a fragment put every section in one row.
 */
export const signalsEvidenceSections = ({
  model,
  focusLabelByTab,
  searchParams,
}: {
  model: SignalsPageModel;
  focusLabelByTab: Record<FocusTab, string>;
  searchParams?: SignalsPageSearchParams;
}): ReactElement[] => [
  <SignalsWhatChangedSection
    key="what-changed"
    rows={model.changedSignalRows}
    activeFocus={model.activeFocus}
    focusLabelByTab={focusLabelByTab}
    focusInstruments={model.focusInstruments}
    searchParams={searchParams}
    basis={model.basis}
    flow={model.signalFlow}
  />,
  ...guidanceCheckSections({ model, searchParams }),
  <SignalsInstrumentsSection
    key="instruments"
    assessment={model.assessment}
    treasury={model.treasury}
    regimeSeries={model.regimeSeries}
    selectedYear={model.selectedYear}
    selectedMonth={model.selectedMonth}
    isHistorical={Boolean(model.historicalSelection)}
    cacheCoverage={model.cacheCoverage}
    cacheMonthsByYear={model.cacheMonthsByYear}
    invalidHistoricalSelection={model.invalidHistoricalSelection}
    monthPickerOpen={model.monthPickerOpen}
    inputChoice={model.inputChoice}
    questions={model.instrumentQuestions}
    searchParams={searchParams}
  />,
  <GuidancePageFoot key="foot" model={model} searchParams={searchParams} />,
];
