import type { ComparisonBasis } from "../changes/comparisonBasis";

export const decisionTransmissionSearchDescription =
  "Should your startup hire, raise or spend this week? What to do now on hiring, fundraising, spending and runway, with the numbers that would pause or restart each.";

/*
 * One phrase for the revisit slot everywhere the model's `revisitDecisions`
 * flag renders (answer pages, resource articles). The resources page used to
 * re-word it independently as "recheck last week's approvals" — the
 * approvals-committee register the 2026-09-22 copy audit retired.
 */
/*
 * Named by the reading the week was compared with. It said "last week's
 * decisions" whatever that was, and the comparison was the last month-end
 * snapshot: on Oct 5 the scores had moved since Aug 31, five weeks earlier, and
 * the answer pages told a reader to revisit last week's decisions. It is last
 * week's brief now where the archive has one, and still named by date. Where the
 * comparison is undated the wording stays "last week", as `comparisonBasis`
 * leaves it.
 */
export const revisitDecisionPhrase = (revisit: boolean, basis: ComparisonBasis) => {
  if (basis.date) {
    return revisit
      ? `revisit decisions made on the ${basis.date} reading`
      : `no need to revisit decisions made on the ${basis.date} reading`;
  }
  return revisit ? "revisit last week's decisions" : "last week's decisions still apply";
};

/*
 * `homeDecisionFaqItems` stood here until 2026-11-18: three questions and answers the
 * homepage's FAQPage marked up and the page never printed. The questions `/` marks up are
 * its own headings now (`buildHomeQuestions`, lib/report/home/homeSectionModel.ts).
 */
