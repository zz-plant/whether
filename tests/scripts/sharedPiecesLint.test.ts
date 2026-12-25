import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { afterAll, describe, it } from "bun:test";

/*
 * The shared-pieces lint rule (scripts/lint/sharedPiecesPlugin.mjs, run by
 * `bun run lint`). oxlint's JS plugins are in alpha, so this runs the real
 * linter on fixtures: if a plugin API change ever turns the rule into a
 * silent no-op, this fails instead of the lint passing everything. The
 * fixtures live in a scratch folder (so the app's own source walkers never
 * see them), linted with a config that turns the rule on everywhere; the
 * repo's own config is checked for where it turns the rule on.
 */

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const oxlint = join(repoRoot, "node_modules/.bin/oxlint");
const repoConfigPath = join(repoRoot, ".oxlintrc.json");
const plugin = join(repoRoot, "scripts/lint/sharedPiecesPlugin.mjs");
const scratch = mkdtempSync(join(tmpdir(), "shared-pieces-lint-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

type RuleSetting = [string, { allow?: Record<string, string[]> }?];
const writeConfig = (setting: RuleSetting) => {
  const path = join(scratch, `oxlintrc-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(path, JSON.stringify({ jsPlugins: [plugin], rules: { "shared-pieces/use-shared-piece": setting } }));
  return path;
};
const lint = (config: string, paths: string[]) => {
  const run = spawnSync(oxlint, ["-c", config, ...paths], { cwd: repoRoot, encoding: "utf8" });
  return `${run.stdout}${run.stderr}`;
};
const findings = (output: string) => output.split("\n").filter((line) => line.includes("shared-pieces(use-shared-piece)"));
const ruleOn = writeConfig(["error"]);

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
    const output = findings(lint(ruleOn, [fixture]));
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
    assert.deepEqual(findings(lint(ruleOn, [fixture])), []);
  });

  it("keeps only the kinds a file is allowed", () => {
    const fixture = join(scratch, "calibration.tsx");
    writeFileSync(fixture, "export const C = () => <details><summary>x</summary><table /></details>;\n");
    const output = findings(lint(writeConfig(["error", { allow: { "calibration.tsx": ["details"] } }]), [fixture]));
    assert.equal(output.length, 1, output.join("\n"));
    assert.ok(output[0]?.includes("DataTable"));
  });

  it("is on for app/, lib/ and worker/ in the repo's config, with one fold allowed", () => {
    const config: unknown = JSON.parse(readFileSync(repoConfigPath, "utf8"));
    assert.ok(typeof config === "object" && config !== null && "jsPlugins" in config && "overrides" in config);
    assert.ok(Array.isArray(config.jsPlugins) && Array.isArray(config.overrides));
    const overrides = config.overrides.map((override: unknown) => {
      assert.ok(typeof override === "object" && override !== null && "files" in override && "rules" in override);
      assert.ok(Array.isArray(override.files) && typeof override.rules === "object" && override.rules !== null);
      return { files: override.files.map(String), rules: new Map(Object.entries(override.rules)) };
    });
    assert.ok(config.jsPlugins.includes("./scripts/lint/sharedPiecesPlugin.mjs"));
    const enforcing = overrides.filter((override) => override.rules.has("shared-pieces/use-shared-piece"));
    assert.equal(enforcing.length, 1);
    const [only] = enforcing;
    for (const root of ["app", "lib", "worker"]) {
      assert.ok(only?.files.includes(`${root}/**/*.tsx`), `the rule should cover ${root}/`);
    }
    assert.deepEqual(only?.rules.get("shared-pieces/use-shared-piece"), [
      "error",
      { allow: { "app/components/home/CompanyCalibration.tsx": ["details"] } },
    ]);
    assert.deepEqual(
      findings(lint(repoConfigPath, ["app/components/home/CompanyCalibration.tsx", "packages/ui/src/fold.tsx", "packages/ui/src/clipboard.ts"])),
      [],
    );
  });
});
