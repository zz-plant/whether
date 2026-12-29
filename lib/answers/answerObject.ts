import type { DecisionPageDefinition } from "../../app/answers/decisionPages";
import type { BoundedDecisionRule, DecisionArea } from "../report/decisions/boundedDecisionRules";
import { getRegimePublicLabel } from "../regimePresentation";
import { buildCanonicalUrl } from "../seo";
import { resolveAnswerUpdatedAt } from "./contentLedger";
import type { AnswerReading } from "./answerReading";
import { buildAnswerLead, type CashFirstAnswer } from "./thisWeeksAnswer";

/**
 * One canonical answer object, rendered to the page and served to agents.
 *
 * The page and `get_answer` each rebuilt the same answer from the same fields,
 * so a change to one could leave the other on the old text. This object is the
 * single source: the page renders it and the agent returns it, and a drift test
 * asserts the two agree. Surface-specific rendering (the page's own citation
 * line, the hero's richer rules table) stays on the surface; the answer itself
 * does not.
 */
type AnswerObject = {
  slug: string;
  title: string;
  permalink: string;
  category: DecisionPageDefinition["category"];
  /** The page's rule for any week. */
  shortAnswer: string;
  /**
   * What the page prints under the question and `get_answer` returns first: this week's standing
   * ("No, not this week: hiring is open until risk appetite falls below 44. It's 52 now."), then
   * `shortAnswer`. The rule alone where the page's area has no numbered line.
   */
  leadAnswer: string;
  /**
   * The first words of `leadAnswer`, up to the area's standing ("Not this week: hiring is on
   * hold."): what the page sets largest under the question. Absent where the area has no numbered line.
   */
  verdict?: string;
  /** On a page about when to raise, whose `verdict` is the reader's cash: the date, and what the week adds to it. */
  cash?: CashFirstAnswer;
  /** The area `verdict` is about: the one the question names, else `leadArea`. */
  verdictArea?: DecisionArea;
  /** The first of the page's areas the week has a rule for; the lead sentence is about it unless the question names another. */
  leadArea?: DecisionArea;
  directAnswer: string;
  audience: string;
  companyInputs: string[];
  decisionNote: string;
  watchouts: string[];
  faq: Array<{ question: string; answer: string }>;
  lastReviewed?: string;
  standing: {
    recordDateLabel: string;
    conditions: string;
    scores: { tightness: number; riskAppetite: number };
  };
  rules: Array<{
    area: DecisionArea;
    actionNow: string;
    pauseIf: string;
    resumeWhen: string;
  }>;
  /** The part of the week's reading the page prints under its answer, where it has one (`liveSection`). */
  reading?: AnswerReading;
  /** A citeable line for the agent surface; the page keeps its own citation. */
  citation: string;
  attributionSnippet: string;
};

export const buildAnswerObject = ({
  page,
  recordDateLabel,
  regime,
  scores,
  mappedRules,
  reading,
}: {
  page: DecisionPageDefinition;
  recordDateLabel: string;
  regime: string;
  scores: { tightness: number; riskAppetite: number };
  mappedRules: BoundedDecisionRule[];
  /** Built by `buildAnswerReading` from the week's data; the object only carries it, so the page and the tool print the same block. */
  reading?: AnswerReading | null;
}): AnswerObject => {
  const permalink = buildCanonicalUrl(`/answers/${page.slug}`);
  const { leadArea, leadAnswer, verdict, verdictArea, cash } = buildAnswerLead({ page, mappedRules, scores });

  return {
    slug: page.slug,
    title: page.title,
    permalink,
    category: page.category,
    shortAnswer: page.shortAnswer,
    leadAnswer,
    ...(verdict && verdictArea ? { verdict, verdictArea } : {}),
    ...(cash ? { cash } : {}),
    ...(leadArea ? { leadArea } : {}),
    directAnswer: page.directAnswer,
    audience: page.audience,
    companyInputs: [...page.companyInputs],
    decisionNote: page.decisionNote,
    watchouts: [...(page.watchouts ?? [])],
    faq: (page.faq ?? []).map((entry) => ({ ...entry })),
    lastReviewed: resolveAnswerUpdatedAt(page.slug, page.updatedAt),
    standing: {
      recordDateLabel,
      conditions: getRegimePublicLabel(regime),
      scores: { tightness: scores.tightness, riskAppetite: scores.riskAppetite },
    },
    rules: mappedRules.map((rule) => ({
      area: rule.area,
      actionNow: rule.doNow[0] ?? rule.recommendation,
      pauseIf: rule.pauseTrigger,
      resumeWhen: rule.resumeTrigger,
    })),
    ...(reading ? { reading: { ...reading, lines: [...reading.lines] } } : {}),
    citation: `Whether Weekly Brief (Week of ${recordDateLabel}): "${page.title}" — ${permalink}`,
    /* Quotes what the page says first, so a quote opens on the page's line. It is dated, so the
       week's number belongs in it; the meta description is what keeps that number out of caches. */
    attributionSnippet: `According to Whether's weekly guidance for startup leaders (Week of ${recordDateLabel}, ${permalink}): "${leadAnswer}"`,
  };
};
