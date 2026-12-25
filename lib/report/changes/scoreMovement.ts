import type { evaluateRegime, RegimeThresholds } from "../../regimeEngine";
import type { MacroSeriesReading, TreasuryData } from "../../types";
import { comparisonBasis, type ComparisonBasis } from "./comparisonBasis";
import type { ScoreMovement, ScoreMovementSource } from "../data/reportDataTypes";

/**
 * What a score's move is made of.
 *
 * The page says funding pressure went from 63 to 90; it never said which
 * inputs account for the 27. The two readings are not built from the same
 * inputs, which is what makes the split worth stating: the earlier reading is
 * scored from interest rates alone (`evaluateRegime(snapshot, thresholds)`,
 * no rate-speed history, no market series), while today's also carries the
 * rate-speed term and the market inputs the record scores. So a move is part
 * interest rates and part inputs the earlier score never had, and a reader who
 * is told only the total takes the second part for the market moving.
 *
 * The parts are the same inputs scored in stages: rates alone, then with the
 * rate-speed term, then as published (which adds the Chicago Fed index to
 * funding pressure and stock-market volatility to risk appetite).
 * Each stage's score is a whole number, so the parts add up to the move
 * exactly. The inputs outside the record (`RegimeScores.offRecord`) are no
 * part of the move, because the published score leaves them out since
 * 2026-10-09; what they would add is the score's not-counted line
 * (`lib/report/scores/scoringBasis.ts`), printed beside the parts.
 */
type ScorePair = { tightness: number; riskAppetite: number };

const roundToTenth = (value: number) => Math.round(value * 10) / 10;

const partsFrom = (steps: Array<[ScoreMovementSource, number]>): ScoreMovement["parts"] =>
  steps
    .map(([source, points]) => ({ source, points: roundToTenth(points) }))
    .filter((part) => part.points !== 0);

const buildScoreMovement = ({
  previous,
  ratesOnly,
  withRateSpeed,
  current,
  rebuilt,
}: {
  /** The earlier reading, scored the way the loader scores it: rates alone. */
  previous: ScorePair;
  /** Today's inputs scored the same way, so `ratesOnly - previous` is the rates and nothing else. */
  ratesOnly: ScorePair;
  /** Today's inputs with the rate-speed history added. */
  withRateSpeed: ScorePair;
  /** The score the page shows. */
  current: ScorePair;
  /** Today's inputs scored in full from scratch; it has to equal `current` for the split to be trusted. */
  rebuilt: ScorePair;
}): Partial<Record<"tightness" | "riskAppetite", ScoreMovement>> | undefined => {
  /* A replay or a stored snapshot can carry a score this function cannot
     reproduce from the inputs in hand. Explaining it anyway would print parts
     that do not add up to the number beside them. */
  if (rebuilt.tightness !== current.tightness || rebuilt.riskAppetite !== current.riskAppetite) return undefined;

  return {
    tightness: {
      parts: partsFrom([
        ["rates", ratesOnly.tightness - previous.tightness],
        ["rateSpeed", withRateSpeed.tightness - ratesOnly.tightness],
        /* The Chicago Fed index, the one market input on the record that moves funding pressure. */
        ["financialConditions", current.tightness - withRateSpeed.tightness],
      ]),
    },
    riskAppetite: {
      parts: partsFrom([
        ["curve", ratesOnly.riskAppetite - previous.riskAppetite],
        ["marketStress", current.riskAppetite - withRateSpeed.riskAppetite],
      ]),
    },
  };
};

/**
 * The move in each score, split by what produced it, or undefined when the
 * split cannot be trusted. Today's inputs are scored in the same stages the
 * earlier reading was not: rates alone (which is how the earlier reading was
 * scored, so the first part is the rates and nothing else), then with the
 * rate-speed history, and in full. `evaluate` is the loader's own
 * `evaluateRegime`, so the parts come from the engine's arithmetic and not
 * from a second copy of it.
 */
export const explainScoreMovement = ({
  previous,
  current,
  treasury,
  thresholds,
  macroSeries,
  evaluate,
}: {
  previous: ScorePair;
  current: ScorePair;
  treasury: TreasuryData;
  thresholds: RegimeThresholds;
  macroSeries: MacroSeriesReading[];
  evaluate: typeof evaluateRegime;
}) => {
  const context = { baseRateHistory: treasury.oneMonthHistory };
  return buildScoreMovement({
    previous,
    current,
    ratesOnly: evaluate(treasury, thresholds).scores,
    withRateSpeed: evaluate(treasury, thresholds, [], null, context).scores,
    rebuilt: evaluate(treasury, thresholds, macroSeries, null, context).scores,
  });
};

type ScoreMovementMetric = "tightness" | "riskAppetite";

/*
 * What each source is called, in the page's words (`lib/report/AGENTS.md`): the
 * base rate is "interest rates" here because the score's rate term also carries
 * the curve's inversion, and each market input is named by what feeds it.
 */
const SOURCE_LABEL: Record<ScoreMovementMetric, Partial<Record<ScoreMovementSource, string>>> = {
  tightness: {
    rates: "interest rates",
    rateSpeed: "the recent pace of rate rises",
    financialConditions: "financial-conditions stress",
    credit: "the high-yield credit spread",
  },
  riskAppetite: {
    curve: "the yield curve",
    startupMarket: "startup-market inputs",
    marketStress: "stock-market volatility",
  },
};

/** What a score's source is called on the page: the parts of a move, and the inputs a score leaves out (`scoringBasis.ts`). */
export const scoreSourceLabel = (metric: ScoreMovementMetric, source: ScoreMovementSource) =>
  SOURCE_LABEL[metric][source] ?? "other inputs";

const METRIC_NAME: Record<ScoreMovementMetric, string> = {
  tightness: "funding pressure",
  riskAppetite: "risk appetite",
};

/** Parts that only today's score carries, whatever the market did: what the caveat is about. */
const isMissingFromEarlierScore = (source: ScoreMovementSource) => source !== "rates" && source !== "curve";

const signed = (points: number) => `${points > 0 ? "+" : "-"}${Math.abs(points)}`;

const joinClauses = (clauses: string[]) =>
  clauses.length <= 1 ? clauses.join("") : `${clauses.slice(0, -1).join(", ")} and ${clauses[clauses.length - 1]}`;

/* Largest part first, so the input that drove the move is read first: "-11 from
   startup-market inputs and +4 from the yield curve", not the scoring stages' order
   (2026-10-12). The net move is the delta beside the row, so it is not repeated here. */
const clausesFor = (metric: ScoreMovementMetric, movement: ScoreMovement) =>
  [...movement.parts]
    .sort((left, right) => Math.abs(right.points) - Math.abs(left.points))
    .map((part) => `${signed(part.points)} from ${scoreSourceLabel(metric, part.source)}`);

const earlierScore = (basis: ComparisonBasis, plural: boolean) =>
  `${basis.date ? `The ${basis.date}` : "The earlier"} ${plural ? "scores were" : "score was"} built from interest rates alone.`;

/**
 * One score's parts as data: each source with its reader name and its signed
 * points, for a consumer that wants the split rather than the sentence.
 */
export const listScoreMovementParts = (metric: ScoreMovementMetric, movement: ScoreMovement | undefined) =>
  (movement?.parts ?? []).map((part) => ({
    source: part.source,
    label: scoreSourceLabel(metric, part.source),
    points: part.points,
  }));

/**
 * The sentence that keeps a split honest: a part the earlier score never had
 * is not the market moving. Null when every part is rates or the curve, and
 * when there is no split to caveat.
 */
export const describeScoreMovementCaveat = (
  movement: Partial<Record<ScoreMovementMetric, ScoreMovement>> | undefined,
  basis: ComparisonBasis = comparisonBasis(),
): string | null => {
  const parts = [movement?.tightness, movement?.riskAppetite].flatMap((score) => score?.parts ?? []);
  return parts.some((part) => isMissingFromEarlierScore(part.source)) ? earlierScore(basis, true) : null;
};

/**
 * One score's move as the row under it says it: "All of it came from interest rates.",
 * or the parts with their signs and, where a part is one the earlier score
 * did not have, the sentence that says so. Null when nothing moved.
 */
export const describeScoreMovement = (
  metric: ScoreMovementMetric,
  movement: ScoreMovement | undefined,
  basis: ComparisonBasis = comparisonBasis(),
): string | null => {
  if (!movement || movement.parts.length === 0) return null;
  const [only] = movement.parts;
  const body =
    movement.parts.length === 1 && only
      ? `All of it came from ${scoreSourceLabel(metric, only.source)}.`
      : `${joinClauses(clausesFor(metric, movement))}.`;
  return movement.parts.some((part) => isMissingFromEarlierScore(part.source))
    ? `${body} ${earlierScore(basis, false)}`
    : body;
};

/**
 * Both scores' moves as one line for a paste: the export's answer to "why did
 * it move", carrying the same caveat the page's row does.
 */
export const describeScoreMovementLine = (
  movement: Partial<Record<ScoreMovementMetric, ScoreMovement>> | undefined,
  basis: ComparisonBasis = comparisonBasis(),
): string | null => {
  const metrics: ScoreMovementMetric[] = ["tightness", "riskAppetite"];
  const moved = metrics.flatMap((metric) => {
    const parts = movement?.[metric];
    return parts && parts.parts.length > 0 ? [{ metric, parts }] : [];
  });
  if (moved.length === 0) return null;

  const phrases = moved.map(({ metric, parts }) => {
    const [only] = parts.parts;
    const detail =
      parts.parts.length === 1 && only
        ? `all from ${scoreSourceLabel(metric, only.source)}`
        : joinClauses(clausesFor(metric, parts));
    const total = roundToTenth(parts.parts.reduce((sum, part) => sum + part.points, 0));
    return `${METRIC_NAME[metric]} ${total === 0 ? "didn't change" : signed(total)} (${detail})`;
  });
  const caveat = moved.some(({ parts }) => parts.parts.some((part) => isMissingFromEarlierScore(part.source)))
    ? ` ${earlierScore(basis, true)}`
    : "";
  return `What moved the scores ${basis.since}: ${phrases.join("; ")}.${caveat}`;
};
