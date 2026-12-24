import { buildVersionedApiEnvelope, jsonResponse } from "../../../lib/api/edgeResponse";
import { loadReportRouteContext } from "../../../lib/api/reportRoute";
import { buildMonthlySummary } from "../../../lib/summary/monthlySummary";
import { buildSummaryDelta } from "../../../lib/summary/summaryDelta";
import { buildWeeklySummary } from "../../../lib/summary/weeklySummary";
import { buildPostureState, readPostureDecisionEvents } from "../../../lib/report/brief/postureStateSource";

export const revalidate = 3600;

export async function GET() {
  const [{ reportData, degraded }, decisionEvents] = await Promise.all([
    loadReportRouteContext({ route: "/api/summary-delta" }),
    readPostureDecisionEvents(),
  ]);
  const { assessment, treasuryProvenance, recordDateLabel, treasury } = reportData;
  // The record date, as /api/weekly passes it; this passed the week-ending Friday.
  const weeklySummary = buildWeeklySummary({
    assessment,
    provenance: treasuryProvenance,
    recordDateLabel,
    record: treasury,
  });
  const monthlySummary = buildMonthlySummary({
    assessment,
    provenance: treasuryProvenance,
    recordDateLabel,
    record: treasury,
  });
  const delta = buildSummaryDelta(weeklySummary, monthlySummary);
  const postureState = await buildPostureState({
    record: treasury,
    assessment,
    reportDynamics: reportData.reportDynamics,
    decisionEvents,
  });

  return jsonResponse(
    buildVersionedApiEnvelope({
      delta,
      summaries: {
        weekly: weeklySummary,
        monthly: monthlySummary,
      },
      postureState,
      generatedAt: new Date().toISOString(),
      version: "v2",
      degraded,
      deprecated: {
        note: "Use postureState.currentState, postureState.lastCommittedChangeEvent, and postureState.whatFlipsNext for canonical posture semantics.",
      },
    }),
  );
}
