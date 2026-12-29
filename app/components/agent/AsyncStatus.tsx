"use client";

import { Loader2, RotateCcw, X } from "../../../packages/ui/src/icons";

export type AsyncState = "idle" | "running" | "complete" | "failed";

/**
 * The one status line for an agent request: running, complete or failed, with the
 * elapsed time and the two actions a modern async surface owes the reader (cancel
 * while running, retry after a failure). Announced politely for screen readers.
 */
export function AsyncStatus({
  state,
  label,
  detail,
  onCancel,
  onRetry,
  className = "",
}: {
  state: AsyncState;
  label: string;
  detail?: string;
  onCancel?: () => void;
  onRetry?: () => void;
  className?: string;
}) {
  if (state === "idle") return null;
  return (
    <output
      aria-live="polite"
      data-agent-status={state}
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 text-fluid-sm text-slate-300 ${className}`.trim()}
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
        {state === "running" ? <Loader2 aria-hidden="true" size={16} className="animate-spin motion-reduce:animate-none" /> : null}
        {label}
      </span>
      {detail ? <span className="text-slate-400">{detail}</span> : null}
      {state === "running" && onCancel ? (
        <button
          type="button"
          onClick={onCancel}
          className="weather-hit weather-focus-ring inline-flex items-center gap-1 font-semibold text-[var(--accent-action)] underline underline-offset-4"
        >
          <X aria-hidden="true" size={14} />
          Cancel
        </button>
      ) : null}
      {state === "failed" && onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="weather-hit weather-focus-ring inline-flex items-center gap-1 font-semibold text-[var(--accent-action)] underline underline-offset-4"
        >
          <RotateCcw aria-hidden="true" size={14} />
          Retry
        </button>
      ) : null}
    </output>
  );
}
