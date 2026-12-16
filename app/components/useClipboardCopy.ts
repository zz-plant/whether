"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { trackActivationEvent, type ActivationCommitment } from "../../lib/activationFunnel";

type ClipboardCopyStatus = "idle" | "copying" | "copied" | "error";
type ClipboardCopyErrorReason = "unavailable" | "write-failed";

/** One value a `ClipboardItem` takes per MIME type; a promise lets an image render
 *  inside the click that asked for it (Safari refuses a write once that click is spent). */
type ClipboardItemValue = string | Blob | PromiseLike<string | Blob>;

/**
 * What a copy control writes. Every clipboard write in the app goes through
 * `writeClipboard`, so "Copied" means the same thing on every control: a write
 * resolved (docs/decisions/feature-log/01-product-surfaces.md 1.1.10).
 *
 * - a string: plain text, through `writeText`.
 * - `{ text, html }`: one `ClipboardItem` with both, so a paste into Notion,
 *   Keynote or Google Slides keeps its formatting; plain `text` where the rich
 *   write is missing or refused.
 * - `{ items, fallbackText? }`: any `ClipboardItem` data, an image's
 *   `Promise<Blob>` included; `fallbackText` through `writeText` when the item
 *   write is missing or refused, otherwise the write fails.
 */
type ClipboardPayload =
  | string
  | { text: string; html?: string }
  | { items: Record<string, ClipboardItemValue>; fallbackText?: string };

type ClipboardWriteResult = { ok: true } | { ok: false; reason: ClipboardCopyErrorReason };

const clipboardApi = (): Clipboard | undefined =>
  typeof navigator === "undefined" ? undefined : navigator.clipboard;

const canWriteItems = () =>
  typeof clipboardApi()?.write === "function" && typeof ClipboardItem !== "undefined";

const canWriteText = () => typeof clipboardApi()?.writeText === "function";

const payloadText = (payload: ClipboardPayload): string | undefined =>
  typeof payload === "string" ? payload : "items" in payload ? payload.fallbackText : payload.text;

const payloadItems = (payload: ClipboardPayload): Record<string, ClipboardItemValue> | null => {
  if (typeof payload === "string") return null;
  if ("items" in payload) return payload.items;
  if (payload.html === undefined) return null;
  return {
    "text/plain": new Blob([payload.text], { type: "text/plain" }),
    "text/html": new Blob([payload.html], { type: "text/html" }),
  };
};

/** Whether this browser offers a write that could carry `payload` (plain text by default). */
export const isClipboardAvailable = (payload: ClipboardPayload = ""): boolean => {
  const hasItems = typeof payload !== "string" && ("items" in payload || payload.html !== undefined);
  return (hasItems && canWriteItems()) || (payloadText(payload) !== undefined && canWriteText());
};

/**
 * The one clipboard write. Resolves `{ ok: true }` only after a write resolved:
 * the rich item first where the payload has one, then its plain text. Never
 * throws.
 */
export const writeClipboard = async (payload: ClipboardPayload): Promise<ClipboardWriteResult> => {
  if (!isClipboardAvailable(payload)) return { ok: false, reason: "unavailable" };
  const items = payloadItems(payload);
  if (items && canWriteItems()) {
    try {
      await navigator.clipboard.write([new ClipboardItem(items)]);
      return { ok: true };
    } catch {
      // Fall through to the plain text, where the payload has one.
    }
  }
  const text = payloadText(payload);
  if (text !== undefined && canWriteText()) {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    } catch {
      return { ok: false, reason: "write-failed" };
    }
  }
  return { ok: false, reason: "write-failed" };
};
type ClipboardUiStateTarget = Pick<
  ClipboardCopyState,
  "status" | "error" | "activeTarget" | "copiedTarget"
>;

type ClipboardUiStateOptions = {
  includeError?: boolean;
  requireCopiedStatus?: boolean;
};

type UseClipboardCopyOptions = {
  resetDelay?: number;
  /**
   * Clears a failure after this many milliseconds, for a control whose label
   * should return to its resting text. Unset, a failure stays until the next
   * copy, as it always has.
   */
  errorResetDelay?: number;
  /**
   * The activation funnel's `committed` step, for a copy of the guidance itself.
   * Reported once per confirmed write, never on a failed one. A function picks
   * it per target, for a control that copies more than one format; returning
   * null leaves that target unreported. Plain `null` is a caller saying the
   * copy is not the guidance at all — an article anchor, a blank template, a
   * preview-only sample — and `tests/copyCommitmentCoverage.test.ts` requires
   * every caller to say one or the other.
   *
   * Only `/share` reported a copy until 2026-09-23, so every copy made on `/` —
   * Copy Brief, the sticky strip, the share rail — was invisible to the funnel
   * that defines activation as a copy or a subscribe.
   */
  commitment?: ActivationCommitment | null | ((target: string | null) => ActivationCommitment | null);
};

export type ClipboardCopyState = {
  status: ClipboardCopyStatus;
  error: boolean;
  errorReason: ClipboardCopyErrorReason | null;
  activeTarget: string | null;
  copiedTarget: string | null;
  /** The target whose last copy failed, for a list of copy buttons that each show their own failure. */
  failedTarget: string | null;
  /** Plain text, as every caller passed before 2026-12-16, or a rich payload (`ClipboardPayload`). */
  copyToClipboard: (payload: ClipboardPayload, target?: string) => Promise<boolean>;
};

export const getClipboardUiState = (
  target: string,
  state: ClipboardUiStateTarget,
  options: ClipboardUiStateOptions = {}
): ClipboardCopyStatus => {
  const { includeError = true, requireCopiedStatus = false } = options;

  if (state.status === "copying" && state.activeTarget === target) {
    return "copying";
  }

  if (state.copiedTarget === target && (!requireCopiedStatus || state.status === "copied")) {
    return "copied";
  }

  if (includeError && state.error) {
    return "error";
  }

  return "idle";
};

export const isClipboardTargetDisabled = (
  target: string,
  state: Pick<ClipboardCopyState, "status" | "activeTarget">
) => state.status === "copying" && state.activeTarget !== target;

export const useClipboardCopy = (
  options: UseClipboardCopyOptions = {}
): ClipboardCopyState => {
  const { resetDelay = 2000, errorResetDelay, commitment } = options;
  const [status, setStatus] = useState<ClipboardCopyStatus>("idle");
  const [error, setError] = useState(false);
  const [errorReason, setErrorReason] = useState<ClipboardCopyErrorReason | null>(null);
  const [activeTarget, setActiveTarget] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [failedTarget, setFailedTarget] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const statusRef = useRef<ClipboardCopyStatus>("idle");

  const clearResetTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearResetTimer();
    };
  }, [clearResetTimer]);

  const fail = useCallback(
    (reason: ClipboardCopyErrorReason, target: string | null) => {
      setError(true);
      setErrorReason(reason);
      setFailedTarget(target);
      setStatus("error");
      statusRef.current = "error";
      if (errorResetDelay === undefined) return;
      clearResetTimer();
      timeoutRef.current = window.setTimeout(() => {
        setError(false);
        setErrorReason(null);
        setFailedTarget(null);
        setStatus("idle");
        statusRef.current = "idle";
      }, errorResetDelay);
    },
    [clearResetTimer, errorResetDelay]
  );

  const copyToClipboard = useCallback(
    async (payload: ClipboardPayload, target?: string) => {
      if (statusRef.current === "copying") {
        return false;
      }
      if (!isClipboardAvailable(payload)) {
        fail("unavailable", target ?? null);
        return false;
      }
      setStatus("copying");
      statusRef.current = "copying";
      setActiveTarget(target ?? null);
      try {
        const result = await writeClipboard(payload);
        if (!result.ok) {
          fail(result.reason, target ?? null);
          return false;
        }
        setError(false);
        setErrorReason(null);
        setFailedTarget(null);
        setStatus("copied");
        statusRef.current = "copied";
        setCopiedTarget(target ?? null);
        // Only a resolved write reaches this line, so a failed copy is never reported.
        const committed = typeof commitment === "function" ? commitment(target ?? null) : commitment;
        if (committed) {
          trackActivationEvent({ step: "committed", path: window.location.pathname, commitment: committed });
        }
        clearResetTimer();
        timeoutRef.current = window.setTimeout(() => {
          setStatus("idle");
          statusRef.current = "idle";
          setCopiedTarget(null);
        }, resetDelay);
        return true;
      } finally {
        setActiveTarget(null);
      }
    },
    [clearResetTimer, commitment, fail, resetDelay]
  );

  return {
    status,
    error,
    errorReason,
    activeTarget,
    copiedTarget,
    failedTarget,
    copyToClipboard,
  };
};
