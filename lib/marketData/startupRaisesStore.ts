/**
 * The quarters of `secFormD.ts` the site keeps, for pages to read and never to fetch.
 *
 * The SEC posts a quarter's file around the quarter's last day. The daily run asks for it only
 * once that quarter is over and until it is stored, so most nights it asks for nothing.
 */
import { z } from "zod";
import { getJson, getWhetherKv, type KvNamespace } from "../runtime/kv";
import { fetchFormDIndex, fetchQuarterRaises, type QuarterRaises } from "./secFormD";

const STORE_KEY = "startup-raises:v1";
/** The newest quarter, the same quarter a year before it, and the three between, so next quarter's comparison is already here. */
const QUARTERS_KEPT = 5;
/** Each is a few megabytes to download and read, inside one scheduled step. */
const QUARTERS_PER_RUN = 2;

const quarterRaisesSchema = z.object({
  quarter: z.string().regex(/^\d{4}Q[1-4]$/),
  companies: z.number().int().positive(),
  medianUsd: z.number().positive(),
  bySize: z.object({
    from1m: z.number().int().nonnegative(),
    from5m: z.number().int().nonnegative(),
    from20m: z.number().int().nonnegative(),
    from100m: z.number().int().nonnegative(),
  }),
});
const storedRaisesSchema = z.object({
  /** When the newest quarter's file was read. */
  readAt: z.string(),
  /** Newest first. */
  quarters: z.array(quarterRaisesSchema).min(1),
});
export type StoredRaises = z.infer<typeof storedRaisesSchema>;

type RaisesStore = Pick<KvNamespace, "get" | "put">;

/** The stored quarters, or null before the first run and where there is no store. */
export const readStoredRaises = async (store: RaisesStore | null = getWhetherKv()): Promise<StoredRaises | null> => {
  if (!store) return null;
  try {
    return await getJson(store, STORE_KEY, storedRaisesSchema);
  } catch {
    return null;
  }
};

/** `quarter` moved by a number of quarters: ("2026Q1", -1) is "2025Q4". */
export const shiftQuarter = (quarter: string, by: number): string => {
  const index = Number(quarter.slice(0, 4)) * 4 + Number(quarter.slice(5)) - 1 + by;
  return `${Math.floor(index / 4)}Q${(index % 4) + 1}`;
};

/** The last quarter that is over on this day. */
export const lastFinishedQuarter = (now: Date): string =>
  shiftQuarter(`${now.getUTCFullYear()}Q${Math.floor(now.getUTCMonth() / 3) + 1}`, -1);

export const refreshStartupRaises = async ({
  store = getWhetherKv(),
  now = new Date(),
}: { store?: RaisesStore | null; now?: Date } = {}): Promise<{ ok: boolean; error?: string; added: string[] }> => {
  if (!store) return { ok: true, added: [] };
  const held = await readStoredRaises(store);
  const byQuarter = new Map<string, QuarterRaises>((held?.quarters ?? []).map((entry) => [entry.quarter, entry]));
  const isWhole = (newest: string) =>
    Array.from({ length: QUARTERS_KEPT }, (_unused, back) => shiftQuarter(newest, -back)).every((quarter) => byQuarter.has(quarter));
  if (isWhole(lastFinishedQuarter(now))) return { ok: true, added: [] };

  const index = await fetchFormDIndex();
  if (index.status !== "ok") return { ok: false, error: index.reason, added: [] };
  const newest = [...index.value.keys()].sort().at(-1);
  if (newest === undefined || isWhole(newest)) return { ok: true, added: [] };

  /* The newest and its year-earlier quarter first: the page needs both, and nothing else, to say anything. */
  const wanted = [0, -4, -1, -2, -3].map((back) => shiftQuarter(newest, back)).filter((quarter) => !byQuarter.has(quarter));
  const added: string[] = [];
  let error: string | undefined;
  for (const quarter of wanted.slice(0, QUARTERS_PER_RUN)) {
    const url = index.value.get(quarter);
    if (url === undefined) {
      error = `The SEC's Form D page has no file for ${quarter}`;
      break;
    }
    const raises = await fetchQuarterRaises(quarter, url);
    if (raises.status !== "ok") {
      error = raises.reason;
      break;
    }
    byQuarter.set(quarter, raises.value);
    added.push(quarter);
  }
  if (added.length > 0) {
    const quarters = [...byQuarter.values()].sort((a, b) => b.quarter.localeCompare(a.quarter)).slice(0, QUARTERS_KEPT);
    const record: StoredRaises = { readAt: added.includes(newest) || !held ? now.toISOString() : held.readAt, quarters };
    await store.put(STORE_KEY, JSON.stringify(record));
  }
  return error === undefined ? { ok: true, added } : { ok: false, error, added };
};
