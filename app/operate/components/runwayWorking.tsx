import { ScoreCell } from "../../components/ui/scoreCell";
import type { RaiseLine } from "../../../lib/report/company/raiseDate";
import type { buildRunwayPlan } from "../../../lib/report/company/runwayPlanner";

/**
 * A number against its scale, drawn: a point on a 0–100 gauge, or a point inside a floor–ceiling
 * range. The sentence under it is its caption.
 */
const RangeBar = ({
  min,
  max,
  band,
  point,
  unit = "",
  label,
}: {
  min: number;
  max: number;
  /** A shaded span, e.g. how far spend can move. */
  band: { from: number; to: number };
  /** The recommended or current value. */
  point?: number;
  unit?: string;
  label: string;
}) => {
  const span = max - min || 1;
  const pct = (value: number) => `${Math.min(100, Math.max(0, ((value - min) / span) * 100))}%`;
  const fmt = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)}${unit}`;
  return (
    <div className="mt-3">
      <p className="sr-only">{label}</p>
      <div aria-hidden="true" className="relative h-2 w-full rounded-sm bg-[color:var(--bg-nested)]">
        <span
          className="absolute inset-y-0 rounded-sm bg-[color:var(--border-strong)]"
          style={{ left: pct(band.from), width: `calc(${pct(band.to)} - ${pct(band.from)})` }}
        />
        {typeof point === "number" ? (
          <span
            className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-sm bg-[color:var(--app-text)]"
            style={{ left: pct(point) }}
          />
        ) : null}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-fluid-nano tabular-nums text-slate-400">
        <span>{fmt(min)}</span>
        <span>{fmt(max)}</span>
      </div>
    </div>
  );
};

const strictnessLabel = (value: number) => {
  if (value <= 0) return "Relaxed";
  if (value === 1) return "Cautious";
  if (value === 2) return "Strict";
  return "Maximum strictness";
};

export const paybackStrictness = (output: ReturnType<typeof buildRunwayPlan>) => {
  /* The level comes through as a number; the label is display copy, never something to parse back. */
  const level = output.decisionKnobs.paybackStrictnessLevel;
  return { level, label: strictnessLabel(level) };
};

/**
 * What the answer rests on, one fold away (2026-12-22): the method, then the engine's three
 * outputs in its own units. The answer above prints the same plan in months and dollars, so these
 * are here to check it, not to be read first.
 */
export function RunwayWorking({
  output,
  raiseLine,
  growthAssumedFlat,
}: {
  output: ReturnType<typeof buildRunwayPlan>;
  /** Null for a company that raises nothing. */
  raiseLine: RaiseLine | null;
  growthAssumedFlat: boolean;
}) {
  const { runwayRisk, burnAdjustmentRange: burn } = output;
  const burnReach = Math.max(Math.abs(burn.floorPercent), Math.abs(burn.ceilingPercent), 10) + 5;
  return (
    <div className="space-y-4 pb-3">
      <p className="text-fluid-sm text-slate-300">
        Runway is your cash divided by monthly spend minus revenue. The risk score compares it with the range to keep, and
        also counts monthly spend over revenue (capped at 4x, including at zero revenue), compounding monthly growth and
        this week&apos;s conditions. The risk level decides how much to change spending.
        {raiseLine ? " The raise date comes only from your cash, the months a round takes to close and the cash you want left when it does." : null}
        {growthAssumedFlat ? " You left growth blank, so we assumed flat revenue for the next six months." : null}
      </p>
      <div className="weather-switch gap-6 [--col-min:13rem]">
        <div>
          {/* The score with its reference: where it would sit if conditions worsened. No last
              week: the planner has none. */}
          <ScoreCell
            label="Runway risk"
            value={runwayRisk.score}
            line={{ value: runwayRisk.macroRiskDownsideFlip, label: "If conditions worsen" }}
            previous={null}
          >
            <dt className="text-slate-400">Level</dt>
            <dd className="text-slate-300">{runwayRisk.level}</dd>
          </ScoreCell>
          <RangeBar
            min={0}
            max={100}
            band={{ from: runwayRisk.macroRiskBase, to: runwayRisk.macroRiskDownsideFlip }}
            point={runwayRisk.score}
            label={`Runway risk ${runwayRisk.score} of 100, and ${runwayRisk.macroRiskDownsideFlip} if conditions worsen`}
          />
        </div>
        {raiseLine ? (
          <div>
            <p className="text-xs font-semibold text-slate-400">When to raise</p>
            <p className="mt-2 text-fluid-lg font-semibold tabular-nums text-slate-100">At {raiseLine.atMonths} months of runway</p>
            <p className="mt-1 text-fluid-sm text-slate-400">
              {raiseLine.closeMonths} to close, and {raiseLine.cushionMonths} of cash left after.
            </p>
          </div>
        ) : null}
        <div>
          <p className="text-xs font-semibold text-slate-400">Change in spend</p>
          <p className="mt-2 text-fluid-lg font-semibold tabular-nums text-slate-100">
            {burn.recommendedDeltaPercent > 0 ? "+" : ""}
            {burn.recommendedDeltaPercent}%
          </p>
          <RangeBar
            min={-burnReach}
            max={burnReach}
            band={{ from: burn.floorPercent, to: burn.ceilingPercent }}
            point={burn.recommendedDeltaPercent}
            unit="%"
            label={`Recommended change in spend ${burn.recommendedDeltaPercent}%, between ${burn.floorPercent}% and ${burn.ceilingPercent}%`}
          />
          <p className="mt-1 text-fluid-sm text-slate-400">{burn.summary}</p>
        </div>
      </div>
    </div>
  );
}
