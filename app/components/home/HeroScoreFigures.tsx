import type { ComponentProps } from "react";
import type { RuleConditionMetric } from "../../../lib/report/boundedDecisionRules";
import type { ScoreCheck } from "../../../lib/report/scoreCheck";
import { ScoreCheckNote } from "../ui/scoreCheckNote";
import { ScoreLadder } from "../ui/scoreLadder";

type LadderProps = ComponentProps<typeof ScoreLadder>;
type Figure = Pick<LadderProps, "label" | "value" | "lines" | "standing" | "distribution"> & { metric: RuleConditionMetric };

/**
 * The brief's margin, and on a phone the block after the areas: each score as a figure on its
 * ladder, and under it the sum that makes it and the series it comes from (2026-12-22), so the
 * number can be checked from the place it is read. One copy for every width: a phone had a
 * shorter pair of its own, printed beside this one in every page and hidden by width.
 */
export function HeroScoreFigures({ figures, checks }: { figures: readonly Figure[]; checks: readonly ScoreCheck[] }) {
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
    </div>
  );
}

/**
 * The two scores as the sky's own figures (2026-12-22): the number at the size of a headline,
 * its name and which way is better. Their lines and sums are the notes' under the sky.
 */
export function SkyScores({ scores }: { scores: readonly { label: string; value: number; better: "higher" | "lower" }[] }) {
  return (
    <dl className="weather-sky-scores" data-sky-scores>
      {scores.map(({ label, value, better }) => (
        <div key={label}>
          <dt>
            {label} <span className="block">{better} is better</span>
          </dt>
          <dd className="type-figure">{Math.round(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
