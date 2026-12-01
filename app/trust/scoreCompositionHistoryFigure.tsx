import { MonthAxis } from "../components/history/monthAxis";
import { ScreenshotCaption } from "../components/screenshotCaption";
import {
  placeCompositionMonth,
  type CompositionHistoryScore,
  type ScoreCompositionHistory,
} from "../../lib/report/scoreCompositionHistory";

/* Ink only, as this week's bars: a part of a score is not a condition or a line state
   (ui-ux-standards §XVI). One shade per counted input, darkest first, in the engine's order. */
const SHADES = [82, 56, 36, 20].map((share) => `color-mix(in srgb, var(--app-text) ${share}%, var(--bg-body))`);
/* What an input took away, hatched over the run it removed: the bar's own hatch. */
const HATCH = "repeating-linear-gradient(135deg, var(--app-text-muted) 0 1.5px, transparent 1.5px 5px)";

const monthWord = (count: number) => (count === 1 ? "month-end" : "month-ends");

function ScoreStrip({ history, score }: { history: ScoreCompositionHistory; score: CompositionHistoryScore }) {
  const n = history.months.length;
  const spans = history.months.map((month) => placeCompositionMonth(month, score.metric));
  const adds = score.sources.filter((entry) => !entry.subtracts);
  const shadeOf = new Map(adds.map((entry, index) => [entry.source, SHADES[index % SHADES.length]]));
  const top = (value: number) => 100 - value;
  /* One path per counted input: a column for every month it gave points, so nothing is joined across a month it gave none. */
  const pathOf = (source: string) =>
    spans
      .map((parts, index) => {
        const part = parts.find((candidate) => candidate.source === source);
        return part ? `M${index} ${top(part.to)}H${index + 1}V${top(part.from)}H${index}Z` : "";
      })
      .join("");
  const removed = spans.flatMap((parts, index) =>
    parts.filter((part) => !shadeOf.has(part.source)).map((part) => ({ index, part })),
  );
  const unsplit = history.months.flatMap((month, index) => (month.points ? [] : [index]));
  const clipId = `composition-history-columns-${score.metric}`;

  return (
    <div className="space-y-2" data-composition-history={score.metric}>
      <p className="text-sm tabular-nums text-slate-200" data-composition-history-sentence>
        {score.sentence}
      </p>
      <div className="pl-8">
        <div className="relative h-28">
          <div aria-hidden="true" className="absolute inset-y-0 right-full mr-1.5 w-7 text-right text-fluid-nano tabular-nums leading-none text-slate-400">
            {[100, score.line, 0].map((value) => (
              <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `${top(value)}%` }}>
                {value}
              </span>
            ))}
          </div>
          <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 block h-full w-full text-[color:var(--app-text)]">
            {adds.map((entry) => (
              <path key={entry.source} d={pathOf(entry.source)} style={{ fill: shadeOf.get(entry.source) }} shapeRendering="crispEdges" data-composition-history-part={entry.source} />
            ))}
            <line x1="0" x2={n} y1={top(100)} y2={top(100)} stroke="currentColor" strokeOpacity="0.14" vectorEffect="non-scaling-stroke" />
            <line x1="0" x2={n} y1={top(0)} y2={top(0)} stroke="currentColor" strokeOpacity="0.3" vectorEffect="non-scaling-stroke" />
          </svg>
          {removed.map(({ index, part }) => (
            <span
              key={`${part.source}-${index}`}
              aria-hidden="true"
              data-composition-history-part={part.source}
              className="absolute bg-[color:var(--bg-body)]"
              style={{
                left: `${(index / n) * 100}%`,
                width: `${100 / n}%`,
                top: `${top(part.to)}%`,
                height: `${part.to - part.from}%`,
                backgroundImage: HATCH,
              }}
            />
          ))}
          {/* A month the stages could not rebuild: left empty and marked, never filled in. */}
          {unsplit.map((index) => (
            <span
              key={index}
              aria-hidden="true"
              data-composition-history-unsplit
              className="absolute inset-y-0 border-x border-dashed border-[color:var(--app-text-muted)]"
              style={{ left: `${(index / n) * 100}%`, width: `${100 / n}%` }}
            />
          ))}
          {/* The change line, over the columns: the ink across the ground, and the ground's
              colour where a column stands behind it (the clip is each month's published
              score). The ink alone vanished over the columns it most needs to cross. */}
          <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 block h-full w-full" data-composition-history-line={score.line}>
            <defs>
              <clipPath id={clipId}>
                <path d={history.months.map((month, index) => `M${index} ${top(month.published[score.metric])}H${index + 1}V${top(0)}H${index}Z`).join("")} />
              </clipPath>
            </defs>
            {["var(--app-text)", "var(--bg-body)"].map((stroke, over) => (
              <line
                key={stroke}
                x1="0"
                x2={n}
                y1={top(score.line)}
                y2={top(score.line)}
                style={{ stroke }}
                strokeOpacity={over ? 1 : 0.6}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
                clipPath={over ? `url(#${clipId})` : undefined}
              />
            ))}
          </svg>
        </div>
        <MonthAxis axis={history} months={n} />
      </div>
      {/* The key, outside the plot where it wraps (§XVII), with each input's count and its most. */}
      <ul className="flex flex-wrap gap-x-5 gap-y-1 pl-8 text-fluid-nano leading-snug text-slate-400">
        {score.sources.map((entry) => (
          <li key={entry.source} className="flex items-baseline gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block size-2.5 shrink-0 translate-y-px ${entry.subtracts ? "border border-[color:var(--app-text-muted)] bg-[color:var(--bg-body)]" : ""}`}
              style={entry.subtracts ? { backgroundImage: HATCH } : { backgroundColor: shadeOf.get(entry.source) }}
            />
            <span>
              <span className="text-slate-300">{entry.name}</span>{" "}
              <span className="tabular-nums">
                {entry.months} {monthWord(entry.months)}, {entry.subtracts ? "took" : "gave"} at most {entry.most} ({entry.mostMonth})
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The month-end record's two scores, each split by input, under this week's split
 * (2026-12-01).
 *
 * This week's bars say what each input gave this week. These say whether that is how
 * the score is usually made: one column a month on the score's 0–100 scale, the counted
 * inputs stacked in the engine's order in the bars' shades, what an input took away
 * hatched over the run it removed, the change line dashed across, and each month's
 * conditions as the strip beneath (§XXX). Two panels on one scale and one time axis
 * (§XV, small multiples), each under the sentence it bears out; sentence, key and
 * columns are one object (`buildScoreCompositionHistory`).
 *
 * A picture: nothing in it needs a pointer, so a crop reads whole (§XXVIII). The SVG
 * stretches to its box and carries no text; labels are page text beside it (§XVII).
 */
export function ScoreCompositionHistoryFigure({ history }: { history: ScoreCompositionHistory }) {
  return (
    <figure className="@container m-0 space-y-6" data-score-composition-history>
      {history.scores.map((score) => (
        <ScoreStrip key={score.metric} history={history} score={score} />
      ))}
      <figcaption className="text-xs leading-5 text-slate-400">
        Each column is a month-end, {history.rangeLabel}, on the score&rsquo;s 0 to 100 scale. Shades are the counted inputs,
        stacked in the order the score adds them; hatched is what an input took away. The dashed line is where conditions
        change, and the strip under each chart is that month&rsquo;s conditions.
      </figcaption>
      <ScreenshotCaption />
    </figure>
  );
}
