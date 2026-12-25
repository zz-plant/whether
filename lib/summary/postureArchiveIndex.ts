/**
 * The posture archive index: the small per-period records the static
 * `/history/[period]` routes render, compressed from the summary archive
 * (~5MB, 712 entries) so the full archive stays out of route bundles — see
 * docs/research/2026-03-09-cloudflare-bundle-composition.md for why that matters.
 *
 * `bun run archive:index` and the Worker's archive rebuild both write it through
 * `writePostureArchiveIndex` (`regimeArchiveFiles.ts`).
 */
import type { SummaryArchiveEntry } from "./summaryArchive";
import { getRegimePublicLabel } from "../regimePresentation";
import { WEEKLY_LABEL_FROM } from "./regimeArchiveReplay";
import type { RegimeKey } from "../regimeEngine";
import type { PostureArchivePeriod, PostureArchiveRegimeShare } from "./postureArchiveTypes";
import { getRegimeProfile } from "../report/wording/regimeDescription";
import { buildCadenceSummarySentence } from "./cadenceSummaryBuilder";
import { getQuarterlyActionGuidance } from "./quarterlySummary";
import { getYearlyActionGuidance } from "./yearlySummary";

const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

const formatDate = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? value : dateFormatter.format(parsed);
};

const quarterOf = (asOf: string) => Math.floor(new Date(asOf).getUTCMonth() / 3) + 1;

/**
 * Older archive entries were generated with the presentation regime label
 * ("Growth Mode") where the copy template already appended "mode", leaving
 * "Growth Mode mode" in 80 of 81 stored summaries. The stored data is not
 * regenerated (that would require refetching the full FRED history), so the
 * duplication is collapsed here at index time.
 */
const normalizeModeWording = (value: string) => value.replace(/\bMode mode\b/g, "Mode");

const quarterSlug = (year: number, quarter: number) => `${year}-q${quarter}`;

/** Ordered sample of the finest-grained series that covers a period. */
type Sample = { asOf: string; regime: RegimeKey };

const collectSamples = (
  entries: SummaryArchiveEntry[],
  cadence: "weekly" | "monthly",
  matches: (entry: SummaryArchiveEntry) => boolean,
): Sample[] =>
  entries
    .filter((entry) => entry.cadence === cadence && matches(entry))
    .map((entry) => ({ asOf: entry.asOf, regime: entry.summary.regime }))
    .sort((a, b) => a.asOf.localeCompare(b.asOf));

const buildRegimeMix = (samples: Sample[]): PostureArchiveRegimeShare[] => {
  const counts = new Map<RegimeKey, number>();
  for (const sample of samples) {
    counts.set(sample.regime, (counts.get(sample.regime) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([regime, periods]) => ({
      regime,
      label: getRegimePublicLabel(regime),
      periods,
      share: Math.round((periods / samples.length) * 100),
    }))
    .sort((a, b) => b.periods - a.periods);
};

const buildTransitions = (samples: Sample[]) => {
  const transitions: PostureArchivePeriod["transitions"] = [];

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    if (previous === undefined || current === undefined || previous.regime === current.regime) continue;

    transitions.push({
      asOf: current.asOf,
      dateLabel: formatDate(current.asOf),
      from: previous.regime,
      fromLabel: getRegimePublicLabel(previous.regime),
      to: current.regime,
      toLabel: getRegimePublicLabel(current.regime),
    });
  }

  return transitions;
};

const buildRates = (entry: SummaryArchiveEntry) =>
  entry.summary.inputs.map((input) => ({
    label: input.label,
    value: input.value,
    unit: input.unit,
    sourceUrl: input.sourceUrl,
  }));

/**
 * The conditions a period page is headlined with: the ones that held for most
 * of the readings its split is drawn from, and on a tie the one in force at
 * the close.
 *
 * The label used to be the quarterly or yearly archive entry's, which is one
 * reading on the period's last day from a different series than the split
 * beside it. /history/2022-q3 was headlined Stormy over "9 of 14 weeks
 * Freezing" and "Aug 5, 2022 Stormy → Freezing", because the quarterly entry for
 * Sep 30 read Stormy while the weekly readings for the same day read Freezing;
 * /history/2018 was Stormy, with "the job this year" written for Stormy, over 48
 * Sunny weeks of 52. A period with no readings keeps its entry's label.
 */
const prevailingRegime = (samples: Sample[], fallback: RegimeKey): RegimeKey => {
  const mix = buildRegimeMix(samples);
  const most = mix[0]?.periods;
  if (most === undefined) return fallback;
  const tied = new Set(mix.filter((share) => share.periods === most).map((share) => share.regime));
  return [...samples].reverse().find((sample) => tied.has(sample.regime))?.regime ?? fallback;
};

type PeriodText = Pick<PostureArchivePeriod, "headline" | "guidance" | "constraints">;
type PeriodCadence = "quarterly" | "yearly";

const textOf = (entry: SummaryArchiveEntry): PeriodText => ({
  headline: normalizeModeWording(entry.summary.summary),
  guidance: entry.summary.guidance,
  constraints: entry.summary.constraints,
});

/**
 * The words a period page prints for its headline conditions. Its own entry's
 * when they are about those conditions; otherwise the archive's words for those
 * conditions at the same cadence, from another period's entry; and where the
 * archive never recorded them (no year closed Cloudy, but 2025 was mostly
 * Cloudy), the sentence the summary builders would write today.
 */
const textForConditions = (
  entry: SummaryArchiveEntry,
  regime: RegimeKey,
  cadence: PeriodCadence,
  archived: ReadonlyMap<string, PeriodText>,
): PeriodText => {
  if (entry.summary.regime === regime) return textOf(entry);
  const stored = archived.get(`${cadence}:${regime}`);
  if (stored) return stored;
  const profile = getRegimeProfile(regime);
  const guidance = cadence === "yearly" ? getYearlyActionGuidance(regime) : getQuarterlyActionGuidance(regime);
  return {
    headline: buildCadenceSummarySentence(cadence, regime, profile.description, guidance),
    guidance,
    constraints: profile.constraints,
  };
};

const buildPeriod = ({
  entry,
  slug,
  kind,
  title,
  quarter,
  samples,
  sampleCadence,
  archivedText,
}: {
  entry: SummaryArchiveEntry;
  slug: string;
  kind: PostureArchivePeriod["kind"];
  title: string;
  quarter?: number;
  samples: Sample[];
  sampleCadence: "weekly" | "monthly" | null;
  archivedText: ReadonlyMap<string, PeriodText>;
}): PostureArchivePeriod => {
  const regime = prevailingRegime(samples, entry.summary.regime);
  return {
    slug,
    kind,
    year: entry.year,
    quarter,
    title,
    asOf: entry.asOf,
    recordDateLabel: entry.summary.recordDateLabel ?? formatDate(entry.asOf),
    regime,
    regimeLabel: getRegimePublicLabel(regime),
    operatorLabel: getRegimePublicLabel(regime),
    ...textForConditions(entry, regime, kind === "year" ? "yearly" : "quarterly", archivedText),
    rates: buildRates(entry),
    sourceLabel: entry.summary.provenance.sourceLabel,
    sourceUrl: entry.summary.provenance.sourceUrl,
    statusLabel: entry.summary.provenance.statusLabel,
    sampleCadence,
    sampleCount: samples.length,
    regimeMix: samples.length ? buildRegimeMix(samples) : [],
    transitions: samples.length ? buildTransitions(samples) : [],
    children: [],
    parentSlug: null,
    previousSlug: null,
    nextSlug: null,
  };
};

/**
 * Every year and quarter page `/history/[period]` serves, built from the whole archive:
 * years first, then quarters, each list in date order and linked to its neighbours.
 */
export const buildPostureArchivePeriods = (unsorted: SummaryArchiveEntry[]): PostureArchivePeriod[] => {
  const archive = [...unsorted].sort((a, b) => new Date(a.asOf).getTime() - new Date(b.asOf).getTime());

  if (!archive.length) {
    throw new Error("Summary archive is empty or failed validation; refusing to write an empty index.");
  }

  /*
   * The record starts at the first month-end reading (Jan 31, 2012), which is
   * where /history and the month strip start it. The quarterly and yearly
   * entries reach back to 2010, and each became a page — ten of them, with no
   * readings behind them, listed beside "Record starts Jan 31, 2012" as closed
   * years on the record. /history/2011 said "Conditions held at Stormy for the
   * whole period" over its own Sunny Q1 and Q2. A period that closes before the
   * record starts is left out of the index, so nothing lists or serves it.
   */
  const recordStart = archive
    .filter((entry) => entry.cadence === "monthly" || entry.cadence === "weekly")
    .map((entry) => entry.asOf)
    .sort()[0];
  if (!recordStart) {
    throw new Error("Summary archive has no monthly or weekly readings; refusing to write an index with no record behind it.");
  }
  const onRecord = (entry: SummaryArchiveEntry) => entry.asOf >= recordStart;

  const yearEntries = archive.filter(
    (entry): entry is Extract<SummaryArchiveEntry, { cadence: "yearly" }> => entry.cadence === "yearly" && onRecord(entry),
  );
  const quarterEntries = archive.filter(
    (entry): entry is Extract<SummaryArchiveEntry, { cadence: "quarterly" }> => entry.cadence === "quarterly" && onRecord(entry),
  );

  /* The archive's own words for each set of conditions at each cadence: one entry's, the first seen. */
  const archivedText = new Map<string, PeriodText>();
  for (const entry of [...yearEntries, ...quarterEntries]) {
    const key = `${entry.cadence}:${entry.summary.regime}`;
    if (!archivedText.has(key)) archivedText.set(key, textOf(entry));
  }

  /*
   * Weekly readings from `WEEKLY_LABEL_FROM`, month-ends before it: the split /history's grid draws.
   * Every period took the weekly readings until 2026-12-25, and before 2012 those never read Stormy,
   * so /history/2008-q4 and /history/2009 said Sunny for the financial crisis while /history showed
   * those same months Stormy.
   */
  const resolveSamples = (
    matches: (entry: SummaryArchiveEntry) => boolean,
  ): { samples: Sample[]; cadence: "weekly" | "monthly" | null } => {
    const weekly = collectSamples(archive, "weekly", (entry) => entry.asOf >= WEEKLY_LABEL_FROM && matches(entry));
    if (weekly.length >= 2) return { samples: weekly, cadence: "weekly" };

    const monthly = collectSamples(archive, "monthly", matches);
    if (monthly.length >= 2) return { samples: monthly, cadence: "monthly" };

    return { samples: [], cadence: null };
  };

  const years = yearEntries.map((entry) => {
    const { samples, cadence } = resolveSamples((candidate) => candidate.year === entry.year);
    return buildPeriod({
      entry,
      slug: String(entry.year),
      kind: "year",
      title: String(entry.year),
      samples,
      sampleCadence: cadence,
      archivedText,
    });
  });

  const yearSlugs = new Set(years.map((year) => year.slug));

  const quarters = quarterEntries.map((entry) => {
    const quarter = entry.quarter || quarterOf(entry.asOf);
    const { samples, cadence } = resolveSamples(
      (candidate) => candidate.year === entry.year && quarterOf(candidate.asOf) === quarter,
    );

    const period = buildPeriod({
      entry,
      slug: quarterSlug(entry.year, quarter),
      kind: "quarter",
      title: `Q${quarter} ${entry.year}`,
      quarter,
      samples,
      sampleCadence: cadence,
      archivedText,
    });

    // Years without an annual summary (currently 2026) get no page, so those
    // quarters point back at the archive hub rather than a 404.
    period.parentSlug = yearSlugs.has(String(entry.year)) ? String(entry.year) : null;
    return period;
  });

  for (const year of years) {
    year.children = quarters
      .filter((quarter) => quarter.year === year.year)
      .map((quarter) => ({
        slug: quarter.slug,
        title: quarter.title,
        regime: quarter.regime,
        operatorLabel: quarter.operatorLabel,
        guidance: quarter.guidance,
      }));
  }

  const linkSiblings = (periods: PostureArchivePeriod[]) => {
    const ordered = [...periods].sort((a, b) => a.asOf.localeCompare(b.asOf));
    ordered.forEach((period, index) => {
      period.previousSlug = ordered[index - 1]?.slug ?? null;
      period.nextSlug = ordered[index + 1]?.slug ?? null;
    });
    return ordered;
  };

  return [...linkSiblings(years), ...linkSiblings(quarters)];
};

/** The year list client bundles link to, newest first. */
export const buildPostureArchiveYears = (periods: PostureArchivePeriod[]) =>
  periods
    .filter((period) => period.kind === "year")
    .sort((a, b) => b.year - a.year)
    .map((period) => ({ slug: period.slug, title: period.title, operatorLabel: period.operatorLabel }));

/** The quarter strip the OG renderer draws, which must not bundle the full index. */
export const buildPostureOgTimeline = (periods: PostureArchivePeriod[]) =>
  periods
    .filter((period) => period.kind === "quarter")
    .sort((a, b) => a.asOf.localeCompare(b.asOf))
    .map((period) => ({
      label: period.title,
      regime: period.regime,
      intensity: Math.max(0.35, (period.regimeMix[0]?.share ?? 50) / 100),
    }));
