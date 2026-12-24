import type { HomePageSearchParams } from "../lib/report/home/homeMetadata";
import type { loadHomePageAssembly } from "../lib/report/home/homePageAssemblyLoader";
import type { getMonthlyRegimeHistory } from "../lib/summary/monthlyRegimeHistory";
import type { CadenceCallHorizon } from "../lib/report/home/cadenceCallModel";
import { deriveBriefCallFields } from "../lib/report/homeBrief/briefArtifactBuilder";
import { getRegimePublicLabel } from "../lib/regimePresentation";
import { comparisonBasis } from "../lib/report/changes/comparisonBasis";
import { previousScoresFromDynamics } from "../lib/export/scoreReference";
import { guardrailMatchesRule } from "../lib/report/decisions/boundedDecisionRules";
import { operatorStageForVariantMode, operatorStageLabel } from "../lib/report/company/operatorStage";
import { resolveHomeDecision } from "../lib/report/home/homeSectionModel";
import { resolveHomeTimeMachineContext } from "../lib/report/home/homeTimeMachineContext";
import { getTimeMachineRegimeSeries } from "../lib/timeMachine/timeMachineCache";
import type { SignalDirection } from "./viewModel";

/** Only the horizons the cadence selector offers. `yearly` is a valid agent cadence but
 *  has no tab, so an arbitrary ?cadence= value falls back to the weekly default. */
const HOME_CADENCE_HORIZONS: readonly CadenceCallHorizon[] = ["monthly", "quarterly"];

const resolveHomeCadence = (value: string | undefined): CadenceCallHorizon | "weekly" =>
  HOME_CADENCE_HORIZONS.find((horizon) => horizon === value) ?? "weekly";

export type HomePageInput = {
  data: Awaited<ReturnType<typeof loadHomePageAssembly>>;
  searchParams?: HomePageSearchParams;
  regimeHistory: ReturnType<typeof getMonthlyRegimeHistory>;
};

/**
 * What more than one section of `/` reads: which week is on screen and how it was served, the
 * two scores and the reading they are compared with, the call, and the lines every score is
 * judged against. A fact one section reads is derived in that section's own file.
 */
export function buildHomeReading({ data, searchParams, regimeHistory }: HomePageInput) {
  const { homepage, reportData, operatorContext } = data;
  const activeCadence = resolveHomeCadence(searchParams?.cadence);
  const isDegraded = !homepage.reportResult.ok;
  /* The bundled copy a failed read serves, or a reading filled from it. */
  const savedCopy = homepage.reportShell.showOfflineBadge;
  const savedReadingDate = savedCopy ? reportData.recordDateLabel : undefined;

  const {
    historicalSelection,
    nextHistoricalRequest,
    operateHref,
    prevWeekHref,
    nextWeekHref,
    periodLabel,
    alignedRegimeHistory,
  } = resolveHomeTimeMachineContext({
    searchParams,
    regimeHistory,
    recordDate: reportData.treasury.record_date,
  });

  const confidenceLabel = homepage.weeklyDecisionCardModel.status.confidenceLabel;
  const regime = homepage.reportShell.regime;
  const publicRegimeLabel = getRegimePublicLabel(regime);
  const activeStage = homepage.weeklyDecisionCardModel.decision.startupVariantPolicy.selectedMode;
  const activeRunway = homepage.weeklyCall.runwayBand ?? operatorContext.companyRunway ?? undefined;

  /* Last week, through the one derivation every surface and export shares:
     null when no comparison was made, the anomaly list counted (a move past the
     weekly sanity limit is still a move), and a signal under the reporting floor
     read as unmoved rather than as missing. Reading `changedSignals` alone here
     drew a 55-point week as flat and dropped last week whenever nothing moved. */
  const previousScores = previousScoresFromDynamics(
    homepage.weeklyDecisionCardModel.decision.reportDynamics,
    { tightness: reportData.assessment.scores.tightness, riskAppetite: reportData.assessment.scores.riskAppetite },
  );
  /* What that earlier reading is: last week's published brief, or the previous
     month-end where the archive has none, named by its date wherever this page
     used to say "last week". */
  const basis = comparisonBasis(homepage.weeklyDecisionCardModel.decision.reportDynamics.comparedWith);
  const tightnessDelta = previousScores ? reportData.assessment.scores.tightness - previousScores.tightness : 0;
  const riskAppetiteDelta = previousScores ? reportData.assessment.scores.riskAppetite - previousScores.riskAppetite : 0;
  const previousRegime = reportData.regimeAlert?.previousRegime;

  const tightness = homepage.weeklyDecisionCardModel.diagnostics.currentScores.tightness;
  const tightnessPressure = homepage.weeklyDecisionCardModel.diagnostics.currentScores.tightnessPressure;
  const tightnessSaturated = homepage.weeklyDecisionCardModel.diagnostics.currentScores.tightnessSaturated;
  const riskAppetite = homepage.weeklyDecisionCardModel.diagnostics.currentScores.riskAppetite;

  /* The sticky strip's badge, from the headline's own tone. It searched
     `trendLabel` ("Improving", "Deteriorating", …) for "tighten" and "ease",
     which no label contains, so the badge read "Steady" on every week, the
     tightening ones included. No badge where the hero states no direction
     either: nothing to compare, a held week, or an archived one. */
  const weeklyTone = historicalSelection ? null : homepage.weeklyDecisionCardModel.status.weeklyTone ?? null;
  const signalDirection: SignalDirection | undefined =
    weeklyTone === "tightening" ? "tighten"
    : weeklyTone === "easing" ? "ease"
    : weeklyTone === "holding" ? "hold"
    : undefined;

  /* `/share` builds the same object from the same fields, so the derivation
   * lives in lib/report rather than here — the guardrail label alone has three
   * fallbacks, and a second copy of that is how two surfaces come to state
   * different thresholds for one week. */
  const {
    headline,
    primaryCall,
    flipConditionLabels,
    guardrailLabel,
    parsedGuardrailThreshold,
    reversalTriggerLabel,
    resumeWhenLabel,
    briefShareLines,
  } = deriveBriefCallFields(homepage.weeklyDecisionCardModel, homepage.weeklyCall);

  // The first rule is the one whose pause sentence the guardrail slot prints
  // (`reportDataLoader` reads `actionStripItems[0]`), so its lines are the ones
  // the rails may draw — but only when that is in fact the sentence being
  // printed. A stage-scoped or policy-override guardrail replaces the sentence
  // with one these lines do not describe, and the hero hides the sentence
  // whenever rails exist, so passing the canonical lines there would swap the
  // active override for a generic corridor.
  const corridorRule = homepage.weeklyDecisionCardModel.decision.decisionRules[0];
  const boundedConditions = corridorRule && guardrailMatchesRule(guardrailLabel, corridorRule, parsedGuardrailThreshold)
    ? {
        pause: corridorRule.pause.conditions,
        resume: corridorRule.resume.conditions,
        pauseQualifier: corridorRule.pause.qualifier,
        resumeQualifier: corridorRule.resume.qualifier,
      }
    : undefined;

  /* The open area (`?decision=`, else the reader's last pick): what follows the card, and Copy brief's link. */
  const chosenArea = resolveHomeDecision(searchParams, operatorContext.decisionArea);

  /* The lines every score is judged against are the same three the rules state: the
     area pause/restart lines from the printed rule, and the call-change line from
     the engine's own thresholds. */
  const callChangeLines = {
    tightness: reportData.assessment.thresholds.tightnessRegime,
    riskAppetite: reportData.assessment.thresholds.riskAppetiteRegime,
  };
  const comparisonUnavailable =
    homepage.weeklyDecisionCardModel.decision.reportDynamics.directionLabel === "unavailable";
  const decisionMovement = homepage.weeklyDecisionCardModel.decision.decisionMovement;
  /* Whose lines these are: the stage and runway the reader chose, or the
     defaults, said once, at the head of the areas. */
  const calibrationChosen = Boolean(operatorContext.companyStage || operatorContext.companyRunway);
  const stageLabel = operatorStageLabel(operatorStageForVariantMode(activeStage));
  const recordSeries = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  /* A live reading's alone: a saved copy or an archived month carries no current "feels like". */
  const countedReading = historicalSelection || savedCopy ? null : reportData.scoringBasis?.countedReading ?? null;

  return {
    searchParams, regimeHistory, activeCadence, homepage, reportData, operatorContext, isDegraded,
    savedCopy, savedReadingDate, historicalSelection, nextHistoricalRequest, operateHref, prevWeekHref,
    nextWeekHref, periodLabel, alignedRegimeHistory, confidenceLabel, regime, publicRegimeLabel,
    activeStage, activeRunway, previousScores, previousRegime, basis, tightnessDelta, riskAppetiteDelta,
    tightness, tightnessPressure, tightnessSaturated, riskAppetite, signalDirection, headline, primaryCall,
    flipConditionLabels, guardrailLabel, reversalTriggerLabel, resumeWhenLabel, briefShareLines,
    corridorRule, boundedConditions, chosenArea, callChangeLines, comparisonUnavailable, decisionMovement,
    calibrationChosen, stageLabel, recordSeries, countedReading,
  };
}

export type HomeReading = ReturnType<typeof buildHomeReading>;
