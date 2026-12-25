import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

const readImports = (relativePath: string) => {
  const text = readFileSync(path.join(repoRoot, relativePath), "utf8");
  const imports = new Map<string, boolean>();
  for (const match of text.matchAll(/@import\s+['"]([^'"]+)['"](\s+layer\([^)]+\))?\s*;/g)) {
    imports.set(match[1]!, Boolean(match[2]));
  }
  return imports;
};

/**
 * Pins which CSS sheets stay unlayered vs. layered in Tailwind v4.
 *
 * Moving an intentionally unlayered sheet (like forecast.css) into `layer(components)`
 * silently lets caller utilities (`px-6`, `max-sm:px-0`) override document-level rules.
 * Moving a layered component sheet back to unlayered breaks utility overrides.
 */
describe("CSS layer contracts", () => {
  it("keeps app/globals.css forecast.css unlayered so ContentPageShell rules beat caller padding utilities", () => {
    const imports = readImports("app/globals.css");
    assert.equal(
      imports.get("./styles/forecast.css"),
      false,
      "app/globals.css must import './styles/forecast.css' WITHOUT layer(components) — its ContentPageShell section rules rely on being unlayered (see app/styles/forecast.css).",
    );
  });

  it("keeps component sheets in app/styles/components.css layered where utilities must win, and typography/feedback/mascot unlayered", () => {
    const imports = readImports("app/styles/components.css");
    for (const layered of [
      "./surfaces.css",
      "./masthead.css",
      "./record-band.css",
      "./month-active.css",
      "./live-state.css",
      "./week-move.css",
      "./controls.css",
    ]) {
      assert.equal(
        imports.get(layered),
        true,
        `app/styles/components.css must import '${layered}' with layer(components) so Tailwind utilities can override it.`,
      );
    }
    for (const unlayered of ["./typography.css", "./feedback.css", "./decision-flow.css", "./mobile-workflows.css", "./mascot.css"]) {
      assert.equal(
        imports.get(unlayered),
        false,
        `app/styles/components.css must keep '${unlayered}' unlayered.`,
      );
    }
  });
});
