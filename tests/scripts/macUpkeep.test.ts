import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "bun:test";
import { backUpSavedData } from "../../lib/backup/savedDataBackup";
import { readBrowserChecks } from "../../lib/delivery/browserChecks";
import { readBackupFile } from "../../scripts/restore-backup";
import { signRequest } from "../../upkeep/browser-check/mac/r2.mjs";
import { fetchBackup, main } from "../../upkeep/browser-check/mac/run.mjs";
import { FakeKv } from "../fixtures/fakeKv";

const NOW = new Date("2026-12-28T23:00:00Z");

/** One bucket seen from both ends: the site writes copies to it and the Mac fetches them. */
class SharedBucket {
  files = new Map<string, Buffer>();
  site = {
    get: async (key: string) => {
      const body = this.files.get(key);
      return body ? { text: async () => body.toString("utf8") } : null;
    },
    put: async (key: string, value: ArrayBuffer | string) => {
      this.files.set(key, Buffer.from(typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value)));
    },
    list: async () => ({ objects: [], truncated: false }),
    delete: async () => {},
  };
  mac = {
    get: async (key: string) => this.files.get(key) ?? null,
    put: async (key: string, body: string) => this.files.set(key, Buffer.from(body)),
  };
}

const withBackup = async () => {
  const bucket = new SharedBucket();
  const kv = new FakeKv();
  await kv.put("email:sub:made-up", JSON.stringify({ email: "reader@example.com", verified: true }));
  const made = await backUpSavedData({ kv, bucket: bucket.site, now: new Date("2026-12-28T02:00:00Z") });
  assert.deepEqual(made, { ok: true });
  return bucket;
};
const newFolder = () => mkdtemp(join(tmpdir(), "whether-upkeep-"));
const fine = async () => ({ browser: "Safari 26.6", checked: 8, problems: [] });

describe("the Mac's copy of the backup", () => {
  it("is the site's own file, readable by its owner alone, and restorable", async () => {
    const { mac } = await withBackup();
    const folder = join(await newFolder(), "backups");
    assert.equal(await fetchBackup({ bucket: mac, folder, now: NOW }), "saved");
    const [name = ""] = await readdir(folder);
    assert.equal(name, "2026-12-28T02-00-00Z.json.gz");
    assert.equal((await stat(folder)).mode & 0o777, 0o700);
    assert.equal((await stat(join(folder, name))).mode & 0o777, 0o600);
    assert.deepEqual(readBackupFile(await readFile(join(folder, name))).entries.map(({ key }) => key), ["email:sub:made-up"]);
    assert.equal(await fetchBackup({ bucket: mac, folder, now: NOW }), "already here");
  });

  it("refuses a damaged copy, or a name that could write outside its folder, and keeps what it had", async () => {
    const folder = await newFolder();
    await writeFile(join(folder, "2026-10-01T02-00-00Z.json.gz"), "an old copy");
    const damaged = await withBackup();
    damaged.files.set("kv/2026-12-28T02-00-00Z.json.gz", Buffer.from("cut short"));
    await assert.rejects(fetchBackup({ bucket: damaged.mac, folder, now: NOW }), /arrived damaged/);
    const renamed = new SharedBucket();
    renamed.files.set("latest.json", Buffer.from(JSON.stringify({ key: "kv/../../../.zshrc", sha256: "" })));
    await assert.rejects(fetchBackup({ bucket: renamed.mac, folder, now: NOW }), /name this script does not know/);
    assert.deepEqual(await readdir(folder), ["2026-10-01T02-00-00Z.json.gz"]);
  });

  it("deletes copies past 35 days once a newer one is safe", async () => {
    const { mac } = await withBackup();
    const folder = await newFolder();
    for (const day of ["2026-11-01", "2026-12-20"]) await writeFile(join(folder, `${day}T02-00-00Z.json.gz`), "older copy");
    await writeFile(join(folder, "notes.txt"), "someone's own file");
    await fetchBackup({ bucket: mac, folder, now: NOW });
    assert.deepEqual((await readdir(folder)).sort(), ["2026-12-20T02-00-00Z.json.gz", "2026-12-28T02-00-00Z.json.gz", "notes.txt"]);
  });
});

describe("the Mac's weekly run", () => {
  it("runs once a week, and leaves a report the site reads", async () => {
    const bucket = await withBackup();
    const home = await newFolder();
    const run = (now: Date) => main({ home, now, bucket: bucket.mac, check: fine });
    assert.equal((await run(NOW))?.backup, "saved");
    assert.equal(await run(new Date("2026-12-29T23:00:00Z")), null, "ran again the next day");
    assert.ok(await run(new Date("2027-01-04T23:00:00Z")), "skipped the next week");
    /* The Cloudflare check reports too, or its silence would be the news. */
    const safari = bucket.files.get("browser-checks/safari.json");
    assert.ok(safari);
    bucket.files.set("browser-checks/webkit.json", safari);
    assert.deepEqual(await readBrowserChecks({ bucket: bucket.site, kv: new FakeKv(), now: new Date() }), { ok: true });
    assert.doesNotMatch(await readFile(join(home, "last-run"), "utf8"), /@/);
  });

  it("still saves the backup when Safari will not open, and the owner is told", async () => {
    const bucket = await withBackup();
    const check = async () => Promise.reject(new Error("safaridriver did not start."));
    const done = await main({ home: await newFolder(), now: NOW, bucket: bucket.mac, check });
    assert.equal(done?.backup, "saved");
    const { error = "" } = await readBrowserChecks({ bucket: bucket.site, kv: new FakeKv(), now: new Date() });
    assert.match(error, /The Safari check on your Mac had trouble: Safari could not be opened/);
  });

  it("tries again the next day when the report could not be left", async () => {
    const home = await newFolder();
    const offline = { get: async () => null, put: async () => Promise.reject(new Error("offline")) };
    await assert.rejects(main({ home, now: NOW, bucket: offline, check: fine }), /offline/);
    const bucket = await withBackup();
    assert.ok(await main({ home, now: new Date("2026-12-29T23:00:00Z"), bucket: bucket.mac, check: fine }));
  });
});

describe("signing a request to R2", () => {
  it("matches what curl --aws-sigv4 sends for the same request", () => {
    const { authorization } = signRequest({
      method: "GET",
      host: "127.0.0.1:9911",
      path: "/whether-backups/latest.json",
      accessKeyId: "AK",
      secretAccessKey: "sek/ret+1",
      now: new Date("2026-12-24T02:58:20Z"),
    });
    assert.match(authorization, /Signature=652492c0737c17093448438e4fce897cf36d95694c652605d1dbc9994dcaec81$/);
  });
});
