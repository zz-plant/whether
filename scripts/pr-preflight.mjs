#!/usr/bin/env node
/**
 * Pre-PR hygiene check and summary generator.
 *
 * Checks:
 * - not on `main`
 * - how many commits behind `origin/main`
 * - whether the diff mixes unrelated concerns (package.json + styles + routes)
 * - runs `bun run verify` (unless `--skip-verify` is passed)
 * - prints a ready-to-paste PR summary template
 */
import { spawnSync } from "node:child_process";
import { execOutput } from "./exec.mjs";

const skipVerify = process.argv.includes("--skip-verify");
const repoRoot = process.cwd();

const safeGit = (args) => {
  try {
    return execOutput("git", args, repoRoot).trim();
  } catch {
    return "";
  }
};

const branch = safeGit(["branch", "--show-current"]);
const behindRaw = safeGit(["rev-list", "--count", "HEAD..origin/main"]);
const behind = Number.parseInt(behindRaw, 10) || 0;
const changed = safeGit(["diff", "--name-only", "origin/main...HEAD"])
  .split("\n")
  .concat(safeGit(["diff", "--name-only"]).split("\n"))
  .concat(safeGit(["ls-files", "--others", "--exclude-standard"]).split("\n"))
  .map((entry) => entry.trim())
  .filter(Boolean);
const uniqueChanged = [...new Set(changed)].sort();

const warnings = [];
if (branch === "main" || branch === "") {
  warnings.push("You are on `main` (or detached HEAD). Switch to a feature branch before opening a PR.");
}
if (behind > 0) {
  warnings.push(`Branch is ${behind} commit(s) behind \`origin/main\`. Rebase or merge \`origin/main\` first.`);
}

const buckets = new Set();
for (const file of uniqueChanged) {
  if (file === "package.json" || file === "bun.lock") buckets.add("tooling");
  else if (file.startsWith("app/styles/") || file === "app/globals.css") buckets.add("styles");
  else if (file.startsWith("app/api/")) buckets.add("api-routes");
  else if (file.startsWith("app/")) buckets.add("ui");
  else if (file.startsWith("lib/")) buckets.add("lib");
  else if (file.startsWith("worker/")) buckets.add("worker");
}
if (buckets.has("tooling") && buckets.has("styles") && buckets.has("api-routes")) {
  warnings.push("Diff mixes package/tooling, CSS styles, and API routes — consider splitting into focused PRs.");
}

console.log(`[pr:preflight] branch=${branch || "(detached)"} behind_origin_main=${behind} files=${uniqueChanged.length}`);
if (warnings.length > 0) {
  console.log("\nWarnings:");
  for (const warning of warnings) console.log(`  - ${warning}`);
}

if (!skipVerify) {
  console.log("\nRunning `bun run verify`...");
  const result = spawnSync("bun", ["run", "verify"], { stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log("\n--- PR Summary Template ---");
console.log("## Summary");
console.log("- What changed:");
console.log("- Why:");
console.log("\n## Changed files");
for (const file of uniqueChanged.slice(0, 20)) console.log(`- \`${file}\``);
if (uniqueChanged.length > 20) console.log(`- ...and ${uniqueChanged.length - 20} more`);
console.log("\n## Verification");
console.log(`- \`bun run verify\` (${skipVerify ? "skipped" : "passed"})`);
