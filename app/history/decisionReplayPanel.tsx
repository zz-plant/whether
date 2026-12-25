"use client";

import { useId, useState } from "react";
import { z } from "zod";
import { MONTH_END_RECORD_JSON_PATH } from "../../lib/report/history/monthEndRecordPaths";
import type { DecisionReplay, ReplayedDecision } from "../../lib/report/decisions/decisionReplay";
import { CopyTextButton } from "../components/copyTextButton";
import { formatCommitmentUsd, parseMoneyInput } from "../../lib/planCommitment";
import { NumberDraftField } from "../components/operatorProfileFields";
import { Button } from "../components/ui/button";

/**
 * A reader's own past decisions against the month-end record (issue 1782).
 *
 * The record and the rules load on the first press, not with the page. The decisions stay in this
 * component: they are sent nowhere and are gone on a reload. So is the monthly burn, which is what
 * the company burned then and must not overwrite the current figure the plan page keeps.
 */
const EXAMPLE = `Q3 2021: hired 15 engineers at $180k each
May 2022: signed an office lease at $40k a month
Oct 2022: hired 4 AEs at $150k each
Feb 2023: froze hiring`;

const recordSchema = z.object({
  rows: z.array(z.object({
    recordDate: z.string(),
    regime: z.enum(["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"]),
    fundingPressure: z.number(),
    riskAppetite: z.number(),
  })),
});

const formatBurn = (value: number | undefined) => (value === undefined ? "" : formatCommitmentUsd(value));

const loadReplay = async () => {
  const [rules, response] = await Promise.all([import("../../lib/report/decisions/decisionReplay"), fetch(MONTH_END_RECORD_JSON_PATH)]);
  if (!response.ok) throw new Error(`The month-end record answered ${response.status}.`);
  return { rules, months: recordSchema.parse(await response.json()).rows };
};

type Loaded = Awaited<ReturnType<typeof loadReplay>>;
type Result = { replay: DecisionReplay; review: string; limits: string; label: Loaded["rules"]["replayOutcomeLabel"] };

/** Crossed-line ink for a commitment made during a hold, which is the only outcome that crossed one. */
const outcomeClassName = (outcome: ReplayedDecision["outcome"]) =>
  outcome === "held" ? "font-semibold text-[color:var(--line-crossed-ink)]" : "font-semibold text-slate-200";

export function DecisionReplayPanel({ recordUrl }: { recordUrl: string }) {
  const id = useId();
  const [monthlyBurnUsd, setMonthlyBurnUsd] = useState<number>();
  const [log, setLog] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");

  const check = async () => {
    if (log.trim() === "") return;
    setStatus("loading");
    try {
      const source = loaded ?? await loadReplay();
      setLoaded(source);
      const replay = source.rules.replayDecisions({ log, monthlyBurnUsd, months: source.months });
      setResult({
        replay,
        review: source.rules.buildReplayReview(replay, recordUrl),
        limits: source.rules.REPLAY_LIMITS,
        label: source.rules.replayOutcomeLabel,
      });
      setStatus("idle");
    } catch {
      setResult(null);
      setStatus("failed");
    }
  };

  return (
    <div className="mt-4 space-y-5">
      {/* No form: a press before the script loads would submit it, reload the page and lose the list. */}
      <div className="max-w-prose space-y-4">
        <div>
          <label htmlFor={`${id}-log`} className="block text-sm font-semibold text-slate-100">Your decisions, one per line</label>
          <p id={`${id}-hint`} className="mt-1 text-fluid-sm text-slate-400">
            Give each a month or quarter and what it cost. They stay in this browser tab.
          </p>
          <textarea
            id={`${id}-log`}
            aria-describedby={`${id}-hint`}
            rows={5}
            value={log}
            placeholder={EXAMPLE}
            onChange={(event) => setLog(event.target.value)}
            className="weather-input mt-2 w-full px-3.5 py-2.5"
          />
          {log === "" ? (
            <button type="button" onClick={() => setLog(EXAMPLE)} className="weather-hit py-2 text-fluid-sm font-semibold text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
              Use this example
            </button>
          ) : null}
        </div>
        <NumberDraftField
          label="What you burned a month at the time ($)"
          hint="Cash out minus cash in. We use it to turn the total into months of runway."
          placeholder="e.g. $400k"
          value={monthlyBurnUsd}
          onCommit={setMonthlyBurnUsd}
          parse={parseMoneyInput}
          allows={(value) => value > 0}
          format={formatBurn}
          settle={(draft, value) => (draft.trim() === "" || draft === formatBurn(value) ? formatBurn(value) : null)}
          unitHint="Enter dollars, like $400k or 400000."
          optional
          className="max-w-xs"
        />
        <Button type="button" onClick={() => void check()} disabled={status === "loading"}>{status === "loading" ? "Checking…" : "Check them"}</Button>
      </div>

      <div aria-live="polite">
        {status === "failed" ? <p className="text-sm text-slate-300">The record didn&rsquo;t load. Press Check them to try again.</p> : null}
        {result ? (
          <div className="space-y-4">
            <p className="max-w-prose text-lg font-semibold text-slate-100">{result.replay.summary}</p>
            {result.replay.decisions.length > 0 ? (
              <ul className="max-w-prose divide-y divide-[color:var(--border-subtle)]">
                {result.replay.decisions.map((decision, index) => (
                  <li key={index} className="py-3 text-sm text-slate-300">
                    <p className="text-slate-100">{decision.when}: {decision.text}</p>
                    <p className="mt-1"><span className={outcomeClassName(decision.outcome)}>{result.label(decision.outcome)}.</span> {decision.finding}</p>
                  </li>
                ))}
              </ul>
            ) : null}
            {result.replay.undated.length > 0 ? (
              <p className="max-w-prose text-sm text-slate-300">
                Add a month or quarter to: {result.replay.undated.join("; ")}
              </p>
            ) : null}
            {result.replay.skipped > 0 ? (
              <p className="max-w-prose text-sm text-slate-300">This checks 40 lines at a time, and the last {result.replay.skipped} were left out.</p>
            ) : null}
            <p className="max-w-prose text-fluid-sm text-slate-400">{result.limits}</p>
            {result.replay.decisions.length > 0 ? <CopyTextButton label="Copy the review" text={result.review} targetId="decision-replay" /> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
