"use client";

import { useId } from "react";
import type { PrivateArtifactInput, PrivateArtifactKind } from "../../lib/export/privateArtifacts";
import type { OperatorProfile } from "../../lib/operatorProfile";
import { formatCommitmentUsd, parseMoneyInput } from "../../lib/planCommitment";
import { NumberDraftField, OperatorProfileNumberField } from "../components/operatorProfileFields";

/**
 * The reader's half of a private artifact. Cash, spend and revenue are the figures the plan page
 * already keeps in this browser; the rest lasts for the visit. None of it leaves the page.
 */
type MoneyKey = "cashUsd" | "monthlyBurnUsd" | "monthlyRevenueUsd";

const MONEY_FIELDS: readonly { key: MoneyKey; label: string; placeholder: string }[] = [
  { key: "cashUsd", label: "Cash in the bank ($)", placeholder: "e.g. $3.5M" },
  { key: "monthlyBurnUsd", label: "Monthly spend ($)", placeholder: "e.g. $220k" },
  { key: "monthlyRevenueUsd", label: "Monthly revenue ($)", placeholder: "e.g. $60k" },
];

const labelClassName = "block text-fluid-nano text-slate-400";
const inputClassName = "weather-input mt-1 w-full px-3.5 py-2.5";
const formatMoney = (value: number | undefined) => (value === undefined ? "" : formatCommitmentUsd(value));

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClassName}>{label}</label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className={inputClassName} />
    </div>
  );
}

function ListField({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClassName}>{label}</label>
      <textarea id={id} rows={3} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={inputClassName} />
    </div>
  );
}

export function PrivateArtifactFields({
  artifact,
  input,
  onInput,
  profile,
  onProfile,
}: {
  artifact: PrivateArtifactKind;
  input: PrivateArtifactInput;
  onInput: (change: Partial<PrivateArtifactInput>) => void;
  profile: OperatorProfile;
  onProfile: (key: MoneyKey, value: number | undefined) => void;
}) {
  const vendorId = useId();
  const isMemo = artifact === "board-memo";
  return (
    <div className="space-y-3">
      <div className="weather-grid gap-4 [--col-min:14rem] [--grid-max:4]">
        {isMemo ? (
          <>
            {MONEY_FIELDS.map(({ key, label, placeholder }) => (
              <OperatorProfileNumberField key={key} field={key} label={label} placeholder={placeholder} value={profile[key]} onCommit={(value) => onProfile(key, value)} />
            ))}
            <DateField label="Next board meeting" value={input.boardDate} onChange={(boardDate) => onInput({ boardDate })} />
          </>
        ) : null}
        {artifact === "vendor-terms" ? (
          <>
            <div>
              <label htmlFor={vendorId} className={labelClassName}>Vendor</label>
              <input id={vendorId} type="text" autoComplete="off" value={input.vendor} placeholder="e.g. our cloud provider" onChange={(event) => onInput({ vendor: event.target.value })} className={inputClassName} />
            </div>
            <NumberDraftField
              label="What it costs a month ($)"
              placeholder="e.g. $20k"
              value={input.vendorMonthlyUsd}
              onCommit={(vendorMonthlyUsd) => onInput({ vendorMonthlyUsd })}
              parse={parseMoneyInput}
              allows={(value) => value > 0}
              format={formatMoney}
              settle={(draft, value) => (draft.trim() === "" || draft === formatMoney(value) ? formatMoney(value) : null)}
              unitHint="Enter dollars, like $20k or 20000."
            />
            <DateField label="When the current term ends" value={input.vendorTermEnds} onChange={(vendorTermEnds) => onInput({ vendorTermEnds })} />
          </>
        ) : null}
      </div>
      {artifact === "vendor-terms" ? null : (
        <div className="weather-grid gap-4 [--col-min:18rem] [--grid-max:2]">
          <ListField label="What you've paused, one per line" placeholder="Four open engineering roles, $720k a year" value={input.paused} onChange={(paused) => onInput({ paused })} />
          <ListField label="What's going ahead, one per line" placeholder="The billing rewrite, done in March" value={input.goingAhead} onChange={(goingAhead) => onInput({ goingAhead })} />
        </div>
      )}
      <p className="text-fluid-sm text-slate-400">What you type stays in this browser. We never receive it.</p>
    </div>
  );
}
