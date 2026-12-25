import { buildVersionedApiEnvelope, jsonResponse } from "../../../lib/api/edgeResponse";
import { loadReportRouteContext } from "../../../lib/api/reportRoute";
import { buildWeeklyDigest } from "../../../lib/signalOps";
import { buildPostureState, readPostureDecisionEvents } from "../../../lib/report/brief/postureStateSource";
import { getRegimeAlertRepository } from "../../../lib/storage/regimeAlertRepository";

export async function GET() {
  const repository = getRegimeAlertRepository();
  const backend = repository.backendStatus();
  const [alertsResult, deliveriesResult, { reportData, degraded: reportDegraded }, decisionEvents] = await Promise.all([
    repository.listAlerts({ limit: 64 }),
    repository.listDeliveries({ limit: 128 }),
    loadReportRouteContext({ route: "/api/weekly-digest" }),
    readPostureDecisionEvents(),
  ]);

  const digest = buildWeeklyDigest(alertsResult.alerts);
  const postureState = await buildPostureState({
    record: reportData.treasury,
    assessment: reportData.assessment,
    reportDynamics: reportData.reportDynamics,
    decisionEvents,
  });
  const degraded = reportDegraded || backend === "local-fallback";
  const alertCount = alertsResult.alerts.length;
  const deliveryCount = deliveriesResult.deliveries.length;

  return jsonResponse(
    buildVersionedApiEnvelope({
      digest,
      postureState,
      alertCount,
      deliveryCount,
      degraded,
      backend,
      generatedAt: new Date().toISOString(),
      version: "v1",
      deprecated: {
        alertCount,
        deliveryCount,
        note: "Top-level alertCount and deliveryCount remain canonical; deprecated nested aliases remain temporarily for compatibility while posture semantics come from postureState contract.",
      },
    }),
  );
}
