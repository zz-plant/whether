"use client";

import { formatAreaNote, type AreaDecision } from "../../../lib/report/home/areaDecision";
import type { RegimeKey } from "../../../lib/regimeEngine";
import { RunwayAreaNote } from "../RunwayConditionedNotes";
import { ActionLink, PlainActionLink } from "../ui/actionLink";
import { useClipboardCopy } from "../useClipboardCopy";
import { CheckIcon, CopyIcon } from "../uiIcons";

/**
 * One area opened in its row on the brief (`buildAreaDecision`): what not to say yes to,
 * what each of its lines takes, then the three things a reader does with it. The action
 * and the line's name are in the row directly above, so neither is repeated here.
 */
export function AreaDecisionPanel({ decision, regime, calibration }: { decision: AreaDecision; regime?: RegimeKey; calibration: string }) {
  const { status, error, copyToClipboard } = useClipboardCopy({ commitment: "copied_slack" });
  const copyLabel = status === "copied" ? "Copied" : status === "copying" ? "Copying…" : error ? "Copy failed" : "Copy for Monday’s meeting";
  return (
    <div
      data-area-decision={decision.area}
      className="space-y-3 px-4 pb-5 pt-1 pl-[3.25rem] text-fluid-sm leading-snug animate-in fade-in-50 duration-200 motion-reduce:animate-none sm:px-5 sm:pl-14 @[44rem]:pl-[21.5rem]"
    >
      {decision.notNow ? <p className="max-w-[60ch] text-[var(--app-text)]">{decision.notNow}</p> : null}
      {regime ? <div className="empty:hidden"><RunwayAreaNote regime={regime} area={decision.area} /></div> : null}
      <div className="space-y-2">
        <p className="font-semibold text-[var(--app-text)]">{decision.heading}</p>
        <ul className="space-y-2">
          {decision.lines.map((line) => (
            <li key={line.text} data-area-line-now={line.met ? "met" : "waiting"} className="max-w-[60ch] border-l-2 border-[color:var(--border-subtle)] pl-3">
              <p className="tabular-nums text-[var(--app-text)]">{line.text}</p>
              {line.rate ? <p className="tabular-nums text-[var(--app-text-muted)]">{line.rate}</p> : null}
            </li>
          ))}
        </ul>
        {decision.also ? <p className="max-w-[60ch] text-[var(--app-text-secondary)]">{decision.also}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
        <button
          type="button"
          className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-fluid-sm font-semibold"
          data-testid="copy-slack-takeaway"
          onClick={() => void copyToClipboard(formatAreaNote(decision.note, calibration), `slack-takeaway-${decision.area}`)}
        >
          {status === "copied" ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
          <span aria-live="polite">{copyLabel}</span>
        </button>
        {decision.test ? (
          <PlainActionLink href={decision.test.href} data-area-test-link>{decision.test.label}</PlainActionLink>
        ) : null}
        {decision.answer ? (
          <ActionLink href={decision.answer.href} variant="inline" aria-label={decision.answer.title}>Read the full answer →</ActionLink>
        ) : null}
      </div>
    </div>
  );
}
