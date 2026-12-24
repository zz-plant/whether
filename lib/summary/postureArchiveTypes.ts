/**
 * Schema for the compact posture archive index consumed by `/history/[period]`.
 *
 * Kept separate from the loader so `scripts/generatePostureArchiveIndex.ts` can
 * import the contract without importing the generated file it is about to write.
 */
import { z } from "zod";
import { getRegimePublicLabel } from "../regimePresentation";
import { getRegimeProfile } from "../report/wording/regimeDescription";
import { buildCadenceSummarySentence } from "./cadenceSummaryBuilder";
import { getQuarterlyActionGuidance } from "./quarterlySummary";
import { ARCHIVE_SOURCE_LABEL, SERIES_SOURCE_URLS } from "./regimeArchiveContext";
import { getYearlyActionGuidance } from "./yearlySummary";

const RegimeSchema = z.enum(["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"]);

const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const formatDate = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? value : dateFormatter.format(parsed);
};

const PostureArchiveRegimeShareSchema = z.object({
  regime: RegimeSchema,
  label: z.string(),
  periods: z.number(),
  share: z.number(),
});

const PostureArchiveTransitionSchema = z.object({
  asOf: z.string(),
  dateLabel: z.string(),
  from: RegimeSchema,
  fromLabel: z.string(),
  to: RegimeSchema,
  toLabel: z.string(),
});

const PostureArchiveRateSchema = z.object({
  label: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
  sourceUrl: z.string().optional(),
});

const PostureArchiveChildSchema = z.object({
  slug: z.string(),
  title: z.string(),
  regime: RegimeSchema,
  operatorLabel: z.string(),
  guidance: z.string(),
});

const PostureArchivePeriodSchema = z.object({
  slug: z.string(),
  kind: z.enum(["year", "quarter"]),
  year: z.number(),
  quarter: z.number().optional(),
  title: z.string(),
  asOf: z.string(),
  recordDateLabel: z.string(),
  regime: RegimeSchema,
  regimeLabel: z.string(),
  operatorLabel: z.string(),
  headline: z.string(),
  guidance: z.string(),
  // Quarterly and yearly archive entries carry no confidence grade, so the index
  // deliberately omits one rather than inheriting the schema's default.
  constraints: z.array(z.string()),
  rates: z.array(PostureArchiveRateSchema),
  sourceLabel: z.string(),
  sourceUrl: z.string().optional(),
  statusLabel: z.string(),
  sampleCadence: z.enum(["weekly", "monthly"]).nullable(),
  sampleCount: z.number(),
  regimeMix: z.array(PostureArchiveRegimeShareSchema),
  transitions: z.array(PostureArchiveTransitionSchema),
  children: z.array(PostureArchiveChildSchema),
  parentSlug: z.string().nullable(),
  previousSlug: z.string().nullable(),
  nextSlug: z.string().nullable(),
});

const SlimPostureArchivePeriodSchema = z.object({
  slug: z.string(),
  kind: z.enum(["year", "quarter"]),
  year: z.number(),
  quarter: z.number().optional(),
  title: z.string(),
  asOf: z.string(),
  recordDateLabel: z.string(),
  regime: RegimeSchema,
  baseRateUsed: z.enum(["1M", "3M", "FED"]).default("1M"),
  rates: z.tuple([z.number().nullable(), z.number().nullable(), z.number().nullable(), z.number().nullable()]),
  sampleCadence: z.enum(["weekly", "monthly"]).nullable(),
  sampleCount: z.number(),
  regimeMix: z.array(z.object({ regime: RegimeSchema, periods: z.number(), share: z.number() })),
  transitions: z.array(z.object({ asOf: z.string(), from: RegimeSchema, to: RegimeSchema })),
  children: z.array(z.object({ slug: z.string(), title: z.string(), regime: RegimeSchema })),
  parentSlug: z.string().nullable(),
  previousSlug: z.string().nullable(),
  nextSlug: z.string().nullable(),
});

type SlimPostureArchivePeriod = z.infer<typeof SlimPostureArchivePeriodSchema>;

const hydrateSlimPosturePeriod = (slim: SlimPostureArchivePeriod): PostureArchivePeriod => {
  const cadence = slim.kind === "year" ? "yearly" : "quarterly";
  const profile = getRegimeProfile(slim.regime);
  const guidance = cadence === "yearly" ? getYearlyActionGuidance(slim.regime) : getQuarterlyActionGuidance(slim.regime);
  const label = getRegimePublicLabel(slim.regime);
  const baseLabel =
    slim.baseRateUsed === "3M"
      ? "The 3-month Treasury bill (3M)"
      : slim.baseRateUsed === "FED"
        ? "Federal funds rate (FED)"
        : "The 1-month Treasury bill (1M)";
  const baseUrl = slim.baseRateUsed === "3M" ? SERIES_SOURCE_URLS.threeMonth : SERIES_SOURCE_URLS.oneMonth;
  const [baseRate, twoYear, tenYear, curveSlope] = slim.rates;
  return {
    slug: slim.slug,
    kind: slim.kind,
    year: slim.year,
    ...(slim.quarter !== undefined ? { quarter: slim.quarter } : {}),
    title: slim.title,
    asOf: slim.asOf,
    recordDateLabel: slim.recordDateLabel,
    regime: slim.regime,
    regimeLabel: label,
    operatorLabel: label,
    headline: buildCadenceSummarySentence(cadence, slim.regime, profile.description, guidance),
    guidance,
    constraints: profile.constraints,
    rates: [
      { label: baseLabel, value: baseRate, unit: "%", sourceUrl: baseUrl },
      { label: "2-Year US Treasury yield", value: twoYear, unit: "%", sourceUrl: SERIES_SOURCE_URLS.twoYear },
      { label: "10-Year US Treasury yield", value: tenYear, unit: "%", sourceUrl: SERIES_SOURCE_URLS.tenYear },
      { label: "10Y–2Y curve slope", value: curveSlope, unit: "%", sourceUrl: SERIES_SOURCE_URLS.tenYear },
    ],
    sourceLabel: ARCHIVE_SOURCE_LABEL,
    sourceUrl: SERIES_SOURCE_URLS.tenYear,
    statusLabel: "Historical (simulated)",
    sampleCadence: slim.sampleCadence,
    sampleCount: slim.sampleCount,
    regimeMix: slim.regimeMix.map((share) => ({
      regime: share.regime,
      label: getRegimePublicLabel(share.regime),
      periods: share.periods,
      share: share.share,
    })),
    transitions: slim.transitions.map((transition) => ({
      asOf: transition.asOf,
      dateLabel: formatDate(transition.asOf),
      from: transition.from,
      fromLabel: getRegimePublicLabel(transition.from),
      to: transition.to,
      toLabel: getRegimePublicLabel(transition.to),
    })),
    children: slim.children.map((child) => ({
      slug: child.slug,
      title: child.title,
      regime: child.regime,
      operatorLabel: getRegimePublicLabel(child.regime),
      guidance: getQuarterlyActionGuidance(child.regime),
    })),
    parentSlug: slim.parentSlug,
    previousSlug: slim.previousSlug,
    nextSlug: slim.nextSlug,
  };
};

/** Compress hydrated periods into the compact on-disk shape (~100KB vs 410KB). */
export const dehydratePostureArchivePeriod = (period: PostureArchivePeriod): SlimPostureArchivePeriod => {
  const firstRate = period.rates[0];
  const baseRateUsed: SlimPostureArchivePeriod["baseRateUsed"] =
    firstRate?.label.includes("(3M)") || firstRate?.sourceUrl?.endsWith("DGS3MO")
      ? "3M"
      : firstRate?.label.includes("(FED)")
        ? "FED"
        : "1M";
  return {
    slug: period.slug,
    kind: period.kind,
    year: period.year,
    ...(period.quarter !== undefined ? { quarter: period.quarter } : {}),
    title: period.title,
    asOf: period.asOf,
    recordDateLabel: period.recordDateLabel,
    regime: period.regime,
    baseRateUsed,
    rates: [
      period.rates[0]?.value ?? null,
      period.rates[1]?.value ?? null,
      period.rates[2]?.value ?? null,
      period.rates[3]?.value ?? null,
    ],
    sampleCadence: period.sampleCadence,
    sampleCount: period.sampleCount,
    regimeMix: period.regimeMix.map(({ regime, periods, share }) => ({ regime, periods, share })),
    transitions: period.transitions.map(({ asOf, from, to }) => ({ asOf, from, to })),
    children: period.children.map(({ slug, title, regime }) => ({ slug, title, regime })),
    parentSlug: period.parentSlug,
    previousSlug: period.previousSlug,
    nextSlug: period.nextSlug,
  };
};

export const PostureArchiveIndexSchema = z.array(
  z.union([SlimPostureArchivePeriodSchema.transform(hydrateSlimPosturePeriod), PostureArchivePeriodSchema]),
);

export type PostureArchiveRegimeShare = z.infer<typeof PostureArchiveRegimeShareSchema>;
export type PostureArchivePeriod = z.infer<typeof PostureArchivePeriodSchema>;
