/**
 * Shape checks for what the ingestion stores read back: JSON out of KV, or a value out of
 * the coordinator's storage, written by an earlier deploy. They establish the shape rather
 * than validate every field; anything else in a slot is skipped rather than served.
 *
 * Shared by the KV store (`./store.ts`) and the coordinator's store
 * (`./durableStorageStore.ts`), which each kept a copy.
 */
import type { StoredMaterializedRecord, StoredSnapshotRecord } from "./store";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

export const isStoredSnapshotRecord = (value: unknown): value is StoredSnapshotRecord =>
  isRecord(value) && typeof value.sequence === "number" && isRecord(value.snapshot) && typeof value.snapshot.signalKey === "string";

export const isStoredMaterializedRecord = (value: unknown): value is StoredMaterializedRecord =>
  isRecord(value) && isRecord(value.model) && isRecord(value.model.signals);
