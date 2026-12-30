"use client";

import { useState } from "react";
import { netMonthlyBurnUsd, resolveProfileRunway, type OperatorProfile } from "../../../lib/operatorProfile";
import type { RegimeAssessment } from "../../../lib/regimeEngine";
import type { DecisionArea } from "../../../lib/report/decisions/boundedDecisionRules";
import type { AskedDecision } from "../../../lib/report/home/askDecision";
import { saveTrackedLocalDecision } from "../../../lib/report/decisions/localTrackedDecisions";
import { describeProfileRunway } from "../../../lib/report/company/runwayConditionedNotes";
import { OperatorProfileNumberField } from "../operatorProfileFields";
import type { useOperatorProfile } from "../useOperatorProfile";
import { Fold } from "../ui/fold";

/**
 * What a reader does with a checked decision (`AskDecision`): size it against their cash, and
 * watch it. Both were a second test on the brief, "Test a decision against your runway", which
 * asked for the cost and the area again and gave no call (2026-12-23). The cost and the area
 * come from the plan they typed.
 *
 * Cash, spend and revenue are the shared operator profile, kept in this browser and read by
 * the runway planner too.
 */
export function RunwaySizing({
  answer,
  profile,
  setProfileField,
  now,
}: {
  answer: Extract<AskedDecision, { kind: "graded" }>;
  profile: OperatorProfile;
  setProfileField: ReturnType<typeof useOperatorProfile>["setProfileField"];
  now: Date;
}) {
  const runway = resolveProfileRunway(profile);
  return (
    <div className="space-y-2" data-ask-runway>
      {answer.runway ? (
        <p className="max-w-[60ch] text-fluid-base">
          {answer.runway.summary}
          {answer.runway.note ? ` ${answer.runway.note}` : null}
        </p>
      ) : runway ? (
        <p className="max-w-[60ch] text-fluid-base">{describeProfileRunway(runway, now)}</p>
      ) : null}
      <Fold tone="inline" summaryClassName="text-fluid-sm" summary={runway ? "Change your cash, spend and revenue" : "Size it against your cash"}>
        <div className="weather-grid mt-3 max-w-[48rem] gap-3 [--col-min:12rem] [--grid-max:3]">
          <OperatorProfileNumberField
            field="cashUsd"
            allowZero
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
          <OperatorProfileNumberField
            field="monthlyRevenueUsd"
            label="Monthly revenue"
            placeholder="$50k, or 0"
            value={profile.monthlyRevenueUsd}
            onCommit={(value) => setProfileField("monthlyRevenueUsd", value)}
            optional
          />
        </div>
        <p className="mt-2 text-fluid-sm text-[var(--app-text-muted)]">
          {answer.monthlyCostUsd === null ? "The plan names no amount. Add one, like “at $180k each”, to see what it does to your runway. " : null}
          Your figures stay in this browser.
        </p>
      </Fold>
    </div>
  );
}

/** Keeps the decision in this browser, checked against each new reading (`TrackedDecisionsQueue`). */
export function WatchDecision({
  title,
  area,
  recordDate,
  assessment,
  profile,
  monthlyCostUsd,
  runwayAfter,
}: {
  title: string;
  area: DecisionArea;
  recordDate: string;
  assessment: RegimeAssessment;
  profile: OperatorProfile;
  monthlyCostUsd: number | null;
  runwayAfter: number | null;
}) {
  const [saved, setSaved] = useState(false);
  const watch = () => {
    const runway = resolveProfileRunway(profile);
    const months = runwayAfter ?? (runway && runway.basis !== "cash-flow-positive" ? runway.months : null);
    const netBurn = netMonthlyBurnUsd(profile);
    saveTrackedLocalDecision({
      id: typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}`,
      title,
      area,
      recordedAt: new Date().toISOString(),
      recordDate,
      ...(monthlyCostUsd === null ? {} : { monthlyCostUsd }),
      assumptions: {
        tightness: assessment.scores.tightness,
        riskAppetite: assessment.scores.riskAppetite,
        tightnessThreshold: assessment.thresholds.tightnessRegime,
        riskAppetiteThreshold: assessment.thresholds.riskAppetiteRegime,
        runwayFloorMonths: months === null ? 12 : Math.max(6, Math.floor(months)),
        ...(typeof netBurn === "number" && netBurn > 0 ? { monthlyBurnUsd: netBurn + (monthlyCostUsd ?? 0) } : {}),
        ...(monthlyCostUsd === null ? {} : { decisionCostMonthlyUsd: monthlyCostUsd }),
      },
    });
    setSaved(true);
  };
  return (
    <p className="text-fluid-sm text-[var(--app-text-muted)]" data-ask-watch>
      {saved ? (
        "Saved in this browser. The home page will flag it if the scores or your runway move past what it assumed."
      ) : (
        <button type="button" onClick={watch} className="weather-hit font-medium text-[var(--app-text-secondary)] underline underline-offset-4 hover:text-[var(--app-text)]">
          Watch this decision in this browser
        </button>
      )}
    </p>
  );
}
