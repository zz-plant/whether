import { loadReportDataSafe, type ReportData, type ReportDataFallback, type ReportSearchParams } from "../report/data/reportData";
import { loadHomePageReportData } from "../report/home/homePageData";

type ReportRouteContext = {
  reportData: ReportData | ReportDataFallback;
  degraded: boolean;
};

export const loadReportRouteContext = async ({
  route,
  searchParams,
}: {
  route: string;
  searchParams?: ReportSearchParams;
}): Promise<ReportRouteContext> => {
  /* The current week's reading is the same report the homepage serves: route handlers
     without a historical selection read it through the shared "use cache" entry so an
     API call does not re-assemble the report per request. Historical selections keep
     their own loader because they are not the cached current reading. */
  const reportResult = searchParams
    ? await loadReportDataSafe(searchParams, { route })
    : await loadHomePageReportData(undefined);

  return {
    reportData: reportResult.ok ? reportResult.data : reportResult.fallback,
    degraded: !reportResult.ok,
  };
};
