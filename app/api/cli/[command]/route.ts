import { NextRequest, NextResponse } from "next/server";
import { buildReportDynamics } from "../../../../lib/report/data/reportData";
import { loadReportRouteContext } from "../../../../lib/api/reportRoute";
import { loadCliRouteContext } from "../../../../lib/api/cliRoute";
import {
  buildCliCallContract,
  buildCliChangesContract,
  buildCliRegimeContract,
  buildCliStatusContract,
  buildCliStatusExpandedContract,
  buildScenarioContract,
} from "../../../../lib/cli/contracts";
import { applyScenarioOverridesToTreasury } from "../../../../lib/cli/scenarioInputs";
import { CLI_QUERIES, parseCliQuery, resolveWeeksWindow } from "../../../../lib/cli/queryContracts";
import { DEFAULT_THRESHOLDS, evaluateRegime } from "../../../../lib/regimeEngine";
import { getRegimeDisplayLabel } from "../../../../lib/regimePresentation";
import { resolvePublishedConfidence } from "../../../../lib/report/scores/confidence";
import { formatConfidencePlainLabel } from "../../../../lib/report/wording/reportFormatting";
import { monthEndComparisonReading } from "../../../../lib/report/changes/weekComparison";
import { findTimeMachineGovernedAssessment } from "../../../../lib/timeMachine/timeMachineCache";

export const revalidate = 0;
export const dynamic = "force-dynamic";

/*
 * `/api/cli/<command>` is one route handler, not seven near-identical files. Every
 * command reads the same query contract and the same report context; the differences
 * are the builder and, for `history`, `scenario` and `diagnostics`, the body. The URL
 * each command answers is unchanged.
 */

const DEFAULT_WINDOW_WEEKS = 52;
const MAX_WINDOW_WEEKS = 52;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type CliHandler = (request: NextRequest) => Promise<Response>;

/** `status`, `call`, `changes` and `regime` all return a contract over the same three inputs. */
const contractHandlers = {
  call: buildCliCallContract,
  changes: buildCliChangesContract,
  regime: buildCliRegimeContract,
} as const;

const readContract =
  (command: keyof typeof contractHandlers): CliHandler =>
  async (request) => {
    const query = parseCliQuery(request, CLI_QUERIES[command]);
    if (query instanceof NextResponse) return query;

    const { reportData, degraded, postureState } = await loadCliRouteContext({
      route: `/api/cli/${command}`,
      searchParams: query.asOf,
    });

    return NextResponse.json(contractHandlers[command]({ reportData, postureState, degraded }));
  };

const readStatus: CliHandler = async (request) => {
  const query = parseCliQuery(request, CLI_QUERIES.status);
  if (query instanceof NextResponse) return query;

  const { reportData, degraded, postureState } = await loadCliRouteContext({
    route: "/api/cli/status",
    searchParams: query.asOf,
  });

  const build = query.view === "expanded" ? buildCliStatusExpandedContract : buildCliStatusContract;
  return NextResponse.json(build({ reportData, postureState, degraded }));
};

const readDiagnostics: CliHandler = async (request) => {
  const query = parseCliQuery(request, CLI_QUERIES.diagnostics);
  if (query instanceof NextResponse) return query;

  const { reportData, degraded } = await loadReportRouteContext({ route: "/api/cli/diagnostics", searchParams: query.asOf });

  return NextResponse.json({
    version: "v1",
    generatedAt: new Date().toISOString(),
    topDrivers: reportData.reportEvidenceItems.slice(0, 10).map((item) => ({
      title: item.title,
      confidenceLabel: item.confidenceLabel,
      directionLabel: item.directionLabel,
      immediateImplication: item.immediateImplication,
    })),
    degraded,
  });
};

const readScenario: CliHandler = async (request) => {
  // The scores are read as the agent tools read them (`numberInput`): finite, zero included.
  const query = parseCliQuery(request, CLI_QUERIES.scenario);
  if (query instanceof NextResponse) return query;

  const tightness = query.tightness ?? null;
  const riskAppetite = query["risk-appetite"] ?? null;

  const { reportData } = await loadReportRouteContext({ route: "/api/cli/scenario" });

  const beforeLabel = getRegimeDisplayLabel({
    regime: reportData.assessment.regime,
    confidence: resolvePublishedConfidence({ assessment: reportData.assessment, record: reportData.treasury }).label,
    momentum: reportData.reportDynamics.directionLabel,
    transitionWatch: reportData.assessment.diagnostics.transitionWatch,
  }).label;

  const scenarioTreasury = applyScenarioOverridesToTreasury({
    treasury: reportData.treasury,
    tightness,
    riskAppetite,
  });

  const scenarioAssessment = evaluateRegime(scenarioTreasury, DEFAULT_THRESHOLDS);

  const afterLabel = getRegimeDisplayLabel({
    regime: scenarioAssessment.regime,
    confidence: resolvePublishedConfidence({ assessment: scenarioAssessment, record: scenarioTreasury }).label,
    momentum: reportData.reportDynamics.directionLabel,
    transitionWatch: scenarioAssessment.diagnostics.transitionWatch,
  }).label;

  return NextResponse.json(
    buildScenarioContract({
      postureBefore: beforeLabel,
      postureAfter: afterLabel,
      inputs: {
        tightness,
        riskAppetite,
      },
    }),
  );
};

/*
 * Each month-end on the record in the last `weeks` weeks, counted back from the newest
 * month-end the report reads, newest first. A row is what that month's own brief publishes
 * (`?asOf=` the same month): its margin from its governed assessment, and its trend against
 * the month-end before it, through the brief's own `buildReportDynamics`.
 *
 * Until 2026-10-27 every row printed this week's margin and trend, and `weeks` counted rows,
 * so `weeks=12` returned a year. The default moved from 12 to 52 with it, so a request
 * without `weeks` returns the same twelve month-ends it always did.
 */
const readHistory: CliHandler = async (request) => {
  const query = parseCliQuery(request, CLI_QUERIES.history);
  if (query instanceof NextResponse) return query;

  const weeksParam = resolveWeeksWindow({
    weeks: query.weeks,
    defaultWeeks: DEFAULT_WINDOW_WEEKS,
    maxWeeks: MAX_WINDOW_WEEKS,
  });

  const { reportData, degraded } = await loadReportRouteContext({ route: "/api/cli/history", searchParams: query.asOf });
  const { regimeSeries, thresholds } = reportData;
  const newest = regimeSeries.at(-1);
  const windowStart = newest ? Date.parse(newest.recordDate) - weeksParam.windowWeeks * WEEK_MS : 0;

  /* The series is a slice of the walk these assessments are memoized from, under the same
     thresholds, so every month-end in it has one. */
  const monthEnds = regimeSeries.flatMap((entry) => {
    const assessment = findTimeMachineGovernedAssessment(entry.recordDate, thresholds);
    return assessment ? [{ recordDate: entry.recordDate, assessment }] : [];
  });

  const history = monthEnds
    .map((monthEnd, index) => ({ ...monthEnd, previous: index > 0 ? monthEnds[index - 1] : undefined }))
    .filter(({ recordDate }) => Date.parse(recordDate) > windowStart)
    .reverse()
    .map(({ recordDate, assessment, previous }) => ({
      recordDate,
      regime: assessment.regime,
      confidenceLabel: formatConfidencePlainLabel(resolvePublishedConfidence({ assessment, historical: true }).label),
      trend: buildReportDynamics({
        current: assessment,
        previous: previous ? monthEndComparisonReading({ record_date: previous.recordDate }, previous.assessment) : null,
      }).directionLabel,
    }));

  return NextResponse.json({
    version: "v1",
    generatedAt: new Date().toISOString(),
    windowWeeks: weeksParam.windowWeeks,
    requestedWeeks: weeksParam.requestedWeeks,
    maxWeeks: MAX_WINDOW_WEEKS,
    truncatedToMax: weeksParam.truncatedToMax,
    history,
    degraded,
  });
};

const HANDLERS: Record<string, CliHandler> = {
  status: readStatus,
  call: readContract("call"),
  changes: readContract("changes"),
  regime: readContract("regime"),
  diagnostics: readDiagnostics,
  scenario: readScenario,
  history: readHistory,
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ command: string }> | { command: string } },
) {
  const { command } = await Promise.resolve(context.params);
  const handler = Object.hasOwn(HANDLERS, command) ? HANDLERS[command] : undefined;

  if (!handler) {
    return new NextResponse("Unknown CLI command.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return handler(request);
}
