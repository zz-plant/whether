import { mock, setSystemTime } from "bun:test";
import type { unstable_cache } from "next/cache";
import { buildOperatingSnapshot } from "../../lib/operatingState/snapshot";
import { resetOperatingSnapshotStore } from "../../lib/operatingState/snapshotStore";
import type { OperatingSnapshot } from "../../lib/operatingState/types";
import { regimeAtCoordinates } from "../../lib/regimePhaseSpace";
import { assembleCurrentWeekBrief } from "../../lib/report/brief/publishedBriefRecord";
import { getPublishedBriefs } from "../../lib/report/brief/publishedBriefs";
import { parseOperatorContextFromCookies } from "../../lib/report/company/operatorContext";
import type { HomePageSearchParams } from "../../lib/report/home/homeMetadata";
import { assembleHomePage } from "../../lib/report/home/homePageAssembler";
import * as homePageAssemblyLoader from "../../lib/report/home/homePageAssemblyLoader";
import { createHomePageReportDataLoader } from "../../lib/report/home/homePageData";
import { snapshotData } from "../../lib/snapshot";
import { liveMacroSeries } from "./reportFixtures";
import { mountRouter } from "./renderPage";

/** The two rates that decide the week: the 1-month bill, and the 10-year rate minus the 2-year. */
export type Rates = { oneMonth: number; slope: number };

export type MadeUpWeek = {
  /** Last week's rates, scored and published the way the site would have. */
  before: Rates;
  now: Rates;
};

const LAST_WEEK = "2026-12-28";
const THIS_WEEK = "2027-01-04";
const readAt = (recordDate: string) => new Date(`${recordDate}T15:00:00.000Z`);

const mockAny: any = mock;
const uncached: typeof unstable_cache = (load) => load;
const realLoader = { ...homePageAssemblyLoader };

const inputsFor = ({ oneMonth, slope }: Rates, recordDate: string) => {
  const live = { record_date: recordDate, fetched_at: `${recordDate}T14:00:00.000Z`, isLive: true };
  const twoYear = 4.85;
  return {
    treasury: {
      ...snapshotData,
      ...live,
      fallback_at: undefined,
      fallback_reason: undefined,
      yields: { ...snapshotData.yields, oneMonth, threeMonth: oneMonth, twoYear, tenYear: Math.round((twoYear + slope) * 100) / 100 },
    },
    macroSeries: liveMacroSeries.map((series) => ({
      ...series,
      ...live,
      /* Calm markets, so the two rates alone decide the scores whatever the bundled data says that month. */
      ...(series.id === "VIX_INDEX" ? { value: 15, history: [] } : {}),
      ...(series.id === "CHICAGO_FCI" ? { value: -0.5, history: [] } : {}),
    })),
    now: readAt(recordDate),
  };
};

/**
 * Runs `read` in a week that hasn't happened: last week's brief is published from made-up rates,
 * this week's reading is stored, and the clock stands on its Monday, so every page, brief and
 * message reads it as the live site would. A change of conditions has had its first reading, so
 * this one confirms it.
 *
 * The published list is put back afterwards. The home page's loader is the same assembly without
 * the request's cookies or the data cache, as in `renderHome.ts`.
 */
export const inMadeUpWeek = async <Result>(
  { before, now }: MadeUpWeek,
  read: (week: { snapshot: OperatingSnapshot; previous: OperatingSnapshot; now: Date }) => Promise<Result>,
): Promise<Result> => {
  mountRouter("/");
  mockAny.module("../../lib/report/home/homePageAssemblyLoader", () => ({
    ...realLoader,
    loadHomePageAssembly: async (params?: HomePageSearchParams) => {
      const operatorContext = parseOperatorContextFromCookies("");
      const homepage = await assembleHomePage(
        { searchParams: params, operatorContext },
        { loadHomePageReportData: createHomePageReportDataLoader({ testCache: uncached }) },
      );
      return { homepage, reportData: homepage.reportResult.ok ? homepage.reportResult.data : homepage.reportResult.fallback, operatorContext };
    },
  }));

  const briefs = getPublishedBriefs();
  const published = [...briefs];
  try {
    const lastMonday = inputsFor(before, LAST_WEEK);
    setSystemTime(lastMonday.now);
    briefs.splice(0, briefs.length, ...published.filter((brief) => brief.recordDate < LAST_WEEK));
    const previous = buildOperatingSnapshot(lastMonday);
    await resetOperatingSnapshotStore().write(previous);
    const frozen = await assembleCurrentWeekBrief({ now: lastMonday.now });
    if (!frozen.ok) throw new Error(`last week was not publishable: ${frozen.reason}`);
    briefs.unshift(frozen.record);

    const thisMonday = inputsFor(now, THIS_WEEK);
    setSystemTime(thisMonday.now);
    const { tightness, riskAppetite } = buildOperatingSnapshot(thisMonday).assessment.scores;
    const candidate = regimeAtCoordinates(tightness, riskAppetite);
    const previousMachineState =
      candidate === previous.assessment.regime ? previous.machineState : { ...previous.machineState, pendingState: candidate, pendingCount: 1 };
    const snapshot = buildOperatingSnapshot({ ...thisMonday, previousMachineState });
    await resetOperatingSnapshotStore().write(snapshot);
    return await read({ snapshot, previous, now: thisMonday.now });
  } finally {
    briefs.splice(0, briefs.length, ...published);
    resetOperatingSnapshotStore();
    setSystemTime();
  }
};
