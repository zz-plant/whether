import { frameFactsAttributes } from "../../../lib/navigation/runningHead";
import { resolveGlobalHeaderRouteLabel } from "../../../lib/navigation/globalHeader";
import { getRegimePublicLabel, isRegimeKey } from "../../../lib/regimePresentation";
import { ruleMetricLabel } from "../../../lib/report/decisions/boundedDecisionRules";
import { HOME_SECTIONS, describeSkyNext } from "../../../lib/report/home/homeSectionModel";
import { buildSkyTravelRecord } from "../../../lib/report/home/skyTravel";
import { buildSkyWeather } from "../../../lib/report/home/skyWeather";
import { DEFAULT_RUNWAY_BAND, runwayBandLabel } from "../../../lib/report/company/operatorRunway";
import { buildPublishedBriefPath } from "../../../lib/report/brief/publishedBriefs";
import { dateDirectionLabel } from "../../../lib/report/data/reportEvidence";
import { buildHomeHero } from "../../homePageHero";
import type { HomeWeek } from "../../homePageModel";
import { DecisionHero } from "../DecisionHero";
import { RunwayConditionedNotes } from "../RunwayConditionedNotes";
import { CadenceSelector } from "../cadenceSelector";
import { ActionLink } from "../ui/actionLink";
import { AreaStrip } from "./AreaStrip";
import { CompanyCalibration } from "./CompanyCalibration";
import { FigureSources } from "./FigureSources";
import { HomeCallActions } from "./HomeCallActions";
import { HomeSkyNotices } from "./HomeSkyNotices";
import { PeriodControl } from "./PeriodControl";
import { SinceLastVisit } from "./SinceLastVisit";
import { SkyScores } from "./SkyScores";
import { TrackedDecisionsQueue } from "./TrackedDecisionsQueue";

/**
 * Tier 1, and nothing else: the weather word, the call, and the
 * trust strip. Every other question the reader asks is a section
 * of its own below, in the order they ask them.
 *
 * The region is named by an `aria-label`, not a visually hidden `h2`. The label named the
 * region, but it rendered as a heading *above* the page's `h1` and
 * so was the first thing a screen-reader heading list announced —
 * the call itself was second. The region still has a name; it is
 * no longer a heading competing with the one that matters.
 */
export function HomeWeeklyCall({ week }: { week: HomeWeek }) {
  const {
    homepage, reportData, regimeHistory, historicalSelection, nextHistoricalRequest, prevWeekHref,
    nextWeekHref, periodLabel, operateHref, activeCadence, regime, publicRegimeLabel, previousRegime,
    confidenceLabel, tightness, riskAppetite, primaryCall, chosenArea, activeStage, activeRunway,
    calibrationChosen, stageLabel, areaStripModel, areaDecisions, lineStateBand, trustStripProps,
    nearestChange, citableBrief, publishedNotice, countedReading, scoreChecks, figureFacts, basisDates,
    cadenceCall, cadenceTitle,
  } = week;
  const {
    runwayEmphasis, cardCall, whyLine, unmovedLine, calibrationLine, readingLocation, stageAction,
    earlierConditions, weekMove, pauseCauseOnBand, heroReading, conditionsSince, heroConfidence, heroTrust,
  } = buildHomeHero(week);

  const periodControl = (
    <PeriodControl
      previousHref={prevWeekHref}
      nextHref={nextWeekHref}
      nextLabel={nextHistoricalRequest ? "Next month" : "This week"}
      currentDateLabel={periodLabel}
      isHistorical={Boolean(historicalSelection)}
      history={regimeHistory}
    />
  );

  return (
    <div
      id="weekly-call"
      data-page-section="weekly-call"
      tabIndex={-1}
      aria-label="This week’s operating guidance"
      className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
      /* What the running head prints once the card has scrolled away: on a
         phone it is the brief's own line, the call with the jump to the
         areas (lib/navigation/runningHead.ts). */
      {...frameFactsAttributes({
        regime,
        condition: publicRegimeLabel,
        date: periodLabel,
        /* The page by the name the header gives it, not its h1: the h1 is the
           card's call, and the strip beside it on desktop prints the call. */
        title: resolveGlobalHeaderRouteLabel("/"),
        tension: nearestChange,
        tensionNear: trustStripProps.couldChangeNextWeek || confidenceLabel === "LOW",
        call: primaryCall,
        jump: { href: `#${HOME_SECTIONS.areas.id}`, label: "By area" },
      })}
    >
      {/* Above the card, inside the region it belongs to. The exception used
          to be a band above the call; the one-page brief prints it under the
          sentence it qualifies (`notice`), so the first screen opens on the
          call rather than on a box about it. */}
      {/* The card carries no elevation: it sits inside the brief column, and a nested
          box that lifts off its own container is what the depth ladder in surfaces.css
          exists to prevent. That rule cannot reach a shadow written as a utility, so
          this one stays removed at the call site. */}
      <DecisionHero
        periodControl={periodControl}
        notices={<HomeSkyNotices week={week} />}
        weather={isRegimeKey(regime) ? buildSkyWeather({ regime, tightness, riskAppetite, recordDate: reportData.treasury.record_date }) : undefined}
        skyScores={
          <SkyScores
            scores={[
              { metric: "tightness", label: ruleMetricLabel.tightness, value: tightness, better: "lower" },
              { metric: "riskAppetite", label: ruleMetricLabel.riskAppetite, value: riskAppetite, better: "higher" },
            ]}
            checks={scoreChecks}
          />
        }
        skyNext={describeSkyNext(areaStripModel) ?? undefined}
        skyTravel={historicalSelection ? undefined : buildSkyTravelRecord() ?? undefined}
        location={readingLocation}
        /* Whose rules these are, and the settings behind them, opened from the
           line that names them (2026-12-08). Live briefs only: the profile holds
           the reader's company as of today. It was its own section under the
           areas, which the card's line linked down to. */
        calibration={!historicalSelection ? (
          <CompanyCalibration
            stageLabel={stageLabel}
            activeStage={activeStage}
            activeRunway={activeRunway}
            runwayEmphasis={runwayEmphasis}
            stageAction={stageAction}
            horizon={{ control: <CadenceSelector />, current: activeCadence }}
            rulesFor={{ label: calibrationLine.label, hint: calibrationLine.hint }}
            runwayNotes={<RunwayConditionedNotes regime={regime} />}
          />
        ) : undefined}
        briefNumber={citableBrief ? { label: citableBrief.slug.toUpperCase(), href: buildPublishedBriefPath(citableBrief.slug) } : undefined}
        reading={heroReading}
        weeklyCall={cardCall.action}
        callDetail={historicalSelection || unmovedLine || pauseCauseOnBand ? undefined : whyLine}
        regime={regime}
        direction={historicalSelection ? undefined : unmovedLine ?? dateDirectionLabel(cardCall.directionLabel, reportData.treasury.record_date, homepage.weeklyDecisionCardModel.decision.reportDynamics.comparedWith)}
        earlier={earlierConditions}
        since={conditionsSince}
        dates={basisDates}
        /* The list behind every number on the page. The two scores are the sky's alone
           (2026-12-23); their ladders and sums open "Why Freezing?". */
        aside={<FigureSources facts={figureFacts} />}
        /* An archived week carries no live trust: the banner above says
           which week is on screen, and a freshness strip under a past
           call would date it to today. */
        trust={historicalSelection ? null : heroTrust}
        published={publishedNotice}
        notice={lineStateBand}
        confidence={heroConfidence}
        areaStrip={
          areaStripModel ? (
            <AreaStrip
              model={areaStripModel}
              decisions={areaDecisions}
              regime={regime}
              initialSelected={chosenArea}
              calibration={calibrationChosen ? ` (${stageLabel} · ${runwayBandLabel(activeRunway ?? DEFAULT_RUNWAY_BAND)} runway)` : ""}
              earlier={weekMove?.areas}
            />
          ) : undefined
        }
        move={weekMove}
        /* The plan button, on the first screen (DecisionHero `nextStep`). */
        nextStep={<ActionLink href={operateHref} variant="primary" className="w-full">{cadenceCall?.planLabel ?? "Build this week’s plan →"}</ActionLink>}
        feelsLike={countedReading ? { regime: countedReading.regime, href: `#${HOME_SECTIONS.diagnosis.id}` } : undefined}
        captionDetail={historicalSelection ? `Archived: ${cadenceTitle ?? periodLabel}` : undefined}
      />
      {/* Live briefs only. The profile holds the operator’s runway as of
          today; combining it with an archived regime would date the
          company’s cash position to the archived week. */}
      {!historicalSelection ? (
        <SinceLastVisit
          current={{
            recordDate: reportData.treasury.record_date,
            recordDateLabel: homepage.reportShell.recordDateLabel,
            regimeLabel: publicRegimeLabel,
            call: primaryCall,
          }}
          /* The earlier conditions the card's stamp line names, so a visit
             that last saw them is not told the same change twice. */
          cardEarlierRegimeLabel={earlierConditions && previousRegime ? getRegimePublicLabel(previousRegime) : undefined}
          boardDeckHref={`/api/export/board-slide?format=pptx&stage=${encodeURIComponent(activeStage)}`}
        />
      ) : null}
      {!historicalSelection ? <TrackedDecisionsQueue tightness={tightness} riskAppetite={riskAppetite} recordDateLabel={homepage.reportShell.recordDateLabel} /> : null}
      <HomeCallActions week={week} />
    </div>
  );
}
