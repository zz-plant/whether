import { RunwayConditionedNotes } from "../RunwayConditionedNotes";
import { CommitmentTest, type CommitmentTrackingContext } from "./CommitmentTest";
import type { RegimeKey } from "../../../lib/regimeEngine";

/**
 * What the week's rules mean for the reader's own cash, promoted ahead of the
 * macro evidence sections on live briefs so a founder can stress-test a hire or
 * spend against their own runway immediately.
 */
export function RunwayFold({
  regime,
  isHistorical,
  trackingContext,
}: {
  regime: RegimeKey;
  /** Live briefs only carry the operator's runway: it dates a company's cash position to today. */
  isHistorical: boolean;
  /** Current macro reading used when the operator tracks a tested decision locally. */
  trackingContext?: CommitmentTrackingContext;
}) {
  return (
    <details className="weather-auto-chevron group" data-runway-fold open={!isHistorical || undefined}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-sky-200 hover:text-slate-100">
        Test a decision against your runway
      </summary>
      <div className="mt-4 space-y-4">
        {/* Under a summary that asks the question, the notes open on the answer and drop
            the label that restated it (2026-11-18, ui-ux-standards §XI). */}
        {isHistorical ? null : <RunwayConditionedNotes regime={regime} nested />}
        {/* Live briefs only, like the runway notes: it reads today's cash. */}
        {isHistorical ? null : (
          <CommitmentTest
            regime={regime}
            area="hiring"
            showTitle={false}
            trackingContext={trackingContext}
          />
        )}
      </div>
    </details>
  );
}
