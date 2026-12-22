"use client";

import { Check, Copy } from "../../packages/ui/src/icons";
import { getClipboardUiState, useClipboardCopy } from "./useClipboardCopy";

/**
 * One-tap copy of the call while a phone reader is scrolled past the hero.
 *
 * The running head already names the call and jumps to the areas; copying it was still
 * a scroll back to the hero's action row. An icon keeps the one-line running head intact
 * and matches the header's other 40px controls.
 */
export function PhoneCallCopyButton({ call }: { call: string }) {
  const clipboard = useClipboardCopy({ commitment: "copied_brief" });
  const state = getClipboardUiState("phone-call", clipboard);
  const copied = state === "copied";

  return (
    <button
      type="button"
      onClick={() => void clipboard.copyToClipboard(`${call} — whether.work`, "phone-call")}
      aria-label={copied ? "Copied this week's call" : "Copy this week's call"}
      title={copied ? "Copied" : "Copy this week's call"}
      data-phone-call-copy
      className="weather-focus-ring inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg text-[var(--app-text-muted)] transition-colors hover:bg-[var(--bg-nested)] hover:text-[var(--app-text)]"
    >
      {copied ? (
        <Check aria-hidden="true" size={15} strokeWidth={2.1} className="text-emerald-400" />
      ) : (
        <Copy aria-hidden="true" size={15} strokeWidth={1.9} />
      )}
    </button>
  );
}
