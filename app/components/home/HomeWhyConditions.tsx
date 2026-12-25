import { describeScoreFigureStanding } from "../../../lib/report/home/homeSectionModel";
import { describeScoreDistribution } from "../../../lib/report/history/lastTimeCallChanged";
import { buildCountedChartHref } from "../../../lib/report/decisions/ruleChartParams";
import type { HomeWeek } from "../../homePageModel";
import { ScoreFigures } from "./ScoreFigures";
import { WhyConditionsSection } from "./WhyConditionsSection";

/**
 * What the conditions are made of, and what the reading leaves out:
 * the two scores with their meanings, the excluded inputs that would
 * change the classification, and the capped score's real distance.
 */
export function HomeWhyConditions({ week }: { week: HomeWeek }) {
  const {
    reportData, searchParams, historicalSelection, regime, tightness, riskAppetite, tightnessSaturated,
    tightnessPressure, callChangeLines, corridorRule, boundedConditions, recordSeries, areaStripModel,
    scoreLadders, scoreChecks, pendingConditions, homeQuestions, ruleChart,
  } = week;
  /* The two figures' sentences name the area whose lines they draw, the first rule's
     (hiring): "Hiring paused above 76." A held area's restart is said once (2026-11-25,
     distill): the hiring row beside the figures prints it word for word, so with the
     rows on the page the figures leave it to the row. So is a clear area's pause line
     (2026-12-22), which its row measures from today's score. A page without the rows (a past
     week, a saved copy) keeps the whole sentence. Without the rule's lines the figures
     keep their own wording. */
  const figureStanding = (metric: "tightness" | "riskAppetite") => {
    const standing = corridorRule && boundedConditions
      ? describeScoreFigureStanding({ area: corridorRule.area, metric, pause: boundedConditions.pause, resume: boundedConditions.resume, scores: { tightness, riskAppetite } })
      : null;
    return standing && areaStripModel ? { ...standing, rest: "" } : standing;
  };
  return (
    <WhyConditionsSection
      figures={
        <ScoreFigures
          checks={scoreChecks}
          figures={scoreLadders.map((ladder) => ({
            ...ladder,
            standing: figureStanding(ladder.metric),
            distribution: historicalSelection ? null : describeScoreDistribution({ series: recordSeries, metric: ladder.metric, value: ladder.value }),
          }))}
        />
      }
      regime={regime} tightness={tightness} riskAppetite={riskAppetite} tightnessSaturated={tightnessSaturated} tightnessPressure={tightnessPressure} changeLines={callChangeLines} pendingConditions={pendingConditions} question={homeQuestions.diagnosis} notCounted={reportData.scoringBasis.notCounted} warning={reportData.scoringBasis.warning} chartHref={ruleChart.readings.some((reading) => reading.key === "counted") ? buildCountedChartHref(searchParams) : undefined} />
  );
}
