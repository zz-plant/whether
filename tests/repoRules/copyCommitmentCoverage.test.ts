import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "bun:test";

/**
 * Every copy control reports the funnel's `committed` step.
 *
 * Activation is defined as a copy or a subscribe (`lib/activationFunnel.ts`),
 * and until 2026-09-23 only `/share` reported a copy: the homepage's Copy Brief,
 * the sticky strip, the share rail and the slide button were invisible, so the
 * 30-day funnel read zero commitments against 554 visits and nobody could tell
 * a product problem from a measurement one.
 *
 * A source read, on purpose: the report fires inside the clipboard hook's
 * success path, which only runs in a browser, and nothing in this suite
 * exercises a client effect (docs/agents/lessons/tests-and-copy-rules.md, "Tests that read source instead of
 * behaviour"). What can be held here is that no caller opts out by omission.
 */

const repoRoot = new URL("../..", import.meta.url).pathname;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry) ? [full] : [];
  });

describe("copy commitment coverage", () => {
  it("passes a commitment at every useClipboardCopy call", () => {
    const missing: string[] = [];
    for (const file of sourceFiles(join(repoRoot, "app"))) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/useClipboardCopy\(([^)]*)\)/g)) {
        const args = match[1];
        if (args === undefined) continue;
        if (!/commitment\s*:/.test(args)) missing.push(relative(repoRoot, file));
      }
    }
    assert.deepEqual(missing, []);
  });

  it("reports the slide copy only after a confirmed write", () => {
    /* Since 2026-12-16 the slide copy goes through the hook (a rich
       `{ text, html }` payload), so the guarantee is in two parts: the button
       names its commitment to the hook and reports nothing itself, and the hook
       reports only on the path where the write resolved. */
    const button = readFileSync(join(repoRoot, "app/components/CopyMeetingSlideButton.tsx"), "utf8");
    assert.match(button, /useClipboardCopy\(\{[^)]*commitment:\s*"copied_meeting"/);
    assert.ok(!/trackActivationEvent/.test(button), "the button must not report a copy beside the hook");

    // The write lives in @whether/ui's useClipboard, which calls `onCopied` only
    // after the write's success check; the app's wrapper reports from onCopied.
    const shared = readFileSync(join(repoRoot, "packages/ui/src/clipboard.ts"), "utf8");
    const body = shared.slice(shared.indexOf("export const useClipboard = ("));
    const write = body.indexOf("await writeClipboard(payload)");
    const guard = body.indexOf("if (!result.ok) {");
    const guardReturn = body.indexOf("return false;", guard);
    const copied = body.indexOf("onCopiedRef.current?.(");
    assert.ok(write > 0 && guard > write, "the hook must check the write's result");
    assert.ok(guardReturn > guard && copied > guardReturn, "onCopied must follow the write's success check");

    const wrapper = readFileSync(join(repoRoot, "app/components/useClipboardCopy.ts"), "utf8");
    const onCopied = wrapper.slice(wrapper.indexOf("const onCopied = useCallback("));
    assert.ok(onCopied.indexOf("trackActivationEvent(") > 0, "the app reports the commitment from onCopied");
    assert.match(wrapper, /useClipboard\(\{\s*\.\.\.clipboardOptions,\s*onCopied\s*\}\)/);
  });

  it("reports the image card only once a copy, share or download happened", () => {
    const source = readFileSync(join(repoRoot, "app/components/CopyImageCardButton.tsx"), "utf8");
    const cancel = source.indexOf('if (shared === "cancelled") {');
    const cancelReturn = source.indexOf("return;", cancel);
    const report = source.indexOf('commitment: "copied_brief"');
    assert.ok(cancel > 0 && cancelReturn > cancel && report > cancelReturn, "a dismissed share sheet is not a copy");
  });
});
