import { sentencesIn } from "./presupposedObjections";

/**
 * The shapes that made the site read as machine-written (2026-12-22, the owner's "fix Claude/ai
 * copywriting tics appwide"; the last one 2026-12-23, "anthropomorphize less often"). Each is fine once. The site had 185 contrast pairs and 284 clauses
 * joined by a semicolon in 74,000 words, so what gives it away is the repetition, and the rule is
 * a ceiling per page, not a ban. The rule and its before-and-after lines are in
 * docs/editorial-guardrails.md ("Machine tics"); tests/repoRules/readerClauseShapes.test.tsx applies this to
 * rendered pages, descriptions, pastes and llms.txt, and tests/repoRules/contentVocabulary.test.ts to
 * `content/` and `public/downloads/`.
 *
 * What no pattern here can see, and a review has to: lists of three where one would do, two
 * matched halves, a closing maxim, and a page where every item has the same skeleton.
 */
type Tic = { kind: string; pattern: RegExp; perSurface: number };

export const TICS: readonly Tic[] = [
  /* "Judge commitments in total, not one line at a time." A required limit is exempt below. */
  { kind: "contrast pair", pattern: /, (?:and |but )?not (?!yet\b|sure\b|all\b)[a-z]|\brather than\b|\binstead of\b|\bnot (?:just|only|merely|simply)\b(?=[^.?!]*\bbut\b)/gi, perSurface: 2 },
  /* "Do X; do Y." Two sentences. A line of figures ("VIX ≥ 20 subtracts up to 20; …") is a list. */
  { kind: "semicolon join", pattern: /^[^\d]*[a-z)’'"”]; [a-z][^\d]*$/g, perSurface: 1 },
  /* "Expand only when… Hire only after…" */
  { kind: '"only when" gate', pattern: /\bonly (?:when|if|while|after|once|until)\b/gi, perSurface: 2 },
  /* The template eleven toolkits shared. */
  { kind: '"when conditions say" template', pattern: /\bwhen conditions say\b[^.]*\bwhen they say\b/gi, perSurface: 0 },
  /* "Those month-ends read Cloudy", "The guidance stands", "the side it left" (2026-12-23). One is
     too many, so the ceiling is zero. A person or a company keeps these verbs. */
  {
    kind: "score, page or week acting like a person",
    pattern:
      /\breads? (?:as )?(?:Sunny|Cloudy|Stormy|Freezing)\b|\b(?:conditions|the guidance) (?:still )?(?:held|holds?|stands?)\b|\bthe (?:scores|readings|signals) (?:say|agree|disagree|want|ask)\b|\bthe (?:site|brief|record|reading) (?:reads|holds|knows|says|thinks|wants|names)\b|\bthe side it left\b|\bchange (?:our|its) mind\b/gi,
    perSurface: 0,
  },
];

/** A limit the reader needs, stated as a contrast: docs/editorial-guardrails.md, "A contrast earns its negative half". */
const REQUIRED_LIMITS =
  /\bnot (?:a |an )?(?:probability|forecast|live|a live|calls we made|guidance we published|investment|financial|advice|counted|yours|a headcount|this week)\b/i;

export const copyTics = (text: string): string[] => {
  const sentences = sentencesIn(text);
  return TICS.flatMap(({ kind, pattern, perSurface }) => {
    const hits = sentences.filter((sentence) => {
      if (kind === "contrast pair" && REQUIRED_LIMITS.test(sentence)) return false;
      return sentence.match(pattern) !== null;
    });
    return hits.length > perSurface ? [`${hits.length} sentences with a ${kind} (at most ${perSurface}):\n    ${hits.join("\n    ")}`] : [];
  });
};
