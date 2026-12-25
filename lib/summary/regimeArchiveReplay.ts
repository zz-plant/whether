/**
 * What each archive generator writes, built from the fetched series and a clock.
 *
 * The three `generate*Summaries.ts` scripts and the Worker's rebuild
 * (`regimeArchiveRebuild.ts`) fetch the series, call these and write the result;
 * everything between is here so it can be run offline on fixture series
 * (`tests/lib/summary/regimeArchiveReplay.test.ts` replays every cadence from the bundled
 * data and holds it to the archive on record). Each builder
 * resolves its periods, scores them as one threaded walk
 * (`replayArchivePeriods`), and turns each reading into the archived entry.
 */
import { ENGINE_VERSION, type RegimeAssessment } from "../regimeEngine";
import { resolveSummaryConfidence } from "./summaryFormatting";
import { resolveHistoricalDate } from "../timeMachine/timeMachine";
import { getIsoWeekInfo } from "../isoWeek";
import type { TreasuryData } from "../types";
import type { RegimeMachineSnapshot } from "../regimeStateMachine";
import {
  findFirstDailyCrossing,
  replayArchivePeriods,
  resolveBaseRateVelocityWindow,
  resolveEffectiveEndTime,
  type BaseRateVelocityWindow,
  type ArchiveDatasets,
} from "./regimeArchiveContext";
import { resolveYearRange, type ArchiveScope } from "./summaryRange";
import type { SlimSummaryArchiveEntry } from "./summaryArchive";

/** The series (the Chicago Fed index is on the record basis since engine-2026-10-09b) and the run. */
type ArchiveInputs = ArchiveDatasets & {
  /** The run's clock: fetch timestamps, data ages and the last completed week. */
  now: Date;
  /** What a partial run writes; the walk always starts at the first period. */
  scope?: ArchiveScope;
};

type ArchiveMode = "replace" | "merge";

const toSlimArchiveFields = (assessment: RegimeAssessment, fetchedAt: string) => {
  const valueOf = (id: "base-rate" | "two-year" | "ten-year" | "curve-slope") =>
    assessment.inputs.find((input) => input.id === id)?.value ?? null;
  return {
    regime: assessment.regime,
    tightness: assessment.scores.tightness,
    ...(assessment.scores.tightnessPressure !== undefined
      ? { tightnessPressure: assessment.scores.tightnessPressure }
      : {}),
    riskAppetite: assessment.scores.riskAppetite,
    confidence: resolveSummaryConfidence(assessment),
    transitionWatch: assessment.diagnostics.transitionWatch,
    intensity: assessment.diagnostics.intensity,
    baseRateUsed: assessment.scores.baseRateUsed,
    inputs: {
      baseRate: valueOf("base-rate"),
      twoYear: valueOf("two-year"),
      tenYear: valueOf("ten-year"),
      curveSlope: valueOf("curve-slope"),
    },
    fetchedAt,
    engineVersion: ENGINE_VERSION,
  };
};

// ── Weekly ──

const WEEKLY_START_YEAR = 1990;

export type WeeklySummaryArchiveEntry = Extract<SlimSummaryArchiveEntry, { cadence: "weekly" }>;

const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
};

const getNextFriday = (date: Date) => {
  const day = date.getUTCDay();
  const daysToFriday = (5 - day + 7) % 7;
  return addDays(date, daysToFriday);
};

const getPreviousFriday = (date: Date) => {
  const day = date.getUTCDay();
  const daysSinceFriday = (day - 5 + 7) % 7;
  return addDays(date, -daysSinceFriday);
};

const getLatestCompletedWeekEnd = (latestDataDate: Date, now: Date) => {
  const candidate = getNextFriday(latestDataDate);
  return candidate.getTime() <= now.getTime() ? candidate : getPreviousFriday(latestDataDate);
};

const buildWeekDescriptors = (
  startYear: number,
  endYear: number,
  endDateOverride?: Date
): { year: number; week: number; asOf: string }[] => {
  const startDate = new Date(Date.UTC(startYear, 0, 1));
  const endDate = endDateOverride ?? new Date(Date.UTC(endYear, 11, 31));
  const weeks: { year: number; week: number; asOf: string }[] = [];
  let weekEnd = getNextFriday(startDate);

  while (weekEnd <= endDate) {
    const isoWeek = getIsoWeekInfo(weekEnd);
    weeks.push({
      year: isoWeek.year,
      week: isoWeek.week,
      asOf: toIsoDate(weekEnd),
    });
    weekEnd = addDays(weekEnd, 7);
  }

  return weeks.filter((week) => week.year >= startYear && week.year <= endYear);
};

/** The Friday-ending weeks a run covers, from 1990 (or the scope's start) to the last completed one. */
const resolveWeeks = ({ datasets, now, scope = {} }: Pick<ArchiveInputs, "datasets" | "now" | "scope">) => {
  const effectiveEndTime = resolveEffectiveEndTime(datasets);
  const effectiveEndDate = new Date(effectiveEndTime);
  const effectiveEndYear = effectiveEndDate.getUTCFullYear();
  const latestCompletedWeekEnd = getLatestCompletedWeekEnd(effectiveEndDate, now);

  const { startYear, endYear, isPartial } = resolveYearRange({
    defaultStartYear: WEEKLY_START_YEAR,
    defaultEndYear: Math.min(now.getUTCFullYear(), effectiveEndYear),
    minYear: WEEKLY_START_YEAR,
    maxYear: effectiveEndYear,
    scope,
  });
  const endDateOverride =
    endYear === effectiveEndYear
      ? latestCompletedWeekEnd
      : new Date(Date.UTC(endYear, 11, 31));
  return { weeks: buildWeekDescriptors(startYear, endYear, endDateOverride), isPartial };
};

/**
 * Every Friday-ending week from 1990 to the last completed one. The walk
 * threads every week of the range even when `scope.historyWeeks` limits the write,
 * so a merge lands with the confirmations a full replay would have produced.
 */
export const buildWeeklyArchive = ({ datasets, vixDataset, chicagoFciDataset, now, scope = {} }: ArchiveInputs): {
  entries: WeeklySummaryArchiveEntry[];
  mode: ArchiveMode;
} => {
  const fetchedAt = now.toISOString();
  const { weeks, isPartial } = resolveWeeks({ datasets, now, scope });
  const historyWeeksLimit = scope.historyWeeks ?? null;
  const scopedWeeks =
    historyWeeksLimit === null ? weeks : weeks.slice(Math.max(0, weeks.length - historyWeeksLimit));
  const scopedAsOfs = new Set(scopedWeeks.map((week) => week.asOf));

  const entries = replayArchivePeriods({
    periods: weeks,
    datasets,
    vixDataset,
    chicagoFciDataset,
    fetchedAt,
    coverage: "week-lag",
  })
    .filter(({ period }) => scopedAsOfs.has(period.asOf))
    .map(({ period: { year, week, asOf }, treasury, assessment }) => ({
      cadence: "weekly" as const,
      year,
      week,
      asOf,
      record_date: treasury.record_date,
      ...toSlimArchiveFields(assessment, treasury.fetched_at),
    }));

  return {
    entries,
    mode: isPartial || historyWeeksLimit !== null ? "merge" : "replace",
  };
};

/**
 * The first month-end that starts from the weekly record's state: the start of the scored
 * record (Jan 31, 2012). Before it the weekly readings rest on thinner inputs and never show
 * 2008-2011 as Stormy, so starting those month-ends from them would erase the crisis spells the
 * month-end walk has always shown. Those month-ends sit outside the scored record and keep it.
 */
export const WEEKLY_LABEL_FROM = "2012-01-01";

/**
 * The machine state the weekly record had reached before a date: the full weekly
 * walk from 1990, read at the last week whose reading is dated earlier.
 *
 * The month-end record used to thread its own walk through month-ends only, so a
 * change of conditions needed two month-end readings to confirm where the weekly
 * record needed two weeks. The two records then disagreed for a month or more
 * after a change (Aug 2022: Freezing in the weekly record from Aug 5, still Stormy
 * at the month-end; Nov 2026: Freezing in every brief, Cloudy at the month-end).
 * Each month-end now starts from this state, so the two carry one label. Strictly
 * earlier, so a month-end that falls on a Friday is not read twice; and without the
 * change the weekly record may be waiting to confirm, so the month-end's own reading
 * does not confirm it a few days ahead of the weekly record's next one (Feb 28, 2022).
 *
 * From `WEEKLY_LABEL_FROM` only: earlier month-ends keep their own walk (see there).
 */
const buildWeeklyMachineStates = ({
  datasets,
  vixDataset,
  chicagoFciDataset,
  now,
}: ArchiveInputs): ((recordDate: string) => RegimeMachineSnapshot | null | undefined) => {
  const { weeks } = resolveWeeks({ datasets, now });
  const readings = replayArchivePeriods({
    periods: weeks,
    datasets,
    vixDataset,
    chicagoFciDataset,
    fetchedAt: now.toISOString(),
    coverage: "week-lag",
  });
  const states: { recordDate: string; state: RegimeMachineSnapshot | null }[] = [];
  let state: RegimeMachineSnapshot | null = null;
  for (const { treasury, assessment } of readings) {
    state = assessment.regimeTransition?.snapshot ?? state;
    states.push({ recordDate: treasury.record_date, state: state && { ...state, pendingState: null, pendingCount: 0 } });
  }
  return (recordDate) => {
    if (recordDate < WEEKLY_LABEL_FROM) return undefined;
    let found: RegimeMachineSnapshot | null | undefined;
    for (const entry of states) {
      if (entry.recordDate >= recordDate) break;
      found = entry.state;
    }
    return found;
  };
};

// ── Monthly ──

const MONTHLY_START_YEAR = 1990;

export type MonthlySummaryArchiveEntry = Extract<SlimSummaryArchiveEntry, { cadence: "monthly" }>;

export type TimeMachineCacheEntry = TreasuryData & {
  year: number;
  month: number;
  vix?: number | null;
  /** Trailing daily VIX observations for the entry. The runtime replay's
   *  market-stress veto means the last 10 daily closes, the same cadence this
   *  walk uses; without the stored tail it could only approximate the veto with
   *  month-end values and drift from the archives. */
  vixHistory?: { date: string; value: number | null }[] | null;
  /** The two observations the tightening-speed term resolves its delta from.
   *  The runtime replay evaluates the same delta from this pair that this walk
   *  computes from the full daily window. */
  baseRateVelocityWindow?: BaseRateVelocityWindow | null;
  /** The Chicago Fed index a reader had at the entry's date (published five days
   *  after the week it measures), and the weekly observations a reader had in
   *  the 60 days before, so a replay can rebuild the series from the entries alone. */
  chicagoFci?: number | null;
  chicagoFciHistory?: { date: string; value: number | null }[] | null;
  /** The machine state the weekly record had reached before the entry's date
   *  (`buildWeeklyMachineStates`), which the runtime walk starts the month from. */
  weeklyMachineState?: RegimeMachineSnapshot | null;
};

const isSameMonthAndYear = (value: string, asOf: string) => {
  const valueDate = new Date(`${value}T00:00:00Z`);
  const asOfDate = new Date(`${asOf}T00:00:00Z`);
  return (
    valueDate.getUTCFullYear() === asOfDate.getUTCFullYear() &&
    valueDate.getUTCMonth() === asOfDate.getUTCMonth()
  );
};

/**
 * Every month-end from 1990. A partial run (`scope.startYear`, from `HISTORY_START_YEAR`, which
 * `time-machine:update-summaries` sets to 2024 by default) still walks from
 * the first year and only filters which records it writes. Starting the walk at
 * the requested year began it with no machine state, so the first selected
 * month instant-committed its quadrant and later confirmations could differ
 * from the full replay the merge target was built from.
 */
export type RegimeFlipDateEntry = {
  month: string;
  monthEndDate: string;
  firstCrossingDate: string;
  from: MonthlySummaryArchiveEntry["regime"];
  to: MonthlySummaryArchiveEntry["regime"];
  tightnessAtCrossing: number;
  riskAppetiteAtCrossing: number;
};

export const buildMonthlyArchive = ({ datasets, vixDataset, chicagoFciDataset, now, scope = {} }: ArchiveInputs): {
  entries: MonthlySummaryArchiveEntry[];
  timeMachineEntries: TimeMachineCacheEntry[];
  flipDates: RegimeFlipDateEntry[];
  mode: ArchiveMode;
} => {
  const fetchedAt = now.toISOString();
  const effectiveEndTime = resolveEffectiveEndTime(datasets);
  const effectiveEndYear = new Date(effectiveEndTime).getUTCFullYear();
  const { startYear, endYear, isPartial } = resolveYearRange({
    defaultStartYear: MONTHLY_START_YEAR,
    defaultEndYear: effectiveEndYear,
    minYear: MONTHLY_START_YEAR,
    maxYear: effectiveEndYear,
    scope,
  });

  const periods: { year: number; month: number; asOf: string }[] = [];
  for (let year = MONTHLY_START_YEAR; year <= endYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const asOf = resolveHistoricalDate(year, month);
      if (year === effectiveEndYear && Date.parse(`${asOf}T00:00:00Z`) > effectiveEndTime) {
        break;
      }
      periods.push({ year, month, asOf });
    }
  }

  const weeklyMachineState = buildWeeklyMachineStates({ datasets, vixDataset, chicagoFciDataset, now });
  const recordDateSeeds = (recordDate: string) => {
    const seed = weeklyMachineState(recordDate);
    return seed === undefined ? {} : { weeklyMachineState: seed };
  };
  const allReadings = replayArchivePeriods({
    periods,
    datasets,
    vixDataset,
    chicagoFciDataset,
    fetchedAt,
    coverage: "period-end",
    seedMachineState: weeklyMachineState,
    checkRecordDate: ({ year, month, asOf }, recordDate) =>
      isSameMonthAndYear(recordDate, asOf)
        ? null
        : `Latest available yield curve data ${recordDate} does not fall within ${year}-${String(
            month
          ).padStart(2, "0")}.`,
  });
  const readings = allReadings.filter(({ period }) => period.year >= startYear);

  const flipDates: RegimeFlipDateEntry[] = [];
  for (let index = 1; index < allReadings.length; index += 1) {
    const previous = allReadings[index - 1];
    const current = allReadings[index];
    if (!previous || !current || previous.assessment.regime === current.assessment.regime) continue;
    const crossing = findFirstDailyCrossing({
      afterDate: previous.treasury.record_date,
      throughDate: current.treasury.record_date,
      targetRegime: current.assessment.regime,
      datasets,
      vixDataset,
      chicagoFciDataset,
      fetchedAt,
    });
    flipDates.push({
      month: current.treasury.record_date.slice(0, 7),
      monthEndDate: current.treasury.record_date,
      firstCrossingDate: crossing?.date ?? current.treasury.record_date,
      from: previous.assessment.regime,
      to: current.assessment.regime,
      tightnessAtCrossing: crossing?.tightness ?? current.assessment.scores.tightness,
      riskAppetiteAtCrossing: crossing?.riskAppetite ?? current.assessment.scores.riskAppetite,
    });
  }

  return {
    entries: readings.map(({ period: { year, month, asOf }, treasury, assessment }) => ({
      cadence: "monthly" as const,
      year,
      month,
      asOf,
      record_date: treasury.record_date,
      ...toSlimArchiveFields(assessment, treasury.fetched_at),
    })),
    timeMachineEntries: readings.map(({ period: { year, month }, asOfTime, treasury, vixReading, chicagoFciReading }) => ({
      year,
      month,
      vix: vixReading?.value ?? null,
      vixHistory: vixReading?.history ?? null,
      baseRateVelocityWindow: resolveBaseRateVelocityWindow(
        treasury.yields.oneMonth !== null ? datasets.oneMonth : datasets.threeMonth,
        asOfTime,
      ),
      chicagoFci: chicagoFciReading?.value ?? null,
      chicagoFciHistory: chicagoFciReading?.history ?? null,
      ...(recordDateSeeds(treasury.record_date)),
      ...treasury,
    })),
    flipDates,
    mode: isPartial ? "merge" : "replace",
  };
};

// ── Quarterly and yearly ──

const QUARTERLY_START_YEAR = 1990;

export type QuarterlySummaryArchiveEntry = Extract<SlimSummaryArchiveEntry, { cadence: "quarterly" }>;

export type YearlySummaryArchiveEntry = Extract<SlimSummaryArchiveEntry, { cadence: "yearly" }>;

type QuarterOrYear =
  | { kind: "quarter"; year: number; quarter: number; asOf: string }
  | { kind: "year"; year: number; asOf: string };

const isSameQuarterAndYear = (value: string, asOf: string) => {
  const valueDate = new Date(`${value}T00:00:00Z`);
  const asOfDate = new Date(`${asOf}T00:00:00Z`);
  const valueQuarter = Math.floor(valueDate.getUTCMonth() / 3);
  const asOfQuarter = Math.floor(asOfDate.getUTCMonth() / 3);
  return (
    valueDate.getUTCFullYear() === asOfDate.getUTCFullYear() &&
    valueQuarter === asOfQuarter
  );
};

const isSameYear = (value: string, asOf: string) => {
  const valueDate = new Date(`${value}T00:00:00Z`);
  const asOfDate = new Date(`${asOf}T00:00:00Z`);
  return valueDate.getUTCFullYear() === asOfDate.getUTCFullYear();
};

/**
 * One threaded walk across quarters and years: each year's four quarter-ends,
 * then the year-end read once more as the year. The year re-reads December, so
 * the machine sees that reading twice; that is how the archive on record was
 * built, and the replay keeps it. A partial run (`scope.startYear`) still
 * walks from the first year and only filters which records it writes.
 */
export const buildQuarterlyYearlyArchive = ({ datasets, vixDataset, chicagoFciDataset, now, scope = {} }: ArchiveInputs): {
  quarterlyEntries: QuarterlySummaryArchiveEntry[];
  yearlyEntries: YearlySummaryArchiveEntry[];
  mode: ArchiveMode;
} => {
  const fetchedAt = now.toISOString();
  const effectiveEndTime = resolveEffectiveEndTime(datasets);
  const effectiveEndYear = new Date(effectiveEndTime).getUTCFullYear();
  const { startYear, endYear, isPartial } = resolveYearRange({
    defaultStartYear: QUARTERLY_START_YEAR,
    defaultEndYear: effectiveEndYear,
    minYear: QUARTERLY_START_YEAR,
    maxYear: effectiveEndYear,
    scope,
  });

  const periods: QuarterOrYear[] = [];
  for (let year = QUARTERLY_START_YEAR; year <= endYear; year += 1) {
    for (let quarter = 1; quarter <= 4; quarter += 1) {
      const asOf = resolveHistoricalDate(year, quarter * 3);
      if (Date.parse(`${asOf}T00:00:00Z`) > effectiveEndTime) {
        break;
      }
      periods.push({ kind: "quarter", year, quarter, asOf });
    }
    const yearAsOf = resolveHistoricalDate(year, 12);
    if (Date.parse(`${yearAsOf}T00:00:00Z`) <= effectiveEndTime) {
      periods.push({ kind: "year", year, asOf: yearAsOf });
    }
  }

  const readings = replayArchivePeriods({
    periods,
    datasets,
    vixDataset,
    chicagoFciDataset,
    fetchedAt,
    coverage: "period-end",
    checkRecordDate: (period, recordDate) => {
      if (period.kind === "quarter") {
        return isSameQuarterAndYear(recordDate, period.asOf)
          ? null
          : `Latest available yield curve data ${recordDate} does not fall within Q${period.quarter} ${period.year}.`;
      }
      return isSameYear(recordDate, period.asOf)
        ? null
        : `Latest available yield curve data ${recordDate} does not fall within ${period.year}.`;
    },
  }).filter(({ period }) => period.year >= startYear);

  const quarterlyEntries: QuarterlySummaryArchiveEntry[] = [];
  const yearlyEntries: YearlySummaryArchiveEntry[] = [];
  for (const { period, treasury, assessment } of readings) {
    if (period.kind === "quarter") {
      quarterlyEntries.push({
        cadence: "quarterly",
        year: period.year,
        quarter: period.quarter,
        asOf: period.asOf,
        record_date: treasury.record_date,
        ...toSlimArchiveFields(assessment, treasury.fetched_at),
      });
    } else {
      yearlyEntries.push({
        cadence: "yearly",
        year: period.year,
        asOf: period.asOf,
        record_date: treasury.record_date,
        ...toSlimArchiveFields(assessment, treasury.fetched_at),
      });
    }
  }

  return { quarterlyEntries, yearlyEntries, mode: isPartial ? "merge" : "replace" };
};
