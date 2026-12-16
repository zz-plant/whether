#!/usr/bin/env bun
/**
 * Replays the live engine and the candidate engine (lib/research/candidateEngine.ts)
 * over every month-end in the bundled cache, 1990 to now, on the same inputs,
 * and prints the comparison docs/research/candidate-engine-backtest.md reports.
 *
 * Research only: it writes nothing, and nothing a reader sees depends on it.
 *
 * Usage:
 *   bun run scripts/research/candidateEngineBacktest.ts          # summary
 *   bun run scripts/research/candidateEngineBacktest.ts --months # plus every month
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { CANDIDATE_ENGINE_VERSION, TRAILING_RATE_MONTHS, billRate, scoreCandidate } from "../../lib/research/candidateEngine";
import { scoreWithRamp } from "../../lib/research/candidateRamps";
import { ENGINE_VERSION, type RegimeKey } from "../../lib/regimeEngineCore";
import type { RegimeMachineSnapshot } from "../../lib/regimeStateMachine";
import type { MacroSeriesReading, TreasuryData } from "../../lib/types";
import { BOOTSTRAP, blockBootstrapIndices, bootstrapEstimate, meanDifference, spearman, type SignalQuarter } from "./premiseTestAnalysis";

const ROOT = join(import.meta.dirname ?? __dirname, "..", "..");
const readJson = (path: string) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));

type Snapshot = TreasuryData & {
  record_date: string;
  vix?: number;
  vixHistory?: { date: string; value: number }[];
  chicagoFci?: number;
  chicagoFciHistory?: { date: string; value: number }[];
  baseRateVelocityWindow?: { compareDate: string; compareValue: number; latestDate: string; latestValue: number };
  weeklyMachineState?: RegimeMachineSnapshot;
};

const LABEL: Record<RegimeKey, string> = { SCARCITY: "Freezing", DEFENSIVE: "Cloudy", VOLATILE: "Stormy", EXPANSION: "Sunny" };
const COLD: ReadonlySet<RegimeKey> = new Set(["SCARCITY", "VOLATILE"]);

/** Periods, named by what they are to each engine. */
const PERIODS = [
  { id: "1990-2011", from: "1990", to: "2012", note: "held out: neither engine was set on it" },
  { id: "2012-2019", from: "2012", to: "2020", note: "the live engine's scored history" },
  { id: "2020-2026", from: "2020", to: "2027", note: "the live engine's scored history, incl. 2022" },
] as const;

/**
 * Widely recorded startup-funding climates before the scored history, used only
 * for the held-out check. Cold: the dot-com bust and the financial crisis. Warm:
 * the late-1990s boom and the 2004–07 expansion. Quarters, inclusive.
 */
const HELD_OUT_CLIMATES = [
  { name: "1990-91 recession", climate: "cold", from: "1990-07", to: "1991-03" },
  { name: "late-90s boom", climate: "warm", from: "1995-01", to: "2000-03" },
  { name: "dot-com bust", climate: "cold", from: "2000-10", to: "2003-06" },
  { name: "2004-07 expansion", climate: "warm", from: "2004-01", to: "2007-06" },
  { name: "financial crisis", climate: "cold", from: "2008-09", to: "2009-12" },
] as const;

type Row = {
  date: string;
  live: { regime: RegimeKey; fp: number; ra: number };
  liveMonthEnd: { regime: RegimeKey; fp: number; ra: number };
  candidate: { regime: RegimeKey; fp: number; ra: number } | null;
  candidateLower: { regime: RegimeKey; fp: number; ra: number } | null;
  bill: number | null;
};

const replay = (): Row[] => {
  const cache: Snapshot[] = [...readJson("data/time_machine_cache.json")].sort((a, b) => a.record_date.localeCompare(b.record_date));
  const bills: number[] = [];
  let live: RegimeMachineSnapshot | null = null;
  let liveMonthEnd: RegimeMachineSnapshot | null = null;
  let candidateState: RegimeMachineSnapshot | null = null;
  let lowerState: RegimeMachineSnapshot | null = null;
  const rows: Row[] = [];
  for (const snapshot of cache) {
    const window = snapshot.baseRateVelocityWindow;
    const baseRateHistory = window
      ? [{ date: window.compareDate, value: window.compareValue }, { date: window.latestDate, value: window.latestValue }]
      : [];
    const macroSeries: MacroSeriesReading[] = [];
    if (typeof snapshot.vix === "number") macroSeries.push({ id: "VIX_INDEX", value: snapshot.vix, history: snapshot.vixHistory ?? [] } as MacroSeriesReading);
    if (typeof snapshot.chicagoFci === "number") macroSeries.push({ id: "CHICAGO_FCI", value: snapshot.chicagoFci, history: snapshot.chicagoFciHistory ?? [] } as MacroSeriesReading);
    const common = { ramp: "current" as const, treasury: snapshot, macroSeries, context: { baseRateHistory }, trailingMonthEnds: [] };

    // The published record: the month-end reading seeded with the weekly walk's state, as the site does.
    const published = scoreWithRamp({ ...common, previousMachineState: snapshot.weeklyMachineState ?? live });
    live = published.machineState;
    // The live engine on month-ends only, the threading the candidate gets.
    const monthEnd = scoreWithRamp({ ...common, previousMachineState: liveMonthEnd });
    liveMonthEnd = monthEnd.machineState;

    const vixCloses = (snapshot.vixHistory ?? []).filter((entry) => entry.date <= snapshot.record_date).map((entry) => entry.value);
    const inputs = {
      treasury: snapshot,
      trailingBillRates: bills.slice(-TRAILING_RATE_MONTHS),
      vixCloses: vixCloses.length > 0 ? vixCloses : typeof snapshot.vix === "number" ? [snapshot.vix] : [],
      nfci: typeof snapshot.chicagoFci === "number" ? snapshot.chicagoFci : null,
    };
    const candidate = scoreCandidate(inputs, candidateState);
    if (candidate) candidateState = candidate.machineState;
    const lower = scoreCandidate(inputs, lowerState, "lower");
    if (lower) lowerState = lower.machineState;
    const bill = billRate(snapshot.yields);
    if (bill !== null) bills.push(bill);

    rows.push({
      date: snapshot.record_date,
      live: { regime: published.conditions!, fp: published.fundingPressure!, ra: published.riskAppetite },
      liveMonthEnd: { regime: monthEnd.conditions!, fp: monthEnd.fundingPressure!, ra: monthEnd.riskAppetite },
      candidate: candidate ? { regime: candidate.conditions, fp: candidate.fundingPressure, ra: candidate.riskAppetite } : null,
      candidateLower: lower ? { regime: lower.conditions, fp: lower.fundingPressure, ra: lower.riskAppetite } : null,
      bill,
    });
  }
  return rows;
};

type Engine = "live" | "liveMonthEnd" | "candidate" | "candidateLower";
const ENGINES: Engine[] = ["live", "liveMonthEnd", "candidate", "candidateLower"];
const pick = (row: Row, engine: Engine) => row[engine];

const changes = (rows: readonly Row[], engine: Engine) => {
  const out: { date: string; from: string; to: string }[] = [];
  for (let index = 1; index < rows.length; index += 1) {
    const previousRow = rows[index - 1];
    const row = rows[index];
    if (!previousRow || !row) continue;
    const before = pick(previousRow, engine);
    const after = pick(row, engine);
    if (before && after && before.regime !== after.regime) out.push({ date: row.date, from: LABEL[before.regime], to: LABEL[after.regime] });
  }
  return out;
};

const shareByLabel = (rows: readonly Row[], engine: Engine) => {
  const counts: Record<string, number> = { Sunny: 0, Cloudy: 0, Stormy: 0, Freezing: 0 };
  let total = 0;
  for (const row of rows) {
    const reading = pick(row, engine);
    if (!reading) continue;
    const label = LABEL[reading.regime];
    counts[label] = (counts[label] ?? 0) + 1;
    total += 1;
  }
  return Object.fromEntries(Object.entries(counts).map(([label, count]) => [label, Math.round((count / total) * 100)]));
};

const inPeriod = (rows: readonly Row[], from: string, to: string) => rows.filter((row) => row.date >= from && row.date < to);
const round = (value: number, places = 2) => (Number.isFinite(value) ? Number(value.toFixed(places)) : null);

/** Months where 25 more basis points on the bills would not move funding pressure at all. */
const saturatedShare = (rows: readonly Row[], engine: "live" | "candidate") => {
  // The candidate's level part tops out at a 6.0% bill; its other two parts never pin on the rate.
  const scored = rows.filter((row) => pick(row, engine));
  const pinned = scored.filter((row) => {
    if (engine === "live") return row.live.fp >= 90;
    return (row.bill ?? 0) >= 6.0;
  });
  return Math.round((pinned.length / scored.length) * 100);
};

/* Venture outcome: PitchBook-NVCA deal value and count, the premise test's dataset and definitions. */
const quarterIndex = (quarter: string) => Number(quarter.slice(0, 4)) * 4 + Number(quarter.slice(5)) - 1;
const quarterOf = (date: string) => {
  const month = Number(date.slice(5, 7));
  return month % 3 === 0 ? `${date.slice(0, 4)}Q${month / 3}` : null;
};
const growth = new Map<number, { value: number; count: number }>();
for (const row of readJson("data/research/venture-fundraising-quarterly.json").quarters) {
  const pair = row.mature;
  if (!pair || pair.immature) continue;
  growth.set(quarterIndex(row.quarter), {
    value: Math.log(pair.current.dealValueUsdBn / pair.yearEarlier.dealValueUsdBn),
    count: Math.log(pair.current.dealCount / pair.yearEarlier.dealCount),
  });
}

const signalRows = (rows: readonly Row[], engine: Engine, from: string, to: string): SignalQuarter[] => {
  const out: SignalQuarter[] = [];
  for (const row of inPeriod(rows, from, to)) {
    const quarter = quarterOf(row.date);
    const reading = pick(row, engine);
    if (!quarter || !reading) continue;
    const forward = [2, 3, 4].map((h) => growth.get(quarterIndex(quarter) + h));
    if (forward.some((entry) => entry === undefined)) continue;
    const present = forward as { value: number; count: number }[];
    out.push({
      quarter,
      tight: reading.regime !== "EXPANSION",
      fundingPressure: reading.fp,
      riskAppetite: reading.ra,
      forwardValue: present.reduce((sum, entry) => sum + entry.value, 0) / 3,
      forwardCount: present.reduce((sum, entry) => sum + entry.count, 0) / 3,
    });
  }
  return out;
};

/** Spearman of the climate (risk appetite − funding pressure) with deal-value growth k quarters later. */
const leadLag = (rows: readonly Row[], engine: Engine) => {
  const out: Record<string, number | null> = {};
  for (const k of [-2, 0, 2, 4, 6]) {
    const x: number[] = [];
    const y: number[] = [];
    for (const row of inPeriod(rows, "2012", "2027")) {
      const quarter = quarterOf(row.date);
      const reading = pick(row, engine);
      const outcome = quarter ? growth.get(quarterIndex(quarter) + k) : undefined;
      if (!reading || !outcome) continue;
      x.push(reading.ra - reading.fp);
      y.push(outcome.value);
    }
    out[`k${k >= 0 ? "+" : ""}${k}`] = round(spearman(x, y));
  }
  return out;
};

const heldOut = (rows: readonly Row[], engine: Engine) =>
  HELD_OUT_CLIMATES.map((climate) => {
    const span = rows.filter((row) => row.date.slice(0, 7) >= climate.from && row.date.slice(0, 7) <= climate.to);
    const cold = span.filter((row) => COLD.has(pick(row, engine)!.regime)).length;
    return { ...climate, months: span.length, coldLabelShare: Math.round((cold / span.length) * 100) };
  });

/**
 * Dated turns: for each, the label at six months before onset, the first cold
 * label (Freezing or Stormy) from then to a year after, and how many of those
 * 19 months were cold.
 */
const TURNS = [
  { name: "dot-com bust (Nasdaq peak Mar 2000)", onset: "2000-03" },
  { name: "financial crisis (Lehman Sep 2008)", onset: "2008-09" },
  { name: "COVID shock (Mar 2020)", onset: "2020-03" },
  { name: "2022 pullback (VC deal value peaked 2021Q4)", onset: "2022-01" },
] as const;
const shiftMonth = (month: string, by: number) => {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
};
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
const turnCalls = (rows: readonly Row[], engine: Engine) =>
  TURNS.map((turn) => {
    const from = shiftMonth(turn.onset, -6);
    const to = shiftMonth(turn.onset, 12);
    const span = rows.filter((row) => row.date.slice(0, 7) >= from && row.date.slice(0, 7) <= to);
    const cold = span.filter((row) => COLD.has(pick(row, engine)!.regime));
    return {
      turn: turn.name,
      labelSixMonthsBefore: span[0] ? LABEL[pick(span[0], engine)!.regime] : null,
      firstColdLabel: cold[0]?.date ?? null,
      monthsFromOnset: cold[0] ? monthsBetween(turn.onset, cold[0].date.slice(0, 7)) : null,
      coldMonths: `${cold.length}/${span.length}`,
    };
  });

const main = () => {
  const rows = replay();
  const scoredFrom = rows.findIndex((row) => row.candidate !== null);
  const summary: Record<string, unknown> = {
    engines: { live: ENGINE_VERSION, candidate: CANDIDATE_ENGINE_VERSION },
    months: rows.length,
    candidateFirstMonth: rows[scoredFrom]?.date,
    latest: rows.at(-1),
  };

  summary.periods = PERIODS.map((period) => {
    const span = inPeriod(rows, period.from, period.to).filter((row) => row.candidate);
    const agree = span.filter((row) => row.candidate!.regime === row.live.regime).length;
    const agreeLower = span.filter((row) => row.candidateLower!.regime === row.live.regime).length;
    return {
      ...period,
      months: span.length,
      agreementWithPublished: { candidate: Math.round((agree / span.length) * 100), candidateLower: Math.round((agreeLower / span.length) * 100) },
      changes: Object.fromEntries(ENGINES.map((engine) => [engine, changes(span, engine).length])),
      labelShare: Object.fromEntries(ENGINES.map((engine) => [engine, shareByLabel(span, engine)])),
      saturated: { live: saturatedShare(span, "live"), candidate: saturatedShare(span, "candidate") },
    };
  });

  summary.changeDates2012 = Object.fromEntries(ENGINES.map((engine) => [engine, changes(inPeriod(rows, "2012", "2027"), engine)]));
  summary.heldOutClimates = Object.fromEntries(ENGINES.map((engine) => [engine, heldOut(rows, engine)]));
  summary.turns = Object.fromEntries(ENGINES.map((engine) => [engine, turnCalls(rows, engine)]));
  summary.leadLag2012 = Object.fromEntries(ENGINES.map((engine) => [engine, leadLag(rows, engine)]));

  // The premise test's P1 statistic on each scored span: mean forward deal growth, tight minus not tight.
  summary.premise = Object.fromEntries(
    ENGINES.map((engine) => [
      engine,
      Object.fromEntries(
        ([["2012-2019", "2012", "2020"], ["2020-2026", "2020", "2027"], ["2012-2026", "2012", "2027"]] as const).map(([id, from, to]) => {
          const signals = signalRows(rows, engine, from, to);
          const indices = blockBootstrapIndices(signals.length, BOOTSTRAP);
          const value = bootstrapEstimate(signals, indices, (sample) => meanDifference(sample, "forwardValue"));
          const count = bootstrapEstimate(signals, indices, (sample) => meanDifference(sample, "forwardCount"));
          return [
            id,
            {
              quarters: signals.length,
              tightQuarters: signals.filter((signal) => signal.tight).length,
              dealValue: { diff: round(value.value), low: round(value.low ?? Number.NaN), high: round(value.high ?? Number.NaN) },
              dealCount: { diff: round(count.value), low: round(count.low ?? Number.NaN), high: round(count.high ?? Number.NaN) },
            },
          ];
        }),
      ),
    ]),
  );

  console.log(JSON.stringify(summary, null, 2));
  if (process.argv.includes("--months")) {
    for (const row of rows) {
      const c = row.candidate;
      console.log(
        [row.date, LABEL[row.live.regime], row.live.fp, row.live.ra, LABEL[row.liveMonthEnd.regime], c ? LABEL[c.regime] : "-", c?.fp ?? "-", c?.ra ?? "-"].join("\t"),
      );
    }
  }
};

main();
