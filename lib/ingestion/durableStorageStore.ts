/**
 * An `IngestionStore` over a Durable Object's storage.
 *
 * When the Durable Object runs on SQLite-backed storage (`storage.sql`, as declared in
 * `cloudflare.config.ts`), snapshots, the materialized model, and the refresh lock are
 * stored in native indexed SQLite tables with atomic transactions and single-query range
 * scans. On first access, any legacy KV-API materialized model is migrated seamlessly.
 * When `storage.sql` is absent (e.g., Map-backed test doubles), the KV-style storage
 * methods are used instead.
 */
import type { IngestionStore, StoredMaterializedRecord, StoredSnapshotRecord } from "./store";
import type { MaterializedSignalReadModel, SignalEntitySnapshot } from "./types";
import { buildLineage } from "../storage/lineage";
import { isStoredMaterializedRecord, isStoredSnapshotRecord } from "./storedRecords";

/** Minimal structural subset of Cloudflare's Durable Object `SqlStorage`. */
export interface SqlStorageLike {
  exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): { toArray(): T[] };
}

/**
 * The subset of DurableObjectStorage this store uses, typed against `unknown` so reads are
 * narrowed here rather than asserted. The real storage's generic methods satisfy it as-is.
 */
export interface CoordinatorStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  list(options?: { prefix?: string; start?: string; limit?: number }): Promise<Map<string, unknown>>;
  transaction?<T>(closure: (txn: CoordinatorStorage) => Promise<T>): Promise<T>;
  sql?: SqlStorageLike;
}

const SNAPSHOT_PREFIX = "snapshot:";
const SNAPSHOT_INDEX_KEY = "snapshot-index";
const MATERIALIZED_KEY = "materialized";
const REFRESH_LOCK_KEY = "refresh-lock";

/** Same window as the KV store: the newest slice is all any reader needs (see RECENT_HISTORY_WINDOW_DAYS). */
const DEFAULT_SNAPSHOT_READ_LIMIT = 1500;

/** Zero-padded so lexical order (which `list` uses) is numeric order. */
const snapshotKey = (sequence: number) => `${SNAPSHOT_PREFIX}${String(sequence).padStart(12, "0")}`;

type RefreshLock = { expiresAt: number };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isRefreshLock = (value: unknown): value is RefreshLock => isRecord(value) && typeof value.expiresAt === "number";

const readIndex = async (storage: CoordinatorStorage) => {
  const value = await storage.get(SNAPSHOT_INDEX_KEY);
  return typeof value === "number" && Number.isFinite(value) ? value : -1;
};

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export class DurableStorageIngestionStore implements IngestionStore {
  private sqlInitialized = false;
  private migratedLegacyMaterialized = false;

  constructor(
    private readonly storage: CoordinatorStorage,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private ensureSqlSchema(sql: SqlStorageLike) {
    if (this.sqlInitialized) return;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS ingest_snapshots (
        sequence INTEGER PRIMARY KEY,
        signal_key TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ingest_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    this.sqlInitialized = true;
  }

  private sqlLatestSequence(sql: SqlStorageLike): number {
    this.ensureSqlSchema(sql);
    const rows = sql.exec<{ max_seq: number | null }>("SELECT MAX(sequence) AS max_seq FROM ingest_snapshots").toArray();
    const maxSeq = rows[0]?.max_seq;
    return typeof maxSeq === "number" && Number.isFinite(maxSeq) ? maxSeq : -1;
  }

  async appendSnapshots(snapshots: SignalEntitySnapshot[]) {
    if (snapshots.length === 0) {
      return;
    }

    const sql = this.storage.sql;
    if (sql) {
      this.ensureSqlSchema(sql);
      let sequence = this.sqlLatestSequence(sql);
      for (const snapshot of snapshots) {
        sequence += 1;
        const record: StoredSnapshotRecord = { ...buildLineage("source-ingested-at"), sequence, snapshot };
        sql.exec(
          "INSERT INTO ingest_snapshots (sequence, signal_key, payload) VALUES (?, ?, ?)",
          sequence,
          snapshot.signalKey,
          JSON.stringify(record),
        );
      }
      return;
    }

    const write = async (storage: CoordinatorStorage) => {
      let sequence = await readIndex(storage);
      for (const snapshot of snapshots) {
        sequence += 1;
        const record: StoredSnapshotRecord = { ...buildLineage("source-ingested-at"), sequence, snapshot };
        await storage.put(snapshotKey(sequence), record);
      }
      await storage.put(SNAPSHOT_INDEX_KEY, sequence);
    };

    // One transaction: the index never points past a record that was not written.
    if (this.storage.transaction) {
      await this.storage.transaction(write);
    } else {
      await write(this.storage);
    }
  }

  async readSnapshots(options?: { cursor?: string | null; limit?: number }) {
    const threshold = options?.cursor ? Number.parseInt(options.cursor, 10) : -1;
    const after = Number.isNaN(threshold) ? -1 : threshold;

    const sql = this.storage.sql;
    if (sql) {
      this.ensureSqlSchema(sql);
      const rows = options?.limit === undefined
        ? sql
            .exec<{ payload: string }>(
              "SELECT payload FROM (SELECT sequence, payload FROM ingest_snapshots WHERE sequence > ? ORDER BY sequence DESC LIMIT ?) ORDER BY sequence ASC",
              after,
              DEFAULT_SNAPSHOT_READ_LIMIT,
            )
            .toArray()
        : sql
            .exec<{ payload: string }>(
              "SELECT payload FROM ingest_snapshots WHERE sequence > ? ORDER BY sequence ASC LIMIT ?",
              after,
              Math.max(0, options.limit),
            )
            .toArray();
      return rows
        .map((row) => parseJson(row.payload))
        .filter(isStoredSnapshotRecord)
        .map((record) => record.snapshot);
    }

    const latest = await readIndex(this.storage);
    if (latest < 0) {
      return [];
    }

    // An explicit limit is a forward page from the cursor; without one, read the newest
    // window so the cost stays flat as the object fills.
    const from = options?.limit === undefined
      ? Math.max(after + 1, latest - DEFAULT_SNAPSHOT_READ_LIMIT + 1, 0)
      : Math.max(after + 1, 0);
    const count = options?.limit === undefined ? latest - from + 1 : Math.min(options.limit, latest - from + 1);
    if (count <= 0) {
      return [];
    }

    const page = await this.storage.list({ prefix: SNAPSHOT_PREFIX, start: snapshotKey(from), limit: count });
    return [...page.values()]
      .filter(isStoredSnapshotRecord)
      .sort((left, right) => left.sequence - right.sequence)
      .map((record) => record.snapshot);
  }

  async readLatestMaterialized(): Promise<MaterializedSignalReadModel | null> {
    const sql = this.storage.sql;
    if (sql) {
      this.ensureSqlSchema(sql);
      const rows = sql.exec<{ value: string }>("SELECT value FROM ingest_kv WHERE key = ?", MATERIALIZED_KEY).toArray();
      const raw = rows[0]?.value;
      if (raw !== undefined) {
        const parsed = parseJson(raw);
        return isStoredMaterializedRecord(parsed) ? parsed.model : null;
      }
      // Seamless one-time read fallback if a pre-SQLite DO key still exists.
      const legacy = await this.storage.get(MATERIALIZED_KEY);
      if (isStoredMaterializedRecord(legacy)) {
        sql.exec("INSERT OR REPLACE INTO ingest_kv (key, value) VALUES (?, ?)", MATERIALIZED_KEY, JSON.stringify(legacy));
        this.migratedLegacyMaterialized = true;
        return legacy.model;
      }
      return null;
    }

    const stored = await this.storage.get(MATERIALIZED_KEY);
    return isStoredMaterializedRecord(stored) ? stored.model : null;
  }

  async writeLatestMaterialized(model: MaterializedSignalReadModel) {
    const stored: StoredMaterializedRecord = { ...buildLineage("request-received-at"), model };
    const sql = this.storage.sql;
    if (sql) {
      this.ensureSqlSchema(sql);
      sql.exec("INSERT OR REPLACE INTO ingest_kv (key, value) VALUES (?, ?)", MATERIALIZED_KEY, JSON.stringify(stored));
      return;
    }
    await this.storage.put(MATERIALIZED_KEY, stored);
  }

  backendStatus() {
    return "durable" as const;
  }

  storageMode(): "sqlite" | "kv" {
    return this.storage.sql ? "sqlite" : "kv";
  }

  wasLegacyMaterializedMigrated(): boolean {
    return this.migratedLegacyMaterialized;
  }

  /**
   * Real mutual exclusion: the object runs one request at a time, so the read and the write
   * below cannot interleave with another isolate's. The TTL still bounds a holder that dies.
   */
  async acquireRefreshLock(ttlSeconds: number) {
    const now = this.now();
    const sql = this.storage.sql;
    if (sql) {
      this.ensureSqlSchema(sql);
      const rows = sql.exec<{ value: string }>("SELECT value FROM ingest_kv WHERE key = ?", REFRESH_LOCK_KEY).toArray();
      const held = rows[0]?.value !== undefined ? parseJson(rows[0].value) : null;
      if (isRefreshLock(held) && held.expiresAt > now) {
        return false;
      }
      const lock: RefreshLock = { expiresAt: now + Math.max(1, ttlSeconds) * 1000 };
      sql.exec("INSERT OR REPLACE INTO ingest_kv (key, value) VALUES (?, ?)", REFRESH_LOCK_KEY, JSON.stringify(lock));
      return true;
    }

    const held = await this.storage.get(REFRESH_LOCK_KEY);
    if (isRefreshLock(held) && held.expiresAt > now) {
      return false;
    }
    const lock: RefreshLock = { expiresAt: now + Math.max(1, ttlSeconds) * 1000 };
    await this.storage.put(REFRESH_LOCK_KEY, lock);
    return true;
  }

  async latestSnapshotSequence() {
    const sql = this.storage.sql;
    if (sql) {
      return this.sqlLatestSequence(sql);
    }
    return readIndex(this.storage);
  }
}
