#!/usr/bin/env node
/**
 * PreToolUse guard for Edit/Write calls directly on `main`.
 *
 * Weak or rushed agents often start editing tracked files directly on `main` (sometimes
 * behind `origin/main`), mixing unrelated work into the default branch. This blocks
 * edits on `main` unless `WHETHER_ALLOW_MAIN_EDIT=1` is set and tells the agent to
 * switch to a feature branch first.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const mainBranchBlockReason = ({ branch, behindCount, filePath, allowMain = false }) => {
  if (allowMain || branch !== "main") return null;
  if (typeof filePath === "string" && filePath.includes("/.gemini/")) return null;
  const behindNote =
    typeof behindCount === "number" && behindCount > 0
      ? ` (and main is ${behindCount} commit(s) behind origin/main)`
      : "";
  return [
    `Blocked: you are editing directly on \`main\`${behindNote}.`,
    "Create a feature branch first (`git switch -c <type>/<slug>`) so your diff stays isolated and easy to PR.",
    "Set WHETHER_ALLOW_MAIN_EDIT=1 only if you intentionally need to edit on main.",
  ].join("\n");
};

const currentBranch = () => {
  try {
    return execFileSync("git", ["branch", "--show-current"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

const commitsBehindOriginMain = () => {
  try {
    const count = execFileSync("git", ["rev-list", "--count", "HEAD..origin/main"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return Number.parseInt(count, 10) || 0;
  } catch {
    return 0;
  }
};

const main = () => {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return 0;
  }
  if (payload?.tool_name !== "Edit" && payload?.tool_name !== "Write") return 0;
  const reason = mainBranchBlockReason({
    branch: currentBranch(),
    behindCount: commitsBehindOriginMain(),
    filePath: payload?.tool_input?.file_path,
    allowMain: process.env.WHETHER_ALLOW_MAIN_EDIT === "1",
  });
  if (!reason) return 0;
  process.stderr.write(`${reason}\n`);
  return 2;
};

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
