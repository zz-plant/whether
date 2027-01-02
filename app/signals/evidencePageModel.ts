import { loadWeeklyBriefSnapshot, type WeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import type { ReportData } from "../../lib/report/data/reportData";
import { buildSignalsStructuredData } from "../../lib/seo/reportPageStructuredData";
import { buildTrustStatus, buildTrustWarnings } from "../../lib/report/data/trustStatus";
import { loadCronRunHistory } from "../../lib/telemetry/runHistory";
import { readStoredRaises } from "../../lib/marketData/startupRaisesStore";
import { STARTUP_RAISES_QUESTION, buildStartupRaisesView } from "../../lib/report/signals/startupRaises";
import { readRunOutcomes } from "../../lib/delivery/runOutcomes";
import { formatActivationFunnelLine, formatLandingPathsLine } from "../../lib/telemetry/activationFunnelReport";
import { readStoredActivationFunnel } from "../../lib/telemetry/recordActivationFunnel";
import { buildRateDial } from "../../lib/report/scores/rateScenario";
import {
  SCORES_QUESTION,
  SIGNALS_PAGE_QUESTION,
  buildInstrumentQuestions,
  describeGuidanceChange,
  describeSourcesAnswer,
} from "./signalsQuestions";
import type { RegimeSignalKey } from "../../lib/report/wording/reportFormatting";
import {
  buildSignalReferenceRows,
  buildTrustStripProps,
} from "../../lib/report/signals/evidenceReaderModel";
import { buildDegradedSourceRows, buildSourceBoardRows, summarizeSourcesBehind } from "../../lib/report/data/sourceHealth";
import { comparisonBasis } from "../../lib/report/changes/comparisonBasis";
import { buildSignalFlow } from "../../lib/report/signals/signalFlow";
import { evaluateRegime } from "../../lib/regimeEngine";
import { buildScoreComposition } from "../../lib/report/scores/scoreComposition";
import { buildInputChoiceModel, parseInputChoice } from "../../lib/report/signals/countedInputs";
import { resolveSignalsFocus, type FocusTab } from "./evidenceQueryState";
import { isSavedCopy } from "../../lib/report/data/provenanceStatus";

export type SignalsPageSearchParams = {
  month?: string;
  year?: string;
  [key: string]: string | undefined;
};

/**
 * One focus, as a filter on the changed-signals table: which signals it keeps,
 * why each matters for that focus, and the instruments further down the page
 * that a reader with that focus should open next.
 *
 * These were five hand-written "check" queues rendered as their own section,
 * with a card per entry, while the signals they named sat in a second table two
 * screens up. The words are the same; they annotate that table now.
 */
type FocusFilter = {
  signals: readonly RegimeSignalKey[];
  notes: Partial<Record<RegimeSignalKey, string>>;
  instruments: Array<{ label: string; why: string; href: string }>;
};

/* Why the short-term rate matters, said once for both filters that show it.
   The unfiltered table printed a bare "—" in its row while every other row
   had a sentence, and the Inflation filter already had this one. */
const BASE_RATE_NOTE = "Rates are the biggest single input to funding pressure";

const FOCUS_FILTERS: Record<FocusTab, FocusFilter> = {
  all: {
    signals: ["tightness", "riskAppetite", "baseRate", "curveSlope"],
    notes: {
      tightness: "How hard it is right now to take on commitments that pay back slowly",
      riskAppetite: "How willing markets are to fund risk and faster expansion",
      baseRate: BASE_RATE_NOTE,
      curveSlope: "The earliest sign of whether this week's conditions will last",
    },
    instruments: [],
  },
  growth: {
    signals: ["curveSlope"],
    notes: { curveSlope: "The earliest read on whether growth is slowing" },
    instruments: [
      { label: "Past changes", why: "How the last few changes in conditions played out", href: "#regime-timeline" },
      { label: "Source data", why: "Check the growth numbers yourself", href: "#source-board" },
    ],
  },
  inflation: {
    signals: ["baseRate", "tightness"],
    notes: {
      baseRate: BASE_RATE_NOTE,
      tightness: "When money is tight, higher costs are harder to pass on",
    },
    instruments: [
      { label: "Where conditions change", why: "The scores that change conditions, if inflation is your main worry", href: "#advanced-controls" },
    ],
  },
  labor: {
    signals: ["riskAppetite"],
    notes: { riskAppetite: "How willing investors are to fund hiring ahead of revenue" },
    instruments: [
      { label: "Past changes", why: "How long conditions tend to last, since a hiring plan runs longer than a week", href: "#regime-timeline" },
      { label: "Past months", why: "What the guidance was in past months, to check a hiring plan against", href: "#time-machine" },
    ],
  },
  financial: {
    signals: ["tightness", "riskAppetite"],
    notes: {
      tightness: "How hard money is to raise or borrow right now",
      riskAppetite: "How willing investors are to fund risk right now",
    },
    instruments: [
      { label: "Source data", why: "Check the numbers yourself before a move that depends on rates", href: "#source-board" },
    ],
  },
};

export const focusLabelByTab: Record<FocusTab, string> = {
  all: "All",
  growth: "Growth",
  inflation: "Inflation",
  labor: "Labor",
  financial: "Financial conditions",
};

/** The page's sections, in reading order. A past month has no feeds to check, no warnings and no filings beside it. */
const sectionLinksFor = ({ historical, raises }: { historical: boolean; raises: boolean }) => [
  { href: "#what-changed", label: "What changed" },
  { href: "#formula-reference", label: "How are the scores worked out?" },
  ...(historical
    ? []
    : [
        ...(raises ? [{ href: "#startup-raises", label: "Are startups raising?" }] : []),
        { href: "#source-board", label: "Is the data current?" },
        { href: "#revisit-call", label: "Could it be wrong?" },
      ]),
  { href: "#instruments", label: "Try it yourself" },
];

/**
 * The scheduled runs and the weekly reader count, for the fold at the page's foot. Read beside
 * the brief, not after it: each has its own deadline and fails soft.
 */
const loadPipelineRecord = async () => {
  const [runHistory, runOutcomes, funnel, storedRaises] = await Promise.all([
    loadCronRunHistory(),
    readRunOutcomes().catch(() => []),
    readStoredActivationFunnel(),
    readStoredRaises(),
  ]);
  const line = funnel ? formatActivationFunnelLine({ status: "ok", weeks: funnel.weeks }) : null;
  return {
    storedRaises,
    runHistory,
    runOutcomes,
    showsRuns: runHistory.status !== "unconfigured" || runOutcomes.some((outcome) => outcome.at !== null) || line !== null,
    /* Null when no run has written a record or its two weeks held nothing: a measured zero and
       an unmeasured week must not both read "0 readers". */
    readerReturns: funnel && line ? { line, pathsLine: formatLandingPathsLine({ status: "ok", weeks: funnel.weeks }), generatedAt: funnel.generatedAt } : null,
  };
};

/**
 * The page model from report data already in hand. Split from the loader so a
 * test can build it from a fixture and render the sections in order without
 * serving an upstream.
 */
const deriveSignalsPageModel = (
  { reportData, snapshot }: { reportData: ReportData; snapshot: WeeklyBriefSnapshot },
  { storedRaises, ...pipeline }: Awaited<ReturnType<typeof loadPipelineRecord>>,
  resolvedSearchParams?: SignalsPageSearchParams,
) => {
  const {
    assessment,
    cacheCoverage,
    cacheMonthsByYear,
    fetchedAtLabel,
    historicalSelection,
    invalidHistoricalSelection,
    recordDateLabel,
    regimeSeries,
    selectedMonth,
    selectedYear,
    statusLabel,
    treasury,
    treasuryProvenance,
    reportDynamics,
  } = reportData;
  /* `advanced=1` is the query key the month picker's disclosure carries, so
     every link written as `/signals?advanced=1#time-machine` opens it. A month
     already loaded opens it too: the reader is in the middle of using it. */
  const monthPickerOpen = resolvedSearchParams?.advanced === "1" || Boolean(historicalSelection);
  const isFallback = isSavedCopy(treasury);
  const trust = buildTrustStatus({
    historicalSelection: Boolean(historicalSelection),
    isFallback,
    sourcesBehind: summarizeSourcesBehind(reportData.sourceHealth),
    fallbackReason: treasury.fallback_reason ?? undefined,
    historicalAction: "Use past months to see trends. Don't act on them this week.",
    fallbackAction:
      "Hold anything you cannot undo until live data is back.",
    stableAction: "The data is live, and the pause lines are this week's.",
  });
  const degradedSourceRows = buildDegradedSourceRows(reportData.sourceHealth);
  const trustStrip = buildTrustStripProps({
    recordDateLabel,
    isFallback,
    isHistorical: Boolean(historicalSelection),
    degradedSourceCount: degradedSourceRows.length,
    confidenceLabel: snapshot.homeBriefModel.confidenceLabel,
    assessment,
    scoringBasis: reportData.scoringBasis,
  });
  const activeFocus: FocusTab = resolveSignalsFocus(resolvedSearchParams);
  const focusFilter = FOCUS_FILTERS[activeFocus];
  const signalRows = buildSignalReferenceRows(assessment, reportDynamics, reportData.scoringBasis);
  const changedSignalRows = signalRows
    .filter((row) => focusFilter.signals.includes(row.key))
    .map((row) => ({ ...row, note: focusFilter.notes[row.key] ?? null }));
  const basis = comparisonBasis(reportDynamics.comparedWith);
  /* Every row is in the table only unfiltered, and every node links to its row. */
  const signalFlow = activeFocus === "all" ? buildSignalFlow(signalRows, basis.reference) : null;
  /* This week's scores split by input: drawn under "How are the scores worked out?", and the
     inputs the line settings offer to leave out. */
  const composition = buildScoreComposition({
    assessment,
    treasury,
    macroSeries: reportData.macroSeries,
    treasurySource: { label: treasuryProvenance.sourceLabel, url: treasuryProvenance.sourceUrl },
    scoringBasis: reportData.scoringBasis,
    evaluate: evaluateRegime,
  });
  const inputChoice = buildInputChoiceModel({
    composition,
    assessment,
    treasury,
    macroSeries: reportData.macroSeries,
    evaluate: evaluateRegime,
    choice: parseInputChoice(resolvedSearchParams),
  });
  /* Funding pressure at every hundredth of the short rate, for the control on its bar, judged
     against this week's rules for each area. */
  const rateDial = composition && !historicalSelection
    ? buildRateDial({
        assessment,
        treasury,
        macroSeries: reportData.macroSeries,
        evaluate: evaluateRegime,
        rules: snapshot.weeklyDecisionCardModel.decision.decisionRules ?? [],
        changeLines: {
          tightness: assessment.thresholds.tightnessRegime,
          riskAppetite: assessment.thresholds.riskAppetiteRegime,
        },
        regime: assessment.regime,
      })
    : null;
  const sourceBoardRows = buildSourceBoardRows(reportData.sourceHealth);
  const warnings = buildTrustWarnings({
    confidenceLabel: snapshot.homeBriefModel.confidenceLabel,
    transitionWatch: snapshot.homeBriefModel.transitionWatch,
    freshnessLabel: fetchedAtLabel,
    isFallbackSnapshot: isFallback,
    provenanceStatusLabel: treasuryProvenance.statusLabel,
    changedSignals: reportDynamics.changedSignals,
    anomalySignals: reportDynamics.anomalySignals,
  });

  /* The page's questions with the answers it prints: the h1, the line under it, the headings,
     the closed summaries and the markup all read these. */
  const pageAnswer = describeGuidanceChange(signalRows, basis);
  const startupRaises = historicalSelection ? null : buildStartupRaisesView(storedRaises);
  const instrumentQuestions = buildInstrumentQuestions({ assessment, regimeSeries, inputChoice });
  const questions = {
    scores: SCORES_QUESTION,
    sources: { question: "Is the data current?", answer: describeSourcesAnswer(sourceBoardRows) },
  };

  return {
    degradedSourceRows,
    structuredData: buildSignalsStructuredData({
      questions: [
        { question: SIGNALS_PAGE_QUESTION, answer: pageAnswer },
        questions.scores,
        ...(startupRaises ? [{ question: STARTUP_RAISES_QUESTION, answer: startupRaises.answer }] : []),
        ...(historicalSelection ? [] : [questions.sources]),
        ...(instrumentQuestions.pastMonths.answer ? [{ ...instrumentQuestions.pastMonths, answer: instrumentQuestions.pastMonths.answer }] : []),
      ],
      recordDateIso: treasury.record_date,
      scores: assessment.scores,
    }),
    pageQuestion: SIGNALS_PAGE_QUESTION,
    pageAnswer,
    instrumentQuestions,
    questions,
    startupRaises,
    composition,
    rateDial,
    scoringBasis: reportData.scoringBasis,
    checks: { sourceBoardRows, warnings, macroSourceUrl: reportData.macroProvenance.sourceUrl, ...pipeline },
    assessment,
    cacheCoverage,
    cacheMonthsByYear,
    fetchedAtLabel,
    historicalSelection,
    invalidHistoricalSelection,
    recordDateLabel,
    regimeSeries,
    selectedMonth,
    selectedYear,
    statusLabel,
    treasury,
    treasuryProvenance,
    monthPickerOpen,
    isFallback,
    trust,
    trustStrip,
    activeFocus,
    focusInstruments: focusFilter.instruments,
    changedSignalRows,
    signalFlow,
    inputChoice,
    /* What the "since" column compares with; the rows carry the same label. */
    basis,
    sectionLinks: sectionLinksFor({ historical: Boolean(historicalSelection), raises: startupRaises !== null }),
  };
};

export type SignalsPageModel = ReturnType<typeof deriveSignalsPageModel>;

export const buildSignalsPageModel = async (resolvedSearchParams?: SignalsPageSearchParams) => {
  const [{ reportData, snapshot }, pipeline] = await Promise.all([
    loadWeeklyBriefSnapshot(resolvedSearchParams, { route: "/signals" }),
    loadPipelineRecord(),
  ]);
  return deriveSignalsPageModel({ reportData, snapshot }, pipeline, resolvedSearchParams);
};
