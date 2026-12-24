import { loadWeeklyBriefSnapshot } from "../report/brief/weeklyBriefSnapshot";
import type { ReportSearchParams } from "../report/data/reportData";

/* A route's query is read by `parseCliQuery` (`lib/cli/queryContracts.ts`). */
export const loadCliRouteContext = async ({
  route,
  searchParams,
}: {
  route: string;
  searchParams?: ReportSearchParams;
}) => {
  const { reportData, degraded, snapshot } = await loadWeeklyBriefSnapshot(searchParams, { route });
  if (!snapshot.postureState) {
    throw new Error(`CLI route ${route} could not build posture state.`);
  }

  return {
    reportData,
    degraded,
    postureState: snapshot.postureState,
    snapshot,
  };
};
