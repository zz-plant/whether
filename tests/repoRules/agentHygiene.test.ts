import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walkFiles } from "../../scripts/walk-files.ts";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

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
      `Dead per-route edge runtime export(s) found:\n  ${hits.join("\n  ")}\nFix: remove \`export const runtime = "edge"\` — Vinext serves every route from the one production worker (see tests/app/api/edgeContracts.test.ts).`,
    );
  });

  it("contains no banned verdict synonyms or internal staleness jargon in UI TSX", () => {
    const bannedUiPatterns: { pattern: RegExp; fix: string }[] = [
      {
        pattern: /\b(decision needs|decisions need|needs)\s+attention\b/i,
        fix: "Use canonical verdict copy via summarizeTrackedDecisions() in lib/report/decisions/localTrackedDecisions.ts (RECONSIDER / WATCH / No change; docs/editorial-guardrails.md).",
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

  /*
   * One rule for every agent: the pre-commit hook refuses a commit on `main`, and Claude Code's
   * edit hook says so earlier. Run against a real repository, since what matters is that git stops.
   */
  it("blocks a commit on main from anyone, and Claude's edits there, unless WHETHER_ALLOW_MAIN_EDIT=1 is set", () => {
    const repository = mkdtempSync(path.join(tmpdir(), "main-guard-"));
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith("GIT_")) delete env[key];
    delete env.WHETHER_ALLOW_MAIN_EDIT;
    const run = (command: string, args: string[], extra: Record<string, string> = {}, input = "") =>
      spawnSync(command, args, { cwd: repository, encoding: "utf8", env: { ...env, ...extra }, input });
    const commitGuard = (extra?: Record<string, string>) => run("node", [path.join(repoRoot, "scripts/main-branch-guard.ts")], extra);
    const editGuard = (extra?: Record<string, string>, file_path = "app/page.tsx") =>
      run("node", [path.join(repoRoot, ".claude/hooks/guard-main-branch.mjs")], extra, JSON.stringify({ tool_name: "Edit", tool_input: { file_path } }));
    try {
      run("git", ["init", "--quiet", "--initial-branch=main"]);
      assert.equal(commitGuard().status, 1);
      assert.match(commitGuard().stderr, /committing directly on `main`[\s\S]*git switch -c/);
      assert.equal(editGuard().status, 2);
      assert.match(editGuard().stderr, /editing directly on `main`/);
      assert.equal(editGuard({}, "/home/x/.gemini/notes.md").status, 0);
      assert.equal(commitGuard({ WHETHER_ALLOW_MAIN_EDIT: "1" }).status, 0);
      assert.equal(editGuard({ WHETHER_ALLOW_MAIN_EDIT: "1" }).status, 0);
      run("git", ["checkout", "--quiet", "-b", "fix-heading"]);
      assert.equal(commitGuard().status, 0);
      assert.equal(editGuard().status, 0);
    } finally {
      rmSync(repository, { recursive: true, force: true });
    }
    assert.match(readFileSync(path.join(repoRoot, ".husky/pre-commit"), "utf8"), /^node scripts\/main-branch-guard\.ts \|\| exit 1$/m);
  });

  /* Installs by itself before the commands an agent starts with, whichever agent it is. */
  it("knows when the packages have to be installed", async () => {
    const { installReason, recordInstall } = await import("../../scripts/ensure-installed.ts");
    const checkout = mkdtempSync(path.join(tmpdir(), "ensure-installed-"));
    const linked = mkdtempSync(path.join(tmpdir(), "ensure-installed-link-"));
    try {
      writeFileSync(path.join(checkout, "bun.lock"), "one");
      assert.match(String(installReason(checkout)), /not installed/);
      mkdirSync(path.join(checkout, "node_modules"));
      assert.equal(installReason(checkout), null, "installed before this was recorded: nothing to compare");
      recordInstall(checkout);
      assert.equal(installReason(checkout), null);
      writeFileSync(path.join(checkout, "bun.lock"), "two");
      assert.match(String(installReason(checkout)), /bun\.lock changed/);

      writeFileSync(path.join(linked, "bun.lock"), "three");
      symlinkSync(path.join(checkout, "node_modules"), path.join(linked, "node_modules"));
      assert.equal(installReason(linked), null, "a linked node_modules is another checkout's");
    } finally {
      rmSync(linked, { recursive: true, force: true });
      rmSync(checkout, { recursive: true, force: true });
    }
    const pkg: { scripts?: Record<string, string> } = JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8"));
    for (const command of ["dev", "verify", "check", "test"]) {
      assert.match(pkg.scripts?.[`pre${command}`] ?? "", /^node scripts\/ensure-installed\.ts\b/, command);
    }
    assert.match(pkg.scripts?.postinstall ?? "", /ensure-installed\.ts --installed$/);
  });
});
