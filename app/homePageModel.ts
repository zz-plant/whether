import { buildHomeAreas } from "./homePageAreas";
import { buildHomePageArtifact } from "./homePageArtifact";
import { buildHomeChecks } from "./homePageChecks";
import { buildHomePageQuestions } from "./homePageQuestions";
import { buildHomeReading, type HomePageInput } from "./homePageReading";
import { buildHomeRuleChart } from "./homePageRuleChart";
import { buildHomeSignals } from "./homePageSignals";
import { buildHomeTrust } from "./homePageTrust";

/**
 * The week on `/`, built once for the page and handed to each of its sections as `week`.
 *
 * Each step has its own file: the reading, its signals, the five areas, how far to trust it,
 * then the models that need several of those. What one section alone reads is derived beside
 * that section (`app/components/home/Home*.tsx`; the first screen's in `homePageHero.ts`).
 *
 * `week` stays on the server. A section hands a client component the values it draws, never
 * the whole of it, which would send the reading's every field to the browser.
 */
export function buildHomePageModel(input: HomePageInput) {
  const reading = buildHomeReading(input);
  const signals = buildHomeSignals(reading);
  const areas = buildHomeAreas(reading);
  const trust = buildHomeTrust(reading, areas);
  const {
    homepage, reportData, operatorContext, searchParams, activeCadence, alignedRegimeHistory, operateHref,
    periodLabel, historicalSelection, savedCopy, savedReadingDate, regime, basis, previousScores,
    tightness, riskAppetite, tightnessDelta, riskAppetiteDelta, reversalTriggerLabel, corridorRule,
    boundedConditions, callChangeLines, recordSeries,
  } = reading;
  const { signalChangeRows, conditionsTrail } = signals;
  const { decisionPickerOptions, areaStripModel } = areas;
  const { citableBrief } = trust;

  /* The selected horizon, the artifact every share format renders, and the one Slack
     paste. The builders live in `homePageArtifact.ts` so the page does not decide the
     artifact's shape a second time. */
  const { cadenceCall, cadenceTitle, briefArtifact, briefSlackBlock, briefShareUrl } = buildHomePageArtifact({
    homepage,
    reportData,
    activeCadence,
    alignedRegimeHistory,
    operateHref,
    previousScores,
  });
  /* The page's questions and answers, which the sections print and the JSON-LD marks up, and the spell lengths the record's answer reads (`homePageQuestions.ts`). */
  const { questions: homeQuestions, markedUp: markedUpQuestions, changedTitle, pendingConditions, spellLengths, dates: basisDates } = buildHomePageQuestions({
    reportData, dynamics: homepage.weeklyDecisionCardModel.decision.reportDynamics, areaRows: historicalSelection || savedCopy ? decisionPickerOptions : [], signalChangeRows, basis,
    scores: { tightness, riskAppetite }, deltas: { tightness: tightnessDelta, riskAppetite: riskAppetiteDelta }, savedReadingDate,
    reversalTrigger: reversalTriggerLabel, record: historicalSelection ? null : recordSeries, runwayBand: operatorContext.companyRunway ?? null,
  });
  /* What opens in each row, and each score as a sum with its public source (2026-12-22). */
  const { areaDecisions, scoreChecks, figureFacts } = buildHomeChecks({
    reportData, scores: { tightness, riskAppetite }, areaRows: areaStripModel ? decisionPickerOptions : [],
    rules: homepage.weeklyDecisionCardModel.decision.decisionRules ?? [], published: citableBrief,
    previous: { scores: previousScores, when: basis.label },
  });
  /* The conditions chart's rule layer (`homePageRuleChart.ts`). */
  const ruleChart = buildHomeRuleChart({
    reportData,
    rules: homepage.weeklyDecisionCardModel.decision.decisionRules ?? [],
    scores: { tightness, riskAppetite },
    leadArea: corridorRule && boundedConditions ? corridorRule.area : null,
    changeLines: callChangeLines,
    regime,
    live: !historicalSelection && !savedCopy,
    searchParams,
    rememberedArea: operatorContext.decisionArea,
    trail: { points: conditionsTrail.year, caveat: conditionsTrail.caveat },
    record: historicalSelection ? null : recordSeries,
    readingName: historicalSelection ? periodLabel : "This week",
  });

  return {
    ...reading, ...signals, ...areas, ...trust,
    cadenceCall, cadenceTitle, briefArtifact, briefSlackBlock, briefShareUrl,
    homeQuestions, markedUpQuestions, changedTitle, pendingConditions, spellLengths, basisDates,
    areaDecisions, scoreChecks, figureFacts, ruleChart,
  };
}

export type HomeWeek = ReturnType<typeof buildHomePageModel>;
