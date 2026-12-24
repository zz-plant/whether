import type { ReactNode } from "react";
import { LineStateBadge } from "../../components/ui/conceptIcons";
import { AREA_STANDING_LABEL } from "../../../lib/report/decisions/operatingCalls";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import { asClause } from "../../../lib/report/brief/briefArtifact";
import { decisionAreaLabel, describeSideFromNow, isRuleConditionMet, type BoundedDecisionRule } from "../../../lib/report/decisions/boundedDecisionRules";
import { describeRunwayAgainstBand } from "../../../lib/report/company/runwayPlanner";

/** Past ten years a month count is no planning horizon (`runwayConditionedNotes`). */
const DECADE_MONTHS = 120;

type Band = { minMonths: number; maxMonths: number };

/**
 * The runway against the range to hold, until there is a plan to draw: the range as a block with
 * its two ends named under them, and the reader's runway as a mark once cash and spend give one.
 * With all three figures in, `RunwayCashChart` draws the range under the falling cash instead.
 */
function RunwayScale({ band, months }: { band: Band; months?: number }) {
  const max = Math.min(Math.max(band.maxMonths, months ?? 0) + 6, band.maxMonths * 2);
  const share = (value: number) => Math.min(100, Math.max(0, (value / max) * 100));
  /* A label slides back by its own share of its width, so neither end can hang off the scale. */
  const at = (value: number) => ({ left: `${share(value)}%`, transform: `translateX(-${share(value)}%)` });
  /* Hidden from a screen reader: the figure above it and the sentence under it say both. */
  return (
    <div
      aria-hidden="true"
      data-runway-scale
      className="text-fluid-nano tabular-nums"
    >
      {months === undefined ? null : (
        <div className="relative h-5">
          <span className="absolute bottom-0.5 whitespace-nowrap font-semibold text-slate-100" style={at(months)}>
            You
          </span>
        </div>
      )}
      <div className="relative h-3 rounded-sm bg-[color:var(--bg-nested)]">
        <span
          className="absolute inset-y-0 rounded-sm bg-[color:var(--border-strong)]"
          style={{ left: `${share(band.minMonths)}%`, width: `${share(band.maxMonths) - share(band.minMonths)}%` }}
        />
        {months === undefined ? null : (
          <span
            className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-sm bg-[color:var(--app-text)]"
            style={{ left: `${share(months)}%` }}
          />
        )}
      </div>
      <div className="relative mt-1 h-5 text-slate-400">
        <span className="absolute left-0">0</span>
        <span className="absolute whitespace-nowrap" style={at(band.minMonths)}>{band.minMonths}</span>
        <span className="absolute whitespace-nowrap" style={at(band.maxMonths)}>{band.maxMonths} months</span>
      </div>
    </div>
  );
}

/** Whether the week's published line has this area on hold. */
export const isAreaHeld = (rule?: BoundedDecisionRule, scores?: { tightness: number; riskAppetite: number }) =>
  Boolean(rule && scores && rule.pause.conditions.some((condition) => isRuleConditionMet(condition, scores[condition.metric])));

/** One thing to do, in the reader's own months and dollars, over the published line for that area. */
export function RunwayAction({
  label,
  children,
  rule,
  scores,
  why,
  after,
  testId,
  detail = false,
}: {
  label: string;
  children: ReactNode;
  /** What stands behind it, straight under it. */
  why?: ReactNode;
  rule?: BoundedDecisionRule;
  scores?: { tightness: number; riskAppetite: number };
  /** What the reader can change about it, last in the row. */
  after?: ReactNode;
  testId: string;
  /** A row that explains rather than tells: set in the text weight. */
  detail?: boolean;
}) {
  const held = isAreaHeld(rule, scores);
  return (
    <div className="border-t border-[color:var(--border-subtle)] py-3" data-runway-action={testId}>
      <dt className="text-xs font-semibold text-slate-400">{label}</dt>
      <dd>
        <p data-testid={testId} className={`mt-0.5 text-fluid-base text-slate-100 ${detail ? "" : "font-semibold"}`}>{children}</p>
        {why ? <p className="mt-1 text-fluid-sm text-slate-300">{why}</p> : null}
        {rule && scores ? (
          <p className="mt-1 text-fluid-sm text-slate-300">
            {/* The side that can change it: a held area prints where it restarts, any other where it pauses. */}
            {held ? (
              <LineStateBadge state="crossed" className="mr-1.5 align-bottom font-semibold">
                {decisionAreaLabel(rule.area)} {AREA_STANDING_LABEL.crossed.toLowerCase()} this week
              </LineStateBadge>
            ) : null}
            {held ? DECISION_CONTRACT_LABELS.reversal.resumeWhen : DECISION_CONTRACT_LABELS.threshold.pauseIf}:{" "}
            {asClause(describeSideFromNow(held ? rule.resume : rule.pause, scores, held ? "resume" : "pause"))}.
          </p>
        ) : null}
        {after}
      </dd>
    </div>
  );
}

/**
 * The runway itself: the one figure a founder came for, against the range to hold.
 *
 * Until 2026-12-22 the page worked it out and printed it inside the "Runway (months)" input, over
 * four cards titled for the engine's own outputs (risk, band, window, range). The figure leads now,
 * with the month it ends and the sum behind it.
 */
export function RunwayHeadline({
  band,
  conditions,
  months,
  atLeast = false,
  runsOut,
  basis,
  stale,
  missing,
  chart,
  pastStretches,
}: {
  band: Band & { summary: string };
  /** The week's conditions, which set the range with the stage and the sector: "Freezing". */
  conditions: string;
  months?: number;
  /** Revenue not given yet: the figure counts none, so the real one can only be longer. */
  atLeast?: boolean;
  runsOut?: string | null;
  /** "$2.1M in the bank, falling $140k a month." */
  basis?: string | null;
  /** Said when the cash figure is old: the day the dates count from, and what's left by now. */
  stale?: string | null;
  /** What to enter, while something is missing. */
  missing?: string | null;
  /** The plan drawn over its months; the bare scale stands here until there is one. */
  chart?: ReactNode;
  /** How long conditions like this week's have lasted before, beside a plan's runway. */
  pastStretches?: string | null;
}) {
  const against = months === undefined ? null : describeRunwayAgainstBand(months, band);
  return (
    <div className="space-y-4">
      {/* Read out as one line when it changes; the scale and the rows below are there to be read. */}
      <div aria-live="polite" aria-atomic="true">
        <p className="text-xs font-semibold text-slate-400">Your runway</p>
        {months === undefined ? null : (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-slate-100" data-runway-figure>
            {atLeast ? <span className="text-fluid-base font-semibold">At least</span> : null}
            <span className="type-figure text-[3.25rem]">{months > DECADE_MONTHS ? "10+" : months}</span>
            <span className="text-fluid-lg font-semibold">{months > DECADE_MONTHS ? "years" : months === 1 ? "month" : "months"}</span>
          </p>
        )}
        {runsOut ? <p className="mt-2 text-fluid-base text-slate-100">{runsOut}</p> : null}
        {missing ? (
          <p className={`mt-2 text-slate-100 ${months === undefined ? "text-fluid-lg font-semibold" : "text-fluid-base"}`} data-runway-missing>
            {missing}
          </p>
        ) : null}
        {basis ? <p className="mt-0.5 text-fluid-sm text-slate-400">{basis}</p> : null}
        {stale ? <p className="mt-1 text-fluid-sm text-slate-200" data-testid="planner-cash-day">{stale}</p> : null}
      </div>
      <div>
        {chart ?? <RunwayScale band={band} months={months} />}
        <p className="mt-1 text-fluid-sm text-slate-300">
          {against && !atLeast ? (
            <span
              data-testid="planner-standing"
              className={`font-semibold ${against.standing === "under" ? "text-semantic-caution-fg" : "text-slate-100"}`}
            >
              {against.text}{" "}
            </span>
          ) : null}
          In {conditions} conditions, {asClause(band.summary)}
          {pastStretches ? ` ${pastStretches}` : null}
        </p>
      </div>
    </div>
  );
}
