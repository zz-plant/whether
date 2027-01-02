/**
 * Who told the SEC they raised money, by quarter, from its Form D data sets.
 *
 * A company that sells shares, notes or SAFEs privately in the U.S. files a Form D. The SEC posts
 * every filing of a quarter as one zip of tab-separated files, around the quarter's last day, at
 * https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets. Its pages are public
 * information that "may be copied or further distributed … without the SEC's permission"
 * (https://www.sec.gov/privacy), which PitchBook's, Carta's and Crunchbase's figures are not.
 *
 * The files carry no round name, valuation or investor. They say what industry a company is in,
 * whether it is five years old or younger, and how much it has raised, so that is what this
 * counts. Most venture rounds are never filed, so a count is compared with the same quarter a
 * year earlier and never given as the size of the market.
 */
import { readZipDirectory, readZipPart } from "../zipArchive";
import { SEC_USER_AGENT } from "./secEdgar";
import { describeFetchError, releaseBody, type UpstreamRead } from "./upstream";

export const FORM_D_INDEX_URL = "https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets";

/** The raises counted: below this, a filing is as likely to be friends and family as a round. */
const SMALLEST_RAISE_USD = 1_000_000;

/** Where one size of raise ends and the next begins, in USD. The last has no upper end. */
const RAISE_SIZES = [
  { key: "from1m", from: SMALLEST_RAISE_USD, below: 5_000_000 },
  { key: "from5m", from: 5_000_000, below: 20_000_000 },
  { key: "from20m", from: 20_000_000, below: 100_000_000 },
  { key: "from100m", from: 100_000_000, below: Number.POSITIVE_INFINITY },
] as const;
export type RaiseSizeKey = (typeof RAISE_SIZES)[number]["key"];

export type QuarterRaises = {
  /** "2026Q3": the quarter the filings arrived in. */
  quarter: string;
  /** Young technology and biotech companies that reported raising `SMALLEST_RAISE_USD` or more. */
  companies: number;
  medianUsd: number;
  bySize: Record<RaiseSizeKey, number>;
};

/** Form D's own industry names. "Other" is left out: it holds restaurants and films as well as startups. */
const STARTUP_INDUSTRIES = new Set(["computers", "telecommunications", "other technology", "biotechnology"]);

/** The SEC counted 7,715 new notices in the quietest quarter of 2025. Far fewer means the file changed, not the market. */
const FEWEST_NEW_NOTICES = 1_000;
/** A row whose cells don't match the header is skipped; more than this share of them means the layout changed. */
const MOST_BROKEN_ROWS = 0.02;

/** Calls `visit` with each row's named cells, one row at a time: these files run to several megabytes. */
const readRows = <Column extends string>(
  text: string,
  file: string,
  columns: readonly Column[],
  visit: (row: Record<Column, string>) => void,
) => {
  const lineAt = (start: number) => {
    const end = text.indexOf("\n", start);
    const line = text.slice(start, end === -1 ? text.length : end);
    return { line: line.endsWith("\r") ? line.slice(0, -1) : line, next: end === -1 ? text.length : end + 1 };
  };
  const first = lineAt(0);
  const header = first.line.replace(/^\uFEFF/, "").split("\t").map((name) => name.trim().toUpperCase());
  const positions = columns.map((column) => {
    const position = header.indexOf(column);
    if (position === -1) throw new Error(`${file} has no ${column} column`);
    return { column, position };
  });
  let rows = 0;
  let broken = 0;
  for (let at = first.next; at < text.length; ) {
    const { line, next } = lineAt(at);
    at = next;
    if (line === "") continue;
    rows += 1;
    const cells = line.split("\t");
    if (cells.length !== header.length) {
      broken += 1;
      continue;
    }
    const row: Partial<Record<Column, string>> = {};
    for (const { column, position } of positions) row[column] = cells[position]?.trim() ?? "";
    if (isWhole(row, columns)) visit(row);
  }
  if (rows === 0) throw new Error(`${file} has no rows`);
  if (broken / rows > MOST_BROKEN_ROWS) throw new Error(`${file}: ${broken} of ${rows} rows don't match its header`);
};

const isWhole = <Column extends string>(
  row: Partial<Record<Column, string>>,
  columns: readonly Column[],
): row is Record<Column, string> => columns.every((column) => row[column] !== undefined);

const isYes = (cell: string) => /^(true|yes|y|1)$/i.test(cell);

const medianOf = (sorted: readonly number[]): number => {
  const upper = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const lower = sorted[Math.ceil(sorted.length / 2) - 1] ?? upper;
  return (lower + upper) / 2;
};

/** The three files a quarter's figures come from, as text. */
type FormDFiles = { submissions: string; offerings: string; issuers: string };

/**
 * One quarter's figures. Throws where the files are not laid out as the SEC documents them
 * (https://www.sec.gov/files/Form_D.pdf), so a changed file is reported and never published.
 */
export const summarizeQuarter = (quarter: string, files: FormDFiles): QuarterRaises => {
  const newNotices = new Set<string>();
  readRows(files.submissions, "FORMDSUBMISSION", ["ACCESSIONNUMBER", "SUBMISSIONTYPE", "TESTORLIVE"], (row) => {
    if (row.SUBMISSIONTYPE.toUpperCase() === "D" && row.TESTORLIVE.toUpperCase() !== "TEST") newNotices.add(row.ACCESSIONNUMBER);
  });
  if (newNotices.size < FEWEST_NEW_NOTICES) {
    throw new Error(`${quarter} has ${newNotices.size} new notices, too few to be a whole quarter`);
  }

  const raisedByFiling = new Map<string, number>();
  readRows(
    files.offerings,
    "OFFERING",
    ["ACCESSIONNUMBER", "INDUSTRYGROUPTYPE", "ISAMENDMENT", "ISBUSINESSCOMBINATIONTRANS", "TOTALAMOUNTSOLD"],
    (row) => {
      const raised = Number(row.TOTALAMOUNTSOLD);
      if (
        newNotices.has(row.ACCESSIONNUMBER)
        && STARTUP_INDUSTRIES.has(row.INDUSTRYGROUPTYPE.toLowerCase())
        && !isYes(row.ISAMENDMENT)
        && !isYes(row.ISBUSINESSCOMBINATIONTRANS)
        && Number.isFinite(raised)
        && raised >= SMALLEST_RAISE_USD
      ) raisedByFiling.set(row.ACCESSIONNUMBER, raised);
    },
  );

  /* A company that files twice in a quarter is one company, at its larger raise. */
  const raisedByCompany = new Map<string, number>();
  readRows(
    files.issuers,
    "ISSUERS",
    ["ACCESSIONNUMBER", "IS_PRIMARYISSUER_FLAG", "CIK", "ENTITYTYPE", "YEAROFINC_TIMESPAN_CHOICE"],
    (row) => {
      const raised = raisedByFiling.get(row.ACCESSIONNUMBER);
      if (raised === undefined || !isYes(row.IS_PRIMARYISSUER_FLAG)) return;
      /* A fund set up to buy into one startup files as a partnership or an LLC, under the startup's industry. */
      if (row.ENTITYTYPE.toLowerCase() !== "corporation") return;
      if (row.YEAROFINC_TIMESPAN_CHOICE.toLowerCase() !== "withinfiveyears") return;
      raisedByCompany.set(row.CIK, Math.max(raised, raisedByCompany.get(row.CIK) ?? 0));
    },
  );
  const raises = [...raisedByCompany.values()].sort((a, b) => a - b);
  if (raises.length === 0) throw new Error(`${quarter} has no company that matches`);

  const countIn = (key: RaiseSizeKey) => {
    const size = RAISE_SIZES.find((candidate) => candidate.key === key);
    return size ? raises.filter((raised) => raised >= size.from && raised < size.below).length : 0;
  };
  return {
    quarter,
    companies: raises.length,
    medianUsd: medianOf(raises),
    bySize: {
      from1m: countIn("from1m"),
      from5m: countIn("from5m"),
      from20m: countIn("from20m"),
      from100m: countIn("from100m"),
    },
  };
};

const TIMEOUT_MS = 15_000;
/** The largest quarter so far is about 4 MB. */
const MAX_ZIP_BYTES = 20 * 1024 * 1024;

const fetchFromSec = async <T>(url: string, read: (res: Response) => Promise<T>): Promise<UpstreamRead<T>> => {
  try {
    const res = await fetch(url, { headers: { "user-agent": SEC_USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      await releaseBody(res);
      return { status: "unavailable", reason: `SEC Form D files returned ${res.status}` };
    }
    return { status: "ok", value: await read(res) };
  } catch (error) {
    return { status: "unavailable", reason: `SEC Form D files: ${describeFetchError(error, "fetch failed")}` };
  }
};

/**
 * Every quarter the SEC has posted, with its file's address. Read from the page and not built from
 * the quarter: the folder in the address changed during 2026.
 */
export const fetchFormDIndex = async (): Promise<UpstreamRead<Map<string, string>>> => {
  const page = await fetchFromSec(FORM_D_INDEX_URL, (res) => res.text());
  if (page.status !== "ok") return page;
  const files = new Map<string, string>();
  for (const [, href, year, quarter] of page.value.matchAll(/href="([^"]*\/(\d{4})q([1-4])_d(?:_\d+)?\.zip)"/gi)) {
    if (href === undefined) continue;
    const url = new URL(href, FORM_D_INDEX_URL);
    if (url.origin === new URL(FORM_D_INDEX_URL).origin) files.set(`${year}Q${quarter}`, url.href);
  }
  return files.size > 0 ? { status: "ok", value: files } : { status: "missing", reason: "The SEC's Form D page lists no files" };
};

/** Downloads one quarter's zip and works out its figures. */
export const fetchQuarterRaises = async (quarter: string, url: string): Promise<UpstreamRead<QuarterRaises>> => {
  const zip = await fetchFromSec(url, async (res) => Buffer.from(await res.arrayBuffer()));
  if (zip.status !== "ok") return zip;
  if (zip.value.length > MAX_ZIP_BYTES) return { status: "missing", reason: `${quarter}'s Form D file is ${zip.value.length} bytes` };
  try {
    const entries = readZipDirectory(zip.value);
    /* The files sit in a folder named for the quarter, so they are found by their own names. */
    const textOf = (file: string) => {
      const name = [...entries.keys()].find((entry) => entry.toUpperCase().split("/").at(-1) === `${file}.TSV`);
      const text = name ? readZipPart(zip.value, entries, name) : null;
      if (text === null) throw new Error(`there is no ${file}.tsv`);
      return text;
    };
    return {
      status: "ok",
      value: summarizeQuarter(quarter, {
        submissions: textOf("FORMDSUBMISSION"),
        offerings: textOf("OFFERING"),
        issuers: textOf("ISSUERS"),
      }),
    };
  } catch (error) {
    return { status: "missing", reason: `${quarter}'s Form D file could not be read: ${describeFetchError(error, "unknown layout")}` };
  }
};
