/**
 * A minimal reader for the cells of one worksheet in an .xlsx file.
 *
 * The premise-test generator reads the PitchBook-NVCA Venture Monitor's
 * summary spreadsheets, which are ordinary Office Open XML workbooks. Only
 * values are read: no formulas are evaluated, no macros exist in the format,
 * and nothing in the file is executed. A workbook is a zip archive of XML parts,
 * so this inflates the parts it needs (`lib/zipArchive.ts`) and takes cell values
 * from the XML with patterns, which is enough for the flat value tables these
 * files hold.
 */
import { readZipDirectory, readZipPart } from "./zipArchive";

const XML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const decodeXml = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith("#")) {
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
    }
    return XML_ENTITIES[entity.toLowerCase()] ?? whole;
  });

const attribute = (tag: string, name: string): string | null => {
  const match = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  const value = match?.[1];
  return value === undefined ? null : decodeXml(value);
};

const textRuns = (xml: string): string =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((match) => decodeXml(match[1] ?? "")).join("");

/** Column letters to a 1-based column number: A is 1, Z is 26, AA is 27. */
const columnNumber = (letters: string): number => {
  let total = 0;
  for (let index = 0; index < letters.length; index += 1) {
    total = total * 26 + (letters.charCodeAt(index) - 64);
  }
  return total;
};

/** One worksheet's values: row number to column number to the cell's text. */
export type SheetGrid = Map<number, Map<number, string>>;

export type Workbook = {
  sheetNames: string[];
  readSheet: (name: string) => SheetGrid;
  /** `dcterms:modified` from the package properties: when the file was last saved. */
  savedAt: string | null;
};

export const readWorkbook = (bytes: Buffer): Workbook => {
  const entries = readZipDirectory(bytes);
  const part = (name: string): string => {
    const xml = readZipPart(bytes, entries, name);
    if (xml === null) {
      throw new Error(`Workbook part ${name} is missing.`);
    }
    return xml;
  };

  const sharedStringsXml = readZipPart(bytes, entries, "xl/sharedStrings.xml") ?? "";
  const sharedStrings = [...sharedStringsXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => textRuns(match[1] ?? ""));

  const relationships = new Map<string, string>();
  for (const match of part("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attribute(match[0], "Id");
    const target = attribute(match[0], "Target");
    if (id && target) {
      const path = target.replace(/^\/+/, "");
      relationships.set(id, path.startsWith("xl/") ? path : `xl/${path}`);
    }
  }

  const sheets = new Map<string, string>();
  for (const match of part("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)) {
    const name = attribute(match[0], "name");
    const relationshipId = attribute(match[0], "r:id");
    const path = relationshipId ? relationships.get(relationshipId) : undefined;
    if (name && path) {
      sheets.set(name, path);
    }
  }

  const core = readZipPart(bytes, entries, "docProps/core.xml") ?? "";
  const modified = /<dcterms:modified[^>]*>([^<]*)<\/dcterms:modified>/.exec(core);

  const readSheet = (name: string): SheetGrid => {
    const path = sheets.get(name);
    if (!path) {
      throw new Error(`Worksheet "${name}" is not in the workbook.`);
    }
    const grid: SheetGrid = new Map();
    for (const match of part(path).matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = match[1];
      if (attrs === undefined) continue;
      const reference = attribute(attrs, "r");
      const body = match[2] ?? "";
      const position = reference ? /^([A-Z]+)(\d+)$/.exec(reference) : null;
      if (!position) {
        continue;
      }
      const columnLetters = position[1];
      const rowNumber = position[2];
      if (columnLetters === undefined || rowNumber === undefined) {
        continue;
      }
      const type = attribute(attrs, "t");
      const value = /<v>([\s\S]*?)<\/v>/.exec(body);
      let text: string | null = null;
      if (type === "s" && value) {
        const index = Number(value[1]);
        text = Number.isNaN(index) ? null : sharedStrings[index] ?? null;
      } else if (type === "inlineStr") {
        text = textRuns(body);
      } else if (value) {
        const rawValue = value[1];
        if (rawValue !== undefined) text = decodeXml(rawValue);
      }
      if (text === null) {
        continue;
      }
      const row = Number(rowNumber);
      const columns = grid.get(row) ?? new Map<number, string>();
      columns.set(columnNumber(columnLetters), text);
      grid.set(row, columns);
    }
    return grid;
  };

  return { sheetNames: [...sheets.keys()], readSheet, savedAt: modified?.[1] ?? null };
};
