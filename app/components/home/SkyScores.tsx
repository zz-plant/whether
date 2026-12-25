"use client";

import { ChevronDown } from "../../../packages/ui/src/icons";
import { Fragment, useId, useState } from "react";
import type { RuleConditionMetric } from "../../../lib/report/decisions/boundedDecisionRules";
import type { ScoreCheck } from "../../../lib/report/scores/scoreCheck";

type SkyScore = { metric: RuleConditionMetric; label: string; value: number; better: "higher" | "lower" };

/**
 * The two scores as the sky's own figures (2026-12-22): the number at the size of a headline,
 * its name and which way is better.
 *
 * A press on either takes it apart: the published rate, each thing done to it, and the score
 * it comes to, arriving in that order, then the public series it can be checked against. The
 * same sum is printed on the score's ladder under "Why Freezing?" (`ScoreFigures`), so nothing
 * here is only behind the press.
 */
export function SkyScores({ scores, checks }: { scores: readonly SkyScore[]; checks: readonly ScoreCheck[] }) {
  const panelId = useId();
  const [open, setOpen] = useState<RuleConditionMetric | null>(null);
  const check = checks.find((entry) => entry.metric === open);
  const steps = check?.steps;
  const series = check?.reading.filter((part) => part.href) ?? [];
  const name = scores.find((score) => score.metric === open)?.label;
  return (
    <>
      <dl className="weather-sky-scores" data-sky-scores>
        {scores.map(({ metric, label, value, better }) => (
          <div key={metric} data-open={open === metric || undefined}>
            <dt>
              {label} <span className="block">{better} is better</span>
            </dt>
            <dd className="type-figure">
              {checks.some((check) => check.metric === metric) ? (
                <button
                  type="button"
                  aria-expanded={open === metric}
                  aria-controls={panelId}
                  aria-label={`${label} ${Math.round(value)}. See how it’s worked out`}
                  onClick={() => setOpen((current) => (current === metric ? null : metric))}
                >
                  {Math.round(value)}
                  <ChevronDown aria-hidden="true" />
                </button>
              ) : (
                Math.round(value)
              )}
            </dd>
          </div>
        ))}
      </dl>
      <div id={panelId} className="weather-sky-math" data-sky-math hidden={!steps} data-print-hide>
        {steps && name ? (
          <ol key={open} aria-label={`How ${name.toLowerCase()} is worked out`}>
            {steps.map((step, index) => (
              <li key={step.note} style={{ animationDelay: `${index * 420}ms` }}>
                <span className="type-figure">{step.figure}</span>
                <span>{step.note}</span>
              </li>
            ))}
          </ol>
        ) : null}
        {series.length > 0 ? (
          <p className="text-fluid-sm" data-sky-math-source>
            Check it at the St. Louis Fed:{" "}
            {series.map((part, index) => (
              <Fragment key={part.href}>
                {index > 0 ? ", " : null}
                <a href={part.href} target="_blank" rel="noreferrer" className="weather-sky-link weather-hit">{part.text}</a>
              </Fragment>
            ))}
            .{check?.published ? ` ${check.published}` : null}
          </p>
        ) : null}
      </div>
    </>
  );
}
