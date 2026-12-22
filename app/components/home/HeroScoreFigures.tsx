import type { ComponentProps } from "react";
import type { RuleConditionMetric } from "../../../lib/report/boundedDecisionRules";
import type { ScoreCheck } from "../../../lib/report/scoreCheck";
import { ScoreCheckNote } from "../ui/scoreCheckNote";
import { ScoreLadder } from "../ui/scoreLadder";
import type { FigureFacts } from "../../../lib/report/figureSources";
import { FigureSources } from "./FigureSources";

type LadderProps = ComponentProps<typeof ScoreLadder>;
type Figure = Pick<LadderProps, "label" | "value" | "lines" | "standing" | "distribution"> & { metric: RuleConditionMetric };

/**
 * The brief's margin, and on a phone the block after the areas: each score as a figure on its
 * ladder, and under it the sum that makes it and the series it comes from (2026-12-22), so the
 * number can be checked from the place it is read. One copy for every width: a phone had a
 * shorter pair of its own, printed beside this one in every page and hidden by width.
 */
export function HeroScoreFigures({ figures, checks, facts }: { figures: readonly Figure[]; checks: readonly ScoreCheck[]; /** What the page answers when a number is pointed at. */ facts?: FigureFacts }) {
  return (
    <div className="space-y-10" data-hero-scores>
      {figures.map(({ metric, ...figure }) => {
        const check = checks.find((entry) => entry.metric === metric);
        return (
          <div key={metric} className="space-y-3">
            <ScoreLadder figure {...figure} />
            {check ? <ScoreCheckNote check={check} /> : null}
          </div>
        );
      })}
      {facts ? <FigureSources facts={facts} /> : null}
    </div>
  );
}
