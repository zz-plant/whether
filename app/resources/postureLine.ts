import { revisitDecisionPhrase } from "../../lib/report/wording/decisionTransmissionCopy";
import { comparisonBasis } from "../../lib/report/changes/comparisonBasis";
import { describeScoresMovement } from "../../lib/report/signals/evidenceReaderModel";
import { loadWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";

/* This week's conditions and direction in one sentence, for a page that is not
   the brief: the articles' live-guidance block, the pillars' header and the
   standalone resource pages all print it, so a reader arriving from search
   meets the current posture before the essay (docs/agents/product-stance.md, "Thin SEO page"). */
export const loadPostureLine = async (route: string) => {
  const { reportData, snapshot } = await loadWeeklyBriefSnapshot(undefined, { route });
  const { homeBriefModel, displayRegime } = snapshot;
  /* The answer pages' direction and basis (app/answers/decisionAnswerCopy.ts):
     this printed the engine's `directionLabel` "this week", which on Oct 5 was
     "and mixed this week; revisit last week's decisions" for two scores that
     had both worsened since Aug 31. */
  const movement = describeScoresMovement(reportData.reportDynamics);
  const basis = comparisonBasis(reportData.reportDynamics.comparedWith);
  const direction =
    movement === null ? ", but we can't compare them with last week's" : ` and ${movement} ${basis.since}`;
  const standing = revisitDecisionPhrase(homeBriefModel.revisitDecisions, basis);
  return {
    reportData,
    snapshot,
    postureSummary: `Conditions are ${displayRegime.label}${direction}. ${standing.charAt(0).toUpperCase()}${standing.slice(1)}.`,
  };
};
