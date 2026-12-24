#!/usr/bin/env node
/**
 * Refuses work on `main`. A merge to `main` is live within minutes, so every change goes through
 * a branch and a pull request, whoever or whatever makes it.
 *
 * Run by `.husky/pre-commit`, so it holds for every agent and editor. Claude Code also calls it
 * before each edit (`.claude/hooks/guard-main-branch.mjs`), which says so sooner.
 * `WHETHER_ALLOW_MAIN_EDIT=1` lets one through.
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const git = (args: string[]): string => {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

export const currentBranch = (): string => git(["branch", "--show-current"]);
export const commitsBehindOriginMain = (): number => Number.parseInt(git(["rev-list", "--count", "HEAD..origin/main"]), 10) || 0;

export const mainBranchBlockReason = ({
  branch,
  behindCount = 0,
  allowMain = false,
  doing = "editing",
}: {
  branch: string;
  behindCount?: number;
  allowMain?: boolean;
  doing?: string;
}): string | null => {
  if (allowMain || branch !== "main") return null;
  const behindNote =
    behindCount > 0
      ? ` (and main is ${behindCount} commit(s) behind origin/main)`
      : "";
  return [
    `Blocked: you are ${doing} directly on \`main\`${behindNote}.`,
    "Create a feature branch first (`git switch -c <slug>`); your changes come with you.",
    "Set WHETHER_ALLOW_MAIN_EDIT=1 only if you intentionally need to work on main.",
  ].join("\n");
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reason = mainBranchBlockReason({
    branch: currentBranch(),
    behindCount: commitsBehindOriginMain(),
    allowMain: process.env.WHETHER_ALLOW_MAIN_EDIT === "1",
    doing: "committing",
  });
  if (reason) {
    console.error(reason);
    process.exit(1);
  }
}
