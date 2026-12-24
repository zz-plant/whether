"use client";

import { useState } from "react";
import { NumberDraftField } from "../../components/operatorProfileFields";
import { parsePlainNumberInput } from "../../../lib/operatorProfile";
import { formatCommitmentUsd, parseMoneyInput } from "../../../lib/planCommitment";
import { DEFAULT_RAISE_CLOSE_MONTHS, DEFAULT_RAISE_CUSHION_MONTHS, describeHiresAgainstRaise, type RaiseLine } from "../../../lib/report/company/raiseDate";

const MAX_CLOSE_MONTHS = 24;
const MAX_LINE_MONTHS = 60;

const formatMonths = (value: number | undefined) => (value === undefined ? "" : String(value));
const formatUsd = (value: number | undefined) => (value === undefined ? "" : value.toLocaleString("en-US", { maximumFractionDigits: 0 }));
/** A box left empty, or as it was, has nothing new to check. */
const settleWith = (format: (value: number | undefined) => string) => (draft: string, value: number | undefined) => {
  const shown = format(value);
  return draft.trim() === "" || draft === shown ? shown : null;
};
const settleMonths = settleWith(formatMonths);
const settleUsd = settleWith(formatUsd);
const labelClassName = "block text-fluid-sm text-slate-200";

/** The two halves of the raise date, under it: change either and the date moves. */
export function RaiseLineFields({ line, onChange }: { line: RaiseLine; onChange: (closeMonths: number, cushionMonths: number) => void }) {
  const { closeMonths, cushionMonths } = line;
  const isDefault = closeMonths === DEFAULT_RAISE_CLOSE_MONTHS && cushionMonths === DEFAULT_RAISE_CUSHION_MONTHS;
  /* An emptied box is on its way to a new number, so it keeps the last one until there is one. */
  return (
    <div className="mt-3 space-y-2" data-raise-line>
      <div className="grid max-w-md grid-cols-2 items-end gap-3">
        <NumberDraftField
          label="Months to close a round"
          placeholder="e.g. 6"
          value={closeMonths}
          onCommit={(value) => { if (value !== undefined) onChange(value, cushionMonths); }}
          parse={parsePlainNumberInput}
          allows={(value) => value >= 1 && value <= MAX_CLOSE_MONTHS && value + cushionMonths <= MAX_LINE_MONTHS}
          format={formatMonths}
          settle={settleMonths}
          unitHint={`Enter 1 to ${MAX_CLOSE_MONTHS} months.`}
          labelClassName={labelClassName}
        />
        <NumberDraftField
          label="Months of cash left after"
          placeholder="e.g. 6"
          value={cushionMonths}
          onCommit={(value) => { if (value !== undefined) onChange(closeMonths, value); }}
          parse={parsePlainNumberInput}
          allows={(value) => value >= 0 && value + closeMonths <= MAX_LINE_MONTHS}
          format={formatMonths}
          settle={settleMonths}
          unitHint="Enter months, like 6."
          labelClassName={labelClassName}
        />
      </div>
      {isDefault ? (
        <p className="text-fluid-sm text-slate-400">We started you at 6 and 6. They&apos;re guesses, so change either one.</p>
      ) : null}
    </div>
  );
}

/** What hiring does to the date. The two figures are a try-out: they are kept nowhere and change nothing else on the page. */
export function HiresAgainstRaise({
  cashUsd,
  netBurnUsd,
  line,
  asOf,
  now,
}: {
  cashUsd: number;
  netBurnUsd: number;
  line: RaiseLine;
  asOf: Date;
  now: Date;
}) {
  const [people, setPeople] = useState<number | undefined>();
  const [yearlyCostUsd, setYearlyCostUsd] = useState<number | undefined>();
  return (
    <div className="border-t border-[color:var(--border-subtle)] py-3" data-runway-action="planner-hires">
      <dt className="text-xs font-semibold text-slate-400">If you hire first</dt>
      <dd>
        <p aria-live="polite" data-testid="planner-hires" className="mt-0.5 text-fluid-base text-slate-100">
          {people !== undefined && yearlyCostUsd !== undefined
            ? describeHiresAgainstRaise({ people, yearlyCostUsd, costLabel: formatCommitmentUsd(yearlyCostUsd), cashUsd, netBurnUsd, line, asOf, now })
            : "See how much sooner you'd need to raise."}
        </p>
        <div className="mt-3 grid max-w-md grid-cols-2 items-end gap-3">
          <NumberDraftField
            label="People to hire"
            placeholder="e.g. 2"
            value={people}
            onCommit={setPeople}
            parse={parsePlainNumberInput}
            allows={(value) => Number.isInteger(value) && value >= 1 && value <= 1000}
            format={formatMonths}
            settle={settleMonths}
            unitHint="Enter a whole number, like 2."
            labelClassName={labelClassName}
          />
          <NumberDraftField
            label="Cost each a year ($)"
            placeholder="e.g. $180k"
            value={yearlyCostUsd}
            onCommit={setYearlyCostUsd}
            parse={parseMoneyInput}
            allows={(value) => value >= 1000 && value <= 1e7}
            format={formatUsd}
            settle={settleUsd}
            unitHint="Enter dollars, like $180k."
            labelClassName={labelClassName}
          />
        </div>
      </dd>
    </div>
  );
}
