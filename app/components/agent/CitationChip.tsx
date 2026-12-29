"use client";

import { useId } from "react";
import { CloseIcon } from "../uiIcons";
import { CLOSE_CONTROL_CLASS } from "../ui/closeControl";
import { CopyTextButton } from "../copyTextButton";

type CitationSource = {
  /** The source's own name: "FRED", "SEC EDGAR Item 2.05", "Whether answer page". */
  label: string;
  href?: string;
  observedAt?: string;
  detail?: string;
  quote?: string;
};

/**
 * An inline source marker that opens its provenance in a native popover.
 *
 * AI-era answers need a citation a reader can check without leaving the sentence:
 * source, observation date, method and a one-click quote. The native popover keeps
 * it script-free for the shell, and the quote copy uses the shared clipboard hook.
 */
export function CitationChip({ source, index, className = "" }: { source: CitationSource; index?: number; className?: string }) {
  const id = `citation-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className={`weather-hit weather-focus-ring inline cursor-help rounded-sm p-0 font-mono text-fluid-nano font-semibold text-[var(--accent-action)] underline decoration-dotted underline-offset-4 ${className}`.trim()}
        aria-label={`Source: ${source.label}`}
      >
        {index === undefined ? "Source" : `[${index}]`}
      </button>
      <dialog
        id={id}
        popover="auto"
        aria-label={source.label}
        className="relative m-auto max-w-sm rounded-lg border border-[color:var(--border-default)] bg-[color:var(--bg-panel)] p-4 pr-12 text-left text-sm leading-relaxed text-slate-200 shadow-xl"
      >
        <button
          type="button"
          popoverTarget={id}
          popoverTargetAction="hide"
          aria-label={`Close ${source.label}`}
          className={`${CLOSE_CONTROL_CLASS} absolute right-1 top-1`}
        >
          <CloseIcon />
        </button>
        <p className="font-semibold text-slate-100">{source.label}</p>
        {source.observedAt ? <p className="mt-1 text-xs text-slate-400">Observed {source.observedAt}</p> : null}
        {source.detail ? <p className="mt-1 text-slate-300">{source.detail}</p> : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {source.href ? (
            <a
              href={source.href}
              target="_blank"
              rel="noopener noreferrer"
              className="weather-hit weather-focus-ring text-fluid-sm font-semibold text-[var(--accent-action)] underline underline-offset-4"
            >
              Open source
            </a>
          ) : null}
          {source.quote ? (
            <CopyTextButton label="Copy quote" text={source.quote} targetId={`${id}-quote`} activationCommitment={null} compact />
          ) : null}
        </div>
      </dialog>
    </>
  );
}
