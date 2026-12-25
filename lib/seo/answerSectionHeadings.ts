import { decisionAreaLabel, decisionAreaOrder, type DecisionArea } from "../report/decisions/boundedDecisionRules";

/**
 * Section headings for an answer page, derived from the page rather than shared.
 *
 * All eleven answer pages shipped the same six `h2`s — "This week's posture",
 * "Bounded calls", "What would change this answer" — so the only heading that
 * varied across the corpus was the `h1`. Headings are the outline a reader
 * skims and a crawler reads as structure, and six identical ones say the pages
 * are six copies of a template, which is close to what they were.
 *
 * Two stay fixed on purpose. "Citation" labels a provenance block and "Related
 * pages" the links onward; each is the same thing on every page, and inventing
 * per-page wording for them would be decoration, not structure. The others are
 * built from the page's own heading, decision areas, and threshold focus. A
 * third, "Copy this answer", headed a second copy button and went with it
 * (2026-11-11): the page's one copy button sits under the answer card.
 */
type AnswerSectionHeadingInput = {
  applyHeading: string;
  mappedDecisionAreas: readonly DecisionArea[];
  thresholdFocus: "tightness" | "risk" | "both";
};

const THRESHOLD_FOCUS_LABELS = {
  tightness: "funding pressure",
  risk: "risk appetite",
  both: "funding pressure and risk appetite",
} as const;

/**
 * "hiring, roadmap and spending" — lowercase, for mid-heading use, in the rule
 * table's order (`decisionAreaOrder`). In the page's own order two pages naming
 * the same areas read "new bets, spending and roadmap" and "new bets, roadmap
 * and spending", and neither matched the table under it.
 */
const joinAreas = (areas: readonly DecisionArea[]): string => {
  const labels = decisionAreaOrder.filter((area) => areas.includes(area)).map((area) => decisionAreaLabel(area).toLowerCase());
  const first = labels[0];
  if (first === undefined) return "";
  if (labels.length === 1) return first;
  const last = labels[labels.length - 1];
  return `${labels.slice(0, -1).join(", ")} and ${last ?? ""}`;
};

export const buildAnswerSectionHeadings = (page: AnswerSectionHeadingInput) => {
  const areas = joinAreas(page.mappedDecisionAreas);
  return {
  /**
   * Written per page (`applyHeading` in content/answers/pages.json). It was
   * "What this means for {audience}", which named who reads the section rather
   * than what it answers, and read "What this means for Founders, finance
   * leaders and board operators" on the climate page.
   */
  posture: page.applyHeading,
  /* "What's binding this week: fundraising and spending" until 2026-12-02: "binding" is a
     finance word for the rows under it, which the plan page and search index call rules. */
  rules: areas ? `This week's rules for ${areas}` : "This week's rules",
  threshold: `What would change this answer: ${THRESHOLD_FOCUS_LABELS[page.thresholdFocus]}`,
  /** Labels the provenance block. The same block on every page. */
  citation: "Citation",
  /* "Next for hiring, roadmap and spending" promised next steps per area over
     a row of links to other pages. */
  next: "Related pages",
  };
};
