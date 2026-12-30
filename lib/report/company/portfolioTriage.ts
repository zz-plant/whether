/**
 * The share page's portfolio triage: pasted rows in, the portfolio matrix out, all in the
 * reader's browser. The page hands in the week, so scoring asks the server for nothing and
 * company names and cash stay where they were typed (2026-12-30). `POST
 * /api/export/portfolio-matrix` runs the same evaluator for the SDK and agents, and
 * `tests/lib/report/company/portfolioTriage.test.ts` holds the two to one answer.
 */
import { csvCell, evaluatePortfolioHealth, type PortfolioCompanyInput, type PortfolioMatrixReading } from "./portfolioMatrix";
import { SECTOR_KEYS } from "./sectorOverlays";

/** The part of the week the triage reads, small enough to hand to a client component. */
export type PortfolioTriageWeek = {
  assessment: PortfolioMatrixReading;
  recordDate: string;
};

const STAGES = ["seed", "series-a", "growth", "bootstrapped"] as const;

const FIGURES = [
  { key: "cashUsd", label: "cash" },
  { key: "monthlySpendUsd", label: "monthly spend" },
  { key: "monthlyRevenueUsd", label: "monthly revenue" },
  { key: "headcount", label: "headcount" },
] as const;
const FIRST_FIGURE = 3;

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
const splitNumber = (cells: { text: string; quoted: boolean }[]): string | null => {
  for (let index = FIRST_FIGURE; index < cells.length - 1; index += 1) {
    const [left, right] = [cells[index], cells[index + 1]];
    if (left && right && !left.quoted && !right.quoted && /^\$?[1-9]\d{0,2}$/.test(left.text) && /^\d{3}(\.\d+)?\s*[kmb]?$/i.test(right.text)) {
      return `${left.text},${right.text}`;
    }
  }
  return null;
};

export const parsePortfolioCsv = (csvText: string) => {
  const companies: PortfolioCompanyInput[] = [];
  const unread: UnreadPortfolioRow[] = [];
  let first = true;
  csvText.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const { cells, tabbed, unclosed } = splitRow(line);
    const name = cells[0]?.text ?? "";
    const isHeader = first && cells.length > 1 && name.toLowerCase() === "name";
    first = false;
    if (isHeader || !name) return;

    const leaveOut = (reason: string) => unread.push({ row: index + 1, name, reason });
    if (unclosed) return void leaveOut("a quote mark is opened and never closed.");
    const split = tabbed ? null : splitNumber(cells);
    if (split) return void leaveOut(`\u201c${split}\u201d could be one number or two. Put it in quotes if it's one, or take the comma out.`);

    const figures: Partial<Record<(typeof FIGURES)[number]["key"], number>> = {};
    for (const [offset, { key, label }] of FIGURES.entries()) {
      const text = cells[FIRST_FIGURE + offset]?.text ?? "";
      if (!text || /^n\/?a$/i.test(text)) continue;
      const figure = readFigure(text);
      if (figure === null) return void leaveOut(`\u201c${text}\u201d isn't a number for ${label}. Write it like ${key === "headcount" ? "24" : "18000000, $18M or 410k"}.`);
      if (figure < 0) return void leaveOut(`${label} can't be below zero, and it's \u201c${text}\u201d here.`);
      figures[key] = figure;
    }
    const { headcount: rawHeadcount, ...money } = figures;
    const headcount = Math.round(rawHeadcount ?? 0);
    const stage = STAGES.find((key) => key === cells[1]?.text.toLowerCase());
    const sector = SECTOR_KEYS.find((key) => key === cells[2]?.text.toLowerCase());
    companies.push({
      name,
      ...(stage ? { stage } : {}),
      ...(sector ? { sector } : {}),
      ...money,
      ...(headcount > 0 ? { headcount } : {}),
    });
  });
  return { companies, unread };
};

/**
 * The matrix for the rows that could be read, and the rows that couldn't. The downloads carry
 * both, so a company left out is never just missing from them. Null when no row names a company.
 */
export const triagePortfolioCsv = ({ assessment, recordDate }: PortfolioTriageWeek, csvText: string) => {
  const { companies, unread } = parsePortfolioCsv(csvText);
  if (companies.length === 0) return unread.length > 0 ? { report: null, unread } : null;
  const report = evaluatePortfolioHealth(assessment, recordDate, companies);
  if (unread.length === 0) return { report, unread };
  return {
    report: {
      ...report,
      markdown: [report.markdown, "", "**Not scored:**", ...unread.map(({ row, name, reason }) => `- Row ${row}, ${name}: ${reason}`)].join("\n"),
      csv: [report.csv, ...unread.map(({ name, reason }) => [name, "", "", "", "", "", "", "NOT_READ", reason, ""].map(csvCell).join(","))].join("\n"),
    },
    unread,
  };
};
