#!/usr/bin/env bun
/**
 * Holds the homepage's cognitive load to a budget that only falls.
 *
 * What a reader meets on `/` is a count, and a count only goes one way unless something
 * holds it: every section added a few sentences, a fold, a control, a score restated in
 * its own words, and no single change was the one that made the page heavy. On
 * 2026-11-03 production's main content held about 2,167 words, 310 numbers, 8 `<details>`
 * folds, 11 buttons and 25 inputs, and named "Funding pressure" 59 times and
 * "Risk appetite" 53. The cuts are separate work; this census is what makes them stay cut.
 *
 * It measures the `<main id="main-content">` of the page the route renders offline (the
 * bundled reading served as the live path serves it), so a number here is reproducible
 * and is not production's. It tracks the same shape of page, which is the point: a PR that
 * adds a paragraph moves it by that paragraph, wherever the data stands.
 *
 *   words             whitespace-separated tokens holding a letter or digit
 *   numbers           digit runs, so "12–24" is two and "$2.1M" is two
 *   wordsBeforeAreas  words ahead of the areas section ("What’s on hold?"), i.e. what a
 *                     reader crosses before the first answer about an area
 *   folds             `<details>` elements, open or closed
 *   buttons           `<button>` elements
 *   fields            `<input>`, `<select>` and `<textarea>` elements (a radio is one)
 *   fundingPressure   mentions of "Funding pressure", any case
 *   riskAppetite      mentions of "Risk appetite", any case
 *   jargon            occurrences of the macro and finance terms in JARGON_TERMS below, whole
 *                     words, any case; the table also prints the count per term
 *   hardSentences     sentences above Flesch-Kincaid grade 12 (HARD_SENTENCE_GRADE); the table
 *                     also prints the five hardest
 *   longestSentence   words in the longest sentence; the table also prints it
 *
 * The sentence metrics read the prose: each block (a paragraph, list item, heading, caption,
 * summary, label, table cell) is split on . ! ? into sentences. Chart text, and anything with
 * fewer than five words that hold a letter (a label, "Range 0-1.85", a bare figure), is not a
 * sentence and is skipped. A grade is computed on one sentence at a time, so it is a rough
 * guide: a short sentence of long words ("Weekly operating guidance for startup leaders.")
 * grades high, and the budget holds it where it stands.
 *
 * The baseline below only falls: lowering it is an edit to this file that lands with the
 * cut that earned it, and raising it is a policy change that belongs in its own PR. The
 * count needs the page rendered, which only a test process can do (it stubs the request,
 * the router and the network), so the gate is `tests/homeLoadBudget.test.tsx`, which runs
 * in every suite run. Run this
 * script for the table when that test fails, or after a cut to read the new numbers.
 *
 * Usage:
 *   bun run check:home-load
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

const measureSchema = z.object({
  words: z.number(),
  numbers: z.number(),
  wordsBeforeAreas: z.number(),
  folds: z.number(),
  buttons: z.number(),
  fields: z.number(),
  fundingPressure: z.number(),
  riskAppetite: z.number(),
  jargon: z.number(),
  hardSentences: z.number(),
  longestSentence: z.number(),
});

/** What is read off the page but not budgeted: the per-term jargon counts, the hardest sentences and the longest. */
const detailSchema = z.object({
  jargonTerms: z.record(z.string(), z.number()),
  longestSentence: z.object({ text: z.string(), words: z.number() }).nullable(),
  hardestSentences: z.array(z.object({ text: z.string(), words: z.number(), grade: z.number(), times: z.number() })),
});

const readingSchema = z.object({ measure: measureSchema, detail: detailSchema });

export type HomeLoadMeasure = z.infer<typeof measureSchema>;
export type HomeLoadMetric = keyof HomeLoadMeasure;
export type HomeLoadDetail = z.infer<typeof detailSchema>;
export type HomeLoadReading = z.infer<typeof readingSchema>;

/**
 * The current budget, measured on origin/main on 2026-11-03. Lowering a value is an edit
 * to this file that lands with the work that earned it: set it to what
 * `bun run check:home-load` prints. Raising one is a policy change and belongs in its own PR.
 */
export const HOME_LOAD_BASELINE: HomeLoadMeasure = {
  /* 1435 → 1399, 266 → 226, 323 → 288, 19 → 14 buttons, 34 → 24 pressure mentions,
     37 → 29 appetite mentions, 2 → 0 hard sentences (2026-11-21, the one-page brief):
     the record band folds, the area rows carry their action and line in the brief, and
     the grouped rules below stop reprinting the action and the facts line stops
     reprinting the two scores. The budget only falls; this records the cut. */
  /* 1,399 → 1,345 words and 226 → 207 numbers (2026-11-25): each dot on the conditions
     chart's month trail printed its two scores a third time as an SVG tooltip, beside the
     chart's readout and its "Scores on this chart" table. */
  /* 1,345 → 1,325 words, 207 → 206 numbers and 288 → 285 words before the areas
     (2026-11-25, spoken questions): each heading became the question a reader would ask
     and its first sentence the answer, paid for by the claim that led "What would change
     our mind?" (its answer is the "Conditions change if" sentence it printed below), the
     runway fold's label that restated its summary, and links named "Why this call" and
     "Why conditions are …" (now "Why Sunny?", the heading they open). */
  /* 1,325 → 1,305 words and 21 → 17 fields (2026-11-26, the Monday email under the call):
     one email field on the page, not two. The call's "Email me Mondays →" link became the
     form itself, and the alert section's full form, with its channel and frequency radios,
     moved to /share. */
  /* 1,305 → 1,296 words and 285 → 276 before the areas (2026-12-01): a clear area's row
     names its nearest pause line alone, as the two-line pauses' rows always did. Roadmap's
     glued its qualifier on after a full stop ("Risk appetite < 44. two weekly readings…"). */
  /* 1,296 → 1,331 words, 206 → 227 numbers, 276 → 301 before the areas and 9 → 10 folds
     (2026-12-08, the home page ergonomics pass, PR 1918). A deliberate raise, said here and
     in its PR, for four things the owner asked for by name: each stretch on the "Has this
     happened before?" plot shows its start year (25 words and numbers), the call carries one
     "Before you act:" line with the caveats that sat in the trust card and under the history
     chart, each score bar names its worse and better ends and where the reading sits, and the
     evidence below the areas folds under one "Why Sunny?" every week. The same pass cut
     buttons 15 → 13, fields 17 → 14 (the runway test asks for cash and spend first) and
     jargon 6 → 2 (plain names for the market inputs). */
  /* 1,331 → 1,289 words and 13 → 11 buttons, with 301 → 1,153 before the areas
     (2026-12-08, progressive disclosure and the evidence under the call). A deliberate
     raise of one metric, said here and in its PR, for a layout the owner asked for by
     name: the evidence (what changed, why, what would change it, the record) now sits as
     one block right under the call, ahead of the areas' section, so every word of it
     counts as before the areas. The areas' first answer is still on the first screen, in
     the brief's five rows above the evidence. The same pass cut words and buttons: each
     signal row says what it measures in one line instead of a fold and a tap-to-define
     term, and the rules line opens the stage and runway in place. */
  /* 1,281 → 1,347 words, 224 → 261 numbers and 1,145 → 1,204 before the areas, with
     14 → 9 buttons (2026-12-22, act and check). A deliberate raise, said here and in its
     PR, for one thing the owner asked for by name: that a reader can check the site. Under
     each of the two scores the card now prints the rate it starts from, its date, the
     arithmetic and a link to the public series: about 33 words, counted twice because the
     card draws the scores once for a phone and once from `md` up. The same pass took the
     five area switches out of the section below, since a brief row opens where it is. */
  /* 1,347 → 1,326 words, 1,204 → 1,183 before the areas and 18 → 17 pressure mentions
     (2026-12-22, lines from today's score): each area row prints its line beside the score now,
     paid for by the figures' captions that said the same lines again, the strip's cells the
     card's "Before you act" already says, and the chart title's second copy of the reading. */
  /* 1,326 → 1,323 words, 261 → 239 numbers and 1,183 → 1,180 before the areas (2026-12-22, the
     full sky): the two scores moved to the foot of the sky, and a phone's own copy of their
     figures, printed beside the wide screen's in every page and hidden by width, is gone. */
  /* 14 → 16 fields (2026-12-22, the weather map). A deliberate raise, said here and in its PR,
     for one thing the owner asked for by name: pulling either score to see what would pause and
     what would restart. Each score's slider is the keyboard's and a screen reader's way to move
     the point. The map replaced the folded chart, which with the full
     sky before it cut 1,323 → 1,254 words, 239 → 190 numbers and 9 → 8 folds. */
  /* 1,254 → 1,288 words, 1,111 → 1,145 before the areas, 16 → 17 fields and 9 → 12 buttons
     (2026-12-22, the decision box). A deliberate raise, said here and in its PR, for two things
     the owner asked for by name: a box that answers a typed decision from the week's rules (one
     field, one button, its line and three examples) and a press on either score that shows how it
     is worked out (two buttons, and no words until pressed). */
  /* 1,288 → 1,291 words, 1,145 → 1,148 before the areas and 12 → 13 buttons (2026-12-22, the
     source of every number). A deliberate raise, said here and in its PR, for one thing the
     owner asked for by name: "Every number's source" opens a list of each figure on the page
     with where it came from and when. Pointing at a figure prints nothing until it is pointed at. */
  /* 1,291 → 1,294 words, 1,148 → 1,151 before the areas, 190 → 191 numbers and 17 → 18 fields
     (2026-12-22, the drag back to 1990): one slider at the foot of the sky and the names of its
     two ends, "1990" and "This week". What it shows is drawn only once a reader drags it. A raise,
     and the owner asked for the slider. */
  /* 1,294 → 1,243 words and 191 → 189 numbers (2026-12-23, each area and score once): the
     map stopped listing the five areas and printing both scores again, "What's on hold?" and
     the second email ask went, and the scores' ladders moved into "Why Sunny?".
     1,151 → 64 before the areas is mostly a move of the anchor: `#what-it-changes` is the
     brief's own five rows now, not a section below the evidence that named them again. */
  /* 1,243 → 1,207 words, 8 → 7 folds, 13 → 10 buttons and 18 → 16 fields (2026-12-23, one
     decision test): the second test, with its three example companies and two cash fields,
     went. The box asks for cash only once there is a decision to size. */
  words: 1207,
  numbers: 189,
  wordsBeforeAreas: 64,
  folds: 7,
  /* 8 → 11 (2026-11-03): three tap-to-define terms on the card (funding pressure, risk
     appetite, room before a change). A deliberate raise, said here and in its PR.
     11 → 16 with fields 26 → 21 (2026-11-03): the five area choices were radios and are
     the area names in the grouped rules now, which open as buttons. The same five
     controls, counted under another tag; the two move together, never one alone. */
  /* 16 → 19 (2026-11-08): three quick-copy pills on the brief's action row
     (1-line standup, 3-bullet exec summary, card as image), so a founder can
     paste the artifact in under 10 seconds. Same three controls the brief's
     transmission loop asks for; justified raise, said here.
     19 → 14 (2026-11-21): the five area-name buttons moved inside the picker's closed
     disclosure; the area rows above are links, not buttons.
     → 15 buttons and 9 → 6 jargon terms (2026-11-25, merging the drawings and controls of
     feature log §1.1.108–109): the conditions chart's "Copy link" is one button, and its rate
     labels replaced three jargon terms in the "In interest-rate terms" fold.
     11 → 14 (2026-12-13): three company presets (Seed, Series A, Series B+) under the runway
     test, so a founder can try a hire or spend against representative numbers in one click.
     Real buttons rather than the anchors a first pass used: an anchor to a made-up #id is a
     link to nowhere, and the landmark audit rejects it. Deliberate raise, said here and in
     its PR; the same pass cut words 1,289 → 1,281, numbers 227 → 224 and folds 10 → 9. */
  buttons: 10,
  fields: 16,
  /* 24 → 18 and 29 → 23 (2026-11-25, distill): lowered to the measure, with the cut
     that stopped the score figures restating the hiring row's restart. */
  fundingPressure: 11,
  riskAppetite: 17,
  jargon: 2,
  hardSentences: 0,
  longestSentence: 22,
};

/** The test writes its reading to the path in this variable when it is set; the CLI reads it back. */
export const HOME_LOAD_OUT_ENV = "WHETHER_HOME_LOAD_OUT";

/** A sentence above this Flesch-Kincaid grade is hard. Twelve is the last year of school. */
const HARD_SENTENCE_GRADE = 12;

/** A block of text is a sentence only when it holds this many words with a letter in them; shorter is a label or a figure. */
const MIN_SENTENCE_WORDS = 5;

/** How many of the hardest sentences the table prints. */
const HARDEST_SHOWN = 5;

const METRIC_LABELS: Record<HomeLoadMetric, string> = {
  words: "Words in main",
  numbers: "Numbers in main",
  wordsBeforeAreas: "Words before the areas",
  folds: "<details> folds",
  buttons: "<button>s",
  fields: "<input>/<select> fields",
  fundingPressure: "\"Funding pressure\" mentions",
  riskAppetite: "\"Risk appetite\" mentions",
  jargon: "Jargon terms",
  hardSentences: `Sentences above grade ${HARD_SENTENCE_GRADE}`,
  longestSentence: "Longest sentence (words)",
};

/** How to lower a metric whose cut is not obvious from its name. The older metrics are counts of things to delete. */
const METRIC_FIXES: Partial<Record<HomeLoadMetric, string>> = {
  jargon: "say the plain thing in place of the term, or move the term to the page that defines it. `bun run check:home-load` counts each term.",
  hardSentences: "split the sentence, or swap its long words for short ones. `bun run check:home-load` prints the five hardest.",
  longestSentence: "split the longest sentence at its first \"and\", \"but\", \"so\" or semicolon. `bun run check:home-load` prints it.",
};

const METRIC_ORDER: readonly HomeLoadMetric[] = [
  "words",
  "wordsBeforeAreas",
  "numbers",
  "folds",
  "buttons",
  "fields",
  "fundingPressure",
  "riskAppetite",
  "jargon",
  "hardSentences",
  "longestSentence",
];

const TEST_PATH = "tests/homeLoadBudget.test.tsx";

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body: string) => {
    if (body.startsWith("#")) {
      const code = body.at(1)?.toLowerCase() === "x" ? Number.parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });

/** Markup a reader never meets: scripts, styles and comments. */
const withoutHiddenMarkup = (html: string): string =>
  html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, "");

/** What a reader would read: tags as breaks, entities decoded, whitespace collapsed. */
const visibleText = (html: string): string =>
  decodeEntities(withoutHiddenMarkup(html).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** The tokens of a text that hold a letter or a digit: a bare arrow or dot is not a word. */
const wordsOf = (text: string): string[] => text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token));

const countWords = (text: string): number => wordsOf(text).length;

const countMatches = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0;

const countOccurrences = (text: string, phrase: string): number => {
  const haystack = text.toLowerCase();
  const needle = phrase.toLowerCase();
  let count = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) count += 1;
  return count;
};

type JargonTerm = { label: string; pattern: string };

/**
 * Macro and finance terms a reader without a macro background will not know, each a label
 * and the regex source that finds it. A term matches whole words, any case. The total is
 * every occurrence, so a longer term claims its words before a shorter one inside it is
 * looked for: "yield curve" is one occurrence, not also a "yield". A word that is also
 * plain English ("spread", "inverted") over-counts; the budget is a ratchet on the count,
 * not a verdict on each hit. Add a term here with its reason; removing one lowers the
 * count without a cut, so a removal needs a reason too.
 */
const JARGON_TERMS: readonly JargonTerm[] = [
  { label: "Treasury", pattern: "treasur(?:y|ies)" }, // a lay reader hears a government department, not the bond market
  { label: "T-bill", pattern: "t[-\u2010\u2011]bills?" }, // market shorthand for short-term government debt
  { label: "bill rate", pattern: "bill rates?" }, // the T-bill yield, named for the instrument and not for what it signals
  { label: "yield", pattern: "yields?" }, // a bond's return, which is also the market's borrowing cost
  { label: "yield curve", pattern: "yield curves?" }, // yields laid out by maturity, which only means something once "yield" does
  { label: "10Y", pattern: "10y" }, // the ten-year yield, as a ticker
  { label: "2Y", pattern: "2y" }, // the two-year yield, as a ticker
  { label: "10Y−2Y", pattern: "10y\\s?[−–-]\\s?2y" }, // the curve's slope as one symbol, spelled with a minus, a hyphen or an en dash
  { label: "spread", pattern: "spreads?" }, // the gap between two rates, without saying between which
  { label: "credit spread", pattern: "credit spreads?" }, // the extra a riskier borrower pays; it assumes the baseline is known
  { label: "high-yield", pattern: "high[-\u2010\u2011\\s]yield" }, // the polite name for junk bonds
  { label: "basis point(s)", pattern: "basis points?" }, // a hundredth of a percentage point, a unit finance uses and few others do
  { label: "percentage point(s)", pattern: "percentage points?" }, // a change in a rate, which readers confuse with a percent change
  { label: "VIX", pattern: "vix" }, // the stock market's fear gauge, known by its ticker
  { label: "FRED", pattern: "fred" }, // the St. Louis Fed's data service, known by its acronym
  { label: "inverted/inversion", pattern: "inverted|inversion" }, // short rates above long rates, said as a shape
  { label: "base rate", pattern: "base rates?" }, // a baseline frequency to a statistician and a central bank's rate to a banker
  { label: "policy rate", pattern: "policy rates?" }, // the central bank's rate, under its own name
  { label: "hysteresis", pattern: "hysteresis" }, // an effect that outlasts its cause
];

const JARGON_LONGEST_FIRST = [...JARGON_TERMS]
  .sort((a, b) => b.label.length - a.label.length)
  .map(({ label, pattern }) => ({ label, regex: new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "giu") }));

/** Occurrences of each term in `text`, keyed by label in the order of JARGON_TERMS; a longer term claims its words first. */
const countJargon = (text: string): Record<string, number> => {
  const found = new Map<string, number>();
  let unclaimed = text;
  for (const { label, regex } of JARGON_LONGEST_FIRST) {
    let hits = 0;
    unclaimed = unclaimed.replace(regex, () => {
      hits += 1;
      return " ";
    });
    found.set(label, hits);
  }
  return Object.fromEntries(JARGON_TERMS.map(({ label }) => [label, found.get(label) ?? 0]));
};

/**
 * Syllables in one run of a word, by the usual heuristic: each group of vowels (y counts)
 * is one, less a silent final "e", "ed" or "es" and a leading "y"; a word of three letters
 * or fewer is one. A number counts as one syllable however it is read aloud, so a figure
 * adds a word to a sentence and a little to its grade, never a long word's worth.
 */
const syllablesInPart = (part: string): number => {
  const letters = part.toLowerCase().replace(/[^a-z]/g, "");
  if (letters === "") return /\p{N}/u.test(part) ? 1 : 0;
  if (letters.length <= 3) return 1;
  const stem = letters.replace(/(?:[^laeiouytd]ed|[^laeiouysxzcg]es|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, stem.match(/[aeiouy]+/g)?.length ?? 0);
};

/** Syllables in a word; a compound is counted by its parts, so "year-over-year" is four and "T-bill" two. */
export const countSyllables = (word: string): number =>
  word.split(/[-\u2010\u2011–—−/]+/).reduce((total, part) => total + syllablesInPart(part), 0);

/**
 * The Flesch-Kincaid grade of one sentence: 0.39 x words + 11.8 x syllables per word - 15.59.
 * With a single sentence the first term is just its length in words, so a long sentence of
 * short words and a short one of long words can land on the same grade.
 */
export const fleschKincaidGrade = (sentence: string): number => {
  const words = wordsOf(sentence);
  if (words.length === 0) return 0;
  const syllables = words.reduce((total, word) => total + countSyllables(word), 0);
  return 0.39 * words.length + 11.8 * (syllables / words.length) - 15.59;
};

/** A full stop after one of these does not end the sentence, even when a capital follows. */
const ABBREVIATION_END = /(?:^|[\s(])(?:e\.g|i\.e|vs|approx|u\.s|inc|pts|mo|yr)\.$/i;

/** What a sentence can begin with: a capital, a digit, an opening quote or bracket, a currency sign. */
const SENTENCE_START = /^[\p{Lu}\p{N}"'“‘([$]/u;

/**
 * Splits one block of text into sentences at . ! and ?, with closing quotes and brackets
 * kept on the sentence they close. It does not split inside a number ("0.22"), before a
 * lowercase word ("e.g. spreads") or after a known abbreviation ("pts."). A block with
 * no end mark is one sentence, which is how a heading or a list item reads.
 */
export const splitSentences = (block: string): string[] => {
  const text = block.replace(/\s+/g, " ").trim();
  const sentences: string[] = [];
  let start = 0;
  for (const found of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)/g)) {
    const end = found.index + found[0].length;
    const next = text.slice(end).trimStart();
    if (next !== "" && !SENTENCE_START.test(next)) continue;
    if (ABBREVIATION_END.test(text.slice(start, end))) continue;
    sentences.push(text.slice(start, end).trim());
    start = end;
  }
  sentences.push(text.slice(start).trim());
  return sentences.filter((sentence) => sentence !== "");
};

/** Tags that end one block of text and begin another; every other tag runs on inside its sentence. */
const BLOCK_TAGS =
  /<\/?(?:address|article|aside|blockquote|body|br|button|caption|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|label|legend|li|main|nav|ol|option|p|pre|section|select|summary|table|tbody|td|textarea|tfoot|th|thead|tr|ul)\b[^>]*>/gi;

const BLOCK_BREAK = "\u0001";

/** Drops every `<svg>`, the icons nested inside a chart's own svg included: innermost first, until none is left. */
const withoutSvg = (markup: string): string => {
  const stripped = markup.replace(/<svg\b(?:(?!<svg\b)[\s\S])*?<\/svg>/gi, " ");
  return stripped === markup ? markup : withoutSvg(stripped);
};

/**
 * The page's prose, one string per block. A chart's text is its axis and is dropped. A
 * table cell is a block of its own, so a row of values never runs together into one long
 * sentence; a cell of figures or a short value then falls under MIN_SENTENCE_WORDS, and a
 * cell that holds a sentence (the area actions are cells) is read as one. A middle dot,
 * this site's separator between items, ends a block. Inline tags join their text to the
 * words around them, except where one element ends and the next begins with nothing between
 * them (`</span><span>`): inline text needs a space there, so two elements that touch are
 * laid out as separate boxes, like a name and its description, and each is its own block.
 */
const proseBlocks = (markup: string): string[] =>
  withoutSvg(withoutHiddenMarkup(markup))
    .replace(/(<\/[a-z][^>]*>)(?=<[a-z])/gi, `$1${BLOCK_BREAK}`)
    .replace(BLOCK_TAGS, BLOCK_BREAK)
    .replace(/<[^>]*>/g, " ")
    .split(BLOCK_BREAK)
    .flatMap((block) => decodeEntities(block).split("·"))
    .map((block) =>
      block
        .replace(/\s+/g, " ")
        .replace(/ ([.,;:!?%)\]])/g, "$1")
        .replace(/([($[]) /g, "$1")
        .trim(),
    )
    .filter((block) => block !== "");

type ReadSentence = { text: string; words: number; grade: number };

/** The sentences in the markup: blocks split at sentence ends, less anything with fewer than MIN_SENTENCE_WORDS words that hold a letter. */
const readSentences = (markup: string): ReadSentence[] =>
  proseBlocks(markup)
    .flatMap(splitSentences)
    .flatMap((text) => {
      const words = wordsOf(text);
      if (words.filter((word) => /\p{L}/u.test(word)).length < MIN_SENTENCE_WORDS) return [];
      return [{ text, words: words.length, grade: fleschKincaidGrade(text) }];
    });

/** The HARDEST_SHOWN hardest distinct sentences, hardest first; a sentence the page says more than once is listed once with how many times. */
const hardestSentences = (sentences: readonly ReadSentence[]): HomeLoadDetail["hardestSentences"] => {
  const times = new Map<string, number>();
  for (const { text } of sentences) times.set(text, (times.get(text) ?? 0) + 1);
  return sentences
    .filter(({ text }, at) => sentences.findIndex((other) => other.text === text) === at)
    .sort((a, b) => b.grade - a.grade || b.words - a.words)
    .slice(0, HARDEST_SHOWN)
    .map(({ text, words, grade }) => ({ text, words, grade: Math.round(grade * 10) / 10, times: times.get(text) ?? 1 }));
};

/** The sentence with the most words; the first on the page when two tie. */
const longestSentence = (sentences: readonly ReadSentence[]): HomeLoadDetail["longestSentence"] => {
  const longest = sentences.reduce<ReadSentence | null>((best, next) => (best === null || next.words > best.words ? next : best), null);
  return longest === null ? null : { text: longest.text, words: longest.words };
};

const MAIN_OPEN = /<main\b[^>]*\bid="main-content"[^>]*>/;

/**
 * Reads the homepage's `<main id="main-content">`: the budgeted measure, and the per-term
 * jargon counts and hardest sentences that say where to cut. `areasSectionId` is the id of
 * the section that opens the area answers. Throws when either is missing: a page that lost
 * its main, or whose section was renamed, would otherwise measure zero and pass every
 * ratchet it is held to.
 */
export const readHomeLoad = (html: string, areasSectionId: string): HomeLoadReading => {
  const open = MAIN_OPEN.exec(html);
  const closeAt = html.indexOf("</main>", open?.index ?? 0);
  if (open === null || closeAt === -1) {
    throw new Error("[home-load] the rendered page has no <main id=\"main-content\">; there is nothing to measure.");
  }
  const main = html.slice(open.index, closeAt);

  const areasAt = main.search(new RegExp(`\\sid="${areasSectionId}"`));
  if (areasAt === -1) {
    throw new Error(`[home-load] <main> has no element with id="${areasSectionId}"; the areas section was renamed or removed.`);
  }
  const markup = withoutHiddenMarkup(main);
  const text = visibleText(main);
  const jargonTerms = countJargon(text);
  const sentences = readSentences(main);
  const hardest = hardestSentences(sentences);

  return {
    measure: {
      words: countWords(text),
      numbers: countMatches(text, /\d+(?:[.,]\d+)*/g),
      wordsBeforeAreas: countWords(visibleText(main.slice(0, main.lastIndexOf("<", areasAt)))),
      folds: countMatches(markup, /<details[\s>]/gi),
      buttons: countMatches(markup, /<button[\s>]/gi),
      fields: countMatches(markup, /<(?:input|select|textarea)[\s>/]/gi),
      fundingPressure: countOccurrences(text, "Funding pressure"),
      riskAppetite: countOccurrences(text, "Risk appetite"),
      jargon: Object.values(jargonTerms).reduce((total, hits) => total + hits, 0),
      hardSentences: sentences.filter(({ grade }) => grade > HARD_SENTENCE_GRADE).length,
      longestSentence: longestSentence(sentences)?.words ?? 0,
    },
    detail: {
      jargonTerms,
      longestSentence: longestSentence(sentences),
      hardestSentences: hardest,
    },
  };
};

/** The budgeted measure alone. */
export const measureHomeLoad = (html: string, areasSectionId: string): HomeLoadMeasure => readHomeLoad(html, areasSectionId).measure;

export type HomeLoadBreach = { metric: HomeLoadMetric; measured: number; baseline: number };

/** The metrics above their budget. Equal passes; so does lower, which is a cut waiting to be written down. */
export const findBudgetBreaches = (measured: HomeLoadMeasure, baseline: HomeLoadMeasure): HomeLoadBreach[] =>
  METRIC_ORDER.filter((metric) => measured[metric] > baseline[metric]).map((metric) => ({
    metric,
    measured: measured[metric],
    baseline: baseline[metric],
  }));

const count = (value: number): string => value.toLocaleString("en-US");

/** The failure text: which metric, the value, the budget, and the one way down. */
export const describeBreaches = (breaches: readonly HomeLoadBreach[]): string =>
  [
    "[home-load] The homepage is heavier than its budget:",
    ...breaches.map(
      ({ metric, measured, baseline }) =>
        `  ${METRIC_LABELS[metric]}: ${count(measured)}, budget ${count(baseline)} (+${count(measured - baseline)})`,
    ),
    ...breaches.flatMap(({ metric }) => {
      const fix = METRIC_FIXES[metric];
      return fix === undefined ? [] : [`  To lower "${METRIC_LABELS[metric]}": ${fix}`];
    }),
    "The budget only falls. Cut the page back to it, or move the weight to a page that is meant to hold it; do not raise HOME_LOAD_BASELINE to make this pass.",
    "When a change cuts a metric, `bun run check:home-load` prints the new value: set that metric in HOME_LOAD_BASELINE (scripts/check-home-load.ts) to it, in the same PR, lower only.",
  ].join("\n");

/** The measured table, with the room each metric has left or the cut it is waiting to record. */
export const formatHomeLoadTable = (measured: HomeLoadMeasure, baseline: HomeLoadMeasure): string => {
  const rows = METRIC_ORDER.map((metric) => {
    const value = measured[metric];
    const budget = baseline[metric];
    const status =
      value > budget
        ? `OVER by ${count(value - budget)}`
        : value < budget
          ? `lower the budget to ${count(value)}`
          : "at budget";
    return [METRIC_LABELS[metric], count(value), count(budget), status];
  });
  const header = ["Metric", "Measured", "Budget", "Status"];
  const widths = header.map((cell, column) => Math.max(cell.length, ...rows.map((row) => row[column]?.length ?? 0)));
  const line = (cells: readonly string[]) =>
    cells
      .map((cell, column) => (column === 0 || column === 3 ? cell.padEnd(widths[column] ?? 0) : cell.padStart(widths[column] ?? 0)))
      .join("  ")
      .trimEnd();
  return [line(header), ...rows.map(line)].join("\n");
};

/** The jargon count per term, most-used first with the absent terms on one line, then the hardest sentences. */
export const formatHomeLoadDetail = (detail: HomeLoadDetail): string => {
  const terms = Object.entries(detail.jargonTerms);
  const used = terms.filter(([, hits]) => hits > 0).sort(([, a], [, b]) => b - a);
  const unused = terms.filter(([, hits]) => hits === 0).map(([label]) => label);
  return [
    "Jargon by term (JARGON_TERMS, scripts/check-home-load.ts):",
    ...(used.length > 0 ? used.map(([label, hits]) => `  ${label}: ${count(hits)}`) : ["  none"]),
    ...(unused.length > 0 ? [`  not on the page: ${unused.join(", ")}`] : []),
    "",
    `The ${detail.hardestSentences.length} hardest sentences (Flesch-Kincaid grade, words):`,
    ...detail.hardestSentences.map(
      ({ text, words, grade, times }, at) => `  ${at + 1}. grade ${grade.toFixed(1)}, ${count(words)} words${times > 1 ? `, said ${times} times` : ""}: ${text}`,
    ),
    ...(detail.longestSentence === null ? [] : ["", `The longest sentence (${count(detail.longestSentence.words)} words): ${detail.longestSentence.text}`]),
  ].join("\n");
};

const readReading = (path: string): HomeLoadReading | null =>
  existsSync(path) ? readingSchema.parse(JSON.parse(readFileSync(path, "utf8"))) : null;

/** Runs the census test, prints the table, and returns the exit code. */
const main = (): number => {
  const scratch = mkdtempSync(join(tmpdir(), "whether-home-load-"));
  const outPath = join(scratch, "measure.json");
  try {
    const run = spawnSync(process.execPath, ["scripts/run-tests.ts", TEST_PATH], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, [HOME_LOAD_OUT_ENV]: outPath },
    });
    const reading = readReading(outPath);
    const breaches = reading === null ? [] : findBudgetBreaches(reading.measure, HOME_LOAD_BASELINE);

    if (reading === null || (run.status !== 0 && breaches.length === 0)) {
      process.stdout.write(`${run.stdout ?? ""}${run.stderr ?? ""}`);
      process.stdout.write(`[home-load] ${TEST_PATH} failed without a measurement to trust.\n`);
      return 1;
    }

    process.stdout.write("[home-load] offline render of /, the page's <main>, against the budget in scripts/check-home-load.ts\n");
    process.stdout.write(`${formatHomeLoadTable(reading.measure, HOME_LOAD_BASELINE)}\n\n${formatHomeLoadDetail(reading.detail)}\n`);
    if (breaches.length === 0) return 0;
    process.stdout.write(`${describeBreaches(breaches)}\n`);
    return 1;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
};

if (import.meta.main) {
  process.exitCode = main();
}
