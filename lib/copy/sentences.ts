/** Reading a served page as sentences, for the checks that compare what pages say. */

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#x27;": "'", "&nbsp;": " " };

/**
 * Visible sentences in a served page, without the head and the nav chrome every
 * route repeats. Scripts carry the RSC flight payload,
 * which repeats the page as JSON; counting it would judge every sentence twice
 * and a lot of props that are never shown.
 */
export const extractSentences = (html: string): string[] => {
  const text = html
    .replace(/<(head|nav|script|style|svg|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/div|\/td|\/th|\/dt|\/dd)\b[^>]*>/gi, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? " ")
    .replace(/\s+/g, " ")
    // A sentence that already ended before its block closed gains a second stop.
    .replace(/([.!?])(?:\s*\.)+/g, "$1");
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.replace(/^[.\s]+/, "").trim())
    .filter((sentence) => sentence.length >= 30 && sentence.length <= 400 && /[a-z]/i.test(sentence) && sentence.split(" ").length >= 5);
  return [...new Set(sentences)];
};

/**
 * Case, punctuation and list markers aside, the words of a sentence — with the
 * comparators kept. `Pause hiring when runway is < 12 months.` and the same
 * sentence with `>` are opposite instructions, and `+25` / `-25` basis points
 * are opposite moves: the key a repeat is recognized by must distinguish them,
 * or the merge attributes one route's sentence to the other.
 */
export const sentenceKey = (sentence: string) =>
  sentence.toLowerCase().replace(/(<=|>=|[<>+-])/g, " $1 ").replace(/[^a-z0-9<>=+-]+/g, " ").replace(/\s+/g, " ").trim();

const MONTHS = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/g;

/**
 * The words a sentence keeps when its numbers and months are taken out. Two rows of one
 * table ("Freezing — week of Sep 29" and "… Sep 22", or one yield reading per month)
 * share it: they are one template filled twice, which a reader expects of a table, and
 * they would otherwise fill the report.
 */
export const sentenceTemplate = (sentence: string) =>
  sentenceKey(sentence).replace(MONTHS, " ").replace(/\d+/g, " ").replace(/\s+/g, " ").trim();
