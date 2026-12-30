import { z } from "zod";
import { buildAgentInterfaceResponse, loadAgentInterfaceContext, pullRecentSiteInfo, supportedAgentCadences } from "../agentInterface";
import { agentSkills } from "../agentSkills";
import { agentStateSchema, buildAgentState } from "../agentState";
import { getHistoricalAnalogPlaybook } from "../analogPlaybook";
import {
  companyFinancialProfileFor,
  routePlanText,
  stressTestCommitments,
  stressTestDecisionPlan,
  type PlanCommitmentInput,
  type PlanStressTestResult,
} from "../decisionShield";
import { loadCanonicalReportInputs } from "../ingestion/materialized";
import { buildPublishedChanges, InvalidSinceWeekError } from "./publishedChanges";
import { buildRecordTables } from "./recordTables";
import { DEFAULT_THRESHOLDS } from "../regimeEngineCore";
import { buildCanonicalBoundedDecisionRules, formatStandingRuleTriplet } from "../report/decisions/boundedDecisionRules";
import { EMPTY_OPERATOR_PROFILE } from "../operatorProfile";
import { getRegimeContext, projectRegimeFromPace } from "../report/history/regimeContext";
import { buildUseConstraint } from "../report/wording/useConstraint";
import { fetchSaaSValuations, SAAS_BASKET } from "../saasMultiples";
import { EXTENDED_AGENT_TOOLS } from "./extendedTools";
import { getTimeMachineMonthsByYear, getTimeMachineRegimeSeries } from "../timeMachine/timeMachineCache";
import { buildStandupLine } from "../report/changes/decisionMovement";
import { assessDecisionStaleness } from "../report/decisions/decisionStaleness";
import { auditSprintDecisions, type SprintDecisionCandidate } from "../report/decisions/sprintRetro";
import { loadWeeklyBriefSnapshot } from "../report/brief/weeklyBriefSnapshot";
import {
  findPublishedBrief,
  getPublishedBriefs,
  publishedBriefDisplay,
  publishedBriefHeadline,
  buildPublishedBriefPath,
} from "../report/brief/publishedBriefs";
import {
  findPostureArchivePeriod,
  getPostureArchivePeriods,
  buildPostureArchivePath,
} from "../summary/postureArchive";
import { answerPages, matchDecisionPage } from "../../app/answers/decisionPages";
import { buildAnswerObject } from "../answers/answerObject";
import { buildAnswerReading } from "../answers/answerReading";
import { buildCanonicalUrl } from "../seo";
import { CALL_CHANGE_RULE } from "../report/history/trackRecordCopy";
import { REGIME_KEYS, SIGNAL_KEYS, businessModelInput, decisionCategoryInput, lifecycleInput, lowerCasedInput, numberInput, planCommitmentsInput, regimeInput, signalKeyInput, textInput } from "./inputs";
import { writeAnalytics } from "../telemetry/analyticsEngine";
import { AgentInputError, createAgentToolRegistry, defineTool, type AgentToolCall } from "./registry";

/**
 * Every tool an agent can call, defined once.
 *
 * There were two MCP servers, five tools against twelve, under two names, with the input
 * vocabulary and the refusals written out separately in each, plus a plain-GET catalogue
 * that listed six and a discovery manifest that listed none. A tool added to one was
 * missing from the rest, and nothing said so. Now a tool is one definition here, and the
 * remote server, the local server, the GET shim, the manifest and `/llms.txt` all read it.
 *
 * Each tool's arguments are parsed before it runs (`registry.ts`, in the words `inputs.ts`
 * defines), so a caller that is wrong is told what would have been right; `run` returns an
 * object, because MCP's `structuredContent` must be one. Every tool here only reads, which is
 * `defineTool`'s default.
 */

const REGIME_ARGUMENT =
  "A regime by key (SCARCITY, DEFENSIVE, VOLATILE, EXPANSION) or by its name on the site (Freezing, Cloudy, Stormy, Sunny), in any case.";

const cadenceInput = z.preprocess(lowerCasedInput, z.enum(supportedAgentCadences));

const recordDetailInput = z.preprocess(lowerCasedInput, z.enum(["summary", "months"]));

/** What `get_answer` returns: one answer page's guidance with this week's standing and rules. */
export const decisionAnswerOutputSchema = z.looseObject({
  type: z.literal("decision_answer"),
  slug: z.string(),
  title: z.string(),
  permalink: z.string(),
  category: z.enum(["climate", "decision", "explanation"]),
  leadAnswer: z
    .string()
    .describe("What the answer page prints under its question: this week's standing for the page's area, then shortAnswer. On a page about when to raise, the runway to start at comes first and the week after it. Open with it."),
  shortAnswer: z.string(),
  directAnswer: z.string(),
  audience: z.string(),
  currentStanding: z.object({
    recordDate: z.string(),
    conditions: z.string(),
    scores: z.looseObject({ tightness: z.number(), riskAppetite: z.number() }),
  }),
  rulesInForce: z.array(
    z.object({
      area: z.string(),
      actionNow: z.string(),
      pauseIf: z.string(),
      resumeWhen: z.string(),
    }),
  ),
  reading: z
    .object({ heading: z.string(), lines: z.array(z.string()) })
    .optional()
    .describe("The part of the week's reading the page prints under its answer, on pages that have one: how long these conditions lasted before, where rates stand, or a stage's guidance."),
  companyInputs: z.array(z.string()),
  decisionNoteTemplate: z.string(),
  citation: z.string(),
  attributionSnippet: z.string(),
  use: z.object({ summary: z.string(), humanReview: z.string(), policy: z.string() }),
});

/** Where an input came from, so an answer computed from today's reading says so instead of passing as the caller's own. */
const used = <Value extends string | number>(value: Value, from: "given" | "today" | "assumed") => ({ value, from });

/* One loader for every tool that reads today's reading: the context the full brief and the state
   are built from. The plan checks went through `loadWeeklyBriefSnapshot`, which loads the same
   report data the same way (no search params, so never a historical reading, and the bundled
   snapshot when assembly fails) and then builds the whole homepage model, which they discarded;
   they read only the assessment. */
const todayContext = () => loadAgentInterfaceContext("/api/mcp");

const todayAssessment = async () => (await todayContext()).reportData.assessment;

const todayState = async () => buildAgentState(await todayContext());

/* The builder needs scores, and these are not a reading: the triplet leaves them out. It printed
   them until 2026-11-03, "Funding pressure is 50 and risk appetite is 50 now" in a week of 90 and 55. */
const rulesFor = (regime: (typeof REGIME_KEYS)[number]) =>
  buildCanonicalBoundedDecisionRules({
    regime,
    thresholds: DEFAULT_THRESHOLDS,
    scores: { tightness: 50, riskAppetite: 50 },
  }).map((rule) => ({ area: rule.area, ...formatStandingRuleTriplet(rule) }));

/* What a plan tool takes beyond the plan: the kind of decision when the wording doesn't say,
   and the figures that size it. The page reads these from the browser's profile; an agent has
   no profile, so every plan it sent was graded on conditions alone. */
const planFigureInputs = {
  category: decisionCategoryInput.optional().describe("The kind of decision, when the plan's wording doesn't name one the test has rules for."),
  cashUsd: numberInput.optional().describe("Cash in the bank, in dollars. Sizes the plan against it."),
  monthlySpendUsd: numberInput.optional().describe("Total monthly spend, in dollars, before revenue."),
  monthlyRevenueUsd: numberInput.optional().describe("Monthly revenue, in dollars."),
  runwayMonths: numberInput.optional().describe("Months of runway, when you don't have cash and spend to work it out from."),
  businessModel: businessModelInput.optional().describe("How the company is funded."),
};

const companyProfileFromFigures = ({
  cashUsd,
  monthlySpendUsd,
  monthlyRevenueUsd,
  runwayMonths,
  businessModel,
}: {
  cashUsd?: number;
  monthlySpendUsd?: number;
  monthlyRevenueUsd?: number;
  runwayMonths?: number;
  businessModel?: "VC_BACKED" | "BOOTSTRAPPED";
}) => {
  if ([cashUsd, monthlySpendUsd, monthlyRevenueUsd, runwayMonths, businessModel].every((value) => value === undefined)) return undefined;
  return companyFinancialProfileFor(
    { ...EMPTY_OPERATOR_PROFILE, cashUsd, monthlyBurnUsd: monthlySpendUsd, monthlyRevenueUsd, runwayMonths },
    businessModel,
  );
};

const commitmentFromInput = ({
  category,
  direction,
  amountUsd,
  cadence,
  months,
  headcount,
  perPerson,
  department,
  reversible,
  replacement,
}: z.output<typeof planCommitmentsInput>[number]): PlanCommitmentInput => ({
  category,
  direction,
  figures: { headcount: headcount ?? null, unitAmountUsd: amountUsd ?? null, perPerson, cadence, months },
  department: department ?? null,
  reversible,
  replacement,
});

/* A plan with no verdict still leaves the caller somewhere: the answer that covers it, when one does. */
const withAnswerForUngraded = (plan: PlanStressTestResult, planText: string) => {
  if (plan.verdict !== null) return { ...plan };
  const page = matchDecisionPage(plan.answerTopic ?? planText);
  return { ...plan, answer: page ? { slug: page.slug, title: page.title, permalink: buildCanonicalUrl(`/answers/${page.slug}`) } : null };
};

/* A question no page answers can still be one the stress test grades ("should we sign a three-year
   lease") or one it already sends to an answer ("should I take venture debt"). Both were refused
   with the list of pages until 2026-11-04, and a model reading that list has no reason to try
   another tool. The nearest answer is named as the nearest, because it is not about this question. */
const refusalForUnmatchedQuestion = (question: string): { message: string; next?: string } => {
  const asked = JSON.stringify(question);
  const route = routePlanText(question);
  if (route.gradable) {
    return {
      next: "stress_test_plan",
      message:
        `No answer page matches ${asked}, but stress_test_plan grades this kind of decision. ` +
        "Call it with planText set to the plan, adding cashUsd and monthlySpendUsd if the user gave them.",
    };
  }
  const nearest = route.answerTopic ? matchDecisionPage(route.answerTopic) : undefined;
  if (nearest) {
    return {
      next: "get_answer",
      message:
        `No answer page is about ${asked}. The nearest is ${nearest.title} (${nearest.slug}): ` +
        "call get_answer with that slug, and tell the user it is the nearest answer, not one about this question.",
    };
  }
  /* Titles, not slugs: a caller picking the nearest answer reads the question it answers. */
  return {
    message:
      `No answer found matching ${asked}. Whether covers operating decisions for a running company, so tell the user it has no answer for this. Do not stretch one of these to fit. ` +
      `Available decision topics: ${answerPages.map((candidate) => `${candidate.title} (${candidate.slug})`).join("; ")}. ` +
      "For what this week's conditions mean in general, use get_state.",
  };
};

/* How a call ended, in words from closed sets: a tool's name, an answer's slug, a decision category.
   Never the question, the plan or the figures, which /privacy promises this does not keep. */
export const describeAgentToolCall = (call: AgentToolCall) => {
  if ("error" in call) {
    if (!(call.error instanceof AgentInputError)) return { tool: call.tool, outcome: "failed", detail: null };
    return { tool: call.tool, outcome: "refused", detail: call.error.problems.find((problem) => problem.next)?.next ?? null };
  }
  const { verdict, slug, detectedCategory } = call.result;
  if (verdict === null || verdict === "not_graded") return { tool: call.tool, outcome: "not_graded", detail: null };
  if (call.tool === "get_answer" && typeof slug === "string") return { tool: call.tool, outcome: "answered", detail: slug };
  return { tool: call.tool, outcome: "answered", detail: typeof detectedCategory === "string" ? detectedCategory : null };
};

/* The site's own calls only. Over stdio the telemetry fallback logs to stdout, which is the protocol. */
const recordAgentToolCall = (call: AgentToolCall) => {
  if (call.transport === "http") writeAnalytics("agent-tool", describeAgentToolCall(call));
};

const AGENT_TOOLS = [
  defineTool({
    name: "get_state",
    title: "Get the current state",
    description:
      "This week's guidance on startup hiring, spending, fundraising and burn, based on U.S. interest-rate and credit-market data and published every Monday. Use it when someone asks whether to hire or freeze hiring, raise now or wait, cut burn, or what today's funding or macro conditions mean for their company. The smallest response you can decide from, about 3KB: the conditions and the margin (how far the scores are from changing them), each score with its pause, restart and change lines, what moved each score since the earlier reading and which areas crossed a line, the guidance, and how fresh the data is. automation.ready is false when the reading is a saved copy or more than 10 days old.",
    input: {},
    output: agentStateSchema,
    example: {},
    run: async () => ({ ...(await todayState()) }),
  }),
  defineTool({
    name: "get_brief",
    title: "Get the full weekly brief",
    description:
      "The full brief (about 22KB): summary prose, decision delta, flip watch, provenance and the agent handoff, for a cadence. To decide, get_state is enough. Use week (e.g. '2026-w41') or period (e.g. '2024-q1') to retrieve frozen historical records.",
    aliases: ["get_agent_brief"],
    input: {
      cadence: cadenceInput.optional().describe("weekly (default), monthly, quarterly or yearly."),
      week: textInput.optional().describe("A specific published week slug (e.g. '2026-w41') to fetch that frozen record."),
      period: textInput.optional().describe("A specific archive period slug (e.g. '2024-q1' or '2023') to fetch that frozen posture record."),
    },
    example: { cadence: "weekly" },
    plainGetNote: "Over plain GET it returns a summary instead (regime, action, margin, record date). Use get_state to decide.",
    run: async ({ cadence, week, period }) => {
      if (week) {
        const brief = findPublishedBrief(week.toLowerCase());
        if (!brief) {
          throw new Error(`Published brief '${week}' not found. Available weeks: ${getPublishedBriefs().map((b) => b.slug).join(", ")}`);
        }
        const display = publishedBriefDisplay(brief);
        return {
          type: "published_brief",
          slug: brief.slug,
          year: brief.year,
          week: brief.week,
          publishedAt: brief.publishedAt,
          recordDate: brief.recordDate,
          recordDateLabel: brief.recordDateLabel,
          headline: publishedBriefHeadline(brief).composed,
          /* The headline's action. The record's own field is the action the headline stopped
             leading with on 2026-10-09, kept as the source of the week's direction. */
          actionNow: publishedBriefHeadline(brief).action,
          regime: brief.regime,
          conditions: display.conditions,
          confidence: { label: brief.confidenceLabel },
          scores: brief.scores ?? null,
          whatChanged: display.whatChanged,
          pauseIf: display.pauseIf,
          conditionsChangeIf: display.conditionsChangeIf,
          decisions: brief.decisions,
          evidence: brief.evidence,
          sourceLabel: brief.sourceLabel,
          permalink: buildCanonicalUrl(buildPublishedBriefPath(brief.slug)),
          use: buildUseConstraint(),
        };
      }
      if (period) {
        const archivePeriod = findPostureArchivePeriod(period.toLowerCase());
        if (!archivePeriod) {
          throw new Error(`Archive period '${period}' not found. Available periods: ${getPostureArchivePeriods().map((p) => p.slug).join(", ")}`);
        }
        return {
          type: "posture_archive_period",
          ...archivePeriod,
          permalink: buildCanonicalUrl(buildPostureArchivePath(archivePeriod.slug)),
          use: buildUseConstraint(),
        };
      }
      return { ...(await buildAgentInterfaceResponse(cadence ?? "weekly", { route: "/api/mcp" })), use: buildUseConstraint() };
    },
  }),
  defineTool({
    name: "get_changes_since",
    title: "Check whether the guidance changed since a week",
    description:
      "Whether the published weekly guidance changed since a week you name (e.g. '2026-w41'): the conditions and each area's pause or restart state, compared week by week from the frozen records. A change of wording alone does not count. To run on a schedule and act only on a change, pass the nextSince from the last call. Without since, it covers the newest eight weeks.",
    input: {
      since: textInput.optional().describe("A published week slug, e.g. '2026-w41'. The comparison starts from the last week published at or before it."),
    },
    example: { since: "2026-w41" },
    run: async ({ since }) => {
      try {
        return { ...buildPublishedChanges({ since }) };
      } catch (error) {
        if (!(error instanceof InvalidSinceWeekError)) throw error;
        throw new AgentInputError(error.message, "invalid_arguments", [{ argument: "since", message: error.message }]);
      }
    },
  }),
  defineTool({
    name: "get_answer",
    title: "Get decision answer",
    description:
      "Answers one startup operating question in the founder's own words, such as 'should I hire now?', 'is it a good time to raise?' or 'how much runway do I need before raising?', with where things stand this week, the rules that apply and a line to cite. It covers hiring or a hiring freeze, engineers, sales headcount or a first salesperson, layoffs, compensation, raising capital or a bridge round, runway before a raise, cutting burn, vendors, pricing, retention versus acquisition, the roadmap, new product lines, go-to-market pace, international expansion, preparing for a downturn, a board or executive briefing, the funding climate, when the funding market recovers, what interest rates mean for startups, whether now is a good time to start a company, raising a Series A, or risk-on versus risk-off. Pass the question as the user asked it. If no answer matches, the error says what to call next, often stress_test_plan.",
    input: {
      question: textInput.describe("The question in the user's words, a topic, or an answer slug (e.g. 'should I hire a second engineer', 'cut burn', 'should-we-freeze-or-selectively-hire')."),
    },
    example: { question: "should-we-freeze-or-selectively-hire" },
    output: decisionAnswerOutputSchema,
    run: async ({ question }) => {
      const page = matchDecisionPage(question);
      if (!page) {
        const availableTopics = answerPages.map((candidate) => candidate.slug);
        const refusal = refusalForUnmatchedQuestion(question);
        throw new AgentInputError(refusal.message, "invalid_arguments", [
          { argument: "question", message: `Unknown decision topic ${JSON.stringify(question)}.`, allowed: availableTopics, next: refusal.next },
        ]);
      }
      const { reportData, snapshot } = await loadWeeklyBriefSnapshot();
      const mappedRules = snapshot.homeBriefModel.decisionRules.filter((rule) =>
        page.mappedDecisionAreas.includes(rule.area),
      );
      const reading = buildAnswerReading({
        kind: page.liveSection,
        assessment: reportData.assessment,
        recordDateLabel: reportData.recordDateLabel,
        series: page.liveSection === "conditions-run" ? getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER) : [],
        startupVariantPolicy: snapshot.homeBriefModel.startupVariantPolicy,
      });
      /* One answer object, the same one the page renders. */
      const answer = buildAnswerObject({
        page,
        recordDateLabel: reportData.recordDateLabel,
        regime: reportData.assessment.regime,
        scores: reportData.assessment.scores,
        mappedRules,
        reading,
      });

      return {
        type: "decision_answer",
        slug: answer.slug,
        title: answer.title,
        permalink: answer.permalink,
        category: answer.category,
        leadAnswer: answer.leadAnswer,
        shortAnswer: answer.shortAnswer,
        directAnswer: answer.directAnswer,
        audience: answer.audience,
        currentStanding: {
          recordDate: answer.standing.recordDateLabel,
          conditions: answer.standing.conditions,
          scores: answer.standing.scores,
        },
        rulesInForce: answer.rules.map((rule) => ({
          area: rule.area,
          actionNow: rule.actionNow,
          pauseIf: rule.pauseIf,
          resumeWhen: rule.resumeWhen,
        })),
        ...(answer.reading ? { reading: { heading: answer.reading.heading, lines: answer.reading.lines } } : {}),
        companyInputs: answer.companyInputs,
        decisionNoteTemplate: answer.decisionNote,
        citation: answer.citation,
        attributionSnippet: answer.attributionSnippet,
        use: buildUseConstraint(),
      };
    },
  }),
  defineTool({
    name: "get_standup_line",
    title: "Get the daily standup line",
    description:
      "One line for a daily standup: whether the guidance moved this week and what would change it.",
    input: {},
    example: {},
    run: async () => {
      const { reportData, snapshot } = await loadWeeklyBriefSnapshot();
      const line = buildStandupLine({
        regime: reportData.assessment.regime,
        change: snapshot.homeBriefModel.weeklyLeadershipSummary.guidanceChange,
        weeklyCall: snapshot.weeklyCall,
        assessment: reportData.assessment,
      });
      return {
        standupLine: line,
        regime: reportData.assessment.regime,
        guidanceChange: snapshot.homeBriefModel.weeklyLeadershipSummary.guidanceChange,
        recordDate: reportData.treasury.record_date,
      };
    },
  }),
  defineTool({
    name: "get_decision_rules",
    title: "Get the bounded decision rules",
    description:
      "The bounded rules behind the guidance: for each operating area, the action, the line that pauses it and the line that restarts it. Keyed by regime: one regime, or all four when none is given. The rules are the same every week. For where today's scores are against those lines, use get_state.",
    input: { regime: regimeInput.optional().describe(`${REGIME_ARGUMENT} Omit for all four.`) },
    example: { regime: "DEFENSIVE" },
    run: async ({ regime }) => Object.fromEntries((regime ? [regime] : REGIME_KEYS).map((key) => [key, rulesFor(key)])),
  }),
  defineTool({
    name: "get_context",
    title: "Get regime context",
    description:
      "How long a regime has lasted, how long its past runs lasted, and what most often came next, in months of month-end snapshots up to `latestSnapshot`. Defaults to today's conditions; `inputs` says which values were yours and which were today's.",
    input: { regime: regimeInput.optional().describe(`${REGIME_ARGUMENT} Defaults to today's conditions.`) },
    example: { regime: "DEFENSIVE" },
    run: async ({ regime }) => {
      const resolved = regime ?? (await todayState()).conditions.key;
      const context = getRegimeContext(resolved);
      const { latestSnapshot } = context;
      const recentTransitions = getPostureArchivePeriods().find((p) => p.transitions.length > 0)?.transitions.slice(0, 5) ?? [];
      const recentBriefs = getPublishedBriefs().slice(0, 5).map((b) => ({
        week: b.slug,
        publishedAt: b.publishedAt,
        regime: b.regime,
        action: b.actionNow,
      }));
      return {
        ...context,
        recentTransitions,
        recentBriefs,
        /* Zero months is a fact about the record, and it reads like a finding: today's conditions
           can be newer than the last month-end, which is exactly when an agent asks. */
        ...(context.monthsActive === 0 && latestSnapshot
          ? { note: `No month-end snapshot through ${latestSnapshot.recordDate} was in this regime (that one was ${latestSnapshot.regime}), so a run of it began after that date or has not happened.` }
          : {}),
        inputs: { regime: used(resolved, regime === undefined ? "today" : "given") },
      };
    },
  }),
  defineTool({
    name: "get_projection",
    title: "Project weeks to a change in conditions",
    description:
      `How soon today's conditions could change, for questions like 'how long will this funding climate last?': weeks until the scores cross a line where conditions can change at a given pace, and the regime they would then be in. Crossing a line isn't a change yet. ${CALL_CHANGE_RULE} A score moving away from its line will not cross it. With no arguments it uses today's scores and their pace. Give scores to ask what-if, and any pace you leave out is taken as 0. \`inputs\` says which values were yours, which were today's, and which were assumed.`,
    input: {
      regime: regimeInput.optional().describe(`${REGIME_ARGUMENT} Defaults to today's conditions. The projection uses the scores, and the result has a note when they belong to another regime.`),
      tightness: numberInput.optional().describe("Funding pressure, 0 to 100. Defaults to today's."),
      riskAppetite: numberInput.optional().describe("Risk appetite, 0 to 100. Defaults to today's."),
      tightnessDelta: numberInput.optional().describe("Funding pressure's pace in points per week, not the total change since an earlier reading. Defaults to today's pace when no score is given, else 0."),
      riskAppetiteDelta: numberInput.optional().describe("Risk appetite's pace in points per week, not the total change since an earlier reading. Defaults to today's pace when no score is given, else 0."),
    },
    example: { regime: "DEFENSIVE", tightness: 74, riskAppetite: 32, tightnessDelta: 4, riskAppetiteDelta: -2 },
    run: async ({ regime, tightness, riskAppetite, tightnessDelta, riskAppetiteDelta }) => {
      const today = regime === undefined || tightness === undefined || riskAppetite === undefined ? await todayState() : null;
      const resolvedRegime = regime ?? today?.conditions.key;
      const resolvedTightness = tightness ?? today?.scores.tightness.value;
      const resolvedRiskAppetite = riskAppetite ?? today?.scores.riskAppetite.value;
      if (resolvedRegime === undefined || resolvedTightness === undefined || resolvedRiskAppetite === undefined) {
        throw new Error("Today's reading is not available, so there is nothing to fill in the arguments you left out.");
      }
      // A scenario's scores are not today's, so today's pace does not describe them.
      const isScenario = tightness !== undefined || riskAppetite !== undefined;
      const pace = (given: number | undefined, metric: "tightness" | "riskAppetite") => {
        if (given !== undefined) return used(given, "given");
        const todays = isScenario ? null : today?.scores[metric].perWeek;
        return todays === null || todays === undefined ? used(0, "assumed") : used(todays, "today");
      };
      const inputs = {
        regime: used(resolvedRegime, regime === undefined ? "today" : "given"),
        tightness: used(resolvedTightness, tightness === undefined ? "today" : "given"),
        riskAppetite: used(resolvedRiskAppetite, riskAppetite === undefined ? "today" : "given"),
        tightnessDelta: pace(tightnessDelta, "tightness"),
        riskAppetiteDelta: pace(riskAppetiteDelta, "riskAppetite"),
      };
      const { sitsIn, ...projection } = projectRegimeFromPace({
        tightness: resolvedTightness,
        riskAppetite: resolvedRiskAppetite,
        tightnessPerWeek: inputs.tightnessDelta.value,
        riskAppetitePerWeek: inputs.riskAppetiteDelta.value,
      });
      return {
        ...projection,
        /* The scores decide, not the label: today's committed regime can lag them (a change waits
           for confirmation), and a caller can give a regime the scores do not describe. */
        ...(sitsIn === resolvedRegime
          ? {}
          : { note: `These scores are in ${sitsIn}, not ${resolvedRegime} (a change waiting for confirmation, or a regime that does not match the scores): the projection uses the scores.` }),
        inputs,
      };
    },
  }),
  defineTool({
    name: "get_comps",
    title: "Get SaaS valuation comps",
    description: `Median SaaS EV/Revenue multiple across ${SAAS_BASKET.length} public companies, from SEC filings and delayed prices, or Yahoo Finance when those are down. The result names its source. Use it when someone asks what public SaaS companies trade at. If no source is available, the error gives the reason for each.`,
    openWorld: true,
    input: {},
    example: {},
    run: async () => ({ ...(await fetchSaaSValuations()) }),
  }),
  defineTool({
    name: "get_signals",
    title: "Get historical data coverage",
    description: "Which years and months the historical record covers.",
    input: {},
    example: {},
    run: async () => ({ coverage: getTimeMachineMonthsByYear() }),
  }),
  defineTool({
    name: "get_recent_history",
    title: "Get one signal's trailing history",
    description: "The trailing 92-day window for one signal from the materialized model, for looking at its trend without parsing the whole brief.",
    input: { signal_key: signalKeyInput.describe(`One of ${SIGNAL_KEYS.join(", ")}, in any case.`) },
    example: { signal_key: "VIX_INDEX" },
    run: async ({ signal_key }) => {
      // The same posture as the report read path: serve what is materialized, refresh off-request.
      const inputs = await loadCanonicalReportInputs({ refresh: "background" });
      const history = inputs?.materializedSignals.recentHistory?.[signal_key];
      if (!history) throw new Error(`No history is materialized for ${signal_key}.`);
      return { signal_key, history };
    },
  }),
  defineTool({
    name: "get_record",
    title: "Get the month-end record as tables",
    description:
      "The month-end record since 1990 as the tables behind the site's charts, for reasoning from the numbers: every change in conditions with the score that crossed its line, whether it had advance warning, and that score's distance from its line at the six month-ends either side. It also shows how each score was made, input by input, with the text shown beside each chart on the site. Use it to answer how the guidance has held up, what a change looked like before and after, or which input drives a score. Counts of past months, not a forecast. detail 'months' adds every month-end's scores and their split.",
    input: {
      detail: recordDetailInput.optional().describe("summary (default), or months to add every month-end's two scores split by input."),
    },
    example: {},
    run: async ({ detail }) => ({ ...buildRecordTables({ months: detail === "months" }) }),
  }),
  defineTool({
    name: "stress_test_plan",
    title: "Stress-test a planned decision against today's conditions",
    description:
      "Audits a proposed operational decision (hiring, cloud commit, office lease, vendor deal or discount) against today's funding pressure and risk appetite, and returns the fragile assumptions, the pause line and the restart line. A plan it has no rules for comes back with a null verdict and where to look instead. Pass `category` if you know which kind of decision it is. Pass the company's figures to size it. A plan naming several commitments returns each one in `commitments`, graded and sized on its own, and the verdict covers them together. To keep a private document private, read it yourself and pass `commitments` in place of `planText`: the kind of decision and its figures, none of the plan's words. Use it when someone describes a specific plan and asks whether it holds up in this market.",
    input: {
      planText: textInput.optional().describe("The planned decision or initiative in plain English. Send this or commitments."),
      commitments: planCommitmentsInput
        .optional()
        .describe("The plan as figures, already read out of a document you are not sending: one entry per commitment. Send this or planText."),
      lifecycle: lifecycleInput.optional().describe("Company lifecycle stage; defaults to GROWTH."),
      ...planFigureInputs,
    },
    example: { planText: "Sign a three-year cloud commitment" },
    run: async ({ planText, commitments, lifecycle, category, ...figures }) => {
      const companyProfile = companyProfileFromFigures(figures);
      if (commitments) {
        if (planText !== undefined || category !== undefined) {
          const extra = planText === undefined ? "category" : "planText";
          const message = `Send commitments on its own: ${extra} is for a plan in words, and each commitment already names its category.`;
          throw new AgentInputError(message, "invalid_arguments", [{ argument: extra, message }]);
        }
        const plan = stressTestCommitments(await todayAssessment(), { commitments: commitments.map(commitmentFromInput), lifecycle, companyProfile });
        return withAnswerForUngraded(plan, "");
      }
      if (planText === undefined) {
        const message = "Missing required argument: planText, the plan in plain English, or commitments, the same plan as figures.";
        throw new AgentInputError(message, "invalid_arguments", [{ argument: "planText", message }]);
      }
      const plan = stressTestDecisionPlan(await todayAssessment(), { planText, lifecycle: lifecycle ?? "GROWTH", category, companyProfile });
      return withAnswerForUngraded(plan, planText);
    },
  }),
  defineTool({
    name: "check_decision_staleness",
    title: "Check whether a recorded decision's assumptions still hold",
    description:
      "Checks a past operating decision against today's funding pressure and risk appetite, and against the company's current runway, burn or payback figures. Returns RECONSIDER, WATCH or STAND with the assumptions that moved.",
    input: {
      decisionTitle: textInput.optional().describe("Short name for the recorded decision being checked."),
      recordedTightness: numberInput.describe("Funding pressure score (0 to 100) when the decision was made."),
      recordedRiskAppetite: numberInput.describe("Risk appetite score (0 to 100) when the decision was made."),
      tightnessThreshold: numberInput.optional().describe("Funding pressure threshold to check against; defaults to today's threshold."),
      riskAppetiteThreshold: numberInput.optional().describe("Risk appetite threshold to check against; defaults to today's threshold."),
      runwayFloorMonths: numberInput.optional().describe("Minimum months of runway assumed when the decision was made."),
      recordedMonthlyBurnUsd: numberInput.optional().describe("Monthly net burn in USD assumed when the decision was made."),
      paybackCapMonths: numberInput.optional().describe("Maximum payback window in months assumed when the decision was made."),
      currentRunwayMonths: numberInput.optional().describe("Current months of runway."),
      currentMonthlyBurnUsd: numberInput.optional().describe("Current monthly net burn in USD."),
      currentPaybackMonths: numberInput.optional().describe("Current payback window in months."),
    },
    example: { recordedTightness: 62, recordedRiskAppetite: 58, runwayFloorMonths: 18, currentRunwayMonths: 14 },
    run: async ({
      decisionTitle,
      recordedTightness,
      recordedRiskAppetite,
      tightnessThreshold,
      riskAppetiteThreshold,
      runwayFloorMonths,
      recordedMonthlyBurnUsd,
      paybackCapMonths,
      currentRunwayMonths,
      currentMonthlyBurnUsd,
      currentPaybackMonths,
    }) => {
      const { reportData } = await todayContext();
      const { scores, thresholds } = reportData.assessment;
      const result = assessDecisionStaleness(
        {
          tightness: recordedTightness,
          riskAppetite: recordedRiskAppetite,
          tightnessThreshold: tightnessThreshold ?? thresholds.tightnessRegime,
          riskAppetiteThreshold: riskAppetiteThreshold ?? thresholds.riskAppetiteRegime,
          ...(runwayFloorMonths !== undefined ? { runwayFloorMonths } : {}),
          ...(recordedMonthlyBurnUsd !== undefined ? { monthlyBurnUsd: recordedMonthlyBurnUsd } : {}),
          ...(paybackCapMonths !== undefined ? { paybackCapMonths } : {}),
        },
        {
          tightness: scores.tightness,
          riskAppetite: scores.riskAppetite,
          ...(currentRunwayMonths !== undefined ? { runwayMonths: currentRunwayMonths } : {}),
          ...(currentMonthlyBurnUsd !== undefined ? { monthlyBurnUsd: currentMonthlyBurnUsd } : {}),
          ...(currentPaybackMonths !== undefined ? { paybackMonths: currentPaybackMonths } : {}),
        },
      );
      return {
        decisionTitle: decisionTitle ?? null,
        ...result,
        recordDate: reportData.treasury.record_date,
        currentScores: { tightness: scores.tightness, riskAppetite: scores.riskAppetite },
        use: buildUseConstraint(),
      };
    },
  }),
  defineTool({
    name: "lint_commitment",
    title: "Lint a spec or contract for fixed commitments",
    description:
      "Scans an engineering PRD, RFC or contract for fixed capital lock-in (multi-year reservations, large upfront cash commitments) and suggests alternatives that can be undone, given today's conditions.",
    input: { specText: textInput.describe("The PRD, RFC, or procurement specification text."), ...planFigureInputs },
    example: { specText: "Reserve 3 years of capacity, paid upfront" },
    run: async ({ specText, category, ...figures }) => {
      const plan = stressTestDecisionPlan(await todayAssessment(), { planText: specText, category, companyProfile: companyProfileFromFigures(figures) });
      return withAnswerForUngraded(plan, specText);
    },
  }),
  defineTool({
    name: "lint_sprint_goal",
    title: "Lint a sprint goal against today's conditions",
    description:
      "Checks a sprint goal or story-level plan against today's conditions. The verdict is `holds` (go ahead), `pauses`, `needs_reversal_guardrail` (write down how to undo it first), or `not_graded` when the test has no rules for it. It also returns the pause line that applies. It uses the same engine as stress_test_plan.",
    input: {
      goalText: textInput.describe("The sprint goal or story-level plan in plain English."),
      lifecycle: lifecycleInput.optional().describe("Company lifecycle stage; defaults to GROWTH."),
      ...planFigureInputs,
    },
    example: { goalText: "Hire two contractors for the launch" },
    run: async ({ goalText, lifecycle, category, ...figures }) => {
      const plan = stressTestDecisionPlan(await todayAssessment(), {
        planText: goalText,
        lifecycle: lifecycle ?? "GROWTH",
        category,
        companyProfile: companyProfileFromFigures(figures),
      });
      if (plan.verdict === null) return { ...withAnswerForUngraded(plan, goalText), verdict: "not_graded" };
      /* The stress-test engine grades on SAFE/RISKY/DANGEROUS; a sprint goal needs a verdict an
         engineer can act on, mapped 1:1 so the source of the call stays visible: SAFE holds,
         RISKY pauses, DANGEROUS needs a reversal guardrail before it is pulled. */
      const verdict = plan.verdict === "SAFE" ? "holds" : plan.verdict === "RISKY" ? "pauses" : "needs_reversal_guardrail";
      return {
        verdict,
        headline: plan.headline,
        detectedCategory: plan.detectedCategory,
        detectedAction: plan.detectedAction,
        // The pause line and reversal trigger are the bounded rule's own, so the caller can paste them without re-deriving them.
        pauseTrigger: plan.boundedGuardrail,
        reversalTrigger: plan.reversalTrigger,
        fragileAssumptions: plan.fragileAssumptions,
        sizingNote: plan.sizingNote,
        commitments: plan.commitments,
      };
    },
  }),
  defineTool({
    name: "audit_sprint_retro",
    title: "Audit sprint decisions for regime pause violations",
    description:
      "Audits a sprint's recorded commitments against today's pause lines and flags any made while one is active (e.g. net-new hiring or platform rewrites).",
    input: {
      planText: textInput.optional().describe("A planned decision or commitment to evaluate against pause lines."),
      lifecycle: lifecycleInput.optional().describe("Company lifecycle stage; defaults to GROWTH."),
    },
    example: { planText: "Hired 2 senior engineers during defensive regime" },
    run: async ({ planText, lifecycle }) => {
      const assessment = await todayAssessment();
      if (!planText) {
        const report = auditSprintDecisions({
          decisions: [],
          regime: assessment.regime,
          scores: assessment.scores,
          thresholds: assessment.thresholds,
        });
        return {
          headline: report.headline,
          regime: report.regime,
          activePauseTriggers: report.activePauseTriggers,
          markdown: report.markdown,
        };
      }
      const plan = stressTestDecisionPlan(assessment, { planText, lifecycle: lifecycle ?? "GROWTH" });
      if (plan.verdict === null) return { violationCount: 0, violations: [], ...withAnswerForUngraded(plan, planText) };
      /* Each commitment the plan names is a decision of its own; a pause or a clause with no rules is none. */
      const candidates: SprintDecisionCandidate[] = plan.commitments.flatMap((commitment) =>
        commitment.verdict === null || commitment.category === null || commitment.action === null
          ? []
          : [{
              title: commitment.text,
              category: commitment.category,
              action: commitment.action,
              verdict: commitment.verdict,
              ...(commitment.department === null ? {} : { department: commitment.department }),
            }],
      );
      const report = auditSprintDecisions({
        decisions: candidates,
        regime: assessment.regime,
        scores: assessment.scores,
        thresholds: assessment.thresholds,
      });
      return {
        headline: report.headline,
        regime: report.regime,
        violationCount: report.violationCount,
        violations: report.violations,
        activePauseTriggers: report.activePauseTriggers,
        markdown: report.markdown,
      };
    },
  }),
  ...EXTENDED_AGENT_TOOLS,
  defineTool({
    name: "get_analog_playbook",
    title: "Get the historical analog playbook",
    description:
      "Matches today's conditions against four hand-picked past periods (Q3 2007, Q4 2018, Q2 2021, Q2 2022) and returns, for the closest, the common mistake then, the move that held up, and the sign that marked the turn. These are editorial summaries of the public record, not a measured sample of companies.",
    input: {},
    example: {},
    run: async () => {
      return { ...getHistoricalAnalogPlaybook(await todayAssessment()) };
    },
  }),
  defineTool({
    name: "list_agent_skills",
    title: "List the agent skills",
    description:
      "The skills a Whether brief's agent handoff is built from, in the brief's order: each one's id, label, purpose, the brief fields it reads and what it produces.",
    input: {},
    example: {},
    run: async () => ({ skills: agentSkills }),
  }),
  defineTool({
    name: "pull_recent_site_info",
    title: "Pull the brief from a Whether site",
    description:
      "Fetches /api/agent from a Whether site over HTTP, for a local agent that has no other way to reach it. Available on the local server only.",
    transports: ["stdio"],
    openWorld: true,
    input: {
      cadence: cadenceInput.optional().describe("weekly (default), monthly, quarterly or yearly."),
      siteUrl: textInput.optional().describe("The site to read; defaults to the production site."),
    },
    example: {},
    run: async ({ cadence, siteUrl }) => ({ ...(await pullRecentSiteInfo({ cadence: cadence ?? "weekly", siteBaseUrl: siteUrl })) }),
  }),
];

const registry = createAgentToolRegistry(AGENT_TOOLS, recordAgentToolCall);

export const listAgentTools = registry.listAgentTools;
export const describeAgentTools = registry.describeAgentTools;
export const runAgentTool = registry.runAgentTool;
export const checkAgentToolArguments = registry.checkAgentToolArguments;
export const callAgentTool = registry.callAgentTool;
