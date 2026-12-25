/** How the task router reads words: one stem per word, and phrases matched word by word. */

// Words a topic phrase carries for grammar, not meaning: "a retry" asks only for "retry".
const PHRASE_STOPWORDS = new Set(["a", "an", "the", "any", "anything", "of", "or", "and", "to", "in", "on", "for", "with", "this", "that", "is", "it"]);

/** Words a commit subject and a request share without being about the same thing. */
const SUBJECT_STOPWORDS = new Set([
  ...PHRASE_STOPWORDS,
  "add", "fix", "feat", "chore", "docs", "refactor", "make", "let", "give", "put", "use", "keep", "stop", "show", "say", "set",
  "one", "two", "three", "each", "every", "all", "when", "what", "how", "why", "where", "who", "from", "by", "at", "as", "its", "your",
  "you", "own", "not", "no", "be", "are", "was", "can", "do", "so", "than", "into", "out", "page", "site", "whether", "same", "new",
]);

export function normalizeText(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Drops plural and -ed/-ing endings, so "streams", "stream" and "streaming" compare equal. */
function stem(word: string): string {
  let stemmed = word;
  if (stemmed.length > 4 && stemmed.endsWith("ies")) stemmed = `${stemmed.slice(0, -3)}y`;
  else if (stemmed.length > 3 && stemmed.endsWith("s") && !stemmed.endsWith("ss")) stemmed = stemmed.slice(0, -1);
  if (stemmed.length > 4 && stemmed.endsWith("ed")) stemmed = stemmed.slice(0, -2);
  else if (stemmed.length > 5 && stemmed.endsWith("ing")) stemmed = stemmed.slice(0, -3);
  if (stemmed.length > 3 && stemmed.endsWith("e")) stemmed = stemmed.slice(0, -1);
  return stemmed;
}

const splitWords = (text: string): string[] => normalizeText(text).split(/[^a-z0-9]+/).filter(Boolean);

/** Every word of a task, stemmed: what a phrase is matched against. */
export const taskStems = (task: string): Set<string> => new Set(splitWords(task).map(stem));

/** The words that say what a subject is about, stemmed. */
export const meaningfulStems = (text: string): Set<string> =>
  new Set(splitWords(text).filter((word) => word.length > 1 && !/^\d+$/.test(word) && !SUBJECT_STOPWORDS.has(word)).map(stem));

/**
 * The word sets a phrase matches, one per alternative. A backticked path is named by its
 * last segment (`lib/runtime/` by "runtime"); a slash between words is a choice
 * ("email/Slack send" is "email send" or "slack send").
 */
function phraseAlternatives(phrase: string): string[][] {
  const trimmed = phrase.trim();
  const codePath = /^`([^`]+)`$/.exec(trimmed);
  if (codePath) {
    const pathText = codePath[1] ?? "";
    const segment = pathText.split("/").filter(Boolean).at(-1) ?? "";
    const name = segment.replace(/\.[a-z]+$/i, "").toLowerCase();
    return name ? [[stem(name)]] : [];
  }

  const words = normalizeText(trimmed).split(/\s+/).filter(Boolean);
  const choiceIndex = words.findIndex((word) => word.includes("/"));
  const choiceWord = choiceIndex === -1 ? undefined : words[choiceIndex];
  const variants = choiceWord === undefined
    ? [words]
    : choiceWord.split("/").filter(Boolean).map((choice) => words.with(choiceIndex, choice));
  return variants
    .map((variant) => splitWords(variant.join(" ")).filter((word) => !PHRASE_STOPWORDS.has(word)).map(stem))
    .filter((required) => required.length > 0);
}

export const phraseMatches = (taskWords: Set<string>, phrase: string): boolean =>
  phraseAlternatives(phrase).some((required) => required.every((word) => taskWords.has(word)));
