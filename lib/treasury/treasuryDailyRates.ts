/**
 * Treasury's own daily rates file: where it is, how to ask for it, and how to read it.
 *
 * Two readers share it. The yield-curve client falls back to it when FRED does not answer
 * (`treasuryClient.ts`), and the weekly freeze saves a copy beside the published brief
 * (`lib/report/brief/briefSourceData.ts`), so the rates a week was scored on are read one way.
 */

/**
 * For home.treasury.gov only. FRED's requests send `FRED_FETCH_HEADERS`, the headers every other
 * FRED read in this repo sends: FRED's edge answers this browser-style agent with HTTP 520. In the
 * week to 2026-11-25 it did so for 42,897 of 43,482 yield-curve requests, so every read made eight
 * failed calls before the Treasury file answered, and a failure is never cached.
 */
export const TREASURY_FETCH_HEADERS = {
  accept: "text/csv,application/csv;q=0.9,application/json;q=0.8,*/*;q=0.7",
  "user-agent": "Mozilla/5.0 (compatible; WhetherApp/1.0)",
} as const;

/**
 * Year-scoped rather than `/current/all`: that path answers 200 with a
 * zero-byte body -- an empty object cached at the CDN, not an error -- so the
 * client fell through to FRED, which was refusing these requests (for their
 * user agent, it turned out: see TREASURY_FETCH_HEADERS), and production served
 * a June snapshot into late August. The year file carries the
 * same columns and the same current row, and is served normally.
 */
export const buildTreasuryRatesEndpoint = (year: number) =>
  `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all` +
  `?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&_format=csv`;

/** One day of the file, in the four maturities the engine reads. Null where the file has no figure. */
export type TreasuryDailyRates = {
  /** ISO date. */
  date: string;
  oneMonth: number | null;
  threeMonth: number | null;
  twoYear: number | null;
  tenYear: number | null;
};

const parseTreasuryCsvNumber = (value: string | undefined): number | null => {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed === ".") {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
};

const parseTreasuryCsvDate = (value: string | undefined): string | null => {
  if (!value) {
    return null;
  }

  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return null;
  }

  const [, month, day, year] = match;
  return `${year}-${month}-${day}`;
};

const parseCsvRow = (row: string) => {
  const values: string[] = [];
  let currentValue = "";
  let inQuotes = false;

  for (let index = 0; index < row.length; index += 1) {
    const character = row[index];

    if (character === '"') {
      if (inQuotes && row[index + 1] === '"') {
        currentValue += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (character === "," && !inQuotes) {
      values.push(currentValue);
      currentValue = "";
      continue;
    }

    currentValue += character;
  }

  values.push(currentValue);
  return values;
};

/** Every dated row of the file, in file order. Throws on a body with no rows, which the CDN has served with a 200. */
export const parseTreasuryDailyRates = (csv: string): TreasuryDailyRates[] => {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  if (!header || !rows.length) {
    throw new Error("Treasury daily rates CSV returned no data.");
  }

  const columns = parseCsvRow(header).map((column) => column.trim());
  return rows.flatMap((row): TreasuryDailyRates[] => {
    const values = parseCsvRow(row);
    const column = (name: string) => {
      const index = columns.indexOf(name);
      return index === -1 ? undefined : values[index];
    };
    const date = parseTreasuryCsvDate(column("Date"));
    if (!date) return [];
    return [{
      date,
      oneMonth: parseTreasuryCsvNumber(column("1 Mo")),
      threeMonth: parseTreasuryCsvNumber(column("3 Mo")),
      twoYear: parseTreasuryCsvNumber(column("2 Yr")),
      tenYear: parseTreasuryCsvNumber(column("10 Yr")),
    }];
  });
};
