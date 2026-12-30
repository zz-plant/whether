import { getRegimePublicLabel, isRegimeKey } from "../lib/regimePresentation";
import { describeMovementCause } from "../lib/report/changes/decisionMovement";
import { WEEKLY_DIRECTION_LABEL } from "../lib/report/data/reportEvidence";
import { describeConditionFacts, describeConditionsSince } from "../lib/report/history/lastTimeCallChanged";
import { DEFAULT_RUNWAY_BAND, runwayBandLabel, runwayBandSublabel } from "../lib/report/company/operatorRunway";
import { describeHeroConfidence } from "../lib/report/home/heroConfidence";
import { HOME_SECTIONS, buildAreaStrip, buildHomeAreaRows, describeEarlierConditions } from "../lib/report/home/homeSectionModel";
import { buildWeekMove } from "../lib/report/home/weekMove";
import type { HomeWeek } from "./homePageModel";

/** What only the first screen says: the lines around the call, and whose stage and runway it is scaled to. */
export function buildHomeHero(week: HomeWeek) {
  const {
    homepage, historicalSelection, savedCopy, isDegraded, activeCadence, regime, previousRegime, basis,
    previousScores, headline, activeStage, activeRunway, calibrationChosen, stageLabel, tightness,
    riskAppetite, callChangeLines, comparisonUnavailable, decisionMovement, recordSeries, countedReading,
    homeAreaRows, areaStripModel, lineStateBand, conditionsTrail, trustStripProps, publishedNotice,
    homeQuestions,
  } = week;

  // Only a band that reshaped the rule carries a label; the default band leaves
  // the stage rule alone and this stays undefined.
  const runwayScopedAdjustment = homepage.weeklyCall.stageScopedAdjustments?.[activeStage];
  const runwayEmphasis = runwayScopedAdjustment?.runwayLabel
    ? runwayScopedAdjustment.thresholdEmphasis
    : undefined;

  /* The card prints the headline action; the week's direction rides on the
     stamp line. Copy Brief, the sticky strip and every paste print the two as
     one sentence pair (`headline.composed`). */
  const cardCall = { action: headline.action, directionLabel: headline.directionLabel };

  /* The verdict's one line on why: the lines the scores crossed since the
     earlier reading ("Risk appetite fell through 54."), or that none was.
     Nothing on a week with no comparison, which the stamp line already says. */
  const whyLine = decisionMovement ? describeMovementCause(decisionMovement) : undefined;
  /* A week nothing moved says so once, on the stamp line, in place of "Conditions unchanged this week". */
  const unmovedLine = decisionMovement?.moved.length === 0 && cardCall.directionLabel === WEEKLY_DIRECTION_LABEL.holding ? whyLine?.replace(/\.$/, "") : undefined;
  /* Where this reading is scaled to, as a chip in the card's stamp row
     (2026-10-31). The call is correctly the same for every reader, so the
     localization belongs in the chrome rather than in a second call. The
     trailing clause is the band's own meaning ("cash first"), printed only when
     the band actually reshaped the rule — a default band reads "follow the
     guidance", which is what the shared call already says. */
  const calibrationLine = {
    label: runwayScopedAdjustment?.runwayLabel
      ? `${stageLabel} · ${runwayBandLabel(activeRunway ?? DEFAULT_RUNWAY_BAND)} · ${runwayBandSublabel(activeRunway ?? DEFAULT_RUNWAY_BAND).toLowerCase()}`
      : `${stageLabel} · ${runwayBandLabel(activeRunway ?? DEFAULT_RUNWAY_BAND)}`,
    href: `#${HOME_SECTIONS.calibration.id}`,
    hint: "Change your stage and runway",
  };
  const readingLocation = !historicalSelection && activeCadence === "weekly" ? calibrationLine : undefined;
  /* A chosen stage's own action, as a stage line; the headline stays the
     week's, which is the same for every reader. */
  const stageAction = calibrationChosen && !homepage.weeklyCall.policyOverrideActive
    ? homepage.weeklyCall.stageScopedAdjustments?.[activeStage]?.actionNow
    : undefined;
  /* On a reading whose conditions differ from the earlier one, the card's stamp
     line says what they were, dated by the comparison's own basis. */
  const earlierConditions =
    !historicalSelection && previousRegime && previousRegime !== regime
      ? describeEarlierConditions({ previousLabel: getRegimePublicLabel(previousRegime), basis })
      : undefined;
  /* The week's move, for the card to replay once on arrival: live, compared readings
     only, and null on a week the conditions held and no area changed standing. The
     earlier strip is the same rules read at the earlier scores. */
  const weekMove =
    historicalSelection || savedCopy || isDegraded || comparisonUnavailable || !isRegimeKey(regime)
      ? null
      : buildWeekMove({
          since: basis.label,
          previous: previousScores,
          current: { tightness, riskAppetite },
          previousRegime: previousRegime && isRegimeKey(previousRegime) ? previousRegime : null,
          regime,
          thresholds: callChangeLines,
          strip: areaStripModel,
          previousStrip: previousScores
            ? buildAreaStrip(
                buildHomeAreaRows({
                  actionStripItems: homepage.weeklyDecisionCardModel.decision.actionStripItems,
                  decisionRules: homepage.weeklyDecisionCardModel.decision.decisionRules ?? [],
                  movement: null,
                  scores: previousScores,
                }),
              )
            : null,
        });
  const pauseCauseOnBand = lineStateBand?.state === "crossed"
    && decisionMovement?.moved.every((area) => area.kind === "paused");
  /* The meaning line under the call carries the two scores it rests on: they
     lived only inside the map, so the week's word could be screenshotted but
     not cited. One click to the section that shows the change lines and what
     the score leaves out. */
  const heroReading = {
    numbers: `Funding pressure ${Math.round(tightness)}, risk appetite ${Math.round(riskAppetite)}.`,
    whyHref: `#${HOME_SECTIONS.diagnosis.id}`,
    /* The link names the section it opens by its question: "Why Freezing?". */
    whyLabel: homeQuestions.diagnosis?.question,
    /* Live scores against the record. An archived month would need a record ending at that month. */
    facts: historicalSelection ? null : describeConditionFacts({ series: recordSeries, regime, tightness, riskAppetite }),
  };
  const conditionsSince = historicalSelection || !isRegimeKey(regime)
    ? undefined
    : describeConditionsSince({ series: recordSeries, currentRegime: regime }) ?? undefined;
  /* The card sizes the room before a change once; the count of months held at this
     distance is /trust's. */
  /* The call's caveats, in one line under it (`describeHeroConfidence`, 2026-12-08).
     A live reading's alone: a saved copy and an archived month carry banners of their own. */
  const heroConfidence = historicalSelection || savedCopy ? null : describeHeroConfidence({
    trust: countedReading ? { ...trustStripProps, basis: { ...trustStripProps.basis, consequence: null } } : trustStripProps,
    heldAreas: homeAreaRows.filter((row) => row.pause?.met).map((row) => row.area),
    comparisonCaveat: comparisonUnavailable ? null : conditionsTrail.caveat,
  });
  const heroTrust = {
    ...trustStripProps,
    baseRate: null,
    caveatsOnCard: Boolean(heroConfidence),
    basis: {
      ...trustStripProps.basis,
      consequenceOnCard: Boolean(countedReading) || Boolean(heroConfidence),
      ...(publishedNotice ? { note: null, omitReason: true } : {}),
    },
  };

  return {
    runwayEmphasis, cardCall, whyLine, unmovedLine, calibrationLine, readingLocation, stageAction, earlierConditions,
    weekMove, pauseCauseOnBand, heroReading, conditionsSince, heroConfidence, heroTrust,
  };
}
