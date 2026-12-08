import { decisionAreaLabel, decisionAreaOrder, type DecisionArea } from "../boundedDecisionRules";

/**
 * How far to trust this week's call, in one line under it (2026-12-08).
 *
 * The caveats a reader needs before acting sat in three places: "Partly current"
 * in the trust strip's sources cell, "Startup-market inputs left out" with what
 * counting them would change in its basis cell, and the rates-only note under the
 * history chart. A reader who stopped at the call met none of them, and the basis
 * cell listed areas that were already on hold as ones that "would pause".
 *
 * This joins them in the order a reader weighs them: how current the data is,
 * what the scores leave out and what counting it would add, and whether last
 * week's comparison is like for like. Null when there is nothing to qualify.
 */
export type HeroConfidence = {
  text: string;
};

const joinAnd = (items: readonly string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * What counting the left-out inputs would add, with areas already on hold taken
 * out of a "would pause" list: they are paused now, so naming them says nothing
 * new. "With them counted, conditions would be Stormy." passes through.
 */
export const describeAddedConsequence = (consequence: string | null | undefined, heldAreas: readonly DecisionArea[]): string | null => {
  if (!consequence) return null;
  if (!/ would pause\.?$/.test(consequence)) return consequence.replace(/^With them counted, /, "Counting them, ");
  const named = decisionAreaOrder.filter((area) => consequence.includes(decisionAreaLabel(area)));
  const added = named.filter((area) => !heldAreas.includes(area));
  if (named.length === 0) return consequence.replace(/^With them counted, /, "Counting them, ");
  if (added.length === 0) return "Counting them would not pause any area that isn't already on hold.";
  return `Counting them would also pause ${joinAnd(added.map(decisionAreaLabel))}.`;
};

export const describeHeroConfidence = ({
  trust,
  heldAreas,
  comparisonCaveat,
}: {
  /** The trust strip's sources cell and scoring basis: "Startup-market inputs left out" is `basis.warningShort`. */
  trust: {
    sourcesLive: boolean;
    sourcesLabel: string;
    basis: { warningShort?: string | null; consequence?: string | null };
  };
  heldAreas: readonly DecisionArea[];
  /** "The Nov 30 scores were built from interest rates alone." */
  comparisonCaveat: string | null | undefined;
}): HeroConfidence | null => {
  const { sourcesLive, sourcesLabel, basis } = trust;
  const leftOut = basis.warningShort;
  const consequence = basis.consequence;
  const parts: string[] = [];
  if (!sourcesLive) parts.push(`Sources are ${sourcesLabel.toLowerCase()}.`);
  if (leftOut) {
    const inputs = leftOut.replace(/ left out$/, "");
    parts.push(`${inputs.charAt(0).toUpperCase()}${inputs.slice(1)} aren't counted.`);
    const added = describeAddedConsequence(consequence, heldAreas);
    if (added) parts.push(added);
  }
  if (comparisonCaveat) {
    parts.push(comparisonCaveat.replace(/\.$/, ", so part of the change since then is the added inputs, not the market."));
  }
  if (parts.length === 0) return null;
  return { text: parts.join(" ") };
};
