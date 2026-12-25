import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import * as iconSet from "../../packages/ui/src/icons";

/*
 * whether.work's own icons (2026-12-22, packages/ui/src/icons.tsx): one grid, one stroke, one
 * ink, and the part that matters filled. A stock icon beside them would show as the odd one
 * out, so no icon package may come back.
 */
const icons = Object.entries(iconSet).flatMap(([name, value]) => (typeof value === "function" && "displayName" in value ? [{ name, Drawn: value }] : []));

/* They point, or they are a plain control; everything else has a filled part. */
const LINES_ONLY = new Set(["ArrowRight", "ChevronDown", "ChevronUp", "ChevronLeft", "ChevronRight", "CornerRightUp", "Maximize2", "Download", "Check", "X", "Menu", "RotateCcw", "Loader2", "Terminal", "Search", "ZoomIn", "CopyCheck", "History"]);

describe("the site's own icons", () => {
  it("draws every icon on one grid, in one stroke and the ink around it, hidden from assistive tech", () => {
    assert.ok(icons.length >= 40);
    for (const { name, Drawn } of icons) {
      const html = renderToStaticMarkup(<Drawn />);
      assert.match(html, /^<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8"/, name);
      assert.match(html, /aria-hidden="true"/, name);
      assert.doesNotMatch(html, /#[0-9a-f]{3,6}|rgb/i, `${name} sets a colour of its own`);
      assert.equal(html.includes('fill="currentColor"'), !LINES_ONLY.has(name), `${name}: only a pointer or a plain control is lines alone`);
    }
  });

  it("takes a size, a class and a caller's own box inside a chart", () => {
    assert.match(renderToStaticMarkup(<iconSet.Sun size={16} className="size-4" />), /width="16" height="16"[^>]*class="icon icon-sun size-4"/);
    assert.match(renderToStaticMarkup(<iconSet.Cloud x={3} width={12.5} height={12.5} />), /width="12.5" height="12.5"[^>]*x="3"/);
  });

  it("has no icon package beside it", () => {
    const manifest = readFileSync("package.json", "utf8") + readFileSync("packages/ui/package.json", "utf8");
    assert.doesNotMatch(manifest, /lucide|heroicons|phosphor|tabler|react-icons/);
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
      });
    for (const file of [...files("app"), ...files("lib"), ...files("packages/ui")]) {
      assert.doesNotMatch(readFileSync(file, "utf8"), /from ["'](?:lucide-react|@heroicons|@phosphor-icons|@tabler\/icons|react-icons)/, file);
    }
  });
});
