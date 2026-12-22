/**
 * IngestCoordinator — the SQLite-backed Durable Object that owns the materialized signal
 * model for one deployment: its snapshots, its refresh lock, and its refresh schedule.
 *
 * Extends `DurableObject` from `cloudflare:workers` so Worker callers invoke typed RPC
 * methods directly without HTTP/JSON serialization overhead, while retaining `fetch()` as
 * a compatibility route surface for diagnostics and plain HTTP stubs.
 */
import { DurableObject } from "cloudflare:workers";
import { COORDINATOR_ROUTES, type CoordinatorStatus, type RefreshResponse } from "../lib/ingestion/coordinatorProtocol";
import { DurableStorageIngestionStore, type CoordinatorStorage } from "../lib/ingestion/durableStorageStore";
import { noticeOverdueRuns } from "../lib/delivery/overdueRuns";
import { ingestCanonicalSignals, resolveSignalFamiliesToRefresh } from "../lib/ingestion/materialized";
import type { MaterializedSignalReadModel, SignalEntitySnapshot } from "../lib/ingestion/types";
import { runWithRequestContext } from "../lib/runtime/requestContext";

/**
 * How often the object checks for due families. Each check ingests only what
 * `resolveSignalFamiliesToRefresh` says is due (the shortest poll window is two hours), so an
 * hourly alarm costs one storage read most of the time and keeps the model current enough
 * that the read path never has to refresh anything itself.
 */
export const REFRESH_ALARM_INTERVAL_MS = 60 * 60 * 1000;

type CoordinatorAlarmStorage = CoordinatorStorage & {
  getAlarm(): Promise<number | null>;
  setAlarm(scheduledTime: number): Promise<void>;
};

type CoordinatorState = {
  storage: CoordinatorAlarmStorage;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/* The bodies come from this codebase's own client, so the checks establish the shape rather
   than validate every field; a malformed body is a 400, not a stored corruption. */
const isMaterializedModel = (value: unknown): value is MaterializedSignalReadModel =>
  isRecord(value) && typeof value.asOf === "string" && isRecord(value.signals);

const isSnapshotList = (value: unknown): value is SignalEntitySnapshot[] =>
  Array.isArray(value) && value.every((entry) => isRecord(entry) && typeof entry.signalKey === "string");

type CoordinatorOptions = {
  /** Upstream fetch, injectable for tests. Defaults to the global fetch. */
  fetcher?: typeof fetch;
  now?: () => number;
};

export class IngestCoordinator extends DurableObject {
  private readonly store: DurableStorageIngestionStore;
  private readonly fetcher: typeof fetch;
  private readonly coordinatorState: CoordinatorState;
  private readonly coordinatorEnv: object | null;

  constructor(
    state: CoordinatorState,
    env?: unknown,
    options: CoordinatorOptions = {},
  ) {
    super(state, env);
    this.coordinatorState = state;
    this.coordinatorEnv = typeof env === "object" && env !== null ? env : null;
    this.fetcher = options.fetcher ?? fetch;
    this.store = new DurableStorageIngestionStore(state.storage, options.now);
  }

  private withEnv<T>(fn: () => T): T {
    return this.coordinatorEnv ? runWithRequestContext({ env: this.coordinatorEnv }, fn) : fn();
  }

  /** Typed Durable Object RPC methods. */
  async readLatestMaterialized(): Promise<MaterializedSignalReadModel | null> {
    return this.withEnv(() => this.store.readLatestMaterialized());
  }

  async writeLatestMaterialized(model: MaterializedSignalReadModel): Promise<void> {
    return this.withEnv(async () => {
      await this.store.writeLatestMaterialized(model);
      await this.ensureAlarm();
    });
  }

  async appendSnapshots(snapshots: SignalEntitySnapshot[]): Promise<void> {
    return this.withEnv(() => this.store.appendSnapshots(snapshots));
  }

  async readSnapshots(options?: { cursor?: string | null; limit?: number }): Promise<SignalEntitySnapshot[]> {
    return this.withEnv(() => this.store.readSnapshots(options));
  }

  async acquireRefreshLock(ttlSeconds = 120): Promise<boolean> {
    return this.withEnv(() => this.store.acquireRefreshLock(ttlSeconds));
  }

  async refresh(): Promise<RefreshResponse> {
    return this.withEnv(async () => {
      const refreshed = await this.refreshDueFamilies();
      await this.ensureAlarm();
      return refreshed;
    });
  }

  async status(): Promise<CoordinatorStatus> {
    return this.withEnv(async () => {
      const nextAlarm = await this.coordinatorState.storage.getAlarm();
      return {
        backend: "durable-object",
        storage: this.store.storageMode(),
        hasModel: (await this.store.readLatestMaterialized()) !== null,
        latestSnapshotSequence: await this.store.latestSnapshotSequence(),
        nextAlarmAt: nextAlarm === null ? null : new Date(nextAlarm).toISOString(),
        legacyMaterializedMigrated: this.store.wasLegacyMaterializedMigrated(),
      };
    });
  }

  /** Compatibility HTTP router over the same RPC surface. */
  async fetch(request: Request): Promise<Response> {
    return this.withEnv(async () => {
      const url = new URL(request.url);
      const route = `${request.method} ${url.pathname}`;

      try {
        switch (route) {
          case `GET ${COORDINATOR_ROUTES.materialized}`:
            return json({ model: await this.readLatestMaterialized() });

          case `PUT ${COORDINATOR_ROUTES.materialized}`: {
            const body: unknown = await request.json();
            if (!isRecord(body) || !isMaterializedModel(body.model)) {
              return json({ error: "expected { model }" }, 400);
            }
            await this.writeLatestMaterialized(body.model);
            return new Response(null, { status: 204 });
          }

          case `POST ${COORDINATOR_ROUTES.snapshots}`: {
            const body: unknown = await request.json();
            if (!isRecord(body) || !isSnapshotList(body.snapshots)) {
              return json({ error: "expected { snapshots: [] }" }, 400);
            }
            await this.appendSnapshots(body.snapshots);
            return new Response(null, { status: 204 });
          }

          case `GET ${COORDINATOR_ROUTES.snapshots}`: {
            const limitParam = url.searchParams.get("limit");
            const limit = limitParam === null ? undefined : Number.parseInt(limitParam, 10);
            const snapshots = await this.readSnapshots({
              cursor: url.searchParams.get("cursor"),
              limit: limit !== undefined && Number.isFinite(limit) ? limit : undefined,
            });
            return json({ snapshots });
          }

          case `POST ${COORDINATOR_ROUTES.refreshLock}`: {
            const body: unknown = await request.json();
            const ttlSeconds = isRecord(body) && typeof body.ttlSeconds === "number" ? body.ttlSeconds : 120;
            return json({ acquired: await this.acquireRefreshLock(ttlSeconds) });
          }

          case `POST ${COORDINATOR_ROUTES.refresh}`:
            return json(await this.refresh());

          case `GET ${COORDINATOR_ROUTES.status}`:
            return json(await this.status());

          default:
            return json({ error: `no route for ${route}` }, 404);
        }
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : String(error) }, 500);
      }
    });
  }

  /**
   * The alarm is the object's own schedule: refresh what is due, then arm the next check. It
   * also watches the cron triggers, which cannot report their own absence.
   */
  async alarm(): Promise<void> {
    return this.withEnv(async () => {
      try {
        await noticeOverdueRuns();
        await this.refreshDueFamilies();
      } finally {
        await this.coordinatorState.storage.setAlarm(Date.now() + REFRESH_ALARM_INTERVAL_MS);
      }
    });
  }

  private async ensureAlarm() {
    if ((await this.coordinatorState.storage.getAlarm()) === null) {
      await this.coordinatorState.storage.setAlarm(Date.now() + REFRESH_ALARM_INTERVAL_MS);
    }
  }

  private async refreshDueFamilies(): Promise<RefreshResponse> {
    const model = await this.store.readLatestMaterialized();
    const families = resolveSignalFamiliesToRefresh(model);
    if (families.length === 0) {
      return { refreshed: [] };
    }
    await ingestCanonicalSignals({ fetcher: this.fetcher, store: this.store, families });
    return { refreshed: [...families] };
  }
}
