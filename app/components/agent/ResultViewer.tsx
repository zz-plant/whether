"use client";

import { useState } from "react";
import { CopyTextButton } from "../copyTextButton";

/**
 * A structured agent result: pretty or raw, copy, and download. The raw view is the
 * exact payload an agent receives; the pretty view is the same payload indented.
 */
export function ResultViewer({
  value,
  rawValue,
  filename = "result.json",
  mimeType = "application/json",
  className = "",
}: {
  value: string;
  rawValue?: string;
  filename?: string;
  mimeType?: string;
  className?: string;
}) {
  const [view, setView] = useState<"pretty" | "raw">("pretty");
  const shown = view === "raw" && rawValue !== undefined ? rawValue : value;

  const download = () => {
    const blob = new Blob([shown], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div data-result-viewer className={`space-y-2 ${className}`.trim()}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-fluid-nano font-mono">
          {(["pretty", "raw"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              disabled={option === "raw" && rawValue === undefined}
              onClick={() => setView(option)}
              className={`weather-focus-ring min-h-[36px] rounded-md px-2 font-semibold uppercase tracking-wider ${
                view === option ? "bg-[var(--bg-nested-light)] text-slate-100" : "text-slate-400 disabled:opacity-40"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CopyTextButton label="Copy result" text={shown} targetId={`${filename}-copy`} activationCommitment={null} compact />
          <button
            type="button"
            onClick={download}
            className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center px-3 py-2 text-fluid-sm font-semibold"
          >
            Download
          </button>
        </div>
      </div>
      <pre className="max-h-[28rem] overflow-auto rounded-md border border-[color:var(--border-subtle)] bg-[var(--bg-nested)] p-3 font-mono text-fluid-sm leading-relaxed text-slate-200">
        {shown}
      </pre>
    </div>
  );
}
