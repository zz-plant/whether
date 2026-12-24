/**
 * The Mac's weekly job: check the site in Safari, fetch the newest backup so one copy lives outside
 * Cloudflare, and leave a report the site reads the next night. launchd starts it once a day and
 * at login; it stops at once unless a week has passed, so a Mac that was off catches up.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import { buildReport } from "../pages.mjs";
import { openBucket } from "./r2.mjs";
import { checkInSafari } from "./safari.mjs";

const ENDPOINT = "https://df6ed8218af41dca3279a09ccc58e5f5.r2.cloudflarestorage.com";
const BUCKET = "whether-backups";
const DAY_MS = 86_400_000;
/** Six and a half days: a run at 5:01 PM one Monday must not skip 5:00 PM the next. */
const EVERY_MS = 6.5 * DAY_MS;
/** As long as Cloudflare keeps its copies (`KEEP_DAYS` in lib/backup/savedDataBackup.ts; the privacy page says so). */
const KEEP_DAYS = 35;
const HOME = join(homedir(), "Library/Application Support/whether-upkeep");

const run = promisify(execFile);
const why = (error) => (error instanceof Error ? error.message : "unknown error");

/** Fetches the newest copy, checks every byte arrived, and only then deletes old ones. Returns what it did. */
export async function fetchBackup({ bucket, folder, now = new Date() }) {
  const latest = await bucket.get("latest.json");
  if (!latest) throw new Error("There is no backup in Cloudflare yet.");
  const { key, sha256 } = JSON.parse(latest.toString("utf8"));
  // The name comes from the bucket, so it is held to the one shape the site writes.
  const name = /^kv\/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.json\.gz)$/.exec(key)?.[1];
  if (!name) throw new Error("The newest backup has a name this script does not know.");

  await mkdir(folder, { recursive: true, mode: 0o700 });
  await chmod(folder, 0o700);
  const isCopy = (file) => /^\d{4}-.*\.json\.gz$/.test(file);
  const isNew = !(await readdir(folder)).includes(name);
  if (isNew) {
    const body = await bucket.get(key);
    if (!body) throw new Error("The newest backup is missing from Cloudflare.");
    if (createHash("sha256").update(body).digest("hex") !== sha256) throw new Error("The newest backup arrived damaged.");
    const { format, entries } = JSON.parse(gunzipSync(body).toString("utf8"));
    if (format !== 1 || !Array.isArray(entries) || entries.length === 0) throw new Error("The newest backup cannot be read.");
    const partial = join(folder, `${name}.partial`);
    await writeFile(partial, body, { mode: 0o600 });
    await rename(partial, join(folder, name));
  }
  const old = (await readdir(folder)).filter(
    (file) => isCopy(file) && file !== name && now.getTime() - Date.parse(`${file.slice(0, 10)}T00:00:00Z`) > KEEP_DAYS * DAY_MS,
  );
  for (const file of old) await rm(join(folder, file));
  return isNew ? "saved" : "already here";
}

const secret = async (name) => {
  try {
    return (await run("/usr/bin/security", ["find-generic-password", "-a", "whether", "-s", name, "-w"])).stdout.trim();
  } catch {
    throw new Error("The Cloudflare key is not in this Mac's Keychain. Run install.sh again.");
  }
};

const ranRecently = async (stamp, now) => {
  const last = await readFile(stamp, "utf8").catch(() => "");
  return now.getTime() - Date.parse(last) < EVERY_MS;
};

export async function main({ force = false, home = HOME, now = new Date(), bucket, check = checkInSafari } = {}) {
  const stamp = join(home, "last-run");
  if (!force && (await ranRecently(stamp, now))) return null;

  const store = bucket ?? openBucket({
    endpoint: ENDPOINT,
    bucket: BUCKET,
    accessKeyId: await secret("whether-upkeep-key-id"),
    secretAccessKey: await secret("whether-upkeep-secret"),
  });

  const trouble = [];
  let seen = { browser: "Safari", checked: 0, problems: [] };
  try {
    seen = await check();
  } catch (error) {
    trouble.push(`Safari could not be opened (${why(error)})`);
  }
  let backup = "not saved";
  try {
    backup = await fetchBackup({ bucket: store, folder: join(home, "backups"), now });
  } catch (error) {
    trouble.push(`the backup was not saved (${why(error)})`);
  }

  const report = buildReport({ ...seen, startedAt: now, error: trouble.join("; ") });
  await store.put("browser-checks/safari.json", JSON.stringify(report));
  await mkdir(home, { recursive: true, mode: 0o700 });
  await writeFile(stamp, now.toISOString());
  return { report, backup };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const done = await main({ force: process.argv.includes("--now") });
    if (done) {
      const { report, backup } = done;
      const found = report.problems.map(({ page, size, what }) => `  ${page} on a ${size} ${what}`);
      console.log([`${report.finishedAt} ${report.browser}: ${report.checked} pages checked, ${report.problems.length} with problems.`, ...found, `Backup: ${backup}.`, ...(report.error ? [`Trouble: ${report.error}`] : [])].join("\n"));
    }
  } catch (error) {
    // The report could not be left either, so this Mac is the only place that can say so.
    console.error(`${new Date().toISOString()} ${why(error)}`);
    const text = JSON.stringify(`Weekly check didn't finish: ${why(error)}`);
    await run("/usr/bin/osascript", ["-e", `display notification ${text} with title "whether.work"`]).catch(() => {});
    process.exitCode = 1;
  }
}
