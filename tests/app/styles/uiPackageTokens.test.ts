import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "bun:test";

/*
 * @whether/ui's token contract (packages/ui/src/tokens.css, 2026-12-16). The
 * shared pieces read one set of variables; whether.work declares each of them
 * itself, and the package's tokens.css gives another host the same names with
 * defaults. These keep the three in step: a piece cannot start reading a
 * variable, a color or a host class that either side lacks.
 */

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const pkg = join(repoRoot, "packages/ui");
const read = (path: string) => readFileSync(path, "utf8");

const pieceSources = readdirSync(join(pkg, "src"))
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => read(join(pkg, "src", name)))
  .join("\n");
const packageTokens = read(join(pkg, "src/tokens.css"));
const whetherCss = readdirSync(join(repoRoot, "app/styles"))
  .filter((name) => name.endsWith(".css"))
  .map((name) => read(join(repoRoot, "app/styles", name)))
  .join("\n");
const readme = read(join(pkg, "README.md"));

const unique = (values: Iterable<string | undefined>) =>
  [...new Set(values)].filter((value): value is string => value !== undefined).sort();
const declares = (css: string, name: string) => new RegExp(`(^|[\\s;{])${name}\\s*:`, "m").test(css);

const readVariables = unique([...pieceSources.matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1]));
const COLOR_UTILITY =
  /\b(?:bg|text|border|ring|outline|fill|stroke|divide|from|to|shadow|placeholder)-((?:slate|sky)-\d{2,3}|background|foreground|popover(?:-foreground)?|primary(?:-foreground)?|secondary(?:-foreground)?|muted(?:-foreground)?|destructive|input|ring|border)\b/g;
const themeColors = unique([...pieceSources.matchAll(COLOR_UTILITY)].map((match) => `--color-${match[1]}`));
const typeSizes = unique([...pieceSources.matchAll(/\btext-(fluid-[a-z0-9]+)\b/g)].map((match) => `--text-${match[1]}`));
const hostClasses = unique([...pieceSources.matchAll(/\b((?:weather|type)-[a-z][a-z0-9-]*)\b/g)].map((match) => match[1]));

describe("@whether/ui tokens", () => {
  it("finds what the pieces read", () => {
    assert.ok(readVariables.includes("--radius-md"));
    assert.ok(themeColors.includes("--color-slate-400"));
    assert.ok(hostClasses.includes("weather-focus-ring"));
  });

  it("declares every variable a piece reads, in the package and in whether", () => {
    for (const name of [...readVariables, ...themeColors, ...typeSizes]) {
      assert.ok(declares(packageTokens, name), `packages/ui/src/tokens.css should declare ${name}`);
      assert.ok(declares(whetherCss, name), `app/styles should declare ${name}`);
    }
  });

  it("lists every host class a piece leans on, and whether defines each", () => {
    for (const name of hostClasses) {
      assert.ok(readme.includes(`\`${name}\``), `packages/ui/README.md should list ${name}`);
      assert.ok(new RegExp(`\\.${name}\\b`).test(whetherCss), `app/styles should define .${name}`);
    }
  });

  it("is not imported by whether, which binds the same names to its own theme", () => {
    const entry = read(join(repoRoot, "app/globals.css"));
    assert.doesNotMatch(entry + whetherCss, /packages\/ui|@whether\/ui/);
  });

  it("points every export at a file that exists", () => {
    const manifest: unknown = JSON.parse(read(join(pkg, "package.json")));
    assert.ok(typeof manifest === "object" && manifest !== null && "exports" in manifest);
    const exports: Record<string, string> = {};
    for (const [subpath, target] of Object.entries(manifest.exports ?? {})) {
      assert.equal(typeof target, "string", `${subpath} should point at one file`);
      exports[subpath] = String(target);
    }
    for (const [subpath, target] of Object.entries(exports)) {
      assert.ok(existsSync(join(pkg, target)), `${subpath} -> ${target} is missing`);
    }
    const files = readdirSync(join(pkg, "src")).filter((name) => /\.(tsx?|css)$/.test(name));
    const exported = new Set(Object.values(exports).map((target) => target.replace("./src/", "")));
    assert.deepEqual(files.filter((name) => !exported.has(name)), [], "export every source file");
  });
});
