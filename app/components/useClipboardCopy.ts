"use client";

import { useCallback } from "react";
import { trackActivationEvent, type ActivationCommitment } from "../../lib/activationFunnel";
import { useClipboard, type ClipboardCopyState, type UseClipboardOptions } from "../../packages/ui/src/clipboard";

/**
 * Whether's copy hook: the shared clipboard hook (`@whether/ui` clipboard) with
 * the activation funnel attached. Every clipboard write in the app goes through
 * `writeClipboard`, so "Copied" means the same thing on every control: a write
 * resolved (docs/decisions/feature-log/01-product-surfaces.md 1.1.10).
 */
export {
  getClipboardUiState,
  isClipboardAvailable,
  isClipboardTargetDisabled,
  writeClipboard,
} from "../../packages/ui/src/clipboard";
export type { ClipboardCopyState, ClipboardPayload } from "../../packages/ui/src/clipboard";

type UseClipboardCopyOptions = Omit<UseClipboardOptions, "onCopied"> & {
  /**
   * The activation funnel's `committed` step, for a copy of the guidance itself.
   * Reported once per confirmed write, never on a failed one. A function picks
   * it per target, for a control that copies more than one format; returning
   * null leaves that target unreported. Plain `null` is a caller saying the
   * copy is not the guidance at all — an article anchor, a blank template, a
   * preview-only sample — and `tests/repoRules/copyCommitmentCoverage.test.ts` requires
   * every caller to say one or the other.
   *
   * Only `/share` reported a copy until 2026-09-23, so every copy made on `/` —
   * Copy Brief, the sticky strip, the share rail — was invisible to the funnel
   * that defines activation as a copy or a subscribe.
   */
  commitment?: ActivationCommitment | null | ((target: string | null) => ActivationCommitment | null);
};

export const useClipboardCopy = (options: UseClipboardCopyOptions = {}): ClipboardCopyState => {
  const { commitment, ...clipboardOptions } = options;
  // The shared hook calls this only after a write resolved, so a failed copy is never reported.
  const onCopied = useCallback(
    (target: string | null) => {
      const committed = typeof commitment === "function" ? commitment(target) : commitment;
      if (committed) {
        trackActivationEvent({ step: "committed", path: window.location.pathname, commitment: committed });
      }
    },
    [commitment]
  );
  return useClipboard({ ...clipboardOptions, onCopied });
};
