import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";
import { z } from "zod";
import { KEEP_DAYS, LATEST_BACKUP_KEY, backUpSavedData, type BackupBucket } from "../../lib/backup/savedDataBackup";
import { countByKind, entriesToRestore, readBackupFile } from "../../scripts/restore-backup";
import { FakeKv } from "../fixtures/fakeKv";

/* Every address here is made up, on a domain reserved for examples. */
const subscriber = (index: number, active = true) => JSON.stringify({ email: `reader${index}@example.com`, token: `token-${index}`, verified: true, active });

class PrivateBucket implements BackupBucket {
  objects = new Map<string, Uint8Array>();
  deleted: string[] = [];
  async get(key: string) {
    const body = this.objects.get(key);
    return body ? { text: async () => new TextDecoder().decode(body) } : null;
  }
  async put(key: string, value: ArrayBuffer | string, options?: { sha256?: string }) {
    const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
    if (options?.sha256) {
      const digest = createHash("sha256").update(bytes).digest("hex");
      if (digest !== options.sha256) throw new Error("The SHA-256 checksum you specified did not match what we received.");
    }
    this.objects.set(key, bytes);
  }
  /** Two to a page, so a caller that ignores the cursor misses the rest. */
  async list({ prefix, cursor }: { prefix: string; cursor?: string }) {
    const keys = [...this.objects.keys()].filter((key) => key.startsWith(prefix)).sort();
    const start = Number(cursor ?? 0);
    const truncated = start + 2 < keys.length;
    return { objects: keys.slice(start, start + 2).map((key) => ({ key })), truncated, ...(truncated ? { cursor: String(start + 2) } : {}) };
  }
  async delete(keys: string[]) {
    this.deleted.push(...keys);
    for (const key of keys) this.objects.delete(key);
  }
  copies = () => [...this.objects.keys()].filter((key) => key.startsWith("kv/")).sort();
  latestCopy() {
    const { key } = z.object({ key: z.string() }).parse(JSON.parse(new TextDecoder().decode(this.objects.get(LATEST_BACKUP_KEY))));
    const body = this.objects.get(key);
    assert.ok(body, "latest.json names a copy that exists");
    return readBackupFile(body);
  }
}

const siteWith = (subscribers: number) => {
  const kv = new FakeKv();
  for (let index = 0; index < subscribers; index += 1) {
    kv.entries.set(`email:sub:reader${index}@example.com`, subscriber(index));
    kv.entries.set(`email:token:token-${index}`, `reader${index}@example.com`);
  }
  return kv;
};
const day = (offset: number) => new Date(Date.UTC(2026, 11, 24 + offset, 2, 3, 11));

describe("the daily backup of saved data", () => {
  it("copies what only the site holds, and leaves out what it fetches again", async () => {
    const kv = siteWith(3);
    kv.entries.set("slack:sub:abc", "{}");
    kv.entries.set("something-new:1", "a kind of record this module has never heard of");
    kv.entries.set("snapshot:latest", "{}");
    for (const rebuilt of ["ingestion:snapshot:1", "comps:basket:v1", "company:sec:ticker:v1:X", "companies:filing:v2:X", "artifact:brief-screenshot:latest", "snapshot:2026-12-22:abc", "ops:last-run:daily", "seo:indexnow:submitted-lastmod"]) {
      kv.entries.set(rebuilt, "rebuilt");
    }
    const bucket = new PrivateBucket();
    assert.deepEqual(await backUpSavedData({ kv, bucket, now: day(0) }), { ok: true });

    const copy = bucket.latestCopy();
    assert.equal(copy.createdAt, day(0).toISOString());
    assert.deepEqual(copy.entries.map(({ key }) => key).filter((key) => !key.startsWith("email:")), ["slack:sub:abc", "something-new:1", "snapshot:latest"]);
    assert.equal(copy.entries.find(({ key }) => key === "email:sub:reader1@example.com")?.value, subscriber(1));
    assert.deepEqual(bucket.copies(), ["kv/2026-12-24T02-03-11Z.json.gz"]);
  });

  it("puts no address, token or key in the file that says which copy is newest", async () => {
    const bucket = new PrivateBucket();
    await backUpSavedData({ kv: siteWith(3), bucket, now: day(0) });
    const manifest = new TextDecoder().decode(bucket.objects.get(LATEST_BACKUP_KEY));
    assert.doesNotMatch(manifest, /@|token-|email:/);
    assert.match(manifest, /"subscribers":3/);
  });

  it("says when a list shrank, keeps the last good copy as the newest, and names nobody", async () => {
    const bucket = new PrivateBucket();
    const kv = siteWith(12);
    await backUpSavedData({ kv, bucket, now: day(0) });
    for (let index = 0; index < 5; index += 1) kv.entries.delete(`email:sub:reader${index}@example.com`);

    const result = await backUpSavedData({ kv, bucket, now: day(1) });
    assert.equal(result.ok, false);
    assert.match(result.error ?? "", /subscribers went from 12 to 7/);
    assert.match(result.error ?? "", /kv\/2026-12-24T02-03-11Z\.json\.gz/);
    assert.doesNotMatch(result.error ?? "", /@/);
    assert.equal(bucket.latestCopy().createdAt, day(0).toISOString());
    /* Still said the next day: the email is not a one-time chance. */
    assert.equal((await backUpSavedData({ kv, bucket, now: day(2) })).ok, false);
  });

  it("takes a couple of deletions, and people leaving, as ordinary", async () => {
    const bucket = new PrivateBucket();
    const kv = siteWith(12);
    await backUpSavedData({ kv, bucket, now: day(0) });
    kv.entries.delete("email:sub:reader0@example.com");
    kv.entries.delete("email:sub:reader1@example.com");
    for (let index = 2; index < 12; index += 1) kv.entries.set(`email:sub:reader${index}@example.com`, subscriber(index, false));
    assert.deepEqual(await backUpSavedData({ kv, bucket, now: day(1) }), { ok: true });
  });

  it("makes no copy of an empty store, and deletes nothing that day", async () => {
    const bucket = new PrivateBucket();
    await backUpSavedData({ kv: siteWith(3), bucket, now: day(0) });
    const result = await backUpSavedData({ kv: new FakeKv(), bucket, now: day(60) });
    assert.match(result.error ?? "", /saved data is empty\. kv\/2026-12-24T02-03-11Z\.json\.gz is the last good copy/);
    assert.equal(bucket.copies().length, 1);
    assert.deepEqual(bucket.deleted, []);
  });

  it("deletes copies older than the privacy page allows, and always keeps the newest seven", async () => {
    const bucket = new PrivateBucket();
    const kv = siteWith(3);
    for (let offset = 0; offset <= KEEP_DAYS + 3; offset += 1) await backUpSavedData({ kv, bucket, now: day(offset) });
    const oldest = bucket.copies()[0] ?? "";
    assert.equal(oldest, `kv/${day(4).toISOString().slice(0, 10)}T02-03-11Z.json.gz`);
    /* Back after a year of not running: the copies from before are old, and they are all there is. */
    await backUpSavedData({ kv, bucket, now: day(400) });
    assert.equal(bucket.copies().length, 7);
    assert.ok(readFileSync("app/privacy/page.tsx", "utf8").includes(`${KEEP_DAYS} days`), "the privacy page says how long");
  });

  it("fails when it is not connected, instead of passing with no copy made", async () => {
    assert.match((await backUpSavedData({ kv: siteWith(1), bucket: null })).error ?? "", /no backup bucket/);
    assert.match((await backUpSavedData({ kv: null, bucket: new PrivateBucket() })).error ?? "", /no saved-data store/);
  });
});

describe("restoring a backup", () => {
  it("puts back what is missing and never writes over a newer record", async () => {
    const kv = siteWith(4);
    const bucket = new PrivateBucket();
    await backUpSavedData({ kv, bucket, now: day(0) });

    /* After the copy: reader 1 leaves, and readers 2 and 3 are lost. */
    kv.entries.set("email:sub:reader1@example.com", subscriber(1, false));
    kv.entries.delete("email:sub:reader2@example.com");
    kv.entries.delete("email:sub:reader3@example.com");

    const missing = entriesToRestore(bucket.latestCopy(), new Set(kv.entries.keys()), day(1));
    assert.deepEqual(countByKind(missing), [["email:sub", 2]]);
    for (const { key, value } of missing) kv.entries.set(key, value);
    assert.equal(kv.entries.get("email:sub:reader1@example.com"), subscriber(1, false), "someone who left stays unsubscribed");
    assert.equal(kv.entries.get("email:sub:reader2@example.com"), subscriber(2));
  });

  it("leaves out records that have run out since the copy", () => {
    const inAnHour = Math.floor(day(0).getTime() / 1000) + 3600;
    const backup = { format: 1 as const, createdAt: day(0).toISOString(), entries: [{ key: "email:confirm:x", value: "reader@example.com", expiration: inAnHour }, { key: "alert:state", value: "{}" }] };
    assert.equal(entriesToRestore(backup, new Set(), day(0)).length, 2);
    assert.deepEqual(entriesToRestore(backup, new Set(), day(1)).map(({ key }) => key), ["alert:state"]);
  });

  it("counts by kind, so what it prints names nobody", () => {
    const kinds = countByKind([{ key: "email:sub:reader@example.com" }, { key: "email:sub:other@example.com" }, { key: "alert:state" }]);
    assert.deepEqual(kinds, [["alert", 1], ["email:sub", 2]]);
  });
});
