/**
 * The summary archive's schema (`data/summary_archive.json`), for whatever reads the
 * archive as text: the posture index stage of an archive refresh
 * (`regimeArchiveFiles.ts`) parses the archive that refresh just wrote. No route bundles
 * the 5MB file; pages read the extracts the refresh writes beside it.
 */
import { z } from "zod";
import { buildMonthlyStructured, getMonthlyActionGuidance, type MonthlySummary } from "./monthlySummary";
import { getQuarterlyActionGuidance, type QuarterlySummary } from "./quarterlySummary";
import { getRegimePublicLabel } from "../regimePresentation";
import { getRegimeProfile } from "../report/wording/regimeDescription";
import { joinSentences } from "../report/wording/reportFormatting";
import { buildCadenceSummarySentence } from "./cadenceSummaryBuilder";
import {
  ARCHIVE_SOURCE_LABEL,
  buildArchiveProvenance,
  formatArchiveDate,
  SERIES_SOURCE_URLS,
} from "./regimeArchiveContext";
import { buildWeeklyStructured, getWeeklyActionGuidance, type WeeklySummary } from "./weeklySummary";
import { getGovernanceParametersForPosture } from "../policy/governance";
import { getYearlyActionGuidance, type YearlySummary } from "./yearlySummary";

export type SummaryArchiveEntry =
  | {
      cadence: "weekly";
      year: number;
      week: number;
      asOf: string;
      record_date: string;
      summary: WeeklySummary;
    }
  | {
      cadence: "monthly";
      year: number;
      month: number;
      asOf: string;
      record_date: string;
      summary: MonthlySummary;
    }
  | {
      cadence: "quarterly";
      year: number;
      quarter: number;
      asOf: string;
      record_date: string;
      summary: QuarterlySummary;
    }
  | {
      cadence: "yearly";
      year: number;
      asOf: string;
      record_date: string;
      summary: YearlySummary;
    };

const SummaryInputSchema = z.object({
  id: z.enum(["base-rate", "two-year", "ten-year", "curve-slope"]),
  label: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
  sourceLabel: z.string(),
  sourceUrl: z.string(),
  recordDate: z.string(),
  fetchedAt: z.string(),
  derivedFrom: z.string().optional(),
  notes: z.string().optional(),
});

const SummaryProvenanceSchema = z.object({
  sourceLabel: z.string(),
  sourceUrl: z.string().optional(),
  timestampLabel: z.string(),
  ageLabel: z.string(),
  statusLabel: z.string(),
});

const BaseSummarySchema = z.object({
  title: z.string(),
  summary: z.string(),
  regime: z.enum(["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"]),
  regimeLabel: z.string(),
  guidance: z.string(),
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  transitionWatch: z.boolean().default(false),
  intensity: z.enum(["MILD", "STANDARD", "STRONG"]).default("STANDARD"),
  constraints: z.array(z.string()),
  recordDateLabel: z.string().nullable(),
  provenance: SummaryProvenanceSchema,
  inputs: z.array(SummaryInputSchema),
  copy: z.string(),
});

const WeeklyStructuredSchema = z.object({
  climate: z.object({
    label: z.string(),
    summary: z.array(z.string()),
  }),
  recommendedMoves: z.array(z.string()),
  executionPriorities: z.array(z.string()),
  watchouts: z.array(z.string()),
  planningLanguage: z.string(),
  executionConstraints: z.array(z.string()),
  governanceParameters: z
    .object({
      hiringThreshold: z.string(),
      paybackWindowTolerance: z.string(),
      rollbackRequirement: z.string(),
      approvalVelocity: z.string(),
      expansionScope: z.string(),
      experimentationTolerance: z.string(),
    })
    .optional(),
});

const MonthlyStructuredSchema = z.object({
  posture: z.object({
    label: z.string(),
    summary: z.array(z.string()),
  }),
  planningLanguage: z.string().optional(),
  boundedNextActions: z.array(z.string()),
  operatingRules: z.array(z.object({
    action: z.string(),
    threshold: z.string(),
    reversal: z.string(),
  })).default([]),
  reversalConditions: z.array(z.string()),
  executionConstraints: z.array(z.string()),
  provenance: z.object({
    source: z.string(),
    timestamp: z.string(),
    dataAge: z.string(),
  }),
});

const WeeklySummaryArchiveSchema = BaseSummarySchema.extend({
  structured: WeeklyStructuredSchema.optional(),
}).transform((summary): WeeklySummary => ({
  ...summary,
  structured:
    summary.structured ??
    buildWeeklyStructured({
      regime: summary.regime,
      constraints: summary.constraints,
      governanceParameters: getGovernanceParametersForPosture(
        summary.regime === "EXPANSION"
          ? "RISK_ON"
          : summary.regime === "SCARCITY"
            ? "SAFETY_MODE"
            : "TRANSITION",
        false
      ),
    }),
}));

const MonthlySummaryArchiveSchema = BaseSummarySchema.extend({
  structured: z.union([
    MonthlyStructuredSchema,
    z.object({
      executionConstraints: z.array(z.string()),
      provenance: z.object({
        source: z.string(),
        timestamp: z.string(),
        dataAge: z.string(),
      }),
    }),
  ]).optional(),
}).transform((summary): MonthlySummary => {
  const defaultStructured = buildMonthlyStructured({
    regimeLabel: summary.regimeLabel,
    guidance: summary.guidance,
    confidence: summary.confidence,
    transitionWatch: summary.transitionWatch,
    constraints: summary.constraints,
    provenance: summary.provenance,
  });

  return {
    ...summary,
    structured:
      summary.structured && "posture" in summary.structured
        ? {
            ...defaultStructured,
            ...summary.structured,
            planningLanguage:
              summary.structured.planningLanguage ?? defaultStructured.planningLanguage,
          }
        : defaultStructured,
  };
});

const QuarterlySummaryArchiveSchema = BaseSummarySchema;
const YearlySummaryArchiveSchema = BaseSummarySchema;

const WeeklyArchiveSchema = z.object({
  cadence: z.literal("weekly"),
  year: z.number(),
  week: z.number(),
  asOf: z.string(),
  record_date: z.string(),
  summary: WeeklySummaryArchiveSchema,
});

const MonthlyArchiveSchema = z.object({
  cadence: z.literal("monthly"),
  year: z.number(),
  month: z.number(),
  asOf: z.string(),
  record_date: z.string(),
  summary: MonthlySummaryArchiveSchema,
});

const QuarterlyArchiveSchema = z.object({
  cadence: z.literal("quarterly"),
  year: z.number(),
  quarter: z.number(),
  asOf: z.string(),
  record_date: z.string(),
  summary: QuarterlySummaryArchiveSchema,
});

const YearlyArchiveSchema = z.object({
  cadence: z.literal("yearly"),
  year: z.number(),
  asOf: z.string(),
  record_date: z.string(),
  summary: YearlySummaryArchiveSchema,
});

const SlimInputsSchema = z.object({
  baseRate: z.number().nullable(),
  twoYear: z.number().nullable(),
  tenYear: z.number().nullable(),
  curveSlope: z.number().nullable(),
});

const SlimArchiveBaseSchema = z.object({
  asOf: z.string(),
  record_date: z.string(),
  regime: z.enum(["SCARCITY", "DEFENSIVE", "VOLATILE", "EXPANSION"]),
  tightness: z.number(),
  tightnessPressure: z.number().optional(),
  riskAppetite: z.number(),
  confidence: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  transitionWatch: z.boolean().default(false),
  intensity: z.enum(["MILD", "STANDARD", "STRONG"]).default("STANDARD"),
  baseRateUsed: z.enum(["1M", "3M", "FED", "MISSING"]).default("1M"),
  inputs: SlimInputsSchema,
  fetchedAt: z.string(),
  engineVersion: z.string().optional(),
});

const SlimWeeklyArchiveSchema = SlimArchiveBaseSchema.extend({
  cadence: z.literal("weekly"),
  year: z.number(),
  week: z.number(),
});

const SlimMonthlyArchiveSchema = SlimArchiveBaseSchema.extend({
  cadence: z.literal("monthly"),
  year: z.number(),
  month: z.number(),
});

const SlimQuarterlyArchiveSchema = SlimArchiveBaseSchema.extend({
  cadence: z.literal("quarterly"),
  year: z.number(),
  quarter: z.number(),
});

const SlimYearlyArchiveSchema = SlimArchiveBaseSchema.extend({
  cadence: z.literal("yearly"),
  year: z.number(),
});

export const SlimArchiveEntrySchema = z.discriminatedUnion("cadence", [
  SlimWeeklyArchiveSchema,
  SlimMonthlyArchiveSchema,
  SlimQuarterlyArchiveSchema,
  SlimYearlyArchiveSchema,
]);

export type SlimSummaryArchiveEntry = z.infer<typeof SlimArchiveEntrySchema>;

const hydrateSlimInputs = (entry: SlimSummaryArchiveEntry): WeeklySummary["inputs"] => {
  const baseLabel =
    entry.baseRateUsed === "3M"
      ? "The 3-month Treasury bill (3M)"
      : entry.baseRateUsed === "FED"
        ? "Federal funds rate (FED)"
        : "The 1-month Treasury bill (1M)";
  const baseSourceUrl =
    entry.baseRateUsed === "3M" ? SERIES_SOURCE_URLS.threeMonth : SERIES_SOURCE_URLS.oneMonth;
  return [
    {
      id: "base-rate",
      label: baseLabel,
      value: entry.inputs.baseRate,
      unit: "%",
      sourceLabel: ARCHIVE_SOURCE_LABEL,
      sourceUrl: baseSourceUrl,
      recordDate: entry.record_date,
      fetchedAt: entry.fetchedAt,
    },
    {
      id: "two-year",
      label: "2-Year US Treasury yield",
      value: entry.inputs.twoYear,
      unit: "%",
      sourceLabel: ARCHIVE_SOURCE_LABEL,
      sourceUrl: SERIES_SOURCE_URLS.twoYear,
      recordDate: entry.record_date,
      fetchedAt: entry.fetchedAt,
    },
    {
      id: "ten-year",
      label: "10-Year US Treasury yield",
      value: entry.inputs.tenYear,
      unit: "%",
      sourceLabel: ARCHIVE_SOURCE_LABEL,
      sourceUrl: SERIES_SOURCE_URLS.tenYear,
      recordDate: entry.record_date,
      fetchedAt: entry.fetchedAt,
    },
    {
      id: "curve-slope",
      label: "10Y–2Y curve slope",
      value: entry.inputs.curveSlope,
      unit: "%",
      sourceLabel: ARCHIVE_SOURCE_LABEL,
      sourceUrl: SERIES_SOURCE_URLS.tenYear,
      recordDate: entry.record_date,
      fetchedAt: entry.fetchedAt,
      derivedFrom: "10Y − 2Y",
    },
  ];
};

/**
 * Hydrate a slim numeric archive record into the full prose `SummaryArchiveEntry`
 * on demand, so `data/summary_archive.json` stays compact (~600KB vs 11MB) and
 * archive rebuilds stay well under the Worker 128MB isolate memory limit.
 */
const hydrateSlimArchiveEntry = (entry: SlimSummaryArchiveEntry): SummaryArchiveEntry => {
  const profile = getRegimeProfile(entry.regime);
  const regimeLabel = getRegimePublicLabel(entry.regime);
  const provenance = buildArchiveProvenance(entry.fetchedAt, new Date(entry.fetchedAt));
  const inputs = hydrateSlimInputs(entry);
  const financingSaturated = entry.regime === "EXPANSION" && entry.tightness >= 90;

  if (entry.cadence === "weekly") {
    const recordDateLabel = formatArchiveDate(entry.asOf);
    const guidance = getWeeklyActionGuidance(entry.regime, { financingSaturated });
    const title = `Weekly action summary — ${recordDateLabel}`;
    const summaryText = joinSentences(
      `${regimeLabel}: ${profile.description}`,
      `The priority this week is to ${guidance}`,
    );
    const structured = buildWeeklyStructured({
      regime: entry.regime,
      constraints: profile.constraints,
      governanceParameters: getGovernanceParametersForPosture(
        entry.regime === "EXPANSION"
          ? "RISK_ON"
          : entry.regime === "SCARCITY"
            ? "SAFETY_MODE"
            : "TRANSITION",
        false,
      ),
      financingSaturated,
    });
    return {
      cadence: "weekly",
      year: entry.year,
      week: entry.week,
      asOf: entry.asOf,
      record_date: entry.record_date,
      summary: {
        title,
        summary: summaryText,
        regime: entry.regime,
        regimeLabel,
        guidance,
        confidence: entry.confidence,
        transitionWatch: entry.transitionWatch,
        intensity: entry.intensity,
        constraints: profile.constraints,
        recordDateLabel,
        provenance,
        inputs,
        copy: `${title}\n${summaryText}`,
        structured,
      },
    };
  }

  if (entry.cadence === "monthly") {
    const recordDateLabel = formatArchiveDate(entry.record_date);
    const guidance = getMonthlyActionGuidance(entry.regime, { financingSaturated });
    const title = `Monthly action summary — ${recordDateLabel}`;
    const summaryText = joinSentences(
      `${regimeLabel}: ${profile.description}`,
      `The priority this month is to ${guidance}`,
    );
    const structured = buildMonthlyStructured({
      regimeLabel,
      guidance,
      confidence: entry.confidence,
      transitionWatch: entry.transitionWatch,
      constraints: profile.constraints,
      provenance,
    });
    return {
      cadence: "monthly",
      year: entry.year,
      month: entry.month,
      asOf: entry.asOf,
      record_date: entry.record_date,
      summary: {
        title,
        summary: summaryText,
        regime: entry.regime,
        regimeLabel,
        guidance,
        confidence: entry.confidence,
        transitionWatch: entry.transitionWatch,
        intensity: entry.intensity,
        constraints: profile.constraints,
        recordDateLabel,
        provenance,
        inputs,
        copy: `${title}\n${summaryText}`,
        structured,
      },
    };
  }

  if (entry.cadence === "quarterly") {
    const recordDateLabel = formatArchiveDate(entry.record_date);
    const guidance = getQuarterlyActionGuidance(entry.regime);
    const title = `Quarterly action summary — Q${entry.quarter} ${entry.year}`;
    const summaryText = buildCadenceSummarySentence("quarterly", entry.regime, profile.description, guidance);
    return {
      cadence: "quarterly",
      year: entry.year,
      quarter: entry.quarter,
      asOf: entry.asOf,
      record_date: entry.record_date,
      summary: {
        title,
        summary: summaryText,
        regime: entry.regime,
        regimeLabel,
        guidance,
        constraints: profile.constraints,
        recordDateLabel,
        provenance,
        inputs,
        copy: `${title}\n${summaryText}`,
      },
    };
  }

  const recordDateLabel = formatArchiveDate(entry.record_date);
  const guidance = getYearlyActionGuidance(entry.regime);
  const title = `Yearly action summary — ${entry.year}`;
  const summaryText = buildCadenceSummarySentence("yearly", entry.regime, profile.description, guidance);
  return {
    cadence: "yearly",
    year: entry.year,
    asOf: entry.asOf,
    record_date: entry.record_date,
    summary: {
      title,
      summary: summaryText,
      regime: entry.regime,
      regimeLabel,
      guidance,
      constraints: profile.constraints,
      recordDateLabel,
      provenance,
      inputs,
      copy: `${title}\n${summaryText}`,
    },
  };
};

const SummaryArchiveSchema = z.array(
  z.union([
    SlimArchiveEntrySchema.transform(hydrateSlimArchiveEntry),
    WeeklyArchiveSchema,
    MonthlyArchiveSchema,
    QuarterlyArchiveSchema,
    YearlyArchiveSchema,
  ])
);

export const parseSummaryArchive = (input: unknown): SummaryArchiveEntry[] => {
  const parsedArchive = SummaryArchiveSchema.safeParse(input);

  if (parsedArchive.success) {
    return parsedArchive.data;
  }

  console.error("Summary archive failed validation.", parsedArchive.error.format());
  return [];
};
