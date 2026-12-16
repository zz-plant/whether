import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { afterAll, describe, it } from "bun:test";

/*
 * The shared-pieces lint rule (scripts/lint/sharedPiecesPlugin.mjs, run by
 * `bun run lint`). oxlint's JS plugins are in alpha, so this runs the real
 * linter on a fixture: if a plugin API change ever turns the rule into a
 * silent no-op, this fails instead of the lint passing everything.
 */

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const oxlint = join(repoRoot, "node_modules/.bin/oxlint");
const config = join(repoRoot, ".oxlintrc.json");
const scratch = mkdtempSync(join(tmpdir(), "shared-pieces-lint-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const lint = (paths: string[]) => {
  const run = spawnSync(oxlint, ["-c", config, ...paths], { cwd: repoRoot, encoding: "utf8" });
  return `${run.stdout}${run.stderr}`;
};
const findings = (output: string) => output.split("\n").filter((line) => line.includes("shared-pieces(use-shared-piece)"));

describe("shared-pieces/use-shared-piece", () => {
  it("flags a hand-written fold, table, clipboard write and share sheet", () => {
    const fixture = join(scratch, "handWritten.tsx");
    writeFileSync(
      fixture,
      [
        "export const HandWritten = () => {",
        '  void navigator.clipboard.writeText("x");',
        '  void window.navigator.share?.({ text: "x" });',
        "  void navigator.canShare?.({});",
        "  void new ClipboardItem({});",
        "  return (",
        "    <details>",
        "      <summary>x</summary>",
        "      <table><tbody><tr><td>1</td></tr></tbody></table>",
        "    </details>",
        "  );",
        "};",
        "",
      ].join("\n"),
    );
    const output = findings(lint([fixture]));
    assert.equal(output.length, 6, output.join("\n"));
    assert.ok(output.some((line) => line.includes("Fold")));
    assert.ok(output.some((line) => line.includes("DataTable")));
    assert.ok(output.some((line) => line.includes("useClipboardCopy")));
    assert.ok(output.some((line) => line.includes("shareNatively")));
  });

  it("leaves the shared components and the shared pieces' users alone", () => {
    const fixture = join(scratch, "usesShared.tsx");
    writeFileSync(
      fixture,
      [
        'import { Fold } from "./fold";',
        "export const UsesShared = () => <Fold summary=\"x\">body</Fold>;",
        "export const Unrelated = () => <section><p>{String(navigator.onLine)}</p></section>;",
        "",
      ].join("\n"),
    );
    assert.deepEqual(findings(lint([fixture])), []);
    assert.deepEqual(
      findings(lint(["packages/ui/src/fold.tsx", "packages/ui/src/dataTable.tsx", "packages/ui/src/clipboard.ts", "packages/ui/src/nativeShare.ts"])),
      [],
    );
  });
});
