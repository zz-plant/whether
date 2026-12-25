import type { DecisionArea } from "../report/decisions/boundedDecisionRules";

/**
 * Which other answers belong beside this one.
 *
 * The previous rule filtered for a *different* category and took the first three
 * in file order. With a corpus of eight `decision` pages, two `climate` and one
 * `explanation`, that made the block a constant: every decision page emitted the
 * same three links, because those were the only three candidates that existed.
 * Eleven pages, one related-links block, and no topical signal in any of them —
 * while `mappedDecisionAreas`, `thresholdFocus` and `audience` sat unread on
 * every page.
 *
 * Ranking on shared decision areas is what the data was for. Kept here rather
 * than in the component so the ordering is testable without rendering.
 */

export type RelatedAnswerCandidate = {
  slug: string;
  title: string;
  category: string;
  audience: string;
  thresholdFocus: string;
  mappedDecisionAreas: readonly DecisionArea[];
};

/*
 * The share of the two pages' areas they have in common, not the count. A count favours whichever
 * pages list the most areas, which outrank a page on one narrow lever for every reader of that lever:
 * three answers came last on every other answer's list and were linked from none of them.
 */
const areaOverlap = (a: readonly DecisionArea[], b: readonly DecisionArea[]) => {
  const set = new Set<string>(a);
  const shared = b.filter((area) => set.has(area)).length;
  const union = set.size + b.length - shared;
  return union === 0 ? 0 : shared / union;
};

/**
 * The strongest neighbours first.
 *
 * Shared decision areas dominate, because two pages that move the same lever are
 * the pair a reader most wants next. That is the term doing the work today: on
 * the current corpus `thresholdFocus` is "both" on ten of eleven pages and every
 * `audience` is a distinct free-text string, so those two terms almost never
 * fire and the remainder resolves alphabetically. They are kept because they are
 * the right comparison as the corpus grows and the fields are filled in properly
 * — not because they are sorting anything now.
 *
 * Ties fall back to slug order rather than input order, so the block does not
 * silently reshuffle when someone appends a page to the JSON. The order starts
 * after this page's own slug and wraps: ties are common here, and plain slug
 * order hands every tie to the same early-alphabet pages, which left answers
 * late in the alphabet with no inbound link from any other answer.
 */
export const selectRelatedAnswers = <T extends RelatedAnswerCandidate>(
  page: T,
  candidates: readonly T[],
  {
    limit = 3,
    isEligible = () => true,
  }: { limit?: number; isEligible?: (slug: string) => boolean } = {},
): T[] => {
  const strongest = (from: T): T[] =>
    candidates
      .filter((candidate) => candidate.slug !== from.slug && isEligible(candidate.slug))
      .map((candidate) => ({
        candidate,
        areas: areaOverlap(from.mappedDecisionAreas, candidate.mappedDecisionAreas),
        threshold: candidate.thresholdFocus === from.thresholdFocus ? 1 : 0,
        audience: candidate.audience === from.audience ? 1 : 0,
      }))
      .sort((left, right) =>
        right.areas - left.areas
        || right.threshold - left.threshold
        || right.audience - left.audience
        || Number(left.candidate.slug < from.slug) - Number(right.candidate.slug < from.slug)
        || left.candidate.slug.localeCompare(right.candidate.slug))
      .slice(0, limit)
      .map((entry) => entry.candidate);

  const own = strongest(page);
  /* Then the answers that name this one, so a link runs both ways. Ranking alone left some answers
     on no one's list: being a page's strongest neighbour does not make it yours. */
  const namedBy = candidates.filter(
    (candidate) =>
      candidate.slug !== page.slug
      && isEligible(candidate.slug)
      && !own.includes(candidate)
      && strongest(candidate).includes(page),
  );
  return [...own, ...namedBy];
};

/**
 * The answers that cite a page among their supporting links, for that page to
 * link back to.
 *
 * The hiring-freeze answer cited the hiring-freeze guide and the guide never
 * named the answer, so two pages on one question competed for it in search with
 * nothing telling a reader, or a crawler, which was which: the answer carries
 * this week's guidance, the guide the standing policy. Reading the link the
 * answer already declares keeps the pair in step without a second list.
 */
export const selectAnswersCiting = <T extends { slug: string; supportingLinks: readonly { href: string }[] }>(
  path: string,
  candidates: readonly T[],
  { isEligible = () => true }: { isEligible?: (slug: string) => boolean } = {},
): T[] =>
  candidates
    .filter((candidate) => isEligible(candidate.slug) && candidate.supportingLinks.some((link) => link.href === path))
    .sort((left, right) => left.slug.localeCompare(right.slug));
