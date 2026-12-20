/**
 * Worker-side `IngestionStore` that delegates to the `IngestCoordinator` Durable Object over
 * its stub. Prefers direct Durable Object RPC methods when present on the stub and falls back
 * to HTTP `fetch()` for legacy or mock stubs.
 */
import {
  COORDINATOR_OBJECT_NAME,
  COORDINATOR_ORIGIN,
  COORDINATOR_ROUTES,
  isCoordinatorNamespace,
  type CoordinatorNamespace,
  type CoordinatorStatus,
  type CoordinatorStub,
  type MaterializedResponse,
  type RefreshLockRequest,
  type RefreshLockResponse,
  type SnapshotsResponse,
} from "./coordinatorProtocol";
import type { IngestionStore, IngestionStoreStatus } from "./store";
import { getRequestBinding } from "../runtime/requestContext";
import { readSetting } from "../runtime/settings";
import type { MaterializedSignalReadModel, SignalEntitySnapshot } from "./types";

const INGEST_COORDINATOR_FLAG = "WHETHER_INGEST_COORDINATOR";
const INGEST_COORDINATOR_BINDING = "INGEST_COORDINATOR";

const readFlag = (): boolean => readSetting(INGEST_COORDINATOR_FLAG, { trim: false }) === "1";

/** The namespace, when this deployment has opted in and the binding is installed; otherwise null. */
export const resolveIngestCoordinatorNamespace = (): CoordinatorNamespace | null => {
  if (!readFlag()) return null;
  const binding: unknown = getRequestBinding(INGEST_COORDINATOR_BINDING);
  return isCoordinatorNamespace(binding) ? binding : null;
};

export const coordinatorStubFor = (namespace: CoordinatorNamespace): CoordinatorStub =>
  namespace.get(namespace.idFromName(COORDINATOR_OBJECT_NAME));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

const isMaterializedModel = (value: unknown): value is MaterializedSignalReadModel =>
  isRecord(value) && typeof value.asOf === "string" && isRecord(value.signals);

const isSnapshotList = (value: unknown): value is SignalEntitySnapshot[] =>
  Array.isArray(value) && value.every((entry) => isRecord(entry) && typeof entry.signalKey === "string");

const parseMaterializedResponse = (body: unknown): MaterializedResponse["model"] => {
  if (!isRecord(body) || !("model" in body)) throw new Error("ingest coordinator returned no model field");
  if (body.model === null) return null;
  if (!isMaterializedModel(body.model)) throw new Error("ingest coordinator returned a malformed model");
  return body.model;
};

const parseSnapshotsResponse = (body: unknown): SnapshotsResponse["snapshots"] => {
  if (!isRecord(body) || !isSnapshotList(body.snapshots)) throw new Error("ingest coordinator returned malformed snapshots");
  return body.snapshots;
};

const parseRefreshLockResponse = (body: unknown): RefreshLockResponse["acquired"] => {
  if (!isRecord(body) || typeof body.acquired !== "boolean") throw new Error("ingest coordinator returned a malformed lock reply");
  return body.acquired;
};

const parseCoordinatorStatus = (body: unknown): CoordinatorStatus => {
  if (!isRecord(body)) throw new Error("ingest coordinator returned a malformed status");
  const storage = body.storage === "sqlite" || body.storage === "kv" ? body.storage : null;
  if (
    body.backend !== "durable-object" ||
    storage === null ||
    typeof body.hasModel !== "boolean" ||
    typeof body.latestSnapshotSequence !== "number" ||
    (body.nextAlarmAt !== null && typeof body.nextAlarmAt !== "string") ||
    typeof body.legacyMaterializedMigrated !== "boolean"
  ) {
    throw new Error("ingest coordinator returned a malformed status");
  }
  return {
    backend: "durable-object",
    storage,
    hasModel: body.hasModel,
    latestSnapshotSequence: body.latestSnapshotSequence,
    nextAlarmAt: body.nextAlarmAt,
    legacyMaterializedMigrated: body.legacyMaterializedMigrated,
  };
};

export class IngestCoordinatorStore implements IngestionStore {
  constructor(private readonly stub: CoordinatorStub | (() => CoordinatorStub)) {}

  private resolveStub(): CoordinatorStub {
    return typeof this.stub === "function" ? this.stub() : this.stub;
  }

  private async send(stub: CoordinatorStub, path: string, init?: RequestInit): Promise<Response> {
    const response = await stub.fetch(new Request(`${COORDINATOR_ORIGIN}${path}`, init));
    if (!response.ok) {
      throw new Error(`ingest coordinator ${init?.method ?? "GET"} ${path} failed (HTTP ${response.status})`);
    }
    return response;
  }

  /** Every body is parsed by a narrowing function rather than asserted; a malformed reply is an error, not a lie. */
  private async read<T>(stub: CoordinatorStub, path: string, parse: (body: unknown) => T, init?: RequestInit): Promise<T> {
    const response = await this.send(stub, path, init);
    return parse(await response.json());
  }

  private json(body: unknown, method: string): RequestInit {
    return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
  }

  async appendSnapshots(snapshots: SignalEntitySnapshot[]) {
    if (snapshots.length === 0) return;
    const stub = this.resolveStub();
    if (typeof stub.appendSnapshots === "function") {
      await stub.appendSnapshots(snapshots);
      return;
    }
    await this.send(stub, COORDINATOR_ROUTES.snapshots, this.json({ snapshots }, "POST"));
  }

  async readSnapshots(options?: { cursor?: string | null; limit?: number }) {
    const stub = this.resolveStub();
    if (typeof stub.readSnapshots === "function") {
      return stub.readSnapshots(options);
    }
    const query = new URLSearchParams();
    if (options?.cursor) query.set("cursor", options.cursor);
    if (options?.limit !== undefined) query.set("limit", String(options.limit));
    const suffix = query.size > 0 ? `?${query.toString()}` : "";
    return this.read(stub, `${COORDINATOR_ROUTES.snapshots}${suffix}`, parseSnapshotsResponse);
  }

  async readLatestMaterialized() {
    const stub = this.resolveStub();
    if (typeof stub.readLatestMaterialized === "function") {
      return stub.readLatestMaterialized();
    }
    return this.read(stub, COORDINATOR_ROUTES.materialized, parseMaterializedResponse);
  }

  async writeLatestMaterialized(model: MaterializedSignalReadModel) {
    const stub = this.resolveStub();
    if (typeof stub.writeLatestMaterialized === "function") {
      await stub.writeLatestMaterialized(model);
      return;
    }
    await this.send(stub, COORDINATOR_ROUTES.materialized, this.json({ model }, "PUT"));
  }

  backendStatus() {
    return "durable" as const;
  }

  async status(): Promise<IngestionStoreStatus> {
    const stub = this.resolveStub();
    const status = typeof stub.status === "function"
      ? await stub.status()
      : await this.read(stub, COORDINATOR_ROUTES.status, parseCoordinatorStatus);
    return {
      backend: "durable-object",
      storage: status.storage,
      hasModel: status.hasModel,
      latestSnapshotSequence: status.latestSnapshotSequence,
      nextAlarmAt: status.nextAlarmAt,
      legacyMaterializedMigrated: status.legacyMaterializedMigrated,
    };
  }

  async acquireRefreshLock(ttlSeconds: number) {
    const stub = this.resolveStub();
    if (typeof stub.acquireRefreshLock === "function") {
      return stub.acquireRefreshLock(ttlSeconds);
    }
    const body: RefreshLockRequest = { ttlSeconds };
    return this.read(stub, COORDINATOR_ROUTES.refreshLock, parseRefreshLockResponse, this.json(body, "POST"));
  }
}
