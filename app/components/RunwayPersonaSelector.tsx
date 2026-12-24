"use client";

import { useState } from "react";
import {
  DEFAULT_RUNWAY_BAND,
  RUNWAY_BAND_OPTIONS,
  type RunwayBand,
} from "../../lib/report/company/operatorRunway";
import { choiceSublabel } from "../../lib/report/company/operatorStage";
import { resolveProfileRunway } from "../../lib/operatorProfile";
import { useOperatorProfile } from "./useOperatorProfile";
import { persistOperatorRunway } from "./useOperatorRunway";
import { LabeledSegmentedControl, type SegmentedOption } from "./ui/segmentedControl";

interface RunwayPersonaSelectorProps {
  activeRunway?: RunwayBand;
  className?: string;
}

/**
 * Which cash-runway band the operating rules are scaled to.
 *
 * It was the last hand-rolled copy of the segmented control: a `role="tablist"`
 * with its own roving tabindex and arrow-key handler, in an amber fill no other
 * control on the page uses, mounted beside a stage selector that had already
 * moved to the shared radio group (`ui/segmentedControl.tsx` records the three
 * versions and why one survives). Same primitive now, so the two controls a
 * reader meets side by side agree about focus, arrows and what Back means.
 *
 * Picking writes the cookie and nothing else, so trying the four bands adds
 * no history entries and leaves the address canonical.
 */
export function RunwayPersonaSelector({
  activeRunway,
  className = "",
}: RunwayPersonaSelectorProps) {
  const serverSelected = activeRunway ?? DEFAULT_RUNWAY_BAND;
  /* The picked band lights at once; the server prop clears the pending mark when
     RunwayServerSync's re-render lands. */
  const [pendingRunway, setPendingRunway] = useState<RunwayBand | null>(null);
  if (pendingRunway !== null && pendingRunway === serverSelected) setPendingRunway(null);
  const selected = pendingRunway ?? serverSelected;
  /* No band is true of a company with nothing counting down, so the control says which it is using. */
  const { profile } = useOperatorProfile();
  const covered = resolveProfileRunway(profile)?.basis === "cash-flow-positive";

  const options: readonly SegmentedOption<RunwayBand>[] = RUNWAY_BAND_OPTIONS.map((option) => ({
    key: option.key,
    label: option.label,
    sublabel: choiceSublabel(option.sublabel, option.key === DEFAULT_RUNWAY_BAND),
    title: `Tailor operating rules for ${option.label} cash runway (${option.sublabel})`,
  }));

  const handleSelectRunway = (band: RunwayBand) => {
    setPendingRunway(band === serverSelected ? null : band);
    // The cookie is the one place the band lives; `RunwayServerSync` re-renders
    // the page from it. This used to also write `?runway=` into the address,
    // which then outranked the cookie on the server — so an exact figure typed
    // afterwards was ignored — and handed the reader's runway band, and a
    // setting that overrode theirs, to anyone the URL was pasted to.
    persistOperatorRunway(band);
  };

  return (
    <LabeledSegmentedControl
      label="Cash runway"
      rowClassName={className}
      options={options}
      value={selected}
      onSelect={handleSelectRunway}
      ariaLabel="Cash runway band"
      busy={pendingRunway !== null}
      ordinal
      stackSublabel
    >
      {covered ? (
        <p className="w-full text-fluid-nano text-slate-400">
          Your revenue covers your spending, so your cash isn&rsquo;t running out. This is the closest setting.
        </p>
      ) : null}
    </LabeledSegmentedControl>
  );
}
