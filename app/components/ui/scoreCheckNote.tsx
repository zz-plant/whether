import type { ScoreCheck, ScoreCheckPart } from "../../../lib/report/scores/scoreCheck";

/**
 * One score as a sum a reader can redo (`buildScoreCheck`): the rate it starts from and its
 * date, linked to the public series it is published in, then the arithmetic. Under the
 * brief's two figures and on every dated weekly record that stored its rates.
 */
export function ScoreCheckNote({ check, name, className = "" }: {
  check: ScoreCheck;
  /** The score's name and value, where the note does not sit under the score itself. */
  name?: string;
  className?: string;
}) {
  return (
    <div data-score-check={check.metric} className={`space-y-0.5 text-fluid-nano leading-snug tabular-nums text-[var(--app-text-muted)] [--weather-hit-up:0px] ${className}`.trim()}>
      {name ? <p className="text-fluid-sm font-semibold text-[var(--app-text)]">{name}</p> : null}
      <p><CheckParts parts={check.reading} /></p>
      <p><CheckParts parts={check.sum} /></p>
      {check.published ? <p data-score-published>{check.published}</p> : null}
    </div>
  );
}

function CheckParts({ parts }: { parts: readonly ScoreCheckPart[] }) {
  return parts.map((part) =>
    part.href ? (
      <a
        key={part.text}
        href={part.href}
        target="_blank"
        rel="noreferrer"
        title="Daily figures at the St. Louis Fed"
        className="weather-hit font-semibold text-[var(--app-text-secondary)] underline decoration-slate-600 underline-offset-2 hover:text-[var(--app-text)]"
      >
        {part.text}
      </a>
    ) : (
      <span key={part.text}>{part.text}</span>
    ),
  );
}
