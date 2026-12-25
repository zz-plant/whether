#!/usr/bin/env node
/**
 * PreToolUse guard for Edit/Write calls directly on `main`: the rule every agent meets at commit
 * (`scripts/main-branch-guard.ts`), said before the edit instead.
 */
import { readFileSync } from "node:fs";
import { commitsBehindOriginMain, currentBranch, mainBranchBlockReason } from "../../scripts/main-branch-guard.ts";

const main = () => {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    return 0;
  }
  if (payload?.tool_name !== "Edit" && payload?.tool_name !== "Write") return 0;
  const filePath = payload?.tool_input?.file_path;
  if (typeof filePath === "string" && filePath.includes("/.gemini/")) return 0;
  const reason = mainBranchBlockReason({
    branch: currentBranch(),
    behindCount: commitsBehindOriginMain(),
    allowMain: process.env.WHETHER_ALLOW_MAIN_EDIT === "1",
  });
  if (!reason) return 0;
  process.stderr.write(`${reason}\n`);
  return 2;
};

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main());
