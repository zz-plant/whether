import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walkFiles } from "../scripts/walk-files.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".mjs", ".css"]);

const collectSourceFiles = (roots: readonly string[]): string[] =>
  roots.flatMap((root) =>
    walkFiles(path.join(repoRoot, root), { followSymlinks: false })
      .filter((file) => CODE_EXTENSIONS.has(path.extname(file)))
      .map((file) => path.relative(repoRoot, file).split(path.sep).join("/")),
  );

/**
 * Fast mechanical hygiene checks that catch the most common weak-agent regressions
 * in <100ms, with exact fix recipes in every failure message.
 *
 * Covers:
 * - unresolved git merge/stash conflict markers;
 * - dead per-route `export const runtime = "edge"` pins (removed 2026-12-13);
 * - banned verdict/internal jargon strings in client-rendered TSX that SSR-only
 *   vocabulary tests cannot see (e.g. "needs attention", "review now", "track staleness").
 */
describe("agent hygiene contracts", () => {
  const sourceFiles = collectSourceFiles(["app", "lib", "worker", "packages/ui"]);

  it("contains no unresolved git conflict markers", () => {
    const marker = /^(<{7} |={7}$|>{7} )/;
    const hits: string[] = [];
    for (const file of sourceFiles) {
      const lines = readFileSync(path.join(repoRoot, file), "utf8").split("\n");
      lines.forEach((line, index) => {
        if (marker.test(line)) hits.push(`${file}:${index + 1}`);
      });
    }
    assert.deepEqual(
      hits,
      [],
      `Unresolved conflict markers found:\n  ${hits.join("\n  ")}\nFix: resolve the merge/stash conflict before running checks.`,
    );
  });

  it("contains no dead per-route `export const runtime = \"edge\"` exports", () => {
    const hits: string[] = [];
    for (const file of sourceFiles) {
      if (!file.startsWith("app/")) continue;
      const text = readFileSync(path.join(repoRoot, file), "utf8");
      if (/^\s*export\s+const\s+runtime\s*=\s*["']edge["']/m.test(text)) {
        hits.push(file);
      }
    }
    assert.deepEqual(
      hits,
      [],
      `Dead per-route edge runtime export(s) found:\n  ${hits.join("\n  ")}\nFix: remove \`export const runtime = "edge"\` — Vinext serves every route from the one production worker (see tests/edgeContracts.test.ts).`,
    );
  });

  it("contains no banned verdict synonyms or internal staleness jargon in UI TSX", () => {
    const bannedUiPatterns: { pattern: RegExp; fix: string }[] = [
      {
        pattern: /\b(decision needs|decisions need|needs)\s+attention\b/i,
        fix: "Use canonical verdict copy via summarizeTrackedDecisions() in lib/report/localTrackedDecisions.ts (RECONSIDER / WATCH / No change; docs/editorial-guardrails.md).",
      },
      {
        pattern: /\btrack\s+staleness\b/i,
        fix: "Use reader-facing wording such as 'watch it in this browser' instead of internal jargon 'track staleness'.",
      },
    ];

    const hits: string[] = [];
    for (const file of sourceFiles) {
      if (!file.startsWith("app/") || !file.endsWith(".tsx") || file.startsWith("app/mockups/")) continue;
      const lines = readFileSync(path.join(repoRoot, file), "utf8").split("\n");
      lines.forEach((line, index) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
        for (const rule of bannedUiPatterns) {
          if (rule.pattern.test(line)) {
            hits.push(`${file}:${index + 1}: ${trimmed}\n    Fix: ${rule.fix}`);
          }
        }
      });
    }
    assert.deepEqual(hits, [], `Banned UI copy found in TSX:\n  ${hits.join("\n  ")}`);
  });

  it("blocks direct Edit/Write on main unless WHETHER_ALLOW_MAIN_EDIT=1 is set", () => {
    /* Printed as plain lines rather than JSON: the result is read back here, and a
       `JSON.parse(...) as {...}` is an assertion the hotspot preflight refuses. */
    const script = `
      import { mainBranchBlockReason } from "./.claude/hooks/guard-main-branch.mjs";
      const show = (value) => (value === null ? "null" : value);
      console.log([
        "blocked=" + show(mainBranchBlockReason({ branch: "main", behindCount: 2, filePath: "app/page.tsx" })),
        "feature=" + show(mainBranchBlockReason({ branch: "feat/foo", behindCount: 0, filePath: "app/page.tsx" })),
        "override=" + show(mainBranchBlockReason({ branch: "main", behindCount: 0, filePath: "app/page.tsx", allowMain: true })),
      ].join("\\n"));
    `;
    const run = spawnSync("node", ["--input-type=module", "-e", script], { cwd: repoRoot, encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const read = (key: string) => {
      const line = run.stdout.split("\n").find((candidate) => candidate.startsWith(`${key}=`));
      return line?.slice(key.length + 1) ?? "";
    };
    assert.ok(read("blocked").includes("2 commit(s) behind origin/main"));
    assert.equal(read("feature"), "null");
    assert.equal(read("override"), "null");
  });
});
