import { parseStoredJson, readKvValues, type KvNamespace } from "../runtime/kv";
import type { SqlStorageLike } from "../ingestion/durableStorageStore";

type Cursor = string | null;

export type KvNamespaceLike = KvNamespace;

/* Every runtime this code runs in (Workers, bun, node 17+) has structuredClone; the JSON
   round-trip fallback this used to carry could not run, and needed a cast to compile. */
const clone = <T>(value: T): T => structuredClone(value);

/** A cursor is the index of the last entry a caller has seen; none, or garbage, is "before the first". */
export const parseCursor = (cursor: Cursor): number => {
  if (!cursor) return -1;
  const parsed = Number.parseInt(cursor, 10);
  return Number.isNaN(parsed) ? -1 : parsed;
};

const DEFAULT_LIST_LIMIT = 64;

/**
 * Hard ceiling on how many entries a single list() may read. Topics grow without bound,
 * so reading the whole log puts every caller on a cost curve that ends in a stalled
 * request (and blows the Workers subrequest budget long before that).
 */
const MAX_SCAN_ENTRIES = 1000;

/**
 * What the log accepts back from storage. The log wrote every entry itself, so the default trusts
 * the stored shape; a repository with a validator passes it here so reads narrow at runtime
 * instead of asserting, and a record an older deploy wrote in another shape is skipped.
 */
type StoredEntryGuard<T> = (value: unknown) => value is T;

const trustStoredEntry = <T>(value: unknown): value is T => value !== undefined;

const isSqlStorage = (value: KvNamespaceLike | SqlStorageLike | null): value is SqlStorageLike =>
  value !== null && typeof Reflect.get(value, "exec") === "function";

export class DurableEventLog<T> {
  private readonly prefix: string;
  private readonly indexKey: string;
  private readonly inMemoryEntries: Array<{ index: number; item: T }> = [];
  private readonly kv: KvNamespaceLike | null;
  private readonly sql: SqlStorageLike | null;
  private sqlInitialized = false;
  private persistQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly topic: string,
    backend: KvNamespaceLike | SqlStorageLike | null,
    private readonly isEntry: StoredEntryGuard<T> = trustStoredEntry,
  ) {
    this.kv = isSqlStorage(backend) ? null : backend;
    this.sql = isSqlStorage(backend) ? backend : null;
    this.prefix = `${topic}:`;
    this.indexKey = `meta:${topic}:index`;
  }

  private ensureSqlSchema(sql: SqlStorageLike) {
    if (this.sqlInitialized) return;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS durable_event_log (
        topic TEXT NOT NULL,
        seq INTEGER NOT NULL,
        payload TEXT NOT NULL,
        PRIMARY KEY (topic, seq)
      );
    `);
    this.sqlInitialized = true;
  }

  private toKey(index: number): string {
    return `${this.prefix}${String(index).padStart(12, "0")}`;
  }

  private parseIndex(key: string): number | null {
    if (!key.startsWith(this.prefix)) return null;
    const parsed = Number.parseInt(key.slice(this.prefix.length), 10);
    return Number.isNaN(parsed) ? null : parsed;
  }

  async append(item: T): Promise<number> {
    const cloned = clone(item);
    let assignedIndex = this.inMemoryEntries.length;

    if (this.sql) {
      this.ensureSqlSchema(this.sql);
      const rows = this.sql
        .exec<{ max_seq: number | null }>("SELECT MAX(seq) AS max_seq FROM durable_event_log WHERE topic = ?", this.topic)
        .toArray();
      const current = rows[0]?.max_seq;
      const nextIndex = typeof current === "number" && Number.isFinite(current) ? current + 1 : 0;
      this.sql.exec(
        "INSERT INTO durable_event_log (topic, seq, payload) VALUES (?, ?, ?)",
        this.topic,
        nextIndex,
        JSON.stringify(cloned),
      );
      return nextIndex;
    }

    if (!this.kv) {
      const last = this.inMemoryEntries.at(-1);
      if (last) {
        assignedIndex = last.index + 1;
      }
      this.inMemoryEntries.push({ index: assignedIndex, item: cloned });
      return assignedIndex;
    }

    const nextQueue = this.persistQueue.then(async () => {
      const currentRaw = await this.kv!.get(this.indexKey);
      const current = currentRaw ? Number.parseInt(currentRaw, 10) : -1;
      const nextIndex = Number.isNaN(current) ? 0 : current + 1;
      assignedIndex = nextIndex;
      await this.kv!.put(this.toKey(nextIndex), JSON.stringify(cloned));
      await this.kv!.put(this.indexKey, String(nextIndex));
      // Deliberately not mirrored into inMemoryEntries: reads go to KV in this mode, so
      // retaining every appended item would grow the isolate's heap without ever being read.
    });

    this.persistQueue = nextQueue.catch(() => undefined);
    await nextQueue;
    return assignedIndex;
  }

  async list(options?: {
    cursor?: Cursor;
    limit?: number;
    filter?: (item: T) => boolean;
  }): Promise<{ items: T[]; nextCursor: Cursor }> {
    await this.persistQueue;
    const cursor = options?.cursor ?? null;
    const limit = options?.limit ?? DEFAULT_LIST_LIMIT;
    const threshold = parseCursor(cursor);

    if (this.sql) {
      this.ensureSqlSchema(this.sql);
      const rows = cursor
        ? this.sql
            .exec<{ seq: number; payload: string }>(
              "SELECT seq, payload FROM durable_event_log WHERE topic = ? AND seq > ? ORDER BY seq ASC LIMIT ?",
              this.topic,
              threshold,
              MAX_SCAN_ENTRIES,
            )
            .toArray()
        : this.sql
            .exec<{ seq: number; payload: string }>(
              "SELECT seq, payload FROM (SELECT seq, payload FROM durable_event_log WHERE topic = ? AND seq > ? ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC",
              this.topic,
              threshold,
              MAX_SCAN_ENTRIES,
            )
            .toArray();
      const collected: Array<{ index: number; item: T }> = [];
      for (const row of rows) {
        try {
          const parsed: unknown = JSON.parse(row.payload);
          if (!this.isEntry(parsed)) continue;
          if (options?.filter && !options.filter(parsed)) continue;
          collected.push({ index: row.seq, item: parsed });
        } catch {
          /* Skip invalid JSON */
        }
      }
      const limited = cursor ? collected.slice(0, limit) : collected.slice(-limit);
      const items = limited.map((entry) => clone(entry.item)).reverse();
      const last = limited.at(-1);
      const nextCursor = last ? `${last.index}` : cursor;
      return { items, nextCursor };
    }

    if (!this.kv) {
      const matching = this.inMemoryEntries.filter(
        (entry) => entry.index > threshold && (!options?.filter || options.filter(entry.item)),
      );
      const limited = cursor ? matching.slice(0, limit) : matching.slice(-limit);
      const items = limited.map((entry) => clone(entry.item)).reverse();
      const last = limited.at(-1);
      const nextCursor = last ? `${last.index}` : cursor;
      return { items, nextCursor };
    }

    const candidates = await this.resolveIndexes(threshold);

    // Without a cursor the caller wants current state, so scan the newest slice. With a
    // cursor they are following the tail forward, so scan from the cursor onward. Either
    // way the window is capped so cost does not scale with total log length.
    const scanned = cursor
      ? candidates.slice(0, MAX_SCAN_ENTRIES)
      : candidates.slice(-MAX_SCAN_ENTRIES);

    const collected = await this.readIndexes(scanned, options?.filter);

    collected.sort((a, b) => a.index - b.index);
    const limited = cursor ? collected.slice(0, limit) : collected.slice(-limit);
    const items = limited.map((entry) => clone(entry.item)).reverse();
    const last = limited.at(-1);
    const nextCursor = last ? `${last.index}` : cursor;

    return { items, nextCursor };
  }

  /**
   * The index key records the highest assigned index, and indexes are dense, so the whole
   * keyspace is derivable without listing. Listing is the fallback for logs written before
   * the index key existed.
   */
  private async resolveIndexes(threshold: number): Promise<number[]> {
    const rawLatest = await this.kv!.get(this.indexKey);
    const latest = rawLatest === null ? Number.NaN : Number.parseInt(rawLatest, 10);

    if (Number.isFinite(latest)) {
      const indexes: number[] = [];
      for (let index = Math.max(threshold + 1, 0); index <= latest; index++) {
        indexes.push(index);
      }
      return indexes;
    }

    const indexes: number[] = [];
    let listCursor: string | undefined;

    do {
      const page = await this.kv!.list({ prefix: this.prefix, cursor: listCursor, limit: 1000 });
      for (const key of page.keys) {
        const index = this.parseIndex(key.name);
        if (index !== null && index > threshold) {
          indexes.push(index);
        }
      }
      listCursor = page.cursor;
      if (page.list_complete) break;
    } while (listCursor);

    return indexes.sort((left, right) => left - right);
  }

  /**
   * Entries after `afterIndex`, oldest first, reading at most `max` keys: the window a caller
   * following the log forward pages through, for one that shapes its own page. Uncached unless
   * asked, because a reader polling for what is new must not be handed a cached miss.
   */
  async readAfter(
    afterIndex: number,
    max: number,
    options?: { cached?: boolean },
  ): Promise<Array<{ index: number; item: T }>> {
    await this.persistQueue;
    if (this.sql) {
      this.ensureSqlSchema(this.sql);
      const rows = this.sql
        .exec<{ seq: number; payload: string }>(
          "SELECT seq, payload FROM durable_event_log WHERE topic = ? AND seq > ? ORDER BY seq ASC LIMIT ?",
          this.topic,
          afterIndex,
          max,
        )
        .toArray();
      const collected: Array<{ index: number; item: T }> = [];
      for (const row of rows) {
        try {
          const parsed: unknown = JSON.parse(row.payload);
          if (this.isEntry(parsed)) collected.push({ index: row.seq, item: parsed });
        } catch {
          /* Skip invalid JSON */
        }
      }
      return collected;
    }
    if (!this.kv) {
      return this.inMemoryEntries
        .filter((entry) => entry.index > afterIndex)
        .slice(0, max)
        .map((entry) => ({ index: entry.index, item: clone(entry.item) }));
    }
    const indexes = (await this.resolveIndexes(afterIndex)).slice(0, max);
    const collected = await this.readIndexes(indexes, undefined, options?.cached ?? false);
    return collected.sort((a, b) => a.index - b.index);
  }

  private async readIndexes(
    indexes: number[],
    filter?: (item: T) => boolean,
    cached = true,
  ): Promise<Array<{ index: number; item: T }>> {
    const collected: Array<{ index: number; item: T }> = [];

    /* Entries are append-only and never rewritten, so a short edge cache absorbs
     * repeated scans of the same window. 60s is the KV minimum; it also caches
     * misses, which bounds how quickly another isolate's fresh append becomes
     * visible here — acceptable for list views, so latest() stays uncached. */
    const raws = await readKvValues(
      this.kv!,
      indexes.map((index) => this.toKey(index)),
      cached ? { cacheTtl: 60 } : undefined,
    );

    for (let i = 0; i < indexes.length; i++) {
      const raw = raws[i];
      if (!raw) continue;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (!this.isEntry(parsed)) continue;
        if (filter && !filter(parsed)) continue;
        const index = indexes[i];
        if (index === undefined) continue;
        collected.push({ index, item: parsed });
      } catch {
        /* Skip invalid JSON */
      }
    }

    return collected;
  }

  async latestIndex(): Promise<number | null> {
    await this.persistQueue;
    if (this.sql) {
      this.ensureSqlSchema(this.sql);
      const rows = this.sql
        .exec<{ max_seq: number | null }>("SELECT MAX(seq) AS max_seq FROM durable_event_log WHERE topic = ?", this.topic)
        .toArray();
      const maxSeq = rows[0]?.max_seq;
      return typeof maxSeq === "number" && Number.isFinite(maxSeq) ? maxSeq : null;
    }
    if (!this.kv) {
      return this.inMemoryEntries.at(-1)?.index ?? null;
    }
    const currentRaw = await this.kv.get(this.indexKey);
    if (currentRaw === null) return null;
    const parsed = Number.parseInt(currentRaw, 10);
    return Number.isNaN(parsed) ? null : parsed;
  }

  async latest(): Promise<T | null> {
    await this.persistQueue;
    if (this.sql) {
      this.ensureSqlSchema(this.sql);
      const rows = this.sql
        .exec<{ payload: string }>(
          "SELECT payload FROM durable_event_log WHERE topic = ? ORDER BY seq DESC LIMIT 1",
          this.topic,
        )
        .toArray();
      const raw = rows[0]?.payload;
      if (!raw) return null;
      const entry = parseStoredJson(raw, (value) => (this.isEntry(value) ? value : null));
      return entry ? clone(entry) : null;
    }
    if (!this.kv) {
      const last = this.inMemoryEntries[this.inMemoryEntries.length - 1];
      return last ? clone(last.item) : null;
    }

    const currentRaw = await this.kv.get(this.indexKey);
    const current = currentRaw ? Number.parseInt(currentRaw, 10) : -1;
    if (current < 0 || Number.isNaN(current)) return null;

    const entry = parseStoredJson(await this.kv.get(this.toKey(current)), (value) =>
      this.isEntry(value) ? value : null);
    return entry ? clone(entry) : null;
  }
}
