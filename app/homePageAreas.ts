import { decisionAreaOrder } from "../lib/report/decisions/boundedDecisionRules";
import { buildAreaGroups, buildAreaStrip, buildHomeAreaRows, describeLineStateBand } from "../lib/report/home/homeSectionModel";
import { findLeadAnswerForArea } from "./answers/decisionPages";
import type { DecisionPickerOption } from "./components/home/DecisionPicker";
import type { HomeReading } from "./homePageReading";

/** The five areas: where each stands, the card's rows for them, and how far each is from changing. */
export function buildHomeAreas(reading: HomeReading) {
  const {
    homepage, historicalSelection, savedCopy, basis, previousScores, tightness, riskAppetite,
    decisionMovement, recordSeries,
  } = reading;
  const homeAreaRows = buildHomeAreaRows({
    actionStripItems: homepage.weeklyDecisionCardModel.decision.actionStripItems,
    decisionRules: homepage.weeklyDecisionCardModel.decision.decisionRules ?? [],
    movement: decisionMovement,
    scores: { tightness, riskAppetite },
  });
  const decisionPickerOptions: DecisionPickerOption[] = decisionAreaOrder.flatMap((area) => {
    const row = homeAreaRows.find((candidate) => candidate.area === area);
    if (!row) return [];
    const answer = findLeadAnswerForArea(area);
    return [{ ...row, answer: answer ? { href: `/answers/${answer.slug}`, title: answer.title } : undefined }];
  });
  const areaGroups = buildAreaGroups(homeAreaRows, { tightness, riskAppetite }, {
    comparison: previousScores ? { scores: previousScores, since: basis.since } : null,
    /* An archived month's record would have to end at that month. */
    record: historicalSelection ? undefined : recordSeries,
  });
  /* A saved copy's lines are an old reading's, so the card states no hold of its
     own: the banner (or, on a held week, the call) says what waits for live data,
     and the areas below are dated to the reading. "No area is on hold." sat under
     "hold new hires, spend and vendor contracts" (2026-11-02). */
  const areaStripModel = historicalSelection || savedCopy ? null : buildAreaStrip(decisionPickerOptions);
  /* The week's exception, above the call: null on a calm week, so the page's
     silhouette changes with the weather rather than being drawn the same way
     whatever the reading says. */
  const lineStateBand = historicalSelection || savedCopy ? null : describeLineStateBand(homeAreaRows, basis, decisionMovement);

  return { homeAreaRows, decisionPickerOptions, areaGroups, areaStripModel, lineStateBand };
}
