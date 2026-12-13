"use client";

import { useCallback, useMemo, useState } from "react";
import { createBrowserSource, useBrowserSource } from "../browserSource";
import { useOperatorProfile } from "../useOperatorProfile";
import { netMonthlyBurnUsd, resolveProfileRunway } from "../../../lib/operatorProfile";
import {
  evaluateTrackedDecisions,
  formatTrackedDecisionsMarkdown,
  LOCAL_TRACKED_DECISIONS_EVENT,
  LOCAL_TRACKED_DECISIONS_KEY,
  parseTrackedDecisions,
  type TrackedLocalDecision,
} from "../../../lib/report/localTrackedDecisions";
import type { StalenessVerdict } from "../../../lib/report/decisionStaleness";

const readTrackedDecisions = (): TrackedLocalDecision[] => {
  try {
    return parseTrackedDecisions(window.localStorage.getItem(LOCAL_TRACKED_DECISIONS_KEY));
  } catch {
    return [];
  }
};

const trackedDecisionsSource = createBrowserSource<TrackedLocalDecision[]>({
  read: readTrackedDecisions,
  serverValue: [],
  watch: (onChange) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LOCAL_TRACKED_DECISIONS_KEY) onChange();
    };
    window.addEventListener(LOCAL_TRACKED_DECISIONS_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(LOCAL_TRACKED_DECISIONS_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  },
});

export const saveTrackedLocalDecision = (decision: TrackedLocalDecision): void => {
  try {
    const existing = readTrackedDecisions().filter((item) => item.id !== decision.id);
    const next = [decision, ...existing].slice(0, 25);
    window.localStorage.setItem(LOCAL_TRACKED_DECISIONS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(LOCAL_TRACKED_DECISIONS_EVENT));
  } catch {
    // Storage unavailable; browser-only tracking skips silently.
  }
};

const removeTrackedLocalDecision = (id: string): void => {
  try {
    const next = readTrackedDecisions().filter((item) => item.id !== id);
    window.localStorage.setItem(LOCAL_TRACKED_DECISIONS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(LOCAL_TRACKED_DECISIONS_EVENT));
  } catch {
    // Storage unavailable.
  }
};

const verdictBadgeClass = (verdict: StalenessVerdict): string => {
  if (verdict === "RECONSIDER") return "border-rose-500/40 bg-rose-500/15 text-rose-200";
  if (verdict === "WATCH") return "border-amber-500/40 bg-amber-500/15 text-amber-200";
  return "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
};

/**
 * Returning-visit decision attention queue on `/`.
 *
 * Reads browser-local tracked decisions and checks each one's recorded macro
 * and company assumptions (runway floor, monthly net burn, payback cap) against
 * today's reading and the operator's current profile. Server-renders nothing so
 * hydration matches cleanly and first-time visitors see zero chrome.
 */
export function TrackedDecisionsQueue({
  tightness,
  riskAppetite,
  recordDateLabel,
}: {
  tightness: number;
  riskAppetite: number;
  recordDateLabel: string;
}) {
  const decisions = useBrowserSource(trackedDecisionsSource);
  const { profile } = useOperatorProfile();
  const [copied, setCopied] = useState(false);

  const runway = useMemo(() => resolveProfileRunway(profile), [profile]);
  const currentRunwayMonths = runway && runway.basis !== "cash-flow-positive" ? runway.months : undefined;
  const currentMonthlyBurnUsd = useMemo(() => netMonthlyBurnUsd(profile), [profile]);

  const evaluated = useMemo(
    () =>
      evaluateTrackedDecisions(decisions, {
        tightness,
        riskAppetite,
        runwayMonths: currentRunwayMonths,
        monthlyBurnUsd: currentMonthlyBurnUsd,
      }),
    [decisions, tightness, riskAppetite, currentRunwayMonths, currentMonthlyBurnUsd],
  );

  const handleCopy = useCallback(async () => {
    const markdown = formatTrackedDecisionsMarkdown(evaluated, recordDateLabel);
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [evaluated, recordDateLabel]);

  if (evaluated.length === 0) return null;

  const needsAttention = evaluated.filter((item) => item.verdict !== "STAND");
  const standing = evaluated.filter((item) => item.verdict === "STAND");

  return (
    <section
      data-testid="tracked-decisions-queue"
      aria-label="Tracked decisions attention queue"
      className="weather-surface mt-4 space-y-3 px-4 py-3.5 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-fluid-sm font-semibold text-slate-100">
          {needsAttention.length > 0
            ? `${needsAttention.length} ${needsAttention.length === 1 ? "decision needs" : "decisions need"} attention`
            : `All ${evaluated.length} tracked ${evaluated.length === 1 ? "decision stands" : "decisions stand"}`}
        </p>
        <button
          type="button"
          onClick={handleCopy}
          className="weather-button inline-flex min-h-[34px] items-center px-3 py-1 text-fluid-nano font-medium text-slate-200"
        >
          {copied ? "Copied check" : "Copy decision check"}
        </button>
      </div>

      {needsAttention.length > 0 ? (
        <ul className="space-y-2.5">
          {needsAttention.map((item) => (
            <li
              key={item.decision.id}
              data-testid={`tracked-decision-${item.verdict.toLowerCase()}`}
              className="weather-inset flex flex-wrap items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-fluid-sm font-semibold text-slate-100">{item.decision.title}</span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-fluid-nano font-semibold uppercase tracking-wide ${verdictBadgeClass(item.verdict)}`}
                  >
                    {item.verdict}
                  </span>
                </div>
                <p className="text-fluid-nano leading-relaxed text-slate-300">
                  {item.details.length > 0 ? item.details.join(" ") : item.why}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeTrackedLocalDecision(item.decision.id)}
                className="text-fluid-nano text-slate-400 underline decoration-slate-600 underline-offset-4 hover:text-slate-200"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {standing.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[color:var(--border-faint)] pt-2 text-fluid-nano text-slate-400">
          <span className="font-medium text-slate-300">No change:</span>
          {standing.map((item) => (
            <span key={item.decision.id} className="inline-flex items-center gap-1.5">
              <span>{item.decision.title}</span>
              <button
                type="button"
                onClick={() => removeTrackedLocalDecision(item.decision.id)}
                aria-label={`Remove ${item.decision.title}`}
                className="text-slate-500 hover:text-slate-200"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}
