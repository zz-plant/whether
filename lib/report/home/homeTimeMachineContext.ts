import { formatDateUTC, formatWeekMondayUTC } from "../../formatters";
import { liveWeekLabel } from "../brief/publishedBriefs";
import { getLatestTimeMachineSnapshot } from "../../timeMachine/timeMachineCache";
import { resolveHistoricalDate } from "../../timeMachine/timeMachine";
import {
  buildTimeMachineHref,
  getAdjacentTimeMachineRequest,
  parseTimeMachineRequest,
  resolveTimeMachineSelection,
} from "../../timeMachine/timeMachineSelection";
import type { HomePageSearchParams } from "./homeMetadata";
import type { getMonthlyRegimeHistory } from "../../summary/monthlyRegimeHistory";

type HomeTimeMachineContext = {
  timeMachineRequest: ReturnType<typeof parseTimeMachineRequest>;
  historicalSelection: ReturnType<typeof resolveTimeMachineSelection>;
  nextHistoricalRequest: ReturnType<typeof getAdjacentTimeMachineRequest>;
  operateHref: string;
  prevWeekHref: string | null;
  nextWeekHref: string | null;
  weekOfLabel: string;
  periodLabel: string;
  alignedRegimeHistory: ReturnType<typeof getMonthlyRegimeHistory>;
};

/**
 * Resolves the homepage's time-machine navigation, period labels, and history cutoff
 * in one pure helper so `app/page.tsx` stays focused on layout and composition.
 */
export function resolveHomeTimeMachineContext({
  searchParams,
  regimeHistory,
  recordDate,
}: {
  searchParams?: HomePageSearchParams;
  regimeHistory: ReturnType<typeof getMonthlyRegimeHistory>;
  recordDate: string;
}): HomeTimeMachineContext {
  const timeMachineRequest = parseTimeMachineRequest(searchParams);
  const operateHref = buildTimeMachineHref("/operate", timeMachineRequest);
  const historicalSelection = resolveTimeMachineSelection(searchParams);

  const previousHistoricalRequest = historicalSelection
    ? getAdjacentTimeMachineRequest(historicalSelection, "previous")
    : null;
  const nextHistoricalRequest = historicalSelection
    ? getAdjacentTimeMachineRequest(historicalSelection, "next")
    : null;
  const latestSnapshot = getLatestTimeMachineSnapshot();

  const prevWeekHref = historicalSelection
    ? (previousHistoricalRequest ? buildTimeMachineHref("/", previousHistoricalRequest) : null)
    : (latestSnapshot ? buildTimeMachineHref("/", { month: latestSnapshot.month, year: latestSnapshot.year }) : null);
  const nextWeekHref = historicalSelection
    ? (nextHistoricalRequest ? buildTimeMachineHref("/", nextHistoricalRequest) : "/")
    : null;

  const weekOfLabel = `Week of ${(historicalSelection ? formatWeekMondayUTC : liveWeekLabel)(recordDate)}`;
  const periodLabel = historicalSelection
    ? `Month-end ${formatDateUTC(historicalSelection.asOf)}`
    : weekOfLabel;

  const asOfDate = timeMachineRequest
    ? resolveHistoricalDate(timeMachineRequest.year, timeMachineRequest.month)
    : null;
  const asOfTimestamp = asOfDate ? new Date(asOfDate).getTime() : Number.NaN;
  const alignedRegimeHistory = Number.isFinite(asOfTimestamp)
    ? regimeHistory.filter((entry) => new Date(entry.record_date).getTime() <= asOfTimestamp)
    : regimeHistory;

  return {
    timeMachineRequest,
    historicalSelection,
    nextHistoricalRequest,
    operateHref,
    prevWeekHref,
    nextWeekHref,
    weekOfLabel,
    periodLabel,
    alignedRegimeHistory,
  };
}
