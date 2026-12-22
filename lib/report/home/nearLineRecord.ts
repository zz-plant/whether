/**
 * How often a reading this close to a line where conditions change was followed by a change
 * (2026-12-22): a count of the record's month-ends, never a chance for the week on screen.
 *
 * "Close" is the nearer of the two scores to its own line. The band is the smallest of a few
 * round sizes that holds this week's reading, so the count is of months like this one and the
 * sentence can name it in whole points. The rest of the record is counted the same way beside
 * it, because "19 of 61" says little until a reader sees what other months did.
 */
type RecordMonth = { recordDate: string; regime: string; tightness?: number; riskAppetite?: number };
type Scores = { tightness: number; riskAppetite: number };

const BANDS = [3, 5, 10, 20] as const;
/** Under this many month-ends a band is too thin to count, and the next one is read. */
const FEWEST_MONTHS = 30;
const MONTHS_AFTER = 3;

type Tally = { changed: number; total: number };

export type NearLineRecord = {
  /** How far this week's nearer score is from its line. */
  today: number;
  points: number;
  near: Tally;
  far: Tally;
  /** The year the record starts. */
  since: number;
};

const distance = (scores: Scores, lines: Scores) =>
  Math.min(Math.abs(scores.tightness - lines.tightness), Math.abs(scores.riskAppetite - lines.riskAppetite));

/** Null where the record cannot answer: a reading far from both lines, or too few month-ends as close. */
export const countNearLineMonths = ({
  record,
  scores,
  lines,
}: {
  record: readonly RecordMonth[];
  scores: Scores;
  /** The two lines conditions change at. */
  lines: Scores;
}): NearLineRecord | null => {
  const months = record
    .flatMap(({ recordDate, regime, tightness, riskAppetite }) =>
      typeof tightness === "number" && typeof riskAppetite === "number" ? [{ recordDate, regime, tightness, riskAppetite }] : [])
    .sort((left, right) => left.recordDate.localeCompare(right.recordDate));
  const first = months[0];
  if (!first) return null;
  /* A month counts once the three after it are on the record, so every month had the same time to change. */
  const followed = months.slice(0, -MONTHS_AFTER).map((month, index) => ({
    distance: distance(month, lines),
    changed: months.slice(index + 1, index + 1 + MONTHS_AFTER).some((later) => later.regime !== month.regime),
  }));
  const tally = (entries: typeof followed): Tally => ({ changed: entries.filter((entry) => entry.changed).length, total: entries.length });
  const today = distance(scores, lines);
  for (const points of BANDS) {
    if (today > points) continue;
    const near = tally(followed.filter((entry) => entry.distance <= points));
    if (near.total < FEWEST_MONTHS) continue;
    return { today: Math.round(today), points, near, far: tally(followed.filter((entry) => entry.distance > points)), since: Number(first.recordDate.slice(0, 4)) };
  }
  return null;
};
