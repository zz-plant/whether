import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, it } from "bun:test";

/**
 * Two copy buttons reported success on a write that never happened.
 *
 * Both ran `void navigator.clipboard.writeText(...)` inside a try/catch and set
 * their copied state on the next line. `void` discards the promise, so a
 * rejected write surfaces as an unhandled rejection rather than a synchronous
 * throw — the catch could not fire, and the button said "Copied" regardless.
 * These read the source because the defect is the shape of the call, which is
 * what a render test would miss.
 */
const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url).pathname, "utf8");

/**
 * The same file with comments removed.
 *
 * The fixes carry comments quoting the defective call they replaced, so a plain
 * text search finds the very string it is meant to prove absent. The assertion
 * is about code; strip the prose first.
 */
const code = (path: string) =>
  source(path)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");

const COPY_SURFACES = [
  "app/components/shareBriefButton.tsx",
  "app/share/sharePageFormats.tsx",
  "app/components/history/ExportBoardAnnexButton.tsx",
  // Moved onto the hook on 2026-12-16; the slide button gained its failure state then.
  "app/components/CopyMeetingSlideButton.tsx",
  "app/components/home/TrackedDecisionsQueue.tsx",
  "app/components/ui/hearingBubbles.tsx",
];

describe("copy controls report what actually happened", () => {
  for (const path of COPY_SURFACES) {
    it(`${path} awaits the write through the shared hook`, () => {
      const text = code(path);
      assert.match(text, /useClipboardCopy/, "must use the shared clipboard hook");
      assert.ok(
        !/void navigator\.clipboard\.writeText/.test(text),
        "a voided write cannot be caught, so its failure cannot be reported",
      );
    });

    it(`${path} has a visible failure state`, () => {
      assert.match(source(path), /Copy failed/, "the reader is told when the copy did not happen");
    });
  }
});

/** Every `.ts`/`.tsx` file under a directory, as repo-relative paths. */
const sourceFiles = (dir: string): string[] =>
  readdirSync(new URL(`../../${dir}`, import.meta.url).pathname).flatMap((entry) => {
    const path = `${dir}/${entry}`;
    if (statSync(new URL(`../../${path}`, import.meta.url).pathname).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) ? [path] : [];
  });

describe("clipboard and share access is centralised", () => {
  /*
   * `useClipboardCopy.ts` owns the one clipboard write (`writeClipboard`: plain
   * text, text with HTML, or any `ClipboardItem` data such as an image's
   * `Promise<Blob>`), and `nativeShare.ts` the one share sheet (`shareNatively`,
   * which tells a dismissed sheet from a refusal). Until 2026-12-16 the slide
   * button, the image card, the tracked-decisions summary, the hearing bubbles,
   * the portrait card and Copy Brief's share each hand-rolled their own, and the
   * old allow-list here only checked the surfaces above, so it could not catch a
   * new one. The two helpers now live in `@whether/ui` (packages/ui/src/clipboard.ts
   * and nativeShare.ts). This reads all of `app/`, `lib/` and `packages/ui/`.
   */
  const OWNERS: Record<string, RegExp> = {
    "packages/ui/src/clipboard.ts": /navigator\.clipboard|\bClipboardItem\b/,
    "packages/ui/src/nativeShare.ts": /navigator\.(share|canShare)\b/,
  };
  const DIRECT_ACCESS = /navigator\.clipboard|\bClipboardItem\b|navigator\.(share|canShare)\b|execCommand\(\s*["']copy/;

  it("leaves no file outside the two helpers touching the clipboard or the share sheet", () => {
    const offenders = [...sourceFiles("app"), ...sourceFiles("lib"), ...sourceFiles("packages/ui")].filter(
      (path) => !(path in OWNERS) && DIRECT_ACCESS.test(code(path)),
    );
    assert.deepEqual(offenders, [], "route the write through writeClipboard/useClipboardCopy and the share through shareNatively");
  });

  it("keeps each helper to its own API", () => {
    for (const [path, owns] of Object.entries(OWNERS)) {
      assert.match(code(path), owns, `${path} should still own its API`);
    }
    assert.ok(!/navigator\.(share|canShare)\b/.test(code("packages/ui/src/clipboard.ts")));
    assert.ok(!/navigator\.clipboard/.test(code("packages/ui/src/nativeShare.ts")));
  });

  it("keeps the fixed surfaces off a direct clipboard call", () => {
    const offenders = COPY_SURFACES.filter((path) => /navigator\.clipboard/.test(code(path)));
    assert.deepEqual(offenders, [], "fixed surfaces must not reintroduce a direct clipboard call");
  });
});
