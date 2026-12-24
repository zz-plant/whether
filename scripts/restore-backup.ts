#!/usr/bin/env bun
/**
 * Puts saved data back from a copy lib/backup/savedDataBackup.ts made.
 *
 *   bun run backup:restore <copy.json.gz>           what is in the copy and what is missing now
 *   bun run backup:restore <copy.json.gz> --apply   write what is missing
 *
 * It only ever adds. A record that exists now is left as it is, because it is newer than the
 * copy: someone who unsubscribed since then has a record that says so, and writing the older one
 * over it would start emailing them again. The records missing now are the ones that were lost.
 * After a loss of everything there is nothing newer to go by, so a person who left between the
 * copy and the loss comes back; the run says how old the copy is for that reason.
 *
 * To put back a record that was damaged rather than lost, delete the damaged one first.
 *
 * Counts only: no address, key or webhook is printed. Reads and writes go through Wrangler, as
 * whoever is signed in to it. `--local --persist-to <dir>` works on a local store instead.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { z } from "zod";
import { BackupSchema, type Backup, type BackupEntry } from "../lib/backup/savedDataBackup";

const PRODUCTION_KV_ID = "cb5c7f5947e94592b4127aa25fa8541d";
/** Workers KV takes 10,000 pairs a call; fewer keeps a call well under its 100 MB. */
const WRITE_BATCH = 1_000;
/** KV refuses an expiry less than a minute away. */
const MIN_SECONDS_LEFT = 120;

export const readBackupFile = (bytes: Uint8Array): Backup =>
  BackupSchema.parse(JSON.parse(gunzipSync(bytes).toString("utf8")));

/** The copy's records that are missing now and have not run out since. */
export const entriesToRestore = (backup: Backup, existing: ReadonlySet<string>, now: Date): BackupEntry[] =>
  backup.entries.filter(({ key, expiration }) =>
    !existing.has(key) && (expiration === undefined || expiration - now.getTime() / 1000 > MIN_SECONDS_LEFT));

/** `email:sub:ada@example.com` counts as `email:sub`: the kind of record, never whose it is. */
export const countByKind = (entries: readonly Pick<BackupEntry, "key">[]): Array<[string, number]> => {
  const counts = new Map<string, number>();
  for (const { key } of entries) {
    const parts = key.split(":");
    const kind = parts.length > 2 ? parts.slice(0, 2).join(":") : parts[0] ?? "";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return [...counts].sort(([left], [right]) => left.localeCompare(right));
};

const wrangler = (args: string[]): string => {
  const run = spawnSync("npx", ["wrangler", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["inherit", "pipe", "pipe"] });
  if (run.status !== 0) throw new Error(`wrangler ${args.slice(0, 3).join(" ")} failed: ${(run.stderr || run.stdout).trim().slice(0, 500)}`);
  return run.stdout;
};

const main = () => {
  const args = process.argv.slice(2);
  const read = (flag: string) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const file = args[0];
  if (!file || file.startsWith("--")) {
    console.error("Usage: bun run backup:restore <copy.json.gz> [--apply] [--local --persist-to <dir>] [--namespace-id <id>]");
    return 2;
  }
  const persistTo = read("--persist-to");
  const target = [
    "--namespace-id", read("--namespace-id") ?? PRODUCTION_KV_ID,
    ...(args.includes("--local") ? ["--local", ...(persistTo ? ["--persist-to", persistTo] : [])] : ["--remote"]),
  ];

  const now = new Date();
  const backup = readBackupFile(readFileSync(file));
  const ageHours = Math.round((now.getTime() - Date.parse(backup.createdAt)) / 3_600_000);
  console.log(`Copy made ${backup.createdAt} (${ageHours} hours ago), ${backup.entries.length} records.`);

  const listed = z.array(z.object({ name: z.string() })).parse(JSON.parse(wrangler(["kv", "key", "list", ...target])));
  const missing = entriesToRestore(backup, new Set(listed.map(({ name }) => name)), now);
  if (missing.length === 0) {
    console.log("Nothing is missing. Every record in the copy still exists, or has run out since.");
    return 0;
  }
  console.log(`${missing.length} missing now:`);
  for (const [kind, count] of countByKind(missing)) console.log(`  ${kind}  ${count}`);
  if (!args.includes("--apply")) {
    console.log("Nothing was written. Add --apply to put these back.");
    return 0;
  }

  /* Wrangler takes the records from a file, so they exist in one for the length of the call. */
  const directory = mkdtempSync(path.join(tmpdir(), "whether-restore-"));
  try {
    for (let start = 0; start < missing.length; start += WRITE_BATCH) {
      const batch = path.join(directory, "batch.json");
      writeFileSync(batch, JSON.stringify(missing.slice(start, start + WRITE_BATCH)), { mode: 0o600 });
      wrangler(["kv", "bulk", "put", batch, ...target]);
      console.log(`  put back ${Math.min(start + WRITE_BATCH, missing.length)} of ${missing.length}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  console.log("Done. Run this again without --apply to check that nothing is still missing.");
  return 0;
};

if (import.meta.main) {
  try {
    process.exit(main());
  } catch (error) {
    console.error(`restore-backup: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
