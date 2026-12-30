/**
 * The share page's portfolio triage: pasted rows in, the portfolio matrix out, all in the
 * reader's browser. The page hands in the week, so scoring asks the server for nothing and
 * company names and cash stay where they were typed (2026-12-30). `POST
 * /api/export/portfolio-matrix` runs the same evaluator for the SDK and agents, and
 * `tests/lib/report/company/portfolioTriage.test.ts` holds the two to one answer.
 */
import { csvCell, evaluatePortfolioHealth, type PortfolioCompanyInput, type PortfolioMatrixReading } from "./portfolioMatrix";
import { SECTOR_KEYS, SECTOR_LABELS } from "./sectorOverlays";

/** The part of the week the triage reads, small enough to hand to a client component. */
export type PortfolioTriageWeek = {
  assessment: PortfolioMatrixReading;
  recordDate: string;
};

const STAGES = ["seed", "series-a", "growth", "bootstrapped"] as const;

const FIGURE_LABELS = {
  cashUsd: "cash",
  monthlySpendUsd: "monthly spend",
  monthlyRevenueUsd: "monthly revenue",
  headcount: "headcount",
} as const;
type FigureKey = keyof typeof FIGURE_LABELS;
type Column = "name" | "stage" | "sector" | FigureKey;

/** The order the box asks for, and the one a paste without a header is read in. */
const DEFAULT_COLUMNS: readonly Column[] = ["name", "stage", "sector", "cashUsd", "monthlySpendUsd", "monthlyRevenueUsd", "headcount"];

/* What people head these columns with. A name that could mean something else is left out, so it is
   named to the reader: "ARR" is a year of revenue, and "expenses" doesn't say a year or a month. */
const COLUMN_NAMES: Record<Column, readonly string[]> = {
  name: ["name", "company", "companyname", "startup", "portfoliocompany"],
  stage: ["stage", "companystage"],
  sector: ["sector"],
  cashUsd: ["cash", "cashinbank", "cashonhand", "cashbalance", "bankbalance"],
  monthlySpendUsd: ["spend", "monthlyspend", "totalspend", "monthlyexpenses", "monthlycosts", "grossburn", "monthlygrossburn"],
  monthlyRevenueUsd: ["revenue", "monthlyrevenue", "mrr"],
  headcount: ["headcount", "employees", "teamsize", "fte", "ftes"],
};
const BURN_NAMES: readonly string[] = ["burn", "monthlyburn", "netburn", "monthlynetburn", "burnrate"];

/** "Cash (USD)", "cashUsd" and "cash_usd" are one heading. "Cash ($k)" is not: its figures are in thousands. */
const headingKey = (text: string) => text.toLowerCase().replace(/\(?\$\)?/g, "").replace(/[^a-z0-9]/g, "").replace(/(.)usd$/, "$1");
const columnFor = (text: string): Column | undefined =>
  DEFAULT_COLUMNS.find((column) => COLUMN_NAMES[column].includes(headingKey(text)));
const isColumnName = (text: string) => columnFor(text) !== undefined || BURN_NAMES.includes(headingKey(text));
const isFigure = (column: Column | null | undefined): column is FigureKey =>
  Boolean(column) && column !== "name" && column !== "stage" && column !== "sector";

/** "B2B SaaS" and "Series A" as the keys they stand for. */
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** A row the triage left out, because reading it would have meant guessing. */
type UnreadPortfolioRow = { row: number; name: string; reason: string };

/** Cells split at tabs when the row came from a spreadsheet, else at commas outside quotes. */
const splitRow = (line: string): { cells: { text: string; quoted: boolean }[]; tabbed: boolean; unclosed: boolean } => {
  const tabbed = line.trim().replace(/\s*,\s*/g, ",").includes("\t");
  const delimiter = tabbed ? "\t" : ",";
  const cells: { text: string; quoted: boolean }[] = [];
  let text = "";
  let quoted = false;
  let open = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index] ?? "";
    if (open) {
      if (character !== '"') text += character;
      else if (line[index + 1] === '"') { text += '"'; index += 1; }
      else open = false;
    } else if (character === '"' && !quoted && !text.trim()) {
      text = "";
      quoted = true;
      open = true;
    } else if (character === delimiter) {
      cells.push({ text: text.trim(), quoted });
      text = "";
      quoted = false;
    } else {
      text += character;
    }
  }
  cells.push({ text: text.trim(), quoted });
  return { cells, tabbed, unclosed: open };
};

const SPREADSHEET_NUMBER = /^\$?\s*(\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?\s*(k|mm?|bn?)?$/i;
const SCALES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

/**
 * A cell as a figure: a plain number, or one written the way a spreadsheet shows it ("$18,000,000",
 * "18M", "410k"). Null when it says something else. `parseMoneyInput` reads the first amount it
 * finds in a sentence, which would turn "12 months" into $12 here.
 */
const readFigure = (text: string): number | null => {
  const plain = Number(text);
  if (Number.isFinite(plain)) return plain;
  const [, whole, decimals = "", suffix = ""] = SPREADSHEET_NUMBER.exec(text) ?? [];
  if (whole === undefined) return null;
  const scale = SCALES[suffix.charAt(0).toLowerCase()] ?? 1;
  return Number((Number(whole.replace(/,/g, "") + decimals) * scale).toPrecision(15));
};

/** "18" beside "000" is one number split at its comma, or two. Only quotes can say which. */
const splitNumber = (cells: { text: string; quoted: boolean }[], columns: readonly (Column | null)[]): string | null => {
  for (let index = 0; index < cells.length - 1; index += 1) {
    if (columns[index] && !isFigure(columns[index])) continue;
    /* Two columns the header names and nothing here uses, like an employee ID beside a cost code. A
       row longer than its header is still checked, since a comma there has moved every later cell. */
    if (columns[index] === null && columns[index + 1] === null && cells.length <= columns.length) continue;
    const [left, right] = [cells[index], cells[index + 1]];
    /* Nobody counts people in thousands, so "24" then "240k" is a headcount and the next column. */
    if (columns[index] === "headcount" && /[kmb]$/i.test(right?.text ?? "")) continue;
    if (left && right && !left.quoted && !right.quoted && /^\$?[1-9]\d{0,2}$/.test(left.text) && /^\d{3}(\.\d+)?\s*[kmb]?$/i.test(right.text)) {
      return `${left.text},${right.text}`;
    }
  }
  return null;
};

const listOf = (items: readonly (string | number)[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * Which column is which, going by the header. A column with a heading this can't place is null, and
 * a note says so. `stop` is a header that leaves the rows impossible to read.
 */
const readHeader = (headings: readonly string[]): { columns: (Column | null)[]; notes: string[]; stop?: string } => {
  const columns = headings.map((heading) => columnFor(heading) ?? null);
  for (const column of DEFAULT_COLUMNS) {
    const same = headings.filter((_, index) => columns[index] === column);
    if (same.length > 1) {
      const label = isFigure(column) ? FIGURE_LABELS[column] : column;
      return { columns, notes: [], stop: `${listOf(same.map((heading) => `\u201c${heading}\u201d`))} are both read as ${label}. Keep one and run it again.` };
    }
  }
  if (!columns.includes("name")) return { columns, notes: [], stop: "The header has no company name column. Add one called name and run it again." };

  const notes: string[] = [];
  const unplaced = headings.filter((heading, index) => heading && !columns[index]);
  const burn = columns.includes("monthlySpendUsd") ? [] : unplaced.filter((heading) => BURN_NAMES.includes(headingKey(heading)));
  const others = unplaced.filter((heading) => !burn.includes(heading));
  for (const heading of burn) {
    notes.push(`The \u201c${heading}\u201d column wasn't used, because burn can be counted before or after revenue. Put total monthly spend in a column called spend.`);
  }
  if (others.length > 0) {
    notes.push(`${others.length === 1 ? "This column wasn't" : "These columns weren't"} recognized or used: ${others.map((heading) => `\u201c${heading}\u201d`).join(", ")}. The names to use are ${listOf(["name", "stage", "sector", "cash", "spend", "revenue", "headcount"])}.`);
  }
  /* A short header over the usual order, or one with a gap in it, still says what order the rest is in. */
  if (columns.every((column, index) => (headings[index] ? column === DEFAULT_COLUMNS[index] : true))) {
    return { columns: DEFAULT_COLUMNS.map((column) => column), notes };
  }
  return { columns, notes };
};

export const parsePortfolioCsv = (csvText: string) => {
  const companies: PortfolioCompanyInput[] = [];
  const unread: UnreadPortfolioRow[] = [];
  const unknown = { stage: new Map<string, number[]>(), sector: new Map<string, number[]>() };
  const lines = csvText.split(/\r?\n/);
  const firstLine = lines.findIndex((line) => line.trim());
  const firstCells = splitRow(lines[firstLine] ?? "").cells.map((cell) => cell.text);
  const hasHeader = firstCells.length > 1
    && (firstCells[0]?.toLowerCase() === "name" || firstCells.filter(isColumnName).length > 1);
  const { columns, notes, stop }: ReturnType<typeof readHeader> = hasHeader
    ? readHeader(firstCells)
    : { columns: [...DEFAULT_COLUMNS], notes: [] };
  if (stop) return { companies, unread, notes: [stop] };

  const unheaded = new Set<number>();
  lines.forEach((line, index) => {
    if (!line.trim() || (hasHeader && index === firstLine)) return;
    const row = index + 1;
    const { cells, tabbed, unclosed } = splitRow(line);
    if (cells.every((cell) => !cell.text)) return;
    const textOf = (column: Column) => cells[columns.indexOf(column)]?.text ?? "";
    const name = columns.includes("name") ? textOf("name") : "";
    const leaveOut = (reason: string) => unread.push({ row, name, reason });
    if (!name) return void leaveOut("there's no company name.");
    if (unclosed) return void leaveOut("a quote mark is opened and never closed.");
    const split = tabbed ? null : splitNumber(cells, columns);
    if (split) return void leaveOut(`\u201c${split}\u201d could be one number or two. Put it in quotes if it's one, or take the comma out.`);

    const figures: Partial<Record<FigureKey, number>> = {};
    for (const key of DEFAULT_COLUMNS) {
      if (!isFigure(key) || !columns.includes(key)) continue;
      const label = FIGURE_LABELS[key];
      const text = textOf(key);
      if (!text || /^n\/?a$/i.test(text)) continue;
      const figure = readFigure(text);
      if (figure === null) return void leaveOut(`\u201c${text}\u201d isn't a number for ${label}. Write it like ${key === "headcount" ? "24" : "18000000, $18M or 410k"}.`);
      if (figure < 0) return void leaveOut(`${label} can't be below zero, and it's \u201c${text}\u201d here.`);
      figures[key] = figure;
    }
    if (hasHeader) cells.forEach((cell, at) => { if (cell.text && !columns[at] && !firstCells[at] && at < DEFAULT_COLUMNS.length) unheaded.add(at + 1); });

    const { headcount: rawHeadcount, ...money } = figures;
    const headcount = Math.round(rawHeadcount ?? 0);
    const stageText = columns.includes("stage") ? textOf("stage") : "";
    const sectorText = columns.includes("sector") ? textOf("sector") : "";
    const stage = STAGES.find((key) => key === slug(stageText));
    const sector = SECTOR_KEYS.find((key) => key === slug(sectorText) || slug(SECTOR_LABELS[key]) === slug(sectorText));
    for (const [kind, text, found] of [["stage", stageText, stage], ["sector", sectorText, sector]] as const) {
      if (slug(text) && !/^n\/?a$/i.test(text) && !found) unknown[kind].set(text, [...(unknown[kind].get(text) ?? []), row]);
    }
    companies.push({
      name,
      ...(stage ? { stage } : {}),
      ...(sector ? { sector } : {}),
      ...money,
      ...(headcount > 0 ? { headcount } : {}),
    });
  });

  if (unheaded.size > 0) notes.push(`Column ${listOf([...unheaded].sort((a, b) => a - b))} has no heading, so it wasn't used.`);
  const rowsOf = (rows: readonly number[]) => `${rows.length === 1 ? "row" : "rows"} ${listOf(rows)}`;
  for (const [text, rows] of unknown.sector) {
    notes.push(`\u201c${text}\u201d (${rowsOf(rows)}) isn't a sector with its own limits here, so only runway was checked. The sectors are ${listOf(SECTOR_KEYS)}.`);
  }
  for (const [text, rows] of unknown.stage) {
    notes.push(`\u201c${text}\u201d (${rowsOf(rows)}) isn't one of the stages, so it's left blank. It doesn't change the score. The stages are ${listOf(STAGES)}.`);
  }
  return { companies, unread, notes };
};

/** A left-out row as a line of text: "Row 5, Acme: the reason." */
export const unreadRowLine = ({ row, name, reason }: UnreadPortfolioRow) => `Row ${row}${name ? `, ${name}` : ""}: ${reason}`;

/**
 * The matrix for the rows that could be read, the rows that couldn't, and anything the reader
 * should know about how the rest was read. The downloads carry the rows left out, so a company is
 * never just missing from them. Null when there are no rows.
 */
export const triagePortfolioCsv = ({ assessment, recordDate }: PortfolioTriageWeek, csvText: string) => {
  const { companies, unread, notes } = parsePortfolioCsv(csvText);
  if (companies.length === 0) return unread.length + notes.length > 0 ? { report: null, unread, notes } : null;
  const report = evaluatePortfolioHealth(assessment, recordDate, companies);
  return {
    report: {
      ...report,
      markdown: [
        report.markdown,
        ...(unread.length > 0 ? ["", "**Not scored:**", ...unread.map((entry) => `- ${unreadRowLine(entry)}`)] : []),
        ...(notes.length > 0 ? ["", "**Worth checking:**", ...notes.map((note) => `- ${note}`)] : []),
      ].join("\n"),
      csv: [report.csv, ...unread.map(({ row, name, reason }) => [name || `Row ${row}`, "", "", "", "", "", "", "NOT_READ", reason, ""].map(csvCell).join(","))].join("\n"),
    },
    unread,
    notes,
  };
};
