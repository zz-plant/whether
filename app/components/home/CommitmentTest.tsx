"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import type { RegimeKey } from "../../../lib/regimeEngine";
import { decisionAreaLabel, decisionAreaOrder, isDecisionArea, type DecisionArea } from "../../../lib/report/boundedDecisionRules";
import { buildCommitmentImpact, describeProfileRunway } from "../../../lib/report/runwayConditionedNotes";
import { RUNWAY_BAND_OPTIONS } from "../../../lib/report/operatorRunway";
import { parseMoneyInput } from "../../../lib/planCommitment";
import { netMonthlyBurnUsd, resolveProfileRunway } from "../../../lib/operatorProfile";
import { OperatorProfileNumberField } from "../operatorProfileFields";
import { useOperatorProfile } from "../useOperatorProfile";
import { useOperatorStage } from "../useOperatorStage";
import { saveTrackedLocalDecision } from "../../../lib/report/localTrackedDecisions";

/**
 * "Test it against your runway": the step from this week's guidance to the
 * reader's own company.
 *
 * The guidance is about the market, and a reader who came with a decision
 * leaves when nothing on the page is about theirs. Figures they know without a
 * finance lead — cash in the bank, what they spend and what comes in a month —
 * and the monthly cost of the decision are enough to say how long the cash
 * lasts, what the decision does to that, and which of the runway notes this
 * week's guidance already carries applies after it (`buildCommitmentImpact`).
 * It asked for runway and burn until 2026-10-01: runway is the figure somebody
 * has to work out, and "burn" was read as spend on /operate and as net burn here.
 *
 * Cash, spend and revenue are the shared operator profile: the same
 * browser-only figures `/operate` and the runway notes read, so entering them
 * once reaches every surface and nothing leaves the browser. A runway typed on
 * /operate still counts until cash replaces it. The decision's cost is not
 * stored; it belongs to one question.
 */
/**
 * The runway chart's scale ends at 36 months; the band boundaries are the
 * canonical ones (6 / 12 / 24), not a local 12/18 mapping, so a reader sees the
 * same bands the guidance and `buildCommitmentImpact` use.
 */
const RUNWAY_BAND_CEILINGS = RUNWAY_BAND_OPTIONS
  .map((option) => option.maxMonths)
  .filter((months): months is number => months !== null);

const QUICK_COMPANY_PRESETS = [
  { id: "seed", label: "Seed", summary: "$1.2M cash, $80k/mo spend, $15k/mo revenue", cashUsd: 1_200_000, monthlyBurnUsd: 80_000, monthlyRevenueUsd: 15_000 },
  { id: "series-a", label: "Series A", summary: "$3.5M cash, $220k/mo spend, $60k/mo revenue", cashUsd: 3_500_000, monthlyBurnUsd: 220_000, monthlyRevenueUsd: 60_000 },
  { id: "series-b", label: "Series B+", summary: "$8.5M cash, $450k/mo spend, $200k/mo revenue", cashUsd: 8_500_000, monthlyBurnUsd: 450_000, monthlyRevenueUsd: 200_000 },
] as const;

export type CommitmentTrackingContext = {
  recordDate: string;
  tightness: number;
  riskAppetite: number;
  tightnessThreshold: number;
  riskAppetiteThreshold: number;
};

export function CommitmentTest({
  regime,
  area,
  showTitle = true,
  areaControl,
  trackingContext,
}: {
  regime: RegimeKey;
  area: DecisionArea;
  /** False where a disclosure's summary already names it. */
  showTitle?: boolean;
  /** The decision-area picker, shown with the rest once cash and spend are in. */
  areaControl?: ReactNode;
  /** Current macro reading, attached when the operator tracks a decision locally. */
  trackingContext?: CommitmentTrackingContext;
}) {
  const { profile, setProfileField } = useOperatorProfile();
  const { stage } = useOperatorStage();
  const costId = useId();
  const titleId = useId();
  const [costDraft, setCostDraft] = useState("");
  const [decisionTitle, setDecisionTitle] = useState("");
  const [trackedNotice, setTrackedNotice] = useState(false);
  const cost = parseMoneyInput(costDraft) ?? undefined;
  /* Two fields first, then the rest (2026-12-08): six inputs at once read as a form to
     fill before any answer, and cash and monthly spend alone already give a runway.
     Revenue, the decision's cost and its area appear once both are in. */
  const basicsIn = typeof profile.cashUsd === "number" && typeof profile.monthlyBurnUsd === "number";

  const runway = useMemo(() => resolveProfileRunway(profile), [profile]);
  const netBurn = useMemo(() => netMonthlyBurnUsd(profile), [profile]);
  /* Today, read once: the cash-out month is the same date in the runway line and
     the impact, and it is a browser-only figure either way (the profile is local). */
  const now = useMemo(() => new Date(), []);
  const impact = useMemo(
    () =>
      buildCommitmentImpact({
        regime,
        area,
        runwayMonths: runway && runway.basis !== "cash-flow-positive" ? runway.months : undefined,
        netMonthlyBurnUsd: netBurn,
        cashUsd: profile.cashUsd,
        newMonthlyCostUsd: cost,
        selfFunded: stage === "bootstrapped",
        debtLimitsRunway: Boolean(runway?.debtLimitsRunway),
        now,
      }),
    [regime, area, runway, netBurn, profile, cost, stage, now],
  );

  const handleTrackDecision = () => {
    if (!trackingContext) return;
    const label =
      decisionTitle.trim() ||
      (costDraft.trim() ? `${decisionAreaLabel(area)} (${costDraft.trim()}/mo)` : `${decisionAreaLabel(area)} decision`);
    const floorMonths =
      typeof impact?.runwayAfter === "number"
        ? Math.max(6, Math.floor(impact.runwayAfter))
        : runway && runway.basis !== "cash-flow-positive"
          ? Math.max(6, Math.floor(runway.months))
          : 12;
    saveTrackedLocalDecision({
      id: typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}`,
      title: label,
      area,
      recordedAt: new Date().toISOString(),
      recordDate: trackingContext.recordDate,
      monthlyCostUsd: cost,
      assumptions: {
        tightness: trackingContext.tightness,
        riskAppetite: trackingContext.riskAppetite,
        tightnessThreshold: trackingContext.tightnessThreshold,
        riskAppetiteThreshold: trackingContext.riskAppetiteThreshold,
        runwayFloorMonths: floorMonths,
        ...(typeof netBurn === "number" && netBurn > 0 ? { monthlyBurnUsd: netBurn + (cost ?? 0) } : {}),
        ...(typeof cost === "number" ? { decisionCostMonthlyUsd: cost } : {}),
      },
    });
    setDecisionTitle("");
    setTrackedNotice(true);
    window.setTimeout(() => setTrackedNotice(false), 2500);
  };

  return (
    <div data-testid="commitment-test" className="space-y-2 border-t border-[color:var(--border-faint)] pt-3">
      {showTitle ? <p className="text-fluid-sm font-medium text-slate-200">Test it against your runway</p> : null}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="commitment-company-presets">
        <span className="text-fluid-nano text-slate-500">Examples:</span>
        {QUICK_COMPANY_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={preset.summary}
            onClick={() => {
              setProfileField("cashUsd", preset.cashUsd);
              setProfileField("monthlyBurnUsd", preset.monthlyBurnUsd);
              setProfileField("monthlyRevenueUsd", preset.monthlyRevenueUsd);
            }}
            className="weather-hit rounded-md border border-[color:var(--border-default)] bg-[color:var(--bg-raised)] px-2 py-0.5 text-fluid-nano font-medium text-slate-300 transition-colors hover:border-[color:var(--border-strong)] hover:text-slate-50"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="weather-grid gap-2 [--col-min:13rem] [--grid-max:2]">
        <OperatorProfileNumberField
          field="cashUsd"
          label="Cash in the bank"
          placeholder="$2.1M"
          value={profile.cashUsd}
          onCommit={(value) => setProfileField("cashUsd", value)}
        />
        <OperatorProfileNumberField
          field="monthlyBurnUsd"
          label="Monthly spend"
          placeholder="$200k"
          value={profile.monthlyBurnUsd}
          onCommit={(value) => setProfileField("monthlyBurnUsd", value)}
        />
      </div>
      {basicsIn ? (
      <div className="weather-grid gap-2 [--col-min:13rem] [--grid-max:2]" data-commitment-more>
        {areaControl}
        <OperatorProfileNumberField
          field="monthlyRevenueUsd"
          label="Monthly revenue"
          placeholder="$50k, or 0"
          value={profile.monthlyRevenueUsd}
          onCommit={(value) => setProfileField("monthlyRevenueUsd", value)}
          optional
        />
        <div>
          <label htmlFor={costId} className="block text-fluid-nano text-slate-400">
            This decision adds, per month
          </label>
          <input
            id={costId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="$20k"
            value={costDraft}
            onChange={(event) => setCostDraft(event.target.value)}
            className="weather-input mt-1 w-full px-3.5 py-2.5"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="text-fluid-nano text-slate-500">Or pick:</span>
            {[
              { label: "+$15k", value: "$15k" },
              { label: "+$30k", value: "$30k" },
              { label: "+$50k", value: "$50k" },
              { label: "+$100k", value: "$100k" },
            ].map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setCostDraft(preset.value)}
                className="weather-hit rounded-md border border-[color:var(--border-default)] bg-[color:var(--bg-raised)] px-2 py-0.5 text-fluid-nano font-medium text-slate-300 transition-colors hover:border-[color:var(--border-strong)] hover:text-slate-50"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      ) : (
        <p className="text-fluid-nano text-slate-500" data-commitment-start>
          Enter cash and spend; figures stay in this browser.
        </p>
      )}
      {/* The profile is browser-only, so this never renders on the server and
          today's date cannot disagree with a server-rendered one. */}
      {runway ? (
        <p data-testid="commitment-runway" className="text-fluid-sm text-slate-300">
          {describeProfileRunway(runway, now)}
        </p>
      ) : null}
      {impact ? (
        <div aria-live="polite" className="space-y-2 text-fluid-sm">
          {typeof impact.runwayBefore === "number" && typeof impact.runwayAfter === "number" ? (
            <div className="weather-inset space-y-1.5">
              <div className="flex items-center justify-between text-fluid-nano text-slate-300">
                <span className="font-medium text-slate-400">Runway after this decision</span>
                <span className="tabular-nums font-semibold">
                  <span className="text-slate-400">{impact.runwayBefore} mo</span>
                  <span className="mx-1 text-slate-500">→</span>
                  <span className={impact.bandChange ? "font-bold text-amber-300" : "text-slate-100"}>
                    {impact.runwayAfter} mo
                  </span>
                  <span className="ml-1.5 font-normal text-slate-400">
                    ({impact.runwayAfter - impact.runwayBefore >= 0 ? "+" : ""}
                    {(impact.runwayAfter - impact.runwayBefore).toFixed(1)} mo)
                  </span>
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-[color:var(--bg-raised)]">
                {/* Canonical band boundaries (6 / 12 / 24 mo), drawn as light rules. */}
                {RUNWAY_BAND_CEILINGS.map((months) => (
                  <div
                    key={months}
                    className="absolute bottom-0 top-0 z-10 w-0.5 bg-slate-500/40"
                    style={{ left: `${(months / 36) * 100}%` }}
                    title={`${months}-month runway band boundary`}
                  />
                ))}
                {/* Previous runway bar */}
                <div
                  className="absolute bottom-0 top-0 rounded-full bg-slate-600/40 transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${Math.min(100, Math.max(0, (impact.runwayBefore / 36) * 100))}%` }}
                />
                {/* New runway bar, colored by the canonical band the runway lands in: critical, tight, or balanced-and-up. */}
                <div
                  className={`absolute bottom-0 top-0 rounded-full transition-[width] duration-300 motion-reduce:transition-none ${
                    impact.runwayAfter < 6
                      ? "bg-rose-500"
                      : impact.runwayAfter < 12
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, (impact.runwayAfter / 36) * 100))}%` }}
                />
              </div>
              <div className="flex justify-between text-fluid-nano tabular-nums text-slate-500">
                <span>0 mo</span>
                <span className="text-rose-400/80">6 mo</span>
                <span className="text-amber-400/80">12 mo</span>
                <span className="text-emerald-400/80">24 mo</span>
                <span>36+ mo</span>
              </div>
            </div>
          ) : null}
          {/* The month the cash runs out, because that is the date a founder plans a
              raise around; the months are the arithmetic (2026-12-13). It sits outside
              the bar so a company whose revenue covers spending still gets the date. */}
          {impact.cashOut ? (
            <p data-testid="commitment-cash-out" className="text-fluid-nano text-slate-400">
              Cash lasts to{" "}
              <span className="font-semibold text-slate-200">{impact.cashOut.after}</span>
              {impact.cashOut.before ? <> instead of {impact.cashOut.before}</> : null}
            </p>
          ) : null}
          <p className={impact.bandChange ? "text-amber-200" : "text-slate-200"}>{impact.summary}</p>
          {impact.noteAfter ? <p className="text-slate-300">{impact.noteAfter}</p> : null}
          {trackingContext ? (
            <div className="flex flex-wrap items-end gap-2 pt-1">
              <div className="min-w-[12rem] flex-1">
                <label htmlFor={titleId} className="block text-fluid-nano text-slate-400">
                  Name this decision to watch it in this browser
                </label>
                <input
                  id={titleId}
                  type="text"
                  placeholder="e.g. Hire senior backend engineer"
                  value={decisionTitle}
                  onChange={(event) => setDecisionTitle(event.target.value)}
                  className="weather-input mt-1 w-full px-3 py-1.5 text-fluid-sm"
                />
              </div>
              <button
                type="button"
                onClick={handleTrackDecision}
                className="weather-button inline-flex min-h-[38px] items-center px-3.5 py-1.5 text-fluid-nano font-semibold text-slate-100"
              >
                {trackedNotice ? "Saved in this browser" : "Watch this decision"}
              </button>
            </div>
          ) : null}
        </div>
      ) : basicsIn ? (
        <p className="text-fluid-nano text-slate-500">
          Leave revenue blank if there is none yet. Your figures stay in this browser.
        </p>
      ) : null}
    </div>
  );
}

/**
 * The same test for a returning reader, under the full brief's area table.
 *
 * It lived only in the first-visit picker, so a founder who came back with the
 * next hire to weigh had nowhere on the brief to weigh it: the picker is gone
 * once the brief has been read, and the stress test is a page away on /operate.
 * Folded by default, because the table is what this section is for; the area
 * picks which runway note follows the result. The section folds on a first
 * visit, so this and the picker's copy are never on screen together.
 */
export function CommitmentTestDisclosure({
  regime,
  defaultOpen = false,
  trackingContext,
}: {
  regime: RegimeKey;
  defaultOpen?: boolean;
  trackingContext?: CommitmentTrackingContext;
}) {
  const areaId = useId();
  const [area, setArea] = useState<DecisionArea>("hiring");
  return (
    <details data-testid="commitment-test-disclosure" className="weather-auto-chevron" open={defaultOpen || undefined}>
      <summary className="text-fluid-sm font-semibold text-slate-200">Test a decision against your runway</summary>
      <div className="mt-2 space-y-2">
        <CommitmentTest
          regime={regime}
          area={area}
          showTitle={false}
          trackingContext={trackingContext}
          areaControl={
            <div>
              <label htmlFor={areaId} className="block text-fluid-nano text-slate-400">
                Decision area
              </label>
              <select
                id={areaId}
                value={area}
                onChange={(event) => {
                  if (isDecisionArea(event.target.value)) setArea(event.target.value);
                }}
                className="weather-control mt-1"
              >
                {decisionAreaOrder.map((option) => (
                  <option key={option} value={option}>
                    {decisionAreaLabel(option)}
                  </option>
                ))}
              </select>
            </div>
          }
        />
      </div>
    </details>
  );
}
