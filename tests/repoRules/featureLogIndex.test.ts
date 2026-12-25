import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "bun:test";

/*
 * Section 1 of the feature log is one file per area of the site, and about 200 comments, tests
 * and docs cite its entries as "01-product-surfaces.md §1.1.88". The index is what makes those
 * citations resolve, so every entry has exactly one row in it, and a number names one entry.
 */

const LOG = path.join(import.meta.dirname, "../../docs/decisions/feature-log");
const INDEX = "01-product-surfaces.md";
const AREAS = "01-product-surfaces";

/** Already used twice before the split. Do not renumber them: other files cite both. */
const KNOWN_REPEATED_NUMBERS = ["1.1.73"];
/** Numbers no entry in the area files carries. §1.1.74 is in 09-vocabulary-and-trust-state.md. */
const KNOWN_MISSING_NUMBERS = ["1.1.74"];

type Entry = { file: string; heading: string; number: string | null };

const read = (file: string): string => readFileSync(path.join(LOG, file), "utf8");
const markdownIn = (directory: string): string[] =>
  readdirSync(path.join(LOG, directory))
    .filter((file) => file.endsWith(".md"))
    .toSorted();

const entriesIn = (file: string): Entry[] =>
  [...read(file).matchAll(/^### (.+)$/gm)].map((match) => {
    const heading = (match[1] ?? "").trim();
    return { file, heading, number: /^(\d+(?:\.\w+)+(?:-r)?) /.exec(heading)?.[1] ?? null };
  });

/** The anchor GitHub gives a heading. */
const anchorFor = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\s-]/gu, "")
    .replace(/\s/g, "-");

/** The one row an entry has in the index: `| number | [title](file#heading) | date |`. */
const rowFor = ({ file, heading, number }: Entry): string => {
  const titled = number === null ? heading : heading.slice(number.length + 1);
  const dated = /^(.*?)\s*\(([^()]*\d{4}-\d{2}-\d{2}[^()]*)\)$/.exec(titled);
  const title = dated?.[1] ?? titled;
  const date = /\d{4}-\d{2}-\d{2}/.exec(dated?.[2] ?? "")?.[0] ?? "—";
  return `| ${number ?? "—"} | [${title}](${file}#${anchorFor(heading)}) | ${date} |`;
};

const repeated = (values: string[]): string[] => [
  ...new Set(values.filter((value, position) => values.indexOf(value) !== position)),
];

describe("the feature log's index of product-surface entries", () => {
  const areaFiles = markdownIn(AREAS).map((file) => `${AREAS}/${file}`);
  const entries = areaFiles.flatMap(entriesIn);
  const rows = read(INDEX)
    .split("\n")
    .filter((line) => line.startsWith("| ") && line.includes(".md#"));

  it("has one row for every entry, and no row without one", () => {
    const expected = entries.map(rowFor);
    assert.ok(entries.length >= 165, `read ${entries.length} entries`);
    assert.deepEqual(repeated(expected), [], "Two entries in one file have the same heading.");
    assert.deepEqual(repeated(rows), [], `Remove the repeated row from ${INDEX}.`);
    assert.deepEqual(
      expected.filter((row) => !rows.includes(row)),
      [],
      `Add these rows to the end of the table in ${INDEX}, or correct the ones already there.`,
    );
    assert.deepEqual(
      rows.filter((row) => !expected.includes(row)),
      [],
      `These rows in ${INDEX} name a file or heading that does not exist.`,
    );
  });

  it("lists each area file's entries in the order the file has them", () => {
    for (const file of areaFiles) {
      assert.deepEqual(
        rows.filter((row) => row.includes(`](${file}#`)),
        entriesIn(file).map(rowFor),
        file,
      );
    }
  });

  it("names every area file above the table", () => {
    const index = read(INDEX);
    assert.deepEqual(
      areaFiles.filter((file) => !index.includes(`](${file}) |`)),
      [],
    );
  });

  it("gives each entry in the log its own number, and skips none", () => {
    const wholeLog = [...entries, ...markdownIn(".").flatMap(entriesIn)];
    const numbers = wholeLog.flatMap(({ number }) => (number === null ? [] : [number]));
    assert.deepEqual(repeated(numbers), KNOWN_REPEATED_NUMBERS, "Take the next free number.");

    const used = new Set(entries.map(({ number }) => number));
    const last = Math.max(...entries.map(({ number }) => Number(/^1\.1\.(\d+)$/.exec(number ?? "")?.[1] ?? 0)));
    const missing = Array.from({ length: last }, (_, position) => `1.1.${position + 1}`).filter(
      (number) => !used.has(number),
    );
    assert.deepEqual(missing, KNOWN_MISSING_NUMBERS);
  });
});
