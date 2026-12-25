import { formatAgeSpan, formatTimestampUTC } from "../../formatters";
import { SIGNAL_CADENCE } from "../../ingestion/cadence";
import { RECORD_BASIS_MARKET_INPUTS } from "../../regimeEngineDiagnostics";
import type { MacroSeriesId, MacroSeriesReading, TreasuryData } from "../../types";

export type SourceFreshnessStatus = "fresh" | "stale" | "unknown";
type SourceModeStatus = "live" | "snapshot" | "fallback";

export type SourceHealthRow = {
  sourceName: string;
  cadenceLabel: string;
  freshnessStatus: SourceFreshnessStatus;
  freshnessSlaHours: number;
  lastSuccessfulFetchAt: string | null;
  /** Coarse age of lastSuccessfulFetchAt, stamped at build time so no consumer needs a clock. */
  ageLabel: string | null;
  activeFallbackReason: string | null;
  mode: SourceModeStatus;
  /** Whether this source is meant to answer live. False only for a curated snapshot by design. */
  expectsLive: boolean;
};

type SourceHealthCoverageSummary = {
  liveCount: number;
  cachedCount: number;
  missingCount: number;
  totalCount: number;
  inputsComplete: boolean;
};

export const summarizeSourceHealthCoverage = (rows: SourceHealthRow[]): SourceHealthCoverageSummary => {
  const summary: SourceHealthCoverageSummary = {
    liveCount: 0,
    cachedCount: 0,
    missingCount: 0,
    totalCount: rows.length,
    inputsComplete: true,
  };

  for (const row of rows) {
    const hasUsableFetch = Boolean(row.lastSuccessfulFetchAt) && row.freshnessStatus !== "unknown";

    if (!hasUsableFetch) {
      summary.missingCount += 1;
      continue;
    }

    if (row.mode === "live") {
      summary.liveCount += 1;
      continue;
    }

    summary.cachedCount += 1;
  }

  summary.inputsComplete = summary.missingCount === 0;

  return summary;
};

type SourceGroupDefinition = {
  sourceName: string;
  cadenceLabel: string;
  freshnessSlaHours: number;
  ids: MacroSeriesId[];
  supportsLive: boolean;
  useBusinessDays?: boolean;
};

/*
 * The Treasury row is the reading readers are served: the stored OperatingSnapshot, which only
 * the scheduled cron writes (02:00 UTC daily). The coordinator's hourly alarm refreshes the
 * materialized model behind it, but nothing republishes the snapshot from that, so this row can
 * be no fresher than the last cron run. A 6h window here read every healthy afternoon as stale.
 * Whether the hourly alarm is still refreshing is a separate check: /api/health's
 * `ingestModel`, against INGEST_MODEL_STALE_AFTER_MS.
 *
 * Measured in calendar hours, not business hours: the cron runs every day, weekends included.
 * Counting business hours, a Friday 02:01 fetch was still "fresh" at Monday 03:00 with the
 * Saturday, Sunday and Monday runs all missed.
 */
const TREASURY_SOURCE_SLA_HOURS = SIGNAL_CADENCE.TREASURY_10Y.staleAfterMs / 3_600_000;
const MARKET_SOURCE_SLA_HOURS = 24;
const MONTHLY_RELEASE_SLA_HOURS = 45 * 24;
const CURATED_SNAPSHOT_SLA_HOURS = 45 * 24;

const macroSourceGroups: SourceGroupDefinition[] = [
  {
    sourceName: "Market stress",
    cadenceLabel: "Intraday market",
    freshnessSlaHours: MARKET_SOURCE_SLA_HOURS,
    ids: ["BBB_CREDIT_SPREAD", "HY_CREDIT_SPREAD", "CHICAGO_FCI", "VIX_INDEX"],
    supportsLive: true,
    useBusinessDays: true,
  },
  {
    sourceName: "Inflation",
    cadenceLabel: "Monthly release",
    freshnessSlaHours: MONTHLY_RELEASE_SLA_HOURS,
    ids: ["CPI_YOY"],
    supportsLive: true,
  },
  {
    sourceName: "Labor",
    cadenceLabel: "Monthly release",
    freshnessSlaHours: MONTHLY_RELEASE_SLA_HOURS,
    ids: ["UNEMPLOYMENT_RATE"],
    supportsLive: true,
  },
  {
    sourceName: "Startup/private markets",
    cadenceLabel: "Curated snapshot",
    freshnessSlaHours: CURATED_SNAPSHOT_SLA_HOURS,
    ids: [
      "VC_FUNDING_VELOCITY",
      "TECH_LAYOFF_TREND",
      "SAAS_VALUATION_MULTIPLE",
      "EARNINGS_REVISION_INDEX",
      "AI_COMPUTE_COST_TREND",
      "REGULATORY_RISK_TRACKER",
    ],
    supportsLive: false,
  },
];

/**
 * The fetch-backed macro series a reading carries from the bundled snapshot instead of a live
 * read. The curated snapshot series are never listed, since they are not meant to be live.
 * Labels, so a refusal can name them.
 *
 * `loadMacroSeries` keeps the snapshot value for any series whose fetch failed, and the engine
 * scores it like any other input, so a reading with a live Treasury can still carry stale macro
 * inputs into its scores. Anything that publishes or records a reading asks this as well as
 * whether the Treasury is live.
 */
export const listCachedLiveMacroSeries = (
  macroSeries: readonly Pick<MacroSeriesReading, "id" | "label" | "isLive">[],
): string[] => {
  const fetchBacked = new Set(macroSourceGroups.filter((group) => group.supportsLive).flatMap((group) => group.ids));
  return macroSeries.filter((series) => fetchBacked.has(series.id) && !series.isLive).map((series) => series.label);
};

/* Weekdays and midnights in UTC, as on Workers: local-time methods made a
   source's freshness depend on the timezone of the machine running it. */
const getBusinessDayElapsedHours = (timestamp: string, now: Date): number => {
  const then = Date.parse(timestamp);
  if (Number.isNaN(then)) return Infinity;

  let elapsed = 0;
  const cursor = new Date(then);

  while (cursor < now) {
    const dayOfWeek = cursor.getUTCDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      const endOfDay = new Date(cursor);
      endOfDay.setUTCHours(23, 59, 59, 999);
      const sliceEnd = endOfDay < now ? endOfDay : now;
      elapsed += (sliceEnd.getTime() - cursor.getTime()) / 3_600_000;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    cursor.setUTCHours(0, 0, 0, 0);
  }

  return elapsed;
};

const classifyFreshness = (
  lastSuccessfulFetchAt: string | null | undefined,
  freshnessSlaHours: number,
  now: Date,
  useBusinessDays = false,
): SourceFreshnessStatus => {
  if (!lastSuccessfulFetchAt) {
    return "unknown";
  }

  const timestamp = Date.parse(lastSuccessfulFetchAt);
  if (Number.isNaN(timestamp)) {
    return "unknown";
  }

  const elapsedHours = useBusinessDays
    ? getBusinessDayElapsedHours(lastSuccessfulFetchAt, now)
    : (now.getTime() - timestamp) / 3_600_000;

  return elapsedHours > freshnessSlaHours ? "stale" : "fresh";
};

export const getLatestParseableTimestamp = (timestamps: Array<string | null | undefined>): string | null => {
  let latestTimestamp: string | null = null;
  let latestEpoch = Number.NEGATIVE_INFINITY;

  for (const timestamp of timestamps) {
    if (typeof timestamp !== "string") {
      continue;
    }

    const parsedTimestamp = Date.parse(timestamp);
    if (Number.isNaN(parsedTimestamp) || parsedTimestamp <= latestEpoch) {
      continue;
    }

    latestEpoch = parsedTimestamp;
    latestTimestamp = timestamp;
  }

  return latestTimestamp;
};

const buildLiveGroupFallbackReason = ({
  group,
  relevantSeries,
  macroStatusLabel,
}: {
  group: SourceGroupDefinition;
  relevantSeries: MacroSeriesReading[];
  macroStatusLabel?: string;
}) => {
  if (relevantSeries.length === 0) {
    return macroStatusLabel && /fallback|unavailable/i.test(macroStatusLabel)
      ? `We couldn't get live data for ${group.sourceName}.`
      : `We couldn't load any data for ${group.sourceName} this time.`;
  }

  const liveSeriesCount = relevantSeries.filter((series) => series.isLive).length;
  if (liveSeriesCount === relevantSeries.length && relevantSeries.length === group.ids.length) {
    return null;
  }

  /*
   * Name the series that are not live, rather than only the group.
   *
   * A live group is all-or-nothing: `hasCompleteLiveCoverage` needs every id, so one cached
   * series presents "Market stress" as a wholly failed source while three of its four reads
   * are fine. The mode is right -- a composite of partly stale inputs is not a live reading --
   * but "is mixing live and cached values" told an operator that something was wrong without
   * telling them what, which is the whole question when a source degrades in production and
   * the box serving it cannot be reached to look.
   */
  const staleLabels = relevantSeries.filter((series) => !series.isLive).map((series) => series.label);
  const missingIds = group.ids.filter((id) => !relevantSeries.some((series) => series.id === id));
  const detail = [
    staleLabels.length > 0 ? `saved: ${staleLabels.join(", ")}` : null,
    missingIds.length > 0 ? `not loaded: ${missingIds.join(", ")}` : null,
  ]
    .filter((part): part is string => part !== null)
    .join("; ");

  if (liveSeriesCount > 0) {
    return `Some of the ${group.sourceName} data is live and some isn't (${detail}).`;
  }

  return detail
    ? `We're using saved data for ${group.sourceName} (${detail}).`
    : `We're using saved data for ${group.sourceName}.`;
};

const buildGroupedRow = ({
  group,
  macroSeries,
  macroStatusLabel,
  now,
}: {
  group: SourceGroupDefinition;
  macroSeries: MacroSeriesReading[];
  macroStatusLabel?: string;
  now: Date;
}): SourceHealthRow => {
  const relevantSeries = macroSeries.filter((series) => group.ids.includes(series.id));
  const lastSuccessfulFetchAt = getLatestParseableTimestamp(relevantSeries.map((series) => series.fetched_at));
  const liveSeriesCount = relevantSeries.filter((series) => series.isLive).length;
  const hasCompleteLiveCoverage =
    group.supportsLive &&
    relevantSeries.length === group.ids.length &&
    liveSeriesCount === group.ids.length;
  const mode: SourceModeStatus = group.supportsLive
    ? hasCompleteLiveCoverage
      ? "live"
      : "fallback"
    : liveSeriesCount > 0
      ? "live"
      : "snapshot";

  return {
    sourceName: group.sourceName,
    cadenceLabel: group.cadenceLabel,
    freshnessStatus: classifyFreshness(lastSuccessfulFetchAt, group.freshnessSlaHours, now, group.useBusinessDays),
    freshnessSlaHours: group.freshnessSlaHours,
    lastSuccessfulFetchAt,
    ageLabel: formatAgeSpan(lastSuccessfulFetchAt, now),
    activeFallbackReason: group.supportsLive
      ? buildLiveGroupFallbackReason({ group, relevantSeries, macroStatusLabel })
      : null,
    mode,
    expectsLive: group.supportsLive,
  };
};

/** Non-live sources in the shape the report shell and trust surfaces render. One builder, so every page counts the same rows. */
/*
 * Degraded means "not what this source is supposed to be right now". A live
 * source answering from a fallback is degraded; so is any source past its own
 * freshness window. A source that is a curated snapshot *by design*
 * ("Startup/private markets", `supportsLive: false`) and is inside its window
 * is exactly what it is supposed to be.
 *
 * This used to count every row that was not live, and that one curated group
 * is never live, so every page on every visit reported "Some sources saved" in
 * warning amber and told the reader to "hold anything you can't undo until
 * every source is current" — a condition that can never be met — while /trust,
 * reading the same read, said no warning was active and it was fine to act. A
 * warning that is always on is one a reader learns to skip, including on the
 * week it is true, and it was the first thing a new visitor was told about the
 * data.
 */
const isDegradedSource = (row: SourceHealthRow) =>
  row.freshnessStatus !== "fresh" || (row.expectsLive && row.mode !== "live");

/** Why a live source is degraded, in the order `sourceBoardState` checks: age and absence first. */
const degradedLiveState = (row: SourceHealthRow) =>
  row.freshnessStatus === "stale" ? "stale" : row.freshnessStatus === "unknown" ? "unconfirmed" : "cached";

/**
 * The sources that are meant to answer live and are not doing so: what a monitor should be
 * told. The test is `isDegradedSource`, the one `/trust` counts, so the health check cannot
 * say "ok" about a feed the trust page calls degraded: past its window (`stale`), with no
 * fetch on record (`unconfirmed`), or answering from a fallback inside its window (`cached`).
 * A curated snapshot is current by design and never listed. On 2026-10-13 /trust printed
 * "Treasury · Stale · 14h old" while /api/health said "ok" — the health check asked only
 * whether a report loaded, and a report built from stale inputs loads.
 */
export const listDegradedLiveSources = (rows: readonly SourceHealthRow[]) =>
  rows
    .filter((row) => row.expectsLive && isDegradedSource(row))
    .map((row) => ({
      source: row.sourceName,
      state: degradedLiveState(row),
      age: row.ageLabel,
      lastSuccessfulFetchAt: row.lastSuccessfulFetchAt,
    }));

/**
 * `/api/health`'s `dependencies.dataFreshness`. Freshness is judged from a report; when none
 * loaded there is nothing to judge, and "ok" beside a failed probe would report a freshness
 * success nobody measured.
 */
export const judgeDataFreshness = (
  reportLoaded: boolean,
  degradedSources: ReturnType<typeof listDegradedLiveSources>,
) => (!reportLoaded ? "unknown" : degradedSources.some((source) => source.state === "stale") ? "stale" : "ok");

/**
 * Whether the scores leave a source out altogether: the hand-updated startup figures, while none
 * of them is on the record basis. Read from the engine's own list, so the sentence that says so
 * goes away the day one of them starts to count. Inflation and labor are not here: they don't
 * move a score, but the policy layer reads them and can hold the guidance on them.
 */
const isLeftOutOfScores = (row: Pick<SourceHealthRow, "sourceName">) => {
  const group = macroSourceGroups.find((candidate) => candidate.sourceName === row.sourceName);
  return Boolean(group && !group.supportsLive && group.ids.every((id) => !RECORD_BASIS_MARKET_INPUTS.includes(id)));
};

/* Each source as a sentence says it. The board's own name is a row label: "Startup/private markets is stale" is not something anyone says. */
const SPOKEN_SOURCE: Record<string, string> = {
  Treasury: "Treasury rate",
  "Market stress": "market stress",
  Inflation: "inflation",
  Labor: "labor",
  "Startup/private markets": "startup market",
};
const spokenSource = (sourceName: string) => SPOKEN_SOURCE[sourceName] ?? sourceName;

const SPOKEN_AGE_UNIT: Record<string, string> = { s: "second", m: "minute", h: "hour", d: "day", mo: "month" };

/** "3mo" as "3 months". */
const spokenAge = (age: string) => {
  const [, count, unit] = /^(\d+)(mo|[smhd])$/.exec(age) ?? [];
  return count && unit ? `${count} ${SPOKEN_AGE_UNIT[unit]}${count === "1" ? "" : "s"}` : age;
};

type BehindState = "outOfDate" | "savedCopy" | "unconfirmed";
const behindState = (stateLabel: string): BehindState =>
  stateLabel === "Cached copy" ? "savedCopy" : stateLabel === "Not confirmed" ? "unconfirmed" : "outOfDate";
const BEHIND_WORDS: Record<BehindState, string> = {
  outOfDate: "is out of date",
  savedCopy: "is a saved copy",
  unconfirmed: "has no update on record",
};

const joinWords = (words: string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/**
 * The sources that are behind, and whether the scores use them: "The startup market data is
 * out of date (3 months old), but the scores don't use it." Null when none is behind.
 * One sentence for `/signals`, the runway planner, `/brief.md` and the agent state: until
 * 2026-12-24 the runway planner and `/brief.md` said every source was live in a week `/signals`
 * named one three months old, because neither was handed the count.
 */
export const describeSourcesBehind = (
  rows: readonly Pick<SourceBoardRow, "sourceName" | "stateLabel" | "asIntended" | "usedInScores">[],
): string | null => {
  const behind = rows.filter((row) => !row.asIntended);
  if (behind.length === 0) return null;
  const names = (sources: typeof behind) => `the ${joinWords(sources.map((row) => spokenSource(row.sourceName)))} data`;
  /* An age is said for one source. For several, the board on /signals has each one's. */
  const age = behind.length === 1 ? /^Stale · (\S+) old$/.exec(behind[0]?.stateLabel ?? "")?.[1] : undefined;
  const states = [...new Set(behind.map((row) => behindState(row.stateLabel)))];
  const detail = states
    .map((state) => `${names(behind.filter((row) => behindState(row.stateLabel) === state))} ${BEHIND_WORDS[state]}`)
    .map((clause) => `${clause.charAt(0).toUpperCase()}${clause.slice(1)}`)
    .join(". ")
    + (age ? ` (${spokenAge(age)} old)` : "");
  const unused = behind.filter((row) => !row.usedInScores);
  if (unused.length === 0) return `${detail}.`;
  if (unused.length === behind.length) return `${detail}, but the scores don't use it.`;
  return `${detail}. The scores don't use ${names(unused)}.`;
};

/** What a page or an answer needs to state the sources' status: how many are behind, which, and whether the guidance rests on one. */
export type SourcesBehind = { count: number; detail: string | null; affectsGuidance: boolean };

export const summarizeSourcesBehind = (rows: SourceHealthRow[]): SourcesBehind => {
  const board = buildSourceBoardRows(rows);
  const behind = board.filter((row) => !row.asIntended);
  return { count: behind.length, detail: describeSourcesBehind(board), affectsGuidance: behind.some((row) => row.usedInScores) };
};

export const buildDegradedSourceRows = (rows: SourceHealthRow[]) =>
  rows
    .filter(isDegradedSource)
    .map((row) => ({
      sourceName: row.sourceName,
      modeLabel: formatSourceModeLabel(row.mode),
      freshnessStatus: formatSourceFreshnessLabel(row),
    }));

/** One row of the `/trust` source board: what a reader checks about a source at a glance. */
export type SourceBoardRow = {
  sourceName: string;
  cadenceLabel: string;
  /** "Live", "Current", "Cached copy", "Stale · 9d old" or "Not confirmed". */
  stateLabel: string;
  /** Answering live and inside its window. */
  live: boolean;
  /** What the source is meant to be right now: the test the trust strip counts. A curated source inside its window is as intended without being live. */
  asIntended: boolean;
  /** False only for a source that is left out of the scores altogether (`isLeftOutOfScores`), so a page can say so. */
  usedInScores: boolean;
  /** When it last answered, in UTC, or the absence in words. */
  updatedLabel: string;
  /**
   * How much of its update window has passed since it last answered: 0 just after an
   * update, 1 at the edge of the window, above 1 when overdue. Null with no update on
   * record. The board draws it as a bar beside the date (2026-11-10), so a reader sees
   * how current a source is without holding its cadence against a timestamp.
   */
  windowUsed: number | null;
};

/*
 * The state word, in the strip's vocabulary ("All sources live", "Partly
 * cached"), so a reader who sees "Some sources saved" under the h1 finds the cached
 * row by the same word. Age and absence come first: a live source that has not
 * answered inside its window is stale before it is anything else.
 */
const sourceBoardState = (row: SourceHealthRow): string => {
  if (row.freshnessStatus === "unknown") return "Not confirmed";
  if (row.freshnessStatus === "stale") return row.ageLabel ? `Stale · ${row.ageLabel} old` : "Stale";
  if (row.mode === "live") return "Live";
  return row.expectsLive ? "Cached copy" : "Current";
};

/**
 * The board `/trust` draws open under the score derivation: every source, how
 * often it updates, when it last answered and whether it answered live. The
 * degraded rows above are the subset the strip counts; this is the whole set,
 * so a healthy week shows what "All sources live" was judged from.
 */
export const buildSourceBoardRows = (rows: SourceHealthRow[], now: Date = new Date()): SourceBoardRow[] =>
  rows.map((row) => ({
    sourceName: row.sourceName,
    cadenceLabel: row.cadenceLabel,
    stateLabel: sourceBoardState(row),
    live: row.mode === "live" && row.freshnessStatus === "fresh",
    asIntended: !isDegradedSource(row),
    usedInScores: !isLeftOutOfScores(row),
    updatedLabel: row.lastSuccessfulFetchAt
      ? `Updated ${formatTimestampUTC(row.lastSuccessfulFetchAt)}`
      : "No update recorded",
    windowUsed: windowUsedSince(row, now),
  }));

/*
 * Held to the state word, which is the verdict: a source the word calls fresh never draws
 * past its window, and a stale one always does. The two can disagree otherwise, because
 * the word counts business days for the weekday-only series (a Monday-morning labor read
 * is 60 hours old and on time) and was judged a moment earlier than this.
 */
const windowUsedSince = (row: SourceHealthRow, now: Date): number | null => {
  if (!row.lastSuccessfulFetchAt || row.freshnessStatus === "unknown" || !(row.freshnessSlaHours > 0)) return null;
  const at = Date.parse(row.lastSuccessfulFetchAt);
  if (!Number.isFinite(at)) return null;
  const used = Math.max(0, (now.getTime() - at) / (row.freshnessSlaHours * 60 * 60 * 1000));
  return row.freshnessStatus === "stale" ? Math.max(used, 1) : Math.min(used, FRESH_WINDOW_CAP);
};

/* A fresh source's bar stops short of the end, so "full" only ever means overdue. */
const FRESH_WINDOW_CAP = 0.95;

export const formatSourceModeLabel = (mode: SourceModeStatus) => {
  if (mode === "live") return "Live";
  if (mode === "snapshot") return "Snapshot-backed";
  return "Fallback";
};

export const formatSourceFreshnessLabel = (row: SourceHealthRow) => {
  if (row.freshnessStatus === "unknown") {
    return `Unknown · ${row.cadenceLabel}`;
  }

  if (row.freshnessStatus === "fresh" && row.mode === "snapshot") {
    return `Current · ${row.cadenceLabel}`;
  }

  if (row.freshnessStatus === "stale") {
    // Say how stale. "Stale · Curated snapshot" reads the same whether a source is a day past
    // its SLA or seven months past it, and those are not the same decision.
    return row.ageLabel ? `Stale ${row.ageLabel} · ${row.cadenceLabel}` : `Stale · ${row.cadenceLabel}`;
  }

  return `Fresh · ${row.cadenceLabel}`;
};

export const buildSourceHealthRows = ({
  treasury,
  macroSeries,
  macroStatusLabel,
  now = new Date(),
}: {
  treasury: TreasuryData;
  macroSeries: MacroSeriesReading[];
  macroStatusLabel?: string;
  now?: Date;
}): SourceHealthRow[] => {
  const treasuryFallbackReason = treasury.fallback_reason ?? null;
  const treasuryLastSuccessfulFetchAt = treasury.fetched_at ?? null;

  return [
    {
      sourceName: "Treasury",
      cadenceLabel: "Daily rates",
      freshnessStatus: classifyFreshness(treasuryLastSuccessfulFetchAt, TREASURY_SOURCE_SLA_HOURS, now),
      freshnessSlaHours: TREASURY_SOURCE_SLA_HOURS,
      lastSuccessfulFetchAt: treasuryLastSuccessfulFetchAt,
      ageLabel: formatAgeSpan(treasuryLastSuccessfulFetchAt, now),
      activeFallbackReason: treasuryFallbackReason,
      mode: treasuryFallbackReason ? "fallback" : treasury.isLive ? "live" : "snapshot",
      expectsLive: true,
    },
    ...macroSourceGroups.map((group) => buildGroupedRow({ group, macroSeries, macroStatusLabel, now })),
  ];
};
