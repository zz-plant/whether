import type { ComponentProps } from "react";
import type { RuleConditionMetric } from "../../../lib/report/decisions/boundedDecisionRules";
import type { ScoreCheck } from "../../../lib/report/scores/scoreCheck";
import { ScoreCheckNote } from "../ui/scoreCheckNote";
import { ScoreLadder } from "../ui/scoreLadder";

type LadderProps = ComponentProps<typeof ScoreLadder>;
type Figure = Pick<LadderProps, "label" | "value" | "lines" | "standing" | "distribution"> & { metric: RuleConditionMetric };

/**
 * Each score on its ladder, with the sum that makes it and the series it comes from
 * (2026-12-22), so the number can be checked. It opens "Why Freezing?" since 2026-12-23: it
 * stood in the brief's margin, where the page printed the two scores a second time a short
 * scroll under the sky that opens on them.
 */
export function ScoreFigures({ figures, checks }: { figures: readonly Figure[]; checks: readonly ScoreCheck[] }) {
  return (
    <div className="weather-switch items-start gap-x-12 gap-y-10 [--col-min:18rem]" data-score-figures>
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
