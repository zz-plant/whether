"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check } from "../../../packages/ui/src/icons";
import { requestSubscription } from "../../components/subscribeRequest";
import { trackActivationEvent } from "../../../lib/activationFunnel";
import { decisionAreaLabel, ruleMetricLabel, type DecisionArea } from "../../../lib/report/decisions/boundedDecisionRules";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import type { PlanLineCondition, PlanLines } from "../../../lib/alert/planLines";
import { runwayBandLabel } from "../../../lib/report/company/operatorRunway";
import { compareOwnRule } from "../../../lib/report/decisions/ruleRegions";
import { useOperatorRunway } from "../../components/useOperatorRunway";
import { RuleRegionMap } from "../../components/ui/ruleRegionMap";

type Scores = { tightness: number; riskAppetite: number };

/**
 * "Set this plan's lines": the step where a plan's pause and restart lines are
 * agreed once, and an email goes out the day one is crossed.
 *
 * The guidance moves a few times a year, so this is the use that fits it: lines
 * set when the plan is made, not a verdict read every Monday. The form starts
 * from the published rules (`planLinesFromRules`), so a reader moves a number
 * rather than writing a rule, and the metric, the direction and the join stay
 * the published ones — a pause on any of its lines, a resume on all of them.
 *
 * Nothing is kept in the browser. The lines travel with the email address to the
 * subscription, where they wait for the confirmation link (`pendingPlanLines`):
 * a request can name any inbox, so lines count only once that inbox says yes.
 *
 * So does the reader's runway band, if they have chosen one and leave the box
 * ticked: every company keeping the published lines is emailed on the same day,
 * and the band is what lets that email say what the crossing means for this one
 * (`describePlanLineCrossing`). The band, never a cash or runway figure.
 *
 * Given this week's reading, each area draws the rules table's small chart beside its
 * numbers (2026-11-18): the published rule shaded as the table draws it, and the reader's
 * moved numbers as a dashed outline in the ink over it, redrawn as they type. Under it, in
 * words, what they moved and whether their numbers would put the area somewhere else this
 * week (`compareOwnRule`, judged by the table's own predicates). The published rule and
 * the page's other drawings never move with these numbers.
 */

const clampLine = (raw: string): number | null => {
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
};

function ConditionInputs({
  area,
  side,
  conditions,
  onChange,
}: {
  area: DecisionArea;
  side: "pause" | "resume";
  conditions: readonly PlanLineCondition[];
  onChange: (index: number, value: number) => void;
}) {
  const join = side === "pause" ? "or" : "and";
  return (
    <>
      {conditions.map((condition, index) => (
        <span key={`${condition.metric}${condition.operator}`} className="inline-flex flex-wrap items-center gap-1.5">
          {index > 0 ? <span className="text-slate-400">{join}</span> : null}
          <span>
            {ruleMetricLabel[condition.metric]} {condition.operator}
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            defaultValue={condition.value}
            aria-label={`${decisionAreaLabel(area)}, ${side === "pause" ? "pause" : "resume"}: ${ruleMetricLabel[condition.metric]} ${condition.operator === ">" ? "above" : "below"}`}
            onChange={(event) => {
              const value = clampLine(event.target.value);
              if (value !== null) onChange(index, value);
            }}
            className="weather-input min-h-11 w-[4.5rem] px-2 py-1 text-base tabular-nums text-slate-100 sm:text-xs"
          />
        </span>
      ))}
    </>
  );
}

export function PlanLinesForm({
  defaults,
  watch = [],
  reading,
}: {
  defaults: readonly PlanLines[];
  /** The areas a link asked to watch (`?watch=`); every area when it names none of these. */
  watch?: readonly DecisionArea[];
  /** This week's scores and change lines, for the small chart beside each area; no charts without them. */
  reading?: { scores: Scores; changeLines: Scores };
}) {
  const [lines, setLines] = useState<PlanLines[]>(() =>
    defaults.map((line) => ({ ...line, pause: [...line.pause], resume: [...line.resume] })),
  );
  const [watched, setWatched] = useState<ReadonlySet<DecisionArea>>(() => {
    const asked = defaults.map((line) => line.area).filter((area) => watch.includes(area));
    return new Set(asked.length > 0 ? asked : defaults.map((line) => line.area));
  });
  const { runwayBand, runwayBandFixed } = useOperatorRunway();
  const [sendBand, setSendBand] = useState(true);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  /* Sent with no area ticked: the button stays live (§III), and this says why nothing went. */
  const [noAreas, setNoAreas] = useState(false);
  const firstArea = useRef<HTMLInputElement>(null);

  const updateCondition = (area: DecisionArea, side: "pause" | "resume", index: number, value: number) => {
    setLines((current) =>
      current.map((line) =>
        line.area === area
          ? { ...line, [side]: line[side].map((condition, at) => (at === index ? { ...condition, value } : condition)) }
          : line,
      ),
    );
  };

  const toggleArea = (area: DecisionArea) => {
    setNoAreas(false);
    setWatched((current) => {
      const next = new Set(current);
      if (next.has(area)) next.delete(area);
      else next.add(area);
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const planLines = lines.filter((line) => watched.has(line.area));
    if (planLines.length === 0) {
      setNoAreas(true);
      firstArea.current?.focus();
      return;
    }
    setStatus("loading");
    const result = await requestSubscription(email, {
      alerts: true,
      planLines,
      ...(runwayBand && sendBand ? { runwayBand, runwayBandFixed } : {}),
    });
    setStatus(result.ok ? "success" : "error");
    setMessage(result.ok ? "Check your email to confirm. Your rules start as soon as you do." : result.message);
    if (result.ok) trackActivationEvent({ step: "committed", path: "/operate", commitment: "subscribed" });
  };

  if (defaults.length === 0) return null;

  return (
    <form onSubmit={handleSubmit} aria-label={"Your own numbers"} data-testid="plan-lines-form" className="space-y-4">
      {/* The step's own line already says these start at the published lines and
          that a crossing sends one email; this says how to use them. */}
      <p className="max-w-[60ch] text-sm text-slate-300">
        For example, release the second half of a hiring plan once funding pressure falls below 60. Untick
        any area you aren&apos;t planning.
      </p>
      {/* The small charts' domain, once for the five (§XV), as the rules table states it. */}
      {reading ? (
        <p className="max-w-[60ch] text-xs leading-5 text-slate-400" data-rule-map-key="">
          On each chart, risk appetite runs 0–100 across and funding pressure 0–100 down. Our rule is shaded, and yours shows up dashed once you change a number. The dot is this week.
        </p>
      ) : null}

      <ul className="space-y-3">
        {lines.map((line, index) => {
          const on = watched.has(line.area);
          const published = defaults.find((candidate) => candidate.area === line.area);
          const comparison = reading && published ? compareOwnRule({ published, own: line, scores: reading.scores }) : null;
          const fieldset = (
            <fieldset disabled={!on} className="space-y-2 text-xs text-slate-300 disabled:opacity-50">
              <legend className="sr-only">{decisionAreaLabel(line.area)} rule</legend>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400">{DECISION_CONTRACT_LABELS.threshold.pauseIf}</span>
                <ConditionInputs
                  area={line.area}
                  side="pause"
                  conditions={line.pause}
                  onChange={(at, value) => updateCondition(line.area, "pause", at, value)}
                />
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400">{DECISION_CONTRACT_LABELS.reversal.resumeWhen}</span>
                <ConditionInputs
                  area={line.area}
                  side="resume"
                  conditions={line.resume}
                  onChange={(at, value) => updateCondition(line.area, "resume", at, value)}
                />
              </p>
            </fieldset>
          );
          return (
            <li key={line.area} className="space-y-2 border-t border-[color:var(--border-subtle)] pt-3" data-plan-area={line.area}>
              <label className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-100">
                <input
                  ref={index === 0 ? firstArea : undefined}
                  type="checkbox"
                  checked={on}
                  onChange={() => toggleArea(line.area)}
                  className="size-4 accent-sky-500"
                />
                {decisionAreaLabel(line.area)}
              </label>
              {comparison && reading ? (
                <>
                  {/* The numbers and, beside them, the chart they draw: held to the numbers'
                      width, so on a wide screen the chart sits by them, not at the far edge. */}
                  <div className="weather-sidebar max-w-[36rem] items-start gap-x-4 gap-y-2 [--aside:4.5rem] [--main-min:12rem]">
                    {fieldset}
                    <div className={on ? undefined : "opacity-50"}>
                      <RuleRegionMap
                        area={line.area}
                        idPrefix={`plan-map-${line.area}`}
                        regions={comparison.regions}
                        outline={comparison.outline}
                        scores={reading.scores}
                        changeLines={reading.changeLines}
                        label={comparison.description}
                      />
                    </div>
                  </div>
                  {/* Present while empty, so a screen reader hears the words once a number moves. */}
                  <div aria-live="polite" className="max-w-[60ch] space-y-0.5 text-xs leading-5" data-plan-difference="">
                    {on && comparison.thisWeek ? <p className="font-semibold text-slate-100">{comparison.thisWeek}</p> : null}
                    {on ? comparison.changes.map((change) => <p key={change} className="text-slate-300">{change}</p>) : null}
                  </div>
                </>
              ) : (
                fieldset
              )}
            </li>
          );
        })}
      </ul>
      {noAreas ? (
        <p role="alert" className="text-xs text-rose-300">Tick at least one area first.</p>
      ) : null}

      {runwayBand ? (
        <label className="flex min-h-11 items-start gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={sendBand}
            onChange={() => setSendBand((current) => !current)}
            disabled={status === "loading" || status === "success"}
            className="mt-0.5 size-4 shrink-0 accent-sky-500"
          />
          <span>
            Include my runway band ({runwayBandLabel(runwayBand)}) so alerts can tell me what a change means at my runway.
          </span>
        </label>
      ) : null}

      {status === "success" ? (
        <output className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5 text-xs text-emerald-200">
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{message}</span>
        </output>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <label htmlFor="plan-lines-email" className="sr-only">Email address</label>
            <input
              id="plan-lines-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (status === "error") setStatus("idle");
              }}
              placeholder="you@company.com"
              disabled={status === "loading"}
              aria-invalid={status === "error" ? true : undefined}
              aria-describedby={message ? "plan-lines-message" : undefined}
              className="weather-input min-h-11 min-w-0 grow-[999] basis-56 px-3 py-2 text-base text-slate-100 placeholder:text-slate-500 sm:text-xs"
            />
            <button
              type="submit"
              disabled={status === "loading"}
              className="weather-button weather-focus-ring weather-press-scale inline-flex min-h-11 grow items-center justify-center px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {status === "loading" ? "Sending…" : "Email me when these change"}
            </button>
          </div>
          {status === "error" ? (
            <p id="plan-lines-message" role="alert" className="text-xs text-rose-300">{message}</p>
          ) : null}
          <p className="max-w-[60ch] text-xs text-slate-400">
            We&rsquo;ll send a link to confirm, then email you when one of your numbers is crossed. You&rsquo;ll get our own alerts too. This doesn&rsquo;t add the Monday brief.
          </p>
          <p className="max-w-[60ch] text-xs text-slate-400">
            We store only your email, the lines you picked and, if you include it, your runway band (never a figure). Send again to update them, then confirm.{" "}
            <Link href="/privacy" className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-100">
              What is stored
            </Link>
            .
          </p>
        </div>
      )}
    </form>
  );
}
