import { z } from "zod";
import rawFlipDates from "../../data/regime_flip_dates.json";
import { getRegimePublicLabel } from "../regimePresentation";
import { buildChangeAlignment } from "../report/advanceWarning";
import { weeklyConfidenceCalibration, weeklyConfidenceCalibrationTotals } from "../report/confidenceCalibration";
import { buildScoreCompositionHistory } from "../report/scoreCompositionHistory";
import { buildUseConstraint } from "../report/useConstraint";
import { buildCanonicalUrl } from "../seo";
import { getTimeMachineRegimeSeries } from "../timeMachine/timeMachineCache";

const FlipDateSchema = z.object({
  month: z.string(),
  firstCrossingDate: z.string(),
});

const firstCrossingByMonth = new Map(
  z.array(FlipDateSchema).catch([]).parse(rawFlipDates).map((entry) => [entry.month, entry.firstCrossingDate]),
);

/**
 * The month-end record as the tables behind two of the site's drawings (2026-12-01).
 *
 * /history draws every change in conditions on one pair of axes, and /trust draws each
 * score split by input at every month-end. A reader gets the pattern from the picture;
 * an agent cannot read a picture, and until now could reach the record only as counts
 * (`get_context`) or as one raw signal's trailing window (`get_recent_history`). This
 * hands it the rows the drawings plot and the sentences printed beside them, from the
 * same two models (`buildChangeAlignment`, `buildScoreCompositionHistory`), so an agent
 * that quotes a finding quotes the page, and one that checks it has the numbers.
 *
 * Seven changes is the whole record, so every change is listed and nothing is averaged;
 * the findings are counts of past months and say so, never odds of what comes next.
 */

const conditions = (key: string) => ({ key, label: getRegimePublicLabel(key) });

export const buildRecordTables = ({ months = false }: { months?: boolean } = {}) => {
  const series = getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER);
  const alignment = buildChangeAlignment(series);
  const composition = buildScoreCompositionHistory();
  const latest = series.at(-1);

  return {
    type: "month_end_record" as const,
    range: alignment?.rangeLabel ?? composition?.rangeLabel ?? null,
    monthEnds: series.length,
    latestMonthEnd: latest ? { recordDate: latest.recordDate, conditions: conditions(latest.regime) } : null,
    reading:
      "Counts of past month-ends, every one listed. They say what the record did, not the chance of what the next month does. A week's reading can differ from the last month-end. For this week's, use get_state.",
    changes: alignment
      ? {
          total: alignment.total,
          withAdvanceWarning: alignment.panels.reduce((sum, panel) => sum + panel.warned, 0),
          advanceWarningMeans: `The score that crossed sat within ${alignment.nearBandPts} points of its change line, still on the side it left, for at least the month-end before the change.`,
          distanceMeans:
            "Points between the score that crossed and its change line: positive on the side it left, negative past the line. Offset 0 is the month-end conditions changed. A change is confirmed before it is published, so the score can be past its line before offset 0.",
          monthEndsEachSide: alignment.monthsEachSide,
          findings: alignment.sentences,
          items: alignment.panels
            .flatMap((panel) =>
              panel.traces.map((trace) => {
                const month = trace.atDate.slice(0, 7);
                return {
                  month,
                  firstCrossingDate: firstCrossingByMonth.get(month) ?? null,
                  from: conditions(trace.from),
                  to: conditions(trace.to),
                  score: panel.axis,
                  scoreLabel: panel.name,
                  changeLine: panel.line,
                  hadAdvanceWarning: trace.signaled,
                  summary: trace.label,
                  /* True while the record has fewer month-ends after the change than the table runs to. */
                  stillRunning: trace.open,
                  distances: trace.points.map((point) => ({ offset: point.offset, month: point.recordDate.slice(0, 7), distance: point.distance })),
                };
              }),
            )
            .sort((left, right) => left.month.localeCompare(right.month)),
        }
      : null,
    composition: composition
      ? {
          findings: composition.scores.map((score) => score.sentence),
          scores: composition.scores.map((score) => ({
            score: score.metric,
            label: score.label,
            changeLine: score.line,
            inputs: score.sources.map((entry) => ({
              input: entry.source,
              name: entry.name,
              monthEnds: entry.months,
              mostPoints: entry.most,
              mostMonth: entry.mostMonth,
              takesPointsAway: entry.subtracts,
            })),
          })),
          ...(months
            ? {
                months: composition.months.map((month) => ({
                  month: month.recordDate.slice(0, 7),
                  conditions: month.regime,
                  fundingPressure: month.published.tightness,
                  fundingPressureUncapped: month.tightnessPressure,
                  riskAppetite: month.published.riskAppetite,
                  /* Points by input; the first four sum to funding pressure, the last two to risk appetite. Null where the month could not be split. */
                  points: month.points,
                })),
              }
            : {}),
        }
      : null,
    weeklyCalibration: {
      ...weeklyConfidenceCalibrationTotals(),
      bands: weeklyConfidenceCalibration().map(({ from, to, months: weeks, held }) => ({ from, to, weeks, held })),
    },
    links: {
      changes: buildCanonicalUrl("/history#track-record"),
      composition: buildCanonicalUrl("/signals?split-record=1#formula-reference"),
    },
    use: buildUseConstraint(),
  };
};
