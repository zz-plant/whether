"use client";

import { AsyncStatus, type AsyncState } from "./AsyncStatus";

/**
 * A proposed agent action, shown before it runs: what will be checked, that it is
 * read-only, and explicit approve/cancel controls. The same card can carry a running
 * state so the reader sees the action's progress and can still cancel.
 */
export function AgentActionCard({
  title,
  description,
  detail,
  approveLabel,
  cancelLabel = "Cancel",
  onApprove,
  onCancel,
  state = "idle",
}: {
  title: string;
  description: string;
  detail?: string;
  approveLabel: string;
  cancelLabel?: string;
  onApprove: () => void;
  onCancel: () => void;
  state?: AsyncState;
}) {
  const running = state === "running";
  return (
    <section
      data-agent-action-card
      className="space-y-3 rounded-lg border border-[color:var(--border-default)] bg-[var(--bg-raised)] p-4"
      aria-label={title}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-fluid-base font-semibold text-slate-100">{title}</h3>
        <span className="font-mono text-fluid-nano uppercase tracking-wider text-slate-400">Read-only</span>
      </div>
      <p className="text-fluid-sm text-slate-300">{description}</p>
      {detail ? <p className="text-fluid-nano font-mono text-slate-400">{detail}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onApprove}
          disabled={running}
          className="weather-button-primary weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-fluid-sm font-semibold disabled:opacity-60"
        >
          {running ? "Running…" : approveLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-fluid-sm font-semibold"
        >
          {cancelLabel}
        </button>
      </div>
      <AsyncStatus state={state} label={running ? "Checking" : state === "failed" ? "That check failed" : ""} onCancel={running ? onCancel : undefined} />
    </section>
  );
}
