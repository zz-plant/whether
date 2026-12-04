import { buildVersionedApiEnvelope, jsonResponse } from "../../../../lib/api/edgeResponse";
import { buildSlackBrief } from "../../../../lib/export/briefBuilders";
import { loadReportRouteContext } from "../../../../lib/api/reportRoute";
import { buildPostureState } from "../../../../lib/report/postureStateSource";
import { buildBriefDocumentFromReport } from "../../../../lib/report/briefDocument";

export const runtime = "edge";
export const revalidate = 0;
export const dynamic = "force-dynamic";

export async function GET() {
  const { reportData, degraded } = await loadReportRouteContext({ route: "/api/brief/slack" });
  const { assessment, treasury } = reportData;
  const postureState = await buildPostureState({
    record: treasury,
    assessment,
    reportDynamics: reportData.reportDynamics,
  });
  const brief = buildSlackBrief(await buildBriefDocumentFromReport(reportData, { degraded, postureState }));

  return jsonResponse(
    buildVersionedApiEnvelope({
      brief,
      recordDate: treasury.record_date,
      generatedAt: new Date().toISOString(),
      version: "v1",
      postureState,
      degraded,
    }),
  );
}
