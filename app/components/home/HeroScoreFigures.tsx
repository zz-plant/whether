import type { ComponentProps } from "react";
import type { RuleConditionMetric } from "../../../lib/report/boundedDecisionRules";
import type { ScoreCheck } from "../../../lib/report/scoreCheck";
import { ScoreCheckNote } from "../ui/scoreCheckNote";
import { ScoreLadder } from "../ui/scoreLadder";

type LadderProps = ComponentProps<typeof ScoreLadder>;
type CompactFigure = Pick<LadderProps, "label" | "value" | "lines"> & { metric: RuleConditionMetric };
type Figure = CompactFigure & Pick<LadderProps, "standing" | "distribution">;

/**
 * The brief's margin from `md` up: each score as a figure on its ladder, and under it the
 * sum that makes it and the series it comes from (2026-12-22), so the number can be checked
 * from the place it is read.
 */
export function HeroScoreFigures({ figures, checks }: { figures: readonly Figure[]; checks: readonly ScoreCheck[] }) {
  return (
    <div className="divide-y divide-[color:var(--border-faint)] [&>*:not(:first-child)]:pt-6 [&>*:not(:last-child)]:pb-6" data-hero-scores>
      {figures.map(({ metric, ...figure }) => {
        const check = checks.find((entry) => entry.metric === metric);
        return (
          <div key={metric} className="space-y-3">
            <ScoreLadder figure {...figure} />
            {check ? <ScoreCheckNote check={check} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/** The same two on a phone, side by side under the areas: the number, one sentence for the pair, then each sum. */
export function PhoneScoreFigures({ figures, checks, standing, linesAbove = false }: {
  figures: readonly CompactFigure[];
  checks: readonly ScoreCheck[];
  standing: LadderProps["standing"];
  /**
   * The five area rows sit right above and print every line from these scores (2026-12-22), so the
   * pair gives the number, which way is better and where it comes from. It repeated two of the
   * rows' lines in a shorter form ("Paused above 76. Restarts below 66.").
   */
  linesAbove?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1" data-hero-scores-compact>
      {figures.map(({ metric, label, value, lines }) => (
        <ScoreLadder key={metric} figure="compact" label={label} value={value} lines={lines} standing={null} showCaption={!linesAbove} />
      ))}
      {standing && !linesAbove ? (
        <p data-hero-standing className="col-span-2 text-fluid-sm leading-snug text-[var(--app-text-secondary)]">
          <span className={standing.crossed ? "font-semibold text-line-crossed-fg" : "font-semibold text-[var(--app-text)]"}>
            {standing.lead}.
          </span>{" "}
          {standing.rest}
        </p>
      ) : null}
      {checks.map((check) => <ScoreCheckNote key={check.metric} check={check} className="mt-1" />)}
    </div>
  );
}
