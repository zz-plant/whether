#!/usr/bin/env node
/**
 * Prints a compact (<40 line) pre-edit brief for a single file:
 * - nearest nested AGENTS.md
 * - top-of-file DO NOT / ALWAYS invariants (when present)
 * - owning tests + surface contract tests
 * - canonical copy/vocabulary anchors for UI/report files
 *
 * Usage:
 *   bun run agent:brief -- app/components/home/CommitmentTest.tsx
 *   bun run agent:brief -- app/page.tsx --json
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { planTestRun } from "./test-changed.ts";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const asJson = args.includes("--json");
const targetArg = args.find((arg) => !arg.startsWith("-"));

if (!targetArg) {
  console.error("Usage: bun run agent:brief -- <relative-file-path> [--json]");
  process.exit(1);
}

const repoRoot = process.cwd();
const relPath = path.relative(repoRoot, path.resolve(repoRoot, targetArg)).split(path.sep).join("/");

if (!existsSync(path.join(repoRoot, relPath))) {
  console.error(`[agent:brief] File not found: ${relPath}`);
  process.exit(1);
}

const findNearestAgentsMd = (file) => {
  let dir = path.dirname(file);
  while (dir && dir !== "." && dir !== "/") {
    const candidate = path.posix.join(dir, "AGENTS.md");
    if (existsSync(path.join(repoRoot, candidate))) return candidate;
    const parent = path.posix.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return "AGENTS.md";
};

const extractHeaderRules = (file) => {
  const head = readFileSync(path.join(repoRoot, file), "utf8").split("\n").slice(0, 25);
  return head
    .map((line) => line.replace(/^\s*\/?\*+\s?/, "").trim())
    .filter((line) => /^(DO NOT|ALWAYS|INVARIANT)/i.test(line));
};

const plan = planTestRun({ repoRoot, changedFiles: [relPath], depth: 1 });
const nearestGuide = findNearestAgentsMd(relPath);
const headerRules = extractHeaderRules(relPath);

const anchors = [];
if (relPath.startsWith("app/") || relPath.startsWith("lib/report/")) {
  anchors.push("docs/editorial-guardrails.md (glossary at top)");
  anchors.push("lib/report/wording/reportCopy.ts (DECISION_CONTRACT_LABELS)");
  anchors.push("lib/regimePresentation.ts (REGIME_LABELS)");
}
if (relPath.startsWith("app/styles/") || relPath === "app/globals.css") {
  anchors.push("tests/app/styles/cssLayerContracts.test.ts");
  anchors.push("tests/repoRules/unlayeredClassUtilities.test.ts");
}

const packet = {
  target: relPath,
  nearestAgentsMd: nearestGuide,
  headerRules,
  owningTests: plan.tests.slice(0, 12),
  contractTests: plan.contractTests ?? [],
  fullSuiteRequired: plan.full,
  anchors,
  verifyCommand:
    plan.tests.length > 0 && !plan.full
      ? `bun run test ${plan.tests.slice(0, 6).join(" ")}`
      : "bun run verify",
};

if (asJson) {
  console.log(JSON.stringify(packet, null, 2));
  process.exit(0);
}

console.log(`Target: ${packet.target}`);
console.log(`Read first: ${packet.nearestAgentsMd}`);
if (packet.headerRules.length > 0) {
  console.log("Invariants:");
  for (const rule of packet.headerRules) console.log(`  - ${rule}`);
}
if (packet.anchors.length > 0) {
  console.log("Canonical anchors:");
  for (const anchor of packet.anchors) console.log(`  - ${anchor}`);
}
if (packet.contractTests.length > 0) {
  console.log(`Contract tests: ${packet.contractTests.join(" ")}`);
}
if (packet.owningTests.length > 0) {
  console.log(`Owning tests (${plan.tests.length}): ${packet.owningTests.join(" ")}`);
} else if (packet.fullSuiteRequired) {
  console.log(`Full suite required: ${plan.reason}`);
}
console.log(`Verify: ${packet.verifyCommand}`);
