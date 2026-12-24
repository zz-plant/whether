/**
 * The source file behind a published week: saved at the freeze, served as saved, and enough to
 * redo the week's scores.
 *
 * Only Treasury's own daily rates file is copied. It holds all three rates the two scores start
 * from (1-month, 2-year, 10-year), and it is a work of the US government. The other two market
 * inputs the scores can move on, the VIX and the Chicago Fed index, are linked instead: Cboe
 * and the Chicago Fed both ask for permission first. Nothing fetched from FRED is stored here,
 * although the live read usually comes from FRED: its terms bar storing or passing on any of it
 * (docs/agents/data-and-platform.md, "Source files for a published week").
 *
 * So the file is not always the response the scorer read. What is claimed for it is what is
 * checked before it is kept: it was fetched when the week was published, and the rates in it
 * score the week to the numbers the record carries. A file that fails that check is not kept.
 *
 * Objects are named by their own hash, so nothing is ever written over, a second run of the same
 * week cannot collide with a locked file, and the name says what the bytes must be.
 */
import { toHex } from "../../crypto";
import { fetchWithTimeout } from "../../fetchWithTimeout";
import { DEFAULT_THRESHOLDS, ENGINE_VERSION, evaluateRegime } from "../../regimeEngine";
import { getRequestBinding } from "../../runtime/requestContext";
import {
  TREASURY_FETCH_HEADERS,
  buildTreasuryRatesEndpoint,
  parseTreasuryDailyRates,
  type TreasuryDailyRates,
} from "../../treasury/treasuryDailyRates";
import { rescoreStoredInputs } from "../changes/comparisonReading";
import type { PublishedBrief, PublishedBriefSourceFile } from "./publishedBriefs";

const SOURCE_FETCH_TIMEOUT_MS = 20_000;

/** The part of an R2 bucket binding this module uses, structural so tests can pass a double. */
export type SourceDataBucket = {
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(
    key: string,
    value: ArrayBuffer,
    options?: { sha256?: string; httpMetadata?: { contentType: string }; customMetadata?: Record<string, string> },
  ): Promise<unknown>;
};

const isSourceDataBucket = (value: unknown): value is SourceDataBucket =>
  typeof value === "object"
  && value !== null
  && typeof Reflect.get(value, "get") === "function"
  && typeof Reflect.get(value, "put") === "function";

/** The bucket, or null where none is bound: tests, local scripts and every Worker Preview. */
export const getSourceDataBucket = (): SourceDataBucket | null => {
  const binding = getRequestBinding("WHETHER_SOURCE_DATA");
  return isSourceDataBucket(binding) ? binding : null;
};

/** Everything under `weeks/` is what the bucket's lock rule covers (docs/cloudflare-deployment-runbook.md). */
const sourceFileKey = (slug: string, sha256: string) => `weeks/${slug}/${sha256}.csv`;

const hashBytes = async (body: ArrayBuffer) => toHex(await crypto.subtle.digest("SHA-256", body));

type WeekRecord = Pick<PublishedBrief, "slug" | "recordDate" | "scores" | "inputs">;

/** The calendar years whose files hold every rate the week used: the prior year's too when the three-month window reaches into it. */
const sourceYears = ({ recordDate, inputs }: WeekRecord): number[] => {
  const dates = [recordDate, inputs?.baseRateWindow?.compareDate, inputs?.baseRateWindow?.latestDate];
  return [...new Set(dates.flatMap((date) => (date ? [Number(date.slice(0, 4))] : [])))].sort((left, right) => left - right);
};

type WeekRedo =
  | { ok: true; rates: TreasuryDailyRates; scores: { tightness: number; riskAppetite: number } }
  | { ok: false; reason: string };

/**
 * A week scored again with its rates read out of the file text rather than the record: the
 * check the freeze makes before it keeps a file, and the one `bun run brief:redo` makes for a
 * reader. The VIX and the Chicago Fed index come from the record, which publishes both.
 */
export const redoWeekFromFiles = (record: WeekRecord, csvs: readonly string[]): WeekRedo => {
  const { inputs, scores, recordDate } = record;
  if (!inputs || !scores) return { ok: false, reason: `${record.slug} did not store the figures it was scored on` };
  if (scores.engineVersion !== ENGINE_VERSION) {
    return { ok: false, reason: `${record.slug} was scored by ${scores.engineVersion ?? "an earlier engine"}, and this code is ${ENGINE_VERSION}` };
  }

  const byDate = new Map(csvs.flatMap(parseTreasuryDailyRates).map((row) => [row.date, row]));
  const rates = byDate.get(recordDate.slice(0, 10));
  if (!rates) return { ok: false, reason: `the file has no row for ${recordDate.slice(0, 10)}` };

  for (const rate of ["oneMonth", "threeMonth", "twoYear", "tenYear"] as const) {
    const published = inputs.yields[rate];
    if (published !== undefined && published !== rates[rate]) {
      return { ok: false, reason: `${rate} on ${rates.date} is ${rates[rate]} in the file and ${published} in the record` };
    }
  }

  /* The tightening-speed term reads two 1-month rates about three months apart. */
  const speed = inputs.baseRateWindow;
  for (const [date, published] of speed ? [[speed.compareDate, speed.compareValue], [speed.latestDate, speed.latestValue]] as const : []) {
    const filed = byDate.get(date)?.oneMonth ?? null;
    if (filed !== published) return { ok: false, reason: `oneMonth on ${date} is ${filed} in the file and ${published} in the record` };
  }

  const { oneMonth, threeMonth, twoYear, tenYear } = rates;
  const redone = rescoreStoredInputs(evaluateRegime, DEFAULT_THRESHOLDS)(
    { ...inputs, yields: { ...inputs.yields, oneMonth, threeMonth, twoYear, tenYear } },
    recordDate,
  ).scores;
  if (redone.tightness !== scores.tightness || redone.riskAppetite !== scores.riskAppetite) {
    return {
      ok: false,
      reason: `the file scores ${redone.tightness}/${redone.riskAppetite} and the record says ${scores.tightness}/${scores.riskAppetite}`,
    };
  }
  return { ok: true, rates, scores: { tightness: redone.tightness, riskAppetite: redone.riskAppetite } };
};

const fetchYearFile = async (fetcher: typeof fetch, year: number, now: Date) => {
  const url = buildTreasuryRatesEndpoint(year);
  const response = await fetchWithTimeout(fetcher, url, { headers: TREASURY_FETCH_HEADERS }, SOURCE_FETCH_TIMEOUT_MS);
  if (!response.ok) throw new Error(`Treasury's ${year} rates file answered HTTP ${response.status}`);
  const body = await response.arrayBuffer();
  const file: PublishedBriefSourceFile = {
    name: `treasury-daily-rates-${year}.csv`,
    year,
    url,
    retrievedAt: now.toISOString(),
    sha256: await hashBytes(body),
    bytes: body.byteLength,
  };
  return { file, body };
};

/**
 * Fetches Treasury's file for the week being published, checks that it scores the week to the
 * record's own numbers, and only then stores it. Returns what the record keeps. Throws
 * otherwise, with nothing written: a file that does not reproduce the week is not evidence for it.
 */
export const saveBriefSourceFiles = async ({
  record,
  bucket,
  fetcher = fetch,
  now = new Date(),
}: {
  record: WeekRecord;
  bucket: SourceDataBucket;
  fetcher?: typeof fetch;
  now?: Date;
}): Promise<PublishedBriefSourceFile[]> => {
  const fetched = await Promise.all(sourceYears(record).map((year) => fetchYearFile(fetcher, year, now)));
  const redo = redoWeekFromFiles(record, fetched.map(({ body }) => new TextDecoder().decode(body)));
  if (!redo.ok) throw new Error(`Treasury's file was not kept: ${redo.reason}`);

  for (const { file, body } of fetched) {
    const key = sourceFileKey(record.slug, file.sha256);
    /* Already there from an earlier attempt at this week: the same bytes, under a lock that refuses a rewrite. */
    if (await bucket.get(key)) continue;
    await bucket.put(key, body, {
      sha256: file.sha256,
      httpMetadata: { contentType: "text/csv; charset=utf-8" },
      customMetadata: { sourceUrl: file.url, retrievedAt: file.retrievedAt },
    });
  }
  return fetched.map(({ file }) => file);
};

/** A saved file's bytes, or null when they are missing or no longer hash to what the record says. */
export const readBriefSourceFile = async (
  bucket: SourceDataBucket,
  slug: string,
  file: Pick<PublishedBriefSourceFile, "sha256">,
): Promise<ArrayBuffer | null> => {
  const stored = await bucket.get(sourceFileKey(slug, file.sha256));
  if (!stored) return null;
  const body = await stored.arrayBuffer();
  return (await hashBytes(body)) === file.sha256 ? body : null;
};
