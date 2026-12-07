import { evaluateRegime } from "../regimeEngine";
import { formatMonthYearShortFromValue } from "../formatters";
import { buildReplayContext } from "../timeMachine/regimeReplay";
import { buildTimeMachineReplaySteps, findTimeMachineGovernedAssessment } from "../timeMachine/timeMachineCache";
import type { RegimeKey } from "../types";
import { ruleMetricLabel } from "./boundedDecisionRules";
import { buildMonthAxis, type MonthAxis } from "./latitudeChart";
import {
  COMPOSITION_SOURCE_CLAUSES,
  COMPOSITION_SOURCE_NAMES,
  splitScoreStages,
  type CountedCompositionSource,
} from "./scoreComposition";

/**
 * The month-end record's two scores, each split by input (2026-12-01).
 *
 * `/trust` splits this week's scores into what each input gave them, and until now only
 * this week's: whether the short rate has always been funding pressure's biggest input,
 * or how often stock-market volatility is what kept risk appetite under its line, were
 * questions the record could answer and no surface asked it. This runs the same split
 * (`splitScoreStages`, the engine scoring a reading in stages) over every month-end the
 * time machine replays, against the scores the governed walk published for that month,
 * so a month here and the month on /history are one reading.
 *
 * A month whose stages do not rebuild its published scores carries no split and is
 * drawn as a gap, never filled in; on the bundled record every month rebuilds
 * (`tests/scoreCompositionHistory.test.tsx` holds that).
 */

type ScoreKey = "tightness" | "riskAppetite";

const SOURCES: Record<ScoreKey, readonly CountedCompositionSource[]> = {
  tightness: ["rateLevel", "inversion", "rateSpeed", "financialConditions"],
  riskAppetite: ["curve", "marketStress"],
};

export type CompositionHistoryMonth = {
  recordDate: string;
  regime: RegimeKey;
  published: Record<ScoreKey, number>;
  tightnessPressure: number;
  /** The points each counted input gave that month; null when the stages do not rebuild the published scores. */
  points: Record<CountedCompositionSource, number> | null;
};

type CompositionHistorySource = {
  source: CountedCompositionSource;
  /** "Short-term borrowing rate". */
  name: string;
  /** Month-ends at which it gave or took any points. */
  months: number;
  /** The most it gave, or took away, at one month-end, as a size. */
  most: number;
  /** That month: "Jun 2022". The earliest, where several tie. */
  mostMonth: string;
  /** True for an input that only ever took points away. */
  subtracts: boolean;
};

export type CompositionHistoryScore = {
  metric: ScoreKey;
  /** "Funding pressure". */
  label: string;
  /** The score's change line. */
  line: number;
  /** The inputs that gave or took points at any month-end, in the engine's order: the drawing's key. */
  sources: CompositionHistorySource[];
  /** What the drawing bears out, as the sentence beside it. */
  sentence: string;
};

export type ScoreCompositionHistory = MonthAxis & {
  /** Oldest first. */
  months: CompositionHistoryMonth[];
  /** "Jan 2012 – Oct 2026". */
  rangeLabel: string;
  scores: CompositionHistoryScore[];
};

const listWords = (items: readonly string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const upperFirst = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

/** Each month-end the time machine replays, with its published scores and their split. */
const readMonths = (): CompositionHistoryMonth[] =>
  buildTimeMachineReplaySteps().flatMap((step) => {
    const assessment = findTimeMachineGovernedAssessment(step.snapshot.record_date);
    if (!assessment) return [];
    const stages = splitScoreStages({
      published: assessment.scores,
      thresholds: assessment.thresholds,
      treasury: step.treasury,
      macroSeries: step.macroSeries,
      context: buildReplayContext(step),
      evaluate: evaluateRegime,
    });
    return [
      {
        recordDate: step.snapshot.record_date,
        regime: assessment.regime,
        published: { tightness: assessment.scores.tightness, riskAppetite: assessment.scores.riskAppetite },
        tightnessPressure: assessment.scores.tightnessPressure ?? assessment.scores.tightness,
        points: stages?.points ?? null,
      },
    ];
  });

const describeSources = (months: readonly CompositionHistoryMonth[], metric: ScoreKey): CompositionHistorySource[] =>
  SOURCES[metric].flatMap((source) => {
    const active = months.filter((month) => month.points !== null && month.points[source] !== 0);
    const peak = active.reduce<CompositionHistoryMonth | null>(
      (best, month) => (!best || Math.abs(month.points?.[source] ?? 0) > Math.abs(best.points?.[source] ?? 0) ? month : best),
      null,
    );
    if (!peak) return [];
    return [
      {
        source,
        name: COMPOSITION_SOURCE_NAMES[source],
        months: active.length,
        most: Math.abs(peak.points?.[source] ?? 0),
        mostMonth: formatMonthYearShortFromValue(peak.recordDate),
        subtracts: active.every((month) => (month.points?.[source] ?? 0) < 0),
      },
    ];
  });

/**
 * "Funding pressure was above 0 at 57 of 178 month-ends. The short-term borrowing rate
 * was its biggest input at 49 of them, the recent pace of rate rises at 6 and
 * financial-conditions stress at 2." A tie goes to the input the engine scores first.
 */
const describeBiggestInputs = (months: readonly CompositionHistoryMonth[], label: string) => {
  const split = months.filter((month) => month.points !== null);
  const scored = split.filter((month) => month.published.tightness > 0);
  if (scored.length === 0) return `${label} was 0 at all ${split.length} month-ends.`;
  const counts = new Map<CountedCompositionSource, number>();
  for (const month of scored) {
    const biggest = SOURCES.tightness.reduce((best, source) => ((month.points?.[source] ?? 0) > (month.points?.[best] ?? 0) ? source : best));
    counts.set(biggest, (counts.get(biggest) ?? 0) + 1);
  }
  const ranked = [...counts].sort((left, right) => right[1] - left[1]);
  const [first, ...rest] = ranked;
  if (!first) return "";
  const lead = `${upperFirst(COMPOSITION_SOURCE_CLAUSES[first[0]])} was its biggest input at ${rest.length === 0 ? `all ${first[1]}` : first[1]} of them`;
  const others = rest.map(([source, count]) => `${COMPOSITION_SOURCE_CLAUSES[source]} at ${count}`);
  return `${label} was above 0 at ${scored.length} of ${split.length} month-ends. ${lead}${others.length > 0 ? `, ${listWords(others)}` : ""}.`;
};

/**
 * "Stock-market volatility took points off risk appetite at 40 of 178 month-ends, at
 * most 44 (Aug 2015). At 9 of them it held risk appetite at or below 50 where the
 * recession warning gauge alone read above it." The second sentence counts the months
 * the subtraction decided which side of the line the score sat on.
 */
const describeSubtraction = (months: readonly CompositionHistoryMonth[], label: string, line: number, sources: readonly CompositionHistorySource[]) => {
  const split = months.filter((month) => month.points !== null);
  const stress = sources.find((entry) => entry.source === "marketStress");
  if (!stress) return `${upperFirst(COMPOSITION_SOURCE_CLAUSES.curve)} alone set ${label.toLowerCase()} at all ${split.length} month-ends.`;
  const decided = split.filter((month) => (month.points?.curve ?? 0) > line && month.published.riskAppetite <= line).length;
  const lead = `${stress.name} took points off ${label.toLowerCase()} at ${stress.months} of ${split.length} month-ends, at most ${stress.most} (${stress.mostMonth}).`;
  return decided > 0
    ? `${lead} At ${decided} of them it held ${label.toLowerCase()} at or below ${line} where ${COMPOSITION_SOURCE_CLAUSES.curve} alone read above it.`
    : lead;
};

let cached: ScoreCompositionHistory | null | undefined;

/** The record's split, read once per isolate: the bundled month-ends do not change under a running Worker. Null under two months. */
export const buildScoreCompositionHistory = (): ScoreCompositionHistory | null => {
  if (cached !== undefined) return cached;
  const months = readMonths();
  const first = months.at(0);
  const latest = months.at(-1);
  if (!first || !latest || months.length < 2) {
    cached = null;
    return cached;
  }
  const thresholds = findTimeMachineGovernedAssessment(latest.recordDate)?.thresholds;
  const lines: Record<ScoreKey, number> = {
    tightness: thresholds?.tightnessRegime ?? 0,
    riskAppetite: thresholds?.riskAppetiteRegime ?? 0,
  };
  const scores = (["tightness", "riskAppetite"] as const).map((metric): CompositionHistoryScore => {
    const label = ruleMetricLabel[metric];
    const sources = describeSources(months, metric);
    return {
      metric,
      label,
      line: lines[metric],
      sources,
      sentence: metric === "tightness" ? describeBiggestInputs(months, label) : describeSubtraction(months, label, lines[metric], sources),
    };
  });
  cached = {
    months,
    rangeLabel: `${formatMonthYearShortFromValue(first.recordDate)} – ${formatMonthYearShortFromValue(latest.recordDate)}`,
    scores,
    ...buildMonthAxis(months),
  };
  return cached;
};

/** A drawn part of one month: where it runs on the score's 0–100 scale, lower end first. */
type CompositionHistorySpan = { source: CountedCompositionSource; from: number; to: number };

/**
 * One month's parts laid end to end on the scale, as `placeParts` lays this week's: a
 * part that adds runs up from the total before it, one that subtracts runs back down
 * over the run it removed. Parts that gave nothing are left out.
 */
export const placeCompositionMonth = (month: CompositionHistoryMonth, metric: ScoreKey): CompositionHistorySpan[] => {
  if (!month.points) return [];
  let running = 0;
  return SOURCES[metric].flatMap((source) => {
    const points = month.points?.[source] ?? 0;
    const before = running;
    running += points;
    return points === 0 ? [] : [{ source, from: Math.min(before, running), to: Math.max(before, running) }];
  });
};
