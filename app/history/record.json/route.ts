import { buildMonthEndRecordJson, buildMonthEndRecordRows } from "../../../lib/report/history/monthEndRecordDownload";
import { siteUrl } from "../../../lib/siteUrl";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";

export const revalidate = 3600;

/** Every month-end reading since January 2012, as /history draws it (`lib/report/history/monthEndRecordDownload.ts`). */
export function GET() {
  const rows = buildMonthEndRecordRows(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER));
  return Response.json(buildMonthEndRecordJson(rows, siteUrl), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
