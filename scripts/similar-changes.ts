/**
 * Finds the past commits whose subjects read most like a task, and the files they changed.
 *
 * One squash-merged commit per change, each with a plain subject, makes `git log` the repo's own
 * set of worked examples: "Draw cash against debt" points at the last chart that was added, and at
 * the files it took. Rare words count for more than common ones, so "runway" decides and "page"
 * does not. Reads local history only; a shallow clone just has fewer examples, and no git, none.
 */
import { execText } from "./exec.ts";
import { meaningfulStems } from "./task-words.ts";

export type SimilarChange = { commit: string; subject: string; files: string[] };

const HISTORY_DEPTH = 1200;
const MAX_FILES = 4;
/** Subjects sharing less than this say the same common word, not the same thing. */
const MIN_SCORE = 5;

type PastChange = SimilarChange & { stems: Set<string> };

const isSource = (file: string) => !/^(tests|docs|data|public|artifacts)\//.test(file) && file.includes("/");

/** `git log --name-only`, one record per commit: the separator, hash, subject, then its files. */
export const parseHistory = (log: string): SimilarChange[] =>
  log
    .split("\u0000")
    .filter(Boolean)
    .map((record) => {
      const [head = "", ...files] = record.split("\n");
      const [commit = "", subject = ""] = head.split("\t");
      return { commit, subject, files: files.filter(Boolean) };
    });

/** The files a reader should open: source before tests, and a folder once instead of eight of its files. */
const summarizeFiles = (files: string[]): string[] => {
  const source = files.filter(isSource);
  const folders = new Map<string, number>();
  for (const file of source) {
    const folder = file.slice(0, file.lastIndexOf("/") + 1);
    folders.set(folder, (folders.get(folder) ?? 0) + 1);
  }
  const named = [...folders]
    .toSorted(([, left], [, right]) => right - left)
    .map(([folder, count]) => (count > 2 ? folder : source.find((file) => file.startsWith(folder) && !file.slice(folder.length).includes("/")) ?? folder));
  return [...new Set(named)].slice(0, MAX_FILES);
};

export const rankSimilarChanges = (task: string, history: SimilarChange[], limit = 3): SimilarChange[] => {
  const wanted = meaningfulStems(task);
  if (wanted.size === 0) return [];
  const past: PastChange[] = history
    .filter((change) => change.files.some(isSource))
    .map((change) => ({ ...change, stems: meaningfulStems(change.subject) }));
  const seenIn = new Map<string, number>();
  for (const { stems } of past) for (const word of stems) seenIn.set(word, (seenIn.get(word) ?? 0) + 1);
  const weight = (word: string) => Math.log((past.length + 1) / (seenIn.get(word) ?? 1));

  return past
    .map((change) => {
      const shared = [...wanted].filter((word) => change.stems.has(word));
      return { change, score: shared.reduce((sum, word) => sum + weight(word), 0) };
    })
    .filter(({ score }) => score >= MIN_SCORE)
    .toSorted((left, right) => right.score - left.score)
    .slice(0, limit)
    .map(({ change: { commit, subject, files } }) => ({ commit, subject, files: summarizeFiles(files) }));
};

/** One read of the log per checkout: a process that routes several tasks asks the same history. */
const histories = new Map<string, SimilarChange[]>();

const readHistory = (repoRoot: string): SimilarChange[] => {
  const known = histories.get(repoRoot);
  if (known) return known;
  let history: SimilarChange[] = [];
  try {
    history = parseHistory(
      execText("git", ["log", "--no-merges", `-n${HISTORY_DEPTH}`, "--format=%x00%h%x09%s", "--name-only"], repoRoot),
    );
  } catch {
    /* No git here: the route goes out without examples. */
  }
  histories.set(repoRoot, history);
  return history;
};

export const findSimilarChanges = (task: string, repoRoot: string): SimilarChange[] =>
  task.trim() ? rankSimilarChanges(task, readHistory(repoRoot)) : [];
