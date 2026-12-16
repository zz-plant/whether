import { z } from "zod";
import { formatAgeSpan, formatDateUTC, formatTimestampUTC } from "../formatters";
import { SIGNAL_CADENCE } from "../ingestion/cadence";
import type { SignalKey } from "../ingestion/types";
import type { MacroSeriesId, MacroSeriesReading, TreasuryData } from "../types";

/**
 * Every input behind the brief, one row each, with the date of its newest reading, where
 * that reading came from and whether it is stale (2026-12-16, `/trust/inputs`).
 *
 * `/trust`'s source board groups the inputs into five sources ("Market stress", "Startup
 * and private markets") and dates each group by the newest fetch in it, which answers
 * "is the brief current?" and hides which series is behind: four live market series
 * cover for a fifth that stopped, and six curated series share one row. This lists them
 * apart, from the same two places the brief reads: the materialized model the hourly
 * refresh writes (`signals[key].snapshot`, with the model's own staleness verdict), and,
 * for the series it does not carry, the reading the brief scored (the bundled file or the
 * curated snapshot).
 *
 * Two ways a row can be stale, named apart because they need different fixes:
 *
 * - We stopped reading it: the last read is older than the window the refresh promises
 *   (`SIGNAL_CADENCE.staleAfterMs`, the same window `/api/health` judges).
 * - The source stopped publishing: we read it on time, but its newest observation is
 *   older than that series ever runs behind (`OBSERVATION_LAG_DAYS`). A weekly index a
 *   month old is this, however recently it was fetched.
 *
 * A curated series is stale once its snapshot is older than the 45 days the source board
 * gives it, the same rule (`CURATED_STALE_AFTER_DAYS`).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** What a series does in the brief. Only the first two move the published conditions. */
type InputRole = "fundingPressure" | "riskAppetite" | "both" | "backup" | "notCounted" | "context";

const INPUT_ROLE_LABELS: Record<InputRole, string> = {
  fundingPressure: "Counts in funding pressure",
  riskAppetite: "Counts in risk appetite",
  both: "Counts in both scores",
  backup: "Stands in for the one-month bill",
  notCounted: "Shown, not counted in the scores",
  context: "Background only",
};

type InputOrigin = "live" | "bundled" | "curated" | "missing";

const INPUT_ORIGIN_LABELS: Record<InputOrigin, string> = {
  live: "Live from FRED",
  bundled: "Bundled copy",
  curated: "Curated snapshot",
  missing: "No reading",
};

type InputFreshnessStatus = "current" | "stale" | "behind" | "bundled" | "missing";

export type InputFreshnessRow = {
  /** The series id: a materialized signal key or a macro series id. */
  key: string;
  name: string;
  group: string;
  role: InputRole;
  roleLabel: string;
  valueLabel: string | null;
  /** The newest observation's date, YYYY-MM-DD. */
  observedDate: string | null;
  observedLabel: string | null;
  /** When the site last read it. */
  readAt: string | null;
  readAtLabel: string | null;
  readAgeLabel: string | null;
  origin: InputOrigin;
  originLabel: string;
  sourceLabel: string;
  sourceUrl: string | null;
  /** The source's own id for the series, where it has one ("DGS1MO"). */
  seriesId: string | null;
  /** How often the source publishes. */
  publishesLabel: string;
  /** How long a read may be before the row is stale, in words. */
  staleAfterLabel: string;
  status: InputFreshnessStatus;
  statusLabel: string;
  /** One sentence on why the status is what it is. */
  statusDetail: string;
  /** How far the last read is through its window, 0..1+; null where there is no window. */
  windowUsed: number | null;
};

type InputFreshnessModel = {
  rows: InputFreshnessRow[];
  /** When the refresh last wrote the model, if there is one. */
  modelAsOf: string | null;
  counts: Record<InputFreshnessStatus, number>;
  /** The rows that need attention: stale, behind or missing. */
  flagged: InputFreshnessRow[];
  /** The page's answer to "is every input current?", one sentence. */
  summary: string;
};

/* What a series is and does. The names are the ones the brief prints for them. */
type SeriesSpec = {
  name: string;
  group: string;
  role: InputRole;
  publishes: string;
  /** Days behind today the newest observation may be before the source counts as behind. */
  observationLagDays: number;
  unit: "%" | "index" | "x" | "bps";
};

/**
 * How far behind each source normally runs. Daily rates post the previous business day's
 * close, so a long weekend with a holiday puts them four days back; the Chicago Fed index
 * is weekly with the week's Friday as its date and posts the next Wednesday; CPI and
 * unemployment are monthly, dated the first of the month and published about six weeks on.
 */
const OBSERVATION_LAG_DAYS = { daily: 5, weekly: 14, monthly: 75 } as const;

const SIGNAL_SPECS: Record<SignalKey, SeriesSpec> = {
  TREASURY_1M: {
    name: "One-month Treasury bill",
    group: "Rates",
    role: "fundingPressure",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  TREASURY_3M: {
    name: "Three-month Treasury bill",
    group: "Rates",
    role: "backup",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  TREASURY_2Y: {
    name: "Two-year Treasury yield",
    group: "Rates",
    role: "both",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  TREASURY_10Y: {
    name: "Ten-year Treasury yield",
    group: "Rates",
    role: "both",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  CHICAGO_FCI: {
    name: "Chicago Fed financial conditions index",
    group: "Market stress",
    role: "fundingPressure",
    publishes: "Weekly",
    observationLagDays: OBSERVATION_LAG_DAYS.weekly,
    unit: "index",
  },
  VIX_INDEX: {
    name: "Stock market volatility (VIX)",
    group: "Market stress",
    role: "riskAppetite",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "index",
  },
  HY_CREDIT_SPREAD: {
    name: "Extra interest on riskier company bonds",
    group: "Market stress",
    role: "notCounted",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  BBB_CREDIT_SPREAD: {
    name: "Extra interest on mid-grade company bonds",
    group: "Market stress",
    role: "context",
    publishes: "Every business day",
    observationLagDays: OBSERVATION_LAG_DAYS.daily,
    unit: "%",
  },
  CPI_YOY: {
    name: "Consumer price inflation, past 12 months",
    group: "Inflation",
    role: "context",
    publishes: "Monthly",
    observationLagDays: OBSERVATION_LAG_DAYS.monthly,
    unit: "%",
  },
  UNEMPLOYMENT_RATE: {
    name: "Unemployment rate",
    group: "Labor",
    role: "context",
    publishes: "Monthly",
    observationLagDays: OBSERVATION_LAG_DAYS.monthly,
    unit: "%",
  },
};

/** The rows' order: rates, market stress, inflation, labor, then the curated six. */
export const SIGNAL_ROW_ORDER: readonly SignalKey[] = [
  "TREASURY_1M",
  "TREASURY_3M",
  "TREASURY_2Y",
  "TREASURY_10Y",
  "CHICAGO_FCI",
  "VIX_INDEX",
  "HY_CREDIT_SPREAD",
  "BBB_CREDIT_SPREAD",
  "CPI_YOY",
  "UNEMPLOYMENT_RATE",
];

/** The macro series the model carries, by their macro id. */
const MACRO_SIGNAL_KEYS: Partial<Record<MacroSeriesId, SignalKey>> = {
  CHICAGO_FCI: "CHICAGO_FCI",
  VIX_INDEX: "VIX_INDEX",
  HY_CREDIT_SPREAD: "HY_CREDIT_SPREAD",
  BBB_CREDIT_SPREAD: "BBB_CREDIT_SPREAD",
  CPI_YOY: "CPI_YOY",
  UNEMPLOYMENT_RATE: "UNEMPLOYMENT_RATE",
};

/** The curated series and what the brief does with each. */
const CURATED_ROLES: Partial<Record<MacroSeriesId, InputRole>> = {
  VC_FUNDING_VELOCITY: "notCounted",
  TECH_LAYOFF_TREND: "notCounted",
  SAAS_VALUATION_MULTIPLE: "context",
  EARNINGS_REVISION_INDEX: "context",
  AI_COMPUTE_COST_TREND: "context",
  REGULATORY_RISK_TRACKER: "context",
};

/** The curated snapshot's window, as `/trust`'s source board gives it ("Startup and private markets", 45 days). */
export const CURATED_STALE_AFTER_DAYS = 45;

/* Just what this reads from the materialized model, which reaches pages untyped. */
const MaterializedSignalsSchema = z.object({
  asOf: z.string().optional(),
  signals: z
    .record(
      z.string(),
      z
        .object({
          snapshot: z.object({
            value: z.number().nullable(),
            source: z.object({ label: z.string(), url: z.string().optional(), seriesId: z.string().optional() }),
            observedAt: z.string(),
            ingestedAt: z.string(),
            quality: z.string().optional(),
          }),
          staleness: z.object({ status: z.string(), ageMs: z.number(), staleAfterMs: z.number() }).optional(),
        })
        .optional(),
    )
    .optional(),
});

type MaterializedSignals = z.infer<typeof MaterializedSignalsSchema>;

const parseMaterializedSignals = (value: unknown): MaterializedSignals | null => {
  const parsed = MaterializedSignalsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

const formatValue = (value: number | null | undefined, unit: SeriesSpec["unit"]) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (unit === "%") return `${value.toFixed(2)}%`;
  if (unit === "x") return `${value.toFixed(1)}x`;
  if (unit === "bps") return `${Math.round(value)} basis points`;
  return value.toFixed(2);
};

const daysBetween = (fromIso: string, now: Date) => {
  const from = Date.parse(fromIso.length === 10 ? `${fromIso}T00:00:00.000Z` : fromIso);
  return Number.isNaN(from) ? null : Math.floor((now.getTime() - from) / DAY_MS);
};

const describeWindow = (ms: number) => (ms >= 2 * DAY_MS ? `${Math.round(ms / DAY_MS)} days` : `${Math.round(ms / HOUR_MS)} hours`);
/* The same span as an adjective: "26-hour window". */
const windowAdjective = (ms: number) => (ms >= 2 * DAY_MS ? `${Math.round(ms / DAY_MS)}-day` : `${Math.round(ms / HOUR_MS)}-hour`);

const STATUS_LABELS: Record<InputFreshnessStatus, string> = {
  current: "Current",
  stale: "Stale",
  behind: "Source behind",
  bundled: "Bundled copy",
  missing: "No reading",
};

type JudgeArgs = {
  observedDate: string | null;
  readAt: string | null;
  staleAfterMs: number;
  observationLagDays: number;
  origin: InputOrigin;
  now: Date;
};

const judge = ({ observedDate, readAt, staleAfterMs, observationLagDays, origin, now }: JudgeArgs) => {
  if (origin === "missing" || !readAt) {
    return { status: "missing" as const, detail: "The site has no reading of this series.", windowUsed: null };
  }
  const readAgeMs = Math.max(0, now.getTime() - Date.parse(readAt));
  const windowUsed = Number.isFinite(readAgeMs) ? readAgeMs / staleAfterMs : null;
  const window = describeWindow(staleAfterMs);
  const windowWord = windowAdjective(staleAfterMs);
  if (origin === "bundled") {
    return {
      status: "bundled" as const,
      detail: `The live read did not answer, so the brief uses the copy shipped with the site, read ${formatDateUTC(readAt)}.`,
      windowUsed,
    };
  }
  if (readAgeMs > staleAfterMs) {
    return {
      status: "stale" as const,
      detail:
        origin === "curated"
          ? `This snapshot is updated by hand, last on ${formatDateUTC(readAt)}, and is more than ${window} old.`
          : `The site last read this on ${formatTimestampUTC(readAt)}; it should read it at least every ${window}.`,
      windowUsed,
    };
  }
  const observedAgeDays = observedDate ? daysBetween(observedDate, now) : null;
  if (origin === "live" && observedAgeDays !== null && observedAgeDays > observationLagDays) {
    return {
      status: "behind" as const,
      detail: `Read on time, but the source's newest figure is from ${formatDateUTC(observedDate as string)}, ${observedAgeDays} days ago.`,
      windowUsed,
    };
  }
  return {
    status: "current" as const,
    detail: origin === "curated" ? `Updated by hand inside its ${windowWord} window.` : `Read inside its ${windowWord} window.`,
    windowUsed,
  };
};

type BuildArgs = {
  treasury: TreasuryData;
  macroSeries: readonly MacroSeriesReading[];
  materializedSignals: unknown;
  now: Date;
};

const signalRow = (
  key: SignalKey,
  model: MaterializedSignals | null,
  fallback: { value: number | null; observedDate: string | null; readAt: string | null; isLive: boolean; sourceLabel: string; sourceUrl: string | null },
  now: Date,
): InputFreshnessRow => {
  const spec = SIGNAL_SPECS[key];
  const entry = model?.signals?.[key];
  const staleAfterMs = entry?.staleness?.staleAfterMs ?? SIGNAL_CADENCE[key].staleAfterMs;
  const fromModel = entry ? entry.snapshot : null;
  const value = fromModel ? fromModel.value : fallback.value;
  const observedDate = fromModel ? fromModel.observedAt.slice(0, 10) : fallback.observedDate;
  const readAt = fromModel ? fromModel.ingestedAt : fallback.readAt;
  const origin: InputOrigin =
    value === null && !readAt ? "missing" : fromModel ? (fromModel.quality === "fallback" ? "bundled" : "live") : fallback.isLive ? "live" : readAt ? "bundled" : "missing";
  const seriesId = fromModel?.source.seriesId ?? null;
  const sourceUrl = fromModel?.source.url ?? fallback.sourceUrl ?? (seriesId ? `https://fred.stlouisfed.org/series/${seriesId}` : null);
  const verdict = judge({ observedDate, readAt, staleAfterMs, observationLagDays: spec.observationLagDays, origin, now });
  return {
    key,
    name: spec.name,
    group: spec.group,
    role: spec.role,
    roleLabel: INPUT_ROLE_LABELS[spec.role],
    valueLabel: formatValue(value, spec.unit),
    observedDate,
    observedLabel: observedDate ? formatDateUTC(observedDate) : null,
    readAt,
    readAtLabel: readAt ? formatTimestampUTC(readAt) : null,
    readAgeLabel: readAt ? formatAgeSpan(readAt, now) : null,
    origin,
    originLabel: INPUT_ORIGIN_LABELS[origin],
    sourceLabel: fromModel?.source.label ?? fallback.sourceLabel,
    sourceUrl,
    seriesId,
    publishesLabel: spec.publishes,
    staleAfterLabel: describeWindow(staleAfterMs),
    status: verdict.status,
    statusLabel: STATUS_LABELS[verdict.status],
    statusDetail: verdict.detail,
    windowUsed: verdict.windowUsed,
  };
};

const TREASURY_YIELD: Partial<Record<SignalKey, keyof TreasuryData["yields"]>> = {
  TREASURY_1M: "oneMonth",
  TREASURY_3M: "threeMonth",
  TREASURY_2Y: "twoYear",
  TREASURY_10Y: "tenYear",
};

const curatedRow = (reading: MacroSeriesReading, role: InputRole, now: Date): InputFreshnessRow => {
  const staleAfterMs = CURATED_STALE_AFTER_DAYS * DAY_MS;
  const readAt = reading.fetched_at ?? null;
  const origin: InputOrigin = reading.value === null && !readAt ? "missing" : "curated";
  const verdict = judge({
    observedDate: reading.record_date ?? null,
    readAt,
    staleAfterMs,
    observationLagDays: Number.POSITIVE_INFINITY,
    origin,
    now,
  });
  return {
    key: reading.id,
    name: reading.label,
    group: "Startup and private markets",
    role,
    roleLabel: INPUT_ROLE_LABELS[role],
    valueLabel: formatValue(reading.value, reading.unit === "bps" ? "bps" : reading.unit),
    observedDate: reading.record_date ?? null,
    observedLabel: reading.record_date ? formatDateUTC(reading.record_date) : null,
    readAt,
    readAtLabel: readAt ? formatTimestampUTC(readAt) : null,
    readAgeLabel: readAt ? formatAgeSpan(readAt, now) : null,
    origin,
    originLabel: INPUT_ORIGIN_LABELS[origin],
    sourceLabel: reading.sourceLabel || reading.label,
    sourceUrl: reading.sourceUrl || null,
    seriesId: null,
    publishesLabel: "Updated by hand",
    staleAfterLabel: describeWindow(staleAfterMs),
    status: verdict.status,
    statusLabel: STATUS_LABELS[verdict.status],
    statusDetail: verdict.detail,
    windowUsed: verdict.windowUsed,
  };
};

const pluralRows = (count: number) => (count === 1 ? "1 input" : `${count} inputs`);

const summarize = (rows: readonly InputFreshnessRow[], counts: Record<InputFreshnessStatus, number>) => {
  const flagged = counts.stale + counts.behind + counts.missing;
  if (flagged === 0 && counts.bundled === 0) return `All ${rows.length} inputs are current.`;
  const parts: string[] = [];
  if (counts.stale > 0) parts.push(`${pluralRows(counts.stale)} stale`);
  if (counts.behind > 0) parts.push(`${pluralRows(counts.behind)} with the source behind`);
  if (counts.missing > 0) parts.push(`${pluralRows(counts.missing)} with no reading`);
  if (counts.bundled > 0) parts.push(`${pluralRows(counts.bundled)} on the bundled copy`);
  const scoring = rows.filter(
    (row) => row.status !== "current" && (row.role === "fundingPressure" || row.role === "riskAppetite" || row.role === "both"),
  ).length;
  const scoringClause =
    scoring === 0
      ? "none of them counts in the scores"
      : scoring === 1
        ? "1 of them counts in the scores"
        : `${scoring} of them count in the scores`;
  return `${rows.length - flagged - counts.bundled} of ${rows.length} inputs are current; ${parts.join(", ")}, and ${scoringClause}.`;
};

export const buildInputFreshness = ({ treasury, macroSeries, materializedSignals, now }: BuildArgs): InputFreshnessModel => {
  const model = parseMaterializedSignals(materializedSignals);
  const byId = new Map(macroSeries.map((reading) => [reading.id, reading]));
  const macroKeyById = new Map(Object.entries(MACRO_SIGNAL_KEYS).map(([id, key]) => [key, id as MacroSeriesId]));

  const rows: InputFreshnessRow[] = SIGNAL_ROW_ORDER.map((key) => {
    const yieldKey = TREASURY_YIELD[key];
    if (yieldKey) {
      const seriesId = { TREASURY_1M: "DGS1MO", TREASURY_3M: "DGS3MO", TREASURY_2Y: "DGS2", TREASURY_10Y: "DGS10" }[
        key as "TREASURY_1M"
      ];
      return signalRow(
        key,
        model,
        {
          value: treasury.yields[yieldKey] ?? null,
          observedDate: treasury.record_date ?? null,
          readAt: treasury.fetched_at ?? null,
          isLive: Boolean(treasury.isLive),
          sourceLabel: !treasury.source || /^https?:|^FRED$/i.test(treasury.source) ? "FRED" : treasury.source,
          sourceUrl: seriesId ? `https://fred.stlouisfed.org/series/${seriesId}` : null,
        },
        now,
      );
    }
    const reading = byId.get(macroKeyById.get(key) as MacroSeriesId);
    return signalRow(
      key,
      model,
      {
        value: reading?.value ?? null,
        observedDate: reading?.record_date ?? null,
        readAt: reading?.fetched_at ?? null,
        isLive: Boolean(reading?.isLive),
        sourceLabel: reading?.sourceLabel ?? "FRED",
        sourceUrl: reading?.sourceUrl ?? null,
      },
      now,
    );
  });

  for (const reading of macroSeries) {
    const role = CURATED_ROLES[reading.id];
    if (role) rows.push(curatedRow(reading, role, now));
  }

  const counts: Record<InputFreshnessStatus, number> = { current: 0, stale: 0, behind: 0, bundled: 0, missing: 0 };
  for (const row of rows) counts[row.status] += 1;

  return {
    rows,
    modelAsOf: model?.asOf ?? null,
    counts,
    flagged: rows.filter((row) => row.status === "stale" || row.status === "behind" || row.status === "missing"),
    summary: summarize(rows, counts),
  };
};
