import { buildAgentPayload, buildAgentPrompt } from "../agentHandoff";
import { buildPostureState, readPostureDecisionEvents } from "../report/brief/postureStateSource";
import type { PostureTransitionEvent } from "../storage/postureTransitionEventRepository";
import type { ReportData, ReportDataFallback } from "../report/data/reportData";
import { resolveWeekGuidance } from "../report/brief/weeklyBriefSnapshot";
import { buildSummaryHash } from "../summary/summaryHash";
import { loadReportRouteContext } from "./reportRoute";
import { buildVersionedApiEnvelope, jsonResponse } from "./edgeResponse";

type CadenceRouteData = ReportData | ReportDataFallback;

type CadenceSummary = {
  copy: string;
  provenance: unknown;
  recordDateLabel: string | null;
};

/** The weekly and monthly routes hand an agent the same reading and the same decision support. */
export const buildCadenceAgentHandoff = async (
  reportData: CadenceRouteData,
  summary: Parameters<typeof buildSummaryHash>[0] & { structured: unknown },
  decisionEvents?: PostureTransitionEvent[],
) => {
  const { assessment, treasury, sensors, macroSeries, reportDynamics, startItems, stopItems } = reportData;
  const postureState = await buildPostureState({ record: treasury, assessment, reportDynamics, decisionEvents });

  return {
    structured: summary.structured,
    agentHandoff: {
      payload: buildAgentPayload(assessment, treasury, sensors, macroSeries, {
        decisionSupport: {
          reportDynamics,
          guidance: resolveWeekGuidance(reportData, postureState),
          startItems,
          stopItems,
          postureState,
        },
      }),
      prompt: buildAgentPrompt(assessment, treasury),
    },
    summaryHash: buildSummaryHash(summary),
  };
};

export const buildCadenceRouteResponse = async <TSummary extends CadenceSummary>({
  route,
  buildSummary,
  buildExtraPayload,
}: {
  route: string;
  buildSummary: (reportData: CadenceRouteData) => TSummary;
  buildExtraPayload?: (
    input: { reportData: CadenceRouteData; summary: TSummary; decisionEvents: PostureTransitionEvent[] }
  ) => Record<string, unknown> | Promise<Record<string, unknown>>;
}) => {
  /* The decision-event read does not depend on the report; start it alongside when the
     route builds a handoff that reads it. */
  const decisionEventsPromise = buildExtraPayload ? readPostureDecisionEvents() : Promise.resolve([]);
  const { reportData, degraded } = await loadReportRouteContext({ route });
  const summary = buildSummary(reportData);
  const decisionEvents = await decisionEventsPromise;
  const extraPayload = buildExtraPayload ? await buildExtraPayload({ reportData, summary, decisionEvents }) : {};

  return jsonResponse(
    buildVersionedApiEnvelope({
      summary,
      copy: summary.copy,
      provenance: summary.provenance,
      recordDateLabel: summary.recordDateLabel,
      degraded,
      generatedAt: new Date().toISOString(),
      version: "v1",
      ...extraPayload,
    }),
  );
};
