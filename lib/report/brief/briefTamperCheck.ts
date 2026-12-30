/**
 * Has a published brief changed since it went out? (2026-12-22)
 *
 * The record lives in the site's public repository, and every change to that file is a dated
 * commit. So the first commit that held a week is a copy of the brief as published, kept
 * somewhere other than this site. The reader's browser fetches that copy from GitHub and the
 * brief this site serves now, and compares them field by field. Nothing is stored for it and
 * no one has to run anything: a new brief can be checked as soon as it is committed.
 *
 * What it cannot show: the repository is the site's own, so a rewritten history would pass.
 * The page says so and offers the record as a file to keep.
 */
const REPOSITORY = "zz-plant/whether";
const RECORD_FILE = "data/published_briefs.json";
const DAY = 86_400_000;
/** The first briefs were committed two days after the date they carry; a later one within minutes. */
const DAYS_AFTER = 21;
const COPIES_TO_OPEN = 6;

export const BRIEF_HISTORY_URL = `https://github.com/${REPOSITORY}/commits/main/${RECORD_FILE}`;

type Fetcher = (url: string) => Promise<Response>;
type StoredRecord = Record<string, unknown>;
export type TamperCheck =
  | { kind: "compared"; parts: number; changed: string[]; corrected: boolean; copyDate: string; copyUrl: string }
  | { kind: "unavailable" };

const isRecord = (value: unknown): value is StoredRecord => typeof value === "object" && value !== null && !Array.isArray(value);

/** Same content, same text, whatever order the keys were written in. An empty field and a missing one are the same. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (!isRecord(value)) return JSON.stringify(value ?? null);
  const keys = Object.keys(value).filter((key) => value[key] !== null && value[key] !== undefined).sort((left, right) => (left < right ? -1 : 1));
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
};

/** The record's fields in a reader's words, for the ones a reader would ask about. */
const FIELD_NAMES: Record<string, string> = {
  actionNow: "the action",
  decisions: "the rules by area",
  evidence: "the evidence",
  flipThreshold: "the line where conditions can change",
  guardrailThreshold: "the pause line",
  headline: "the headline",
  inputs: "the rates it was scored on",
  recordDate: "the data date",
  regime: "the conditions",
  scores: "the scores",
  summary: "the guidance",
  whatChanged: "what changed that week",
};

/** Every field either copy holds, and the ones that differ. A correction is a note added to a record, so it is counted apart. */
export const compareBriefRecords = (first: StoredRecord, now: StoredRecord) => {
  const keys = [...new Set([...Object.keys(first), ...Object.keys(now)])].filter((key) => key !== "correction");
  const changed = keys.filter((key) => canonical(first[key]) !== canonical(now[key]));
  return {
    parts: keys.length,
    changed: changed.map((key) => FIELD_NAMES[key] ?? key),
    corrected: canonical(first.correction) !== canonical(now.correction),
  };
};

const readJson = async (fetcher: Fetcher, url: string): Promise<unknown> => {
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json();
};

/** The commits to the record around a week's publication, oldest first. */
const listCopies = async (fetcher: Fetcher, publishedAt: string) => {
  const published = Date.parse(publishedAt);
  const query = new URLSearchParams({
    path: RECORD_FILE,
    since: new Date(published - DAY).toISOString(),
    until: new Date(published + DAYS_AFTER * DAY).toISOString(),
    per_page: "30",
  });
  const commits = await readJson(fetcher, `https://api.github.com/repos/${REPOSITORY}/commits?${query}`);
  if (!Array.isArray(commits)) return [];
  return commits.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.sha !== "string" || !isRecord(entry.commit) || !isRecord(entry.commit.committer)) return [];
    const { date } = entry.commit.committer;
    return typeof date === "string" ? [{ sha: entry.sha, date }] : [];
  }).reverse();
};

export const checkBriefUnchanged = async (
  { slug, publishedAt }: { slug: string; publishedAt: string },
  fetcher: Fetcher = (url) => fetch(url),
): Promise<TamperCheck> => {
  try {
    const [copies, now] = await Promise.all([listCopies(fetcher, publishedAt), readJson(fetcher, `/brief/${slug}/record.json`)]);
    if (!isRecord(now)) return { kind: "unavailable" };
    for (const copy of copies.slice(0, COPIES_TO_OPEN)) {
      const file = await readJson(fetcher, `https://raw.githubusercontent.com/${REPOSITORY}/${copy.sha}/${RECORD_FILE}`);
      const first = Array.isArray(file) ? file.find((entry: unknown) => isRecord(entry) && entry.slug === slug) : undefined;
      if (!isRecord(first)) continue;
      return { kind: "compared", ...compareBriefRecords(first, now), copyDate: copy.date, copyUrl: `https://github.com/${REPOSITORY}/blob/${copy.sha}/${RECORD_FILE}` };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
};

/** The verdict in one or two sentences. The date is the copy's own. */
export const describeTamperCheck = (check: Extract<TamperCheck, { kind: "compared" }>, copyDay: string): { verdict: string; detail: string } => {
  const { parts, changed, corrected } = check;
  if (changed.length > 0) {
    return {
      verdict: changed.length === 1 ? "One part has changed." : `${changed.length} parts have changed.`,
      detail: `Different from the copy dated ${copyDay}: ${changed.join(", ")}.`,
    };
  }
  return corrected
    ? { verdict: "Nothing was rewritten.", detail: `A correction was added to this brief. The other ${parts} parts match the copy dated ${copyDay}.` }
    : { verdict: "Unchanged.", detail: `All ${parts} parts match the copy dated ${copyDay}.` };
};
