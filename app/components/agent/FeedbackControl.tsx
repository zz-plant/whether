"use client";

import { useState } from "react";
import { STORAGE_KEYS } from "../../../lib/storage/keys";

const REASONS = ["Wrong number", "Missing source", "Unclear", "Too slow"] as const;

/**
 * "Was this useful?" feedback on an agent answer. Kept on the reader's device, with
 * an optional reason when it missed, so a small primitive can feed a review without
 * adding a server write or a new secret.
 */
export function FeedbackControl({ subject, className = "" }: { subject: string; className?: string }) {
  const [choice, setChoice] = useState<"up" | "down" | null>(null);
  const [reason, setReason] = useState<string | null>(null);

  const save = (nextChoice: "up" | "down", nextReason: string | null) => {
    setChoice(nextChoice);
    setReason(nextReason);
    try {
      const key = STORAGE_KEYS.agentFeedback;
      const existing: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      const entries: unknown[] = Array.isArray(existing) ? existing : [];
      entries.push({ subject, choice: nextChoice, reason: nextReason, at: new Date().toISOString() });
      window.localStorage.setItem(key, JSON.stringify(entries.slice(-50)));
    } catch {
      // Feedback is optional; a private-mode storage refusal should not block the page.
    }
    void fetch("/api/telemetry/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ surface: "ask", choice: nextChoice, reason: nextReason }),
      keepalive: true,
    }).catch(() => {});
  };

  return (
    <div data-feedback-control className={`space-y-2 ${className}`.trim()}>
      <div className="flex flex-wrap items-center gap-2 text-fluid-nano text-slate-400">
        <span>Was this useful?</span>
        <button
          type="button"
          aria-pressed={choice === "up"}
          onClick={() => save("up", null)}
          className="weather-hit weather-focus-ring rounded-md px-2 py-1 font-semibold text-slate-300 underline underline-offset-4 aria-pressed:text-slate-100"
        >
          Useful
        </button>
        <button
          type="button"
          aria-pressed={choice === "down"}
          onClick={() => save("down", null)}
          className="weather-hit weather-focus-ring rounded-md px-2 py-1 font-semibold text-slate-300 underline underline-offset-4 aria-pressed:text-slate-100"
        >
          Not useful
        </button>
      </div>
      {choice === "down" ? (
        <div className="flex flex-wrap items-center gap-2 text-fluid-nano">
          {REASONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={reason === option}
              onClick={() => save("down", option)}
              className="weather-hit weather-focus-ring rounded-md border border-[color:var(--border-subtle)] px-2 py-1 text-slate-300 aria-pressed:border-[var(--accent-action)] aria-pressed:text-slate-100"
            >
              {option}
            </button>
          ))}
        </div>
      ) : null}
      <output aria-live="polite" className="block text-fluid-nano text-slate-400">
        {choice ? `Sent${reason ? ` as “${reason}”` : ""}, without your question.` : ""}
      </output>
    </div>
  );
}
