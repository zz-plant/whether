/**
 * What moved between two sets of pinned strings, said once each.
 *
 * One edited sentence reaches the share page, the slide, Slack and both emails on four weeks,
 * so the raw JSON diff repeats it dozens of times inside lines thousands of characters long.
 * This pairs each surface's changed lines and groups the pairs that are the same change.
 */
type Pins = Record<string, Record<string, string>>;
export type PinnedChange = { before: string | null; after: string | null; surfaces: string[] };

const CONTEXT = 60;

/** Lines of `from` that `to` does not have, in order; a line printed twice counts twice. */
const linesMissingFrom = (from: string, to: string): string[] => {
  const left = new Map<string, number>();
  for (const line of to.split("\n")) left.set(line, (left.get(line) ?? 0) + 1);
  return from.split("\n").filter((line) => {
    const remaining = left.get(line) ?? 0;
    if (remaining === 0) return true;
    left.set(line, remaining - 1);
    return false;
  });
};

/** Cuts two versions of a line to the part that differs, with a little of what is around it. */
const aroundTheDifference = (before: string, after: string): [string, string] => {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end += 1;
  const cut = (line: string): string => {
    const from = Math.max(0, start - CONTEXT);
    const to = Math.min(line.length, line.length - end + CONTEXT);
    return `${from > 0 ? "…" : ""}${line.slice(from, to)}${to < line.length ? "…" : ""}`;
  };
  return [cut(before), cut(after)];
};

export const pinnedChanges = (before: Pins, after: Pins): PinnedChange[] => {
  const changes = new Map<string, PinnedChange>();
  const record = (from: string | null, to: string | null, surface: string) => {
    const key = JSON.stringify([from, to]);
    const change = changes.get(key) ?? { before: from, after: to, surfaces: [] };
    change.surfaces.push(surface);
    changes.set(key, change);
  };
  for (const week of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const old = before[week] ?? {};
    const now = after[week] ?? {};
    for (const surface of new Set([...Object.keys(old), ...Object.keys(now)])) {
      const name = `${week}: ${surface}`;
      const oldText = old[surface];
      const newText = now[surface];
      if (oldText === newText) continue;
      if (oldText === undefined || newText === undefined) {
        record(oldText === undefined ? null : "(the whole format)", newText === undefined ? null : "(a new format)", name);
        continue;
      }
      const removed = linesMissingFrom(oldText, newText);
      const added = linesMissingFrom(newText, oldText);
      for (let at = 0; at < Math.max(removed.length, added.length); at += 1) {
        const from = removed[at];
        const to = added[at];
        if (from !== undefined && to !== undefined) record(...aroundTheDifference(from, to), name);
        else record(from ?? null, to ?? null, name);
      }
      if (removed.length === 0 && added.length === 0) record("(line order)", "(the same lines in another order)", name);
    }
  }
  return [...changes.values()].sort((a, b) => b.surfaces.length - a.surfaces.length);
};

export const formatPinnedChanges = (changes: readonly PinnedChange[]): string =>
  changes
    .map(({ before, after, surfaces }) => {
      const [first = "", second] = surfaces;
      const more = surfaces.length > 2 ? ` and ${surfaces.length - 2} more` : "";
      return [
        `  ${first}${second === undefined ? "" : `, ${second}`}${more}`,
        ...(before === null ? [] : [`    - ${before}`]),
        ...(after === null ? [] : [`    + ${after}`]),
      ].join("\n");
    })
    .join("\n");
