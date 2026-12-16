import { classifyRegime, type RegimeThresholds } from "../regimeEngineCore";
import type { evaluateRegime } from "../regimeEngine";
import { getRegimePublicLabel } from "../regimePresentation";
import type { MacroSeriesReading, SeriesHistoryPoint, TreasuryData } from "../types";

/**
 * What the inputs did this week, day by day, and how far each move took the two scores
 * and the conditions (2026-12-16, `/trust/inputs`).
 *
 * The brief is read once a week; the inputs it is read from move every business day.
 * A reader who sees Monday's guidance change has had no way to watch it coming: the
 * source board says each source answered, and the home page prints this week's reading
 * against an earlier one. This replays the week from the trailing windows the read path
 * already holds (the one-month bill's `oneMonthHistory`, the other series' 92-day
 * `recentHistory`), scoring each day's readings with the engine the brief uses, so
 * "the two-year yield rose 0.08 on Tuesday" comes with "funding pressure moved 0, risk
 * appetite moved -3" beside it.
 *
 * How a move is credited: an input's effect is the scores with every input at its
 * newest reading, less the scores with that one input put back where it was (for the
 * week, at the last reading before the week opened; for a day, at the day before). The
 * engine clips and combines, so the credits need not add up to the total; each is "what
 * this move did on its own".
 *
 * The replay is checked before it is shown: rebuilt from the windows, the newest day
 * must score what the live inputs score. If it does not (a window that does not end on
 * the reading the brief holds), the moves are shown without their score effects.
 *
 * The conditions here are each day's numbers read against the change lines. The
 * published conditions change only once a move has held, so a day that crosses a line
 * says so as the reading, not as the brief.
 */

type Evaluate = typeof evaluateRegime;

/** A series this replays: its key and the reading's name the brief prints. */
type TrackedSeries = {
  key: string;
  name: string;
  /** Whether a move in it can change the two published scores. */
  counts: boolean;
  unit: "%" | "index";
};

const TRACKED_SERIES: readonly TrackedSeries[] = [
  { key: "TREASURY_1M", name: "One-month Treasury bill (the short-term borrowing rate)", counts: true, unit: "%" },
  { key: "TREASURY_2Y", name: "Two-year Treasury yield", counts: true, unit: "%" },
  { key: "TREASURY_10Y", name: "Ten-year Treasury yield", counts: true, unit: "%" },
  { key: "CHICAGO_FCI", name: "Chicago Fed financial conditions index", counts: true, unit: "index" },
  { key: "VIX_INDEX", name: "Stock market volatility (VIX)", counts: true, unit: "index" },
  { key: "TREASURY_3M", name: "Three-month Treasury bill", counts: false, unit: "%" },
  { key: "HY_CREDIT_SPREAD", name: "Extra interest on riskier company bonds", counts: false, unit: "%" },
  { key: "BBB_CREDIT_SPREAD", name: "Extra interest on mid-grade company bonds", counts: false, unit: "%" },
  { key: "CPI_YOY", name: "Consumer price inflation, past 12 months", counts: false, unit: "%" },
  { key: "UNEMPLOYMENT_RATE", name: "Unemployment rate", counts: false, unit: "%" },
];

const TREASURY_YIELDS = { TREASURY_1M: "oneMonth", TREASURY_3M: "threeMonth", TREASURY_2Y: "twoYear", TREASURY_10Y: "tenYear" } as const;
type TreasuryKey = keyof typeof TREASURY_YIELDS;
const TREASURY_KEYS: readonly TreasuryKey[] = ["TREASURY_1M", "TREASURY_3M", "TREASURY_2Y", "TREASURY_10Y"];

type Point = { date: string; value: number };
type Series = { spec: TrackedSeries; points: Point[] };

const toPoints = (history: readonly SeriesHistoryPoint[] | undefined | null): Point[] => {
  const days = new Map<string, number>();
  for (const point of history ?? []) {
    if (typeof point.value === "number" && Number.isFinite(point.value)) days.set(point.date.slice(0, 10), point.value);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
};

/** The reading in force on `date`: the newest point on or before it. */
const asOf = (points: readonly Point[], date: string): Point | null => {
  let found: Point | null = null;
  for (const point of points) {
    if (point.date > date) break;
    found = point;
  }
  return found;
};

export type ScoreReading = {
  fundingPressure: number;
  riskAppetite: number;
  conditions: string;
};

type ScoreEffect = { fundingPressure: number; riskAppetite: number };

export type InputMove = {
  key: string;
  name: string;
  counts: boolean;
  from: number | null;
  to: number | null;
  fromLabel: string | null;
  toLabel: string | null;
  /** "up 0.08", "down 1.20", "unchanged". */
  changeLabel: string;
  moved: boolean;
  /** Null where the input does not count, or the replay did not check out. */
  effect: ScoreEffect | null;
  effectLabel: string;
};

export type DayMove = {
  date: string;
  label: string;
  changes: InputMove[];
  before: ScoreReading | null;
  after: ScoreReading | null;
  /** Whether this day's readings sit on the other side of a change line from the day before's. */
  crossed: boolean;
};

type WeekInputMovesModel = {
  /** The first day the window counts, a Monday, YYYY-MM-DD. */
  windowStart: string;
  /** "This week" or, when nothing has posted yet this week, "Last week". */
  windowName: string;
  /** True when no input has posted a figure in the window at all. */
  quiet: boolean;
  /** Tracked inputs with no daily readings held, so they have no row. */
  missing: string[];
  windowLabel: string;
  /** The last reading before the window opened, the week's starting point. */
  baselineDate: string | null;
  baselineLabel: string | null;
  latestDate: string | null;
  latestLabel: string | null;
  start: ScoreReading | null;
  now: ScoreReading | null;
  changeLines: ScoreEffect;
  /** Every tracked input, counted ones first, each with the week's move. */
  inputs: InputMove[];
  /** Days that had a new reading, newest first. */
  days: DayMove[];
  /** Whether the replay's newest day scored what the live inputs score. */
  verified: boolean;
  /** Whether funding pressure is at its ceiling, so a rate move cannot raise it. */
  fundingPressureAtCeiling: boolean;
  /** One sentence: where the scores went this week. */
  headline: string;
};

type BuildArgs = {
  treasury: TreasuryData;
  macroSeries: readonly MacroSeriesReading[];
  /** The materialized model's 92-day windows by signal key, where the read path holds them. */
  recentHistory: Partial<Record<string, readonly SeriesHistoryPoint[]>> | null;
  thresholds: RegimeThresholds;
  now: Date;
  evaluate: Evaluate;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The Monday on or before `now`, UTC. */
export const weekStartFor = (now: Date) => {
  const day = now.getUTCDay();
  const back = (day + 6) % 7;
  return isoDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - back * DAY_MS));
};

const DAY_LABEL = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => DAY_LABEL.format(new Date(`${date}T00:00:00.000Z`));

const formatValue = (value: number | null, unit: TrackedSeries["unit"]) =>
  value === null ? null : unit === "%" ? `${value.toFixed(2)}%` : value.toFixed(2);

const describeChange = (from: number | null, to: number | null) => {
  if (from === null || to === null) return "no earlier reading";
  const delta = Math.round((to - from) * 100) / 100;
  if (delta === 0) return "unchanged";
  return `${delta > 0 ? "up" : "down"} ${Math.abs(delta).toFixed(2)}`;
};

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");

const describeEffect = (effect: ScoreEffect | null, counts: boolean, verified: boolean) => {
  if (!counts) return "Not counted in the scores";
  if (!verified || effect === null) return "Effect not checked";
  if (effect.fundingPressure === 0 && effect.riskAppetite === 0) return "No change to either score";
  const parts: string[] = [];
  if (effect.fundingPressure !== 0) parts.push(`funding pressure ${signed(effect.fundingPressure)}`);
  if (effect.riskAppetite !== 0) parts.push(`risk appetite ${signed(effect.riskAppetite)}`);
  const sentence = parts.join(", ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
};

/* The inputs held at their readings on one day. `cuts` dates a series' history where one
   input has been put back to an earlier day's reading, so its trailing window goes with it. */
type State = { date: string; values: Map<string, Point | null>; cuts: Record<string, string> };

export const buildWeekInputMoves = ({
  treasury,
  macroSeries,
  recentHistory,
  thresholds,
  now,
  evaluate,
}: BuildArgs): WeekInputMovesModel => {
  const macroById = new Map<string, MacroSeriesReading>(macroSeries.map((reading) => [reading.id, reading]));
  const historyFor = (key: string): Point[] => {
    if (key === "TREASURY_1M") {
      const fromBill = toPoints(treasury.oneMonthHistory);
      if (fromBill.length > 0) return fromBill;
    }
    const fromModel = toPoints(recentHistory?.[key] ?? null);
    if (fromModel.length > 0) return fromModel;
    return toPoints(macroById.get(key)?.history);
  };
  const series: Series[] = TRACKED_SERIES.map((spec) => ({ spec, points: historyFor(spec.key) }));
  const byKey = new Map(series.map((entry) => [entry.spec.key, entry]));

  const allDates = [...new Set(series.flatMap((entry) => entry.points.map((point) => point.date)))].sort();
  const latestDate = allDates.at(-1) ?? null;

  /* This week from its Monday; if nothing has posted since, the week before. */
  let windowStart = weekStartFor(now);
  let windowName = "This week";
  if (!allDates.some((date) => date >= windowStart)) {
    windowStart = isoDay(new Date(Date.parse(`${windowStart}T00:00:00.000Z`) - 7 * DAY_MS));
    windowName = "Last week";
  }
  const baselineDate = [...allDates].reverse().find((date) => date < windowStart) ?? null;
  const windowDates = allDates.filter((date) => date >= windowStart);

  const stateAt = (date: string): State => ({
    date,
    values: new Map(series.map((entry) => [entry.spec.key, asOf(entry.points, date)])),
    cuts: {},
  });
  const withInput = (state: State, key: string, from: State): State => {
    const values = new Map(state.values);
    values.set(key, from.values.get(key) ?? null);
    return { date: state.date, values, cuts: { ...state.cuts, [key]: from.date } };
  };
  const cutFor = (state: State, key: string) => state.cuts[key] ?? state.date;

  const score = (state: State): ScoreReading => {
    const value = (key: string) => state.values.get(key)?.value ?? null;
    const yields = { ...treasury.yields };
    for (const key of TREASURY_KEYS) {
      if ((byKey.get(key)?.points.length ?? 0) > 0) yields[TREASURY_YIELDS[key]] = value(key);
    }
    const billCut = cutFor(state, "TREASURY_1M");
    const replayTreasury: TreasuryData = {
      ...treasury,
      record_date: state.date,
      yields,
      oneMonthHistory: treasury.oneMonthHistory?.filter((point) => point.date.slice(0, 10) <= billCut),
    };
    const replayMacro = macroSeries.map((reading) => {
      const entry = byKey.get(reading.id);
      if (!entry || entry.points.length === 0) return reading;
      const point = state.values.get(reading.id) ?? null;
      const cut = cutFor(state, reading.id);
      return {
        ...reading,
        value: point?.value ?? null,
        record_date: point?.date ?? reading.record_date,
        history: reading.history?.filter((entryPoint) => entryPoint.date.slice(0, 10) <= cut),
      };
    });
    const { scores } = evaluate(replayTreasury, thresholds, replayMacro, null, {
      baseRateHistory: replayTreasury.oneMonthHistory,
    });
    return {
      fundingPressure: scores.tightness,
      riskAppetite: scores.riskAppetite,
      conditions: getRegimePublicLabel(classifyRegime(scores.tightness, scores.riskAppetite, thresholds)),
    };
  };

  const effectOf = (after: State, key: string, before: State): ScoreEffect => {
    const full = score(after);
    const held = score(withInput(after, key, before));
    return {
      fundingPressure: full.fundingPressure - held.fundingPressure,
      riskAppetite: full.riskAppetite - held.riskAppetite,
    };
  };

  const liveScores = evaluate(treasury, thresholds, [...macroSeries], null, { baseRateHistory: treasury.oneMonthHistory }).scores;
  const nowState = latestDate ? stateAt(latestDate) : null;
  const nowReading = nowState ? score(nowState) : null;
  const verified = Boolean(
    nowReading &&
      nowReading.fundingPressure === liveScores.tightness &&
      nowReading.riskAppetite === liveScores.riskAppetite,
  );
  const startState = baselineDate ? stateAt(baselineDate) : null;
  const startReading = startState ? score(startState) : null;

  const moveBetween = (spec: TrackedSeries, before: State | null, after: State | null): InputMove => {
    const from = before?.values.get(spec.key)?.value ?? null;
    const to = after?.values.get(spec.key)?.value ?? null;
    const moved = from !== null && to !== null && Math.round((to - from) * 10000) !== 0;
    const effect =
      spec.counts && verified && before && after && moved ? effectOf(after, spec.key, before) : spec.counts && verified && !moved ? { fundingPressure: 0, riskAppetite: 0 } : null;
    return {
      key: spec.key,
      name: spec.name,
      counts: spec.counts,
      from,
      to,
      fromLabel: formatValue(from, spec.unit),
      toLabel: formatValue(to, spec.unit),
      changeLabel: describeChange(from, to),
      moved,
      effect,
      effectLabel: describeEffect(effect, spec.counts, verified),
    };
  };

  const inputs = TRACKED_SERIES.filter((spec) => (byKey.get(spec.key)?.points.length ?? 0) > 0).map((spec) =>
    moveBetween(spec, startState, nowState),
  );

  const days: DayMove[] = [];
  let previous = startState;
  for (const date of windowDates) {
    const current = stateAt(date);
    const changes = series
      .filter((entry) => entry.points.some((point) => point.date === date))
      .map((entry) => moveBetween(entry.spec, previous, current))
      .filter((move) => move.moved);
    const before = previous ? score(previous) : null;
    const after = score(current);
    if (changes.length > 0) {
      days.push({
        date,
        label: dayLabel(date),
        changes,
        before: verified ? before : null,
        after: verified ? after : null,
        crossed: Boolean(verified && before && before.conditions !== after.conditions),
      });
    }
    previous = current;
  }
  days.reverse();

  const changeLines = { fundingPressure: thresholds.tightnessRegime, riskAppetite: thresholds.riskAppetiteRegime };
  const headline = (() => {
    if (!nowReading) return "No input readings are held, so there is nothing to replay.";
    if (!verified) return "The week's readings are below; their effect on the scores could not be checked against the live scores.";
    if (!startReading) return `Funding pressure is ${nowReading.fundingPressure} and risk appetite ${nowReading.riskAppetite} on the newest readings.`;
    const fp = nowReading.fundingPressure - startReading.fundingPressure;
    const ra = nowReading.riskAppetite - startReading.riskAppetite;
    const conditions =
      startReading.conditions === nowReading.conditions
        ? `both still read ${nowReading.conditions}`
        : `the reading has moved from ${startReading.conditions} to ${nowReading.conditions}`;
    if (windowDates.length === 0) {
      return `No input has posted a new figure since ${latestDate ? dayLabel(latestDate) : "the last reading"}: funding pressure is ${nowReading.fundingPressure} and risk appetite ${nowReading.riskAppetite}, which reads ${nowReading.conditions}.`;
    }
    if (fp === 0 && ra === 0) {
      return `${windowName}'s moves have not changed either score: funding pressure ${nowReading.fundingPressure}, risk appetite ${nowReading.riskAppetite}, and ${conditions}.`;
    }
    return `${windowName}, funding pressure went ${startReading.fundingPressure} to ${nowReading.fundingPressure} and risk appetite ${startReading.riskAppetite} to ${nowReading.riskAppetite}, and ${conditions}.`;
  })();

  return {
    windowStart,
    windowName,
    quiet: windowDates.length === 0,
    missing: TRACKED_SERIES.filter((spec) => (byKey.get(spec.key)?.points.length ?? 0) === 0).map((spec) => spec.name),
    windowLabel: `${windowName}, from ${dayLabel(windowStart)}`,
    baselineDate,
    baselineLabel: baselineDate ? dayLabel(baselineDate) : null,
    latestDate,
    latestLabel: latestDate ? dayLabel(latestDate) : null,
    start: verified ? startReading : null,
    now: verified ? nowReading : null,
    changeLines,
    inputs: [...inputs.filter((move) => move.counts), ...inputs.filter((move) => !move.counts)],
    days,
    verified,
    fundingPressureAtCeiling: Boolean(liveScores.tightnessSaturated),
    headline,
  };
};

