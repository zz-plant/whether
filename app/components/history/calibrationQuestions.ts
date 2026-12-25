import type { PremiseTestBacktestModel } from "../../../lib/research/premiseBacktestModel";

/**
 * The question the calibration study's premise section asks (on `/history` since 2026-11-25), and its answer first
 * (docs/editorial-guardrails.md, "Questions and answers, as people say them"). The heading
 * read "What happened to venture fundraising when funding pressure was above 70" with no
 * question mark and no sentence under it, so the chart's two medians were the only answer
 * (2026-11-25). The answer reads the same medians the chart's key prints, and says what the
 * test registered in advance found: a null result is a finding, stated as one
 * (docs/editorial-guardrails.md, "Past and future claims").
 *
 * The question names tight quarters, not "funding pressure above 70" (2026-12-22): the test
 * registered a wider group (docs/research/premise-test-preregistration.md, section 3), and
 * only 9 of its 20 quarters were above 70. The answer ends on that definition. "The test read"
 * is deliberate: the readings are the ones the test ran on, and a later change to the formula
 * can score one of those quarters differently in the month grid.
 */
const PREMISE_QUESTION = "What happened to venture fundraising after tight quarters?";

const percentWords = (value: number) => `${Math.abs(Math.round(value * 100))}%`;
const moved = (value: number) => (value >= 0 ? `rose a median ${percentWords(value)}` : `fell a median ${percentWords(value)}`);

export const describePremiseAnswer = (
  model: Pick<PremiseTestBacktestModel, "tightDistribution" | "calmDistribution" | "verdict">,
): { question: string; answer: string } => {
  const tight = model.tightDistribution;
  const calm = model.calmDistribution;
  const slower = tight.medianForwardValue < calm.medianForwardValue;
  const lead = tight.medianForwardValue < 0 ? "It shrank." : slower ? "It grew more slowly." : "It grew at least as fast.";
  const against = calm.medianForwardValue >= 0 ? percentWords(calm.medianForwardValue) : `a ${percentWords(calm.medianForwardValue)} fall`;
  const sentence = `${lead} Venture deal value ${moved(tight.medianForwardValue)} in the four quarters after the ${tight.count} tight ones, compared with ${against} after the other ${calm.count}.`;
  const test =
    model.verdict === "supported"
      ? "The gap passed the test we registered in advance."
      : "The gap didn't pass the test we registered in advance.";
  const definition = "A quarter counted as tight if the test scored it Stormy or Freezing, or put its funding pressure above 70.";
  return { question: PREMISE_QUESTION, answer: `${sentence} ${test} ${definition}` };
};

/** What the registered test counts as a tight quarter (docs/research/premise-test-preregistration.md, section 3). */
export const TIGHT_QUARTER_RULE = "Stormy, Freezing, or funding pressure above 70";
const TIGHT_QUARTERS = `tight quarters (${TIGHT_QUARTER_RULE})`;

/**
 * The same finding in one line, for the page's first section (2026-12-22): what happened, and
 * whether it passed the test. The medians stay with the chart that draws them
 * (`describePremiseAnswer`). It names the tight quarters as the registration defines them.
 */
export const describePremiseVerdict = (
  model: Pick<PremiseTestBacktestModel, "tightDistribution" | "calmDistribution" | "verdict">,
): string => {
  const tight = model.tightDistribution.medianForwardValue;
  if (tight >= model.calmDistribution.medianForwardValue) return `No. Venture deal value grew at least as fast after ${TIGHT_QUARTERS} as after the rest.`;
  const finding = `Venture deal value ${tight < 0 ? "shrank" : "grew more slowly"} after ${TIGHT_QUARTERS}`;
  return model.verdict === "supported"
    ? `Yes. ${finding}, and the gap passed the test we registered in advance.`
    : `Not proven. ${finding}, but the gap didn't pass the test we registered in advance.`;
};
