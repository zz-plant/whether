/**
 * Finds a page that mostly says what another page already says.
 *
 * The answer corpus is checked for near copies when it changes (`lib/answers/nearDuplicate.ts`), by
 * shared runs of words, inside that corpus only. This reads the pages as they are served, across
 * the whole site, and counts a sentence as repeated when the other page has it word for word or in
 * different words, by the distance between their embeddings. Workers AI makes those: a week's run is
 * well under a hundredth of its free daily allowance.
 *
 * Pages filled from one template are left out, because they repeat by design: company pages, weekly
 * briefs, history periods and signal scenarios. So are sentences many pages carry, for the same
 * reason: every answer page prints this week's reading. Each pair is mailed about once, since a person has
 * then decided whether it matters. The caller supplies `serve`, as for `checkWeeklyClaims`.
 */
import { z } from "zod";
import { getWhetherKv, parseStoredJson, type KvNamespace } from "../runtime/kv";
import { getRequestBinding } from "../runtime/requestContext";
import { extractSentences, sentenceTemplate } from "./sentences";

type ServePage = (path: string) => Promise<Response>;
type Embed = (sentences: readonly string[]) => Promise<number[][]>;
type Page = { path: string; sentences: string[] };

const TEMPLATED = ["/companies/", "/brief/", "/history/", "/signals/"];

/** Fewer sentences than this is a form or an index, and shares its few with everything. */
const MIN_SENTENCES = 10;
/**
 * On 2026-12-24 the two closest articles shared 27% of their sentences word for word. A page that
 * shares half with one other page is a copy of it, or was split from it and never finished.
 */
const REPEATED_SHARE = 0.5;
/**
 * A sentence on more pages than this is the site's, not the page's own. The first live run
 * (2026-12-29) counted the week's block on all 26 answers and named 138 pairs. Without such
 * sentences the closest two answers share 41% word for word.
 */
const MOST_PAGES_FOR_OWN_COPY = 3;
/** Where `scripts/near-duplicates.ts --copy` draws the same line, for the same family of model. */
const SAME_MEANING = 0.95;

const MODEL = "@cf/google/embeddinggemma-2";
const EMBED_BATCH = 100;
const CONCURRENCY = 4;

/** Not `ops:repeated-pages`: that list holds the first run's 138 pairs, and would hide a real one among them. */
const KNOWN_KEY = "ops:repeated-pages:own-copy";
const KnownSchema = z.array(z.string());
/** The notice is cut at 600 characters. */
const PAIRS_SHOWN = 3;

const EmbeddingsSchema = z.object({ data: z.array(z.object({ index: z.number(), embedding: z.array(z.number()).min(1) })) });

type AiBinding = { run(model: string, input: { input: readonly string[] }): Promise<unknown> };
const isAiBinding = (value: unknown): value is AiBinding =>
  typeof value === "object" && value !== null && typeof Reflect.get(value, "run") === "function";

/** Runs `work` over `items` a few at a time, keeping their order. */
const inBatches = async <T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> => {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += CONCURRENCY) {
    results.push(...(await Promise.all(items.slice(start, start + CONCURRENCY).map(work))));
  }
  return results;
};

const embedWithWorkersAi: Embed = async (sentences) => {
  const ai = getRequestBinding("AI");
  if (!isAiBinding(ai)) throw new Error("Workers AI is not connected.");
  const batches: string[][] = [];
  for (let start = 0; start < sentences.length; start += EMBED_BATCH) {
    /* The model card's prefix for comparing two passages with each other. */
    batches.push(sentences.slice(start, start + EMBED_BATCH).map((text) => `task: sentence similarity | query: ${text}`));
  }
  const answers = await inBatches(batches, async (input) => {
    const parsed = EmbeddingsSchema.safeParse(await ai.run(MODEL, { input }));
    if (!parsed.success || parsed.data.data.length !== input.length) throw new Error("Workers AI answered in a shape this check does not know.");
    return parsed.data.data.sort((left, right) => left.index - right.index).map(({ embedding }) => embedding);
  });
  return answers.flat();
};

/** What a page says in its own body, one entry per sentence once numbers and months are set aside. */
const readPage = async (serve: ServePage, path: string): Promise<Page | null> => {
  const response = await serve(path);
  /* A redirect or an error has no copy of its own, and other checks watch for both. */
  if (response.status !== 200) return null;
  const html = await response.text();
  const body = /<main\b[\s\S]*<\/main>/i.exec(html)?.[0] ?? html;
  const byTemplate = new Map(extractSentences(body).map((sentence) => [sentenceTemplate(sentence), sentence]));
  return { path, sentences: [...byTemplate.values()] };
};

const toUnit = (vector: readonly number[]): Float32Array => {
  const length = Math.hypot(...vector);
  return Float32Array.from(vector, (value) => (length > 0 ? value / length : 0));
};

/** For each distinct sentence, every page that says it in the same words or in others. */
const pagesSaying = (pages: readonly Page[], sentences: readonly string[], vectors: readonly number[][]): Map<string, Set<string>> => {
  const said = new Map(sentences.map((sentence) => [sentence, new Set<string>()]));
  for (const { path, sentences: own } of pages) for (const sentence of own) said.get(sentenceTemplate(sentence))?.add(path);
  const entries = [...said.values()].map((paths, index) => ({ printedOn: [...paths], paths, unit: toUnit(vectors[index] ?? []) }));
  for (const [index, left] of entries.entries()) {
    for (const right of entries.slice(index + 1)) {
      let score = 0;
      for (let at = 0; at < left.unit.length; at += 1) score += (left.unit[at] ?? 0) * (right.unit[at] ?? 0);
      if (score < SAME_MEANING) continue;
      for (const path of right.printedOn) left.paths.add(path);
      for (const path of left.printedOn) right.paths.add(path);
    }
  }
  return said;
};

type Repeat = { page: string; of: string; share: number };

const findRepeats = (pages: readonly Page[], said: Map<string, Set<string>>): Repeat[] => {
  const repeats: Repeat[] = [];
  for (const { path, sentences } of pages) {
    const own = sentences.map((sentence) => said.get(sentenceTemplate(sentence)) ?? new Set<string>()).filter((on) => on.size <= MOST_PAGES_FOR_OWN_COPY);
    if (own.length < MIN_SENTENCES) continue;
    const shared = new Map<string, number>();
    for (const on of own) for (const other of on) if (other !== path) shared.set(other, (shared.get(other) ?? 0) + 1);
    for (const [of, count] of shared) if (count / own.length >= REPEATED_SHARE) repeats.push({ page: path, of, share: count / own.length });
  }
  return repeats.sort((left, right) => right.share - left.share);
};

const pairKey = ({ page, of }: Repeat) => [page, of].sort().join(" ");

/** Not ok when a page repeats another and the owner has not been told about that pair. */
export const checkRepeatedPages = async ({
  paths,
  serve,
  embed = embedWithWorkersAi,
  kv = getWhetherKv(),
}: {
  paths: readonly string[];
  serve: ServePage;
  embed?: Embed;
  kv?: Pick<KvNamespace, "get" | "put"> | null;
}): Promise<{ ok: boolean; error?: string }> => {
  const own = [...new Set(paths)].filter((path) => !TEMPLATED.some((prefix) => path.startsWith(prefix)));
  const pages = (await inBatches(own, (path) => readPage(serve, path))).filter(
    (page): page is Page => page !== null && page.sentences.length >= MIN_SENTENCES,
  );
  if (pages.length < 2) return { ok: false, error: `Only ${pages.length} of ${own.length} pages could be read, so none were compared.` };

  const sentences = new Map(pages.flatMap((page) => page.sentences.map((sentence) => [sentenceTemplate(sentence), sentence])));
  const vectors = await embed([...sentences.values()]);
  const repeats = findRepeats(pages, pagesSaying(pages, [...sentences.keys()], vectors));

  const known = new Set(parseStoredJson(await kv?.get(KNOWN_KEY), KnownSchema) ?? []);
  /* Two pages that repeat each other are one pair, told from the side that repeats more. */
  const unseen = new Map<string, Repeat>();
  for (const repeat of repeats) {
    const key = pairKey(repeat);
    if (!known.has(key) && !unseen.has(key)) unseen.set(key, repeat);
  }
  if (unseen.size === 0) return { ok: true };
  await kv?.put(KNOWN_KEY, JSON.stringify([...known, ...unseen.keys()]));

  const shown = [...unseen.values()].slice(0, PAIRS_SHOWN).map(({ page, of, share }) => `${Math.round(share * 100)}% of ${page} is also on ${of}`);
  const more = unseen.size - shown.length;
  return {
    ok: false,
    error: `${unseen.size === 1 ? "Two pages say mostly the same thing" : `${unseen.size} pairs of pages say mostly the same thing`}: ${shown.join("; ")}${more > 0 ? `; and ${more} more` : ""}. Merge them, or rewrite one. This won't be sent again for the same pages.`,
  };
};
