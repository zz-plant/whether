import { NextResponse } from "next/server";
import { loadReportRouteContext } from "../../../../lib/api/reportRoute";
import {
  buildWeeklyMandatePayload,
  integrationTargets,
  parseIntegrationTarget,
} from "../../../../lib/integrationBriefs";
import { buildPostureState, readPostureDecisionEvents } from "../../../../lib/report/brief/postureStateSource";
import { buildBriefDocumentFromReport } from "../../../../lib/report/brief/briefDocument";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const targetParam = searchParams.get("target");
  const target = parseIntegrationTarget(targetParam ?? "slack");

  if (!target) {
    return NextResponse.json(
      {
        error: "Invalid integration target.",
        supportedTargets: integrationTargets,
      },
      { status: 400 },
    );
  }

  const [{ reportData, degraded }, decisionEvents] = await Promise.all([
    loadReportRouteContext({ route: "/api/integrations/weekly-mandate" }),
    readPostureDecisionEvents(),
  ]);
  const { assessment, treasury } = reportData;
  const postureState = await buildPostureState({
    record: treasury,
    assessment,
    reportDynamics: reportData.reportDynamics,
    decisionEvents,
  });
  const document = await buildBriefDocumentFromReport(reportData, { degraded, postureState });

  return NextResponse.json({
    target,
    recordDate: treasury.record_date,
    payload: buildWeeklyMandatePayload(target, document, postureState),
    postureState,
    degraded,
  });
}
