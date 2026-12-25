#!/usr/bin/env node
/**
 * Installs the packages when they are missing or belong to another `bun.lock`.
 *
 * Runs before `dev`, `verify`, `check` and `test` (their `pre` scripts), so a fresh clone, a new
 * worktree or a pull that changed a dependency works in any agent or editor. Until 2026-12-24 only
 * Claude Code in the cloud installed by itself; elsewhere the first command failed on a missing
 * module. `bun install` also points git at the tracked hooks, so this is what turns those on too.
 *
 * `--installed`, which `postinstall` passes at the end of every install, records which lock
 * the packages came from. With nothing to do it takes a few hundredths of a second.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const STAMP = "node_modules/.whether-lock";

const lockOf = (root: string): string | null => {
  const path = join(root, "bun.lock");
  return existsSync(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : null;
};

/** Why an install is needed, or null. A linked `node_modules` is another checkout's to keep. */
export const installReason = (root: string): string | null => {
  const modules = join(root, "node_modules");
  if (!existsSync(modules)) return "the packages are not installed";
  if (lstatSync(modules).isSymbolicLink()) return null;
  const stamp = join(root, STAMP);
  const lock = lockOf(root);
  if (lock === null || !existsSync(stamp)) return null;
  return readFileSync(stamp, "utf8") === lock ? null : "bun.lock changed since the last install";
};

export const recordInstall = (root: string): void => {
  const lock = lockOf(root);
  if (lock !== null && existsSync(join(root, "node_modules"))) writeFileSync(join(root, STAMP), lock);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.cwd();
  if (process.argv.includes("--installed")) recordInstall(root);
  else {
    const reason = installReason(root);
    if (reason !== null) {
      console.error(`[setup] ${reason}; running bun install.`);
      process.exit(spawnSync("bun", ["install"], { cwd: root, stdio: ["ignore", 2, 2] }).status ?? 1);
    }
  }
}
