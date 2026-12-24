import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "bun:test";

/*
 * docs/design/shared-pieces.md lists every shared piece (2026-12-16), so the
 * next change starts from one. A file added to any of the three homes without
 * a line on that page fails here, and so does a line naming a file that has gone.
 */

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const catalog = readFileSync(join(repoRoot, "docs/design/shared-pieces.md"), "utf8");
const HOMES = ["packages/ui/src", "app/components/ui", "app/components/charts"] as const;

const section = (heading: string) => {
  const start = catalog.indexOf(`## ${heading}`);
  assert.ok(start >= 0, `missing section "${heading}"`);
  const end = catalog.indexOf("\n## ", start + 3);
  return catalog.slice(start, end < 0 ? undefined : end);
};
const SECTIONS: Record<(typeof HOMES)[number], string> = {
  "packages/ui/src": "@whether/ui (packages/ui/src)",
  "app/components/ui": "whether's controls (app/components/ui)",
  "app/components/charts": "Chart parts (app/components/charts)",
};

describe("the shared pieces page", () => {
  it("lists every file in each home, in that home's section", () => {
    for (const home of HOMES) {
      const rows = section(SECTIONS[home]);
      const missing = readdirSync(join(repoRoot, home))
        .filter((name) => /\.(tsx?|css)$/.test(name))
        .filter((name) => !rows.includes(`| \`${name}\` |`));
      assert.deepEqual(missing, [], `add these to docs/design/shared-pieces.md under ${home}`);
    }
  });

  it("names no file that has gone", () => {
    for (const home of HOMES) {
      for (const [, name = ""] of section(SECTIONS[home]).matchAll(/^\| `([^`]+)` \|/gm)) {
        assert.ok(existsSync(join(repoRoot, home, name)), `${home}/${name} no longer exists`);
      }
    }
    for (const [, path = ""] of section("Elsewhere").matchAll(/^\| `([^`]+)` \|/gm)) {
      assert.ok(existsSync(join(repoRoot, path)), `${path} no longer exists`);
    }
  });
});
